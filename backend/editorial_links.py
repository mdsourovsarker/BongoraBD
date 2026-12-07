"""Catalogue-derived keyword ideas and approved article-to-product internal links.
No fabricated search volumes, rankings, AI output or external research.
"""

import re, unicodedata
from collections import Counter
from urllib.parse import urlsplit, parse_qs
from html import escape
import marketplace_services as core
import workspace_services as workspace
import discovery


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS editorial_links(id INTEGER PRIMARY KEY,article_id INTEGER NOT NULL REFERENCES public_articles(record_id),product_id INTEGER NOT NULL REFERENCES products(id),label TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',revision INTEGER NOT NULL DEFAULT 0,created_by INTEGER NOT NULL REFERENCES users(id),reviewed_by INTEGER REFERENCES users(id),reason TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_article_product_link ON editorial_links(article_id,product_id) WHERE status IN ('pending','approved');
 CREATE TABLE IF NOT EXISTS editorial_link_history(id INTEGER PRIMARY KEY,link_id INTEGER NOT NULL,actor_id INTEGER NOT NULL,old_status TEXT,new_status TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL);"""
    )


def public_links(db, article_id):
    rows = db.execute(
        "SELECT l.label,p.id,p.name FROM editorial_links l JOIN available_products p ON p.id=l.product_id AND p.status='approved' WHERE l.article_id=? AND l.status='approved' ORDER BY l.id LIMIT 20",
        (article_id,),
    ).fetchall()
    return (
        '<aside class="ui-card"><h2>Explore related products</h2><ul>'
        + "".join(
            '<li><a href="'
            + escape(discovery.path(db, p), quote=True)
            + '">'
            + escape(p["label"])
            + "</a></li>"
            for p in rows
        )
        + "</ul></aside>"
        if rows
        else ""
    )


def ideas(db):
    stop = {
        "the",
        "and",
        "for",
        "with",
        "from",
        "this",
        "that",
        "your",
        "our",
        "new",
        "product",
        "products",
        "অনলাইন",
        "এবং",
        "জন্য",
        "একটি",
        "এই",
        "আমাদের",
        "और",
        "के",
        "लिए",
        "في",
        "من",
        "على",
    }
    terms = Counter()
    duplicates = {}
    rows = db.execute(
        "SELECT id,name,short_description,description FROM available_products WHERE status='approved' ORDER BY id LIMIT 2000"
    ).fetchall()
    for row in rows:
        words = [
            "".join(
                c
                for c in token.casefold()
                if unicodedata.category(c)[0] in ("L", "M", "N")
            )
            for token in (row["name"] + " " + row["short_description"]).split()
        ]
        words = [x for x in words if 2 <= len(x) <= 50 and x not in stop]
        candidates = set(words) | {
            " ".join(words[i : i + 2]) for i in range(len(words) - 1)
        }
        terms.update(candidates)
        body = " ".join(row["description"].casefold().split())
        if len(body) >= 80:
            duplicates.setdefault(body, []).append(
                {"id": row["id"], "name": row["name"]}
            )
    return {
        "ideas": [
            {"term": word, "catalogue_products": count}
            for word, count in terms.most_common(100)
        ],
        "products_examined": len(rows),
        "potential_duplicate_descriptions": [
            {"products": v, "count": len(v)} for v in duplicates.values() if len(v) > 1
        ][:20],
        "scope": "Counts are matches within up to 2,000 current approved catalogue products, not search volumes or rankings. Duplicate wording may be legitimate; nothing is removed automatically. Keyword/rank provider: Not Connected.",
    }


def handle(h, route, data, connect):
    if not route.startswith("/api/workspace/editorial/"):
        return False
    try:
        with connect() as db:
            user, role = workspace.identity(h, db)
            if not user:
                return True
            if role not in ("admin", "seo_specialist", "seo_marketing"):
                raise core.Invalid("SEO access required", 403)
            action = route.rsplit("/", 1)[-1]
            q = parse_qs(urlsplit(h.path).query)
            if action == "ideas" and data is None:
                result = ideas(db)
            elif action == "links" and data is None:
                page = int(q.get("page", ["1"])[0])
                if not 1 <= page <= 100000:
                    raise ValueError()
                total = db.execute("SELECT count(*) FROM editorial_links").fetchone()[0]
                rows = [
                    dict(r)
                    for r in db.execute(
                        "SELECT l.*,a.title article_title,p.name product_name FROM editorial_links l JOIN public_articles a ON a.record_id=l.article_id JOIN products p ON p.id=l.product_id ORDER BY l.id DESC LIMIT 50 OFFSET ?",
                        ((page - 1) * 50,),
                    )
                ]
                result = {
                    "links": rows,
                    "page": page,
                    "pages": max(1, (total + 49) // 50),
                    "owner": role == "admin",
                }
            elif action == "propose" and data is not None:
                aid = core.integer(data, "article_id")
                pid = core.integer(data, "product_id")
                label = core.text(data, "label", 3, 100)
                db.execute("BEGIN IMMEDIATE")
                if (
                    not db.execute(
                        "SELECT 1 FROM public_articles WHERE record_id=? AND visible=1",
                        (aid,),
                    ).fetchone()
                    or not db.execute(
                        "SELECT 1 FROM available_products WHERE id=? AND status='approved'",
                        (pid,),
                    ).fetchone()
                ):
                    raise core.Invalid(
                        "Choose a published article and an available approved product",
                        409,
                    )
                if (
                    db.execute(
                        "SELECT count(*) FROM editorial_links WHERE article_id=? AND status IN ('pending','approved')",
                        (aid,),
                    ).fetchone()[0]
                    >= 20
                ):
                    raise core.Invalid("Maximum twenty active links per article", 409)
                if db.execute(
                    "SELECT 1 FROM editorial_links WHERE article_id=? AND product_id=? AND status IN ('pending','approved')",
                    (aid, pid),
                ).fetchone():
                    raise core.Invalid(
                        "This article already links to that product", 409
                    )
                lid = db.execute(
                    "INSERT INTO editorial_links(article_id,product_id,label,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                    (aid, pid, label, user["id"], core.now(), core.now()),
                ).lastrowid
                core.audit(db, user, "internal_link_proposed", lid)
                result = {
                    "message": "Internal link proposed; primary Admin approval required.",
                    "link_id": lid,
                }
            elif action == "review" and data is not None:
                if role != "admin":
                    raise core.Invalid("Primary administrator required", 403)
                lid = core.integer(data, "link_id")
                revision = core.integer(data, "revision", 0)
                status = data.get("status")
                reason = core.text(data, "reason", 10, 500)
                if status not in ("approved", "rejected", "withdrawn"):
                    raise core.Invalid("Invalid link decision")
                db.execute("BEGIN IMMEDIATE")
                old = db.execute(
                    "SELECT * FROM editorial_links WHERE id=?", (lid,)
                ).fetchone()
                if (
                    not old
                    or old["revision"] != revision
                    or not (
                        old["status"] == "pending"
                        and status in ("approved", "rejected")
                        or old["status"] == "approved"
                        and status == "withdrawn"
                    )
                ):
                    raise core.Invalid("Link changed or transition unavailable", 409)
                db.execute(
                    "UPDATE editorial_links SET status=?,revision=revision+1,reviewed_by=?,reason=?,updated_at=? WHERE id=?",
                    (status, user["id"], reason, core.now(), lid),
                )
                db.execute(
                    "INSERT INTO editorial_link_history(link_id,actor_id,old_status,new_status,reason,created_at) VALUES(?,?,?,?,?,?)",
                    (lid, user["id"], old["status"], status, reason, core.now()),
                )
                core.audit(db, user, "internal_link_" + status, lid)
                result = {"message": "Internal link " + status}
            else:
                raise core.Invalid("Endpoint not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid editorial input"})
    return True
