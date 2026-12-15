"""Optional admin TOTP with one-use recovery codes and replay protection."""

import base64, hashlib, hmac, secrets, struct, time
from urllib.parse import quote
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS admin_mfa(user_id INTEGER PRIMARY KEY REFERENCES users(id),secret TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,last_step INTEGER NOT NULL DEFAULT -1,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS admin_recovery(user_id INTEGER NOT NULL REFERENCES users(id),code_hash TEXT NOT NULL,PRIMARY KEY(user_id,code_hash));"""
    )


def totp(secret, step):
    key = base64.b32decode(secret)
    raw = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    off = raw[-1] & 15
    return str(
        (struct.unpack(">I", raw[off : off + 4])[0] & 0x7FFFFFFF) % 1000000
    ).zfill(6)


def verify(db, uid, code, allow_pending=False):
    row = db.execute("SELECT * FROM admin_mfa WHERE user_id=?", (uid,)).fetchone()
    if not row or (not row["enabled"] and not allow_pending):
        return True
    if not isinstance(code, str):
        return False
    step = int(time.time()) // 30
    for candidate in (step - 1, step, step + 1):
        if candidate > row["last_step"] and hmac.compare_digest(
            totp(row["secret"], candidate), code
        ):
            return bool(
                db.execute(
                    "UPDATE admin_mfa SET last_step=? WHERE user_id=? AND last_step<?",
                    (candidate, uid, candidate),
                ).rowcount
            )
    if row["enabled"] and not allow_pending:
        digest = hashlib.sha256(code.strip().encode()).hexdigest()
        return bool(
            db.execute(
                "DELETE FROM admin_recovery WHERE user_id=? AND code_hash=?",
                (uid, digest),
            ).rowcount
        )
    return False


def handle(h, route, data, db, user, verify_password):
    if user["role"] not in ("admin", "customer"):
        raise core.Invalid("Admin or customer account required", 403)
    user = db.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone()
    if not isinstance(data.get("password"), str) or not verify_password(
        data["password"], user["password_hash"]
    ):
        raise core.Invalid("Current password required", 403)
    row = db.execute(
        "SELECT * FROM admin_mfa WHERE user_id=?", (user["id"],)
    ).fetchone()
    if route == "setup":
        if row and row["enabled"]:
            raise core.Invalid("MFA already enabled", 409)
        secret = base64.b32encode(secrets.token_bytes(20)).decode()
        db.execute(
            "INSERT INTO admin_mfa VALUES(?,?,0,-1,?) ON CONFLICT(user_id) DO UPDATE SET secret=excluded.secret,last_step=-1,created_at=excluded.created_at",
            (user["id"], secret, core.now()),
        )
        return {
            "secret": secret,
            "uri": "otpauth://totp/"
            + quote("BongoraBD:" + user["email"], safe="")
            + "?secret="
            + secret
            + "&issuer=BongoraBD&algorithm=SHA1&digits=6&period=30",
        }
    if not row:
        raise core.Invalid("Set up MFA first", 409)
    if route == "enable":
        if row["enabled"]:
            raise core.Invalid("MFA already enabled", 409)
        if not verify(db, user["id"], data.get("code"), True):
            raise core.Invalid("Invalid or reused authenticator code", 403)
        codes = [secrets.token_hex(8) for _ in range(8)]
        db.execute("DELETE FROM admin_recovery WHERE user_id=?", (user["id"],))
        db.executemany(
            "INSERT INTO admin_recovery VALUES(?,?)",
            [(user["id"], hashlib.sha256(c.encode()).hexdigest()) for c in codes],
        )
        db.execute("UPDATE admin_mfa SET enabled=1 WHERE user_id=?", (user["id"],))
        db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
        core.audit(db, user, "admin_mfa_enabled", user["id"])
        return {
            "recovery_codes": codes,
            "message": "MFA enabled. All existing sessions revoked. Save recovery codes privately, then sign in again.",
        }
    if route == "disable":
        if not row["enabled"] or not verify(db, user["id"], data.get("code")):
            raise core.Invalid("Authenticator or recovery code required", 403)
        db.execute("DELETE FROM admin_recovery WHERE user_id=?", (user["id"],))
        db.execute("DELETE FROM admin_mfa WHERE user_id=?", (user["id"],))
        db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
        core.audit(db, user, "admin_mfa_disabled", user["id"])
        return {"message": "MFA disabled; sign in again."}
    raise core.Invalid("Invalid MFA action")
