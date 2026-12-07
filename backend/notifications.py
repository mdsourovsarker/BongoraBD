"""Private in-site notification feed and explicit consent; no external delivery."""

import json
import marketplace_services as core


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS notification_preferences(user_id INTEGER PRIMARY KEY REFERENCES users(id),product_alerts INTEGER NOT NULL DEFAULT 0,marketing_opt_in INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS consent_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),product_alerts INTEGER NOT NULL,marketing_opt_in INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS product_watches(user_id INTEGER NOT NULL REFERENCES users(id),product_id INTEGER NOT NULL REFERENCES products(id),last_price INTEGER NOT NULL,last_stock INTEGER NOT NULL,PRIMARY KEY(user_id,product_id));
 CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),event_key TEXT NOT NULL,title TEXT NOT NULL,url TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT,UNIQUE(user_id,event_key));
 CREATE INDEX IF NOT EXISTS idx_notification_user ON notifications(user_id,id);
 """)


def add(db, uid, key, title, url):
    db.execute(
        "INSERT OR IGNORE INTO notifications(user_id,event_key,title,url,created_at) VALUES(?,?,?,?,?)",
        (uid, key, title, url, core.now()),
    )


def watch_price(h, db, p):
    price = db.execute(
        "SELECT min(price_paisa) FROM product_variants WHERE product_id=? AND active=1",
        (p["id"],),
    ).fetchone()[0]
    price = price if price is not None else p["price_paisa"]
    discount = h.flash_discount(db, p["id"])
    return price * (100 - discount) // 100


def feed(db, user, h):
    uid = user["id"]
    role = user["role"]
    if role == "customer":
        where = "o.customer_id=?"
        args = [uid]
    elif role == "seller":
        where = "i.store_id IN (SELECT id FROM stores WHERE user_id=?)"
        args = [uid]
    else:
        where = "1=1"
        args = []
    for r in db.execute(
        "SELECT i.id,i.order_id,i.status FROM order_items i JOIN orders o ON o.id=i.order_id WHERE "
        + where
        + " ORDER BY i.id DESC LIMIT 100",
        args,
    ):
        add(
            db,
            uid,
            "order-" + str(r["id"]) + "-" + r["status"],
            "Order #" + str(r["order_id"]) + " · " + r["status"],
            "/orders.html" if role == "customer" else "/" + role + ".html",
        )
    pref = db.execute(
        "SELECT * FROM notification_preferences WHERE user_id=?", (uid,)
    ).fetchone()
    if pref and pref["product_alerts"]:
        for p in db.execute(
            "SELECT w.*,p.id,p.price_paisa,p.stock,p.name FROM product_watches w JOIN available_products p ON p.id=w.product_id WHERE w.user_id=? AND p.status='approved' LIMIT 100",
            (uid,),
        ).fetchall():
            event = None
            price = watch_price(h, db, p)
            if price < p["last_price"]:
                event = "Price decreased: " + p["name"]
            if p["stock"] > 0 and p["last_stock"] == 0:
                event = "Back in stock: " + p["name"]
            if event:
                add(
                    db,
                    uid,
                    "watch-" + str(p["product_id"]) + "-" + core.now(),
                    event,
                    "/product.html?id=" + str(p["product_id"]),
                )
            db.execute(
                "UPDATE product_watches SET last_price=?,last_stock=? WHERE user_id=? AND product_id=?",
                (price, p["stock"], uid, p["product_id"]),
            )
    return pref


def handle(h, route, data, connect):
    if not route.startswith("/api/notifications"):
        return False
    try:
        with connect() as db:
            user = core.user_required(h, db, ("customer", "seller", "admin"))
            uid = user["id"]
            db.execute("BEGIN IMMEDIATE")
            if data is None:
                if route != "/api/notifications":
                    raise core.Invalid("Not found", 404)
                pref = feed(db, user, h)
                result = {
                    "notifications": [
                        dict(r)
                        for r in db.execute(
                            "SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100",
                            (uid,),
                        )
                    ],
                    "unread": db.execute(
                        "SELECT count(*) FROM notifications WHERE user_id=? AND read_at IS NULL",
                        (uid,),
                    ).fetchone()[0],
                    "preferences": (
                        dict(pref)
                        if pref
                        else {"product_alerts": 0, "marketing_opt_in": 0}
                    ),
                    "watches": [
                        dict(r)
                        for r in db.execute(
                            "SELECT w.product_id,p.name FROM product_watches w JOIN available_products p ON p.id=w.product_id WHERE w.user_id=?",
                            (uid,),
                        )
                    ],
                    "scope": "In-site notifications only; evaluated when you open or refresh this page. Latest 100 order items and 100 watched approved products. Price alerts compare the lowest active-variant price (or standard product price), including currently scheduled flash discounts; they do not promise availability of a particular size/color. Email/SMS: Not Connected.",
                }
            elif route == "/api/notifications/preferences":
                a = data.get("product_alerts")
                m = data.get("marketing_opt_in")
                if type(a) != bool or type(m) != bool:
                    raise core.Invalid("Explicit preference choices required")
                db.execute(
                    "INSERT INTO notification_preferences VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET product_alerts=excluded.product_alerts,marketing_opt_in=excluded.marketing_opt_in,updated_at=excluded.updated_at",
                    (uid, int(a), int(m), core.now()),
                )
                db.execute(
                    "INSERT INTO consent_history(user_id,product_alerts,marketing_opt_in,created_at) VALUES(?,?,?,?)",
                    (uid, int(a), int(m), core.now()),
                )
                if not m:
                    db.execute(
                        "UPDATE email_outbox SET status='withdrawn',subject='',body='' WHERE user_id=? AND status='queued'",
                        (uid,),
                    )
                result = {"message": "Preferences saved. No external messages sent."}
            elif route == "/api/notifications/watch":
                if user["role"] != "customer":
                    raise core.Invalid("Customer required", 403)
                pid = core.integer(data, "product_id")
                enabled = data.get("enabled")
                if type(enabled) != bool:
                    raise core.Invalid("Explicit alert choice required")
                if not enabled:
                    db.execute(
                        "DELETE FROM product_watches WHERE user_id=? AND product_id=?",
                        (uid, pid),
                    )
                else:
                    p = db.execute(
                        "SELECT p.* FROM products p JOIN wishlists w ON w.product_id=p.id WHERE w.user_id=? AND p.id=? AND p.status='approved'",
                        (uid, pid),
                    ).fetchone()
                    if not p:
                        raise core.Invalid(
                            "Save this approved product to your wishlist first", 409
                        )
                    if (
                        db.execute(
                            "SELECT count(*) FROM product_watches WHERE user_id=?",
                            (uid,),
                        ).fetchone()[0]
                        >= 100
                    ):
                        raise core.Invalid("Maximum 100 watches", 409)
                    db.execute(
                        "INSERT OR IGNORE INTO product_watches VALUES(?,?,?,?)",
                        (uid, pid, watch_price(h, db, p), p["stock"]),
                    )
                result = {
                    "message": "Product alert preference saved. Enable product alerts in notification preferences to receive in-site updates."
                }
            elif route == "/api/notifications/read":
                nid = core.integer(data, "id")
                db.execute(
                    "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?",
                    (core.now(), nid, uid),
                )
                result = {"message": "Marked as read"}
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
