"""WSGI compatibility adapter for existing BongoraBD handlers.
Keep business handlers authoritative; initialize migrations offline before serving.
Request and response buffers are bounded by the existing local API limits.
"""

import io, sys, logging, re
from functools import lru_cache
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parent / "backend"))
import server

MAX_BODY = 2_000_000


class BufferedSocket:
    def __init__(self, request):
        self.input = io.BytesIO(request)
        self.output = io.BytesIO()

    def makefile(self, *args, **kwargs):
        return self.input

    def sendall(self, data):
        self.output.write(data)

    def settimeout(self, *args):
        pass


@lru_cache(maxsize=2)
def gateway_handler(base):
    class GatewayHandler(base):
        def log_message(self, format, *args):
            pass

    return GatewayHandler


HOP_HEADERS = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
}


def application(environ, start_response):
    def fail(status, message):
        raw = message.encode()
        start_response(
            status,
            [
                ("Content-Type", "text/plain; charset=utf-8"),
                ("Content-Length", str(len(raw))),
                ("Cache-Control", "no-store"),
            ],
        )
        return [raw]

    try:
        length = int(environ.get("CONTENT_LENGTH") or "0")
        if not 0 <= length <= MAX_BODY:
            return fail("413 Payload Too Large", "Request exceeds limit")
        raw = environ["wsgi.input"].read(length)
        if len(raw) != length:
            return fail("400 Bad Request", "Incomplete request body")
        method = environ.get("REQUEST_METHOD", "GET")
        path = environ.get("RAW_URI") or environ.get("REQUEST_URI")
        if not path:
            from urllib.parse import quote

            path = quote(environ.get("PATH_INFO", "/"), safe="/") + (
                "?" + environ["QUERY_STRING"] if environ.get("QUERY_STRING") else ""
            )
        if (
            method not in ("GET", "POST", "HEAD")
            or len(path) > 8192
            or any(c in path for c in "\r\n\x00")
            or not path.startswith("/")
        ):
            return fail("400 Bad Request", "Invalid request target")
        headers = []
        for key, value in environ.items():
            if not key.startswith("HTTP_"):
                continue
            if not re.fullmatch(r"[A-Z0-9_]+", key[5:]):
                return fail("400 Bad Request", "Invalid header name")
            name = key[5:].replace("_", "-")
            if name.lower() in HOP_HEADERS | {
                "content-length",
                "content-type",
                "expect",
            }:
                continue
            if any(c in str(value) for c in "\r\n\x00"):
                return fail("400 Bad Request", "Invalid header")
            headers.append(name + ": " + str(value))
        if environ.get("CONTENT_TYPE"):
            if any(c in environ["CONTENT_TYPE"] for c in "\r\n\x00"):
                return fail("400 Bad Request", "Invalid content type")
            headers.append("Content-Type: " + environ["CONTENT_TYPE"])
        headers.extend(["Content-Length: " + str(length), "Connection: close"])
        request = (
            method + " " + path + " HTTP/1.0\r\n" + "\r\n".join(headers) + "\r\n\r\n"
        ).encode("latin-1") + raw
        if len(request) - len(raw) > 65536:
            return fail("431 Request Header Fields Too Large", "Headers exceed limit")
        sock = BufferedSocket(request)
        port = int(environ.get("SERVER_PORT", "5500"))
        gateway_handler(server.Handler)(
            sock,
            (environ.get("REMOTE_ADDR", "127.0.0.1"), 0),
            SimpleNamespace(
                server_port=port, server_name=environ.get("SERVER_NAME", "localhost")
            ),
        )
        response = sock.output.getvalue()
        head, body = response.split(b"\r\n\r\n", 1)
        lines = head.decode("latin-1").split("\r\n")
        status = lines[0].split(" ", 1)[1]
        outgoing = []
        for line in lines[1:]:
            name, value = line.split(":", 1)
            if name.lower() not in HOP_HEADERS:
                outgoing.append((name, value.strip()))
        start_response(status, outgoing)
        return [b"" if method == "HEAD" else body]
    except Exception:
        logging.exception("WSGI adapter request failed")
        return fail("500 Internal Server Error", "Request failed")
