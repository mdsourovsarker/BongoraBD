"""New-password checks only; never normalize the password used for hashing/login."""

from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def common():
    return frozenset(
        x.casefold()
        for x in (Path(__file__).parent / "security_data/common-passwords.txt")
        .read_text(encoding="utf-8")
        .splitlines()
    )


def validate(password):
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ValueError("Use a password of 8–128 characters")
    value = password.casefold()
    if value in common() or value in {
        "bongora123456",
        "bongora123456789",
        "password123456",
        "password123456789",
        "testpassword123",
    }:
        raise ValueError(
            "Choose a less common password; this password is in the offline weak/compromised-password blocklist"
        )
    return password
