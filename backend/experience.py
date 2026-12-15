"""Versioned marketplace experience APIs. All amounts are integer paisa."""

import re
from urllib.parse import parse_qs, urlsplit
from datetime import datetime, timezone
import marketplace_services as core


def now():
    return datetime.now(timezone.utc).isoformat()


def init_schema(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS profile_media(user_id INTEGER PRIMARY KEY REFERENCES users(id),avatar TEXT NOT NULL DEFAULT '',cover TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS address_book(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),label TEXT NOT NULL,recipient TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,zone TEXT NOT NULL,is_default INTEGER NOT NULL DEFAULT 0);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_address_default ON address_book(user_id) WHERE is_default=1;
    CREATE INDEX IF NOT EXISTS idx_address_user ON address_book(user_id,id);
    CREATE TABLE IF NOT EXISTS message_reads(user_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,conversation_id INTEGER NOT NULL,last_id INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,kind,conversation_id));
    CREATE TABLE IF NOT EXISTS chatbot_inquiries(
        id INTEGER PRIMARY KEY,
        handoff_key TEXT NOT NULL,
        request_hash TEXT NOT NULL,
        chatbot_session_id TEXT NOT NULL,
        conversation_id INTEGER NOT NULL REFERENCES conversations(id),
        customer_id INTEGER NOT NULL REFERENCES users(id),
        product_id INTEGER REFERENCES products(id),
        order_item_id INTEGER REFERENCES order_items(id),
        store_id INTEGER REFERENCES stores(id),
        recipient TEXT NOT NULL CHECK(recipient IN ('admin','seller')),
        handoff_summary TEXT NOT NULL CHECK(length(handoff_summary)<=2500),
        last_message_id INTEGER NOT NULL REFERENCES chat_messages(id),
        status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','in_progress','resolved')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK(
            (recipient='admin' AND store_id IS NULL AND product_id IS NULL AND order_item_id IS NULL)
            OR (recipient='seller' AND store_id IS NOT NULL AND product_id IS NOT NULL)
        )
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_chatbot_inquiry_handoff
        ON chatbot_inquiries(customer_id,handoff_key);
    CREATE INDEX IF NOT EXISTS idx_chatbot_inquiry_store_status_updated
        ON chatbot_inquiries(store_id,status,updated_at DESC,id DESC);
    CREATE INDEX IF NOT EXISTS idx_chatbot_inquiry_customer_updated
        ON chatbot_inquiries(customer_id,updated_at DESC,id DESC);
    CREATE INDEX IF NOT EXISTS idx_ticket_messages_read ON ticket_messages(ticket_id,id,author_id);
    CREATE INDEX IF NOT EXISTS idx_chat_messages_read ON chat_messages(conversation_id,id,sender_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_owner_updated ON support_tickets(owner_id,id);
    CREATE TABLE IF NOT EXISTS product_translations(product_id INTEGER NOT NULL REFERENCES products(id),lang TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL,PRIMARY KEY(product_id,lang));
    """)


def integer(v, minimum=1, maximum=10**12):
    if type(v) != int or not minimum <= v <= maximum:
        raise core.Invalid("Invalid number")
    return v


def scope(db, user, requested=""):
    if user["role"] == "admin":
        if requested:
            try:
                sid = int(requested)
            except ValueError:
                raise core.Invalid("Invalid store")
            if sid <= 0:
                raise core.Invalid("Invalid store")
            return "i.store_id=?", [sid]
        return "1=1", []
    store = (
        {"id": user["store_id"]}
        if isinstance(user, dict) and user.get("actual_role") == "seller_staff"
        else db.execute(
            "SELECT id FROM stores WHERE user_id=?", (user["id"],)
        ).fetchone()
    )
    return "i.store_id=?", [store["id"] if store else -1]


def inquiry_scope(h, db, user, requested_store=""):
    if user["role"] == "admin":
        if not requested_store:
            return "1=1", []
        try:
            store_id = int(requested_store)
        except ValueError:
            raise core.Invalid("Invalid store")
        if store_id <= 0:
            raise core.Invalid("Invalid store")
        if not db.execute("SELECT 1 FROM stores WHERE id=?", (store_id,)).fetchone():
            raise core.Invalid("Store not found", 404)
        return "i.store_id=?", [store_id]
    if user["role"] != "seller":
        raise core.Invalid("Seller or admin required", 403)
    store = h.seller_store(db)
    return (
        "i.recipient='seller' AND i.product_id IS NOT NULL AND i.store_id=?",
        [store["id"] if store else -1],
    )


def scoped_inquiry(h, db, user, inquiry_id):
    row = db.execute(
        """SELECT i.id,i.conversation_id,i.customer_id,i.product_id,i.order_item_id,
        i.store_id,i.recipient,i.handoff_summary,i.last_message_id,i.status,
        i.created_at,i.updated_at,u.fullname customer_name,p.name product_name,
        CASE WHEN i.order_item_id IS NOT NULL THEN
            (SELECT o.status || ' · ' || oi.product_name
             FROM order_items oi JOIN orders o ON o.id=oi.order_id
             WHERE oi.id=i.order_item_id AND o.customer_id=i.customer_id)
            ELSE NULL END order_context,
        s.name store_name
        FROM chatbot_inquiries i JOIN users u ON u.id=i.customer_id
        LEFT JOIN products p ON p.id=i.product_id
        LEFT JOIN stores s ON s.id=i.store_id
        WHERE i.id=?""",
        (inquiry_id,),
    ).fetchone()
    if not row:
        raise core.Invalid("Inquiry not found", 404)
    if user["role"] == "seller":
        store = h.seller_store(db)
        if (
            not store
            or row["recipient"] != "seller"
            or row["product_id"] is None
            or row["store_id"] != store["id"]
        ):
            raise core.Invalid("Inquiry not found", 404)
    return row


def conversation(h, db, user, kind, cid):
    if kind == "ticket":
        record = db.execute(
            "SELECT * FROM support_tickets WHERE id=?", (cid,)
        ).fetchone()
        if not record:
            raise core.Invalid("Conversation not found", 404)
        if user["role"] != "admin" and record["owner_id"] != user["id"]:
            raise core.Invalid("Access denied", 403)
        return record, "ticket_messages", "ticket_id", "author_id"
    if kind == "chat":
        record = db.execute("SELECT * FROM conversations WHERE id=?", (cid,)).fetchone()
        if not h.chat_access(db, user, record):
            raise core.Invalid("Access denied", 403)
        return record, "chat_messages", "conversation_id", "sender_id"
    raise core.Invalid("Invalid conversation kind")


def unread(db, uid, kind, cid, table, fk, author):
    row = db.execute(
        "SELECT last_id FROM message_reads WHERE user_id=? AND kind=? AND conversation_id=?",
        (uid, kind, cid),
    ).fetchone()
    return db.execute(
        f"SELECT count(*) FROM {table} WHERE {fk}=? AND id>? AND {author}!=?",
        (cid, row[0] if row else 0, uid),
    ).fetchone()[0]


def inbox(h, db, user):
    rows = db.execute(
        "SELECT t.*,u.fullname owner_name FROM support_tickets t JOIN users u ON u.id=t.owner_id "
        + ("" if user["role"] == "admin" else "WHERE t.owner_id=? ")
        + "ORDER BY t.updated_at DESC,t.id DESC LIMIT 100",
        [] if user["role"] == "admin" else [user["id"]],
    ).fetchall()
    result = []
    for t in rows:
        last = db.execute(
            "SELECT body,created_at FROM ticket_messages WHERE ticket_id=? ORDER BY id DESC LIMIT 1",
            (t["id"],),
        ).fetchone()
        result.append(
            {
                **dict(t),
                "channel": "ticket",
                "unread": unread(
                    db,
                    user["id"],
                    "ticket",
                    t["id"],
                    "ticket_messages",
                    "ticket_id",
                    "author_id",
                ),
                "preview": last["body"][:140] if last else "",
            }
        )
    if user["role"] == "customer":
        clause = "c.customer_id=?"
        parameters = [user["id"]]
    elif user["role"] == "seller":
        store = h.seller_store(db)
        clause = "c.kind='seller' AND c.store_id=?"
        parameters = [store["id"] if store else -1]
    else:
        clause = "c.kind='support'"
        parameters = []
    chats = db.execute(
        "SELECT c.*,s.name store_name,u.fullname customer_name FROM conversations c LEFT JOIN stores s ON s.id=c.store_id JOIN users u ON u.id=c.customer_id WHERE "
        + clause
        + " ORDER BY c.id DESC LIMIT 200",
        parameters,
    ).fetchall()
    for c in chats:
        if not h.chat_access(db, user, c):
            continue
        last = db.execute(
            "SELECT body,created_at FROM chat_messages WHERE conversation_id=? ORDER BY id DESC LIMIT 1",
            (c["id"],),
        ).fetchone()
        result.append(
            {
                **dict(c),
                "channel": "chat",
                "subject": (
                    "BongoraBD Support"
                    if c["kind"] == "support"
                    else (
                        c["store_name"]
                        if user["role"] == "customer"
                        else c["customer_name"]
                    )
                ),
                "owner_name": c["customer_name"],
                "status": "open",
                "unread": unread(
                    db,
                    user["id"],
                    "chat",
                    c["id"],
                    "chat_messages",
                    "conversation_id",
                    "sender_id",
                ),
                "preview": last["body"][:140] if last else "",
                "updated_at": last["created_at"] if last else c["created_at"],
            }
        )
    return sorted(result, key=lambda x: (x["updated_at"], x["id"]), reverse=True)


def dates(q, where, args):
    for key, op in [("from", ">="), ("to", "<=")]:
        value = q.get(key, [""])[0]
        if value:
            try:
                datetime.strptime(value, "%Y-%m-%d")
            except ValueError:
                raise core.Invalid("Invalid date")
            where.append("substr(o.created_at,1,10)" + op + "?")
            args.append(value)


def handle_get(h, route, connect):
    if not route.startswith("/api/experience/"):
        return False
    try:
        with connect() as db:
            user = core.user_required(h, db, ("customer", "seller", "admin"))
            q = parse_qs(urlsplit(h.path).query)
            if route == "/api/experience/translations":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                try:
                    pid = int(q.get("product_id", ["0"])[0])
                except ValueError:
                    raise core.Invalid("Invalid product")
                result = {
                    "translations": [
                        dict(r)
                        for r in db.execute(
                            "SELECT * FROM product_translations WHERE product_id=?",
                            (pid,),
                        )
                    ]
                }
            elif route == "/api/experience/inquiries":
                if user["role"] not in ("admin", "seller"):
                    raise core.Invalid("Seller or admin required", 403)
                where_scope, args = inquiry_scope(
                    h, db, user, q.get("store", [""])[0]
                )
                if q.get("id"):
                    try:
                        inquiry_id = int(q["id"][0])
                    except ValueError:
                        raise core.Invalid("Invalid inquiry")
                    inquiry = scoped_inquiry(h, db, user, integer(inquiry_id))
                    result = {
                        "viewer_role": user["role"],
                        "inquiry": {
                            key: inquiry[key]
                            for key in (
                                "id",
                                "conversation_id",
                                "customer_name",
                                "product_id",
                                "product_name",
                                "order_item_id",
                                "order_context",
                                "store_id",
                                "store_name",
                                "recipient",
                                "handoff_summary",
                                "status",
                                "created_at",
                                "updated_at",
                            )
                        },
                        "messages": [
                            {
                                "id": inquiry["last_message_id"],
                                "sender_name": "Handoff summary",
                                "body": inquiry["handoff_summary"],
                                "created_at": inquiry["created_at"],
                            }
                        ],
                    }
                else:
                    where = [where_scope]
                    status = q.get("status", [""])[0]
                    if status:
                        if status not in ("new", "in_progress", "resolved"):
                            raise core.Invalid("Invalid inquiry status")
                        where.append("i.status=?")
                        args.append(status)
                    term = q.get("q", [""])[0].strip()[:100]
                    if term:
                        where.append(
                            "(u.fullname LIKE ? OR p.name LIKE ? OR s.name LIKE ? OR i.handoff_summary LIKE ?)"
                        )
                        args.extend(["%" + term + "%"] * 4)
                    try:
                        page = int(q.get("page", ["1"])[0])
                        limit = int(q.get("limit", ["25"])[0])
                    except ValueError:
                        raise core.Invalid("Invalid inquiry page")
                    if not 1 <= page <= 100000 or not 1 <= limit <= 100:
                        raise core.Invalid("Invalid inquiry page")
                    joined = (
                        " FROM chatbot_inquiries i JOIN users u ON u.id=i.customer_id "
                        "LEFT JOIN products p ON p.id=i.product_id "
                        "LEFT JOIN stores s ON s.id=i.store_id WHERE "
                        + " AND ".join(where)
                    )
                    total = db.execute(
                        "SELECT count(*)" + joined, args
                    ).fetchone()[0]
                    rows = db.execute(
                        """SELECT i.id,i.conversation_id,u.fullname customer_name,
                        i.product_id,p.name product_name,i.order_item_id,i.store_id,
                        s.name store_name,i.recipient,
                        CASE WHEN i.order_item_id IS NOT NULL THEN
                            (SELECT o.status || ' · ' || oi.product_name
                             FROM order_items oi JOIN orders o ON o.id=oi.order_id
                             WHERE oi.id=i.order_item_id AND o.customer_id=i.customer_id)
                            ELSE NULL END order_context,
                        substr(i.handoff_summary,1,160) summary_preview,i.status,
                        i.created_at,i.updated_at"""
                        + joined
                        + " ORDER BY i.updated_at DESC,i.id DESC LIMIT ? OFFSET ?",
                        args + [limit, (page - 1) * limit],
                    ).fetchall()
                    result = {
                        "viewer_role": user["role"],
                        "inquiries": [dict(row) for row in rows],
                        "total": total,
                        "page": page,
                        "pages": max(1, (total + limit - 1) // limit),
                        "limit": limit,
                    }
            elif route == "/api/experience/inbox":
                result = {"conversations": inbox(h, db, user)}
            elif route == "/api/experience/unread":
                result = {"unread": sum(c["unread"] for c in inbox(h, db, user))}
            elif route == "/api/experience/messages":
                try:
                    cid = int(q.get("id", ["0"])[0])
                    before = int(q.get("before", ["9223372036854775807"])[0])
                except ValueError:
                    raise core.Invalid("Invalid conversation")
                kind = q.get("kind", ["ticket"])[0]
                record, table, fk, author = conversation(h, db, user, kind, cid)
                rows = db.execute(
                    f"SELECT m.id,m.{author} author_id,m.body,m.created_at,u.fullname,u.role FROM {table} m JOIN users u ON u.id=m.{author} WHERE m.{fk}=? AND m.id<? ORDER BY m.id DESC LIMIT 100",
                    (cid, before),
                ).fetchall()
                result = {
                    "messages": [dict(m) for m in reversed(rows)],
                    "conversation": dict(record),
                    "older_before": rows[-1]["id"] if len(rows) == 100 else None,
                }
            elif route == "/api/experience/profile":
                if user["role"] != "customer":
                    raise core.Invalid("Customer profile required", 403)
                profile = db.execute(
                    "SELECT phone,delivery_address,delivery_zone FROM customer_profiles WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                media = db.execute(
                    "SELECT avatar,cover FROM profile_media WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                addresses = [
                    dict(r)
                    for r in db.execute(
                        "SELECT * FROM address_book WHERE user_id=? ORDER BY is_default DESC,id DESC",
                        (user["id"],),
                    )
                ]
                reviews = [
                    dict(r)
                    for r in db.execute(
                        "SELECT id,target_type,target_id,rating,body,created_at FROM customer_reviews WHERE author_id=? AND deleted_at IS NULL ORDER BY id DESC LIMIT 50",
                        (user["id"],),
                    )
                ]
                counts = {
                    key: db.execute(sql, (user["id"],)).fetchone()[0]
                    for key, sql in [
                        ("orders", "SELECT count(*) FROM orders WHERE customer_id=?"),
                        ("wishlist", "SELECT count(*) FROM wishlists WHERE user_id=?"),
                    ]
                }
                result = {
                    "profile": {
                        **dict(user),
                        **(dict(profile) if profile else {}),
                        **(dict(media) if media else {"avatar": "", "cover": ""}),
                    },
                    "addresses": addresses,
                    "reviews": reviews,
                    "counts": counts,
                }
            elif route == "/api/experience/orders":
                if user["role"] not in ("seller", "admin"):
                    raise core.Invalid("Seller or admin required", 403)
                where0, args = scope(db, user, q.get("store", [""])[0])
                where = [where0]
                dates(q, where, args)
                status = q.get("status", [""])[0]
                if status:
                    if status not in (
                        "placed",
                        "processing",
                        "shipped",
                        "delivered",
                        "cancelled",
                    ):
                        raise core.Invalid("Invalid order status")
                    where.append("i.status=?")
                    args.append(status)
                term = q.get("q", [""])[0].strip()[:100]
                if term:
                    where.append(
                        "(i.product_name LIKE ? OR o.customer_name LIKE ? OR CAST(o.id AS TEXT)=?)"
                    )
                    args.extend(["%" + term + "%", "%" + term + "%", term])
                try:
                    page = max(1, min(100000, int(q.get("page", ["1"])[0])))
                except ValueError:
                    raise core.Invalid("Invalid page")
                joined = (
                    " FROM order_items i JOIN orders o ON o.id=i.order_id JOIN stores s ON s.id=i.store_id LEFT JOIN products p ON p.id=i.product_id WHERE "
                    + " AND ".join(where)
                )
                total = db.execute("SELECT count(*)" + joined, args).fetchone()[0]
                summary = dict(
                    db.execute(
                        "SELECT count(*) items,COALESCE(sum(CASE WHEN i.status!='cancelled' THEN i.line_total_paisa ELSE 0 END),0) active_value_paisa,COALESCE(sum(CASE WHEN i.status='delivered' THEN 1 ELSE 0 END),0) delivered"
                        + joined,
                        args,
                    ).fetchone()
                )
                rows = db.execute(
                    "SELECT i.*,i.id item_id,o.created_at,o.customer_name,o.phone,o.delivery_address,o.payment_method,s.name store_name,p.image_name"
                    + joined
                    + " ORDER BY i.id DESC LIMIT 20 OFFSET ?",
                    args + [(page - 1) * 20],
                ).fetchall()
                result = {
                    "orders": [dict(r) for r in rows],
                    "total": total,
                    "page": page,
                    "pages": max(1, (total + 19) // 20),
                    "summary": summary,
                }
            elif route == "/api/experience/finance":
                if user["role"] not in ("seller", "admin"):
                    raise core.Invalid("Seller or admin required", 403)
                w, args = scope(db, user, q.get("store", [""])[0])
                where = [w]
                dates(q, where, args)
                joined = (
                    " FROM order_items i JOIN orders o ON o.id=i.order_id WHERE "
                    + " AND ".join(where)
                )
                sales = dict(
                    db.execute(
                        "SELECT COALESCE(sum(CASE WHEN i.status!='cancelled' THEN i.line_total_paisa ELSE 0 END),0) sales_paisa,COALESCE(sum(CASE WHEN i.status!='cancelled' AND NOT EXISTS(SELECT 1 FROM financial_entries f WHERE f.item_id=i.id AND f.kind='collection') THEN i.line_total_paisa ELSE 0 END),0) pending_cod_paisa"
                        + joined,
                        args,
                    ).fetchone()
                )
                entries = [
                    dict(r)
                    for r in db.execute(
                        "SELECT f.*,i.order_id,s.name store_name FROM financial_entries f JOIN order_items i ON i.id=f.item_id JOIN orders o ON o.id=i.order_id JOIN stores s ON s.id=i.store_id WHERE "
                        + " AND ".join(where)
                        + " ORDER BY f.id DESC LIMIT 500",
                        args,
                    )
                ]
                # Totals are computed over all matches, not the displayed 500 entries.
                totals = dict(
                    db.execute(
                        "SELECT COALESCE(sum(CASE WHEN f.kind='collection' THEN f.gross_paisa ELSE 0 END),0) collected_paisa,COALESCE(sum(CASE WHEN f.kind='refund' THEN -f.gross_paisa ELSE 0 END),0) refunded_paisa,COALESCE(sum(f.commission_paisa),0) commission_paisa,COALESCE(sum(f.net_paisa),0) seller_net_paisa FROM financial_entries f JOIN order_items i ON i.id=f.item_id JOIN orders o ON o.id=i.order_id WHERE "
                        + " AND ".join(where),
                        args,
                    ).fetchone()
                )
                result = {
                    "summary": {**sales, **totals},
                    "entries": entries,
                    "scope": "Filters use order placement dates. Merchandise amounts exclude order shipping. Available balances and payout reservations are all-time.",
                    "stores": (
                        [
                            dict(r)
                            for r in db.execute(
                                "SELECT id,name FROM stores ORDER BY name LIMIT 1000"
                            )
                        ]
                        if user["role"] == "admin"
                        else []
                    ),
                }
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def handle_post(h, route, data, connect):
    if not route.startswith("/api/experience/"):
        return False
    response = {"message": "Saved successfully"}
    try:
        with connect() as db:
            user = core.user_required(h, db, ("customer", "seller", "admin"))
            if route == "/api/experience/inquiry-status":
                if user["role"] not in ("admin", "seller"):
                    raise core.Invalid("Seller or admin required", 403)
                inquiry_id = integer(data.get("inquiry_id"))
                status = data.get("status")
                if status not in ("new", "in_progress", "resolved"):
                    raise core.Invalid("Invalid inquiry status")
                db.execute("BEGIN IMMEDIATE")
                inquiry = scoped_inquiry(h, db, user, inquiry_id)
                updated_at = inquiry["updated_at"]
                if inquiry["status"] != status:
                    updated_at = now()
                    db.execute(
                        "UPDATE chatbot_inquiries SET status=?,updated_at=? WHERE id=?",
                        (status, updated_at, inquiry_id),
                    )
                    core.audit(
                        db, user, "chatbot_inquiry_status_updated", inquiry_id
                    )
                response = {
                    "inquiry_id": inquiry_id,
                    "status": status,
                    "updated_at": updated_at,
                }
            elif route == "/api/experience/read":
                cid = integer(data.get("id"))
                kind = data.get("kind")
                last = integer(data.get("last_id"), 0)
                record, table, fk, author = conversation(h, db, user, kind, cid)
                cap = db.execute(
                    f"SELECT COALESCE(max(id),0) FROM {table} WHERE {fk}=?", (cid,)
                ).fetchone()[0]
                if last > cap:
                    raise core.Invalid("Read position exceeds message history")
                db.execute(
                    "INSERT INTO message_reads VALUES(?,?,?,?) ON CONFLICT(user_id,kind,conversation_id) DO UPDATE SET last_id=max(last_id,excluded.last_id)",
                    (user["id"], kind, cid, last),
                )
            elif route == "/api/experience/media":
                if user["role"] != "customer":
                    raise core.Invalid("Customer profile required", 403)
                kind = data.get("kind")
                if kind not in ("avatar", "cover"):
                    raise core.Invalid("Invalid image type")
                import store_governance

                db.execute("BEGIN IMMEDIATE")
                previous = store_governance.check_media(
                    db, "user", user["id"], kind, data
                )
                try:
                    filename = h.save_cms_image(data.get("image_base64"), db)
                except (ValueError, TypeError):
                    raise core.Invalid("Use a valid PNG, JPEG or WebP under 1 MB")
                db.execute(
                    "INSERT OR IGNORE INTO profile_media(user_id) VALUES(?)",
                    (user["id"],),
                )
                db.execute(
                    f"UPDATE profile_media SET {kind}=? WHERE user_id=?",
                    (filename, user["id"]),
                )
                store_governance.media_event(
                    db, "user", user["id"], kind, previous, filename, user
                )
                core.audit(db, user, "profile_" + kind + "_updated", user["id"])
            elif route in ("/api/experience/address", "/api/experience/address-delete"):
                if user["role"] != "customer":
                    raise core.Invalid("Customer profile required", 403)
                db.execute("BEGIN IMMEDIATE")
                aid = data.get("id")
                old = None
                if aid is not None:
                    integer(aid)
                    old = db.execute(
                        "SELECT * FROM address_book WHERE id=? AND user_id=?",
                        (aid, user["id"]),
                    ).fetchone()
                    if not old:
                        raise core.Invalid("Address not found", 404)
                if route.endswith("address-delete"):
                    if not old:
                        raise core.Invalid("Address required")
                    db.execute(
                        "DELETE FROM address_book WHERE id=? AND user_id=?",
                        (aid, user["id"]),
                    )
                    if old["is_default"]:
                        following = db.execute(
                            "SELECT * FROM address_book WHERE user_id=? ORDER BY id LIMIT 1",
                            (user["id"],),
                        ).fetchone()
                        if following:
                            db.execute(
                                "UPDATE address_book SET is_default=1 WHERE id=?",
                                (following["id"],),
                            )
                        update_default(
                            db,
                            user["id"],
                            (
                                dict(following)
                                if following
                                else {
                                    "phone": old["phone"],
                                    "address": "",
                                    "zone": "outside",
                                }
                            ),
                        )
                else:
                    label = core.text(data, "label", 1, 40)
                    recipient = core.text(data, "recipient", 2, 100)
                    phone = core.text(data, "phone", 10, 16)
                    address = core.text(data, "address", 10, 400)
                    zone = data.get("zone")
                    if not re.fullmatch(r"\+?[0-9]{10,15}", phone) or zone not in (
                        "dhaka",
                        "outside",
                    ):
                        raise core.Invalid("Invalid delivery details")
                    default = data.get("is_default", False)
                    if type(default) != bool:
                        raise core.Invalid("Invalid default address")
                    if (
                        not old
                        and db.execute(
                            "SELECT count(*) FROM address_book WHERE user_id=?",
                            (user["id"],),
                        ).fetchone()[0]
                        >= 20
                    ):
                        raise core.Invalid("Maximum 20 addresses")
                    if not db.execute(
                        "SELECT 1 FROM address_book WHERE user_id=?", (user["id"],)
                    ).fetchone():
                        default = True
                    if old and old["is_default"]:
                        default = True
                    if default:
                        db.execute(
                            "UPDATE address_book SET is_default=0 WHERE user_id=?",
                            (user["id"],),
                        )
                    if old:
                        db.execute(
                            "UPDATE address_book SET label=?,recipient=?,phone=?,address=?,zone=?,is_default=? WHERE id=?",
                            (label, recipient, phone, address, zone, int(default), aid),
                        )
                    else:
                        db.execute(
                            "INSERT INTO address_book(user_id,label,recipient,phone,address,zone,is_default) VALUES(?,?,?,?,?,?,?)",
                            (
                                user["id"],
                                label,
                                recipient,
                                phone,
                                address,
                                zone,
                                int(default),
                            ),
                        )
                    if default:
                        update_default(
                            db,
                            user["id"],
                            {"phone": phone, "address": address, "zone": zone},
                        )
            elif route == "/api/experience/translation":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                pid = integer(data.get("product_id"))
                lang = data.get("lang")
                if lang not in ("en", "bn", "hi", "ar"):
                    raise core.Invalid("Invalid language")
                if not db.execute(
                    "SELECT 1 FROM products WHERE id=?", (pid,)
                ).fetchone():
                    raise core.Invalid("Product not found", 404)
                name = core.text(data, "name", 1, 120)
                description = core.text(data, "description", 1, 4000)
                db.execute(
                    "INSERT INTO product_translations VALUES(?,?,?,?) ON CONFLICT(product_id,lang) DO UPDATE SET name=excluded.name,description=excluded.description",
                    (pid, lang, name, description),
                )
                core.audit(db, user, "product_translation_saved", pid)
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, response)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def update_default(db, uid, a):
    db.execute(
        "INSERT INTO customer_profiles(user_id,phone,delivery_address,delivery_zone,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone,delivery_address=excluded.delivery_address,delivery_zone=excluded.delivery_zone,updated_at=excluded.updated_at",
        (uid, a["phone"], a["address"], a["zone"], now()),
    )
