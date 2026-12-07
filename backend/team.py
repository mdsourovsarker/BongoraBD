"""Owner-managed employees; allowlisted permissions reuse existing operation handlers.
Employees retain their actual role in sessions and cannot create administrators.
"""

import json, re
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core
from store_governance import text, check_media, media_event

PERMISSIONS = {
    "products_read": "View products",
    "products_manage": "Review products",
    "orders_read": "View orders and customer delivery details",
    "orders_manage": "Process orders",
    "sellers_read": "View seller applications",
    "sellers_manage": "Review seller applications",
    "store_review": "Approve store identity changes",
    "support": "Read and reply to support tickets",
    "seo": "SEO workspace and product metadata",
    "marketing": "Campaign workspace",
    "finance_approve": "Independently approve large financial operations",
    "finance_read": "Read finance reports",
    "finance_manage": "Record collections and payout decisions",
    "notices": "Send seller notices",
}
ROLES = {
    "co_admin": [
        "products_read",
        "products_manage",
        "orders_read",
        "orders_manage",
        "sellers_read",
        "sellers_manage",
        "store_review",
        "support",
        "notices",
    ],
    "seo_specialist": ["seo"],
    "marketing_manager": ["marketing"],
    "order_manager": ["orders_read", "orders_manage"],
    "support_agent": ["support"],
    "catalog_manager": ["products_read", "products_manage", "store_review"],
    "finance_viewer": ["finance_read"],
    "custom": [],
}
READ = {
    "/api/experience/inbox": "support",
    "/api/experience/messages": "support",
    "/api/experience/unread": "support",
    "/api/experience/inquiries": "support",
    "/api/admin/products": "products_read",
    "/api/admin/applications": "sellers_read",
    "/api/admin/sellers": "sellers_read",
    "/api/experience/orders": "orders_read",
    "/api/orders": "orders_read",
    "/api/orders/history": "orders_read",
    "/api/invoice": "orders_read",
    "/api/tickets": "support",
    "/api/finance": "finance_read",
    "/api/experience/finance": "finance_read",
    "/api/discovery/config": "seo",
    "/api/discovery/product": "seo",
}
WRITE = {
    "/api/experience/read": "support",
    "/api/experience/inquiry-status": "support",
    "/api/admin/product-review": "products_manage",
    "/api/admin/review": "sellers_manage",
    "/api/orders/item-status": "orders_manage",
    "/api/orders/tracking": "orders_manage",
    "/api/tickets/reply": "support",
    "/api/finance/collect": "finance_manage",
    "/api/finance/payout-status": "finance_manage",
    "/api/business/notice": "notices",
    "/api/discovery/config": "seo",
    "/api/discovery/product": "seo",
}


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS team_migrations(version TEXT PRIMARY KEY);
 INSERT OR IGNORE INTO team_migrations VALUES('018_employees');
 CREATE TABLE IF NOT EXISTS employees(user_id INTEGER PRIMARY KEY REFERENCES users(id),employee_code TEXT NOT NULL UNIQUE,title TEXT NOT NULL DEFAULT '',department TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',staff_role TEXT NOT NULL,permissions TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),must_change_password INTEGER NOT NULL DEFAULT 1,created_by INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS team_audit(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),target_id INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);
 """)


def staff(db, uid):
    r = db.execute("SELECT * FROM employees WHERE user_id=?", (uid,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["permissions"] = json.loads(d["permissions"])
    return d


def has(db, uid, permission):
    e = staff(db, uid)
    return bool(
        e
        and e["active"]
        and not e["must_change_password"]
        and permission in e["permissions"]
    )


def authorize(h, db, user, route):
    """Returns True/False only for employees; None means use existing authorization."""
    if not route.startswith("/api/") or not user or user["role"] != "employee":
        return None
    e = staff(db, user["id"])
    if not e or not e["active"]:
        h.reply(401, {"error": "Staff account inactive"})
        return False
    common = {
        "/api/account/reauth",
        "/api/account/sessions",
        "/api/account/revoke-session",
        "/api/account/revoke-all",
        "/api/me",
        "/api/signout",
        "/api/admin-signin",
        "/api/account/change-password",
        "/api/team/self",
        "/api/team/mfa",
    }
    if route.startswith("/api/financial-approvals/") and (
        has(db, user["id"], "finance_approve") or has(db, user["id"], "finance_manage")
    ):
        return True
    if route.startswith("/api/private-files/") and has(db, user["id"], "support"):
        return True  # Context-level module denies KYC and unrelated conversations.
    if route in common:
        return True
    if e["must_change_password"]:
        h.reply(
            403,
            {
                "error": "Change your temporary password before accessing staff tools",
                "password_change_required": True,
            },
        )
        return False
    if route in ("/api/team/profile", "/api/team/media"):
        return True
    permission = None
    project = False
    if route in ("/api/store-changes", "/api/store-changes/review"):
        permission = "store_review"
    elif route.startswith("/api/workspace/"):
        if route == "/api/workspace/roles":
            permission = "owner_only"
        elif set(e["permissions"]) & {"seo", "marketing"}:
            return True
    elif route in (READ if h.command == "GET" else WRITE):
        permission = (READ if h.command == "GET" else WRITE)[route]
        project = not route.startswith("/api/workspace/")
    elif h.command == "GET" and route in (
        "/api/catalog",
        "/api/reviews",
        "/api/version",
        "/api/business/storefront",
        "/api/wishlist/status",
    ):
        return True
    if permission not in e["permissions"]:
        h.reply(
            403,
            {"error": "This staff account does not have permission for this operation"},
        )
        return False
    h._employee_admin = project
    return True


def audit(db, user, uid, action, details):
    db.execute(
        "INSERT INTO team_audit(actor_id,target_id,action,details,created_at) VALUES(?,?,?,?,?)",
        (user["id"], uid, action, json.dumps(details, ensure_ascii=False), core.now()),
    )
    core.audit(db, user, "team_" + action, uid)


def permission_set(data):
    role = data.get("staff_role")
    perms = data.get("permissions")
    if role not in ROLES:
        raise core.Invalid("Choose a valid staff role")
    if perms is None:
        perms = ROLES[role]
    if not isinstance(perms, list) or any(
        not isinstance(p, str) or p not in PERMISSIONS for p in perms
    ):
        raise core.Invalid("Invalid permissions")
    out = set(perms)
    for manage, read in [
        ("products_manage", "products_read"),
        ("orders_manage", "orders_read"),
        ("sellers_manage", "sellers_read"),
        ("finance_manage", "finance_read"),
    ]:
        if manage in out:
            out.add(read)
    return role, sorted(out)


def handle(h, route, data, connect, hash_password, verify_password):
    if not route.startswith("/api/team/"):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            owner = user["role"] == "admin" and not getattr(h, "_employee_admin", False)
            if not owner and user["role"] != "employee":
                raise core.Invalid("Staff access required", 403)
            e = staff(db, user["id"]) if user["role"] == "employee" else None
            if route == "/api/team/self" and data is None:
                media = dict(
                    db.execute(
                        "SELECT avatar,cover FROM profile_media WHERE user_id=?",
                        (user["id"],),
                    ).fetchone()
                    or {}
                )
                mfa = bool(
                    db.execute(
                        "SELECT 1 FROM admin_mfa WHERE user_id=? AND enabled=1",
                        (user["id"],),
                    ).fetchone()
                )
                return (
                    h.reply(
                        200,
                        {
                            "user": dict(user),
                            "employee": e,
                            "permission_labels": (
                                {k: PERMISSIONS[k] for k in e["permissions"]}
                                if e
                                else PERMISSIONS
                            ),
                            "media": media,
                            "mfa_enabled": mfa,
                            "owner": owner,
                        },
                    )
                    or True
                )
            if route == "/api/team/mfa" and data is not None:
                if not e:
                    raise core.Invalid("Employee MFA uses this endpoint", 403)
                import admin_mfa

                db.execute("BEGIN IMMEDIATE")
                result = admin_mfa.handle(
                    h,
                    data.get("action"),
                    data,
                    db,
                    {**dict(user), "role": "admin"},
                    verify_password,
                )
            elif route == "/api/team/profile" and data is not None:
                if not e:
                    raise core.Invalid("Employee profile required", 403)
                name = text(data.get("fullname"), 2, 100)
                phone = text(data.get("phone", ""), 0, 20)
                if phone and not re.fullmatch(r"\+?[0-9]{7,15}", phone):
                    raise core.Invalid("Invalid phone number")
                db.execute("UPDATE users SET fullname=? WHERE id=?", (name, user["id"]))
                db.execute(
                    "UPDATE employees SET phone=?,updated_at=? WHERE user_id=?",
                    (phone, core.now(), user["id"]),
                )
                audit(db, user, user["id"], "profile_updated", {})
                result = {"message": "Profile saved"}
            elif route == "/api/team/media" and data is not None:
                if not e:
                    raise core.Invalid("Employee profile required", 403)
                db.execute("BEGIN IMMEDIATE")
                kind = data.get("kind")
                old = check_media(db, "user", user["id"], kind, data)
                try:
                    name = h.save_cms_image(data.get("image_base64"), db)
                except ValueError as err:
                    raise core.Invalid(str(err))
                db.execute(
                    "INSERT OR IGNORE INTO profile_media(user_id) VALUES(?)",
                    (user["id"],),
                )
                db.execute(
                    "UPDATE profile_media SET " + kind + "=? WHERE user_id=?",
                    (name, user["id"]),
                )
                media_event(db, "user", user["id"], kind, old, name, user)
                result = {"message": "Photo saved"}
            else:
                if not owner:
                    raise core.Invalid(
                        "Only a primary administrator may manage employees", 403
                    )
                if route == "/api/team/users" and data is None:
                    q = parse_qs(urlsplit(h.path).query)
                    term = q.get("q", [""])[0][:100]
                    try:
                        page = max(1, int(q.get("page", ["1"])[0]))
                    except ValueError:
                        raise core.Invalid("Invalid page")
                    args = ["%" + term + "%"] * 3
                    where = " WHERE u.fullname LIKE ? OR u.email LIKE ? OR e.employee_code LIKE ?"
                    count = db.execute(
                        "SELECT count(*) FROM employees e JOIN users u ON u.id=e.user_id"
                        + where,
                        args,
                    ).fetchone()[0]
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT e.*,u.fullname,u.email,m.avatar,m.cover FROM employees e JOIN users u ON u.id=e.user_id LEFT JOIN profile_media m ON m.user_id=u.id"
                            + where
                            + " ORDER BY e.user_id DESC LIMIT 25 OFFSET ?",
                            args + [(page - 1) * 25],
                        )
                    ]
                    for r in rows:
                        r["permissions"] = json.loads(r["permissions"])
                    return (
                        h.reply(
                            200,
                            {
                                "employees": rows,
                                "roles": ROLES,
                                "permissions": PERMISSIONS,
                                "total": count,
                                "page": page,
                            },
                        )
                        or True
                    )
                if route == "/api/team/audit" and data is None:
                    return (
                        h.reply(
                            200,
                            {
                                "events": [
                                    dict(r)
                                    for r in db.execute(
                                        "SELECT a.*,u.fullname actor_name,t.fullname target_name FROM team_audit a JOIN users u ON u.id=a.actor_id JOIN users t ON t.id=a.target_id ORDER BY a.id DESC LIMIT 100"
                                    )
                                ]
                            },
                        )
                        or True
                    )
                if data is None:
                    raise core.Invalid("Method not supported", 405)
                db.execute("BEGIN IMMEDIATE")
                if route == "/api/team/create":
                    name = text(data.get("fullname"), 2, 100)
                    email = text(data.get("email"), 5, 254).lower()
                    password = data.get("password")
                    if (
                        not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email)
                        or not isinstance(password, str)
                        or not 8 <= len(password) <= 128
                    ):
                        raise core.Invalid(
                            "Use a valid email and temporary password of 8–128 characters"
                        )
                    if db.execute(
                        "SELECT 1 FROM users WHERE email=?", (email,)
                    ).fetchone():
                        raise core.Invalid(
                            "Email already belongs to an account; existing accounts will not be replaced",
                            409,
                        )
                    role, perms = permission_set(data)
                    title = text(data.get("title", ""), 0, 100)
                    department = text(data.get("department", ""), 0, 80)
                    uid = db.execute(
                        "INSERT INTO users(fullname,email,password_hash,created_at,role) VALUES(?,?,?,?,'employee')",
                        (name, email, hash_password(password), core.now()),
                    ).lastrowid
                    db.execute(
                        "INSERT INTO employees(user_id,employee_code,title,department,staff_role,permissions,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
                        (
                            uid,
                            "BNG-" + str(uid).zfill(6),
                            title,
                            department,
                            role,
                            json.dumps(perms),
                            user["id"],
                            core.now(),
                            core.now(),
                        ),
                    )
                    audit(
                        db,
                        user,
                        uid,
                        "created",
                        {"staff_role": role, "permissions": perms},
                    )
                    result = {
                        "message": "Employee created. They must change the temporary password on first login.",
                        "user_id": uid,
                    }
                else:
                    uid = data.get("user_id")
                    if type(uid) != int or not staff(db, uid):
                        raise core.Invalid("Employee not found", 404)
                    if route == "/api/team/update":
                        role, perms = permission_set(data)
                        title = text(data.get("title", ""), 0, 100)
                        department = text(data.get("department", ""), 0, 80)
                        active = data.get("active", True)
                        name = text(
                            data.get(
                                "fullname",
                                db.execute(
                                    "SELECT fullname FROM users WHERE id=?", (uid,)
                                ).fetchone()[0],
                            ),
                            2,
                            100,
                        )
                        phone = text(data.get("phone", staff(db, uid)["phone"]), 0, 20)
                        if phone and not re.fullmatch(r"\+?[0-9]{7,15}", phone):
                            raise core.Invalid("Invalid phone number")
                        if type(active) != bool:
                            raise core.Invalid("Invalid account status")
                        old = staff(db, uid)
                        db.execute(
                            "UPDATE employees SET staff_role=?,permissions=?,title=?,department=?,active=?,updated_at=? WHERE user_id=?",
                            (
                                role,
                                json.dumps(perms),
                                title,
                                department,
                                int(active),
                                core.now(),
                                uid,
                            ),
                        )
                        db.execute(
                            "UPDATE users SET fullname=? WHERE id=?", (name, uid)
                        )
                        db.execute(
                            "UPDATE employees SET phone=? WHERE user_id=?", (phone, uid)
                        )
                        db.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
                        audit(
                            db,
                            user,
                            uid,
                            "permissions_updated",
                            {
                                "old_role": old["staff_role"],
                                "old_permissions": old["permissions"],
                                "staff_role": role,
                                "permissions": perms,
                                "active": active,
                            },
                        )
                        result = {
                            "message": "Staff settings updated; previous sessions revoked"
                        }
                    elif route == "/api/team/reset-password":
                        password = data.get("password")
                        if (
                            not isinstance(password, str)
                            or not 8 <= len(password) <= 128
                        ):
                            raise core.Invalid(
                                "Use an 8–128 character temporary password"
                            )
                        db.execute(
                            "UPDATE users SET password_hash=? WHERE id=?",
                            (hash_password(password), uid),
                        )
                        db.execute(
                            "UPDATE employees SET must_change_password=1,updated_at=? WHERE user_id=?",
                            (core.now(), uid),
                        )
                        db.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
                        audit(db, user, uid, "password_reset", {})
                        result = {
                            "message": "Temporary password set; sessions revoked. Employee must choose a new password."
                        }
                    elif route == "/api/team/revoke":
                        db.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
                        audit(db, user, uid, "sessions_revoked", {})
                        result = {"message": "Sessions revoked"}
                    else:
                        raise core.Invalid("Team endpoint not found", 404)
        return h.reply(200, result) or True
    except core.Invalid as err:
        return h.reply(err.status, {"error": str(err)}) or True
