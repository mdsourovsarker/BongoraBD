"""Shared customer mobile navigation; all destinations are real application routes."""


def icon(path):
    return (
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'
        + path
        + '"/></svg>'
    )


TOGGLE = (
    '<button class="mobile-menu-toggle" type="button" aria-label="Open menu" aria-controls="customer-menu" aria-expanded="false">'
    + icon("M4 6h16M4 12h16M4 18h16")
    + "</button>"
)
MENU = """<dialog id="customer-menu" aria-labelledby="customer-menu-title"><div class="customer-menu-head"><h2 id="customer-menu-title">Explore BongoraBD</h2><button type="button" data-close-menu aria-label="Close menu">×</button></div><nav aria-label="Mobile menu"><a href="/category.html">All categories</a><a href="/products.html">All products</a><a href="/products.html?sort=low">Browse by price</a><a href="/#flash-sale">Flash Sale</a><a href="/wishlist.html" data-mobile-wishlist>Wishlist<span hidden></span></a><a href="/orders.html">My Orders</a><a href="/service-center.html">Help &amp; Support</a><a href="/profile.html" data-mobile-account>My Account</a><a href="/become-seller.html">Become a Seller</a></nav><section class="mobile-languages" aria-label="Language"><p>Language / ভাষা</p><div><button type="button" data-language="en">English</button><button type="button" data-language="bn">বাংলা</button><button type="button" data-language="hi">हिन्दी</button><button type="button" data-language="ar">العربية</button></div></section></dialog>"""
import re

for destination, shape in [
    ("/category.html", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"),
    ("/products.html", "M4 4h16v16H4zM8 9h8M8 14h8"),
    ("/products.html?sort=low", "M12 3v18M17 7H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6"),
    ("/#flash-sale", "m13 2-8 12h6l-1 8 9-13h-6Z"),
    ("/wishlist.html", "M12 21 3 12a5 5 0 0 1 9-6 5 5 0 0 1 9 6Z"),
    ("/orders.html", "M5 3h14v18H5zM8 8h8M8 12h8M8 16h5"),
    ("/service-center.html", "M4 4h16v13H9l-5 4ZM8 9h8M8 13h5"),
    ("/profile.html", "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10"),
    ("/become-seller.html", "M3 10h18l-2-7H5ZM5 10v11h14V10M10 21v-7h4v7"),
]:
    MENU = re.sub(
        '(<a href="' + re.escape(destination) + '"[^>]*>)',
        lambda m: m[1] + icon(shape),
        MENU,
    )
BOTTOM = (
    '<nav class="mobile-bottom" aria-label="Quick navigation">'
    + "".join(
        '<a href="'
        + url
        + '" '
        + attrs
        + ">"
        + icon(shape)
        + "<span>"
        + label
        + "</span></a>"
        for url, label, shape, attrs in [
            ("/", "Home", "m3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9", ""),
            (
                "/category.html",
                "Categories",
                "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
                "",
            ),
            (
                "/wishlist.html",
                "Wishlist",
                "M12 21 3 12a5 5 0 0 1 9-6 5 5 0 0 1 9 6Z",
                "data-mobile-wishlist",
            ),
            (
                "/profile.html",
                "Account",
                "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10",
                "data-mobile-account",
            ),
        ]
    )
    + "</nav>"
)
