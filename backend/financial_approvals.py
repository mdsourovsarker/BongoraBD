"""Two distinct authorized people approve large manual financial operations.
Approvals bind to the authoritative amount and canonical server payload, and are
consumed atomically in the same DB transaction as the original operation.
"""

import hashlib, json
from urllib.parse import urlsplit, parse_qs
import marketplace_services as core


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS payout_request_keys(user_id INTEGER NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,payout_id INTEGER NOT NULL REFERENCES seller_payouts(id),amount_paisa INTEGER NOT NULL,PRIMARY KEY(user_id,request_key));
 CREATE TABLE IF NOT EXISTS financial_policy(id INTEGER PRIMARY KEY CHECK(id=1),refund_threshold_paisa INTEGER NOT NULL,payout_threshold_paisa INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0);
 INSERT OR IGNORE INTO financial_policy VALUES(1,10000000,10000000,0);
 CREATE TABLE IF NOT EXISTS financial_approvals(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,target_id INTEGER NOT NULL,amount_paisa INTEGER NOT NULL,payload TEXT NOT NULL,operation_key TEXT NOT NULL UNIQUE,initiator_id INTEGER NOT NULL REFERENCES users(id),reviewer_id INTEGER REFERENCES users(id),status TEXT NOT NULL DEFAULT 'pending',revision INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,reviewed_at TEXT);
 CREATE INDEX IF NOT EXISTS idx_financial_approvals_status ON financial_approvals(status,id);"""
    )


def primary(user):
    return user["role"] == "admin" and not (
        isinstance(user, dict) and user.get("actual_role")
    )


def allowed(db, user, permission):
    import team

    return primary(user) or team.has(db, user["id"], permission)


def gate(db, user, kind, target, amount, payload):
    field = {"refund": "refund_threshold_paisa", "payout": "payout_threshold_paisa"}[
        kind
    ]
    threshold = db.execute(
        "SELECT " + field + " FROM financial_policy WHERE id=1"
    ).fetchone()[0]
    if amount < threshold:
        return None
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    key = hashlib.sha256(
        (kind + ":" + str(target) + ":" + str(amount) + ":" + encoded).encode()
    ).hexdigest()
    row = db.execute(
        "SELECT * FROM financial_approvals WHERE operation_key=?", (key,)
    ).fetchone()
    if not row:
        aid = db.execute(
            "INSERT INTO financial_approvals(kind,target_id,amount_paisa,payload,operation_key,initiator_id,created_at) VALUES(?,?,?,?,?,?,?)",
            (kind, target, amount, encoded, key, user["id"], core.now()),
        ).lastrowid
        core.audit(db, user, "financial_approval_requested", aid)
        return {
            "message": "A different authorized reviewer must approve this operation. No money or status changed.",
            "approval_required": aid,
        }
    if row["initiator_id"] != user["id"]:
        raise core.Invalid(
            "Only the original requester can execute this approved operation", 403
        )
    if row["status"] == "pending":
        return {
            "message": "Waiting for a different authorized reviewer. No money or status changed.",
            "approval_required": row["id"],
        }
    if row["status"] != "approved":
        raise core.Invalid("Approval rejected or already consumed", 409)
    if row["reviewer_id"] == user["id"]:
        raise core.Invalid("Self-approval is not allowed", 403)
    reviewer = db.execute(
        "SELECT id,role FROM users WHERE id=?", (row["reviewer_id"],)
    ).fetchone()
    import account_control

    if (
        not reviewer
        or not account_control.active(db, reviewer["id"])
        or not allowed(db, reviewer, "finance_approve")
    ):
        db.execute(
            "UPDATE financial_approvals SET status='pending',reviewer_id=NULL,revision=revision+1,reason='Reviewer permission changed; review again' WHERE id=?",
            (row["id"],),
        )
        core.audit(db, user, "financial_approval_recheck_required", row["id"])
        return {
            "message": "Reviewer permission changed. A currently authorized independent reviewer must approve again.",
            "approval_required": row["id"],
        }
    if (
        db.execute(
            "UPDATE financial_approvals SET status='consumed',revision=revision+1 WHERE id=? AND status='approved'",
            (row["id"],),
        ).rowcount
        != 1
    ):
        raise core.Invalid("Approval changed; refresh", 409)
    core.audit(db, user, "financial_approval_consumed", row["id"])
    return None


def handle(h, route, data, connect):
    if not route.startswith("/api/financial-approvals/"):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            if not (
                allowed(db, user, "finance_manage")
                or allowed(db, user, "finance_approve")
            ):
                raise core.Invalid("Financial operation permission required", 403)
            action = route.rsplit("/", 1)[-1]
            if action == "policy":
                if data is not None:
                    if not primary(user):
                        raise core.Invalid("Primary administrator required", 403)
                    revision = core.integer(data, "revision", 0)
                    refund = core.integer(data, "refund_threshold_paisa", 100, 10**12)
                    payout = core.integer(data, "payout_threshold_paisa", 100, 10**12)
                    db.execute("BEGIN IMMEDIATE")
                    if (
                        db.execute(
                            "UPDATE financial_policy SET refund_threshold_paisa=?,payout_threshold_paisa=?,revision=revision+1 WHERE id=1 AND revision=?",
                            (refund, payout, revision),
                        ).rowcount
                        != 1
                    ):
                        raise core.Invalid("Policy changed; refresh", 409)
                    core.audit(db, user, "financial_thresholds_changed", 1)
                result = dict(
                    db.execute("SELECT * FROM financial_policy WHERE id=1").fetchone()
                )
                result["owner"] = primary(user)
            elif action == "requests" and data is None:
                q = parse_qs(urlsplit(h.path).query)
                page = int(q.get("page", ["1"])[0])
                status = q.get("status", ["pending"])[0]
                if not 1 <= page <= 100000 or status not in (
                    "pending",
                    "approved",
                    "rejected",
                    "consumed",
                ):
                    raise ValueError()
                total = db.execute(
                    "SELECT count(*) FROM financial_approvals WHERE status=?", (status,)
                ).fetchone()[0]
                rows = [
                    dict(r)
                    for r in db.execute(
                        "SELECT id,kind,target_id,amount_paisa,payload,initiator_id,reviewer_id,status,revision,reason,created_at,reviewed_at FROM financial_approvals WHERE status=? ORDER BY id DESC LIMIT 25 OFFSET ?",
                        (status, (page - 1) * 25),
                    )
                ]
                for r in rows:
                    r["payload"] = json.loads(r["payload"])
                result = {
                    "requests": rows,
                    "page": page,
                    "pages": max(1, (total + 24) // 25),
                    "user_id": user["id"],
                    "can_review": allowed(db, user, "finance_approve"),
                }
            elif action == "review" and data is not None:
                if not allowed(db, user, "finance_approve"):
                    raise core.Invalid("Financial approval permission required", 403)
                aid = core.integer(data, "approval_id")
                revision = core.integer(data, "revision", 0)
                status = data.get("status")
                reason = core.text(data, "reason", 10, 500)
                if status not in ("approved", "rejected"):
                    raise core.Invalid("Choose approve or reject")
                db.execute("BEGIN IMMEDIATE")
                old = db.execute(
                    "SELECT * FROM financial_approvals WHERE id=?", (aid,)
                ).fetchone()
                if not old:
                    raise core.Invalid("Request not found", 404)
                if old["initiator_id"] == user["id"]:
                    raise core.Invalid(
                        "A different person must review this request", 403
                    )
                if (
                    db.execute(
                        "UPDATE financial_approvals SET status=?,reason=?,reviewer_id=?,reviewed_at=?,revision=revision+1 WHERE id=? AND status='pending' AND revision=?",
                        (status, reason, user["id"], core.now(), aid, revision),
                    ).rowcount
                    != 1
                ):
                    raise core.Invalid("Request already reviewed or changed", 409)
                core.audit(db, user, "financial_request_" + status, aid)
                result = {
                    "message": "Financial request "
                    + status
                    + ". Original requester must execute the unchanged operation."
                }
            else:
                raise core.Invalid("Endpoint not found", 404)
        h.reply(200, result)
    except core.Invalid as err:
        h.reply(err.status, {"error": str(err)})
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid approval input"})
    return True
