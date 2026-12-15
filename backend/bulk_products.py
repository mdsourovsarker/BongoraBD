"""Bounded CSV/XLSX catalogue import: preview, authoritative stored batch, atomic commit.
No spreadsheet engine, macros, formulas, remote imports, or client-controlled ownership.
"""

import base64, binascii, csv, io, json, re, zipfile, time, stat
from decimal import Decimal, InvalidOperation
from xml.etree import ElementTree as ET
from urllib.parse import urlsplit
import marketplace_services as core
import discovery

HEADERS = [
    "product_key",
    "name",
    "category",
    "description",
    "short_description",
    "price_bdt",
    "stock",
    "sku",
    "size",
    "color",
    "model",
    "variant_price_bdt",
    "variant_stock",
    "brand",
]
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def init_schema(db):
    db.executescript(
        """CREATE TABLE IF NOT EXISTS product_import_batches(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),store_id INTEGER NOT NULL REFERENCES stores(id),payload TEXT NOT NULL,created_at INTEGER NOT NULL,committed_at INTEGER,result TEXT);
 CREATE INDEX IF NOT EXISTS idx_product_import_owner ON product_import_batches(user_id,id);"""
    )


def xml(raw):
    if (
        len(raw) > 2_000_000
        or b"<!DOCTYPE" in raw.upper()
        or b"<!ENTITY" in raw.upper()
    ):
        raise core.Invalid("Unsafe or oversized spreadsheet XML")
    try:
        return ET.fromstring(raw)
    except ET.ParseError:
        raise core.Invalid("Invalid spreadsheet XML")


def xlsx(raw):
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            entries = z.infolist()
            if len(entries) > 100 or sum(x.file_size for x in entries) > 5_000_000:
                raise core.Invalid("Spreadsheet exceeds processing limits")
            names = [x.filename for x in entries]
            if len(names) != len(set(names)) or "xl/worksheets/sheet1.xml" not in names:
                raise core.Invalid(
                    "Use a standard XLSX workbook with the first worksheet"
                )
            for x in entries:
                if (
                    x.flag_bits & 1
                    or stat.S_ISLNK(x.external_attr >> 16)
                    or x.filename.startswith("/")
                    or ".." in x.filename.split("/")
                    or "\\" in x.filename
                ):
                    raise core.Invalid("Unsafe spreadsheet archive")
                if any(
                    w in x.filename.lower()
                    for w in ("vbaproject", "externallink", "embeddings", "activex")
                ):
                    raise core.Invalid(
                        "Macros, embedded objects and external links are not accepted"
                    )
            strings = []
            if "xl/sharedStrings.xml" in names:
                for item in xml(z.read("xl/sharedStrings.xml")).findall(NS + "si"):
                    value = "".join(t.text or "" for t in item.iter(NS + "t"))
                    if len(value) > 5000 or len(strings) >= 5000:
                        raise core.Invalid("Spreadsheet string limits exceeded")
                    strings.append(value)
            rows = []
            for row in xml(z.read("xl/worksheets/sheet1.xml")).iter(NS + "row"):
                if len(rows) >= 101:
                    raise core.Invalid("Maximum 100 data rows per batch")
                values = {}
                for cell in row.findall(NS + "c"):
                    if cell.find(NS + "f") is not None:
                        raise core.Invalid(
                            "Formulas are not accepted; paste values only"
                        )
                    coord = cell.get("r", "")
                    match = re.fullmatch(r"([A-Z]{1,2})([1-9][0-9]{0,5})", coord)
                    if not match:
                        raise core.Invalid("Invalid spreadsheet cell")
                    column = 0
                    for c in match[1]:
                        column = column * 26 + ord(c) - 64
                    if column > 30 or column in values:
                        raise core.Invalid("Too many or duplicate spreadsheet columns")
                    kind = cell.get("t", "n")
                    v = cell.find(NS + "v")
                    value = v.text if v is not None and v.text else ""
                    if kind == "s":
                        try:
                            value = (
                                strings[int(value)]
                                if 0 <= int(value) < len(strings)
                                else (_ for _ in ()).throw(ValueError())
                            )
                        except (ValueError, IndexError):
                            raise core.Invalid("Invalid shared string reference")
                    elif kind == "inlineStr":
                        value = "".join(t.text or "" for t in cell.iter(NS + "t"))
                    elif kind not in ("n", "str"):
                        raise core.Invalid("Use text or numeric spreadsheet values")
                    if len(value) > 5000:
                        raise core.Invalid("Cell exceeds 5,000 characters")
                    values[column] = value
                rows.append(
                    [values.get(i, "") for i in range(1, max(values, default=0) + 1)]
                )
            return rows
    except (zipfile.BadZipFile, RuntimeError, KeyError):
        raise core.Invalid("Invalid XLSX file")


def parse(data):
    encoded = data.get("file_base64")
    fmt = data.get("format")
    if not isinstance(encoded, str) or len(encoded) > 1_400_000:
        raise core.Invalid("File must be under 1 MB")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise core.Invalid("Invalid file encoding")
    if not 1 <= len(raw) <= 1_000_000:
        raise core.Invalid("File must be under 1 MB")
    if fmt == "xlsx":
        rows = xlsx(raw)
    elif fmt == "csv":
        try:
            rows = list(csv.reader(io.StringIO(raw.decode("utf-8-sig")), strict=True))
        except (UnicodeError, csv.Error):
            raise core.Invalid("Use UTF-8 CSV")
    else:
        raise core.Invalid("Choose CSV or XLSX")
    if not 2 <= len(rows) <= 101 or not rows[0]:
        raise core.Invalid("Use a header and 1–100 data rows")
    headers = [v.strip().lower() for v in rows[0]]
    if (
        len(set(headers)) != len(headers)
        or any(k not in HEADERS for k in headers)
        or not {"name", "category", "description", "price_bdt", "stock"}.issubset(
            headers
        )
    ):
        raise core.Invalid("Unexpected columns; use the BongoraBD template")
    result = []
    for line, row in enumerate(rows[1:], 2):
        if not any(str(v).strip() for v in row):
            continue
        if len(row) > len(headers):
            raise core.Invalid("Row " + str(line) + " has extra columns")
        result.append(
            dict(
                zip(
                    headers,
                    [str(v).strip() for v in row] + [""] * (len(headers) - len(row)),
                )
            )
        )
    return result


def price(value):
    try:
        n = Decimal(value) * 100
        if not n.is_finite() or n != n.to_integral_value() or not 1 <= n <= 10**10:
            raise ValueError()
        return int(n)
    except (ValueError, InvalidOperation):
        raise core.Invalid("Use a positive price with at most two decimal places")


def quantity(value):
    if not re.fullmatch(r"[0-9]{1,7}", value) or int(value) > 1000000:
        raise core.Invalid("Stock must be an integer from 0 to 1000000")
    return int(value)


def normalized(h, db, rows):
    products = {}
    variant_modes = {}
    for index, row in enumerate(rows, 1):
        key = row.get("product_key") or "row-" + str(index)
        if len(key) > 80:
            raise core.Invalid("Product key too long")
        name = core.text(row, "name", 3, 120)
        category = core.text(row, "category", 2, 80)
        description = core.text(row, "description", 10, 1000)
        if not any(
            c["name"].casefold() == category.casefold() for c in h.public_categories(db)
        ):
            raise core.Invalid("Choose a visible approved category: " + category)
        p = {
            "name": name,
            "category": category,
            "description": description,
            "short_description": core.text(
                {"short_description": row.get("short_description", "")},
                "short_description",
                0,
                200,
            ),
            "price_paisa": price(row["price_bdt"]),
            "stock": quantity(row["stock"]),
            "brand": core.text({"brand": row.get("brand", "")}, "brand", 0, 100),
            "variants": [],
        }
        if key in products:
            for field in (
                "name",
                "category",
                "description",
                "short_description",
                "price_paisa",
                "brand",
            ):
                if products[key][field] != p[field]:
                    raise core.Invalid(
                        "Rows sharing a product_key must have matching product details"
                    )
        else:
            products[key] = p
        if key in variant_modes and variant_modes[key] != bool(row.get("sku")):
            raise core.Invalid(
                "Do not mix variant and non-variant rows for one product"
            )
        variant_modes[key] = bool(row.get("sku"))
        if row.get("sku"):
            sku = core.text(row, "sku", 1, 40).upper()
            if any(v["sku"] == sku for v in products[key]["variants"]):
                raise core.Invalid("Duplicate variant SKU in a product")
            v = {
                k: core.text({k: row.get(k, "")}, k, 0, 60)
                for k in ("size", "color", "model")
            }
            if not any(v.values()):
                raise core.Invalid("Give each variant a size, colour or model")
            v.update(
                sku=sku,
                price_paisa=price(row.get("variant_price_bdt") or row["price_bdt"]),
                stock=quantity(row.get("variant_stock") or row["stock"]),
            )
            products[key]["variants"].append(v)
            if len(products[key]["variants"]) > 30:
                raise core.Invalid("Maximum thirty variants per product")
        elif products[key]["variants"]:
            raise core.Invalid(
                "Do not mix variant and non-variant rows for one product"
            )
    for p in products.values():
        if p["variants"]:
            p["stock"] = sum(v["stock"] for v in p["variants"])
    return list(products.values())


def template():
    from xml.sax.saxutils import escape

    rows = [
        HEADERS,
        [
            "example-shirt",
            "Sample cotton shirt",
            "Fashion & Clothing",
            "Describe this product accurately before submitting for approval.",
            "A short useful product summary",
            "100.00",
            "5",
            "SAMPLE-M",
            "M",
            "Blue",
            "",
            "100.00",
            "5",
            "",
        ],
    ]
    sheet = '<worksheet xmlns="' + NS[1:-1] + '"><sheetData>'
    for rn, row in enumerate(rows, 1):
        sheet += '<row r="' + str(rn) + '">'
        for i, value in enumerate(row):
            sheet += (
                '<c r="'
                + chr(65 + i)
                + str(rn)
                + '" t="inlineStr"><is><t>'
                + escape(value)
                + "</t></is></c>"
            )
        sheet += "</row>"
    sheet += "</sheetData></worksheet>"
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(
            "[Content_Types].xml",
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
        )
        z.writestr(
            "_rels/.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        )
        z.writestr(
            "xl/workbook.xml",
            '<workbook xmlns="'
            + NS[1:-1]
            + '" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>',
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        )
        z.writestr("xl/worksheets/sheet1.xml", sheet)
    return out.getvalue()


def handle(h, route, data, connect):
    if not route.startswith("/api/seller/bulk/"):
        return False
    try:
        with connect() as db:
            user = core.user_required(h, db, ("seller",))
            store = h.seller_store(db)
            if not store:
                raise core.Invalid("Store required", 403)
            action = route.rsplit("/", 1)[-1]
            if action == "template.xlsx" and data is None:
                raw = template()
                h.send_response(200)
                h.send_header(
                    "Content-Type",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )
                h.send_header(
                    "Content-Disposition",
                    'attachment; filename="bongorabd-products.xlsx"',
                )
                h.send_header("Cache-Control", "no-store")
                h.send_header("Content-Length", str(len(raw)))
                h.end_headers()
                h.wfile.write(raw)
                return True
            if data is None:
                raise core.Invalid("Use POST", 405)
            if action == "preview":
                products = normalized(h, db, parse(data))
                db.execute("BEGIN IMMEDIATE")
                if (
                    db.execute(
                        "SELECT count(*) FROM product_import_batches WHERE user_id=? AND created_at>?",
                        (user["id"], int(time.time()) - 3600),
                    ).fetchone()[0]
                    >= 10
                ):
                    raise core.Invalid("Maximum ten import previews per hour", 429)
                bid = db.execute(
                    "INSERT INTO product_import_batches(user_id,store_id,payload,created_at) VALUES(?,?,?,?)",
                    (user["id"], store["id"], json.dumps(products), int(time.time())),
                ).lastrowid
                result = {
                    "batch_id": bid,
                    "products": products,
                    "message": "Preview only. Nothing has been created. Import creates new pending products; existing products are never overwritten.",
                }
            elif action == "commit":
                bid = core.integer(data, "batch_id")
                db.execute("BEGIN IMMEDIATE")
                batch = db.execute(
                    "SELECT * FROM product_import_batches WHERE id=? AND user_id=? AND store_id=?",
                    (bid, user["id"], store["id"]),
                ).fetchone()
                if not batch:
                    raise core.Invalid("Import batch not found", 404)
                if batch["committed_at"]:
                    result = json.loads(batch["result"])
                else:
                    if batch["created_at"] < int(time.time()) - 1800:
                        raise core.Invalid("Preview expired; upload again", 409)
                    products = json.loads(batch["payload"])
                    ids = []
                    codes = []
                    import product_codes

                    for p in products:
                        if not any(
                            c["name"].casefold() == p["category"].casefold()
                            for c in h.public_categories(db)
                        ):
                            raise core.Invalid(
                                "A category is no longer available; preview again", 409
                            )
                        pid = db.execute(
                            "INSERT INTO products(store_id,name,category,description,short_description,price_paisa,stock,status,created_at) VALUES(?,?,?,?,?,?,?,'pending',?)",
                            (
                                store["id"],
                                p["name"],
                                p["category"],
                                p["description"],
                                p["short_description"],
                                p["price_paisa"],
                                p["stock"],
                                core.now(),
                            ),
                        ).lastrowid
                        ids.append(pid)
                        codes.append(
                            product_codes.assign_product_code(db, pid, store["id"])
                        )
                        for v in p["variants"]:
                            db.execute(
                                "INSERT INTO product_variants(product_id,sku,size,color,model,price_paisa,stock) VALUES(?,?,?,?,?,?,?)",
                                (
                                    pid,
                                    v["sku"],
                                    v["size"],
                                    v["color"],
                                    v["model"],
                                    v["price_paisa"],
                                    v["stock"],
                                ),
                            )
                        db.execute(
                            "INSERT INTO discovery_products VALUES(?,?,?)",
                            (pid, p["brand"], discovery.slugify(p["name"])),
                        )
                    result = {
                        "message": "Imported "
                        + str(len(ids))
                        + " pending products. Add images and review details in Product Studio before approval.",
                        "product_ids": ids,
                        "product_codes": codes,
                    }
                    db.execute(
                        "UPDATE product_import_batches SET committed_at=?,result=? WHERE id=?",
                        (int(time.time()), json.dumps(result), bid),
                    )
                    core.audit(db, user, "bulk_products_imported", bid)
            else:
                raise core.Invalid("Endpoint not found", 404)
        h.reply(200, result)
    except core.Invalid as err:
        h.reply(err.status, {"error": str(err)})
    return True
