"""Primary-admin suspension without rewriting roles, products or order history."""

import json
from urllib.parse import urlsplit, parse_qs
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS account_control_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS account_states(user_id INTEGER PRIMARY KEY REFERENCES users(id),active INTEGER NOT NULL,reason TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_state_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,previous_active INTEGER NOT NULL,new_active INTEGER NOT NULL,reason TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE VIEW IF NOT EXISTS available_products AS SELECT p.* FROM products p WHERE NOT EXISTS(SELECT 1 FROM stores s JOIN account_states a ON a.user_id=s.user_id WHERE s.id=p.store_id AND a.active=0);
 INSERT OR IGNORE INTO account_control_migrations VALUES('021_suspension_without_data_loss');"""
    )


def active(db, uid):
    row = db.execute(
        "SELECT active FROM account_states WHERE user_id=?", (uid,)
    ).fetchone()
    return not row or bool(row[0])


def handle(h, route, data, connect):
    if route not in ("/api/admin/accounts", "/api/admin/accounts/state"):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if (
                not user
                or user["role"] != "admin"
                or isinstance(user, dict)
                and user.get("actual_role")
            ):
                raise core.Invalid("Primary administrator required", 403)
            if data is None:
                if route != "/api/admin/accounts":
                    raise core.Invalid("Use POST", 405)
                q = parse_qs(urlsplit(h.path).query)
                page = int(q.get("page", ["1"])[0])
                term = q.get("q", [""])[0]
                role = q.get("role", [""])[0]
                if (
                    not 1 <= page <= 100000
                    or len(term) > 100
                    or role not in ("", "customer", "seller", "seller_pending")
                ):
                    raise ValueError()
                where = " WHERE u.role IN ('customer','seller','seller_pending') AND (u.fullname LIKE ? OR u.email LIKE ?)"
                args = ["%" + term + "%", "%" + term + "%"]
                if role:
                    where += " AND u.role=?"
                    args.append(role)
                total = db.execute(
                    "SELECT count(*) FROM users u" + where, args
                ).fetchone()[0]
                rows = [
                    dict(r)
                    for r in db.execute(
                        "SELECT u.id,u.fullname,u.email,u.role,coalesce(a.active,1) active,coalesce(a.reason,'') reason,coalesce(a.revision,0) revision FROM users u LEFT JOIN account_states a ON a.user_id=u.id"
                        + where
                        + " ORDER BY u.id DESC LIMIT 50 OFFSET ?",
                        [*args, (page - 1) * 50],
                    )
                ]
                result = {
                    "users": rows,
                    "page": page,
                    "pages": max(1, (total + 49) // 50),
                    "total": total,
                }
            else:
                if route != "/api/admin/accounts/state":
                    raise core.Invalid("Use GET", 405)
                uid = core.integer(data, "user_id")
                revision = core.integer(data, "revision", 0)
                enabled = data.get("active")
                reason = core.text(data, "reason", 10, 500)
                if type(enabled) != bool:
                    raise core.Invalid("Explicit active choice required")
                db.execute("BEGIN IMMEDIATE")
                target = db.execute(
                    "SELECT role FROM users WHERE id=?", (uid,)
                ).fetchone()
                if not target:
                    raise core.Invalid("Account not found", 404)
                if target[0] not in ("customer", "seller", "seller_pending"):
                    raise core.Invalid(
                        "Primary administrators are protected; use Team controls for employees",
                        403,
                    )
                old = db.execute(
                    "SELECT * FROM account_states WHERE user_id=?", (uid,)
                ).fetchone()
                oldactive = old["active"] if old else 1
                if revision != (old["revision"] if old else 0):
                    raise core.Invalid(
                        "Account state changed. Refresh before saving.", 409
                    )
                if bool(oldactive) == enabled:
                    raise core.Invalid("No account state change requested")
                db.execute(
                    "INSERT INTO account_states VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET active=excluded.active,reason=excluded.reason,revision=excluded.revision,updated_at=excluded.updated_at",
                    (uid, int(enabled), reason, revision + 1, core.now()),
                )
                db.execute(
                    "INSERT INTO account_state_history(user_id,previous_active,new_active,reason,actor_id,created_at) VALUES(?,?,?,?,?,?)",
                    (uid, oldactive, int(enabled), reason, user["id"], core.now()),
                )
                db.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
                db.execute(
                    "DELETE FROM sessions WHERE user_id IN (SELECT ss.user_id FROM seller_staff ss JOIN stores s ON s.id=ss.store_id WHERE s.user_id=?)",
                    (uid,),
                )
                core.audit(
                    db,
                    user,
                    "account_reactivated" if enabled else "account_suspended",
                    uid,
                )
                result = {
                    "message": "Account state saved; all previous sessions revoked. Existing products, orders, reviews and media remain intact. Suspended sellers cannot take new orders; administrators must manage existing fulfilment.",
                    "revision": revision + 1,
                }
        h.reply(200, result)
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid account filter"})
    except core.Invalid as ex:
        h.reply(ex.status, {"error": str(ex)})
    return True
