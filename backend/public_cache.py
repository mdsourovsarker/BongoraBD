"""Only bounded public facet labels are cached. Never cache stock, totals or identity."""

import os, time, threading, json, hashlib

_lock = threading.Lock()
_items = {}
_client = None
_tried = False


def client():
    global _tried, _client
    if not _tried:
        _tried = True
        if os.environ.get("BONGORA_REDIS_URL"):
            try:
                import redis

                _client = redis.Redis.from_url(
                    os.environ["BONGORA_REDIS_URL"],
                    socket_timeout=0.15,
                    socket_connect_timeout=0.15,
                    decode_responses=True,
                )
            except (ImportError, ValueError):
                pass
    return _client


def get(key, loader, ttl=30):
    # Shared cache is opt-in. A down/missing Redis never blocks catalogue access.
    c = client()
    token = "bongora:facets:" + hashlib.sha256(key.encode()).hexdigest()
    if c:
        try:
            version = c.get("bongora:facets:version") or "0"
            token += ":" + version
            raw = c.get(token)
            if raw:
                return json.loads(raw)
        except Exception:
            c = None
    now = time.monotonic()
    with _lock:
        item = _items.get(token)
        if item and item[0] > now:
            return item[1]
    value = loader()
    with _lock:
        if len(_items) >= 128:
            _items.clear()
        _items[token] = (now + ttl, value)
    if c:
        try:
            c.setex(token, ttl, json.dumps(value))
        except Exception:
            pass
    return value


def invalidate():
    with _lock:
        _items.clear()
    c = client()
    if c:
        try:
            c.incr("bongora:facets:version")
        except Exception:
            pass
