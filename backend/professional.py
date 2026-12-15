"""Additive operational controls. No external communication or money transfer."""

import csv, io, json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS commission_reversals(receipt_id INTEGER PRIMARY KEY REFERENCES commission_receipts(id),reason TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
 CREATE TRIGGER IF NOT EXISTS reversal_no_update BEFORE UPDATE ON commission_reversals BEGIN SELECT RAISE(ABORT,'Reversal is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS reversal_no_delete BEFORE DELETE ON commission_reversals BEGIN SELECT RAISE(ABORT,'Reversal is immutable'); END;
 CREATE TABLE IF NOT EXISTS ticket_triage(ticket_id INTEGER PRIMARY KEY REFERENCES support_tickets(id),priority TEXT NOT NULL DEFAULT 'normal',agent_id INTEGER REFERENCES users(id),updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS return_inspections(ticket_id INTEGER PRIMARY KEY REFERENCES support_tickets(id),restock INTEGER NOT NULL CHECK(restock IN (0,1)),reason TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS shipment_history(id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES order_items(id),actor_id INTEGER NOT NULL REFERENCES users(id),courier_name TEXT NOT NULL,tracking_number TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_shipment_item ON shipment_history(item_id,id);
 CREATE INDEX IF NOT EXISTS idx_receipts_store_id ON commission_receipts(store_id,id);
 """)


def send_csv(h, rows, columns, name):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(columns)
    for r in rows:
        values = []
        for k in columns:
            v = r[k] if r[k] is not None else ""
            if isinstance(v, str) and v.lstrip().startswith(
                ("=", "+", "-", "@", "\t", "\r")
            ):
                v = "'" + v
            values.append(v)
        writer.writerow(values)
    raw = ("\ufeff" + out.getvalue()).encode()
    h.send_response(200)
    h.send_header("Content-Type", "text/csv; charset=utf-8")
    h.send_header("Content-Disposition", 'attachment; filename="' + name + '.csv"')
    h.send_header("Cache-Control", "no-store")
    h.send_header("Content-Length", str(len(raw)))
    h.end_headers()
    h.wfile.write(raw)


def handle_get(h, route, connect):
    if not route.startswith("/api/pro/"):
        return False
    try:
        import business

        with connect() as db:
            user = core.user_required(h, db, ("admin", "seller"))
            q = parse_qs(urlsplit(h.path).query)
            sid = business.store_id(db, user, q.get("store", [""])[0])
            where = " WHERE store_id=?" if sid else ""
            args = [sid] if sid else []
            if route == "/api/pro/control":
                products = [
                    dict(r)
                    for r in db.execute(
                        "SELECT id,name,stock,status FROM products"
                        + where
                        + " ORDER BY stock,id LIMIT 100",
                        args,
                    )
                ]
                variants = [
                    dict(r)
                    for r in db.execute(
                        "SELECT v.id,v.product_id,p.name,v.sku,v.stock FROM product_variants v JOIN products p ON p.id=v.product_id"
                        + (" WHERE p.store_id=?" if sid else "")
                        + " ORDER BY v.stock,v.id LIMIT 100",
                        args,
                    )
                ]
                tickets = [
                    dict(r)
                    for r in db.execute(
                        "SELECT t.id,t.subject,t.kind,t.status,t.item_id,x.priority,x.agent_id,x.updated_at triaged_at FROM support_tickets t LEFT JOIN ticket_triage x ON x.ticket_id=t.id "
                        + ("" if user["role"] == "admin" else "WHERE t.owner_id=? ")
                        + "ORDER BY t.id DESC LIMIT 100",
                        [] if user["role"] == "admin" else [user["id"]],
                    )
                ]
                backup_status = {}
                if user["role"] == "admin":
                    try:
                        backup_status = json.loads(
                            (
                                Path(__file__).resolve().parents[1]
                                / "backups/status.json"
                            ).read_text()
                        )
                    except (OSError, ValueError):
                        backup_status = {
                            "ok": False,
                            "error": "No verified scheduled-backup result available",
                        }
                result = {
                    "backup_status": backup_status,
                    "low_stock": [p for p in products if p["stock"] <= 5],
                    "low_variants": [v for v in variants if v["stock"] <= 5],
                    "tickets": tickets,
                    "agents": (
                        [
                            dict(r)
                            for r in db.execute(
                                "SELECT id,fullname FROM users WHERE role='admin' ORDER BY id"
                            )
                        ]
                        if user["role"] == "admin"
                        else []
                    ),
                    "inspections": (
                        [
                            dict(r)
                            for r in db.execute(
                                "SELECT * FROM return_inspections ORDER BY ticket_id DESC LIMIT 100"
                            )
                        ]
                        if user["role"] == "admin"
                        else []
                    ),
                    "mfa_enabled": bool(
                        db.execute(
                            "SELECT 1 FROM admin_mfa WHERE user_id=? AND enabled=1",
                            (user["id"],),
                        ).fetchone()
                    ),
                    "limits": "Latest 100 tickets; lowest 100 product/variant stock rows. Low stock threshold: 5.",
                }
            elif route == "/api/pro/audit":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                term = q.get("q", [""])[0][:100]
                page = max(1, min(100000, int(q.get("page", ["1"])[0])))
                result = {
                    "events": [
                        dict(r)
                        for r in db.execute(
                            "SELECT * FROM audit_events WHERE event LIKE ? OR actor LIKE ? OR CAST(target_id AS TEXT)=? ORDER BY id DESC LIMIT 100 OFFSET ?",
                            [
                                "%" + term + "%",
                                "%" + term + "%",
                                term,
                                (page - 1) * 100,
                            ],
                        )
                    ],
                    "page": page,
                }
            elif route == "/api/pro/sessions":
                result = {
                    "sessions": [
                        {"id": r["rowid"], "expires_at": r["expires_at"]}
                        for r in db.execute(
                            "SELECT rowid,expires_at FROM sessions WHERE user_id=? AND expires_at>strftime('%s','now') ORDER BY expires_at DESC",
                            (user["id"],),
                        )
                    ]
                }
            elif route == "/api/pro/export":
                kind = q.get("kind", ["orders"])[0]
                if kind == "receipts":
                    rows = db.execute(
                        "SELECT r.id,r.store_id,r.amount_paisa,r.payment_date,r.method,r.reference,r.created_at,v.reason reversal_reason,v.created_at reversed_at FROM commission_receipts r LEFT JOIN commission_reversals v ON v.receipt_id=r.id"
                        + (" WHERE r.store_id=?" if sid else "")
                        + " ORDER BY r.id LIMIT 10000",
                        args,
                    ).fetchall()
                    cols = [
                        "id",
                        "store_id",
                        "amount_paisa",
                        "payment_date",
                        "method",
                        "reference",
                        "created_at",
                        "reversal_reason",
                        "reversed_at",
                    ]
                elif kind == "orders":
                    clauses = ["1=1"]
                    params = []
                    if sid:
                        clauses.append("i.store_id=?")
                        params.append(sid)
                    for key, op in [("from", ">="), ("to", "<=")]:
                        value = q.get(key, [""])[0]
                        if value:
                            from datetime import datetime

                            datetime.strptime(value, "%Y-%m-%d")
                            clauses.append("date(o.created_at,'+6 hours')" + op + "?")
                            params.append(value)
                    for key, col in [
                        ("status", "i.status"),
                        ("category", "p.category"),
                    ]:
                        if q.get(key, [""])[0]:
                            clauses.append(col + "=?")
                            params.append(q[key][0])
                    rows = db.execute(
                        "SELECT i.id,i.order_id,i.store_id,i.product_name,i.quantity,i.status,i.line_total_paisa,i.courier_name,i.tracking_number,o.created_at,COALESCE((SELECT -f.gross_paisa FROM financial_entries f WHERE f.item_id=i.id AND f.kind='refund'),0) refunded_paisa FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id WHERE "
                        + " AND ".join(clauses)
                        + " ORDER BY i.id LIMIT 10000",
                        params,
                    ).fetchall()
                    cols = [
                        "id",
                        "order_id",
                        "store_id",
                        "product_name",
                        "quantity",
                        "status",
                        "line_total_paisa",
                        "refunded_paisa",
                        "courier_name",
                        "tracking_number",
                        "created_at",
                    ]
                else:
                    raise core.Invalid("Invalid report")
                send_csv(h, rows, cols, "bongorabd-" + kind)
                return True
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, result)
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid filter"})
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def handle_post(h, route, data, connect):
    if not route.startswith("/api/pro/"):
        return False
    try:
        import business

        with connect() as db:
            user = core.user_required(h, db, ("admin", "seller"))
            db.execute("BEGIN IMMEDIATE")
            if route == "/api/pro/session-revoke":
                sid = core.integer(data, "id")
                db.execute(
                    "DELETE FROM sessions WHERE rowid=? AND user_id=?",
                    (sid, user["id"]),
                )
                core.audit(db, user, "session_revoked", sid)
            elif user["role"] != "admin":
                raise core.Invalid("Admin required", 403)
            elif route == "/api/pro/receipt-reverse":
                rid = core.integer(data, "receipt_id")
                reason = core.text(data, "reason", 10, 500)
                receipt = db.execute(
                    "SELECT * FROM commission_receipts WHERE id=?", (rid,)
                ).fetchone()
                if not receipt:
                    raise core.Invalid("Receipt not found", 404)
                if db.execute(
                    "SELECT 1 FROM commission_reversals WHERE receipt_id=?", (rid,)
                ).fetchone():
                    raise core.Invalid("Receipt already reversed", 409)
                db.execute(
                    "INSERT INTO commission_reversals VALUES(?,?,?,?)",
                    (rid, reason, user["id"], core.now()),
                )
                # A credit already paid out/reserved cannot safely be removed.
                if core.balance(db, receipt["store_id"])["available_paisa"] < 0:
                    raise core.Invalid(
                        "Reversal would remove a paid/reserved seller credit; reconcile payout first",
                        409,
                    )
                core.audit(db, user, "commission_receipt_reversed", rid)
            elif route == "/api/pro/triage":
                tid = core.integer(data, "ticket_id")
                priority = data.get("priority", "normal")
                agent = data.get("agent_id")
                if priority not in ("low", "normal", "high", "urgent"):
                    raise core.Invalid("Invalid priority")
                if not db.execute(
                    "SELECT 1 FROM support_tickets WHERE id=?", (tid,)
                ).fetchone():
                    raise core.Invalid("Ticket not found", 404)
                if agent is not None:
                    if type(agent) != int:
                        raise core.Invalid("Invalid support agent")
                    record = db.execute(
                        "SELECT role FROM users WHERE id=?", (agent,)
                    ).fetchone()
                    import team

                    if not record or not (
                        record[0] == "admin"
                        or record[0] == "employee"
                        and team.has(db, agent, "support")
                    ):
                        raise core.Invalid(
                            "Choose an active Admin or authorized Support employee"
                        )
                db.execute(
                    "INSERT INTO ticket_triage VALUES(?,?,?,?) ON CONFLICT(ticket_id) DO UPDATE SET priority=excluded.priority,agent_id=excluded.agent_id,updated_at=excluded.updated_at",
                    (tid, priority, agent, core.now()),
                )
                core.audit(db, user, "ticket_triaged", tid)
            elif route == "/api/pro/return-inspect":
                tid = core.integer(data, "ticket_id")
                reason = core.text(data, "reason", 10, 500)
                restock = data.get("restock")
                if type(restock) != bool:
                    raise core.Invalid("Inspection decision required")
                item = db.execute(
                    "SELECT i.* FROM support_tickets t JOIN order_items i ON i.id=t.item_id WHERE t.id=? AND t.kind='refund' AND t.status IN ('approved','resolved')",
                    (tid,),
                ).fetchone()
                if not item:
                    raise core.Invalid("Approved refund required", 409)
                if db.execute(
                    "SELECT 1 FROM return_inspections WHERE ticket_id=?", (tid,)
                ).fetchone():
                    raise core.Invalid("Already inspected", 409)
                if restock:
                    if not db.execute(
                        "SELECT 1 FROM products WHERE id=?", (item["product_id"],)
                    ).fetchone():
                        raise core.Invalid("Original product unavailable", 409)
                    if item["variant_id"] is not None:
                        if not db.execute(
                            "UPDATE product_variants SET stock=stock+? WHERE id=? AND product_id=?",
                            (item["quantity"], item["variant_id"], item["product_id"]),
                        ).rowcount:
                            raise core.Invalid(
                                "Original variant unavailable; cannot substitute", 409
                            )
                    db.execute(
                        "UPDATE products SET stock=stock+? WHERE id=?",
                        (item["quantity"], item["product_id"]),
                    )
                db.execute(
                    "INSERT INTO return_inspections VALUES(?,?,?,?,?)",
                    (tid, int(restock), reason, user["id"], core.now()),
                )
                core.audit(db, user, "returned_inventory_inspected", tid)
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, {"message": "Saved successfully"})
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
