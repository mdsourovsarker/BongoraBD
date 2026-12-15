"""Bounded local-only technical SEO checks; never fetches seller-supplied/external URLs."""

import json, threading, time, re, urllib.request, urllib.error
from html.parser import HTMLParser
from urllib.parse import urlsplit, parse_qs, quote
import marketplace_services as core
import workspace_services as workspace
import growth_tools, discovery


class Tags(HTMLParser):
    def __init__(self):
        super().__init__()
        self.titles = []
        self.h1s = 0
        self.canonical = []
        self.robots = []
        self.descriptions = []
        self.hrefs = []
        self.schemas = []
        self.images = []
        self.current = None
        self.text = ""

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "title":
            self.current = "title"
            self.text = ""
        if tag == "h1":
            self.h1s += 1
        if tag == "link" and d.get("rel") == "canonical":
            self.canonical.append(d.get("href", ""))
        if tag == "meta" and d.get("name") == "robots":
            self.robots.append(d.get("content", ""))
        if tag == "meta" and d.get("name") == "description":
            self.descriptions.append(d.get("content", ""))
        if tag == "a" and d.get("href"):
            self.hrefs.append(d["href"])
        if tag == "img":
            self.images.append(d)
        if tag == "script" and d.get("type") == "application/ld+json":
            self.current = "schema"
            self.text = ""

    def handle_data(self, data):
        if self.current:
            self.text += data

    def handle_endtag(self, tag):
        if self.current == "title" and tag == "title":
            self.titles.append(self.text)
            self.current = None
        if self.current == "schema" and tag == "script":
            self.schemas.append(self.text)
            self.current = None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS technical_seo_jobs(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),status TEXT NOT NULL,report TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL,finished_at TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_one_technical_job ON technical_seo_jobs((1)) WHERE status IN ('queued','running');"""
    )


def worker(connect, jid, port):
    report = {
        "scope": "Bounded loopback-only HTML checks; not a Google crawl, ranking report or Core Web Vitals test",
        "pages": [],
        "issues": [],
    }
    try:
        with connect() as db:
            job = db.execute(
                "SELECT * FROM technical_seo_jobs WHERE id=?", (jid,)
            ).fetchone()
            uid = job["actor_id"]
            if (
                db.execute(
                    "UPDATE technical_seo_jobs SET status='running' WHERE id=? AND status='queued'",
                    (jid,),
                ).rowcount
                != 1
            ):
                return
            seeds = [
                "/",
                "/products.html",
                "/category.html",
                "/journal.html",
                "/info.html?topic=about",
                "/info.html?topic=faq",
                "/info.html?topic=shipping",
                "/info.html?topic=privacy",
            ]
            seeds += [
                discovery.path(db, r)
                for r in db.execute(
                    "SELECT id,name FROM available_products WHERE status='approved' ORDER BY id LIMIT 6"
                )
            ]
            seeds += [
                "/category.html?cat=" + quote(r[0])
                for r in db.execute(
                    "SELECT name FROM marketplace_categories WHERE visible=1 AND parent_id IS NULL ORDER BY id LIMIT 3"
                )
            ]
        opener = urllib.request.build_opener(NoRedirect())
        origin = "http://127.0.0.1:" + str(port)
        for path in seeds[:20]:
            with connect() as db:
                if (
                    not growth_tools.can_audit(db, uid)
                    or db.execute(
                        "SELECT status FROM technical_seo_jobs WHERE id=?", (jid,)
                    ).fetchone()[0]
                    != "running"
                ):
                    raise PermissionError()
            result = {"path": path, "status": 0, "bytes": 0, "elapsed_ms": 0}
            start = time.monotonic()
            try:
                with opener.open(
                    urllib.request.Request(
                        origin + path,
                        headers={"User-Agent": "BongoraBD-Local-SEO-Audit/1"},
                    ),
                    timeout=5,
                ) as response:
                    raw = response.read(1_000_001)
                    result["status"] = response.status
                    result["bytes"] = len(raw)
                    if len(raw) > 1_000_000:
                        raise ValueError("Page exceeds audit byte bound")
                    parsed = Tags()
                    parsed.feed(raw.decode("utf-8"))
                    result["title"] = parsed.titles[0] if parsed.titles else ""
                    result["canonical"] = parsed.canonical
                    result["h1_count"] = parsed.h1s
                    result["internal_links"] = sum(
                        1
                        for u in parsed.hrefs
                        if u.startswith("/") and not u.startswith("//")
                    )
                    issues = []
                    if len(parsed.titles) != 1 or not result["title"].strip():
                        issues.append("missing_or_multiple_title")
                    if len(parsed.canonical) != 1 or not parsed.canonical[0].startswith(
                        ("http://", "https://")
                    ):
                        issues.append("missing_or_multiple_canonical")
                    if (
                        len(parsed.descriptions) != 1
                        or not parsed.descriptions[0].strip()
                    ):
                        issues.append("missing_or_multiple_description")
                    if parsed.h1s != 1:
                        issues.append("heading_h1_count")
                    if any("alt" not in img for img in parsed.images):
                        issues.append("image_without_alt_attribute")
                    for data in parsed.schemas:
                        try:
                            json.loads(data)
                        except ValueError:
                            issues.append("invalid_structured_data_json")
                    if not parsed.schemas:
                        issues.append("no_structured_data")
                    for code in set(issues):
                        report["issues"].append({"path": path, "code": code})
            except urllib.error.HTTPError as err:
                result["status"] = err.code
                report["issues"].append({"path": path, "code": "http_" + str(err.code)})
            except Exception:
                report["issues"].append({"path": path, "code": "local_fetch_failed"})
            result["elapsed_ms"] = round((time.monotonic() - start) * 1000, 2)
            report["pages"].append(result)
        report["checked_pages"] = len(report["pages"])
        report["issue_count"] = len(report["issues"])
        with connect() as db:
            db.execute(
                "UPDATE technical_seo_jobs SET status='completed',report=?,finished_at=? WHERE id=? AND status='running'",
                (json.dumps(report), core.now(), jid),
            )
    except Exception:
        with connect() as db:
            db.execute(
                "UPDATE technical_seo_jobs SET status='interrupted',report=?,finished_at=? WHERE id=? AND status IN ('queued','running')",
                (json.dumps(report), core.now(), jid),
            )


def handle(h, route, data, connect):
    if not route.startswith("/api/workspace/technical/"):
        return False
    job = None
    try:
        with connect() as db:
            user, role = workspace.identity(h, db)
            if not user:
                return True
            if role not in ("admin", "seo_specialist", "seo_marketing"):
                raise core.Invalid("SEO access required", 403)
            action = route.rsplit("/", 1)[-1]
            if action == "jobs" and data is None:
                rows = [
                    dict(r)
                    for r in db.execute(
                        "SELECT * FROM technical_seo_jobs ORDER BY id DESC LIMIT 20"
                    )
                ]
                for row in rows:
                    row["report"] = json.loads(row["report"])
                result = {
                    "jobs": rows,
                    "owner": role == "admin",
                    "scope": "Only fixed public paths on this application loopback server; no external crawling",
                }
            elif action == "start" and data is not None:
                db.execute("BEGIN IMMEDIATE")
                if db.execute(
                    "SELECT 1 FROM technical_seo_jobs WHERE status IN ('queued','running')"
                ).fetchone():
                    raise core.Invalid("A technical audit is already active", 409)
                job = db.execute(
                    "INSERT INTO technical_seo_jobs(actor_id,status,created_at) VALUES(?,'queued',?)",
                    (user["id"], core.now()),
                ).lastrowid
                result = {
                    "message": "Bounded local technical audit queued",
                    "job_id": job,
                }
            elif action == "cancel" and data is not None:
                if role != "admin":
                    raise core.Invalid("Primary administrator required", 403)
                jid = core.integer(data, "job_id")
                db.execute(
                    "UPDATE technical_seo_jobs SET status='cancelled',finished_at=? WHERE id=? AND status IN ('queued','running')",
                    (core.now(), jid),
                )
                result = {"message": "Audit cancelled"}
            else:
                raise core.Invalid("Endpoint not found", 404)
        if job:
            threading.Thread(
                target=worker, args=(connect, job, h.server.server_port), daemon=True
            ).start()
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
