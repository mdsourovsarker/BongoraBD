#!/usr/bin/env python3
"""Validated offline ZIP restore with pre-restore snapshot and rollback."""

from pathlib import Path
from contextlib import closing
import sys, zipfile, sqlite3, tempfile, shutil, os
import Safe_Update as safe

ROOT = Path(__file__).resolve().parent


def restore(archive):
    archive = Path(archive).resolve()
    if not archive.is_file():
        raise ValueError("Backup ZIP not found")
    safe.ensure_offline()
    with safe.project_lock(ROOT), zipfile.ZipFile(
        archive
    ) as z, tempfile.TemporaryDirectory(prefix="bongorabd-restore-") as td:
        stage = Path(td)
        seen = set()
        total = 0
        files = []
        for entry in z.infolist():
            safe.check_member(entry, 200_000_000)
            rel = safe.safe_relative(entry.filename)
            if entry.is_dir():
                continue
            norm = rel.as_posix().casefold()
            if norm in seen:
                raise ValueError("Duplicate backup path")
            seen.add(norm)
            total += entry.file_size
            if total > 500_000_000:
                raise ValueError("Backup too large")
            if norm in ("backend/bongora.sqlite3", "backend/admin_setup_key.txt"):
                rel = Path(norm)
            elif (
                len(rel.parts) == 3
                and tuple(p.casefold() for p in rel.parts[:2]) == ("backend", "uploads")
                and rel.suffix.casefold() in (".jpg", ".png", ".webp")
            ):
                rel = Path("backend", "uploads", rel.name)
            elif (
                len(rel.parts) == 3
                and tuple(p.casefold() for p in rel.parts[:2]) == ("backend", "private")
                and rel.suffix.casefold() in (".webp", ".bin")
            ):
                rel = Path("backend", "private", rel.name)
            else:
                raise ValueError("Unexpected backup file: " + entry.filename)
            safe.destination(ROOT, rel)
            dest = stage / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            with z.open(entry) as src, dest.open("wb") as dst:
                shutil.copyfileobj(src, dst)
            files.append(rel)
        db = stage / "backend/bongora.sqlite3"
        if not db.is_file():
            raise ValueError("Backup missing SQLite database")
        with closing(sqlite3.connect(db)) as conn:
            if conn.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise ValueError("Corrupted database backup")
            if conn.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("Backup has foreign-key errors")
            tables = {
                r[0]
                for r in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )
            }
            if not {"users", "products", "orders"}.issubset(tables):
                raise ValueError("Not a BongoraBD database")
            image_names = []
            for table in (
                "products",
                "product_images",
                "marketplace_categories",
                "homepage_banners",
            ):
                if table in tables and "image_name" in {
                    r[1] for r in conn.execute("PRAGMA table_info(" + table + ")")
                }:
                    image_names.extend(
                        r[0]
                        for r in conn.execute(
                            "SELECT image_name FROM "
                            + table
                            + " WHERE image_name IS NOT NULL AND image_name!=''"
                        )
                    )
            for image in image_names:
                if (
                    Path(image).name != image
                    or not (stage / "backend/uploads" / image).is_file()
                ):
                    raise ValueError("Backup missing a referenced image: " + str(image))
            if "private_files" in tables:
                for (name,) in conn.execute(
                    "SELECT storage_name FROM private_files WHERE status='active'"
                ):
                    if (
                        Path(name).name != name
                        or not (stage / "backend/private" / name).is_file()
                    ):
                        raise ValueError("Backup missing a private document")
        previous_root = safe.ROOT
        safe.ROOT = ROOT
        try:
            snapshot = safe.backup()
        finally:
            safe.ROOT = previous_root
        originals = stage / "originals"
        changed = []
        try:
            for rel in files:
                target = safe.destination(ROOT, rel)
                target.parent.mkdir(parents=True, exist_ok=True)
                if target.exists():
                    old = originals / rel
                    old.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(target, old)
                changed.append(rel)
                with tempfile.NamedTemporaryFile(
                    dir=target.parent, delete=False
                ) as handle:
                    tmp = Path(handle.name)
                    handle.write((stage / rel).read_bytes())
                try:
                    os.replace(tmp, target)
                finally:
                    tmp.unlink(missing_ok=True)
            # Server is stopped and backup captured the current WAL. Remove old sidecars only on success.
            for suffix in ("-wal", "-shm"):
                (ROOT / "backend" / ("bongora.sqlite3" + suffix)).unlink(
                    missing_ok=True
                )
        except BaseException:
            for rel in reversed(changed):
                target = safe.destination(ROOT, rel)
                if (
                    rel.as_posix() == "backend/bongora.sqlite3"
                    and (snapshot / "bongora.sqlite3").exists()
                ):
                    # The snapshot includes committed WAL transactions, unlike a raw main-file copy.
                    for suffix in ("-wal", "-shm"):
                        (ROOT / "backend" / ("bongora.sqlite3" + suffix)).unlink(
                            missing_ok=True
                        )
                    shutil.copy2(snapshot / "bongora.sqlite3", target)
                elif (originals / rel).exists():
                    shutil.copy2(originals / rel, target)
                else:
                    target.unlink(missing_ok=True)
            raise
    print("Restored backup. Previous snapshot:", snapshot)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python Restore_Backup.py backup.zip (stop server first)"
        )
    restore(sys.argv[1])
