"""Owner-assisted offline recovery. Email delivery explicitly remains disconnected."""

import hashlib, secrets, time
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS recovery_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS recovery_requests(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending');
 CREATE UNIQUE INDEX IF NOT EXISTS idx_recovery_pending ON recovery_requests(user_id) WHERE status='pending';
 CREATE TABLE IF NOT EXISTS recovery_tokens(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,used_at INTEGER,issued_by INTEGER NOT NULL REFERENCES users(id));
 CREATE TABLE IF NOT EXISTS recovery_limits(bucket TEXT PRIMARY KEY,started_at INTEGER NOT NULL,attempts INTEGER NOT NULL);
 INSERT OR IGNORE INTO recovery_migrations VALUES('020_owner_assisted_reset');"""
    )


def allow(h, route, data, connect):
    if route not in (
        "/api/account/reset-request",
        "/api/account/reset",
        "/api/account/reset-issue",
    ):
        return True
    moment = int(time.time())
    ip = hashlib.sha256(h.request_ip().encode()).hexdigest()
    # Values are hashed keys, never passwords/tokens. Rate state survives restart.
    keys = [("ip:" + route + ":" + ip, 20)]
    if route.endswith("reset-request"):
        email = data.get("email", "")
        email = email.strip().lower() if isinstance(email, str) else ""
        keys.append(("account:" + hashlib.sha256(email.encode()).hexdigest(), 5))
    denied = False
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM recovery_limits WHERE started_at<?", (moment - 900,))
        for key, cap in keys:
            row = db.execute(
                "SELECT attempts FROM recovery_limits WHERE bucket=?", (key,)
            ).fetchone()
            if row and row[0] >= cap:
                denied = True
                continue
            if not row:
                if (
                    db.execute("SELECT count(*) FROM recovery_limits").fetchone()[0]
                    >= 10000
                ):
                    denied = True
                    continue
                db.execute("INSERT INTO recovery_limits VALUES(?,?,1)", (key, moment))
            else:
                db.execute(
                    "UPDATE recovery_limits SET attempts=attempts+1 WHERE bucket=?",
                    (key,),
                )
    if denied:
        h.reply(
            429, {"error": "Too many recovery attempts. Try again in fifteen minutes."}
        )
        return False
    return True


def handle(h, route, data, connect, make_password, verify):
    if route not in (
        "/api/account/reset-request",
        "/api/account/reset",
        "/api/account/reset-issue",
        "/api/account/recovery-requests",
    ):
        return False
    try:
        if route == "/api/account/recovery-requests":
            if h.command != "GET":
                raise core.Invalid("Method not allowed", 405)
            with connect() as db:
                user = h.current_user(db)
                if (
                    not user
                    or user["role"] != "admin"
                    or (isinstance(user, dict) and user.get("actual_role"))
                ):
                    raise core.Invalid("Primary administrator required", 403)
                q = parse_qs(urlsplit(h.path).query)
                page = max(1, min(10000, int(q.get("page", ["1"])[0])))
                rows = [
                    dict(r)
                    for r in db.execute(
                        "SELECT r.id,r.created_at,u.id user_id,u.fullname,u.email,u.role FROM recovery_requests r JOIN users u ON u.id=r.user_id WHERE r.status='pending' ORDER BY r.id LIMIT 50 OFFSET ?",
                        ((page - 1) * 50,),
                    )
                ]
            h.reply(
                200,
                {
                    "requests": rows,
                    "page": page,
                    "delivery": "Not Connected; owner-assisted verified handoff only",
                },
            )
            return True
        if h.command != "POST":
            raise core.Invalid("Method not allowed", 405)
        if not allow(h, route, data, connect):
            return True
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            moment = int(time.time())
            if route.endswith("reset-request"):
                email = core.text(data, "email", 3, 254).lower()
                row = db.execute(
                    "SELECT id FROM users WHERE email=? AND role IN ('customer','seller','seller_pending')",
                    (email,),
                ).fetchone()
                if row:
                    db.execute(
                        "INSERT OR IGNORE INTO recovery_requests(user_id,created_at) VALUES(?,?)",
                        (row[0], moment),
                    )
                result = {
                    "message": "If this account is eligible, a recovery request is recorded. Contact support to verify your identity. Email delivery is Not Connected."
                }
            elif route.endswith("reset-issue"):
                user = h.current_user(db)
                if (
                    not user
                    or user["role"] != "admin"
                    or (isinstance(user, dict) and user.get("actual_role"))
                ):
                    raise core.Invalid("Primary administrator required", 403)
                password = data.get("current_password", "")
                if (
                    not isinstance(password, str)
                    or len(password) > 128
                    or not verify(
                        password,
                        db.execute(
                            "SELECT password_hash FROM users WHERE id=?", (user["id"],)
                        ).fetchone()[0],
                    )
                ):
                    raise core.Invalid("Current administrator password required", 403)
                rid = core.integer(data, "request_id")
                request = db.execute(
                    "SELECT r.*,u.role FROM recovery_requests r JOIN users u ON u.id=r.user_id WHERE r.id=? AND r.status='pending'",
                    (rid,),
                ).fetchone()
                if not request:
                    raise core.Invalid("Pending recovery request not found", 404)
                if request["role"] not in ("customer", "seller", "seller_pending"):
                    raise core.Invalid("Account is not eligible", 403)
                if data.get("identity_verified") is not True:
                    raise core.Invalid(
                        "Verify account ownership before issuing recovery", 400
                    )
                token = secrets.token_urlsafe(32)
                digest = hashlib.sha256(token.encode()).hexdigest()
                uid = request["user_id"]
                db.execute("DELETE FROM recovery_tokens WHERE user_id=?", (uid,))
                db.execute(
                    "INSERT INTO recovery_tokens VALUES(?,?,?,NULL,?)",
                    (digest, uid, moment + 900, user["id"]),
                )
                db.execute(
                    "UPDATE recovery_requests SET status='issued' WHERE id=?", (rid,)
                )
                core.audit(db, user, "recovery_token_issued", uid)
                result = {
                    "token": token,
                    "expires_at": moment + 900,
                    "message": "One-time token. Deliver privately only to the verified account owner. No email was sent.",
                }
            else:
                token = data.get("token", "")
                password = data.get("new_password", "")
                if (
                    not isinstance(token, str)
                    or not 32 <= len(token) <= 128
                    or not isinstance(password, str)
                    or not 8 <= len(password) <= 128
                ):
                    raise core.Invalid("Invalid recovery information", 400)
                digest = hashlib.sha256(token.encode()).hexdigest()
                row = db.execute(
                    "SELECT user_id FROM recovery_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?",
                    (digest, moment),
                ).fetchone()
                if not row:
                    raise core.Invalid(
                        "Recovery token is invalid, expired or already used", 400
                    )
                if (
                    db.execute(
                        "UPDATE recovery_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL AND expires_at>?",
                        (moment, digest, moment),
                    ).rowcount
                    != 1
                ):
                    raise core.Invalid("Recovery token is invalid", 400)
                import password_policy

                password_policy.validate(password)
                db.execute(
                    "UPDATE users SET password_hash=? WHERE id=?",
                    (make_password(password), row[0]),
                )
                db.execute("DELETE FROM sessions WHERE user_id=?", (row[0],))
                core.audit(
                    db, {"id": row[0], "role": "customer"}, "password_recovered", row[0]
                )
                result = {
                    "message": "Password updated. All previous sessions revoked. Sign in again."
                }
        h.reply(200, result)
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid recovery information"})
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    return True
