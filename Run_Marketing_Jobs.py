#!/usr/bin/env python3
"""Bounded local campaign outbox preparation/retention; no email delivery.
Default is read-only. --apply must name the intended migrated database explicitly.
"""

import argparse, sqlite3, sys, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
import campaigns, team, marketplace_services as core
from contextlib import closing


def permitted(db, uid):
    row = db.execute("SELECT role FROM users WHERE id=?", (uid,)).fetchone()
    if not row:
        return False
    if row[0] == "admin":
        return True
    if row[0] == "employee":
        return team.has(db, uid, "marketing")
    r = db.execute(
        "SELECT role FROM workspace_members WHERE user_id=?", (uid,)
    ).fetchone()
    return bool(r and r[0] in ("marketing_manager", "seo_marketing"))


def run(path, uid, base, apply=False):
    with closing(
        sqlite3.connect(
            Path(path).resolve().as_uri() + ("?mode=rw" if apply else "?mode=ro"),
            uri=True,
        )
    ) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        if not permitted(db, uid):
            raise ValueError("Marketing permission required")
        due = db.execute(
            "SELECT id FROM email_campaigns WHERE status='approved' AND scheduled_at<=? ORDER BY scheduled_at,id LIMIT 10",
            (core.now(),),
        ).fetchall()
        if not apply:
            return {
                "dry_run": True,
                "due_campaigns": len(due),
                "delivery": "Not Connected",
                "scope": "Read-only; nothing queued or sent",
            }
        results = []
        for row in due:
            with db:
                db.execute("BEGIN IMMEDIATE")
                if not permitted(db, uid):
                    raise ValueError("Marketing permission revoked")
                # Find the highest prepared id for this approved revision; bounded continuation.
                after = db.execute(
                    "SELECT coalesce(max(o.user_id),0) FROM email_outbox o JOIN email_campaigns c ON c.id=o.campaign_id AND c.revision=o.campaign_revision WHERE c.id=?",
                    (row[0],),
                ).fetchone()[0]
                result = campaigns.prepare(db, {"id": uid}, row[0], after, base)
                results.append({"campaign_id": row[0], "prepared": result["prepared"]})
        with db:
            db.execute(
                "UPDATE email_outbox SET status='withdrawn',subject='',body='' WHERE status='queued' AND user_id IN (SELECT u.id FROM users u LEFT JOIN notification_preferences p ON p.user_id=u.id WHERE coalesce(p.marketing_opt_in,0)=0)"
            )
            db.execute(
                "UPDATE email_outbox SET status='expired',subject='',body='' WHERE status='queued' AND julianday(created_at)<julianday('now','-90 days')"
            )
            db.execute(
                "DELETE FROM marketing_events WHERE id IN (SELECT id FROM marketing_events WHERE julianday(created_at)<julianday('now','-90 days') LIMIT 1000)"
            )
            db.execute(
                "DELETE FROM order_attribution WHERE order_id IN (SELECT order_id FROM order_attribution WHERE julianday(created_at)<julianday('now','-90 days') LIMIT 1000)"
            )
        return {
            "dry_run": False,
            "campaigns": results,
            "delivery": "Not Connected",
            "scope": "Local drafts only; no external communications",
        }


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--database")
    p.add_argument("--actor-id", type=int, required=True)
    p.add_argument("--base-url", default="http://127.0.0.1:5500")
    p.add_argument("--apply", action="store_true")
    a = p.parse_args()
    from urllib.parse import urlsplit

    u = urlsplit(a.base_url)
    if (
        u.scheme not in ("http", "https")
        or not u.hostname
        or u.username
        or u.password
        or u.path
        or u.query
        or u.fragment
    ):
        raise SystemExit("Use an HTTP(S) origin")
    if a.apply and not a.database:
        raise SystemExit("--apply requires an explicit --database path")
    try:
        result = run(
            a.database or ROOT / "backend/bongora.sqlite3",
            a.actor_id,
            a.base_url,
            a.apply,
        )
    except (ValueError, sqlite3.Error):
        raise SystemExit(
            "Job blocked. Verify migrated schema, account permission and database path; no message delivery attempted."
        )
    print(json.dumps(result))


if __name__ == "__main__":
    main()
