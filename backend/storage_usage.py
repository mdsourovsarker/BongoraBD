"""Local media usage counters and fail-closed upload capacity checks."""

import os
import shutil
from datetime import datetime, timezone
from pathlib import Path


OPERATIONS = {
    "public_upload",
    "public_read",
    "private_upload",
    "private_read",
    "private_delete",
}


class UploadSuspended(Exception):
    pass


def init_schema(db):
    db.execute(
        """CREATE TABLE IF NOT EXISTS storage_usage_daily(
            day TEXT NOT NULL,
            operation TEXT NOT NULL CHECK(operation IN (
                'public_upload', 'public_read', 'private_upload',
                'private_read', 'private_delete'
            )),
            request_count INTEGER NOT NULL DEFAULT 0 CHECK(request_count >= 0),
            byte_count INTEGER NOT NULL DEFAULT 0 CHECK(byte_count >= 0),
            PRIMARY KEY(day, operation)
        )"""
    )


def record(db, operation, byte_count=0):
    if operation not in OPERATIONS:
        raise ValueError("Invalid storage operation")
    if type(byte_count) is not int or byte_count < 0:
        raise ValueError("Storage byte count must be a non-negative integer")
    day = datetime.now(timezone.utc).date().isoformat()
    db.execute(
        """INSERT INTO storage_usage_daily(day,operation,request_count,byte_count)
        VALUES(?,?,1,?)
        ON CONFLICT(day,operation) DO UPDATE SET
            request_count=request_count+1,
            byte_count=byte_count+excluded.byte_count""",
        (day, operation, byte_count),
    )


def directory_bytes(directory):
    path = Path(directory)
    if not path.exists():
        return 0
    with os.scandir(path) as entries:
        return sum(
            entry.stat(follow_symlinks=False).st_size
            for entry in entries
            if entry.is_file(follow_symlinks=False)
        )


def disk_usage(directory):
    path = Path(directory)
    if not path.exists():
        path = path.parent
    return shutil.disk_usage(path)


def assert_upload_capacity(
    public_directory,
    private_directory,
    incoming_bytes,
    *,
    suspend_at_bytes,
    free_space_reserve_bytes,
    target_directory=None,
):
    if type(incoming_bytes) is not int or incoming_bytes < 0:
        raise ValueError("Upload byte count must be a non-negative integer")
    current_bytes = directory_bytes(public_directory) + directory_bytes(
        private_directory
    )
    if current_bytes + incoming_bytes > suspend_at_bytes:
        raise UploadSuspended(
            "Local media upload limit reached; uploads are temporarily paused."
        )
    try:
        destination = target_directory or public_directory
        free_bytes = disk_usage(destination).free
    except OSError as error:
        raise OSError("Local media disk capacity is unavailable") from error
    if free_bytes - incoming_bytes < free_space_reserve_bytes:
        raise UploadSuspended(
            "Host disk reserve reached; media uploads are temporarily paused."
        )


def usage_report(
    db,
    public_directory,
    private_directory,
    *,
    public_hard_limit_bytes,
    suspend_at_bytes,
    free_space_reserve_bytes,
):
    public_bytes = directory_bytes(public_directory)
    private_bytes = directory_bytes(private_directory)
    total_bytes = public_bytes + private_bytes
    disk = min(
        disk_usage(public_directory).free,
        disk_usage(private_directory).free,
    )
    month = datetime.now(timezone.utc).date().replace(day=1).isoformat()
    rows = db.execute(
        """SELECT operation, sum(request_count) AS requests,
        sum(byte_count) AS bytes
        FROM storage_usage_daily
        WHERE day >= ? GROUP BY operation""",
        (month,),
    ).fetchall()
    monthly_operations = {
        operation: {"requests": 0, "bytes": 0}
        for operation in sorted(OPERATIONS)
    }
    monthly_operations.update(
        {
            row["operation"]: {"requests": row["requests"], "bytes": row["bytes"]}
            for row in rows
        }
    )
    uploads_suspended = (
        total_bytes >= suspend_at_bytes or disk <= free_space_reserve_bytes
    )
    if total_bytes >= suspend_at_bytes:
        suspension_reason = "local_storage_limit"
    elif disk <= free_space_reserve_bytes:
        suspension_reason = "host_disk_reserve"
    else:
        suspension_reason = None
    return {
        "provider": "local_filesystem",
        "month_utc": month[:7],
        "storage": {
            "public_bytes": public_bytes,
            "private_bytes": private_bytes,
            "total_bytes": total_bytes,
            "public_hard_limit_bytes": public_hard_limit_bytes,
            "uploads_suspend_at_bytes": suspend_at_bytes,
            "host_free_bytes": disk,
            "host_free_reserve_bytes": free_space_reserve_bytes,
        },
        "monthly_operations": monthly_operations,
        "uploads_suspended": uploads_suspended,
        "suspension_reason": suspension_reason,
    }
