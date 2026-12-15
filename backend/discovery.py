"""Additive SEO controls: no existing product, order or media values are migrated."""

import re, json, unicodedata, string
from html import escape
from urllib.parse import quote, parse_qs, urlsplit, urlencode
from datetime import datetime, timezone

DEFAULT = {
    "title": "{name} | {category} | BongoraBD",
    "description": "Shop {name} in {category} on BongoraBD. Price: BDT {price}. Sold by {seller}.",
}
FIELDS = {"name", "category", "brand", "price", "seller"}


def init_schema(db):
    db.executescript("""
 CREATE TABLE IF NOT EXISTS discovery_migrations(version TEXT PRIMARY KEY);
 INSERT OR IGNORE INTO discovery_migrations VALUES('017_discovery');
 CREATE TABLE IF NOT EXISTS discovery_products(product_id INTEGER PRIMARY KEY REFERENCES products(id),brand TEXT NOT NULL DEFAULT '',slug TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS discovery_slugs(product_id INTEGER NOT NULL REFERENCES products(id),slug TEXT NOT NULL,PRIMARY KEY(product_id,slug));
 CREATE TABLE IF NOT EXISTS discovery_alts(image_id INTEGER PRIMARY KEY REFERENCES product_images(id) ON DELETE CASCADE,alt TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS discovery_config(id INTEGER PRIMARY KEY CHECK(id=1),title TEXT NOT NULL,description TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS idx_discovery_options ON product_variants(product_id,active,color,size,price_paisa,stock);
 CREATE INDEX IF NOT EXISTS idx_discovery_brand ON discovery_products(brand,product_id);
 CREATE INDEX IF NOT EXISTS idx_discovery_variants ON product_variants(active,color,size,product_id);
 CREATE INDEX IF NOT EXISTS idx_catalog_public ON products(status,category,id);
 """)


def slugify(name):
    # Unicode letters (including Bangla) are retained; punctuation and controls are removed.
    text = unicodedata.normalize("NFKC", str(name)).lower()
    text = "".join(
        c if c.isalnum() or unicodedata.category(c).startswith("M") else "-"
        for c in text
    )
    return re.sub("-+", "-", text).strip("-")[:90].rstrip("-") or "product"


def path(db, p):
    row = db.execute(
        "SELECT slug FROM discovery_products WHERE product_id=?", (p["id"],)
    ).fetchone()
    return (
        "/p/"
        + str(p["id"])
        + "/"
        + quote(row["slug"] if row else slugify(p["name"]), safe="")
    )


def metadata(db, p, price):
    config = (
        db.execute(
            "SELECT title,description FROM discovery_config WHERE id=1"
        ).fetchone()
        or DEFAULT
    )
    row = db.execute(
        "SELECT brand FROM discovery_products WHERE product_id=?", (p["id"],)
    ).fetchone()
    v = {
        "name": p["name"],
        "category": p["category"],
        "brand": row["brand"] if row else "",
        "price": f"{price/100:.2f}",
        "seller": p["store_name"],
    }
    return tuple(
        config[k].format_map(v).strip(" |")[: (160 if k == "title" else 300)]
        for k in ("title", "description")
    )


def breadcrumb(db, category, base):
    rows = {
        r["name"]: dict(r)
        for r in db.execute(
            "SELECT id,name,parent_id FROM marketplace_categories WHERE visible=1"
        )
    }
    ids = {r["id"]: r for r in rows.values()}
    chain = []
    r = rows.get(category)
    seen = set()
    while r and r["id"] not in seen:
        seen.add(r["id"])
        chain.append(r)
        r = ids.get(r["parent_id"])
    chain.reverse()
    return [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": base + "/"}
    ] + [
        {
            "@type": "ListItem",
            "position": i + 2,
            "name": r["name"],
            "item": base + "/category.html?cat=" + quote(r["name"]),
        }
        for i, r in enumerate(chain)
    ]


def enrich_schema(db, p, schema, base):
    schema["url"] = base + path(db, p)
    schema["@id"] = (
        schema["offers"][0]["url"] + "#product"
        if isinstance(schema["offers"], list)
        else schema["offers"]["url"] + "#product"
    )
    row = db.execute(
        "SELECT brand FROM discovery_products WHERE product_id=?", (p["id"],)
    ).fetchone()
    if row and row["brand"]:
        schema["brand"] = {"@type": "Brand", "name": row["brand"]}
    stats = db.execute(
        "SELECT count(*) n,avg(rating) a FROM customer_reviews WHERE target_type='product' AND target_id=? AND deleted_at IS NULL",
        (p["id"],),
    ).fetchone()
    if stats["n"]:
        schema["aggregateRating"] = {
            "@type": "AggregateRating",
            "ratingValue": round(stats["a"], 2),
            "reviewCount": stats["n"],
            "bestRating": 5,
            "worstRating": 1,
        }
    variants = db.execute(
        "SELECT * FROM product_variants WHERE product_id=? AND active=1 ORDER BY id",
        (p["id"],),
    ).fetchall()
    if variants:
        offers = schema["offers"]
        group = {k: v for k, v in schema.items() if k != "offers"}
        group.update(
            {
                "@type": "ProductGroup",
                "productGroupID": "bongora-" + str(p["id"]),
                "variesBy": [
                    key
                    for key, column in [
                        ("https://schema.org/color", "color"),
                        ("https://schema.org/size", "size"),
                    ]
                    if any(v[column] for v in variants)
                ],
            }
        )
        group["hasVariant"] = []
        for n, v in enumerate(variants):
            variant = {
                "@type": "Product",
                "@id": base + path(db, p) + "#variant-" + str(v["id"]),
                "name": p["name"]
                + " "
                + (
                    " / ".join(x for x in (v["color"], v["size"], v["model"]) if x)
                    or v["sku"]
                ),
                "sku": v["sku"],
                "description": p["description"],
                "offers": {
                    **offers[n],
                    "url": base + path(db, p) + "?variant=" + str(v["id"]),
                },
                "url": base + path(db, p) + "?variant=" + str(v["id"]),
            }
            if "image" in schema:
                variant["image"] = schema["image"]
            if "brand" in schema:
                variant["brand"] = schema["brand"]
            for key in ("color", "size", "model"):
                if v[key]:
                    variant[key] = v[key]
            group["hasVariant"].append(variant)
        schema = group
    return [
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": breadcrumb(db, p["category"], base)
            + [
                {
                    "@type": "ListItem",
                    "position": len(breadcrumb(db, p["category"], base)) + 1,
                    "name": p["name"],
                    "item": base + path(db, p),
                }
            ],
        },
        schema,
    ]


def safe_text(value, limit, required=False):
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError("Text exceeds " + str(limit) + " characters")
    value = value.strip()
    if required and len(value) < 3:
        raise ValueError("Please enter at least 3 characters")
    if (
        "<" in value
        or ">" in value
        or any(ord(c) < 32 and c not in "\n\t" for c in value)
    ):
        raise ValueError("Use plain text, without HTML")
    return value


def template(value, limit):
    value = safe_text(value, limit, True)
    for _, field, fmt, conv in string.Formatter().parse(value):
        if field is not None and (field not in FIELDS or fmt or conv):
            raise ValueError("Allowed variables: " + ", ".join(sorted(FIELDS)))
    return value


def handle(h, route, data, connect):
    if route not in ("/api/discovery/product", "/api/discovery/config"):
        return False
    try:
        with connect() as db:
            user = h.current_user(db)
            if not user or user["role"] not in ("seller", "admin"):
                return (
                    h.reply(403, {"error": "Seller or admin access required"}) or True
                )
            if route.endswith("/config"):
                if user["role"] != "admin":
                    return h.reply(403, {"error": "Admin access required"}) or True
                if data is not None:
                    title = template(data.get("title"), 200)
                    desc = template(data.get("description"), 400)
                    db.execute(
                        "INSERT INTO discovery_config VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description",
                        (title, desc),
                    )
                    db.execute(
                        "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES(?,?,?,?)",
                        (
                            "seo_template_update",
                            str(user["id"]),
                            1,
                            datetime.now(timezone.utc).isoformat(),
                        ),
                    )
                c = db.execute(
                    "SELECT title,description FROM discovery_config WHERE id=1"
                ).fetchone()
                return h.reply(200, dict(c) if c else DEFAULT) or True
            q = parse_qs(urlsplit(h.path).query)
            if data is not None and type(data.get("product_id")) is not int:
                raise ValueError("Invalid product ID")
            pid = int(
                data.get("product_id", 0) if data is not None else q.get("id", ["0"])[0]
            )
            p = db.execute(
                "SELECT p.*,s.user_id,s.name store_name FROM products p JOIN stores s ON s.id=p.store_id WHERE p.id=?",
                (pid,),
            ).fetchone()
            if not p or (
                user["role"] == "seller"
                and (
                    not h.seller_store(db) or p["store_id"] != h.seller_store(db)["id"]
                )
            ):
                return h.reply(404, {"error": "Product not found"}) or True
            if data is not None:
                brand = safe_text(data.get("brand", ""), 80)
                raw = safe_text(data.get("slug", ""), 100)
                slug = slugify(raw or p["name"])
                alts = data.get("alts", [])
                if not isinstance(alts, list) or len(alts) > 8:
                    raise ValueError("Up to 8 image descriptions")
                # Validate all ownership and fields before any write.
                valid = {
                    r[0]
                    for r in db.execute(
                        "SELECT id FROM product_images WHERE product_id=?", (pid,)
                    )
                }
                clean = []
                for a in alts:
                    if (
                        not isinstance(a, dict)
                        or type(a.get("image_id")) is not int
                        or a["image_id"] not in valid
                    ):
                        raise ValueError("Invalid product image")
                    clean.append(
                        (a["image_id"], safe_text(a.get("alt", ""), 180, True))
                    )
                old = db.execute(
                    "SELECT slug FROM discovery_products WHERE product_id=?", (pid,)
                ).fetchone()
                db.execute(
                    "INSERT OR IGNORE INTO discovery_slugs VALUES(?,?)",
                    (pid, old["slug"] if old else slugify(p["name"])),
                )
                db.execute(
                    "INSERT INTO discovery_products VALUES(?,?,?) ON CONFLICT(product_id) DO UPDATE SET brand=excluded.brand,slug=excluded.slug",
                    (pid, brand, slug),
                )
                for iid, alt in clean:
                    db.execute(
                        "INSERT INTO discovery_alts VALUES(?,?) ON CONFLICT(image_id) DO UPDATE SET alt=excluded.alt",
                        (iid, alt),
                    )
                db.execute(
                    "UPDATE products SET status='pending',reviewed_at=NULL WHERE id=?",
                    (pid,),
                )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES(?,?,?,?)",
                    (
                        "seller_seo_update",
                        str(user["id"]),
                        pid,
                        datetime.now(timezone.utc).isoformat(),
                    ),
                )
            row = db.execute(
                "SELECT brand,slug FROM discovery_products WHERE product_id=?", (pid,)
            ).fetchone()
            images = [
                dict(r)
                for r in db.execute(
                    "SELECT i.id image_id,coalesce(a.alt,'') alt FROM product_images i LEFT JOIN discovery_alts a ON a.image_id=i.id WHERE i.product_id=? ORDER BY i.position,i.id",
                    (pid,),
                )
            ]
            preview_title, preview_description = metadata(
                db, p, p["price_paisa"] * (100 - h.flash_discount(db, pid)) // 100
            )
            override = db.execute(
                "SELECT title,description FROM product_seo WHERE product_id=?", (pid,)
            ).fetchone()
            if override:
                preview_title, preview_description = (
                    override["title"],
                    override["description"],
                )
            result = {
                "preview_title": preview_title,
                "preview_description": preview_description,
                "brand": row["brand"] if row else "",
                "slug": row["slug"] if row else slugify(p["name"]),
                "url": path(db, p),
                "alts": images,
            }
        return h.reply(200, result) or True
    except (ValueError, TypeError) as e:
        return h.reply(400, {"error": str(e)}) or True


def variant_query(url):
    q = parse_qs(urlsplit(url).query)
    values = {}
    if "variant" in q:
        if len(q["variant"]) != 1 or not re.fullmatch(
            r"[1-9][0-9]{0,12}", q["variant"][0]
        ):
            raise ValueError("Invalid variant")
        values["variant"] = q["variant"][0]
    for key in ("utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"):
        if key not in q:
            continue
        if len(q[key]) != 1 or len(q[key][0]) > 120:
            raise ValueError("Invalid campaign parameter")
        values[key] = q[key][0]
    return "?" + urlencode(values) if values else ""


def sitemap(h, db, route):
    from xml.sax.saxutils import escape as xe

    base = h.base_url()
    count = db.execute(
        "SELECT count(*) FROM available_products WHERE status='approved'"
    ).fetchone()[0]
    size = 1000
    pages = max(1, (count + size - 1) // size)
    prefix = '<?xml version="1.0" encoding="UTF-8"?>'
    article_count = db.execute(
        "SELECT count(*) FROM public_articles WHERE visible=1"
    ).fetchone()[0]
    if route == "/sitemap.xml" and (count > size or article_count):
        urls = [base + "/sitemap-pages.xml"] + [
            base + "/sitemap-products.xml?page=" + str(n) for n in range(1, pages + 1)
        ]
        urls += [
            base + "/sitemap-journal.xml?page=" + str(n)
            for n in range(1, (article_count + 999) // 1000 + 1)
        ]
        return (
            prefix
            + '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            + "".join("<sitemap><loc>" + xe(u) + "</loc></sitemap>" for u in urls)
            + "</sitemapindex>"
        )
    urls = []
    if route in ("/sitemap.xml", "/sitemap-pages.xml"):
        urls = (
            [
                base + "/",
                base + "/products.html",
                base + "/category.html",
                base + "/journal.html",
            ]
            + [
                base + "/info.html?topic=" + topic
                for topic in (
                    "about",
                    "buy",
                    "faq",
                    "shipping",
                    "returns",
                    "privacy",
                    "terms",
                )
            ]
            + [
                base + "/category.html?cat=" + quote(c["name"])
                for c in h.public_categories(db)
            ]
        )
    if route == "/sitemap-journal.xml":
        q = parse_qs(urlsplit(h.path).query)
        n = int(q.get("page", ["1"])[0])
        if any(k != "page" or len(v) != 1 for k, v in q.items()) or not 1 <= n <= max(
            1, (article_count + 999) // 1000
        ):
            raise ValueError("Invalid journal sitemap page")
        urls = [
            base + "/journal/" + str(r["record_id"]) + "/" + quote(r["slug"], safe="")
            for r in db.execute(
                "SELECT record_id,slug FROM public_articles WHERE visible=1 ORDER BY record_id LIMIT 1000 OFFSET ?",
                ((n - 1) * 1000,),
            )
        ]
    if route in ("/sitemap.xml", "/sitemap-products.xml"):
        q = parse_qs(urlsplit(h.path).query)
        if any(k != "page" or len(v) != 1 for k, v in q.items()):
            raise ValueError("Invalid sitemap page")
        n = int(q.get("page", ["1"])[0])
        if not 1 <= n <= pages:
            raise LookupError("Unknown sitemap page")
        rows = db.execute(
            "SELECT p.id,p.name,d.slug FROM available_products p LEFT JOIN discovery_products d ON d.product_id=p.id WHERE p.status='approved' ORDER BY p.id LIMIT ? OFFSET ?",
            (size, (n - 1) * size),
        )
        urls += [
            base
            + "/p/"
            + str(r["id"])
            + "/"
            + quote(r["slug"] or slugify(r["name"]), safe="")
            for r in rows
        ]
    return (
        prefix
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        + "".join("<url><loc>" + xe(u) + "</loc></url>" for u in urls)
        + "</urlset>"
    )
