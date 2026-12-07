import re
import sqlite3
import time
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS marketplace_coupons(
 id INTEGER PRIMARY KEY,
 code TEXT NOT NULL UNIQUE,
 description TEXT NOT NULL DEFAULT '',
 discount_type TEXT NOT NULL CHECK(discount_type IN ('percent','fixed')),
 discount_value INTEGER NOT NULL,
 min_subtotal_paisa INTEGER NOT NULL DEFAULT 0,
 starts_at INTEGER NOT NULL DEFAULT 0,
 ends_at INTEGER NOT NULL DEFAULT 0,
 max_uses INTEGER NOT NULL DEFAULT 0,
 used_count INTEGER NOT NULL DEFAULT 0,
 per_customer_limit INTEGER NOT NULL DEFAULT 1,
 active INTEGER NOT NULL DEFAULT 1,
 created_by INTEGER NOT NULL REFERENCES users(id),
 created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS coupon_redemptions(
 id INTEGER PRIMARY KEY,
 coupon_id INTEGER NOT NULL REFERENCES marketplace_coupons(id),
 customer_id INTEGER NOT NULL REFERENCES users(id),
 order_id INTEGER NOT NULL REFERENCES orders(id),
 discount_paisa INTEGER NOT NULL,
 redeemed_at INTEGER NOT NULL,
 UNIQUE(coupon_id,order_id)
);
CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer ON coupon_redemptions(coupon_id,customer_id);"""
    )


def normalize_code(value):
    if not isinstance(value, str):
        return ""
    code = re.sub(r"[^A-Za-z0-9]", "", value.upper())
    return code[:40]


def apply(db, code, subtotal_paisa, customer_id):
    normalized = normalize_code(code)
    if not normalized:
        return 0, ""
    row = db.execute(
        "SELECT * FROM marketplace_coupons WHERE code=? AND active=1",
        (normalized,),
    ).fetchone()
    if not row:
        raise core.Invalid("Coupon code is invalid", 400)
    now = int(time.time())
    if row["starts_at"] and now < row["starts_at"]:
        raise core.Invalid("Coupon is not active yet", 400)
    if row["ends_at"] and now > row["ends_at"]:
        raise core.Invalid("Coupon has expired", 400)
    if subtotal_paisa < row["min_subtotal_paisa"]:
        raise core.Invalid("Order subtotal does not meet the coupon minimum", 400)
    if row["max_uses"] and row["used_count"] >= row["max_uses"]:
        raise core.Invalid("Coupon usage limit has been reached", 400)
    used_by_customer = db.execute(
        "SELECT COUNT(*) FROM coupon_redemptions WHERE coupon_id=? AND customer_id=?",
        (row["id"], customer_id),
    ).fetchone()[0]
    if used_by_customer >= row["per_customer_limit"]:
        raise core.Invalid("Coupon usage limit for this account has been reached", 400)
    if row["discount_type"] == "percent":
        discount = subtotal_paisa * row["discount_value"] // 100
    else:
        discount = row["discount_value"]
    discount = min(discount, subtotal_paisa)
    if discount <= 0:
        raise core.Invalid("Coupon does not apply to this order", 400)
    return discount, normalized


def handle(h, route, data, connect):
    if route not in (
        "/api/coupons",
        "/api/coupons/create",
        "/api/coupons/validate",
        "/api/coupons/report",
    ):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            if route == "/api/coupons/validate":
                if h.command != "POST":
                    raise core.Invalid("Use POST", 405)
                if user["role"] != "customer":
                    raise core.Invalid("Customer login required", 403)
                code = normalize_code(data.get("code"))
                subtotal = data.get("subtotal_paisa")
                if type(subtotal) is not int or subtotal < 0:
                    raise core.Invalid("Invalid subtotal", 400)
                discount, normalized = apply(db, code, subtotal, user["id"])
                result = {"valid": True, "code": normalized, "discount_paisa": discount}
            else:
                if user["role"] != "admin":
                    raise core.Invalid("Admin required", 403)
                if route == "/api/coupons" and h.command == "GET":
                    rows = db.execute(
                        "SELECT * FROM marketplace_coupons ORDER BY id DESC"
                    ).fetchall()
                    result = {"coupons": [dict(r) for r in rows]}
                elif route == "/api/coupons/create" and h.command == "POST":
                    code = normalize_code(data.get("code"))
                    if not 4 <= len(code) <= 40:
                        raise core.Invalid("Coupon code must be 4-40 characters", 400)
                    kind = data.get("discount_type")
                    value = data.get("discount_value")
                    if kind not in ("percent", "fixed"):
                        raise core.Invalid("Invalid discount type", 400)
                    if type(value) is not int or value <= 0:
                        raise core.Invalid("Invalid discount value", 400)
                    if kind == "percent" and value > 90:
                        raise core.Invalid("Percentage discount must be 90% or less", 400)
                    minimum = data.get("min_subtotal_paisa", 0)
                    max_uses = data.get("max_uses", 0)
                    per_customer = data.get("per_customer_limit", 1)
                    for name, number in (
                        ("Minimum subtotal", minimum),
                        ("Maximum uses", max_uses),
                        ("Per-customer limit", per_customer),
                    ):
                        if type(number) is not int or number < 0:
                            raise core.Invalid(f"Invalid {name.lower()}", 400)
                    if per_customer == 0:
                        per_customer = 1
                    starts_at = data.get("starts_at", 0)
                    ends_at = data.get("ends_at", 0)
                    if type(starts_at) is not int or type(ends_at) is not int:
                        raise core.Invalid("Invalid coupon dates", 400)
                    if ends_at and starts_at and ends_at < starts_at:
                        raise core.Invalid("Coupon end date precedes start date", 400)
                    db.execute("BEGIN IMMEDIATE")
                    try:
                        cur = db.execute(
                            """INSERT INTO marketplace_coupons(code,description,discount_type,discount_value,
                            min_subtotal_paisa,starts_at,ends_at,max_uses,per_customer_limit,active,created_by,created_at)
                            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
                            (
                                code,
                                str(data.get("description", ""))[:200],
                                kind,
                                value,
                                minimum,
                                starts_at,
                                ends_at,
                                max_uses,
                                per_customer,
                                1,
                                user["id"],
                                int(time.time()),
                            ),
                        )
                    except sqlite3.IntegrityError:
                        db.rollback()
                        raise core.Invalid("Coupon code already exists", 409)
                    core.audit(db, user, "coupon_created", cur.lastrowid)
                    db.commit()
                    result = {"id": cur.lastrowid, "code": code}
                elif route == "/api/coupons/report" and h.command == "GET":
                    rows = db.execute(
                        """SELECT c.id,c.code,c.discount_type,c.discount_value,c.used_count,
                        COALESCE(SUM(r.discount_paisa),0) discount_paisa,
                        COUNT(r.id) redemptions
                        FROM marketplace_coupons c LEFT JOIN coupon_redemptions r ON r.coupon_id=c.id
                        GROUP BY c.id ORDER BY c.id DESC"""
                    ).fetchall()
                    result = {"coupons": [dict(r) for r in rows]}
                else:
                    raise core.Invalid("Use the documented method", 405)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
