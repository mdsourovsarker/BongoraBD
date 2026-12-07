"""Localize known UI/API messages only; never translate personal/business data."""

import json
from pathlib import Path
from functools import lru_cache
from http.cookies import SimpleCookie


@lru_cache(maxsize=1)
def catalog():
    data = json.loads(
        (Path(__file__).resolve().parents[1] / "frontend/i18n-data.json").read_text()
    )
    reverse = {value.casefold(): key for key, value in data["en"].items()}
    return data, reverse


def response(h, data):
    if not isinstance(data, dict):
        return data
    cookies = SimpleCookie()
    try:
        cookies.load(h.headers.get("Cookie", ""))
        lang = cookies["bongora_lang"].value if "bongora_lang" in cookies else "en"
    except Exception:
        return data
    if lang not in ("bn", "hi", "ar"):
        return data
    try:
        translations, keys = catalog()
    except (OSError, ValueError):
        return data
    result = dict(data)
    for field in ("message", "error"):
        value = result.get(field)
        if isinstance(value, str):
            key = keys.get(value.casefold())
            if key:
                result[field] = translations[lang].get(key, value)
    return result
