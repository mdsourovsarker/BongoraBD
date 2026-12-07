"""Approval-based store identity changes and immutable media change history."""

import json, sqlite3
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS identity_migrations(version TEXT PRIMARY KEY);
 INSERT OR IGNORE INTO identity_migrations VALUES('018_store_identity');
 CREATE TABLE IF NOT EXISTS store_change_requests(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),requester_id INTEGER NOT NULL REFERENCES users(id),previous_json TEXT NOT NULL,proposed_json TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),reviewer_id INTEGER REFERENCES users(id),review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,reviewed_at TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_store_one_pending ON store_change_requests(store_id) WHERE status='pending';
 CREATE INDEX IF NOT EXISTS idx_store_change_queue ON store_change_requests(status,id);
 CREATE TABLE IF NOT EXISTS identity_media_history(id INTEGER PRIMARY KEY,owner_type TEXT NOT NULL,owner_id INTEGER NOT NULL,kind TEXT NOT NULL,previous_name TEXT NOT NULL,new_name TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
 """)


def text(value, minimum, maximum):
    if (
        not isinstance(value, str)
        or not minimum <= len(value.strip()) <= maximum
        or "<" in value
        or ">" in value
    ):
        raise core.Invalid(
            "Use plain text, " + str(minimum) + "–" + str(maximum) + " characters"
        )
    return value.strip()


def check_media(db, owner_type, owner_id, kind, data):
    table, fk = (
        ("store_branding", "store_id")
        if owner_type == "store"
        else ("profile_media", "user_id")
    )
    if kind not in (
        ("avatar", "banner") if owner_type == "store" else ("avatar", "cover")
    ):
        raise core.Invalid("Invalid media type")
    row = db.execute(
        "SELECT " + kind + " FROM " + table + " WHERE " + fk + "=?", (owner_id,)
    ).fetchone()
    old = row[0] if row and row[0] else ""
    if "expected_image" in data and data["expected_image"] != old:
        raise core.Invalid(
            "This photo was changed in another session. Refresh before replacing it.",
            409,
        )
    return old


def media_event(db, scope, oid, kind, old, new, user):
    db.execute(
        "INSERT INTO identity_media_history(owner_type,owner_id,kind,previous_name,new_name,actor_id,created_at) VALUES(?,?,?,?,?,?,?)",
        (scope, oid, kind, old, new, user["id"], core.now()),
    )


def handle(h, route, data, connect):
    if route == "/api/seller/store" and data is None:
        return False
    if route not in (
        "/api/seller/store",
        "/api/store-changes",
        "/api/store-changes/review",
        "/api/store-changes/withdraw",
    ):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            import team

            reviewer = (
                user["role"] == "admin"
                or user["role"] == "employee"
                and team.has(db, user["id"], "store_review")
            )
            if not reviewer and user["role"] != "seller":
                raise core.Invalid("Store access required", 403)
            if route == "/api/store-changes" and data is None:
                q = parse_qs(urlsplit(h.path).query)
                if q.get("summary") == ["1"]:
                    count = db.execute(
                        "SELECT count(*) FROM store_change_requests r JOIN stores s ON s.id=r.store_id WHERE r.status='pending'"
                        + ("" if reviewer else " AND s.user_id=?"),
                        () if reviewer else (user["id"],),
                    ).fetchone()[0]
                    return h.reply(200, {"pending": count}) or True
                try:
                    page = int(q.get("page", ["1"])[0])
                except ValueError:
                    raise core.Invalid("Invalid page")
                status = q.get("status", [""])[0]
                term = q.get("q", [""])[0].strip()
                if (
                    not 1 <= page <= 100000
                    or len(term) > 100
                    or status
                    not in ("", "pending", "approved", "rejected", "withdrawn")
                ):
                    raise core.Invalid("Invalid filters")
                clauses = []
                args = []
                if not reviewer:
                    clauses.append("s.user_id=?")
                    args.append(user["id"])
                if status:
                    clauses.append("r.status=?")
                    args.append(status)
                if term:
                    clauses.append(
                        "(s.name LIKE ? OR r.reason LIKE ? OR CAST(r.id AS TEXT)=?)"
                    )
                    args.extend(["%" + term + "%", "%" + term + "%", term])
                where = " WHERE " + " AND ".join(clauses) if clauses else ""
                total = db.execute(
                    "SELECT count(*) FROM store_change_requests r JOIN stores s ON s.id=r.store_id"
                    + where,
                    args,
                ).fetchone()[0]
                rows = db.execute(
                    "SELECT r.*,s.name store_name,u.fullname requester_name,v.fullname reviewer_name FROM store_change_requests r JOIN stores s ON s.id=r.store_id JOIN users u ON u.id=r.requester_id LEFT JOIN users v ON v.id=r.reviewer_id"
                    + where
                    + " ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.id DESC LIMIT 50 OFFSET ?",
                    [*args, (page - 1) * 50],
                ).fetchall()
                return (
                    h.reply(
                        200,
                        {
                            "requests": [dict(r) for r in rows],
                            "limit": 50,
                            "page": page,
                            "total": total,
                            "pages": max(1, (total + 49) // 50),
                        },
                    )
                    or True
                )
            if data is None:
                raise core.Invalid("Method not supported", 405)
            db.execute("BEGIN IMMEDIATE")
            if route == "/api/seller/store":
                if user["role"] != "seller":
                    raise core.Invalid("Seller required", 403)
                store = db.execute(
                    "SELECT * FROM stores WHERE user_id=?", (user["id"],)
                ).fetchone()
                if not store:
                    raise core.Invalid("Store not found", 404)
                previous = {k: store[k] for k in ("name", "category", "about")}
                proposed = {
                    "name": text(data.get("name"), 2, 100),
                    "category": text(data.get("category", store["category"]), 2, 90),
                    "about": text(data.get("about", store["about"]), 10, 500),
                }
                reason = text(data.get("reason"), 10, 500)
                if proposed == previous:
                    raise core.Invalid("No store identity changes to review")
                if proposed["category"] != previous["category"] and proposed[
                    "category"
                ] not in {c["name"] for c in h.public_categories(db)}:
                    raise core.Invalid("Choose an approved visible category")
                if db.execute(
                    "SELECT 1 FROM store_change_requests WHERE store_id=? AND status='pending'",
                    (store["id"],),
                ).fetchone():
                    raise core.Invalid("Your store already has a pending request", 409)
                cur = db.execute(
                    "INSERT INTO store_change_requests(store_id,requester_id,previous_json,proposed_json,reason,created_at) VALUES(?,?,?,?,?,?)",
                    (
                        store["id"],
                        user["id"],
                        json.dumps(previous, ensure_ascii=False),
                        json.dumps(proposed, ensure_ascii=False),
                        reason,
                        core.now(),
                    ),
                )
                core.audit(db, user, "store_change_requested", cur.lastrowid)
                result = {
                    "message": "Request submitted. Current store details remain visible until approval.",
                    "request_id": cur.lastrowid,
                }
            else:
                rid = data.get("request_id")
                if type(rid) != int:
                    raise core.Invalid("Invalid request")
                row = db.execute(
                    "SELECT r.*,s.user_id FROM store_change_requests r JOIN stores s ON s.id=r.store_id WHERE r.id=?",
                    (rid,),
                ).fetchone()
                if not row or not reviewer and row["user_id"] != user["id"]:
                    raise core.Invalid("Request not found", 404)
                if row["status"] != "pending":
                    raise core.Invalid("Request is no longer pending", 409)
                if route.endswith("/withdraw"):
                    if row["user_id"] != user["id"]:
                        raise core.Invalid(
                            "Only the requesting seller can withdraw", 403
                        )
                    decision = "withdrawn"
                    note = "Withdrawn by seller"
                else:
                    if not reviewer:
                        raise core.Invalid("Store review permission required", 403)
                    decision = data.get("decision")
                    if decision not in ("approved", "rejected"):
                        raise core.Invalid("Invalid decision")
                    note = text(
                        data.get("note", ""), 5 if decision == "rejected" else 0, 500
                    )
                    if decision == "approved":
                        current = db.execute(
                            "SELECT name,category,about FROM stores WHERE id=?",
                            (row["store_id"],),
                        ).fetchone()
                        if dict(current) != json.loads(row["previous_json"]):
                            raise core.Invalid(
                                "Store changed since submission. Reject and request a fresh application.",
                                409,
                            )
                        proposed = json.loads(row["proposed_json"])
                        if proposed["category"] != current["category"] and proposed[
                            "category"
                        ] not in {c["name"] for c in h.public_categories(db)}:
                            raise core.Invalid(
                                "Requested category is no longer available", 409
                            )
                        db.execute(
                            "UPDATE stores SET name=?,category=?,about=? WHERE id=?",
                            (
                                proposed["name"],
                                proposed["category"],
                                proposed["about"],
                                row["store_id"],
                            ),
                        )
                db.execute(
                    "UPDATE store_change_requests SET status=?,reviewer_id=?,review_note=?,reviewed_at=? WHERE id=?",
                    (decision, user["id"], note, core.now(), rid),
                )
                core.audit(db, user, "store_change_" + decision, rid)
                result = {"message": "Store request " + decision}
        return h.reply(200, result) or True
    except core.Invalid as e:
        return h.reply(e.status, {"error": str(e)}) or True
