"""Optional private-media envelope encryption with an external owner-managed key."""

import os, secrets, stat
from pathlib import Path

MAGIC = b"BONGORA-PRIVATE-1\x00"


def key():
    configured = os.environ.get("BONGORA_PRIVATE_MEDIA_KEY_FILE", "")
    if not configured:
        return None
    path = Path(configured)
    if not path.is_absolute() or not path.is_file() or path.is_symlink():
        raise ValueError("Private media key is unavailable")
    if os.name != "nt" and stat.S_IMODE(path.stat().st_mode) & 0o077:
        raise ValueError("Private media key permissions must be owner-only")
    data = path.read_bytes()
    if len(data) != 32:
        raise ValueError("Private media key must contain exactly 32 random bytes")
    return data


def seal(raw):
    secret = key()
    if secret is None:
        return raw, "webp"
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    nonce = secrets.token_bytes(12)
    return MAGIC + nonce + AESGCM(secret).encrypt(nonce, raw, MAGIC), "bin"


def open_media(raw, encrypted=False):
    if not raw.startswith(MAGIC):
        if encrypted:
            raise ValueError("Private media envelope is damaged")
        return raw
    secret = key()
    if secret is None:
        raise ValueError("Private media key is unavailable")
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    offset = len(MAGIC)
    return AESGCM(secret).decrypt(raw[offset : offset + 12], raw[offset + 12 :], MAGIC)
