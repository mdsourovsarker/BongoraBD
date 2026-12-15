"""Private, re-encoded image attachments and auditable seller KYC case workflow.
No public upload URL; PDFs/executables rejected until a real scanner is configured.
"""

import os, secrets, sqlite3
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import marketplace_services as core
from media_validation import validate_image


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS private_file_migrations(version TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS kyc_cases(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),status TEXT NOT NULL DEFAULT 'draft',revision INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',reviewer_id INTEGER REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS idx_kyc_open ON kyc_cases(store_id) WHERE status IN ('draft','pending');
 CREATE TABLE IF NOT EXISTS kyc_history(id INTEGER PRIMARY KEY,case_id INTEGER NOT NULL REFERENCES kyc_cases(id),actor_id INTEGER NOT NULL,old_status TEXT,new_status TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS private_files(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,reference_id INTEGER NOT NULL,storage_name TEXT NOT NULL UNIQUE,bytes INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_private_context ON private_files(kind,reference_id,status,id);
 CREATE INDEX IF NOT EXISTS idx_private_owner ON private_files(owner_id,status);
 INSERT OR IGNORE INTO private_file_migrations VALUES('022_private_images_kyc');"""
    )


def owner(user):
    return user["role"] == "admin" and not (
        isinstance(user, dict) and user.get("actual_role")
    )


def access(h, db, user, kind, ref, write=False):
    if kind == "kyc":
        case = db.execute(
            "SELECT c.*,s.user_id FROM kyc_cases c JOIN stores s ON s.id=c.store_id WHERE c.id=?",
            (ref,),
        ).fetchone()
        if not case:
            raise core.Invalid("Case not found", 404)
        if not owner(user) and not (
            user["role"] == "seller" and case["user_id"] == user["id"]
        ):
            raise core.Invalid("Private document access denied", 403)
        if write and (case["user_id"] != user["id"] or case["status"] != "draft"):
            raise core.Invalid(
                "Only the seller can attach documents to a draft case", 409
            )
        return
    if kind == "ticket":
        ticket = db.execute(
            "SELECT owner_id,status FROM support_tickets WHERE id=?", (ref,)
        ).fetchone()
        if not ticket:
            raise core.Invalid("Ticket not found", 404)
        import team

        permitted = (
            owner(user)
            or ticket["owner_id"] == user["id"]
            or user["role"] == "employee"
            and team.has(db, user["id"], "support")
        )
        if not permitted:
            raise core.Invalid("Private attachment access denied", 403)
        if write and ticket["status"] in ("resolved", "rejected"):
            raise core.Invalid("Ticket is closed", 409)
        return
    if kind == "chat":
        import experience

        experience.conversation(h, db, user, "chat", ref)
        return
    raise core.Invalid("Invalid attachment context")


def handle(
    h,
    route,
    data,
    connect,
    images,
    suspend_at_bytes=4 * 1024**3,
    free_space_reserve_bytes=512 * 1024**2,
):
    if not route.startswith("/api/private-files/"):
        return False
    import storage_usage

    directory = Path(images).parent / "private"
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user:
                raise core.Invalid("Sign in required", 401)
            q = parse_qs(urlsplit(h.path).query)
            action = route.rsplit("/", 1)[-1]
            if data is None:
                if action == "kyc-list":
                    if not owner(user) and user["role"] != "seller":
                        raise core.Invalid(
                            "Seller or primary administrator required", 403
                        )
                    storage_usage.record(db, "private_read")
                    page = int(q.get("page", ["1"])[0])
                    status = q.get("status", [""])[0]
                    if not 1 <= page <= 100000 or status not in (
                        "",
                        "draft",
                        "pending",
                        "approved",
                        "rejected",
                    ):
                        raise ValueError()
                    where = []
                    args = []
                    if not owner(user):
                        where.append("s.user_id=?")
                        args.append(user["id"])
                    if status:
                        where.append("c.status=?")
                        args.append(status)
                    clause = " WHERE " + " AND ".join(where) if where else ""
                    total = db.execute(
                        "SELECT count(*) FROM kyc_cases c JOIN stores s ON s.id=c.store_id"
                        + clause,
                        args,
                    ).fetchone()[0]
                    rows = [
                        dict(r)
                        for r in db.execute(
                            "SELECT c.*,s.name store_name FROM kyc_cases c JOIN stores s ON s.id=c.store_id"
                            + clause
                            + " ORDER BY c.id DESC LIMIT 25 OFFSET ?",
                            [*args, (page - 1) * 25],
                        )
                    ]
                    result = {
                        "cases": rows,
                        "owner": owner(user),
                        "page": page,
                        "pages": max(1, (total + 24) // 25),
                        "total": total,
                        "scanner": "Not Connected",
                        "accepted_files": "Static PNG/JPEG/WebP only, decoded and re-encoded; PDF/office/executable files not accepted",
                    }
                elif action in ("list", "download"):
                    if action == "download":
                        fid = int(q.get("id", ["0"])[0])
                        file = db.execute(
                            "SELECT * FROM private_files WHERE id=? AND status='active'",
                            (fid,),
                        ).fetchone()
                        if not file:
                            raise core.Invalid("Attachment not found", 404)
                        access(h, db, user, file["kind"], file["reference_id"])
                        path = directory / file["storage_name"]
                        if not path.is_file():
                            raise core.Invalid("Attachment unavailable", 404)
                        try:
                            import private_crypto

                            raw = private_crypto.open_media(
                                path.read_bytes(), path.suffix == ".bin"
                            )
                        except Exception:
                            raise core.Invalid(
                                "Private media key unavailable or file authentication failed",
                                503,
                            )
                        storage_usage.record(db, "private_read", len(raw))
                        h.send_response(200)
                        h.send_header("Content-Type", "image/webp")
                        h.send_header(
                            "Content-Disposition",
                            'attachment; filename="bongorabd-private-'
                            + str(fid)
                            + '.webp"',
                        )
                        h.send_header("Cache-Control", "no-store, private")
                        h.send_header("X-Content-Type-Options", "nosniff")
                        h.send_header("X-Robots-Tag", "noindex, nofollow")
                        h.send_header("Content-Length", str(len(raw)))
                        h.end_headers()
                        h.wfile.write(raw)
                        return True
                    kind = q.get("kind", [""])[0]
                    ref = int(q.get("reference_id", ["0"])[0])
                    access(h, db, user, kind, ref)
                    storage_usage.record(db, "private_read")
                    can_upload = True
                    try:
                        access(h, db, user, kind, ref, True)
                    except core.Invalid:
                        can_upload = False
                    result = {
                        "can_upload": can_upload,
                        "user_id": user["id"],
                        "files": [
                            dict(r)
                            for r in db.execute(
                                "SELECT id,owner_id,bytes,created_at FROM private_files WHERE kind=? AND reference_id=? AND status='active' ORDER BY id LIMIT 50",
                                (kind, ref),
                            )
                        ],
                        "scanner": "Not Connected",
                        "format": "Decoded and re-encoded WebP images only",
                    }
                else:
                    raise core.Invalid("Endpoint not found", 404)
            else:
                db.execute("BEGIN IMMEDIATE")
                if action == "kyc-open":
                    if user["role"] != "seller":
                        raise core.Invalid("Seller account required", 403)
                    store = db.execute(
                        "SELECT id FROM stores WHERE user_id=?", (user["id"],)
                    ).fetchone()
                    if not store:
                        raise core.Invalid("Store required", 403)
                    case = db.execute(
                        "SELECT id FROM kyc_cases WHERE store_id=? AND status IN ('draft','pending')",
                        (store[0],),
                    ).fetchone()
                    if case:
                        cid = case[0]
                    else:
                        cid = db.execute(
                            "INSERT INTO kyc_cases(store_id,created_at,updated_at) VALUES(?,?,?)",
                            (store[0], core.now(), core.now()),
                        ).lastrowid
                    result = {"case_id": cid}
                elif action in ("kyc-submit", "kyc-review"):
                    cid = core.integer(data, "case_id")
                    revision = core.integer(data, "revision", 0)
                    access(h, db, user, "kyc", cid)
                    case = db.execute(
                        "SELECT * FROM kyc_cases WHERE id=?", (cid,)
                    ).fetchone()
                    if case["revision"] != revision:
                        raise core.Invalid("Case changed; refresh before saving", 409)
                    if action == "kyc-submit":
                        if user["role"] != "seller" or case["status"] != "draft":
                            raise core.Invalid("Seller draft required", 409)
                        if not db.execute(
                            "SELECT 1 FROM private_files WHERE kind='kyc' AND reference_id=? AND status='active'",
                            (cid,),
                        ).fetchone():
                            raise core.Invalid("Attach a document image first")
                        state = "pending"
                        reason = core.text(data, "reason", 10, 500)
                    else:
                        if not owner(user):
                            raise core.Invalid("Primary administrator required", 403)
                        state = data.get("status")
                        reason = core.text(data, "reason", 10, 500)
                        if (
                            state not in ("approved", "rejected")
                            or case["status"] != "pending"
                        ):
                            raise core.Invalid("Invalid KYC transition", 409)
                    db.execute(
                        "UPDATE kyc_cases SET status=?,revision=revision+1,reason=?,reviewer_id=?,updated_at=? WHERE id=?",
                        (
                            state,
                            reason,
                            user["id"] if action == "kyc-review" else None,
                            core.now(),
                            cid,
                        ),
                    )
                    db.execute(
                        "INSERT INTO kyc_history(case_id,actor_id,old_status,new_status,reason,created_at) VALUES(?,?,?,?,?,?)",
                        (cid, user["id"], case["status"], state, reason, core.now()),
                    )
                    core.audit(db, user, "kyc_" + state, cid)
                    result = {"message": "KYC case " + state, "revision": revision + 1}
                elif action == "delete":
                    fid = core.integer(data, "file_id")
                    file = db.execute(
                        "SELECT * FROM private_files WHERE id=? AND status='active'",
                        (fid,),
                    ).fetchone()
                    if not file:
                        raise core.Invalid("Attachment not found", 404)
                    if file["owner_id"] != user["id"]:
                        raise core.Invalid(
                            "Only the uploader can remove this attachment", 403
                        )
                    access(h, db, user, file["kind"], file["reference_id"], True)
                    path = directory / file["storage_name"]
                    storage_usage.record(
                        db,
                        "private_delete",
                        path.stat().st_size if path.is_file() else 0,
                    )
                    db.execute(
                        "UPDATE private_files SET status='deleted' WHERE id=?", (fid,)
                    )
                    core.audit(db, user, "private_image_deleted", fid)
                    result = {"message": "Private attachment removed"}
                elif action == "upload":
                    kind = data.get("kind")
                    ref = core.integer(data, "reference_id")
                    access(h, db, user, kind, ref, True)
                    if (
                        db.execute(
                            "SELECT count(*) FROM private_files WHERE kind=? AND reference_id=? AND status='active'",
                            (kind, ref),
                        ).fetchone()[0]
                        >= 10
                    ):
                        raise core.Invalid(
                            "Maximum ten attachments per conversation/case", 409
                        )
                    usage = db.execute(
                        "SELECT coalesce(sum(bytes),0) FROM private_files WHERE owner_id=? AND status='active'",
                        (user["id"],),
                    ).fetchone()[0]
                    try:
                        raw, _ = validate_image(data.get("image_base64"))
                    except ValueError as err:
                        raise core.Invalid(str(err))
                    if usage + len(raw) > 20_000_000:
                        raise core.Invalid("Private attachment quota exceeded", 409)
                    try:
                        import private_crypto

                        stored, ext = private_crypto.seal(raw)
                    except Exception:
                        raise core.Invalid(
                            "Private media encryption is not configured correctly", 503
                        )
                    try:
                        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
                        storage_usage.assert_upload_capacity(
                            images,
                            directory,
                            len(stored),
                            suspend_at_bytes=suspend_at_bytes,
                            free_space_reserve_bytes=free_space_reserve_bytes,
                            target_directory=directory,
                        )
                    except storage_usage.UploadSuspended as error:
                        raise core.Invalid(str(error), 409) from error
                    except OSError as error:
                        raise core.Invalid(
                            "Private media storage is unavailable.", 503
                        ) from error
                    name = secrets.token_hex(24) + "." + ext
                    path = directory / name
                    try:
                        with path.open("xb") as file:
                            file.write(stored)
                        os.chmod(path, 0o600)
                        fid = db.execute(
                            "INSERT INTO private_files(owner_id,kind,reference_id,storage_name,bytes,created_at) VALUES(?,?,?,?,?,?)",
                            (user["id"], kind, ref, name, len(raw), core.now()),
                        ).lastrowid
                        storage_usage.record(db, "private_upload", len(stored))
                    except BaseException:
                        path.unlink(missing_ok=True)
                        raise
                    core.audit(db, user, "private_image_uploaded", fid)
                    result = {"message": "Private image attached", "file_id": fid}
                else:
                    raise core.Invalid("Endpoint not found", 404)
        if data is not None and action == "delete":
            (directory / file["storage_name"]).unlink(missing_ok=True)
        h.reply(200, result)
    except sqlite3.Error:
        h.reply(503, {"error": "Private document service is busy; retry safely"})
    except core.Invalid as err:
        h.reply(err.status, {"error": str(err)})
    except (ValueError, TypeError):
        h.reply(400, {"error": "Invalid private-document input"})
    return True
