"""Local SEO execution: approved public content, actual-price feeds and bounded audits.
No remote requests, paid APIs, fabricated rankings or traffic metrics.
"""

import json, re, threading, time
from html import escape as e
from urllib.parse import parse_qs, urlsplit, quote, unquote
from xml.sax.saxutils import escape as xe
import marketplace_services as core
import workspace_services as workspace
import discovery


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS growth_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS category_seo(category_id INTEGER PRIMARY KEY REFERENCES marketplace_categories(id),title TEXT NOT NULL,description TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS category_seo_history(id INTEGER PRIMARY KEY,category_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS public_articles(record_id INTEGER PRIMARY KEY REFERENCES workspace_records(id),title TEXT NOT NULL,body TEXT NOT NULL,slug TEXT NOT NULL,revision INTEGER NOT NULL,published_by INTEGER NOT NULL REFERENCES users(id),published_at TEXT NOT NULL,visible INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS article_slugs(record_id INTEGER NOT NULL,slug TEXT NOT NULL,PRIMARY KEY(record_id,slug));
 CREATE TABLE IF NOT EXISTS article_history(id INTEGER PRIMARY KEY,record_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS seo_audit_jobs(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL,status TEXT NOT NULL,after_id INTEGER NOT NULL DEFAULT 0,last_id INTEGER NOT NULL DEFAULT 0,processed INTEGER NOT NULL DEFAULT 0,summary TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL,finished_at TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_seo_audit ON seo_audit_jobs((1)) WHERE status IN ('queued','running');
 CREATE INDEX IF NOT EXISTS idx_articles_visible ON public_articles(visible,record_id);
 INSERT OR IGNORE INTO growth_migrations VALUES('021_local_seo_execution');"""
    )


def can_audit(db, uid):
    import account_control

    if not account_control.active(db, uid):
        return False
    row = db.execute("SELECT role FROM users WHERE id=?", (uid,)).fetchone()
    if not row:
        return False
    if row[0] == "admin":
        return True
    if row[0] == "employee":
        import team

        return team.has(db, uid, "seo")
    return bool(
        db.execute(
            "SELECT 1 FROM workspace_members WHERE user_id=? AND role IN ('seo_specialist','seo_marketing')",
            (uid,),
        ).fetchone()
    )


def audit_worker(connect, images, jid):
    issues = []
    counts = {}
    processed = 0
    last = 0
    try:
        with connect() as db:
            job = db.execute(
                "SELECT * FROM seo_audit_jobs WHERE id=?", (jid,)
            ).fetchone()
            last = job["after_id"]
            actor = job["actor_id"]
            if (
                db.execute(
                    "UPDATE seo_audit_jobs SET status='running' WHERE id=? AND status='queued'",
                    (jid,),
                ).rowcount
                != 1
            ):
                return
        for _ in range(20):
            with connect() as db:
                job = db.execute(
                    "SELECT status FROM seo_audit_jobs WHERE id=?", (jid,)
                ).fetchone()
                if not job or job[0] != "running" or not can_audit(db, actor):
                    raise PermissionError("Access revoked or job interrupted")
                rows = db.execute(
                    "SELECT p.id,p.name,p.description,p.image_name,(SELECT count(*) FROM product_images i LEFT JOIN discovery_alts a ON a.image_id=i.id WHERE i.product_id=p.id AND (a.alt IS NULL OR trim(a.alt)='')) missing_alt FROM available_products p WHERE p.status='approved' AND p.id>? ORDER BY p.id LIMIT 100",
                    (last,),
                ).fetchall()
            if not rows:
                break
            for row in rows:
                last = row["id"]
                processed += 1
                found = []
                if not row["image_name"] or not (images / row["image_name"]).is_file():
                    found.append("missing_main_image")
                if len(row["description"].strip()) < 80:
                    found.append("short_description")
                if row["missing_alt"]:
                    found.append("missing_explicit_image_alt")
                if len(row["name"]) > 120:
                    found.append("long_product_name")
                for code in found:
                    counts[code] = counts.get(code, 0) + 1
                    if len(issues) < 500:
                        issues.append({"product_id": row["id"], "code": code})
            with connect() as db:
                db.execute(
                    "UPDATE seo_audit_jobs SET processed=?,last_id=? WHERE id=?",
                    (processed, last, jid),
                )
        with connect() as db:
            more = bool(
                db.execute(
                    "SELECT 1 FROM available_products WHERE status='approved' AND id>? LIMIT 1",
                    (last,),
                ).fetchone()
            )
            summary = {
                "counts": counts,
                "issues": issues,
                "issues_truncated": sum(counts.values()) > 500,
                "more_products": more,
                "continue_after": last if more else None,
                "scope": "Up to 2000 approved products, 100 per batch. Local content/media checks only; not a remote crawl or Core Web Vitals report.",
            }
            db.execute(
                "UPDATE seo_audit_jobs SET status='completed',summary=?,finished_at=? WHERE id=? AND status='running'",
                (json.dumps(summary), core.now(), jid),
            )
    except Exception:
        with connect() as db:
            db.execute(
                "UPDATE seo_audit_jobs SET status='interrupted',finished_at=? WHERE id=?",
                (core.now(), jid),
            )


def handle(h, route, data, connect, images):
    if not route.startswith("/api/workspace/tools/"):
        return False
    worker = None
    try:
        with connect() as db:
            user, role = workspace.identity(h, db)
            if not user:
                return True
            if role not in ("admin", "seo_specialist", "seo_marketing"):
                raise core.Invalid("SEO access required", 403)
            if data is None:
                if route.endswith("/categories"):
                    q = parse_qs(urlsplit(h.path).query)
                    page = int(q.get("page", ["1"])[0])
                    term = q.get("q", [""])[0]
                    if not 1 <= page <= 100000 or len(term) > 100:
                        raise ValueError()
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT c.id,c.name,c.visible,coalesce(s.title,'') title,coalesce(s.description,'') description,coalesce(s.revision,0) revision FROM marketplace_categories c LEFT JOIN category_seo s ON s.category_id=c.id WHERE c.name LIKE ? ORDER BY c.id LIMIT 50 OFFSET ?",
                            ("%" + term + "%", (page - 1) * 50),
                        )
                    ]
                    result = {"categories": rows, "page": page, "limit": 50}
                elif route.endswith("/category-history"):
                    q = parse_qs(urlsplit(h.path).query)
                    cid = int(q.get("category_id", ["0"])[0])
                    result = {
                        "history": [
                            dict(r)
                            for r in db.execute(
                                "SELECT * FROM category_seo_history WHERE category_id=? ORDER BY id DESC LIMIT 50",
                                (cid,),
                            )
                        ]
                    }
                elif route.endswith("/audits"):

                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT * FROM seo_audit_jobs ORDER BY id DESC LIMIT 30"
                        )
                    ]
                    for row in rows:
                        row["summary"] = json.loads(row["summary"])
                    result = {"jobs": rows}
                elif route.endswith("/content"):
                    q = parse_qs(urlsplit(h.path).query)
                    page = int(q.get("page", ["1"])[0])
                    if not 1 <= page <= 100000:
                        raise ValueError()
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT r.id,r.title,r.revision,a.visible,a.slug,a.revision published_revision FROM workspace_records r LEFT JOIN public_articles a ON a.record_id=r.id WHERE r.kind='content' ORDER BY r.id DESC LIMIT 50 OFFSET ?",
                            ((page - 1) * 50,),
                        )
                    ]
                    result = {"records": rows, "page": page, "limit": 50}
                elif route.endswith("/feed"):
                    count = db.execute(
                        "SELECT count(*) FROM available_products WHERE status='approved'"
                    ).fetchone()[0]
                    result = {
                        "approved_products": count,
                        "products_per_feed": 500,
                        "feed_pages": max(1, (count + 499) // 500),
                        "url": h.base_url() + "/merchant-feed.xml?page=1",
                        "connection": "Not Connected",
                        "instructions": "Register each page as a separate feed after reviewing product condition, shipping, tax, identifiers and Merchant Center eligibility. Only real current catalogue values are generated.",
                    }
                else:
                    raise core.Invalid("Not found", 404)
            elif route.endswith("/category-seo") or route.endswith(
                "/category-rollback"
            ):
                cid = core.integer(data, "category_id")
                expected = core.integer(data, "revision", 0)
                db.execute("BEGIN IMMEDIATE")
                if not db.execute(
                    "SELECT 1 FROM marketplace_categories WHERE id=?", (cid,)
                ).fetchone():
                    raise core.Invalid("Category not found", 404)
                old = db.execute(
                    "SELECT * FROM category_seo WHERE category_id=?", (cid,)
                ).fetchone()
                if expected != (old["revision"] if old else 0):
                    raise core.Invalid(
                        "Category metadata changed. Refresh before saving.", 409
                    )
                if route.endswith("/category-rollback"):
                    if role != "admin":
                        raise core.Invalid("Primary administrator required", 403)
                    hid = core.integer(data, "history_id")
                    snapshot = db.execute(
                        "SELECT snapshot FROM category_seo_history WHERE id=? AND category_id=?",
                        (hid, cid),
                    ).fetchone()
                    if not snapshot:
                        raise core.Invalid("History not found", 404)
                    previous = json.loads(snapshot[0])
                    title = previous["title"] if previous else ""
                    description = previous["description"] if previous else ""
                else:
                    title = workspace.text(data, "title", 70)
                    description = workspace.text(data, "description", 170)
                db.execute(
                    "INSERT INTO category_seo_history(category_id,snapshot,actor_id,created_at) VALUES(?,?,?,?)",
                    (
                        cid,
                        json.dumps(dict(old) if old else None),
                        user["id"],
                        core.now(),
                    ),
                )
                db.execute(
                    "INSERT INTO category_seo VALUES(?,?,?,?,?) ON CONFLICT(category_id) DO UPDATE SET title=excluded.title,description=excluded.description,revision=excluded.revision,updated_at=excluded.updated_at",
                    (cid, title, description, expected + 1, core.now()),
                )
                core.audit(db, user, "category_seo_changed", cid)
                result = {
                    "message": "Category metadata saved",
                    "revision": expected + 1,
                }
            elif route.endswith("/audit-cancel"):

                if role != "admin":
                    raise core.Invalid("Primary administrator required", 403)
                jid = core.integer(data, "job_id")
                db.execute(
                    "UPDATE seo_audit_jobs SET status='interrupted',finished_at=? WHERE id=? AND status IN ('queued','running')",
                    (core.now(), jid),
                )
                core.audit(db, user, "seo_audit_cancelled", jid)
                result = {"message": "Audit cancelled or stale job cleared"}
            elif route.endswith("/audit-start"):
                after = data.get("after_id", 0)
                if type(after) != int or after < 0:
                    raise ValueError()
                db.execute("BEGIN IMMEDIATE")
                if db.execute(
                    "SELECT 1 FROM seo_audit_jobs WHERE status IN ('queued','running')"
                ).fetchone():
                    raise core.Invalid("An audit is already running", 409)
                jid = db.execute(
                    "INSERT INTO seo_audit_jobs(actor_id,status,after_id,created_at) VALUES(?,'queued',?,?)",
                    (user["id"], after, core.now()),
                ).lastrowid
                worker = jid
                result = {"job_id": jid, "message": "Bounded local audit queued"}
                core.audit(db, user, "seo_audit_started", jid)
            elif route.endswith("/publish") or route.endswith("/unpublish"):
                if role != "admin":
                    raise core.Invalid("Primary administrator approval required", 403)
                rid = core.integer(data, "record_id")
                revision = core.integer(data, "revision")
                db.execute("BEGIN IMMEDIATE")
                row = db.execute(
                    "SELECT * FROM workspace_records WHERE id=? AND kind='content'",
                    (rid,),
                ).fetchone()
                if not row:
                    raise core.Invalid("Content draft not found", 404)
                if row["revision"] != revision:
                    raise core.Invalid("Draft changed. Refresh before publishing.", 409)
                old = db.execute(
                    "SELECT * FROM public_articles WHERE record_id=?", (rid,)
                ).fetchone()
                unchanged = old and (
                    (route.endswith("/unpublish") and not old["visible"])
                    or (
                        route.endswith("/publish")
                        and old["visible"]
                        and old["revision"] == revision
                        and old["title"] == row["title"]
                        and old["body"] == row["details"]
                    )
                )
                if unchanged:
                    h.reply(
                        200, {"message": "Publication already matches this request."}
                    )
                    return True
                if old:
                    db.execute(
                        "INSERT OR IGNORE INTO article_slugs VALUES(?,?)",
                        (rid, old["slug"]),
                    )
                db.execute(
                    "INSERT INTO article_history(record_id,snapshot,actor_id,created_at) VALUES(?,?,?,?)",
                    (
                        rid,
                        json.dumps(dict(old) if old else None),
                        user["id"],
                        core.now(),
                    ),
                )
                if route.endswith("/unpublish"):
                    db.execute(
                        "UPDATE public_articles SET visible=0 WHERE record_id=?", (rid,)
                    )
                else:
                    if len(row["details"].strip()) < 80:
                        raise core.Invalid(
                            "Write at least 80 characters of useful content before publication"
                        )
                    db.execute(
                        "INSERT OR IGNORE INTO article_slugs VALUES(?,?)",
                        (rid, discovery.slugify(row["title"])),
                    )
                    db.execute(
                        "INSERT INTO public_articles VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(record_id) DO UPDATE SET title=excluded.title,body=excluded.body,slug=excluded.slug,revision=excluded.revision,published_by=excluded.published_by,published_at=excluded.published_at,visible=1",
                        (
                            rid,
                            row["title"],
                            row["details"],
                            discovery.slugify(row["title"]),
                            revision,
                            user["id"],
                            core.now(),
                        ),
                    )
                core.audit(
                    db,
                    user,
                    (
                        "content_unpublished"
                        if route.endswith("/unpublish")
                        else "content_published"
                    ),
                    rid,
                )
                result = {
                    "message": "Publication updated. Draft edits do not replace the public snapshot until approved."
                }
            else:
                raise core.Invalid("Not found", 404)
        if worker:
            threading.Thread(
                target=audit_worker, args=(connect, images, worker), daemon=True
            ).start()
        h.reply(200, result)
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid SEO tool input"})
    except core.Invalid as ex:
        h.reply(ex.status, {"error": str(ex)})
    return True


def public(h, route, connect):
    if (
        route != "/journal.html"
        and route != "/merchant-feed.xml"
        and not route.startswith("/journal/")
    ):
        return False
    try:
        with connect() as db:
            q = parse_qs(urlsplit(h.path).query)
            page = int(q.get("page", ["1"])[0])
            if not 1 <= page <= 100000:
                raise ValueError()
            base = h.base_url()
            if route == "/merchant-feed.xml":
                products = db.execute(
                    "SELECT p.*,s.name store_name FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' ORDER BY p.id LIMIT 500 OFFSET ?",
                    ((page - 1) * 500,),
                ).fetchall()
                items = []
                cfg = h.website_settings(db)
                for p in products:
                    images, variants = h.product_options(db, p["id"])
                    discount = h.flash_discount(db, p["id"], cfg)
                    for v in variants or [
                        {
                            "id": None,
                            "price_paisa": p["price_paisa"],
                            "stock": p["stock"],
                            "color": "",
                            "size": "",
                        }
                    ]:
                        url = (
                            base
                            + discovery.path(db, p)
                            + ("?variant=" + str(v["id"]) if v["id"] else "")
                        )
                        price = v["price_paisa"] * (100 - discount) // 100
                        values = {
                            "id": str(p["id"])
                            + ("-" + str(v["id"]) if v["id"] else ""),
                            "title": p["name"]
                            + (" · " + v["color"] + " " + v["size"] if v["id"] else ""),
                            "description": p["description"],
                            "link": url,
                            "availability": (
                                "in_stock" if v["stock"] > 0 else "out_of_stock"
                            ),
                            "price": str(price // 100)
                            + "."
                            + str(price % 100).zfill(2)
                            + " BDT",
                        }
                        if p["image_name"]:
                            values["image_link"] = (
                                base + "/uploads/" + quote(p["image_name"])
                            )
                        if v["id"]:
                            values.update(
                                item_group_id=str(p["id"]),
                                color=v["color"],
                                size=v["size"],
                            )
                        items.append(
                            "<item>"
                            + "".join(
                                "<g:" + k + ">" + xe(str(value)) + "</g:" + k + ">"
                                for k, value in values.items()
                            )
                            + "</item>"
                        )
                xml = (
                    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>BongoraBD product feed</title><link>'
                    + xe(base)
                    + "</link><description>Actual approved catalogue; Merchant Center Not Connected</description>"
                    + "".join(items)
                    + "</channel></rss>"
                )
                h.send_text(xml, "application/xml; charset=utf-8")
                return True
            if route == "/journal.html":
                rows = db.execute(
                    "SELECT record_id,title,body,slug FROM public_articles WHERE visible=1 ORDER BY record_id DESC LIMIT 25 OFFSET ?",
                    ((page - 1) * 25,),
                ).fetchall()
                title = "BongoraBD Journal"
                body = "<h1>BongoraBD Journal</h1>" + "".join(
                    '<article class="ui-card"><h2><a href="/journal/'
                    + str(r["record_id"])
                    + "/"
                    + quote(r["slug"], safe="")
                    + '">'
                    + e(r["title"])
                    + "</a></h2><p>"
                    + e(r["body"][:180])
                    + "</p></article>"
                    for r in rows
                )
                if not rows:
                    body += "<p>No published articles yet.</p>"
                if page > 1:
                    body += (
                        '<a href="/journal.html?page='
                        + str(page - 1)
                        + '">Previous</a> '
                    )
                if len(rows) == 25:
                    body += (
                        '<a href="/journal.html?page=' + str(page + 1) + '">Next</a>'
                    )
                canonical = (
                    base + "/journal.html" + ("?page=" + str(page) if page > 1 else "")
                )
                description = "Stories, guides and marketplace news from BongoraBD."
            else:
                match = re.fullmatch(r"/journal/(\d+)/[^/]+", route)
                if not match:
                    raise LookupError()
                row = db.execute(
                    "SELECT * FROM public_articles WHERE record_id=? AND visible=1",
                    (int(match[1]),),
                ).fetchone()
                if not row:
                    raise LookupError()
                canonical = (
                    base
                    + "/journal/"
                    + str(row["record_id"])
                    + "/"
                    + quote(row["slug"], safe="")
                )
                if base + route != canonical:
                    if not db.execute(
                        "SELECT 1 FROM article_slugs WHERE record_id=? AND slug=?",
                        (row["record_id"], unquote(route.rsplit("/", 1)[-1])),
                    ).fetchone():
                        raise LookupError()
                    h.send_response(301)
                    h.send_header("Location", canonical)
                    h.send_header("Cache-Control", "no-store")
                    h.end_headers()
                    return True
                title = row["title"]
                description = row["body"][:160]
                body = (
                    '<nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/journal.html">Journal</a></nav><article data-no-translate><h1>'
                    + e(title)
                    + "</h1>"
                    + "".join(
                        "<p>" + e(paragraph) + "</p>"
                        for paragraph in row["body"].split("\n")
                        if paragraph.strip()
                    )
                    + "</article>"
                )
            if route != "/journal.html":
                import editorial_links

                body += editorial_links.public_links(db, row["record_id"])
            schema = {
                "@context": "https://schema.org",
                "@type": (
                    "CollectionPage" if route == "/journal.html" else "BlogPosting"
                ),
                "headline": title,
                "url": canonical,
                "publisher": {"@type": "Organization", "name": "BongoraBD", "url": base},
            }
            if route != "/journal.html":
                schema.update(
                    datePublished=row["published_at"],
                    dateModified=row["published_at"],
                    articleBody=row["body"],
                )
            structured = (
                '<script type="application/ld+json">'
                + json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
                + "</script>"
            )
            html = (
                '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'
                + e(title)
                + ' | BongoraBD</title><meta name="description" content="'
                + e(description, quote=True)
                + '"><meta name="robots" content="index,follow"><link rel="canonical" href="'
                + e(canonical, quote=True)
                + '"><meta property="og:type" content="'
                + ("article" if route != "/journal.html" else "website")
                + '"><meta property="og:site_name" content="BongoraBD"><meta property="og:locale" content="bn_BD"><meta property="og:title" content="'
                + e(title + " | BongoraBD", quote=True)
                + '"><meta property="og:description" content="'
                + e(description[:170], quote=True)
                + '"><meta property="og:url" content="'
                + e(canonical, quote=True)
                + '"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'
                + e(title + " | BongoraBD", quote=True)
                + '"><meta name="twitter:description" content="'
                + e(description[:170], quote=True)
                + '">'
                + structured
                + '</head><body><main class="page-shell">'
                + body
                + "</main></body></html>"
            )
        h.send_text(html)
        return True
    except ValueError:
        h.send_error(400)
    except LookupError:
        h.send_error(404)
    return True
