"""Local consent-based campaign approval/outbox; never claims or performs delivery."""

import json, secrets, hashlib, time, string
from datetime import datetime, timezone
from email.message import EmailMessage
from email.policy import SMTP
from urllib.parse import urlsplit, parse_qs, quote
import marketplace_services as core
import workspace_services as workspace


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS email_campaigns(id INTEGER PRIMARY KEY,title TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,segment TEXT NOT NULL,scheduled_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',revision INTEGER NOT NULL DEFAULT 0,created_by INTEGER NOT NULL REFERENCES users(id),approved_by INTEGER REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS email_campaign_history(id INTEGER PRIMARY KEY,campaign_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS unsubscribe_tokens(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,used_at INTEGER);
 CREATE TABLE IF NOT EXISTS email_outbox(id INTEGER PRIMARY KEY,campaign_id INTEGER NOT NULL REFERENCES email_campaigns(id),campaign_revision INTEGER NOT NULL,user_id INTEGER NOT NULL REFERENCES users(id),subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'queued',created_at TEXT NOT NULL,UNIQUE(campaign_id,campaign_revision,user_id));
 CREATE INDEX IF NOT EXISTS idx_email_outbox_campaign ON email_outbox(campaign_id,id);
 CREATE INDEX IF NOT EXISTS idx_email_due ON email_campaigns(status,scheduled_at);"""
    )


def template(value, limit):
    value = core.text({"v": value}, "v", 1, limit)
    try:
        for _, field, fmt, conv in string.Formatter().parse(value):
            if field is not None and (
                field not in ("name", "unsubscribe_url") or fmt or conv
            ):
                raise ValueError()
    except ValueError:
        raise core.Invalid("Use only {name} and {unsubscribe_url} variables")
    return value


def recipients(db, segment, after):
    extra = (
        " AND EXISTS(SELECT 1 FROM marketing_events e JOIN analytics_consent a ON a.user_id=e.user_id AND a.enabled=1 WHERE e.user_id=u.id AND e.event='cart_view' AND julianday(e.created_at)>=julianday('now','-7 days') AND julianday(e.created_at)<=julianday('now','-1 day') AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer_id=u.id AND o.created_at>=e.created_at))"
        if segment == "cart_followup"
        else ""
    )
    return db.execute(
        "SELECT u.id,u.fullname,u.email FROM users u JOIN notification_preferences p ON p.user_id=u.id AND p.marketing_opt_in=1 WHERE u.role='customer' AND u.id>? AND NOT EXISTS(SELECT 1 FROM account_states a WHERE a.user_id=u.id AND a.active=0)"
        + extra
        + " ORDER BY u.id LIMIT 100",
        (after,),
    ).fetchall()


def prepare(db, user, cid, after, base):
    campaign = db.execute("SELECT * FROM email_campaigns WHERE id=?", (cid,)).fetchone()
    if not campaign or campaign["status"] != "approved":
        raise core.Invalid("Approved campaign required", 409)
    if campaign["scheduled_at"] > core.now():
        raise core.Invalid("Campaign is not due yet", 409)
    rows = recipients(db, campaign["segment"], after)
    count = 0
    for person in rows:
        if db.execute(
            "SELECT 1 FROM email_outbox WHERE campaign_id=? AND campaign_revision=? AND user_id=?",
            (cid, campaign["revision"], person["id"]),
        ).fetchone():
            continue
        token = secrets.token_urlsafe(32)
        db.execute(
            "INSERT INTO unsubscribe_tokens VALUES(?,?,?,NULL)",
            (
                hashlib.sha256(token.encode()).hexdigest(),
                person["id"],
                int(time.time()) + 365 * 86400,
            ),
        )
        name = " ".join(person["fullname"].split())[:100]
        url = base + "/unsubscribe.html?token=" + quote(token)
        values = {"name": name, "unsubscribe_url": url}
        body = campaign["body"].format_map(values)
        if "{unsubscribe_url}" not in campaign["body"]:
            body += "\n\nUnsubscribe: " + url
        db.execute(
            "INSERT INTO email_outbox(campaign_id,campaign_revision,user_id,subject,body,created_at) VALUES(?,?,?,?,?,?)",
            (
                cid,
                campaign["revision"],
                person["id"],
                campaign["subject"]
                .format_map(values)
                .replace("\r", " ")
                .replace("\n", " "),
                body,
                core.now(),
            ),
        )
        count += 1
    core.audit(db, user, "campaign_outbox_prepared", cid)
    return {
        "message": "Prepared "
        + str(count)
        + " local draft messages. Email provider Not Connected; nothing sent.",
        "prepared": count,
        "next_after_user": rows[-1]["id"] if len(rows) == 100 else None,
        "delivery": "Not Connected",
    }


def unsubscribe(h, data, connect):
    token = data.get("token", "")
    if not isinstance(token, str) or len(token) > 200:
        h.reply(200, {"message": "Your unsubscribe request has been processed."})
        return True
    digest = hashlib.sha256(token.encode()).hexdigest()
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT * FROM unsubscribe_tokens WHERE token_hash=? AND expires_at>?",
            (digest, int(time.time())),
        ).fetchone()
        if row and row["used_at"] is None:
            uid = row["user_id"]
            pref = db.execute(
                "SELECT product_alerts,marketing_opt_in FROM notification_preferences WHERE user_id=?",
                (uid,),
            ).fetchone()
            if pref and pref["marketing_opt_in"]:
                db.execute(
                    "UPDATE notification_preferences SET marketing_opt_in=0,updated_at=? WHERE user_id=?",
                    (core.now(), uid),
                )
                db.execute(
                    "INSERT INTO consent_history(user_id,product_alerts,marketing_opt_in,created_at) VALUES(?,?,0,?)",
                    (uid, pref["product_alerts"], core.now()),
                )
            db.execute(
                "UPDATE unsubscribe_tokens SET used_at=? WHERE token_hash=?",
                (int(time.time()), digest),
            )
            db.execute(
                "UPDATE email_outbox SET status='withdrawn',subject='',body='' WHERE user_id=? AND status='queued'",
                (uid,),
            )
    h.reply(200, {"message": "Your unsubscribe request has been processed."})
    return True


def handle(h, route, data, connect):
    if route == "/api/marketing/unsubscribe":
        if data is None:
            h.reply(405, {"error": "Confirm unsubscribe using POST"})
            return True
        return unsubscribe(h, data, connect)
    if not route.startswith("/api/workspace/campaigns/"):
        return False
    try:
        with connect() as db:
            user, role = workspace.identity(h, db)
            if not user:
                return True
            if role not in ("admin", "marketing_manager", "seo_marketing"):
                raise core.Invalid("Marketing permission required", 403)
            action = route.rsplit("/", 1)[-1]
            q = parse_qs(urlsplit(h.path).query)
            if data is None:
                page = int(q.get("page", ["1"])[0])
                if not 1 <= page <= 100000:
                    raise ValueError()
                if action == "list":
                    total = db.execute(
                        "SELECT count(*) FROM email_campaigns"
                    ).fetchone()[0]
                    result = {
                        "campaigns": [
                            dict(r)
                            for r in db.execute(
                                "SELECT c.*,(SELECT count(*) FROM email_outbox o WHERE o.campaign_id=c.id AND o.status='queued') queued_count FROM email_campaigns c ORDER BY id DESC LIMIT 25 OFFSET ?",
                                ((page - 1) * 25,),
                            )
                        ],
                        "page": page,
                        "pages": max(1, (total + 24) // 25),
                        "owner": role == "admin",
                        "delivery": "Not Connected",
                        "scope": "Local draft outbox only. Cart follow-up uses consented cart-view signals, which may not contain items; it is not proof of an abandoned cart.",
                    }
                elif action == "outbox":
                    cid = int(q.get("campaign_id", ["0"])[0])
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT id,user_id,status,created_at FROM email_outbox WHERE campaign_id=? ORDER BY id LIMIT 50 OFFSET ?",
                            (cid, (page - 1) * 50),
                        )
                    ]
                    total = db.execute(
                        "SELECT count(*) FROM email_outbox WHERE campaign_id=?", (cid,)
                    ).fetchone()[0]
                    result = {
                        "outbox": rows,
                        "delivery": "Not Connected",
                        "page": page,
                        "pages": max(1, (total + 49) // 50),
                    }
                elif action == "download.eml":
                    oid = int(q.get("id", ["0"])[0])
                    row = db.execute(
                        "SELECT o.*,u.email,p.marketing_opt_in FROM email_outbox o JOIN users u ON u.id=o.user_id LEFT JOIN notification_preferences p ON p.user_id=o.user_id WHERE o.id=?",
                        (oid,),
                    ).fetchone()
                    if (
                        not row
                        or row["status"] != "queued"
                        or not row["marketing_opt_in"]
                    ):
                        raise core.Invalid(
                            "Draft unavailable or consent withdrawn", 403
                        )
                    msg = EmailMessage(policy=SMTP)
                    msg["To"] = row["email"]
                    msg["Subject"] = row["subject"]
                    msg["X-BongoraBD-Delivery"] = "Not Connected - local draft only"
                    msg["X-Unsent"] = "1"
                    msg.set_content(row["body"])
                    raw = msg.as_bytes()
                    h.send_response(200)
                    h.send_header("Content-Type", "message/rfc822")
                    h.send_header(
                        "Content-Disposition",
                        'attachment; filename="bongorabd-draft-' + str(oid) + '.eml"',
                    )
                    h.send_header("Cache-Control", "no-store, private")
                    h.send_header("Content-Length", str(len(raw)))
                    h.end_headers()
                    h.wfile.write(raw)
                    return True
                else:
                    raise core.Invalid("Endpoint not found", 404)
            else:
                db.execute("BEGIN IMMEDIATE")
                if action == "save":
                    title = core.text(data, "title", 2, 160)
                    subject = template(data.get("subject"), 160)
                    body = template(data.get("body"), 10000)
                    segment = data.get("segment")
                    schedule = data.get("scheduled_at")
                    if (
                        "\n" in subject
                        or "\r" in subject
                        or segment not in ("newsletter", "cart_followup")
                    ):
                        raise core.Invalid("Invalid subject or segment")
                    try:
                        moment = datetime.fromisoformat(schedule.replace("Z", "+00:00"))
                    except (ValueError, TypeError, AttributeError):
                        raise core.Invalid("Use a date with timezone")
                    if not moment.tzinfo:
                        raise core.Invalid("Timezone required")
                    schedule = moment.astimezone(timezone.utc).isoformat()
                    cid = data.get("id")
                    revision = core.integer(data, "revision", 0) if cid else 0
                    if cid:
                        cid = core.integer(data, "id")
                        old = db.execute(
                            "SELECT * FROM email_campaigns WHERE id=?", (cid,)
                        ).fetchone()
                        if not old:
                            raise core.Invalid("Campaign not found", 404)
                        if old["revision"] != revision:
                            raise core.Invalid("Campaign changed; refresh", 409)
                        db.execute(
                            "INSERT INTO email_campaign_history(campaign_id,snapshot,actor_id,created_at) VALUES(?,?,?,?)",
                            (cid, json.dumps(dict(old)), user["id"], core.now()),
                        )
                        db.execute(
                            "UPDATE email_campaigns SET title=?,subject=?,body=?,segment=?,scheduled_at=?,status='draft',revision=revision+1,approved_by=NULL,updated_at=? WHERE id=?",
                            (title, subject, body, segment, schedule, core.now(), cid),
                        )
                        db.execute(
                            "UPDATE email_outbox SET status='withdrawn',body='',subject='' WHERE campaign_id=?",
                            (cid,),
                        )
                    else:
                        cid = db.execute(
                            "INSERT INTO email_campaigns(title,subject,body,segment,scheduled_at,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                            (
                                title,
                                subject,
                                body,
                                segment,
                                schedule,
                                user["id"],
                                core.now(),
                                core.now(),
                            ),
                        ).lastrowid
                    core.audit(db, user, "campaign_saved", cid)
                    result = {
                        "message": "Campaign draft saved; primary Admin approval required.",
                        "campaign_id": cid,
                    }
                elif action == "approve":
                    if role != "admin":
                        raise core.Invalid("Primary administrator required", 403)
                    cid = core.integer(data, "campaign_id")
                    revision = core.integer(data, "revision", 0)
                    if (
                        db.execute(
                            "UPDATE email_campaigns SET status='approved',approved_by=?,revision=revision+1,updated_at=? WHERE id=? AND status='draft' AND revision=?",
                            (user["id"], core.now(), cid, revision),
                        ).rowcount
                        != 1
                    ):
                        raise core.Invalid("Campaign changed or already approved", 409)
                    core.audit(db, user, "campaign_approved", cid)
                    result = {
                        "message": "Campaign approved for local outbox preparation; no email sent."
                    }
                elif action == "prepare":
                    result = prepare(
                        db,
                        user,
                        core.integer(data, "campaign_id"),
                        core.integer(data, "after_user_id", 0),
                        h.base_url(),
                    )
                else:
                    raise core.Invalid("Endpoint not found", 404)
        h.reply(200, result)
    except core.Invalid as e:
        h.reply(e.status, {"error": str(e)})
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid campaign request"})
    return True
