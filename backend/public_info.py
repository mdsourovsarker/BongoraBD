"""Crawlable help/policy content from the existing four-language source text."""

import json, re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, quote
from http.cookies import SimpleCookie
from html import escape


@lru_cache(maxsize=1)
def content():
    return json.loads((Path(__file__).parent / "info-content.json").read_text())


TITLES = {
    "about": "About BongoraBD",
    "buy": "How to buy",
    "faq": "Frequently Asked Questions",
    "shipping": "Shipping Policy",
    "returns": "Returns & Refunds",
    "privacy": "Privacy & Data",
    "terms": "Terms & Policies",
}


def render(h, frontend):
    q = parse_qs(urlsplit(h.path).query)
    if any(k != "topic" or len(v) != 1 for k, v in q.items()):
        return h.send_error(400)
    topic = q.get("topic", ["about"])[0]
    if topic not in content():
        return h.send_error(404)
    cookies = SimpleCookie()
    try:
        cookies.load(h.headers.get("Cookie", ""))
        lang = cookies["bongora_lang"].value if "bongora_lang" in cookies else "en"
    except Exception:
        lang = "en"
    if lang not in ("en", "bn", "hi", "ar"):
        lang = "en"
    data = content()[topic]
    paragraphs = data[lang]
    title = TITLES[topic]
    description_text = (
        paragraphs[0]["answer"] if topic == "faq" and paragraphs else paragraphs[0]
    )
    rendered_content = (
        "".join(
            "<details class=\"faq-item\"><summary>"
            + escape(item["question"])
            + "</summary><p>"
            + escape(item["answer"])
            + "</p></details>"
            for item in paragraphs
        )
        if topic == "faq"
        else "".join("<p>" + escape(text) + "</p>" for text in paragraphs)
    )
    canonical = h.base_url() + "/info.html?topic=" + quote(topic)
    page = (frontend / "info.html").read_text()
    page = page.replace(
        '<h1 id="info-title"></h1>', '<h1 id="info-title">' + escape(title) + "</h1>"
    )
    page, content_replaced = re.subn(
        r'(<article\b(?=[^>]*\bid="info-content")[^>]*>).*?(</article>)',
        lambda match: match.group(1) + rendered_content + match.group(2),
        page,
        count=1,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if content_replaced != 1:
        raise ValueError("Information page is missing its content article")
    page = page.replace(
        "<title>BongoraBD Information</title>",
        "<title>" + escape(title) + " | BongoraBD</title>",
    )
    schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": title,
        "url": canonical,
        "description": description_text,
    }
    if topic == "faq":
        schema["@type"] = "FAQPage"
        schema["mainEntity"] = [
            {
                "@type": "Question",
                "name": item["question"],
                "acceptedAnswer": {"@type": "Answer", "text": item["answer"]},
            }
            for item in paragraphs
        ]
    description = description_text[:170]
    head = (
        '<meta name="description" content="'
        + escape(description, quote=True)
        + '"><meta name="robots" content="index,follow"><link rel="canonical" href="'
        + escape(canonical, quote=True)
        + '"><meta property="og:type" content="website"><meta property="og:site_name" content="BongoraBD"><meta property="og:locale" content="bn_BD"><meta property="og:title" content="'
        + escape(title + " | BongoraBD", quote=True)
        + '"><meta property="og:description" content="'
        + escape(description, quote=True)
        + '"><meta property="og:url" content="'
        + escape(canonical, quote=True)
        + '"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'
        + escape(title + " | BongoraBD", quote=True)
        + '"><meta name="twitter:description" content="'
        + escape(description, quote=True)
        + '"><script type="application/ld+json">'
        + json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
        + "</script><script>window.BONGORA_INFO_CONTENT="
        + json.dumps(content(), ensure_ascii=False).replace("<", "\\u003c")
        + ";</script>"
    )
    return h.send_text(page.replace("</head>", head + "</head>", 1))
