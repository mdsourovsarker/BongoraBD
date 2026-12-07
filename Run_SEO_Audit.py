"""Bounded local SEO audit/report. Dry-run default; no external requests or emails."""

import argparse, json, sys, os
from pathlib import Path
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
import server, growth_tools


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--database", type=Path, default=ROOT / "backend/bongora.sqlite3"
    )
    parser.add_argument("--actor-id", type=int, required=True)
    parser.add_argument("--after-id", type=int)
    parser.add_argument("--report-dir", type=Path, default=ROOT / "private-reports")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    server.DB = args.database.resolve()
    if not server.DB.is_file():
        raise SystemExit("Database not found. Migrate the intended copy first.")
    folder = args.report_dir.resolve()
    if folder.is_relative_to(ROOT / "frontend") or folder.is_relative_to(
        ROOT / "backend/uploads"
    ):
        raise SystemExit("Reports must be stored outside public assets/uploads.")
    with server.connect() as db:
        if not growth_tools.can_audit(db, args.actor_id):
            raise SystemExit("Selected actor lacks active SEO/Admin permission.")
        last = db.execute(
            "SELECT summary FROM seo_audit_jobs WHERE status='completed' ORDER BY id DESC LIMIT 1"
        ).fetchone()
        automatic = (json.loads(last[0]).get("continue_after") or 0) if last else 0
        after = args.after_id if args.after_id is not None else automatic
        if after < 0:
            raise SystemExit("Invalid continuation ID")
        if not args.apply:
            print(
                json.dumps(
                    {
                        "dry_run": True,
                        "actor_id": args.actor_id,
                        "continue_after": after,
                        "max_products": 2000,
                        "external_reporting": "Not Connected",
                    }
                )
            )
            return
        db.execute("BEGIN IMMEDIATE")
        if db.execute(
            "SELECT 1 FROM seo_audit_jobs WHERE status IN ('queued','running')"
        ).fetchone():
            raise SystemExit(
                "An audit is active or interrupted without cleanup. Primary Admin can cancel/clear it in SEO execution tools."
            )
        jid = db.execute(
            "INSERT INTO seo_audit_jobs(actor_id,status,after_id,created_at) VALUES(?,'queued',?,?)",
            (args.actor_id, after, server.now()),
        ).lastrowid
        server.services.audit(
            db, {"id": args.actor_id}, "scheduled_local_seo_audit", jid
        )
    growth_tools.audit_worker(server.connect, server.IMAGES, jid)
    with server.connect() as db:
        job = dict(
            db.execute("SELECT * FROM seo_audit_jobs WHERE id=?", (jid,)).fetchone()
        )
        job["summary"] = json.loads(job["summary"])
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = folder / (
        "seo-audit-"
        + str(jid)
        + "-"
        + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
        + ".json"
    )
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as out:
        json.dump(job, out, ensure_ascii=False, indent=2)
    print(
        json.dumps(
            {
                "job_id": jid,
                "status": job["status"],
                "products_checked": job["processed"],
                "report": str(target),
                "external_delivery": "Not Connected",
            }
        )
    )
    if job["status"] != "completed":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
