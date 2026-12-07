"""Owner-managed store staff with explicit delegated routes and original actor IDs."""

import json, re
from urllib.parse import urlsplit, parse_qs
import marketplace_services as core

PERMISSIONS = {
    "products_read",
    "products_manage",
    "orders_read",
    "orders_manage",
    "support",
}
ROLES = {
    "catalog": ["products_read", "products_manage"],
    "orders": ["orders_read", "orders_manage"],
    "support": ["support"],
    "read_only": ["products_read", "orders_read"],
    "custom": [],
}
READ = {
    "/api/seller/products": "products_read",
    "/api/seller/product-options": "products_read",
    "/api/seller/categories": "products_read",
    "/api/seller/category-requests": "products_read",
    "/api/orders": "orders_read",
    "/api/experience/orders": "orders_read",
    "/api/orders/history": "orders_read",
    "/api/invoice": "orders_read",
    "/api/chat/conversations": "support",
    "/api/chat/messages": "support",
    "/api/experience/inbox": "support",
    "/api/experience/messages": "support",
    "/api/experience/unread": "support",
    "/api/experience/inquiries": "support",
    "/api/discovery/product": "products_read",
}
WRITE = {
    "/api/seller/product-gallery": "products_manage",
    "/api/seller/category-request": "products_manage",
    "/api/seller/product-create": "products_manage",
    "/api/seller/product-edit": "products_manage",
    "/api/seller/product-delete": "products_manage",
    "/api/seller/product-image": "products_manage",
    "/api/seller/product-image-action": "products_manage",
    "/api/seller/product-variants": "products_manage",
    "/api/seller/product-variant-delete": "products_manage",
    "/api/discovery/product": "products_manage",
    "/api/orders/item-status": "orders_manage",
    "/api/orders/tracking": "orders_manage",
    "/api/chat/send": "support",
    "/api/experience/read": "support",
    "/api/experience/inquiry-status": "support",
}
COMMON = {
    "/api/me",
    "/api/signout",
    "/api/seller-signin",
    "/api/account/change-password",
    "/api/account/sessions",
    "/api/account/reauth",
    "/api/account/revoke-session",
    "/api/account/revoke-all",
    "/api/seller-staff/self",
    "/api/seller-staff/profile",
    "/api/seller-staff/mfa",
}


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS seller_staff(user_id INTEGER PRIMARY KEY REFERENCES users(id),store_id INTEGER NOT NULL REFERENCES stores(id),staff_role TEXT NOT NULL,permissions TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,must_change_password INTEGER NOT NULL DEFAULT 1,revision INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_seller_staff_store ON seller_staff(store_id,user_id);
 CREATE TABLE IF NOT EXISTS seller_staff_history(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL,user_id INTEGER NOT NULL,action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);"""
    )


def member(db, uid):
    row = db.execute("SELECT * FROM seller_staff WHERE user_id=?", (uid,)).fetchone()
    if not row:
        return None
    d = dict(row)
    d["permissions"] = json.loads(d["permissions"])
    return d


def effective(db, user):
    m = member(db, user["id"])
    if not m or not m["active"]:
        return None
    import account_control

    store = db.execute(
        "SELECT user_id FROM stores WHERE id=?", (m["store_id"],)
    ).fetchone()
    return m if store and account_control.active(db, store[0]) else None


def authorize(h, db, user, route):
    if not user or user["role"] != "seller_staff" or not route.startswith("/api/"):
        return None
    m = effective(db, user)
    if not m:
        h.reply(401, {"error": "Store staff access is inactive"})
        return False
    if route in COMMON:
        return True
    import os

    if os.environ.get("BONGORA_REQUIRE_STAFF_MFA") == "1":
        factor = db.execute(
            "SELECT enabled FROM admin_mfa WHERE user_id=?", (user["id"],)
        ).fetchone()
        if not factor or not factor[0]:
            h.reply(
                403,
                {
                    "error": "Enable MFA in Account Security first",
                    "mfa_enrollment_required": True,
                },
            )
            return False
    if m["must_change_password"]:
        h.reply(
            403,
            {
                "error": "Change your temporary password first",
                "password_change_required": True,
            },
        )
        return False
    permission = (READ if h.command == "GET" else WRITE).get(route)
    if route.startswith("/api/seller/bulk/"):
        permission = "products_manage"
    if route.startswith("/api/private-files/") and "support" in m["permissions"]:
        h._seller_staff_scope = True
        return True  # Private module grants chat participation only, never KYC.
    if permission not in m["permissions"]:
        h.reply(
            403, {"error": "This store staff account lacks the required permission"}
        )
        return False
    h._seller_staff_scope = True
    return True


def history(db, user, uid, action, details):
    db.execute(
        "INSERT INTO seller_staff_history(actor_id,user_id,action,details,created_at) VALUES(?,?,?,?,?)",
        (user["id"], uid, action, json.dumps(details), core.now()),
    )
    core.audit(db, user, "seller_staff_" + action, uid)


def handle(h, route, data, connect, hash_password, verify):
    if not route.startswith("/api/seller-staff/"):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            action = route.rsplit("/", 1)[-1]
            staff = member(db, user["id"]) if user["role"] == "seller_staff" else None
            if action == "self" and data is None:
                if user["role"] not in ("seller", "seller_staff"):
                    raise core.Invalid("Store account required", 403)
                store = db.execute(
                    "SELECT id,name FROM stores WHERE "
                    + ("id=?" if staff else "user_id=?"),
                    (staff["store_id"] if staff else user["id"],),
                ).fetchone()
                media = dict(
                    db.execute(
                        "SELECT avatar,cover FROM profile_media WHERE user_id=?",
                        (user["id"],),
                    ).fetchone()
                    or {}
                )
                result = {
                    "user": dict(user),
                    "member": staff,
                    "store": dict(store) if store else None,
                    "roles": ROLES,
                    "permissions": sorted(PERMISSIONS),
                    "media": media,
                }
            elif action == "mfa" and data is not None:
                if not staff:
                    raise core.Invalid("Store staff account required", 403)
                import admin_mfa

                db.execute("BEGIN IMMEDIATE")
                result = admin_mfa.handle(
                    h,
                    data.get("action"),
                    data,
                    db,
                    {**dict(user), "role": "admin"},
                    verify,
                )
            elif action == "profile" and data is not None:
                if not staff:
                    raise core.Invalid("Store staff account required", 403)
                name = core.text(data, "fullname", 2, 100)
                db.execute("BEGIN IMMEDIATE")
                if data.get("image_base64"):
                    from store_governance import check_media, media_event

                    old = check_media(db, "user", user["id"], "avatar", data)
                    try:
                        filename = h.save_cms_image(data["image_base64"], db)
                    except ValueError as e:
                        raise core.Invalid(str(e))
                    db.execute(
                        "INSERT OR IGNORE INTO profile_media(user_id) VALUES(?)",
                        (user["id"],),
                    )
                    db.execute(
                        "UPDATE profile_media SET avatar=? WHERE user_id=?",
                        (filename, user["id"]),
                    )
                    media_event(db, "user", user["id"], "avatar", old, filename, user)
                db.execute("UPDATE users SET fullname=? WHERE id=?", (name, user["id"]))
                history(db, user, user["id"], "profile_updated", {})
                result = {"message": "Staff profile saved"}
            else:
                if (
                    user["role"] != "seller"
                    or isinstance(user, dict)
                    and user.get("actual_role")
                ):
                    raise core.Invalid("Only the store owner can manage staff", 403)
                store = h.seller_store(db)
                if not store:
                    raise core.Invalid("Approved store required", 403)
                if action == "list" and data is None:
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT u.id,u.fullname,u.email,s.staff_role,s.permissions,s.active,s.must_change_password,s.revision FROM seller_staff s JOIN users u ON u.id=s.user_id WHERE s.store_id=? ORDER BY u.id LIMIT 20",
                            (store["id"],),
                        )
                    ]
                    for r in rows:
                        r["permissions"] = json.loads(r["permissions"])
                    result = {
                        "staff": rows,
                        "history": [
                            dict(r)
                            for r in db.execute(
                                "SELECT h.id,h.actor_id,h.user_id,h.action,h.details,h.created_at FROM seller_staff_history h JOIN seller_staff s ON s.user_id=h.user_id WHERE s.store_id=? ORDER BY h.id DESC LIMIT 100",
                                (store["id"],),
                            )
                        ],
                    }
                elif action in ("create", "update") and data is not None:
                    role = data.get("staff_role")
                    perms = data.get("permissions", ROLES.get(role, []))
                    name = core.text(data, "fullname", 2, 100)
                    if (
                        role not in ROLES
                        or not isinstance(perms, list)
                        or any(p not in PERMISSIONS for p in perms)
                    ):
                        raise core.Invalid("Choose valid store permissions")
                    perms = set(perms)
                    if "products_manage" in perms:
                        perms.add("products_read")
                    if "orders_manage" in perms:
                        perms.add("orders_read")
                    db.execute("BEGIN IMMEDIATE")
                    if action == "create":
                        if (
                            db.execute(
                                "SELECT count(*) FROM seller_staff WHERE store_id=?",
                                (store["id"],),
                            ).fetchone()[0]
                            >= 20
                        ):
                            raise core.Invalid(
                                "Maximum twenty staff accounts per store", 409
                            )
                        email = core.text(data, "email", 5, 254).lower()
                        password = data.get("password")
                        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
                            raise core.Invalid("Use a valid email")
                        import password_policy

                        try:
                            password_policy.validate(password)
                        except ValueError as e:
                            raise core.Invalid(str(e))
                        if db.execute(
                            "SELECT 1 FROM users WHERE email=?", (email,)
                        ).fetchone():
                            raise core.Invalid("Email unavailable", 409)
                        uid = db.execute(
                            "INSERT INTO users(fullname,email,password_hash,created_at,role) VALUES(?,?,?,?,'seller_staff')",
                            (name, email, hash_password(password), core.now()),
                        ).lastrowid
                        db.execute(
                            "INSERT INTO seller_staff(user_id,store_id,staff_role,permissions,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                            (
                                uid,
                                store["id"],
                                role,
                                json.dumps(sorted(perms)),
                                core.now(),
                                core.now(),
                            ),
                        )
                        history(
                            db, user, uid, "created", {"permissions": sorted(perms)}
                        )
                        result = {
                            "message": "Store staff created. Share credentials privately; email delivery Not Connected. Password change required.",
                            "user_id": uid,
                        }
                    else:
                        uid = core.integer(data, "user_id")
                        revision = core.integer(data, "revision", 0)
                        active = data.get("active")
                        if type(active) != bool:
                            raise core.Invalid("Explicit active choice required")
                        if (
                            db.execute(
                                "UPDATE seller_staff SET staff_role=?,permissions=?,active=?,revision=revision+1,updated_at=? WHERE user_id=? AND store_id=? AND revision=?",
                                (
                                    role,
                                    json.dumps(sorted(perms)),
                                    int(active),
                                    core.now(),
                                    uid,
                                    store["id"],
                                    revision,
                                ),
                            ).rowcount
                            != 1
                        ):
                            raise core.Invalid(
                                "Staff changed or not in your store", 409
                            )
                        db.execute(
                            "UPDATE users SET fullname=? WHERE id=?", (name, uid)
                        )
                        db.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
                        history(
                            db,
                            user,
                            uid,
                            "permissions_updated",
                            {"permissions": sorted(perms), "active": active},
                        )
                        result = {"message": "Store staff updated; sessions revoked"}
                else:
                    raise core.Invalid("Endpoint not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
