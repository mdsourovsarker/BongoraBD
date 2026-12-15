"""Private PDF/PNG documents with bounded pages and bundled licensed UI fonts."""

from io import BytesIO
from pathlib import Path
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WIDTH, HEIGHT, MARGIN = 1050, 1485, 64
NAVY, ACCENT, MUTED = "#17263d", "#087e70", "#66758b"


@lru_cache(maxsize=64)
def font(size, bengali=False):
    names = (
        ["noto-sans-bengali-variable.woff2"]
        if bengali
        else ["inter-latin-400-normal.woff2", "noto-sans-bengali-variable.woff2"]
    )
    paths = [ROOT / "frontend/fonts" / n for n in names] + [
        Path("C:/Windows/Fonts/Nirmala.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
    ]
    for path in paths:
        if path.is_file():
            try:
                return ImageFont.truetype(str(path), size)
            except OSError:
                pass
    return ImageFont.load_default()


def runs(text):
    result = []
    for char in str(text):
        bengali = (
            "\u0980" <= char <= "\u09ff"
            or char in ("\u200c", "\u200d")
            and result
            and result[-1][0]
        )
        if result and result[-1][0] == bengali:
            result[-1] = (bengali, result[-1][1] + char)
        else:
            result.append((bengali, char))
    return result


def text_width(draw, text, size):
    return sum(
        draw.textlength(part, font=font(size, kind)) for kind, part in runs(text)
    )


def draw_text(draw, xy, text, size, color):
    x, y = xy
    for kind, part in runs(text):
        selected = font(size, kind)
        draw.text((x, y + size), part, font=selected, fill=color, anchor="ls")
        x += draw.textlength(part, font=selected)


def wrap(draw, text, size, width):
    text = str(text)
    lines = []
    for paragraph in text.splitlines() or [""]:
        line = ""
        for word in paragraph.split(" "):
            candidate = (line + " " + word).strip()
            if text_width(draw, candidate, size) <= width:
                line = candidate
                continue
            if line:
                lines.append(line)
                line = ""
            for char in word:
                if line and text_width(draw, line + char, size) > width:
                    lines.append(line)
                    line = ""
                line += char
        lines.append(line)
    return lines


def page(title, number):
    image = Image.new("RGB", (WIDTH, HEIGHT), "white")
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, WIDTH, 135), fill=NAVY)
    draw.text((MARGIN, 38), "BONGORABD", font=font(42), fill="white")
    draw.text((WIDTH - 220, 51), "Page " + str(number), font=font(20), fill="white")
    y = 170
    for line in wrap(draw, title, 26, WIDTH - 2 * MARGIN):
        draw_text(draw, (MARGIN, y), line, 26, NAVY)
        y += 36
    return image, draw, y + 14


def emit(pages, fmt, title):
    if fmt == "png":
        image = Image.new("RGB", (WIDTH, HEIGHT * len(pages)), "white")
        for n, part in enumerate(pages):
            image.paste(part, (0, n * HEIGHT))
        out = BytesIO()
        image.save(out, "PNG", optimize=True)
        return out.getvalue(), "image/png"
    from reportlab.pdfgen import canvas
    from reportlab.lib.utils import ImageReader

    out = BytesIO()
    pdf = canvas.Canvas(out, pagesize=(595, 842))
    pdf.setTitle(title)
    for image in pages:
        pdf.drawImage(ImageReader(image), 0, 0, width=595, height=842)
        pdf.showPage()
    pdf.save()
    return out.getvalue(), "application/pdf"


def render_text_document(title, lines):
    pages = []
    image, draw, y = page(title, 1)
    for text in lines:
        for line in wrap(draw, text, 21, WIDTH - 2 * MARGIN):
            if y > HEIGHT - 110:
                pages.append(image)
                image, draw, y = page(title, len(pages) + 1)
            draw_text(draw, (MARGIN, y), line, 21, NAVY)
            y += 33
        y += 8
    pages.append(image)
    return emit(pages, "pdf", title)


def render_invoice(invoice, fmt):
    title = "Order summary · BG-" + str(invoice["id"]).zfill(7)
    pages = []
    image, draw, y = page(title, 1)

    def lines(text, size=20, color=NAVY, width=None):
        nonlocal image, draw, y
        for line in wrap(draw, text, size, width or WIDTH - 2 * MARGIN):
            if y > HEIGHT - 130:
                pages.append(image)
                image, draw, y = page(title, len(pages) + 1)
            draw_text(draw, (MARGIN, y), line, size, color)
            y += size + 11

    def money(value):
        return "BDT " + str(value // 100) + "." + str(value % 100).zfill(2)

    lines("Order date: " + str(invoice["date"])[:19], 18, MUTED)
    lines("Buyer: " + str(invoice["buyer"]))
    lines("Seller: " + str(invoice["seller"]))
    if invoice.get("phone"):
        lines("Phone: " + invoice["phone"], 18)
    if invoice.get("address"):
        lines("Delivery address: " + invoice["address"], 18)
    lines("Payment method: " + str(invoice["payment"]).upper(), 18, ACCENT)
    y += 10
    for number, item in enumerate(invoice["items"], 1):
        needed = (
            80
            + len(wrap(draw, item["product_name"], 21, WIDTH - 2 * MARGIN)) * 32
            + len(wrap(draw, item.get("variant_label", ""), 17, WIDTH - 2 * MARGIN))
            * 28
            + len(wrap(draw, item.get("store_name", ""), 17, WIDTH - 2 * MARGIN)) * 28
        )
        if y + needed > HEIGHT - 130:
            pages.append(image)
            image, draw, y = page(title, len(pages) + 1)
        lines(str(number) + ". " + str(item["product_name"]), 21)
        if item.get("store_name"):
            lines("Store: " + item["store_name"], 17, MUTED)
        if item.get("variant_label"):
            lines("Variant: " + item["variant_label"], 17, MUTED)
        lines(
            "Quantity: "
            + str(item["quantity"])
            + " · Unit price: "
            + money(item["unit_price_paisa"])
            + " · Line amount: "
            + money(item["line_total_paisa"]),
            18,
        )
        if item["status"] == "cancelled":
            lines("CANCELLED — excluded from summary total", 17, "#a32e2e")
        y += 12
        if y < HEIGHT - 130:
            draw.line((MARGIN, y, WIDTH - MARGIN, y), fill="#e0e8e3", width=1)
            y += 14
    if y > HEIGHT - 430:
        pages.append(image)
        image, draw, y = page(title, len(pages) + 1)
    lines(
        "Items subtotal (cancelled lines excluded): " + money(invoice["subtotal"]), 21
    )
    lines("Shipping: " + money(invoice["shipping"]), 21)
    if invoice.get("shipping_note"):
        lines(invoice["shipping_note"], 17, MUTED)
    lines("SUMMARY TOTAL: " + money(invoice["total"]), 25, ACCENT)
    lines(
        "Order summary, not proof of payment or a tax invoice. Check order details for recorded collections and refunds.",
        17,
        MUTED,
    )
    lines(
        "Generated by BongoraBD. Keep this private document for your records.", 17, MUTED
    )
    pages.append(image)
    return emit(pages, fmt, title)
