"""Server-rendered, bounded public catalogue search; never calculates checkout totals."""

from decimal import Decimal, InvalidOperation
from urllib.parse import parse_qs, urlsplit, urlencode
from html import escape


def listing(h, db, base):
    q = parse_qs(urlsplit(h.path).query)
    allowed = {
        "q",
        "min",
        "max",
        "page",
        "sort",
        "stock",
        "brand",
        "color",
        "size",
        "cat",
        "reset",
    }
    if any(len(v) > 1 for v in q.values()):
        raise ValueError("Duplicate filters are not allowed")
    if any(k not in allowed for k in q):
        raise ValueError("Unknown filter")
    for k in ("brand", "color", "size", "cat"):
        if len(q.get(k, [""])[0]) > 100:
            raise ValueError("Filter value is too long")
    if q.get("reset"):
        q = {}
    term = q.get("q", [""])[0].strip()
    if len(term) > 100:
        raise ValueError("Search must be under 100 characters")

    def amount(key):
        raw = q.get(key, [""])[0]
        if not raw:
            return None
        try:
            v = Decimal(raw)
        except InvalidOperation:
            raise ValueError("Invalid price filter")
        if (
            not v.is_finite()
            or not 0 <= v <= Decimal("10000000000")
            or v * 100 != (v * 100).to_integral_value()
        ):
            raise ValueError("Use a positive price with at most two decimal places")
        return int(v * 100)

    minimum, maximum = amount("min"), amount("max")
    if minimum is not None and maximum is not None and minimum > maximum:
        raise ValueError("Maximum price must be at least the minimum price")
    try:
        page = int(q.get("page", ["1"])[0])
    except ValueError:
        raise ValueError("Invalid page")
    if not 1 <= page <= 100000:
        raise ValueError("Invalid page")
    order = q.get("sort", ["new"])[0]
    if order not in ("new", "low", "high"):
        raise ValueError("Invalid sorting option")
    stock = q.get("stock", [""])[0] in ("1", "on", "true")
    settings = h.website_settings(db)
    h._card_settings = settings
    try:
        ids = sorted(
            set(int(x) for x in settings["flash_product_ids"].split(",") if x.strip())
        )
    except ValueError:
        ids = []
    rate = h.flash_discount(db, ids[0], settings) if ids else 0
    args = {}

    def bind(value):
        key = "arg" + str(len(args))
        args[key] = value
        return ":" + key

    category = q.get("cat", [""])[0]
    brand, color, size = (q.get(k, [""])[0] for k in ("brand", "color", "size"))
    where = ["p.status='approved'"]
    if category:
        cats = h.public_categories(db)
        current = next((c for c in cats if c["name"] == category), None)
        if not current:
            raise ValueError("Unknown category")
        selected = {current["id"]}
        while True:
            new = selected | {c["id"] for c in cats if c["parent_id"] in selected}
            if new == selected:
                break
            selected = new
        names = [c["name"] for c in cats if c["id"] in selected]
        where.append("p.category IN (" + ",".join(bind(n) for n in names) + ")")
    if brand:
        where.append(
            "EXISTS(SELECT 1 FROM discovery_products d WHERE d.product_id=p.id AND d.brand="
            + bind(brand)
            + ")"
        )
    variant_where = ["v.product_id=p.id", "v.active=1"]
    for key, value in [("color", color), ("size", size)]:
        if value:
            variant_where.append("v." + key + "=" + bind(value))
    if stock:
        variant_where.append("v.stock>0")
    variant_sql = " AND ".join(variant_where)
    if color or size:
        where.append(
            "EXISTS(SELECT 1 FROM product_variants v INDEXED BY idx_discovery_options WHERE "
            + variant_sql
            + ")"
        )
    # Filtering, ordering and the visible card price use the same eligible variant set.
    raw_price = (
        "COALESCE((SELECT MIN(v.price_paisa) FROM product_variants v INDEXED BY idx_discovery_options WHERE "
        + variant_sql
        + "),p.price_paisa)"
    )
    price = (
        (
            "CASE WHEN p.id IN ("
            + ",".join(str(x) for x in ids)
            + ") THEN CAST(("
            + raw_price
            + ")*"
            + str(100 - rate)
            + "/100 AS INTEGER) ELSE "
            + raw_price
            + " END"
        )
        if rate
        else raw_price
    )
    if term:
        value = bind("%" + term + "%")
        where.append(
            "("
            + " OR ".join(
                field + " LIKE " + value
                for field in ("p.name", "p.description", "p.category", "s.name")
            )
            + ")"
        )
    if minimum is not None:
        where.append(price + ">=" + bind(minimum))
    if maximum is not None:
        where.append(price + "<=" + bind(maximum))
    if stock:
        where.append("p.stock>0")
    joined = (
        " FROM available_products p JOIN stores s ON s.id=p.store_id WHERE "
        + " AND ".join(where)
    )
    total = db.execute("SELECT count(*)" + joined, args).fetchone()[0]
    pages = max(1, (total + 23) // 24)
    if page > pages:
        raise LookupError("Page not found")
    sorting = {
        "new": "p.id DESC",
        "low": "browse_price,p.id DESC",
        "high": "browse_price DESC,p.id DESC",
    }[order]
    offset = bind((page - 1) * 24)
    rows = db.execute(
        "SELECT p.id,p.name,p.category,"
        + raw_price
        + " price_paisa,p.stock,p.image_name,s.name store_name,"
        + price
        + " browse_price"
        + joined
        + " ORDER BY "
        + sorting
        + " LIMIT 24 OFFSET "
        + offset,
        args,
    ).fetchall()
    e = lambda v: escape(str(v), quote=True)

    def options():
        brands = [
            r[0]
            for r in db.execute(
                "SELECT DISTINCT d.brand FROM discovery_products d JOIN available_products p ON p.id=d.product_id WHERE p.status='approved' AND d.brand<>'' ORDER BY d.brand LIMIT 100"
            )
        ]
        values = {
            key: [
                r[0]
                for r in db.execute(
                    "SELECT DISTINCT v."
                    + key
                    + " FROM product_variants v JOIN available_products p ON p.id=v.product_id WHERE p.status='approved' AND v.active=1 AND v."
                    + key
                    + "<>'' ORDER BY v."
                    + key
                    + " LIMIT 100"
                )
            ]
            for key in ("color", "size")
        }
        return dict(brand=brands, **values)

    import public_cache

    facets = public_cache.get(
        str(h.server.server_address)
        + ":"
        + str(db.execute("PRAGMA database_list").fetchone()[2]),
        options,
    )
    extra = ""
    if category:
        extra = '<input type="hidden" name="cat" value="' + e(category) + '">'
    for key, label in [("brand", "Brand"), ("color", "Colour"), ("size", "Size")]:
        selected = q.get(key, [""])[0]
        values = facets[key]
        if selected and selected not in values:
            values = [selected] + values
        extra += (
            "<label>"
            + label
            + '<select aria-label="'
            + label
            + '" name="'
            + key
            + '"><option value="">All</option>'
            + "".join(
                '<option data-no-translate value="'
                + e(v)
                + '"'
                + (" selected" if v == selected else "")
                + ">"
                + e(v)
                + "</option>"
                for v in values
            )
            + "</select></label>"
        )
    form = (
        '<form class="listing-tools" action="/products.html" method="get" data-server-catalog><label>Search products<input type="search" name="q" maxlength="100" value="'
        + e(term)
        + '" placeholder="Product, category or seller"></label><label>Minimum price (BDT)<input type="number" min="0" step="0.01" name="min" value="'
        + e(q.get("min", [""])[0])
        + '"></label><label>Maximum price (BDT)<input type="number" min="0" step="0.01" name="max" value="'
        + e(q.get("max", [""])[0])
        + '"></label><label>Sort by<select aria-label="Sort by" name="sort">'
        + "".join(
            '<option value="'
            + k
            + '"'
            + (" selected" if k == order else "")
            + ">"
            + text
            + "</option>"
            for k, text in [
                ("new", "Newest first"),
                ("low", "Price: low to high"),
                ("high", "Price: high to low"),
            ]
        )
        + '</select></label><label class="check-label"><input type="checkbox" name="stock" value="1"'
        + (" checked" if stock else "")
        + "> In stock only</label>"
        + extra
        + '<button type="submit">Apply filters</button><a class="ui-secondary" href="'
        + (
            "/products.html?" + urlencode({"cat": category})
            if category
            else "/products.html"
        )
        + '">Reset filters</a><p class="ui-note" style="width:100%;margin:0" role="status">'
        + str(total)
        + " matching products · Page "
        + str(page)
        + " of "
        + str(pages)
        + "</p></form>"
    )
    params = {
        k: v[0]
        for k, v in q.items()
        if k in ("q", "min", "max", "sort", "stock", "brand", "color", "size", "cat")
        and v[0]
    }

    def link(n):
        return "/products.html?" + urlencode({**params, "page": n})

    pager = (
        '<nav class="catalogue-pager" aria-label="Product pages">'
        + (
            '<a class="ui-secondary" href="' + e(link(page - 1)) + '">Previous page</a>'
            if page > 1
            else ""
        )
        + "<span>Page "
        + str(page)
        + " of "
        + str(pages)
        + "</span>"
        + (
            '<a class="ui-secondary" href="' + e(link(page + 1)) + '">Next page</a>'
            if page < pages
            else ""
        )
        + "</nav>"
    )
    basepath = (
        ("/category.html?" + urlencode({"cat": category}))
        if category
        else "/products.html"
    )
    filtered = bool(
        term
        or minimum is not None
        or maximum is not None
        or stock
        or order != "new"
        or brand
        or color
        or size
    )
    body = (
        '<section class="listing" id="catalogue"><h1>'
        + e(category or "All products")
        + '</h1><p class="catalogue-summary" role="status">'
        + str(total)
        + " matching products · Page "
        + str(page)
        + " of "
        + str(pages)
        + '</p><details class="catalogue-filters"><summary>Filter &amp; sort</summary>'
        + form
        + '</details><div class="products">'
        + (
            "".join(h.product_card(r) for r in rows)
            or '<p class="empty-state">No matching products. Try a different search or reset the filters.</p>'
        )
        + "</div>"
        + pager
        + "</section>"
    )
    canonical = (
        base
        + basepath
        + (
            ("&" if category else "?") + "page=" + str(page)
            if page > 1 and not filtered
            else ""
        )
    )
    title = (category + " | BongoraBD") if category else "All products | BongoraBD"
    description = (
        ("Discover " + category + " from approved BongoraBD sellers.")
        if category
        else "Discover products from approved BongoraBD sellers."
    )
    if category:
        meta = db.execute(
            "SELECT s.title,s.description FROM category_seo s JOIN marketplace_categories c ON c.id=s.category_id WHERE c.name=?",
            (category,),
        ).fetchone()
        if meta:
            title = meta["title"] or title
            description = meta["description"] or description
    if page > 1 and not filtered:
        title += " · Page " + str(page)
    return (
        body,
        title,
        description,
        canonical,
        ("noindex,follow" if filtered else "index,follow"),
    )
