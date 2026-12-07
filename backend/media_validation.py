"""Validate and normalize new uploads; existing media is never rewritten."""

import base64, binascii, io, warnings


def validate_image(encoded):
    if not isinstance(encoded, str) or len(encoded) > 1500000:
        raise ValueError("Image too large (max 1 MB)")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise ValueError("Invalid image encoding")
    if not 100 <= len(raw) <= 1000000:
        raise ValueError("Image must be 100 bytes–1 MB")
    try:
        from PIL import Image, ImageOps
    except ImportError:
        raise ValueError("Image validation requires Pillow; install requirements.txt")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw)) as probe:
                fmt = probe.format
                if (
                    fmt not in ("PNG", "JPEG", "WEBP")
                    or getattr(probe, "n_frames", 1) != 1
                ):
                    raise ValueError("Use a static PNG, JPEG or WebP image")
                width, height = probe.size
                if (
                    width < 1
                    or height < 1
                    or max(width, height) > 8192
                    or width * height > 6000000
                ):
                    raise ValueError(
                        "Image dimensions exceed 6 megapixels or 8192 pixels"
                    )
                probe.verify()
            with Image.open(io.BytesIO(raw)) as source:
                source.load()
                image = ImageOps.exif_transpose(source)
                image = image.convert(
                    "RGBA"
                    if image.mode in ("RGBA", "LA") or "transparency" in image.info
                    else "RGB"
                )
                out = io.BytesIO()
                image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
                image.save(out, "WEBP", quality=84, method=4)
                ext = "webp"
        result = out.getvalue()
        if len(result) > 1000000:
            raise ValueError("Decoded image exceeds 1 MB; resize before uploading")
        return result, ext
    except ValueError:
        raise
    except Exception:
        raise ValueError(
            "Invalid or unsafe image; use a valid static PNG, JPEG or WebP"
        )


def variant_name(filename, width):
    import hashlib

    return (
        hashlib.sha256((filename + ":" + str(width)).encode()).hexdigest()[:32]
        + ".webp"
    )


def responsive_variants(raw, filename):
    from PIL import Image

    variants = []
    with Image.open(io.BytesIO(raw)) as image:
        for width in (320, 640, 960):
            if image.width <= width:
                continue
            copy = image.resize(
                (width, max(1, round(image.height * width / image.width))),
                Image.Resampling.LANCZOS,
            )
            out = io.BytesIO()
            copy.save(out, "WEBP", quality=80, method=4)
            variants.append((variant_name(filename, width), out.getvalue()))
    return variants


def create_responsive(directory, filename):
    """Only a newly uploaded image is processed; existing originals are not rewritten."""
    for name, raw in responsive_variants((directory / filename).read_bytes(), filename):
        (directory / name).write_bytes(raw)


def responsive_attributes(tag, directory):
    import re, os

    if "srcset=" in tag:
        return tag
    match = re.search(r'src="/uploads/([a-f0-9]{32}\.(?:jpg|png|webp))"', tag)
    if not match:
        return tag
    name = match[1]
    sources = []
    from PIL import Image

    for width in (320, 640, 960):
        variant = variant_name(name, width)
        if (directory / variant).is_file():
            sources.append("/uploads/" + variant + " " + str(width) + "w")
    if not sources:
        return tag
    # Dimensions are read only for newly normalized files with derived renditions.
    try:
        with Image.open(directory / name) as im:
            width, height = im.size
    except (OSError, ValueError):
        return tag
    sources.append("/uploads/" + name + " " + str(width) + "w")
    cdn = os.environ.get("BONGORA_MEDIA_CDN", "").rstrip("/")
    from urllib.parse import urlsplit

    if cdn and (
        urlsplit(cdn).scheme != "https"
        or not urlsplit(cdn).netloc
        or urlsplit(cdn).query
        or urlsplit(cdn).fragment
    ):
        cdn = ""
    # Only immutable public media URLs are rewritten. Auth/account pages are never cached.
    if cdn:
        tag = tag.replace("/uploads/" + name, cdn + "/uploads/" + name)
        sources = [cdn + v for v in sources]
    attr = (
        ' srcset="'
        + ", ".join(sources)
        + '" sizes="(max-width:760px) 48vw, (max-width:1100px) 25vw, 260px"'
    )
    if 'id="mainPhoto"' in tag:
        attr = attr.replace("48vw", "94vw").replace("260px", "520px")
    return tag[:-1] + attr + ">"
