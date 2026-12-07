"""Primary-owner local security observations. No email/SMS alerts are fabricated."""

import hashlib, os, json
from datetime import datetime, timezone, timedelta
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS security_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS security_events(id INTEGER PRIMARY KEY,actor_id INTEGER,event TEXT NOT NULL,peer_tag TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_security_events_date ON security_events(created_at,id);
 INSERT OR IGNORE INTO security_migrations VALUES('021_local_security_observations');"""
    )


def auth_failure(db, h, user, event):
    if (
        db.execute(
            "SELECT count(*) FROM security_events WHERE created_at>=date('now')"
        ).fetchone()[0]
        >= 10000
    ):
        return
    db.execute(
        "INSERT INTO security_events(actor_id,event,peer_tag,created_at) VALUES(?,?,?,?)",
        (
            user["id"] if user else None,
            event,
            hashlib.sha256(h.request_ip().encode()).hexdigest(),
            core.now(),
        ),
    )


def handle(h, route, connect, root):
    if route != "/api/security/overview":
        return False
    if not h.authorize_api(route):
        return True
    with connect() as db:
        user = h.current_user(db)
        if (
            not user
            or user["role"] != "admin"
            or isinstance(user, dict)
            and user.get("actual_role")
        ):
            h.reply(403, {"error": "Primary administrator required"})
            return True
        cutoff = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        failures = [
            dict(r)
            for r in db.execute(
                "SELECT event,count(*) count FROM security_events WHERE created_at>=? GROUP BY event",
                (cutoff,),
            )
        ]
        recent = [
            dict(r)
            for r in db.execute(
                "SELECT id,actor_id,event,created_at FROM security_events ORDER BY id DESC LIMIT 50"
            )
        ]
        privileged = [
            dict(r)
            for r in db.execute(
                "SELECT id,event,actor,target_id,created_at FROM audit_events WHERE event LIKE '%mfa%' OR event LIKE '%role%' OR event LIKE '%password%' OR event LIKE '%session%' ORDER BY id DESC LIMIT 50"
            )
        ]
        try:
            threshold = max(
                1, int(os.environ.get("BONGORA_FINANCIAL_ALERT_PAISA", "10000000"))
            )
        except ValueError:
            threshold = 10000000
        refunds = [
            dict(r)
            for r in db.execute(
                "SELECT id,item_id,-gross_paisa amount_paisa,created_at FROM financial_entries WHERE kind='refund' AND -gross_paisa>=? ORDER BY id DESC LIMIT 50",
                (threshold,),
            )
        ]
        payouts = [
            dict(r)
            for r in db.execute(
                "SELECT id,store_id,amount_paisa,status,created_at FROM seller_payouts WHERE amount_paisa>=? ORDER BY id DESC LIMIT 50",
                (threshold,),
            )
        ]
    backup = {"status": "No recorded backup verification"}
    try:
        record = json.loads((root / "backups/status.json").read_text())
        backup = {
            "ok": record.get("ok") is True,
            "checked_at": record.get("checked_at"),
            "scope": "Local backup verification record; not proof of an encrypted offsite copy",
        }
    except (OSError, ValueError, TypeError):
        pass
    h.reply(
        200,
        {
            "failed_authentication_last_24h": failures,
            "recent_auth_events": recent,
            "privileged_changes": privileged,
            "large_refunds": refunds,
            "large_payouts": payouts,
            "financial_alert_threshold_paisa": threshold,
            "privileged_mfa_enforced": os.environ.get("BONGORA_REQUIRE_STAFF_MFA")
            == "1",
            "backup": backup,
            "email_alerts": "Not Connected",
            "sms_alerts": "Not Connected",
            "scope": "Local observations only. Open/refresh to review. Recent lists are bounded to 50; no remote alerts sent. Thresholds flag review, not automatic approval or financial changes.",
        },
    )
    return True
