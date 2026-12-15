"""Storefronts, scoped operational reporting, commission receivables and notices."""

import json, re, hashlib
from urllib.parse import parse_qs, urlsplit, quote
from html import escape
from datetime import datetime, timezone, timedelta
import marketplace_services as core
import professional


def now():
    return datetime.now(timezone.utc).isoformat()


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS business_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS store_branding(store_id INTEGER PRIMARY KEY REFERENCES stores(id),avatar TEXT NOT NULL DEFAULT '',banner TEXT NOT NULL DEFAULT '');
 CREATE TABLE IF NOT EXISTS commission_receipts(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0),payment_date TEXT NOT NULL,method TEXT NOT NULL,reference TEXT NOT NULL,request_key TEXT NOT NULL,payload_hash TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(store_id,request_key));
 CREATE TRIGGER IF NOT EXISTS commission_receipt_no_update BEFORE UPDATE ON commission_receipts BEGIN SELECT RAISE(ABORT,'Receipt is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS commission_receipt_no_delete BEFORE DELETE ON commission_receipts BEGIN SELECT RAISE(ABORT,'Receipt is immutable'); END;
 CREATE TABLE IF NOT EXISTS seller_notices(id INTEGER PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',author_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS seller_notice_recipients(notice_id INTEGER NOT NULL REFERENCES seller_notices(id),store_id INTEGER NOT NULL REFERENCES stores(id),read_at TEXT,PRIMARY KEY(notice_id,store_id));
 CREATE INDEX IF NOT EXISTS idx_notices_store ON seller_notice_recipients(store_id,notice_id);
 """)
    professional.init_schema(db)
    if not db.execute(
        "SELECT 1 FROM business_migrations WHERE version='013_official_commission'"
    ).fetchone():
        db.execute(
            "INSERT INTO website_settings VALUES('commission_bps','500') ON CONFLICT(setting_key) DO UPDATE SET setting_value='500'"
        )
        db.execute("INSERT INTO business_migrations VALUES('013_official_commission')")


def store_id(db, user, requested=None):
    if user["role"] == "admin":
        try:
            sid = int(requested or 0)
        except (ValueError, TypeError):
            raise core.Invalid("Invalid store")
        if sid and not db.execute("SELECT 1 FROM stores WHERE id=?", (sid,)).fetchone():
            raise core.Invalid("Store not found", 404)
        return sid
    row = db.execute("SELECT id FROM stores WHERE user_id=?", (user["id"],)).fetchone()
    if not row:
        raise core.Invalid("Approved store required", 403)
    if requested not in (None, "", 0, "0") and str(requested) != str(row["id"]):
        raise core.Invalid("Not your store", 403)
    return row["id"]


def commission(db, sid):
    args = [sid] if sid else []
    where = " WHERE s.store_id=?" if sid else ""
    accrued = db.execute(
        "SELECT COALESCE(sum(CASE WHEN i.status='delivered' AND NOT EXISTS(SELECT 1 FROM financial_entries f WHERE f.item_id=i.id AND f.kind='refund') THEN s.commission_paisa ELSE 0 END),0) FROM sale_snapshots s JOIN order_items i ON i.id=s.item_id"
        + where,
        args,
    ).fetchone()[0]
    withheld = db.execute(
        "SELECT COALESCE(sum(commission_paisa),0) FROM financial_entries"
        + (" WHERE store_id=?" if sid else ""),
        args,
    ).fetchone()[0]
    paid = db.execute(
        "SELECT COALESCE(sum(amount_paisa),0) FROM commission_receipts WHERE id NOT IN (SELECT receipt_id FROM commission_reversals)"
        + (" AND store_id=?" if sid else ""),
        args,
    ).fetchone()[0]
    return {
        "earned_paisa": accrued,
        "withheld_paisa": withheld,
        "manual_paid_paisa": paid,
        "balance_paisa": accrued - withheld - paid,
        "due_paisa": max(0, accrued - withheld - paid),
        "credit_paisa": max(0, withheld + paid - accrued),
    }


def handle_get(h, route, connect):
    if professional.handle_get(h, route, connect):
        return True
    if not route.startswith("/api/business/"):
        return False
    try:
        with connect() as db:
            q = parse_qs(urlsplit(h.path).query)
            if route == "/api/business/storefront":
                try:
                    sid = int(q.get("id", ["0"])[0])
                    page = max(1, min(100000, int(q.get("page", ["1"])[0])))
                except ValueError:
                    raise core.Invalid("Invalid store")
                row = db.execute(
                    "SELECT s.*,b.avatar,b.banner FROM stores s JOIN users u ON u.id=s.user_id LEFT JOIN store_branding b ON b.store_id=s.id WHERE s.id=? AND u.role='seller' AND NOT EXISTS(SELECT 1 FROM account_states a WHERE a.user_id=u.id AND a.active=0)",
                    (sid,),
                ).fetchone()
                if not row:
                    raise core.Invalid("Store not found", 404)
                where = ["p.store_id=?", "p.status='approved'"]
                args = [sid]
                term = q.get("q", [""])[0][:100]
                category = q.get("category", [""])[0][:90]
                if term:
                    where.append("(p.name LIKE ? OR p.description LIKE ?)")
                    args += ["%" + term + "%", "%" + term + "%"]
                if category:
                    where.append("p.category=?")
                    args.append(category)
                clause = " WHERE " + " AND ".join(where)
                total = db.execute(
                    "SELECT count(*) FROM products p" + clause, args
                ).fetchone()[0]
                sort = {
                    "new": "p.id DESC",
                    "low": "p.price_paisa,p.id",
                    "high": "p.price_paisa DESC,p.id",
                }.get(q.get("sort", ["new"])[0], "p.id DESC")
                products = [
                    dict(r)
                    for r in db.execute(
                        "SELECT p.id,p.product_code,p.name,p.category,p.price_paisa,p.stock,p.image_name FROM products p"
                        + clause
                        + " ORDER BY "
                        + sort
                        + " LIMIT 24 OFFSET ?",
                        args + [(page - 1) * 24],
                    )
                ]
                result = {
                    "store": dict(row),
                    "products": products,
                    "total": total,
                    "page": page,
                    "pages": max(1, (total + 23) // 24),
                    "categories": [
                        r[0]
                        for r in db.execute(
                            "SELECT DISTINCT category FROM products WHERE store_id=? AND status='approved' ORDER BY category",
                            (sid,),
                        )
                    ],
                    "reviews": core.public_reviews(
                        db, "seller", sid, h.current_user(db)
                    ),
                }
            else:
                user = core.user_required(h, db, ("admin", "seller"))
                sid = store_id(db, user, q.get("store", [""])[0])
                if route == "/api/business/dashboard":
                    counts = {
                        r["status"]: r["n"]
                        for r in db.execute(
                            "SELECT status,count(*) n FROM products"
                            + (" WHERE store_id=?" if sid else "")
                            + " GROUP BY status",
                            ([sid] if sid else []),
                        )
                    }
                    result = {
                        "products": {**counts, "total": sum(counts.values())},
                        "order_count": db.execute(
                            "SELECT count(DISTINCT order_id) FROM order_items"
                            + (" WHERE store_id=?" if sid else ""),
                            ([sid] if sid else []),
                        ).fetchone()[0],
                    }
                    if user["role"] == "admin":
                        result["seller_count"] = db.execute(
                            "SELECT count(*) FROM stores s JOIN users u ON u.id=s.user_id WHERE u.role='seller'"
                        ).fetchone()[0]
                        result["pending_sellers"] = db.execute(
                            "SELECT count(*) FROM seller_applications WHERE status='pending'"
                        ).fetchone()[0]
                elif route == "/api/business/insights":
                    try:
                        days = int(q.get("days", ["30"])[0])
                    except (TypeError, ValueError):
                        raise core.Invalid("Invalid date range")
                    if days not in (7, 30, 90):
                        raise core.Invalid("Date range must be 7, 30 or 90 days")

                    today = (datetime.now(timezone.utc) + timedelta(hours=6)).date()
                    current_from = today - timedelta(days=days - 1)
                    previous_to = current_from - timedelta(days=1)
                    previous_from = previous_to - timedelta(days=days - 1)
                    sales_expression = (
                        "CASE WHEN i.status!='cancelled' THEN i.line_total_paisa+"
                        "COALESCE((SELECT sum(f.gross_paisa) FROM financial_entries f "
                        "WHERE f.item_id=i.id AND f.kind='refund'),0) ELSE 0 END"
                    )

                    def date_scope(start, end):
                        clauses = [
                            "date(o.created_at,'+6 hours') BETWEEN ? AND ?"
                        ]
                        values = [start.isoformat(), end.isoformat()]
                        if sid:
                            clauses.append("i.store_id=?")
                            values.append(sid)
                        return " AND ".join(clauses), values

                    def totals(start, end):
                        where, values = date_scope(start, end)
                        row = db.execute(
                            "SELECT COALESCE(sum("
                            + sales_expression
                            + "),0) sales_paisa,"
                            "count(DISTINCT i.order_id) orders,"
                            "count(DISTINCT CASE WHEN i.status!='cancelled' "
                            "THEN i.order_id END) active_orders "
                            "FROM order_items i JOIN orders o ON o.id=i.order_id "
                            "WHERE "
                            + where,
                            values,
                        ).fetchone()
                        finance = db.execute(
                            "SELECT COALESCE(sum(f.gross_paisa),0) collected_paisa,"
                            "COALESCE(sum(CASE WHEN f.kind='refund' "
                            "THEN -f.gross_paisa ELSE 0 END),0) refunded_paisa,"
                            "COALESCE(sum(f.commission_paisa),0) commission_paisa "
                            "FROM financial_entries f JOIN order_items i ON i.id=f.item_id "
                            "JOIN orders o ON o.id=i.order_id WHERE "
                            + where,
                            values,
                        ).fetchone()
                        return {
                            "sales_paisa": row["sales_paisa"],
                            "orders": row["orders"],
                            "average_order_paisa": (
                                row["sales_paisa"] // row["active_orders"]
                                if row["active_orders"]
                                else 0
                            ),
                            **dict(finance),
                        }

                    summary = totals(current_from, today)
                    previous = totals(previous_from, previous_to)
                    where, values = date_scope(current_from, today)
                    daily_rows = db.execute(
                        "SELECT date(o.created_at,'+6 hours') order_date,"
                        "COALESCE(sum("
                        + sales_expression
                        + "),0) sales_paisa,"
                        "count(DISTINCT i.order_id) orders "
                        "FROM order_items i JOIN orders o ON o.id=i.order_id "
                        "WHERE "
                        + where
                        + " GROUP BY date(o.created_at,'+6 hours')",
                        values,
                    ).fetchall()
                    daily = {r["order_date"]: dict(r) for r in daily_rows}
                    series = []
                    for offset in range(days):
                        day = (current_from + timedelta(days=offset)).isoformat()
                        point = daily.get(
                            day,
                            {"sales_paisa": 0, "orders": 0},
                        )
                        series.append(
                            {
                                "date": day,
                                "sales_paisa": point["sales_paisa"],
                                "orders": point["orders"],
                            }
                        )
                    top_products = [
                        dict(r)
                        for r in db.execute(
                            "SELECT i.product_id,i.product_name,"
                            "COALESCE(p.category,'Uncategorized') category,"
                            "COALESCE(sum("
                            + sales_expression
                            + "),0) sales_paisa "
                            "FROM order_items i JOIN orders o ON o.id=i.order_id "
                            "LEFT JOIN products p ON p.id=i.product_id "
                            "WHERE "
                            + where
                            + " GROUP BY i.product_id,i.product_name,p.category "
                            "HAVING sum("
                            + sales_expression
                            + ")>0 ORDER BY sales_paisa DESC,i.product_name LIMIT 5",
                            values,
                        )
                    ]
                    top_categories = [
                        dict(r)
                        for r in db.execute(
                            "SELECT COALESCE(p.category,'Uncategorized') category,"
                            "COALESCE(sum("
                            + sales_expression
                            + "),0) sales_paisa "
                            "FROM order_items i JOIN orders o ON o.id=i.order_id "
                            "LEFT JOIN products p ON p.id=i.product_id "
                            "WHERE "
                            + where
                            + " GROUP BY COALESCE(p.category,'Uncategorized') HAVING sum("
                            + sales_expression
                            + ")>0 ORDER BY sales_paisa DESC,category LIMIT 5",
                            values,
                        )
                    ]
                    recent_orders = [
                        {
                            **dict(r),
                            "statuses": (
                                r["statuses"]
                                if r["status_count"] == 1
                                else "mixed"
                            ),
                        }
                        for r in db.execute(
                            "SELECT i.order_id,min(o.created_at) created_at,"
                            "min(date(o.created_at,'+6 hours')) order_date,"
                            "count(*) item_count,count(DISTINCT i.status) status_count,"
                            "group_concat(DISTINCT i.status) statuses,"
                            "COALESCE(sum("
                            + sales_expression
                            + "),0) sales_paisa "
                            "FROM order_items i JOIN orders o ON o.id=i.order_id "
                            "WHERE "
                            + where
                            + " GROUP BY i.order_id "
                            "ORDER BY max(o.created_at) DESC,i.order_id DESC LIMIT 6",
                            values,
                        )
                    ]
                    low_stock_where = (
                        " WHERE p.status='approved' AND p.stock<=5"
                        + (" AND p.store_id=?" if sid else "")
                    )
                    low_stock_args = [sid] if sid else []
                    low_products = [
                        {
                            **dict(r),
                            "sku": "",
                        }
                        for r in db.execute(
                            "SELECT p.id product_id,p.name,p.stock FROM products p"
                            + low_stock_where
                            + " ORDER BY p.stock,p.id LIMIT 5",
                            low_stock_args,
                        )
                    ]
                    low_variant_where = (
                        " WHERE p.status='approved' AND v.stock<=5"
                        + (" AND p.store_id=?" if sid else "")
                    )
                    low_variants = [
                        dict(r)
                        for r in db.execute(
                            "SELECT p.id product_id,p.name,v.stock,v.sku "
                            "FROM product_variants v JOIN products p "
                            "ON p.id=v.product_id"
                            + low_variant_where
                            + " ORDER BY v.stock,v.id LIMIT 5",
                            low_stock_args,
                        )
                    ]
                    low_stock_count = db.execute(
                        "SELECT (SELECT count(*) FROM products p WHERE "
                        "p.status='approved' AND p.stock<=5"
                        + (" AND p.store_id=?" if sid else "")
                        + ")+(SELECT count(*) FROM product_variants v "
                        "JOIN products p ON p.id=v.product_id WHERE "
                        "p.status='approved' AND v.stock<=5"
                        + (" AND p.store_id=?" if sid else "")
                        + ")",
                        ([sid, sid] if sid else []),
                    ).fetchone()[0]
                    pending_order_ids = (
                        "SELECT DISTINCT i.order_id FROM order_items i "
                        "JOIN orders o ON o.id=i.order_id WHERE "
                        + where
                        + " AND i.status IN ('placed','processing','shipped')"
                    )
                    pending_orders = db.execute(
                        "SELECT count(*) FROM (" + pending_order_ids + ")",
                        values,
                    ).fetchone()[0]
                    pending_order_scope = (
                        "i.order_id IN (" + pending_order_ids + ")"
                        + (" AND i.store_id=?" if sid else "")
                    )
                    pending_order_values = values + ([sid] if sid else [])
                    pending_orders_list = [
                        {
                            **dict(row),
                            "statuses": (
                                row["statuses"]
                                if row["status_count"] == 1
                                else "mixed"
                            ),
                        }
                        for row in db.execute(
                            "SELECT i.order_id,min(o.created_at) created_at,"
                            "min(date(o.created_at,'+6 hours')) order_date,"
                            "count(*) item_count,count(DISTINCT i.status) status_count,"
                            "group_concat(DISTINCT i.status) statuses,"
                            "group_concat(DISTINCT CASE WHEN i.status IN "
                            "('placed','processing','shipped') THEN i.status END) "
                            "pending_statuses,"
                            "sum(CASE WHEN i.status IN "
                            "('placed','processing','shipped') THEN 1 ELSE 0 END) "
                            "pending_item_count,"
                            "COALESCE(sum("
                            + sales_expression
                            + "),0) sales_paisa,"
                            "COALESCE(sum(CASE WHEN i.status IN "
                            "('placed','processing','shipped') THEN "
                            + sales_expression
                            + " ELSE 0 END),0) pending_sales_paisa "
                            "FROM order_items i JOIN orders o ON o.id=i.order_id "
                            "WHERE "
                            + pending_order_scope
                            + " GROUP BY i.order_id "
                            "ORDER BY min(o.created_at),i.order_id LIMIT 5",
                            pending_order_values,
                        )
                    ]
                    balance_stores = (
                        [sid]
                        if sid
                        else [
                            row["id"]
                            for row in db.execute(
                                "SELECT id FROM stores ORDER BY id"
                            )
                        ]
                    )
                    available_paisa = sum(
                        core.balance(db, store)["available_paisa"]
                        for store in balance_stores
                    )
                    result = {
                        "range": {
                            "days": days,
                            "from": current_from.isoformat(),
                            "to": today.isoformat(),
                        },
                        "summary": summary,
                        "previous": {
                            "sales_paisa": previous["sales_paisa"],
                            "orders": previous["orders"],
                        },
                        "series": series,
                        "pending_orders": pending_orders,
                        "pending_orders_list": pending_orders_list,
                        "low_stock_count": low_stock_count,
                        "low_stock": (low_products + low_variants)[:5],
                        "balance": {"available_paisa": available_paisa},
                        "top_products": top_products,
                        "top_categories": top_categories,
                        "recent_orders": recent_orders,
                        "scope": (
                            "Order dates use Bangladesh time. Merchandise sales "
                            "exclude shipping and cancelled items and deduct "
                            "recorded refunds. Collection and commission figures "
                            "include posted ledger entries only. Available seller "
                            "balances are all-time and are not transfers."
                        ),
                    }
                elif route == "/api/business/overview":
                    clauses = ["1=1"]
                    args = []
                    if sid:
                        clauses.append("i.store_id=?")
                        args.append(sid)
                    for name, op in [("from", ">="), ("to", "<=")]:
                        value = q.get(name, [""])[0]
                        if value:
                            try:
                                datetime.strptime(value, "%Y-%m-%d")
                            except ValueError:
                                raise core.Invalid("Invalid date")
                            clauses.append("date(o.created_at,'+6 hours')" + op + "?")
                            args.append(value)
                    category = q.get("category", [""])[0]
                    if category:
                        clauses.append("p.category=?")
                        args.append(category)
                    status = q.get("status", [""])[0]
                    if status:
                        if status not in (
                            "placed",
                            "processing",
                            "shipped",
                            "delivered",
                            "cancelled",
                        ):
                            raise core.Invalid("Invalid status")
                        clauses.append("i.status=?")
                        args.append(status)
                    groups = [
                        dict(r)
                        for r in db.execute(
                            "SELECT i.store_id,s.name store_name,i.status,count(*) item_count,count(DISTINCT i.order_id) order_count,COALESCE(sum(i.line_total_paisa),0) amount_paisa,COALESCE(sum((SELECT -f.gross_paisa FROM financial_entries f WHERE f.item_id=i.id AND f.kind='refund')),0) refund_paisa FROM order_items i JOIN orders o ON o.id=i.order_id JOIN stores s ON s.id=i.store_id LEFT JOIN products p ON p.id=i.product_id WHERE "
                            + " AND ".join(clauses)
                            + " GROUP BY i.store_id,i.status ORDER BY s.name,i.status",
                            args,
                        )
                    ]
                    stores = [
                        dict(r)
                        for r in db.execute(
                            "SELECT s.id,s.name,s.category,s.about,b.avatar,b.banner,(SELECT count(*) FROM products p WHERE p.store_id=s.id) product_count FROM stores s LEFT JOIN store_branding b ON b.store_id=s.id"
                            + (" WHERE s.id=?" if sid else "")
                            + " ORDER BY s.id",
                            ([sid] if sid else []),
                        )
                    ]
                    for s in stores:
                        s["commission"] = commission(db, s["id"])
                        s["order_count"] = db.execute(
                            "SELECT count(DISTINCT i.order_id) FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id WHERE "
                            + " AND ".join(clauses)
                            + " AND i.store_id=?",
                            args + [s["id"]],
                        ).fetchone()[0]
                    payment = q.get("payment", [""])[0]
                    if payment not in ("", "due", "paid", "partial"):
                        raise core.Invalid("Invalid payment filter")
                    if payment:
                        stores = [
                            s
                            for s in stores
                            if (
                                s["commission"]["due_paisa"] > 0
                                if payment == "due"
                                else (
                                    s["commission"]["due_paisa"] == 0
                                    if payment == "paid"
                                    else s["commission"]["due_paisa"] > 0
                                    and s["commission"]["manual_paid_paisa"]
                                    + s["commission"]["withheld_paisa"]
                                    > 0
                                )
                            )
                        ]
                    allowed = {s["id"] for s in stores}
                    groups = [g for g in groups if g["store_id"] in allowed]
                    cats = [
                        dict(r)
                        for r in db.execute(
                            "SELECT store_id,category,status,count(*) count FROM products"
                            + (" WHERE store_id=?" if sid else "")
                            + " GROUP BY store_id,category,status",
                            ([sid] if sid else []),
                        )
                        if r["store_id"] in allowed
                        and (not category or r["category"] == category)
                    ]
                    result = {
                        "user": dict(user),
                        "stores": stores,
                        "groups": groups,
                        "products": cats,
                        "commission": commission(db, sid),
                        "receipts": [
                            dict(r)
                            for r in db.execute(
                                "SELECT r.*,(SELECT reason FROM commission_reversals v WHERE v.receipt_id=r.id) reversal_reason FROM commission_receipts r"
                                + (" WHERE store_id=?" if sid else "")
                                + " ORDER BY id DESC LIMIT 200",
                                ([sid] if sid else []),
                            )
                        ],
                        "profile_media": dict(
                            db.execute(
                                "SELECT avatar,cover FROM profile_media WHERE user_id=?",
                                (user["id"],),
                            ).fetchone()
                            or {}
                        ),
                        "store_options": (
                            [
                                dict(r)
                                for r in db.execute(
                                    "SELECT id,name FROM stores ORDER BY name"
                                )
                            ]
                            if user["role"] == "admin"
                            else [{"id": s["id"], "name": s["name"]} for s in stores]
                        ),
                        "scope": "Order figures use selected filters and Bangladesh order dates. Commission and receipts are all-time; separate item counts and distinct order counts. Shipping is excluded.",
                    }
                elif route == "/api/business/notices":
                    if user["role"] == "admin":
                        notices = [
                            dict(r)
                            for r in db.execute(
                                "SELECT n.*,count(r.store_id) recipient_count,sum(CASE WHEN r.read_at IS NOT NULL THEN 1 ELSE 0 END) read_count FROM seller_notices n JOIN seller_notice_recipients r ON r.notice_id=n.id GROUP BY n.id ORDER BY n.id DESC LIMIT 100"
                            )
                        ]
                        for n in notices:
                            n["recipients"] = [
                                dict(r)
                                for r in db.execute(
                                    "SELECT r.store_id,s.name,r.read_at FROM seller_notice_recipients r JOIN stores s ON s.id=r.store_id WHERE notice_id=?",
                                    (n["id"],),
                                )
                            ]
                    else:
                        notices = [
                            dict(r)
                            for r in db.execute(
                                "SELECT n.*,r.read_at FROM seller_notices n JOIN seller_notice_recipients r ON r.notice_id=n.id WHERE r.store_id=? ORDER BY n.id DESC LIMIT 100",
                                (sid,),
                            )
                        ]
                    result = {"notices": notices}
                elif route == "/api/business/statement":
                    if not sid:
                        raise core.Invalid("Select a seller")
                    store = db.execute(
                        "SELECT name FROM stores WHERE id=?", (sid,)
                    ).fetchone()
                    c = commission(db, sid)
                    try:
                        receipt_page = int(q.get("page", ["1"])[0])
                    except ValueError:
                        raise core.Invalid("Invalid receipt page")
                    if not 1 <= receipt_page <= 100000:
                        raise core.Invalid("Invalid receipt page")
                    receipts = [
                        dict(r)
                        for r in db.execute(
                            "SELECT r.*,(SELECT reason FROM commission_reversals v WHERE v.receipt_id=r.id) reversal_reason FROM commission_receipts r WHERE store_id=? ORDER BY id DESC LIMIT 50 OFFSET ?",
                            (sid, (receipt_page - 1) * 50),
                        )
                    ]
                    title = "Commission Statement — " + store["name"]
                    lines = [
                        "Store #" + str(sid),
                        "Receipt page "
                        + str(receipt_page)
                        + " (up to 50 receipts); summary totals cover all records.",
                        "Generated " + now(),
                        "New-order commission: 5%; historical snapshots retain their original rate.",
                        "Earned on delivered, non-refunded merchandise: BDT %.2f"
                        % (c["earned_paisa"] / 100),
                        "Withheld from seller proceeds: BDT %.2f"
                        % (c["withheld_paisa"] / 100),
                        "Manually received: BDT %.2f" % (c["manual_paid_paisa"] / 100),
                        "Outstanding: BDT %.2f" % (c["due_paisa"] / 100),
                        "Credit: BDT %.2f" % (c["credit_paisa"] / 100),
                    ] + [
                        "Receipt #%s | %s | BDT %.2f | %s | %s"
                        % (
                            r["id"],
                            r["payment_date"],
                            r["amount_paisa"] / 100,
                            r["method"],
                            r["reference"]
                            + (
                                " [REVERSED: " + r["reversal_reason"] + "]"
                                if r["reversal_reason"]
                                else ""
                            ),
                        )
                        for r in receipts
                    ]
                    if q.get("format", ["html"])[0] == "pdf":
                        try:
                            from invoice_export import render_text_document

                            raw, mime = render_text_document(
                                title,
                                [
                                    "BongoraBD Commission Statement",
                                    *lines,
                                    "Not a tax invoice. References document payments made outside this application.",
                                ],
                            )
                        except ImportError:
                            raise core.Invalid(
                                "PDF dependency missing; install requirements-invoice.txt",
                                503,
                            )
                        h.send_response(200)
                        h.send_header("Content-Type", mime)
                        h.send_header("Cache-Control", "no-store")
                        h.send_header(
                            "Content-Disposition",
                            'attachment; filename="commission-store-'
                            + str(sid)
                            + '.pdf"',
                        )
                        h.send_header("Content-Length", str(len(raw)))
                        h.end_headers()
                        h.wfile.write(raw)
                        return True
                    h.send_text(
                        '<!doctype html><html><head><meta charset="utf-8"><title>'
                        + escape(title)
                        + '</title></head><body><main style="max-width:900px;margin:40px auto"><h1>'
                        + escape(title)
                        + "</h1>"
                        + "".join("<p>" + escape(l) + "</p>" for l in lines)
                        + (
                            '<a href="/api/business/statement?store='
                            + str(sid)
                            + "&amp;page="
                            + str(receipt_page - 1)
                            + '">Previous receipt page</a> '
                            if receipt_page > 1
                            else ""
                        )
                        + (
                            '<a href="/api/business/statement?store='
                            + str(sid)
                            + "&amp;page="
                            + str(receipt_page + 1)
                            + '">Next receipt page</a> '
                            if len(receipts) == 50
                            else ""
                        )
                        + '<button id="print-statement">Print / Save PDF</button><script>document.getElementById("print-statement").addEventListener("click",()=>window.print())</script><p>Commission statement, not a tax invoice. References document payments made outside this application.</p></main></body></html>'
                    )
                    return True
                else:
                    raise core.Invalid("Not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def handle_post(h, route, data, connect):
    if professional.handle_post(h, route, data, connect):
        return True
    if not route.startswith("/api/business/"):
        return False
    try:
        with connect() as db:
            user = core.user_required(h, db, ("admin", "seller"))
            db.execute("BEGIN IMMEDIATE")
            if route == "/api/business/profile-media":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                kind = data.get("kind")
                if kind not in ("avatar", "cover"):
                    raise core.Invalid("Invalid media")
                import store_governance

                previous = store_governance.check_media(
                    db, "user", user["id"], kind, data
                )
                try:
                    name = h.save_cms_image(data.get("image_base64"), db)
                except (TypeError, ValueError):
                    raise core.Invalid("Valid image under 1 MB required")
                db.execute(
                    "INSERT OR IGNORE INTO profile_media(user_id) VALUES(?)",
                    (user["id"],),
                )
                db.execute(
                    f"UPDATE profile_media SET {kind}=? WHERE user_id=?",
                    (name, user["id"]),
                )
                store_governance.media_event(
                    db, "user", user["id"], kind, previous, name, user
                )
                core.audit(db, user, "admin_profile_media", user["id"])
            elif route == "/api/business/branding":
                sid = store_id(db, user, data.get("store_id"))
                if not sid:
                    raise core.Invalid("Select store")
                kind = data.get("kind")
                if kind not in ("avatar", "banner"):
                    raise core.Invalid("Invalid media")
                import store_governance

                previous = store_governance.check_media(db, "store", sid, kind, data)
                try:
                    name = h.save_cms_image(data.get("image_base64"), db)
                except (ValueError, TypeError):
                    raise core.Invalid("Valid image under 1 MB required")
                db.execute(
                    "INSERT OR IGNORE INTO store_branding(store_id) VALUES(?)", (sid,)
                )
                db.execute(
                    f"UPDATE store_branding SET {kind}=? WHERE store_id=?", (name, sid)
                )
                store_governance.media_event(
                    db, "store", sid, kind, previous, name, user
                )
                core.audit(db, user, "store_" + kind + "_updated", sid)
            elif route == "/api/business/receipt":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                sid = store_id(db, user, data.get("store_id"))
                if not sid:
                    raise core.Invalid("Select store")
                amount = core.integer(data, "amount_paisa")
                date = core.text(data, "payment_date", 10, 10)
                method = core.text(data, "method", 2, 60)
                ref = core.text(data, "reference", 3, 120)
                key = core.text(data, "request_key", 16, 100)
                try:
                    datetime.strptime(date, "%Y-%m-%d")
                except ValueError:
                    raise core.Invalid("Invalid payment date")
                if date > (datetime.now(timezone.utc) + timedelta(hours=6)).strftime(
                    "%Y-%m-%d"
                ):
                    raise core.Invalid("Payment date cannot be in the future")
                fingerprint = hashlib.sha256(
                    json.dumps([amount, date, method, ref]).encode()
                ).hexdigest()
                existing = db.execute(
                    "SELECT payload_hash FROM commission_receipts WHERE store_id=? AND request_key=?",
                    (sid, key),
                ).fetchone()
                if existing:
                    if existing[0] != fingerprint:
                        raise core.Invalid(
                            "Request key already used for different payment", 409
                        )
                else:
                    if amount > commission(db, sid)["due_paisa"]:
                        raise core.Invalid(
                            "Payment exceeds outstanding commission; already withheld commission must not be charged again",
                            409,
                        )
                    rid = db.execute(
                        "INSERT INTO commission_receipts(store_id,amount_paisa,payment_date,method,reference,request_key,payload_hash,actor_id,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
                        (
                            sid,
                            amount,
                            date,
                            method,
                            ref,
                            key,
                            fingerprint,
                            user["id"],
                            now(),
                        ),
                    ).lastrowid
                    core.audit(db, user, "commission_received", rid)
            elif route == "/api/business/notice":
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                title = core.text(data, "title", 3, 160)
                body = core.text(data, "body", 3, 4000)
                reference = data.get("reference", "")
                if not isinstance(reference, str) or len(reference) > 120:
                    raise core.Invalid("Invalid reference")
                audience = data.get("stores")
                if audience == "all":
                    ids = [
                        r[0]
                        for r in db.execute(
                            "SELECT s.id FROM stores s JOIN users u ON u.id=s.user_id WHERE u.role='seller'"
                        )
                    ]
                elif (
                    isinstance(audience, list)
                    and 0 < len(audience) <= 1000
                    and all(type(i) == int for i in audience)
                ):
                    ids = list(set(audience))
                    if db.execute(
                        "SELECT count(*) FROM stores WHERE id IN ("
                        + ",".join("?" for _ in ids)
                        + ")",
                        ids,
                    ).fetchone()[0] != len(ids):
                        raise core.Invalid("Invalid recipients")
                else:
                    raise core.Invalid("Select all sellers or specific stores")
                if not ids:
                    raise core.Invalid("No recipient stores")
                nid = db.execute(
                    "INSERT INTO seller_notices(title,body,reference,author_id,created_at) VALUES(?,?,?,?,?)",
                    (title, body, reference, user["id"], now()),
                ).lastrowid
                db.executemany(
                    "INSERT INTO seller_notice_recipients(notice_id,store_id) VALUES(?,?)",
                    [(nid, s) for s in ids],
                )
                core.audit(db, user, "seller_notice_sent", nid)
            elif route == "/api/business/notice-read":
                if user["role"] != "seller":
                    raise core.Invalid("Seller required", 403)
                sid = store_id(db, user)
                nid = core.integer(data, "notice_id")
                changed = db.execute(
                    "UPDATE seller_notice_recipients SET read_at=COALESCE(read_at,?) WHERE notice_id=? AND store_id=?",
                    (now(), nid, sid),
                )
                if not changed.rowcount:
                    raise core.Invalid("Notice not found", 404)
            else:
                raise core.Invalid("Not found", 404)
        h.reply(200, {"message": "Saved successfully"})
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def render_store(h, connect):
    try:
        sid = int(parse_qs(urlsplit(h.path).query).get("id", ["0"])[0])
    except ValueError:
        return h.send_error(404)
    with connect() as db:
        store = db.execute(
            "SELECT s.id,s.name,s.about,s.category,s.seller_code,b.avatar,b.banner FROM stores s JOIN users u ON u.id=s.user_id LEFT JOIN store_branding b ON b.store_id=s.id WHERE s.id=? AND u.role='seller' AND NOT EXISTS(SELECT 1 FROM account_states a WHERE a.user_id=u.id AND a.active=0)",
            (sid,),
        ).fetchone()
        if not store:
            return h.send_error(404)
        products = db.execute(
            "SELECT p.id,p.product_code,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.store_id=? AND p.status='approved' ORDER BY p.id DESC LIMIT 24",
            (sid,),
        ).fetchall()
    from pathlib import Path

    page = (Path(__file__).resolve().parent.parent / "frontend/store.html").read_text()
    page = page.replace(
        '<a class="ui-button" id="store-message">',
        '<a class="ui-button" id="store-message" href="/chat.html?store='
        + str(sid)
        + '">',
    )
    if store["banner"]:
        page = page.replace(
            '<div class="profile-cover" id="store-cover"></div>',
            '<div class="profile-cover" id="store-cover"><img src="/uploads/'
            + quote(store["banner"])
            + '" alt="Store banner"></div>',
        )
    if store["avatar"]:
        page = page.replace(
            '<div class="profile-avatar" id="store-avatar"></div>',
            '<div class="profile-avatar" id="store-avatar"><img src="/uploads/'
            + quote(store["avatar"])
            + '" alt="Store logo"></div>',
        )
    page = page.replace(
        "<title>Store | BongoraBD</title>",
        "<title>" + escape(store["name"]) + " | BongoraBD</title>",
    )
    page = page.replace(
        '<h1 id="store-name" data-no-translate></h1>',
        '<h1 id="store-name" data-no-translate>' + escape(store["name"]) + "</h1>",
    ).replace(
        '<p id="store-about" data-no-translate class="subtext"></p>',
        '<p class="subtext">Seller code: <strong>'
        + escape(store["seller_code"] or "Not assigned")
        + "</strong></p><p id=\"store-about\" data-no-translate class=\"subtext\">"
        + escape(store["about"])
        + "</p>",
    )
    page = page.replace(
        '<div class="products" id="store-products"></div>',
        '<div class="products" id="store-products">'
        + "".join(h.product_card(p) for p in products)
        + "</div>",
    )
    store_title = store["name"] + " | BongoraBD"
    store_description = str(store["about"] or "").strip()
    if len(store_description) < 20:
        store_description = (
            "Explore approved products from " + store["name"] + " on BongoraBD."
        )
    store_description = store_description[:160]
    canonical = h.base_url() + "/store.html?id=" + str(sid)
    image_meta = (
        '<meta property="og:image" content="'
        + escape(h.base_url() + "/uploads/" + quote(store["banner"]), quote=True)
        + '">'
        if store["banner"]
        else ""
    )
    page = page.replace(
        "</head>",
        '<meta name="description" content="'
        + escape(store_description, quote=True)
        + '"><meta name="robots" content="index,follow"><link rel="canonical" href="'
        + escape(canonical, quote=True)
        + '"><meta property="og:type" content="website"><meta property="og:site_name" content="BongoraBD"><meta property="og:locale" content="bn_BD"><meta property="og:title" content="'
        + escape(store_title, quote=True)
        + '"><meta property="og:description" content="'
        + escape(store_description, quote=True)
        + '"><meta property="og:url" content="'
        + escape(canonical, quote=True)
        + '">'
        + image_meta
        + '<meta name="twitter:card" content="'
        + ("summary_large_image" if image_meta else "summary")
        + '"><meta name="twitter:title" content="'
        + escape(store_title, quote=True)
        + '"><meta name="twitter:description" content="'
        + escape(store_description, quote=True)
        + '"></head>',
    )
    h.send_text(page)
