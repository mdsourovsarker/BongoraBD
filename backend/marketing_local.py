"""Opt-in, account-scoped first-party analytics. No third-party delivery or tracking."""

import json, time
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit
import marketplace_services as core
import workspace_services as workspace


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS marketing_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS analytics_consent(user_id INTEGER PRIMARY KEY REFERENCES users(id),enabled INTEGER NOT NULL DEFAULT 0,source TEXT NOT NULL DEFAULT '',medium TEXT NOT NULL DEFAULT '',campaign TEXT NOT NULL DEFAULT '',campaign_until INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS analytics_consent_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,enabled INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS marketing_events(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),event_key TEXT NOT NULL,event TEXT NOT NULL,product_id INTEGER,source TEXT NOT NULL,medium TEXT NOT NULL,campaign TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,event_key));
 CREATE TABLE IF NOT EXISTS order_attribution(order_id INTEGER PRIMARY KEY REFERENCES orders(id),user_id INTEGER NOT NULL REFERENCES users(id),source TEXT NOT NULL,medium TEXT NOT NULL,campaign TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_marketing_events_date ON marketing_events(created_at,campaign,event);
 CREATE INDEX IF NOT EXISTS idx_marketing_events_user ON marketing_events(user_id,created_at);
 CREATE INDEX IF NOT EXISTS idx_attribution_created ON order_attribution(created_at,campaign,source,medium);
 CREATE INDEX IF NOT EXISTS idx_attribution_campaign ON order_attribution(campaign,order_id);
 INSERT OR IGNORE INTO marketing_migrations VALUES('021_opt_in_first_party');"""
    )


def bind_order(db, uid, oid):
    row = db.execute(
        "SELECT * FROM analytics_consent WHERE user_id=? AND enabled=1", (uid,)
    ).fetchone()
    if not row:
        return
    source, medium, campaign = (
        (row["source"], row["medium"], row["campaign"])
        if row["campaign_until"] > int(time.time())
        else ("direct", "none", "")
    )
    db.execute(
        "INSERT OR IGNORE INTO order_attribution VALUES(?,?,?,?,?,?)",
        (oid, uid, source, medium, campaign, core.now()),
    )


def handle(h, route, data, connect):
    if route not in (
        "/api/marketing/consent",
        "/api/marketing/event",
        "/api/workspace/marketing-report",
    ):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if route == "/api/workspace/marketing-report":
                if data is not None:
                    raise core.Invalid("Use GET", 405)
                user, role = workspace.identity(h, db)
                if not user:
                    return True
                if role not in ("admin", "marketing_manager", "seo_marketing"):
                    raise core.Invalid("Marketing permission required", 403)
                q = parse_qs(urlsplit(h.path).query)
                page = int(q.get("page", ["1"])[0])
                days = int(q.get("days", ["30"])[0])
                if not 1 <= page <= 100000 or days not in (7, 30, 90):
                    raise ValueError()
                cutoff = datetime.fromtimestamp(
                    time.time() - days * 86400, timezone.utc
                ).isoformat()
                # Financial sums come only from posted collection/refund ledger entries.
                rows = [
                    dict(r)
                    for r in db.execute(
                        """SELECT a.source,a.medium,a.campaign,count(DISTINCT a.order_id) orders,
      COALESCE(sum(f.gross_paisa),0) collected_less_refunds_paisa
      FROM order_attribution a LEFT JOIN order_items i ON i.order_id=a.order_id
      LEFT JOIN financial_entries f ON f.item_id=i.id
      WHERE a.created_at>=? GROUP BY a.source,a.medium,a.campaign
      ORDER BY orders DESC,a.source,a.medium,a.campaign LIMIT 50 OFFSET ?""",
                        (cutoff, (page - 1) * 50),
                    )
                ]
                events = [
                    dict(r)
                    for r in db.execute(
                        "SELECT event,count(*) count FROM marketing_events WHERE created_at>=? GROUP BY event",
                        (cutoff,),
                    )
                ]
                subscribers = db.execute(
                    "SELECT count(*) FROM notification_preferences WHERE marketing_opt_in=1"
                ).fetchone()[0]
                result = {
                    "campaigns": rows,
                    "events": events,
                    "page": page,
                    "days": days,
                    "newsletter_opt_ins": subscribers,
                    "external_delivery": "Not Connected",
                    "scope": "Consenting signed-in customers only. Event counts are first-party client observations, not verified ad-platform conversions. Order counts include placed/cancelled orders; money includes only posted merchandise collections less refunds, excludes uncollected orders/shipping. Last non-direct UTM within 30 days; no PII or bank records in this report.",
                }
            else:
                if not user:
                    raise core.Invalid("Sign in required", 401)
                if user["role"] != "customer":
                    raise core.Invalid("Customer account required", 403)
                uid = user["id"]
                pref = db.execute(
                    "SELECT * FROM analytics_consent WHERE user_id=?", (uid,)
                ).fetchone()
                if data is None:
                    if route != "/api/marketing/consent":
                        raise core.Invalid("Use POST", 405)
                    result = {
                        "enabled": bool(pref and pref["enabled"]),
                        "scope": "Optional first-party shopping analytics. No advertising cookies, external sharing or sensitive URL/form fields. You can withdraw consent and delete derived analytics at any time.",
                    }
                elif route.endswith("/consent"):
                    enabled = data.get("enabled")
                    if type(enabled) != bool:
                        raise core.Invalid("Explicit consent choice required")
                    db.execute("BEGIN IMMEDIATE")
                    db.execute(
                        "INSERT INTO analytics_consent(user_id,enabled,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at",
                        (uid, int(enabled), core.now()),
                    )
                    db.execute(
                        "INSERT INTO analytics_consent_history(user_id,enabled,created_at) VALUES(?,?,?)",
                        (uid, int(enabled), core.now()),
                    )
                    if not enabled:
                        db.execute(
                            "DELETE FROM marketing_events WHERE user_id=?", (uid,)
                        )
                        db.execute(
                            "DELETE FROM order_attribution WHERE user_id=?", (uid,)
                        )
                        db.execute(
                            "UPDATE analytics_consent SET source='',medium='',campaign='',campaign_until=0 WHERE user_id=?",
                            (uid,),
                        )
                    result = {
                        "message": "Analytics preference saved. Withdrawing deletes your derived events and order-attribution links; orders and financial records remain intact."
                    }
                else:
                    if not pref or not pref["enabled"]:
                        raise core.Invalid("Analytics consent required", 403)
                    kind = data.get("event")
                    pid = data.get("product_id")
                    key = core.text(data, "event_key", 16, 100)
                    if kind not in (
                        "product_view",
                        "cart_view",
                        "checkout_view",
                        "catalogue_view",
                    ):
                        raise core.Invalid("Invalid event")
                    if pid is not None and (
                        type(pid) != int
                        or not db.execute(
                            "SELECT 1 FROM available_products WHERE id=? AND status='approved'",
                            (pid,),
                        ).fetchone()
                    ):
                        raise core.Invalid("Invalid public product")
                    utm = {
                        k: core.text({k: data.get(k, "")}, k, 0, 120)
                        for k in ("source", "medium", "campaign")
                    }
                    db.execute("BEGIN IMMEDIATE")
                    # Recheck inside transaction so opt-out cannot race a late event.
                    pref = db.execute(
                        "SELECT * FROM analytics_consent WHERE user_id=? AND enabled=1",
                        (uid,),
                    ).fetchone()
                    if not pref:
                        raise core.Invalid("Analytics consent required", 403)
                    cutoff = datetime.fromtimestamp(
                        time.time() - 90 * 86400, timezone.utc
                    ).isoformat()
                    db.execute(
                        "DELETE FROM marketing_events WHERE id IN (SELECT id FROM marketing_events WHERE created_at<? LIMIT 1000)",
                        (cutoff,),
                    )
                    db.execute(
                        "DELETE FROM order_attribution WHERE order_id IN (SELECT order_id FROM order_attribution WHERE created_at<? LIMIT 1000)",
                        (cutoff,),
                    )
                    count = db.execute(
                        "SELECT count(*) FROM marketing_events WHERE user_id=? AND created_at>=date('now')",
                        (uid,),
                    ).fetchone()[0]
                    if count >= 1000:
                        raise core.Invalid("Daily analytics event limit reached", 429)
                    if utm["source"] or utm["medium"] or utm["campaign"]:
                        db.execute(
                            "UPDATE analytics_consent SET source=?,medium=?,campaign=?,campaign_until=? WHERE user_id=?",
                            (
                                utm["source"],
                                utm["medium"],
                                utm["campaign"],
                                int(time.time()) + 30 * 86400,
                                uid,
                            ),
                        )
                    else:
                        utm = (
                            dict(
                                source=pref["source"],
                                medium=pref["medium"],
                                campaign=pref["campaign"],
                            )
                            if pref["campaign_until"] > int(time.time())
                            else dict(source="direct", medium="none", campaign="")
                        )
                    db.execute(
                        "INSERT OR IGNORE INTO marketing_events(user_id,event_key,event,product_id,source,medium,campaign,created_at) VALUES(?,?,?,?,?,?,?,?)",
                        (
                            uid,
                            key,
                            kind,
                            pid,
                            utm["source"],
                            utm["medium"],
                            utm["campaign"],
                            core.now(),
                        ),
                    )
                    result = {"message": "Recorded first-party event"}
        h.reply(200, result)
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid marketing input"})
    except core.Invalid as ex:
        h.reply(ex.status, {"error": str(ex)})
    return True
