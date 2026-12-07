"""Own-session controls; recovery tokens are never exposed to public endpoints."""

import hashlib, time, secrets, json
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS account_security_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS session_activity(token_hash TEXT PRIMARY KEY,last_seen INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS session_reauth(token_hash TEXT PRIMARY KEY,verified_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS session_metadata(token_hash TEXT PRIMARY KEY,created_at INTEGER NOT NULL,device TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS customer_carts(user_id INTEGER PRIMARY KEY REFERENCES users(id),payload TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1,updated_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_session_metadata_date ON session_metadata(created_at);
 INSERT OR IGNORE INTO account_security_migrations VALUES('020_own_sessions');"""
    )


def token_hash(h):
    cookies = SimpleCookie()
    try:
        cookies.load(h.headers.get("Cookie", ""))
        token = cookies["bongora_session"].value
    except (KeyError, ValueError):
        return ""
    return hashlib.sha256(token.encode()).hexdigest() if len(token) == 64 else ""


def record_login(db, token, h):
    db.execute(
        "INSERT INTO session_activity VALUES(?,?)",
        (hashlib.sha256(token.encode()).hexdigest(), int(time.time())),
    )
    device = "".join(
        c for c in h.headers.get("User-Agent", "Unknown device") if c.isprintable()
    )[:160]
    db.execute(
        "INSERT INTO session_reauth VALUES(?,?)",
        (hashlib.sha256(token.encode()).hexdigest(), int(time.time())),
    )
    db.execute(
        "DELETE FROM session_reauth WHERE token_hash NOT IN (SELECT token_hash FROM sessions)"
    )
    db.execute(
        "INSERT INTO session_metadata VALUES(?,?,?)",
        (hashlib.sha256(token.encode()).hexdigest(), int(time.time()), device),
    )
    db.execute(
        "DELETE FROM session_metadata WHERE token_hash NOT IN (SELECT token_hash FROM sessions)"
    )
    db.execute(
        "DELETE FROM session_activity WHERE token_hash NOT IN (SELECT token_hash FROM sessions)"
    )


def handle(h, route, data, connect, verify):
    if route == "/api/customer/cart":
        try:
            with connect() as db:
                user = h.current_user(db)
                if not user:
                    raise core.Invalid("Sign in required", 401)
                if user["role"] != "customer":
                    raise core.Invalid("Customer login required", 403)
                if h.command == "GET":
                    row = db.execute(
                        "SELECT payload,revision,updated_at FROM customer_carts WHERE user_id=?",
                        (user["id"],),
                    ).fetchone()
                    if not row:
                        result = {"items": [], "revision": 0, "updated_at": 0}
                    else:
                        try:
                            items = json.loads(row["payload"])
                        except json.JSONDecodeError:
                            items = []
                        result = {
                            "items": items if isinstance(items, list) else [],
                            "revision": row["revision"],
                            "updated_at": row["updated_at"],
                        }
                elif h.command == "POST":
                    items = data.get("items")
                    if not isinstance(items, list) or len(items) > 30:
                        raise core.Invalid("Cart must contain 0-30 products", 400)
                    normalized = []
                    seen = set()
                    for item in items:
                        if not isinstance(item, dict):
                            raise core.Invalid("Invalid cart item", 400)
                        pid = item.get("id")
                        qty = item.get("quantity")
                        vid = item.get("variant_id")
                        if (
                            type(pid) is not int
                            or pid <= 0
                            or type(qty) is not int
                            or not 1 <= qty <= 20
                            or (vid is not None and (type(vid) is not int or vid <= 0))
                        ):
                            raise core.Invalid("Invalid cart item", 400)
                        key = (pid, vid)
                        if key in seen:
                            raise core.Invalid("Duplicate product variant", 400)
                        seen.add(key)
                        normalized.append(
                            {"id": pid, "quantity": qty, "variant_id": vid}
                        )
                    row = db.execute(
                        "SELECT revision FROM customer_carts WHERE user_id=?",
                        (user["id"],),
                    ).fetchone()
                    revision = (row["revision"] + 1) if row else 1
                    db.execute(
                        """INSERT INTO customer_carts(user_id,payload,revision,updated_at)
                        VALUES(?,?,?,?)
                        ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload,
                        revision=excluded.revision,updated_at=excluded.updated_at""",
                        (
                            user["id"],
                            json.dumps(normalized, separators=(",", ":")),
                            revision,
                            int(time.time()),
                        ),
                    )
                    db.commit()
                    result = {"items": normalized, "revision": revision}
                else:
                    raise core.Invalid("Use GET or POST", 405)
            h.reply(200, result)
        except core.Invalid as e:
            h.reply(e.status, {"error": str(e)})
        return True
    if route == "/api/account/reauth":
        if h.command != "POST":
            h.reply(405, {"error": "Use POST"})
            return True
        return reauthenticate(h, data, connect, verify)
    if route not in (
        "/api/account/sessions",
        "/api/account/revoke-session",
        "/api/account/revoke-all",
    ):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            if route == "/api/account/sessions":
                if h.command != "GET":
                    raise core.Invalid("Method not allowed", 405)
                current = token_hash(h)
                rows = db.execute(
                    "SELECT s.rowid id,s.token_hash,s.expires_at,m.created_at,m.device FROM sessions s LEFT JOIN session_metadata m ON m.token_hash=s.token_hash LEFT JOIN session_activity a ON a.token_hash=s.token_hash WHERE s.user_id=? AND s.expires_at>? AND (a.last_seen IS NULL OR a.last_seen>?) ORDER BY s.expires_at DESC LIMIT 100",
                    (
                        user["id"],
                        int(time.time()),
                        int(time.time()) - idle_seconds(user["role"]),
                    ),
                ).fetchall()
                result = {
                    "sessions": [
                        {
                            "id": r["id"],
                            "expires_at": r["expires_at"],
                            "created_at": r["created_at"],
                            "device": r["device"]
                            or "Existing session (device unknown)",
                            "current": r["token_hash"] == current,
                        }
                        for r in rows
                    ],
                    "limit": 100,
                }
            else:
                if h.command != "POST":
                    raise core.Invalid("Method not allowed", 405)
                db.execute("BEGIN IMMEDIATE")
                if route.endswith("revoke-all"):
                    password = data.get("current_password", "")
                    if not isinstance(password, str) or len(password) > 128:
                        raise core.Invalid("Invalid password", 400)
                    record = db.execute(
                        "SELECT password_hash FROM users WHERE id=?", (user["id"],)
                    ).fetchone()
                    if not verify(password, record[0]):
                        raise core.Invalid("Current password is incorrect", 403)
                    db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
                    core.audit(db, user, "all_sessions_revoked", user["id"])
                else:
                    sid = core.integer(data, "id")
                    if (
                        db.execute(
                            "DELETE FROM sessions WHERE rowid=? AND user_id=?",
                            (sid, user["id"]),
                        ).rowcount
                        != 1
                    ):
                        raise core.Invalid("Session not found", 404)
                    core.audit(db, user, "own_session_revoked", sid)
                db.execute(
                    "DELETE FROM session_metadata WHERE token_hash NOT IN (SELECT token_hash FROM sessions)"
                )
                result = {
                    "message": "Sessions revoked. Revoked devices must sign in again."
                }
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


SENSITIVE_WRITES = {
    "/api/workspace/editorial/review",
    "/api/workspace/technical/cancel",
    "/api/workspace/campaigns/approve",
    "/api/seller-staff/create",
    "/api/seller-staff/update",
    "/api/financial-approvals/review",
    "/api/financial-approvals/policy",
    "/api/private-files/kyc-review",
    "/api/workspace/tools/category-rollback",
    "/api/workspace/tools/audit-cancel",
    "/api/workspace/tools/publish",
    "/api/workspace/tools/unpublish",
    "/api/finance/collect",
    "/api/finance/payout-request",
    "/api/finance/payout-status",
    "/api/finance/rate",
    "/api/business/receipt",
    "/api/pro/receipt-reverse",
    "/api/pro/triage",
    "/api/pro/return-inspect",
    "/api/pro/control",
    "/api/tickets/status",
    "/api/workspace/roles",
    "/api/team/create",
    "/api/team/update",
    "/api/team/reset-password",
    "/api/team/revoke",
}

SENSITIVE_READS = {
    "/api/invoice",
    "/api/pro/export",
    "/api/private-files/download",
    "/api/workspace/campaigns/download.eml",
    "/api/admin/backup",
    "/api/seller/inventory.csv",
    "/api/business/statement",
}


def require_recent(h, route, connect, read=False):
    sensitive = route in SENSITIVE_READS if read else (
        route in SENSITIVE_WRITES
        or route.startswith("/api/admin/")
        and route not in ("/api/admin/first-setup", "/api/admin/setup-status")
    )
    if read and route == "/api/business/statement":
        sensitive = (
            parse_qs(urlsplit(h.path).query).get("format", [""])[0] == "pdf"
        )
    if not sensitive:
        return True
    with connect() as db:
        user = h.current_user(db)
        if not user:
            return True  # Existing handler enforces its authentication and role.
        row = db.execute(
            "SELECT verified_at FROM session_reauth WHERE token_hash=?",
            (token_hash(h),),
        ).fetchone()
    if row and int(time.time()) - 300 <= row[0] <= int(time.time()):
        return True
    h.reply(
        428,
        {
            "error": "Confirm your password before this sensitive action.",
            "reauth_required": True,
        },
    )
    return False


def reauthenticate(h, data, connect, verify):
    import admin_mfa

    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            moment = int(time.time())
            key = "reauth:" + str(user["id"])
            limited = False
            db.execute("BEGIN IMMEDIATE")
            db.execute(
                "DELETE FROM recovery_limits WHERE bucket=? AND started_at<=?",
                (key, moment - 900),
            )
            row = db.execute(
                "SELECT attempts FROM recovery_limits WHERE bucket=?", (key,)
            ).fetchone()
            if row and row[0] >= 5:
                limited = True
            elif row:
                db.execute(
                    "UPDATE recovery_limits SET attempts=attempts+1 WHERE bucket=?",
                    (key,),
                )
            else:
                db.execute("INSERT INTO recovery_limits VALUES(?,?,1)", (key, moment))
        if limited:
            raise core.Invalid(
                "Too many confirmation attempts. Try again in fifteen minutes.", 429
            )
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            password = data.get("password", "")
            record = db.execute(
                "SELECT password_hash FROM users WHERE id=?", (user["id"],)
            ).fetchone()
            if (
                not isinstance(password, str)
                or len(password) > 128
                or not verify(password, record[0])
            ):
                raise core.Invalid("Password is incorrect", 403)
            factor = db.execute(
                "SELECT enabled FROM admin_mfa WHERE user_id=?", (user["id"],)
            ).fetchone()
            if (
                factor
                and factor[0]
                and not admin_mfa.verify(db, user["id"], data.get("otp"))
            ):
                raise core.Invalid("Fresh authenticator or recovery code required", 403)
            old = token_hash(h)
            session = db.execute(
                "SELECT expires_at FROM sessions WHERE token_hash=? AND user_id=?",
                (old, user["id"]),
            ).fetchone()
            if not session:
                raise core.Invalid("Session changed; sign in again", 401)
            token = secrets.token_hex(32)
            digest = hashlib.sha256(token.encode()).hexdigest()
            if (
                db.execute(
                    "DELETE FROM sessions WHERE token_hash=? AND user_id=?",
                    (old, user["id"]),
                ).rowcount
                != 1
            ):
                raise core.Invalid("Session changed; sign in again", 401)
            db.execute(
                "INSERT INTO sessions VALUES(?,?,?)", (digest, user["id"], session[0])
            )
            db.execute("DELETE FROM session_activity WHERE token_hash=?", (old,))
            record_login(db, token, h)
            core.audit(db, user, "session_reauthenticated", user["id"])
        cookie = (
            "bongora_session="
            + token
            + "; HttpOnly; SameSite=Strict; Path=/; Max-Age="
            + str(max(0, session[0] - moment))
        )
        if h.base_url().startswith("https://"):
            cookie += "; Secure"
        h.reply(
            200,
            {"message": "Identity confirmed for five minutes. Session rotated."},
            cookie,
        )
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True


def idle_seconds(role):
    import os

    defaults = {
        "admin": 1800,
        "employee": 1800,
        "seller": 7200,
        "seller_pending": 7200,
        "seller_staff": 7200,
        "customer": 86400,
    }
    try:
        return max(
            300,
            min(
                30 * 86400,
                int(
                    os.environ.get(
                        "BONGORA_IDLE_" + role.upper(), defaults.get(role, 1800)
                    )
                ),
            ),
        )
    except ValueError:
        return defaults.get(role, 1800)


def idle_valid(db, digest, role):
    row = db.execute(
        "SELECT last_seen FROM session_activity WHERE token_hash=?", (digest,)
    ).fetchone()
    return (
        not row
        or int(time.time()) - idle_seconds(role) < row[0] <= int(time.time()) + 60
    )


def touch_request(h, connect):
    """Only foreground actions extend idle time; background polling does not."""
    from urllib.parse import urlsplit

    route = urlsplit(h.path).path
    if h.command == "GET" and not (
        route.endswith(".html")
        or route in ("/", "/api/catalog")
        or route.startswith("/p/")
    ):
        return
    with connect() as db:
        user = h.current_user(db)
        if not user:
            return
        digest = token_hash(h)
        moment = int(time.time())
        db.execute(
            "INSERT INTO session_activity VALUES(?,?) ON CONFLICT(token_hash) DO UPDATE SET last_seen=excluded.last_seen WHERE session_activity.last_seen<?",
            (digest, moment, moment - 60),
        )
