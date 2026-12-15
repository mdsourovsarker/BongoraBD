#!/usr/bin/env python3
"""BongoraBD development API. Production acceptance is separate."""

import argparse
import base64
import binascii
import re
import getpass
import ipaddress
import hashlib
import hmac
import json
import os
import sys
import secrets
import shutil
import zipfile
import sqlite3
import time
import uuid
import threading
from datetime import datetime, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, quote
from html import escape as esc
from contextlib import closing

ROOT = Path(__file__).resolve().parent.parent
APP_VERSION = "0.22.0"
sys.path.insert(0, str(ROOT / "backend"))
import marketplace_services as services
import admin_mfa
import notifications

FRONTEND = ROOT / "frontend"
IMAGES = ROOT / "backend" / "uploads"
CHATBOT_WIDGET = ROOT / "chatbot" / "frontend" / "widget.js"
PUBLIC_MEDIA_QUOTA_BYTES = 5 * 1024**3
LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES = 4 * 1024**3
LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES = 512 * 1024**2
DB = ROOT / "backend" / "bongora.sqlite3"
COOKIE_NAME = "bongora_session"
SETUP_KEY_FILE = ROOT / "backend" / "admin_setup_key.txt"
SESSION_SECONDS = 7 * 86400
SESSION_BY_ROLE = {
    "customer": 30 * 86400,
    "seller": 7 * 86400,
    "seller_pending": 7 * 86400,
    "admin": 86400,
    "employee": 86400,
    "seller_staff": 86400,
}
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".ico": "image/x-icon",
}
FONT_MARKUP = (
    "<script>try{const t=localStorage.getItem('bongora-theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){console.warn('Theme preference storage is unavailable.',e)}</script>"
    '<link rel="preload" href="/fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>'
    '<link rel="preload" href="/fonts/hind-siliguri-bengali-400-normal.woff2" as="font" type="font/woff2" crossorigin>'
    '<link rel="stylesheet" href="/design-system.css">'
    '<script defer src="/shared-nav.js"></script>'
    '<link rel="stylesheet" href="/experience.css">'
    '<script defer src="/i18n.js"></script>'
    '<script defer src="/theme.js"></script>'
)


def page_assets(route):
    assets = FONT_MARKUP + '<script defer src="/identity-nav.js"></script>'
    if route in (
        "/",
        "/index.html",
        "/products.html",
        "/category.html",
        "/product.html",
        "/cart.html",
        "/orders.html",
        "/wishlist.html",
        "/profile.html",
        "/account-security.html",
        "/service-center.html",
        "/info.html",
        "/signin.html",
        "/signup.html",
        "/store.html",
    ):
        chatbot_api_url = configured_chatbot_url()
        if chatbot_api_url:
            config = json.dumps(
                {
                    "apiUrl": chatbot_api_url,
                    "brandName": "BongoraBD",
                    "primaryColor": "#087e70",
                    "welcomeMessage": "BongoraBD-তে স্বাগতম। কীভাবে সাহায্য করতে পারি?",
                    "defaultRole": "support",
                },
                ensure_ascii=False,
            ).replace("<", "\\u003c")
            assets += (
                "<script>window.ChatbotConfig="
                + config
                + ';</script><script defer src="/chatbot-widget.js"></script>'
            )
    if route in (
        "/admin.html",
        "/seller.html",
        "/finance.html",
        "/business.html",
        "/team.html",
        "/workspace.html",
        "/seo-tools.html",
        "/accounts.html",
        "/campaigns.html",
        "/seller-staff.html",
        "/private-documents.html",
        "/financial-approvals.html",
        "/service-center.html",
        "/admin-support.html",
        "/inquiries.html",
        "/moderation.html",
        "/admin-category-requests.html",
        "/orders.html",
        "/profile.html",
    ):
        assets = '<script defer src="/reauth.js"></script>' + assets
    if route in (
        "/orders.html",
        "/profile.html",
        "/store.html",
        "/business.html",
        "/notifications.html",
        "/service-center.html",
        "/chat.html",
        "/admin-support.html",
        "/inquiries.html",
        "/moderation.html",
        "/admin.html",
        "/seller.html",
        "/finance.html",
        "/team.html",
        "/seller-staff.html",
        "/store-requests.html",
    ):
        assets += '<script defer src="/ui-core.js"></script>'
    if route in (
        "/admin.html",
        "/seller.html",
        "/finance.html",
        "/team.html",
        "/seller-staff.html",
    ):
        assets += '<script defer src="/operations.js"></script>'
    if route in (
        "/",
        "/index.html",
        "/category.html",
        "/products.html",
        "/product.html",
        "/store.html",
        "/profile.html",
    ):
        assets += '<script defer src="/wishlist-product.js"></script>'
    if route in (
        "/",
        "/index.html",
        "/products.html",
        "/category.html",
        "/product.html",
        "/cart.html",
        "/account-security.html",
    ):
        assets += '<script defer src="/marketing.js"></script>'
    if route in ("/category.html", "/products.html"):
        assets += '<script defer src="/catalogue.js"></script>'
    if route == "/advanced-product.html":
        assets += '<script defer src="/seller-seo.js"></script>'
    if route == "/workspace.html":
        assets += '<script defer src="/seo-template.js"></script>'
    if route in ("/seller.html", "/business.html"):
        assets += '<script defer src="/store-settings.js"></script>'
    if route in (
        "/admin.html",
        "/seller.html",
        "/workspace.html",
        "/finance.html",
        "/business.html",
        "/admin-support.html",
        "/moderation.html",
        "/admin-category-requests.html",
        "/advanced-product.html",
    ):
        assets += '<script defer src="/workspace-ui.js"></script>'
    return assets


def configured_public_url():
    value = os.environ.get("BONGORA_PUBLIC_URL", "").rstrip("/")
    if value:
        parsed = urlsplit(value)
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.path
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError(
                "BONGORA_PUBLIC_URL must be an HTTPS origin, e.g. https://shop.example.com"
            )
    return value


def configured_chatbot_url():
    value = os.environ.get("BONGORA_CHATBOT_API_URL", "").strip().rstrip("/")
    if not value:
        return ""
    parsed = urlsplit(value)
    if (
        not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.path
        or parsed.query
        or parsed.fragment
        or "?" in value
        or "#" in value
    ):
        raise ValueError(
            "BONGORA_CHATBOT_API_URL must be an API origin without a path, query, or credentials"
        )
    try:
        parsed.port
    except ValueError as error:
        raise ValueError("BONGORA_CHATBOT_API_URL contains an invalid port") from error
    if parsed.scheme == "https":
        return value
    try:
        is_loopback = parsed.scheme == "http" and ipaddress.ip_address(
            parsed.hostname
        ).is_loopback
    except ValueError:
        is_loopback = parsed.scheme == "http" and parsed.hostname.lower() == "localhost"
    if is_loopback and configured_public_url():
        raise ValueError(
            "BONGORA_CHATBOT_API_URL must use HTTPS when BONGORA_PUBLIC_URL is configured"
        )
    if not is_loopback:
        raise ValueError(
            "BONGORA_CHATBOT_API_URL must use HTTPS except for a loopback development host"
        )
    return value


class ClosingConnection(sqlite3.Connection):
    def __exit__(self, *args):
        try:
            return super().__exit__(*args)
        finally:
            self.close()


def connect():
    conn = sqlite3.connect(DB, timeout=10, factory=ClosingConnection)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_db():
    with connect() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY, fullname TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS seller_applications (
            id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            shop TEXT NOT NULL, phone TEXT NOT NULL, category TEXT NOT NULL,
            about TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
              CHECK(status IN ('pending','approved','rejected')),
            submitted_at TEXT NOT NULL, reviewed_at TEXT,
            UNIQUE(user_id)
        );
        CREATE TABLE IF NOT EXISTS audit_events (
            id INTEGER PRIMARY KEY, event TEXT NOT NULL, actor TEXT NOT NULL,
            target_id INTEGER NOT NULL, created_at TEXT NOT NULL
        );
        """)
        cols = {row[1] for row in db.execute("PRAGMA table_info(users)")}
        if "role" not in cols:
            db.execute(
                "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'"
            )
        db.execute("""CREATE TABLE IF NOT EXISTS stores (
          id INTEGER PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users(id),
          name TEXT NOT NULL, category TEXT NOT NULL, about TEXT NOT NULL,
          created_at TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
            name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
            price_paisa INTEGER NOT NULL CHECK(price_paisa > 0),
            stock INTEGER NOT NULL CHECK(stock >= 0),
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
            created_at TEXT NOT NULL, reviewed_at TEXT
        )""")
        cols = {row[1] for row in db.execute("PRAGMA table_info(products)")}
        if "image_name" not in cols:
            db.execute("ALTER TABLE products ADD COLUMN image_name TEXT")
        cols = {row[1] for row in db.execute("PRAGMA table_info(products)")}
        if "rejection_reason" not in cols:
            db.execute("ALTER TABLE products ADD COLUMN rejection_reason TEXT")
        # Backward-compatible description migration: existing details remain untouched.
        if "short_description" not in {
            r[1] for r in db.execute("PRAGMA table_info(products)")
        }:
            db.execute(
                "ALTER TABLE products ADD COLUMN short_description TEXT NOT NULL DEFAULT ''"
            )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_products_status ON products(status,id)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id,id)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_products_category ON products(status,category,id)"
        )
        db.execute("""CREATE TABLE IF NOT EXISTS customer_interests (
            user_id INTEGER NOT NULL REFERENCES users(id), category TEXT NOT NULL,
            score INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
            PRIMARY KEY(user_id,category))""")
        db.execute(
            """CREATE TABLE IF NOT EXISTS customer_preferences (
            user_id INTEGER PRIMARY KEY REFERENCES users(id), enabled INTEGER NOT NULL DEFAULT 0)"""
        )
        db.execute("""CREATE TABLE IF NOT EXISTS customer_searches (
            id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            term TEXT NOT NULL, created_at TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS website_settings (
            setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
            customer_name TEXT NOT NULL, phone TEXT NOT NULL, delivery_address TEXT NOT NULL,
            payment_method TEXT NOT NULL CHECK(payment_method='cod'),
            total_paisa INTEGER NOT NULL CHECK(total_paisa>=0),
            status TEXT NOT NULL DEFAULT 'placed', created_at TEXT NOT NULL
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS order_request_keys (
            customer_id INTEGER NOT NULL REFERENCES users(id),
            request_key TEXT NOT NULL,
            order_id INTEGER NOT NULL REFERENCES orders(id),
            created_at TEXT NOT NULL,
            PRIMARY KEY(customer_id,request_key)
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS order_status_history (
            id INTEGER PRIMARY KEY,
            order_item_id INTEGER NOT NULL REFERENCES order_items(id),
            actor_id INTEGER NOT NULL REFERENCES users(id),
            old_status TEXT,
            new_status TEXT NOT NULL,
            created_at TEXT NOT NULL
        )""")
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_order_history_item ON order_status_history(order_item_id,id)"
        )
        db.execute("""CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            store_id INTEGER NOT NULL REFERENCES stores(id),
            product_name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0),
            unit_price_paisa INTEGER NOT NULL CHECK(unit_price_paisa>0),
            line_total_paisa INTEGER NOT NULL CHECK(line_total_paisa>=0),
            status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed','processing','shipped','delivered','cancelled'))
        )""")
        for col, definition in [
            ("shipping_paisa", "INTEGER NOT NULL DEFAULT 0"),
            ("subtotal_paisa", "INTEGER NOT NULL DEFAULT 0"),
            ("delivery_zone", "TEXT NOT NULL DEFAULT 'outside'"),
        ]:
            if col not in {r[1] for r in db.execute("PRAGMA table_info(orders)")}:
                db.execute(f"ALTER TABLE orders ADD COLUMN {col} {definition}")
        db.execute("""CREATE TABLE IF NOT EXISTS customer_profiles (
            user_id INTEGER PRIMARY KEY REFERENCES users(id), phone TEXT NOT NULL DEFAULT '',
            delivery_address TEXT NOT NULL DEFAULT '', delivery_zone TEXT NOT NULL DEFAULT 'outside',
            updated_at TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS conversations (
            id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
            store_id INTEGER REFERENCES stores(id), kind TEXT NOT NULL CHECK(kind IN ('seller','support')),
            created_at TEXT NOT NULL, UNIQUE(customer_id,store_id,kind))""")
        db.execute("""CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
            sender_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
            created_at TEXT NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS wishlists (
            user_id INTEGER NOT NULL REFERENCES users(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            created_at TEXT NOT NULL,
            PRIMARY KEY(user_id,product_id))""")
        db.execute("""CREATE TABLE IF NOT EXISTS marketplace_categories (
            id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
            description TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '◈',
            position INTEGER NOT NULL DEFAULT 100, visible INTEGER NOT NULL DEFAULT 1
            CHECK(visible IN (0,1)), created_at TEXT NOT NULL)""")
        for col, definition in [
            ("image_name", "TEXT NOT NULL DEFAULT ''"),
            ("parent_id", "INTEGER"),
        ]:
            if col not in {
                r[1] for r in db.execute("PRAGMA table_info(marketplace_categories)")
            }:
                db.execute(
                    f"ALTER TABLE marketplace_categories ADD COLUMN {col} {definition}"
                )
        db.execute("""CREATE TABLE IF NOT EXISTS seller_category_requests (
            id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES users(id),
            parent_id INTEGER NOT NULL REFERENCES marketplace_categories(id),
            name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL, reviewed_at TEXT)""")
        default_categories = {
            "Fashion & Clothing": [
                "Men’s Fashion",
                "Women’s Fashion",
                "Kids’ Fashion",
                "Shoes & Bags",
            ],
            "Electronics": [
                "Mobile Phones",
                "Computers & Laptops",
                "Electronic Accessories",
            ],
            "Home & Living": ["Furniture", "Home Decor", "Kitchen & Dining"],
            "Beauty & Personal Care": ["Skincare", "Haircare", "Makeup"],
            "Groceries": ["Food & Beverages", "Daily Essentials"],
            "Sports & Outdoors": ["Sports Equipment", "Fitness Accessories"],
            "Books & Stationery": ["Books", "Office Supplies"],
            "Baby & Kids": ["Baby Care", "Toys & Games"],
            "Automotive": ["Car Accessories", "Motorcycle Accessories"],
            "Health & Wellness": ["Personal Care", "Wellness Accessories"],
            "Jewelry & Accessories": ["Jewelry", "Watches"],
            "Pet Supplies": ["Pet Food", "Pet Accessories"],
        }
        for pos, (main, children) in enumerate(default_categories.items(), 1):
            db.execute(
                "INSERT OR IGNORE INTO marketplace_categories(name,description,icon,position,visible,created_at,parent_id) VALUES (?,?,?,?,?,?,NULL)",
                (main, "", "◈", pos * 10, 1, now()),
            )
            parent = db.execute(
                "SELECT id FROM marketplace_categories WHERE name=? COLLATE NOCASE",
                (main,),
            ).fetchone()
            if parent:
                for subpos, child in enumerate(children, 1):
                    db.execute(
                        "INSERT OR IGNORE INTO marketplace_categories(name,description,icon,position,visible,created_at,parent_id) VALUES (?,?,?,?,?,?,?)",
                        (child, "", "◈", subpos * 10, 1, now(), parent["id"]),
                    )
        db.execute(
            """CREATE TABLE IF NOT EXISTS homepage_banners (
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
            image_name TEXT NOT NULL DEFAULT '', button_label TEXT NOT NULL DEFAULT 'Shop now',
            button_url TEXT NOT NULL DEFAULT '/products.html', position INTEGER NOT NULL DEFAULT 100,
            visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0,1)),created_at TEXT NOT NULL)"""
        )
        db.execute("""CREATE TABLE IF NOT EXISTS product_images (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
            image_name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
            is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
            created_at TEXT NOT NULL)""")
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_product_images ON product_images(product_id,position,id)"
        )
        db.execute("""CREATE TABLE IF NOT EXISTS product_variants (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
            sku TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '',
            model TEXT NOT NULL DEFAULT '', price_paisa INTEGER NOT NULL CHECK(price_paisa>0),
            stock INTEGER NOT NULL CHECK(stock>=0), active INTEGER NOT NULL DEFAULT 1,
            UNIQUE(product_id,sku))""")
        if "variant_id" not in {
            r[1] for r in db.execute("PRAGMA table_info(order_items)")
        }:
            db.execute(
                "ALTER TABLE order_items ADD COLUMN variant_id INTEGER REFERENCES product_variants(id)"
            )
        if "variant_label" not in {
            r[1] for r in db.execute("PRAGMA table_info(order_items)")
        }:
            db.execute(
                "ALTER TABLE order_items ADD COLUMN variant_label TEXT NOT NULL DEFAULT ''"
            )
        # Existing product images are migrated once, without touching the original uploads.
        db.execute(
            """INSERT INTO product_images(product_id,image_name,position,is_primary,created_at)
            SELECT p.id,p.image_name,0,1,p.created_at FROM products p
            WHERE p.image_name IS NOT NULL AND p.image_name!=''
            AND NOT EXISTS(SELECT 1 FROM product_images i WHERE i.product_id=p.id)"""
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_wishlist_product ON wishlists(product_id)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_wishlist_user_date ON wishlists(user_id,created_at DESC,product_id DESC)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id,expires_at)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_chat_messages ON chat_messages(conversation_id,id)"
        )
        db.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_support_conversation ON conversations(customer_id,kind) WHERE kind='support'"
        )
        for col, definition in [
            ("courier_name", "TEXT NOT NULL DEFAULT ''"),
            ("tracking_number", "TEXT NOT NULL DEFAULT ''"),
        ]:
            if col not in {r[1] for r in db.execute("PRAGMA table_info(order_items)")}:
                db.execute(f"ALTER TABLE order_items ADD COLUMN {col} {definition}")
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id,id)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id,id)"
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_items_store ON order_items(store_id,id)"
        )
        # Preserve approvals performed through the v0.4 local CLI before roles existed.
        db.execute("""UPDATE users SET role='seller' WHERE role='customer' AND id IN
            (SELECT user_id FROM seller_applications WHERE status='approved')""")
        db.execute(
            """INSERT OR IGNORE INTO stores(user_id,name,category,about,created_at)
            SELECT user_id,shop,category,about,submitted_at FROM seller_applications
            WHERE status='approved'"""
        )
        import product_codes

        product_codes.init_schema(db)
        services.init_schema(db)
        import workspace_services

        workspace_services.init_schema(db)
        import discovery

        discovery.init_schema(db)
        import experience

        experience.init_schema(db)
        import business

        business.init_schema(db)
        admin_mfa.init_schema(db)
        notifications.init_schema(db)
        import coupons

        coupons.init_schema(db)
        cols = {r[1] for r in db.execute("PRAGMA table_info(orders)")}
        if "discount_paisa" not in cols:
            db.execute(
                "ALTER TABLE orders ADD COLUMN discount_paisa INTEGER NOT NULL DEFAULT 0"
            )
        if "coupon_code" not in cols:
            db.execute(
                "ALTER TABLE orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT ''"
            )
        import store_governance, team

        store_governance.init_schema(db)
        team.init_schema(db)
        import account_security

        account_security.init_schema(db)
        import account_recovery

        account_recovery.init_schema(db)
        import editorial_links

        editorial_links.init_schema(db)
        import technical_seo

        technical_seo.init_schema(db)
        import growth_tools

        growth_tools.init_schema(db)
        import financial_approvals

        financial_approvals.init_schema(db)
        import campaigns

        campaigns.init_schema(db)
        import seller_staff

        seller_staff.init_schema(db)
        import bulk_products

        bulk_products.init_schema(db)
        import private_files

        private_files.init_schema(db)
        import storage_usage

        storage_usage.init_schema(db)
        import marketing_local

        marketing_local.init_schema(db)
        import security_center

        security_center.init_schema(db)
        import account_control

        account_control.init_schema(db)
        cols = {r[1] for r in db.execute("PRAGMA table_info(order_request_keys)")}
        if "payload_hash" not in cols:
            db.execute(
                "ALTER TABLE order_request_keys ADD COLUMN payload_hash TEXT NOT NULL DEFAULT ''"
            )
        db.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
        )
        db.execute(
            "INSERT OR IGNORE INTO schema_migrations VALUES('011_checkout_workspace',?)",
            (now(),),
        )
        db.execute(
            "INSERT OR IGNORE INTO schema_migrations VALUES('012_experience',?)",
            (now(),),
        )


def prepare_admin_setup():
    """Create a secret for localhost-only one-time admin setup, if needed."""
    with connect() as db:
        exists = db.execute("SELECT 1 FROM users WHERE role='admin' LIMIT 1").fetchone()
    if exists:
        # Existing setup keys are preserved; setup endpoints deny reuse once an admin exists.
        return False
    if not SETUP_KEY_FILE.exists():
        # No preconfigured admin password. The setup secret stays on the owner's computer.
        SETUP_KEY_FILE.write_text(secrets.token_urlsafe(32), encoding="utf-8")
        try:
            os.chmod(SETUP_KEY_FILE, 0o600)
        except OSError:
            pass
    return True


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def csv_cell(value):
    # Quoting CSV alone does not stop spreadsheet formula execution.
    if isinstance(value, str) and value.lstrip(" \t\r\n").startswith(
        ("=", "+", "-", "@")
    ):
        return "'" + value
    return value


def make_password(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)
    return "pbkdf2_sha256$600000$" + salt.hex() + "$" + digest.hex()


def verify_password(password, stored):
    try:
        method, rounds, salt, digest = stored.split("$")
        if (
            method != "pbkdf2_sha256"
            or not 1 <= int(rounds) <= 2_000_000
            or len(salt) != 32
            or len(digest) != 64
        ):
            return False
        calc = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt), int(rounds)
        )
        valid = hmac.compare_digest(calc, bytes.fromhex(digest))
        if not valid and int(rounds) < 600_000:
            hashlib.pbkdf2_hmac(
                "sha256", password.encode(), b"\x00" * 16, 600_000 - int(rounds)
            )
        return valid
    except (ValueError, TypeError, AttributeError, OverflowError):
        return False


CATEGORY_ASSETS = {
    "Fashion & Clothing": "fashion",
    "Electronics": "electronics",
    "Home & Living": "home",
    "Beauty & Personal Care": "beauty",
    "Groceries": "groceries",
    "Sports & Outdoors": "sports",
    "Books & Stationery": "books",
    "Baby & Kids": "baby",
    "Automotive": "automotive",
    "Health & Wellness": "health",
    "Jewelry & Accessories": "jewelry",
    "Pet Supplies": "pets",
}


def category_card_html(c):
    name = c["name"]
    image = c.get("image_name", "")
    src = (
        "/uploads/" + quote(image)
        if image
        else "/assets/categories/" + CATEGORY_ASSETS.get(name, "general") + ".webp"
    )
    return (
        '<a class="category-card" href="/category.html?cat='
        + quote(name)
        + '"><div class="category-media"><img src="'
        + src
        + '" alt="'
        + esc(name, quote=True)
        + '" width="320" height="240" loading="lazy" decoding="async"></div><span class="category-name">'
        + esc(name)
        + '</span><span class="category-arrow" aria-hidden="true">↗</span></a>'
    )


CUSTOMER_NAV = '<header class="b-nav"><div class="b-nav-main"><a class="b-logo" href="/" aria-label="BongoraBD home">bongorabd<span>.</span></a><form class="b-search" id="searchForm" action="/products.html" role="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input id="searchInput" name="q" type="search" placeholder="আপনার পছন্দের পণ্য খুঁজুন…" aria-label="Search products"><button type="submit">খুঁজুন</button></form><nav class="navright" aria-label="Account"><details class="language-picker"><summary aria-label="Change language"><span aria-hidden="true">◎</span> <span data-current-language>English</span> <span aria-hidden="true">⌄</span></summary><div class="language-menu"><button type="button" data-language="en">English</button><button type="button" data-language="bn">বাংলা</button><button type="button" data-language="hi">हिन्दी</button><button type="button" data-language="ar">العربية</button></div></details><a class="b-tool" href="/wishlist.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6L12 21l8.8-8.8a5.4 5.4 0 0 0 0-7.6Z"/></svg><span>Wishlist</span></a><a class="b-tool" id="cartBtn" href="/cart.html" aria-label="Shopping cart"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/></svg><span>Cart</span><span id="cartCount" class="badge" data-cart-count>0</span></a><details class="b-account"><summary><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg><span>Account</span><span class="b-chevron" aria-hidden="true">⌄</span></summary><div class="b-account-menu"><p>Welcome to BongoraBD</p><a data-guest-nav href="/signin.html">Sign In</a><a data-guest-nav href="/signup.html">Create account</a><a data-guest-nav href="/admin-login.html">Admin Sign In</a><a data-customer-nav hidden href="/profile.html">My Profile</a><a data-customer-nav hidden href="/orders.html">My Orders</a><a href="/service-center.html">Support Center <span data-unread-count hidden></span></a><button data-signout hidden type="button">Sign Out</button></div></details></nav></div><div class="b-nav-border"><nav class="b-nav-links" aria-label="Marketplace"><a class="b-categories" href="/category.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>সব ক্যাটাগরি</span><span aria-hidden="true">⌄</span></a><a href="/">Home</a><a href="/products.html">All products</a><a class="b-flash" href="/#flash-sale"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m13 2-9 12h7l-1 8 10-13h-8l1-7Z"/></svg>Flash Sale</a><a href="/orders.html" data-customer-nav hidden>My Orders</a><a href="/service-center.html">Help &amp; Support</a><a class="b-seller" href="/become-seller.html">Become a Seller <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a></nav></div></header>'
CUSTOMER_NAV = CUSTOMER_NAV.replace(
    '<a data-guest-nav href="/admin-login.html">Admin Sign In</a>', ""
)

CUSTOMER_FOOTER = (
    '<footer class="site-footer"><div class="footer-grid">'
    '<section><a class="b-logo" href="/">bongorabd<span>.</span></a>'
    '<p data-i18n="footerIntro">A marketplace for everyday discoveries.</p>'
    '<span class="footer-cod" data-i18n="cod">Cash on Delivery</span></section>'
    '<section><h3 data-i18n="customerCare">Customer Care</h3>'
    '<a href="/service-center.html" data-i18n="support">Support Center</a>'
    '<a href="/info.html?topic=buy" data-i18n="howToBuy">How to buy</a>'
    '<a href="/info.html?topic=faq" data-i18n="faq">Frequently Asked Questions</a>'
    '<a href="/info.html?topic=shipping" data-i18n="shippingPolicy">Shipping Policy</a>'
    '<a href="/info.html?topic=returns" data-i18n="returns">Returns & Refunds</a>'
    '<a href="/orders.html" data-customer-nav hidden data-i18n="orders">My Orders</a></section>'
    '<section><h3 data-i18n="about">About BongoraBD</h3>'
    '<a href="/journal.html">Journal &amp; guides</a>'
    '<a href="/info.html?topic=about" data-i18n="about">About BongoraBD</a>'
    '<a href="/info.html?topic=privacy" data-i18n="privacy">Privacy & Data</a>'
    '<a href="/info.html?topic=terms" data-i18n="terms">Terms & Policies</a>'
    '<a href="/become-seller.html" data-i18n="becomeSeller">Become a Seller</a></section>'
    '<section><h3 data-i18n="stayConnected">Stay connected</h3>'
    '<a href="/service-center.html" data-i18n="contact">Contact support</a>'
    '<a href="https://www.instagram.com/sourov.sarker.9028" target="_blank" rel="noopener noreferrer">Instagram</a>'
    '<a href="https://www.facebook.com/sourov.sarker.9028" target="_blank" rel="noopener noreferrer">Facebook</a>'
    '<a href="/profile.html" data-role-account data-i18n="account">My Account</a>'
    '<p data-i18n="paymentNotice">Only Cash on Delivery is currently available.</p></section>'
    '</div><section class="footer-preview-note" id="newsletter-preview" '
    'aria-labelledby="newsletter-preview-title">'
    '<h3 id="newsletter-preview-title" data-i18n="newsletterPreviewTitle">Newsletter preview</h3>'
    '<p data-i18n="newsletterPreviewDisclosure">Newsletter signup is currently in preview mode; no emails are collected, stored, or sent.</p>'
    '<p data-i18n="newsletterPreviewRetention">Retention period: 0 days (no data stored).</p>'
    '</section><div class="footer-bottom"><span>© BongoraBD</span>'
    '<span data-i18n="footerTrust">Discover thoughtfully. Shop with confidence.</span>'
    '</div></footer>'
)


def category_navigation():
    with connect() as db:
        rows = [
            dict(r)
            for r in db.execute(
                "SELECT id,name,parent_id,visible FROM marketplace_categories ORDER BY position,name"
            )
        ]
        config = db.execute(
            "SELECT setting_value FROM website_settings WHERE setting_key='hidden_categories'"
        ).fetchone()
    hidden = {
        v.strip().casefold()
        for v in (config[0] if config else "").split(",")
        if v.strip()
    }
    allowed = {
        r["id"] for r in rows if r["visible"] and r["name"].casefold() not in hidden
    }
    while True:
        blocked = {
            r["id"]
            for r in rows
            if r["id"] in allowed and r["parent_id"] and r["parent_id"] not in allowed
        }
        if not blocked:
            break
        allowed -= blocked

    def entry(r):
        return (
            '<a href="/category.html?cat='
            + quote(r["name"])
            + '">'
            + esc(r["name"])
            + "</a>"
        )

    groups = []
    for root in rows:
        if root["id"] not in allowed or root["parent_id"]:
            continue
        descendants = []
        parents = {root["id"]}
        while True:
            children = [
                r
                for r in rows
                if r["id"] in allowed
                and r["parent_id"] in parents
                and r["id"] not in parents
            ]
            if not children:
                break
            descendants.extend(children)
            parents.update(r["id"] for r in children)
        groups.append(
            "<section>"
            + entry(root)
            + "<div>"
            + "".join(entry(c) for c in descendants)
            + "</div></section>"
        )
    return (
        '<details class="category-dropdown"><summary class="b-categories"><span aria-hidden="true">▦</span><span data-i18n="allCategories">All categories</span><span aria-hidden="true">⌄</span></summary><div class="category-dropdown-panel"><a class="category-browse-all" href="/category.html" data-i18n="allCategories">All categories</a><div class="category-dropdown-grid">'
        + ("".join(groups) or "<p>No categories available.</p>")
        + "</div></div></details>"
    )


def decorate_page(page, route):
    customer = route.startswith("/journal/") or route in (
        "/journal.html",
        "/",
        "/index.html",
        "/category.html",
        "/products.html",
        "/product.html",
        "/cart.html",
        "/orders.html",
        "/wishlist.html",
        "/profile.html",
        "/chat.html",
        "/account-security.html",
        "/service-center.html",
        "/info.html",
        "/finance.html",
        "/signin.html",
        "/signup.html",
        "/become-seller.html",
        "/seller-signin.html",
        "/store.html",
        "/business.html",
        "/notifications.html",
        "/seller-pending.html",
    )
    if "/polish.css" not in page:
        page = page.replace(
            "</head>", '<link rel="stylesheet" href="/polish.css"></head>', 1
        )
    page = page.replace(
        "</head>", '<link rel="stylesheet" href="/discovery.css"></head>', 1
    )
    if "/theme.css" not in page:
        page = page.replace(
            "</head>", '<link rel="stylesheet" href="/theme.css"></head>', 1
        )
    if route in (
        "/admin-support.html",
        "/moderation.html",
        "/admin-category-requests.html",
    ):
        page = re.sub(
            r"(<body\b[^>]*>)",
            lambda m: m[0]
            + '<header class="utility-header"><a class="logo" href="/admin.html">BongoraBD.</a><nav aria-label="Administration"><a href="/admin.html">Dashboard</a><a href="/admin-support.html">Users</a><a href="/moderation.html">Reviews</a><a href="/admin-category-requests.html">Categories</a><a href="/finance.html">Finance</a><a href="/service-center.html">Support</a></nav></header>',
            page,
            count=1,
            flags=re.I,
        )
        page = page.replace("<body", '<body class="utility-page"', 1)
        page = re.sub(
            r'<header(?! class="utility-header")[^>]*>.*?</header>',
            "",
            page,
            flags=re.S | re.I,
        )
    if route in (
        "/signin.html",
        "/signup.html",
        "/seller-signin.html",
        "/become-seller.html",
        "/admin-login.html",
    ):
        page = page.replace("<body", '<body class="auth-compact"', 1)
        page = re.sub(r'<div class="note">.*?</div>', "", page, flags=re.S)
    if customer:
        category_menu = category_navigation()
        nav = re.sub(
            r'<a class="b-categories".*?</a>',
            lambda m: category_menu,
            CUSTOMER_NAV,
            count=1,
            flags=re.S,
        )
        if re.search(r"<header\b", page, flags=re.I):
            page = re.sub(
                r"<header\b[^>]*>.*?</header>",
                lambda m: nav,
                page,
                count=1,
                flags=re.S | re.I,
            )
        else:
            page = re.sub(
                r"(<body\b[^>]*>)", lambda m: m[0] + nav, page, count=1, flags=re.I
            )
        page = re.sub(
            r'<script[^>]*src=["\']/account-nav.js["\'][^>]*></script>', "", page
        )
        page = page.replace(
            "</head>", '<script defer src="/account-nav.js"></script></head>', 1
        )
        page = re.sub(r"<footer\b[^>]*>.*?</footer>", "", page, flags=re.S | re.I)
        import mobile_markup

        page = page.replace(
            '<div class="b-nav-main">',
            '<div class="b-nav-main">' + mobile_markup.TOGGLE,
            1,
        )
        mobile_menu = re.sub(
            r'<a href="/category.html"[^>]*>.*?</a>',
            lambda m: category_menu.replace(
                "category-dropdown", "mobile-category-dropdown"
            ),
            mobile_markup.MENU,
            count=1,
            flags=re.S,
        )
        page = page.replace(
            "</body>",
            CUSTOMER_FOOTER
            + mobile_menu
            + mobile_markup.BOTTOM
            + '<script defer src="/mobile-nav.js"></script></body>',
            1,
        )
    import discovery

    ids = set(int(x) for x in re.findall(r"/product\.html\?id=(\d+)", page))
    if ids:
        with connect() as db:
            rows = db.execute(
                "SELECT p.id,p.name,d.slug FROM products p LEFT JOIN discovery_products d ON d.product_id=p.id WHERE p.id IN ("
                + ",".join("?" for _ in ids)
                + ")",
                list(ids),
            ).fetchall()
            links = {
                r["id"]: "/p/"
                + str(r["id"])
                + "/"
                + quote(r["slug"] or discovery.slugify(r["name"]), safe="")
                for r in rows
            }
        page = re.sub(
            r"(/product\.html\?id=)(\d+)", lambda m: links.get(int(m[2]), m[0]), page
        )
    from media_validation import responsive_attributes

    page = re.sub(r"<img\b[^>]*>", lambda m: responsive_attributes(m[0], IMAGES), page)
    return page


def seo_static(page, filename, base):
    private = filename != "index.html"
    titles = {
        "index.html": "BongoraBD — বাংলাদেশের অনলাইন মার্কেটপ্লেস",
        "signin.html": "Customer Sign In | BongoraBD",
        "signup.html": "Customer Sign Up | BongoraBD",
        "become-seller.html": "Become a Seller | BongoraBD",
        "seller-signin.html": "Seller Sign In | BongoraBD",
        "admin.html": "Admin Dashboard | BongoraBD",
        "seller.html": "Seller Dashboard | BongoraBD",
        "customer.html": "Customer Dashboard | BongoraBD",
        "admin-login.html": "Admin Sign In | BongoraBD",
        "admin-setup.html": "First-Time Admin Setup | BongoraBD",
        "profile.html": "My Profile | BongoraBD",
        "service-center.html": "Support Inbox | BongoraBD",
        "inquiries.html": "Chatbot Inquiries | BongoraBD",
        "chat.html": "Messages | BongoraBD",
        "finance.html": "Financial Management | BongoraBD",
        "workspace.html": "SEO & Marketing | BongoraBD",
    }
    title = titles.get(filename, "BongoraBD")
    page = re.sub(
        r"<title>.*?</title>",
        "<title>" + esc(title) + "</title>",
        page,
        count=1,
        flags=re.I | re.S,
    )
    desc = (
        "BongoraBD-তে পণ্য ও উদ্যোক্তাদের দোকান খুঁজুন।"
        if not private
        else "BongoraBD অ্যাকাউন্ট ও ব্যবসায়িক সেবা।"
    )
    meta = (
        '<meta name="description" content="'
        + esc(desc, quote=True)
        + '"><meta name="robots" content="'
        + ("noindex,nofollow" if private else "index,follow")
        + '">'
    )
    if filename == "index.html":
        page = re.sub(
            r'<meta\b(?=[^>]*\bname=["\']description["\'])[^>]*>',
            "",
            page,
            flags=re.I,
        )
    if not private:
        canonical = base + "/"
        meta += (
            '<link rel="canonical" href="'
            + esc(canonical, quote=True)
            + '"><meta property="og:type" content="website">'
            + '<meta property="og:site_name" content="BongoraBD">'
            + '<meta property="og:locale" content="bn_BD">'
            + '<meta property="og:url" content="'
            + esc(canonical, quote=True)
            + '"><meta property="og:title" content="'
            + esc(title, quote=True)
            + '"><meta property="og:description" content="'
            + esc(desc, quote=True)
            + '"><meta name="twitter:card" content="summary">'
            + '<meta name="twitter:title" content="'
            + esc(title, quote=True)
            + '"><meta name="twitter:description" content="'
            + esc(desc, quote=True)
            + '">'
        )
    page = re.sub(
        r"(<head\b[^>]*>)",
        lambda m: m[0] + page_assets("/" + filename),
        page,
        count=1,
        flags=re.I,
    )
    return page.replace("</head>", meta + "</head>", 1)


class BoundedHTTPServer(ThreadingHTTPServer):
    """Limited worker count; bind only to loopback behind a trusted reverse proxy."""

    daemon_threads = True
    request_queue_size = 64

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.worker_slots = threading.BoundedSemaphore(24)

    def process_request(self, request, client_address):
        request.settimeout(20)
        if not self.worker_slots.acquire(blocking=False):
            try:
                request.sendall(
                    b"HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\nRetry-After: 2\r\n\r\n"
                )
            finally:
                self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.worker_slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.worker_slots.release()


class Handler(BaseHTTPRequestHandler):
    server_version = "BongoraLocal/" + APP_VERSION

    def secure_html(self, text):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
            selected = (
                cookies["bongora_lang"].value if "bongora_lang" in cookies else "en"
            )
        except Exception:
            selected = "en"
        if selected in ("bn", "hi", "ar") and "BONGORA_SELECTED_LOCALE" not in text:
            import locale_text

            dictionary = locale_text.catalog()[0][selected]
            payload = json.dumps(
                {"lang": selected, "dictionary": dictionary}, ensure_ascii=False
            ).replace("<", "\\u003c")
            text = text.replace(
                "</head>",
                "<script>window.BONGORA_SELECTED_LOCALE="
                + payload
                + ";</script></head>",
                1,
            )
        if not getattr(self, "_csp_nonce", None):
            self._csp_nonce = secrets.token_urlsafe(24)
        return re.sub(
            r"<script\b", '<script nonce="' + self._csp_nonce + '"', text, flags=re.I
        )

    def end_headers(self):
        nonce = getattr(self, "_csp_nonce", None) or secrets.token_urlsafe(24)
        chatbot_api_url = configured_chatbot_url()
        chatbot_origin = ""
        if chatbot_api_url:
            parsed_chatbot_url = urlsplit(chatbot_api_url)
            chatbot_origin = (
                " " + parsed_chatbot_url.scheme + "://" + parsed_chatbot_url.netloc
            )
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self' 'nonce-"
            + nonce
            + "'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'"
            + chatbot_origin
            + "; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        )
        self.send_header(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        if (configured_public_url() or "").startswith("https://"):
            self.send_header("Strict-Transport-Security", "max-age=86400")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        if self.path.startswith("/api/"):
            self.send_header("X-Robots-Tag", "noindex, nofollow")
        super().end_headers()
        if getattr(self, "_head_response", False):
            import io

            self.wfile = io.BytesIO()

    def handle_one_request(self):
        self._last_status = None
        self._verified_actor_id = None
        self._seller_staff_scope = False
        try:
            return super().handle_one_request()
        finally:
            status = getattr(self, "_last_status", None)
            route = urlsplit(getattr(self, "path", "")).path
            if (
                status in (401, 403)
                and route.startswith("/api/")
                and route
                not in ("/api/signin", "/api/seller-signin", "/api/admin-signin")
            ):
                try:
                    import security_center

                    with connect() as db:
                        security_center.auth_failure(
                            db,
                            self,
                            (
                                {"id": self._verified_actor_id}
                                if self._verified_actor_id
                                else None
                            ),
                            "access_denied:"
                            + str(status)
                            + ":"
                            + getattr(self, "command", "")
                            + ":"
                            + re.sub(r"[^a-zA-Z0-9/_-]", "", route)[:100],
                        )
                except (sqlite3.Error, OSError):
                    pass  # Operational failure must not expose internals or grant access.

    def send_response(self, code, message=None):
        self._last_status = code
        return super().send_response(code, message)

    def allow_auth_attempt(self, route):
        if not route.startswith("/api/admin-mfa/") and route not in (
            "/api/signin",
            "/api/seller-signin",
            "/api/admin-signin",
            "/api/signup",
            "/api/seller-register",
            "/api/admin/first-setup",
            "/api/team/mfa",
            "/api/seller-staff/mfa",
            "/api/account/mfa",
            "/api/account/change-password",
            "/api/account/revoke-all",
            "/api/account/reauth",
            "/api/marketing/unsubscribe",
        ):
            return True
        moment = int(time.time())
        key = (
            "auth-ip:"
            + hashlib.sha256((self.request_ip() + "|" + route).encode()).hexdigest()
        )
        denied = False
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute(
                "DELETE FROM recovery_limits WHERE bucket LIKE 'auth-ip:%' AND started_at<=?",
                (moment - 60,),
            )
            row = db.execute(
                "SELECT attempts FROM recovery_limits WHERE bucket=?", (key,)
            ).fetchone()
            if row and row[0] >= 20:
                denied = True
            elif row:
                db.execute(
                    "UPDATE recovery_limits SET attempts=attempts+1 WHERE bucket=?",
                    (key,),
                )
            elif (
                db.execute("SELECT count(*) FROM recovery_limits").fetchone()[0]
                >= 10000
            ):
                denied = True
            else:
                db.execute("INSERT INTO recovery_limits VALUES(?,?,1)", (key, moment))
        if denied:
            self.reply(
                429, {"error": "Too many attempts. Wait one minute and try again."}
            )
            return False
        return True

    def request_ip(self):
        peer = self.client_address[0]
        trusted = {
            v.strip()
            for v in os.environ.get("BONGORA_TRUSTED_PROXY_IPS", "").split(",")
            if v.strip()
        }
        if peer in trusted:
            try:
                return str(ipaddress.ip_address(self.headers.get("X-Real-IP", "")))
            except ValueError:
                pass
        return peer

    def allow_account_attempt(self, route, data):
        if route not in ("/api/signin", "/api/seller-signin", "/api/admin-signin"):
            return True
        email = data.get("email", "")
        if not isinstance(email, str) or len(email) > 254:
            self.reply(400, {"error": "Invalid sign-in information"})
            return False
        key = "login:" + hashlib.sha256(email.strip().lower().encode()).hexdigest()
        moment = int(time.time())
        denied = False
        with connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute(
                "DELETE FROM recovery_limits WHERE bucket LIKE 'login:%' AND started_at<=?",
                (moment - 300,),
            )
            row = db.execute(
                "SELECT attempts FROM recovery_limits WHERE bucket=?", (key,)
            ).fetchone()
            if row and row[0] >= 10:
                denied = True
            elif row:
                db.execute(
                    "UPDATE recovery_limits SET attempts=attempts+1 WHERE bucket=?",
                    (key,),
                )
            elif (
                db.execute("SELECT count(*) FROM recovery_limits").fetchone()[0]
                >= 10000
            ):
                denied = True
            else:
                db.execute("INSERT INTO recovery_limits VALUES(?,?,1)", (key, moment))
        if denied:
            self.reply(
                429, {"error": "Too many sign-in attempts. Try again in five minutes."}
            )
            return False
        return True

    def authorize_api(self, route):
        self._employee_admin = False
        self._seller_staff_scope = False
        import seller_staff

        with connect() as db:
            delegated = seller_staff.authorize(self, db, self.current_user(db), route)
        if delegated is not None:
            return delegated
        import team

        if (
            route.startswith("/api/")
            and os.environ.get("BONGORA_REQUIRE_STAFF_MFA") == "1"
        ):
            with connect() as db:
                principal = self.current_user(db)
                safe_routes = {
                    "/api/me",
                    "/api/signin",
                    "/api/admin-signin",
                    "/api/seller-signin",
                    "/api/signout",
                    "/api/team/self",
                    "/api/team/mfa",
                    "/api/account/change-password",
                    "/api/account/sessions",
                    "/api/account/revoke-session",
                    "/api/account/revoke-all",
                }
                if (
                    principal
                    and principal["role"] in ("admin", "employee")
                    and route not in safe_routes
                    and not route.startswith("/api/admin-mfa/")
                ):
                    factor = db.execute(
                        "SELECT enabled FROM admin_mfa WHERE user_id=?",
                        (principal["id"],),
                    ).fetchone()
                    if not factor or not factor[0]:
                        self.reply(
                            403,
                            {
                                "error": "Enable MFA in Account Security before using privileged tools.",
                                "mfa_enrollment_required": True,
                            },
                        )
                        return False
        with connect() as db:
            decision = team.authorize(self, db, self.current_user(db), route)
        if decision is not None:
            return decision
        if route in ("/api/admin/first-setup", "/api/admin/setup-status"):
            return True
        roles = None
        if route.startswith("/api/admin/"):
            roles = ("admin",)
        elif route.startswith("/api/seller/"):
            roles = ("seller",)
        elif route.startswith("/api/orders") or route.startswith("/api/chat/"):
            roles = ("customer", "seller", "admin")
        if roles is None:
            return True
        with connect() as db:
            user = self.current_user(db)
        if not user:
            self.reply(401, {"error": "Sign in required"})
            return False
        if user["role"] not in roles:
            self.reply(
                403, {"error": "This account is not permitted to access this service"}
            )
            return False
        return True

    def reply(self, status, data, cookie=None):
        if getattr(self, "_defer_reply", False):
            self._pending_reply = (status, data, cookie)
            return
        import locale_text

        data = locale_text.response(self, data)
        raw = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass  # A browser navigation may disconnect after a committed request.

    def body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 < length <= 2_000_000:
            raise ValueError("Invalid request size")
        obj = json.loads(self.rfile.read(length))
        if not isinstance(obj, dict):
            raise ValueError("Expected object")
        return obj

    def current_user(self, db):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get("Cookie", ""))
        except Exception:
            return None
        if COOKIE_NAME not in cookies:
            return None
        token = cookies[COOKIE_NAME].value
        if len(token) != 64:
            return None
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        user = db.execute(
            """SELECT u.id,u.fullname,u.email,u.role FROM users u
            JOIN sessions s ON s.user_id=u.id
            WHERE s.token_hash=? AND s.expires_at>?""",
            (token_hash, int(time.time())),
        ).fetchone()
        if user:
            import account_security

            if not account_security.idle_valid(db, token_hash, user["role"]):
                return None
            self._verified_actor_id = user["id"]
            import account_control

            if not account_control.active(db, user["id"]):
                return None
        if user and user["role"] == "seller_staff":
            import seller_staff

            member = seller_staff.effective(db, user)
            if not member:
                return None
            if getattr(self, "_seller_staff_scope", False):
                return {
                    **dict(user),
                    "role": "seller",
                    "actual_role": "seller_staff",
                    "store_id": member["store_id"],
                }
        if user and user["role"] == "employee":
            import team

            record = team.staff(db, user["id"])
            if not record or not record["active"]:
                return None
            if getattr(self, "_employee_admin", False):
                return {**dict(user), "role": "admin", "actual_role": "employee"}
        return user

    def require_origin(self):
        origin = self.headers.get("Origin")
        expected = configured_public_url() or f"http://{self.headers.get('Host')}"
        if not configured_public_url() and urlsplit(expected).hostname not in (
            "localhost",
            "127.0.0.1",
            "::1",
        ):
            return False
        return origin == expected and self.headers.get("Content-Type", "").startswith(
            "application/json"
        )

    def seller_store(self, db):
        user = self.current_user(db)
        if not user or user["role"] != "seller":
            return None
        if isinstance(user, dict) and user.get("actual_role") == "seller_staff":
            return db.execute(
                "SELECT * FROM stores WHERE id=?", (user["store_id"],)
            ).fetchone()
        return db.execute(
            "SELECT * FROM stores WHERE user_id=?", (user["id"],)
        ).fetchone()

    def base_url(self):
        return configured_public_url() or "http://127.0.0.1:" + str(
            self.server.server_port
        )

    def send_error(self, code, message=None, explain=None):
        route = urlsplit(self.path).path
        if (
            code == 404
            and getattr(self, "command", "") in ("GET", "HEAD")
            and "text/html" in self.headers.get("Accept", "")
            and not route.startswith("/api/")
            and Path(route).suffix.lower() in ("", ".html")
        ):
            page = (FRONTEND / "404.html").read_text(encoding="utf-8")
            return self.send_text(page, status=404)
        return super().send_error(code, message, explain)

    def send_text(self, text, mime="text/html; charset=utf-8", status=200):
        if mime.startswith("text/html") and "/design-system.css" not in text:
            text = re.sub(
                r"(<head\b[^>]*>)",
                lambda m: m[0] + page_assets(urlsplit(self.path).path),
                text,
                count=1,
                flags=re.I,
            )
        if mime.startswith("text/html"):
            import workspace_services

            text = workspace_services.apply_product_metadata(self, text, connect)
            text = decorate_page(text, urlsplit(self.path).path)
        if mime.startswith("text/html"):
            text = self.secure_html(text)
        raw = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def flash_discount(self, db, product_id, cfg=None):
        """Return an active, configured promotion percentage; no invented prices."""
        cfg = cfg if cfg is not None else self.website_settings(db)
        try:
            ids = {
                int(x.strip()) for x in cfg["flash_product_ids"].split(",") if x.strip()
            }
            discount = int(cfg["flash_discount_percent"])
            start = datetime.fromisoformat(
                cfg["flash_start_utc"].replace("Z", "+00:00")
            )
            end = datetime.fromisoformat(cfg["flash_end_utc"].replace("Z", "+00:00"))
            moment = datetime.now(timezone.utc)
            if (
                product_id in ids
                and 1 <= discount <= 90
                and start.tzinfo
                and end.tzinfo
                and start <= moment < end
            ):
                return discount
        except (ValueError, TypeError, OverflowError):
            pass
        return 0

    def product_options(self, db, pid):
        images = [
            dict(r)
            for r in db.execute(
                "SELECT i.id,i.image_name,i.position,i.is_primary,coalesce(a.alt,'') alt FROM product_images i LEFT JOIN discovery_alts a ON a.image_id=i.id WHERE i.product_id=? ORDER BY i.is_primary DESC,i.position,i.id",
                (pid,),
            )
        ]
        variants = [
            dict(r)
            for r in db.execute(
                "SELECT id,sku,size,color,model,price_paisa,stock FROM product_variants WHERE product_id=? AND active=1 ORDER BY id",
                (pid,),
            )
        ]
        return images, variants

    def sync_variant_stock(self, db, pid):
        db.execute(
            "UPDATE products SET stock=(SELECT COALESCE(SUM(stock),0) FROM product_variants WHERE product_id=? AND active=1) WHERE id=?",
            (pid, pid),
        )

    def localized_product(self, p):
        if not p:
            return p
        if not hasattr(self, "_product_language_cache"):
            cookies = SimpleCookie()
            try:
                cookies.load(self.headers.get("Cookie", ""))
            except Exception:
                pass
            lang = cookies["bongora_lang"].value if "bongora_lang" in cookies else "en"
            if lang not in ("en", "bn", "hi", "ar"):
                lang = "en"
            with connect() as db:
                self._product_language_cache = {
                    r["product_id"]: dict(r)
                    for r in db.execute(
                        "SELECT * FROM product_translations WHERE lang=?", (lang,)
                    )
                }
        translated = self._product_language_cache.get(p["id"])
        if not translated:
            return p
        result = dict(p)
        result["name"] = translated["name"]
        if "description" in result:
            result["description"] = translated["description"]
        return result

    def product_card(self, p, discount=None, hidden=False):
        p = self.localized_product(p)
        if discount is None:
            if not hasattr(self, "_card_settings"):
                with connect() as db:
                    self._card_settings = self.website_settings(db)
            discount = self.flash_discount(None, p["id"], self._card_settings)
        name = esc(p["name"])
        category = esc(p["category"], quote=True)
        searchable = esc(
            (p["name"] + " " + p["category"] + " " + p["store_name"]).lower(),
            quote=True,
        )
        hidden_attr = " hidden" if hidden else ""
        photo = (
            (
                '<img src="/uploads/'
                + quote(p["image_name"])
                + '" loading="lazy" decoding="async" width="260" height="260" alt="'
                + esc(p["name"], quote=True)
                + '">'
            )
            if p["image_name"]
            else '<span class="noimage">🛍️</span>'
        )
        original = p["price_paisa"]
        sale = original * (100 - discount) // 100 if discount else original
        price_html = f'<strong class="price">৳{sale/100:,.2f}</strong>' + (
            f'<span class="old-price"><s>৳{original/100:,.2f}</s> −{discount}%</span>'
            if discount
            else ""
        )
        return (
            f'<article class="product"{hidden_attr} data-category="{category}" data-search="{searchable}" data-price="{sale}" data-stock="{p['stock']}" data-product-id="{p['id']}">'
            f'<button type="button" class="wishlist-heart" data-wishlist-id="{p["id"]}" aria-label="Save to wishlist" aria-pressed="false"><span data-wishlist-icon aria-hidden="true">♡</span></button>'
            f'<a class="visual" href="/product.html?id={p["id"]}">{photo}</a>'
            f'<div class="details"><h3 data-no-translate><a href="/product.html?id={p["id"]}">{name}</a></h3>'
            f'<div class="seller">{esc(p["store_name"])}</div>'
            f'<div class="buyrow">{price_html}'
            f'<a class="add" href="/product.html?id={p["id"]}">View product →</a></div></div></article>'
        )

    def recommendation_rows(self, db, user):
        # Efficient category-weighted rule-based ranking; never mix one customer's history with another.
        preference = (
            db.execute(
                "SELECT enabled FROM customer_preferences WHERE user_id=?",
                (user["id"],),
            ).fetchone()
            if user and user["role"] == "customer"
            else None
        )
        if preference and preference["enabled"]:
            return db.execute(
                """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
                FROM available_products p JOIN stores s ON s.id=p.store_id
                LEFT JOIN customer_interests i ON i.user_id=? AND i.category=p.category
                WHERE p.status='approved' ORDER BY COALESCE(i.score,0) DESC,p.id DESC""",
                (user["id"],),
            ).fetchall()
        return db.execute(
            """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
            FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' ORDER BY p.id DESC"""
        ).fetchall()

    def render_catalog(self, route):
        robots = "index,follow"
        base = self.base_url()
        with connect() as db:
            if route == "/product.html":
                try:
                    pid = int(parse_qs(urlsplit(self.path).query).get("id", [""])[0])
                except ValueError:
                    return self.send_error(404)
                p = db.execute(
                    """SELECT p.id,p.product_code,p.name,p.description,p.short_description,p.category,p.price_paisa,p.stock,p.image_name,
                    s.id store_id,s.name store_name,s.seller_code FROM available_products p JOIN stores s ON s.id=p.store_id
                    WHERE p.id=? AND p.status='approved'""",
                    (pid,),
                ).fetchone()
                if not p:
                    return self.send_error(404)
                p = self.localized_product(p)
                images, variants = self.product_options(db, pid)
                selected_raw = parse_qs(urlsplit(self.path).query).get("variant", [""])[
                    0
                ]
                try:
                    selected_id = int(selected_raw) if selected_raw else None
                except ValueError:
                    return self.send_error(400)
                if selected_id and not any(v["id"] == selected_id for v in variants):
                    return self.send_error(404, "Variant not found")
                discount = self.flash_discount(db, pid)
                display_variants = [
                    {
                        **v,
                        "price_paisa": (
                            v["price_paisa"] * (100 - discount) // 100
                            if discount
                            else v["price_paisa"]
                        ),
                    }
                    for v in variants
                ]
                final_paisa = min(
                    (v["price_paisa"] for v in display_variants),
                    default=(
                        p["price_paisa"] * (100 - discount) // 100
                        if discount
                        else p["price_paisa"]
                    ),
                )
                selected_option = next(
                    (v for v in display_variants if v["id"] == selected_id), None
                )
                visible_price = (
                    selected_option["price_paisa"] if selected_option else final_paisa
                )
                visible_stock = (
                    selected_option["stock"] if selected_option else p["stock"]
                )
                original_price = next(
                    (v["price_paisa"] for v in variants if v["id"] == selected_id),
                    min((v["price_paisa"] for v in variants), default=p["price_paisa"]),
                )
                import discovery

                title, desc = discovery.metadata(db, p, visible_price)
                canonical = base + discovery.path(db, p)
                photo = (
                    (
                        '<img id="mainPhoto" width="520" height="520" decoding="async" fetchpriority="high" alt="'
                        + esc(p["name"], quote=True)
                        + '" src="/uploads/'
                        + quote(p["image_name"])
                        + '">'
                    )
                    if p["image_name"]
                    else '<div class="blank-photo">🛍️</div>'
                )
                if images:
                    main = images[0]["image_name"]
                    photo = (
                        '<img id="mainPhoto" width="520" height="520" decoding="async" fetchpriority="high" alt="'
                        + esc(images[0].get("alt") or p["name"], quote=True)
                        + '" src="/uploads/'
                        + quote(main)
                        + '">'
                    )
                thumb = "".join(
                    '<button class="thumb" type="button" data-image="/uploads/'
                    + quote(i["image_name"])
                    + '" aria-label="View image '
                    + str(n + 1)
                    + '"><img loading="lazy" src="/uploads/'
                    + quote(i["image_name"])
                    + '" alt=""></button>'
                    for n, i in enumerate(images)
                )
                related = db.execute(
                    """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
                    FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' AND p.id<>? AND p.category=?
                    ORDER BY p.id DESC LIMIT 6""",
                    (pid, p["category"]),
                ).fetchall()
                # Product view is counted only for logged-in customers who opted into personalization.
                user = self.current_user(db)
                body = f"""<nav class="crumb"><a href="/">Home</a> › <a href="/products.html">Products</a> › <span>{esc(p['category'])}</span></nav>
                <div class="product-layout"><section class="gallery"><div class="hero-photo">{photo}</div><div class="thumbs">{thumb}</div></section>
                <section class="product-info"><span class="pill">{esc(p['category'])}</span><h1 data-no-translate>{esc(p['name'])}</h1>
                <p class="muted">Sold by: <strong>{esc(p['store_name'])}</strong></p>
                <p class="muted">Product code: <strong>{esc(p['product_code'] or 'Not assigned')}</strong> · Seller code: <strong>{esc(p['seller_code'] or 'Not assigned')}</strong></p>
                <div class="price-large">৳{visible_price/100:,.2f}</div>
                {f'<p class="sale-note"><s>৳{original_price/100:,.2f}</s> −{discount}% · Limited-time promotion</p>' if discount else ''}
                <p class="stock">{'In stock' if visible_stock else 'Out of stock'}</p><p class="muted">{esc(p['short_description'])}</p>
                {('<div class="variant-picker"><label for="variantSelect">Choose size / color / model</label><select id="variantSelect" required><option value="">Select an option</option>'+''.join('<option value="'+str(v['id'])+'"'+(' selected' if v['id']==selected_id else '')+' data-stock="'+str(v['stock'])+'" data-price="'+str(v['price_paisa'])+'" '+('disabled' if v['stock']==0 else '')+'>'+esc(' · '.join(x for x in [v['size'],v['color'],v['model']] if x) or v['sku'])+' — ৳'+format(v['price_paisa']/100,',.2f')+' ('+str(v['stock'])+' available)</option>' for v in display_variants)+'</select></div>') if variants else ''}
                <div class="quantity"><label for="qty">Quantity</label><button id="minus" type="button">−</button><input id="qty" type="number" value="1" min="1" max="{p['stock']}" aria-label="Quantity"><button id="plus" type="button">+</button></div>
                <button type="button" class="wishlist-inline" data-wishlist-id="{pid}" aria-pressed="false"><span data-wishlist-icon aria-hidden="true">♡</span><span data-wishlist-label>Save to wishlist</span></button><div class="actions"><button id="buyNow" type="button" {'disabled' if not p['stock'] else ''}>Buy Now</button><button id="addCart" type="button" {'disabled' if not p['stock'] else ''}>Add to Cart</button></div>
                <p id="productNotice" role="status" class="muted"></p>
                <section class="description"><h2>Product Description</h2><p>{esc(p['description'])}</p></section></section>
                <aside class="delivery"><h3>Delivery Options</h3><p>Delivery across Bangladesh. Enter your address at checkout.</p><p>Your delivery zone determines the shipping fee shown at checkout.</p><p>Cash on Delivery. Check your address and phone before confirming.</p><hr><h3>Return & Warranty</h3><p>Read our <a href="/info.html?topic=returns">returns guidance</a>. Contact the seller for product-specific warranty terms.</p><hr><h3>Sold by</h3><strong>{esc(p['store_name'])}</strong><p><a href="/store.html?id={p['store_id']}">Visit seller store</a></p><p><a href="/chat.html?store={p['store_id']}">Message seller</a></p></aside></div>
                <section class="related"><h2>Related Products</h2><div class="products">{''.join(self.product_card(x) for x in related) or '<p>No related products available.</p>'}</div></section>"""

                schema = {
                    "@context": "https://schema.org",
                    "@type": "Product",
                    "name": p["name"],
                    "description": p["description"],
                    "category": p["category"],
                    "offers": {
                        "@type": "Offer",
                        "priceCurrency": "BDT",
                        "price": f"{final_paisa/100:.2f}",
                        "availability": (
                            "https://schema.org/InStock"
                            if p["stock"]
                            else "https://schema.org/OutOfStock"
                        ),
                        "url": canonical,
                    },
                }
                if variants:
                    schema["offers"] = [
                        {
                            "@type": "Offer",
                            "priceCurrency": "BDT",
                            "price": f"{(v['price_paisa']*(100-discount)//100 if discount else v['price_paisa'])/100:.2f}",
                            "availability": (
                                "https://schema.org/InStock"
                                if v["stock"]
                                else "https://schema.org/OutOfStock"
                            ),
                            "url": canonical,
                        }
                        for v in variants
                    ]
                if images:
                    schema["image"] = [
                        base + "/uploads/" + quote(i["image_name"]) for i in images
                    ]
                elif p["image_name"]:
                    schema["image"] = base + "/uploads/" + quote(p["image_name"])
                schema = discovery.enrich_schema(db, p, schema, base)
                rating = schema[-1].get("aggregateRating")
                if rating:
                    body = body.replace(
                        '<div class="price-large">',
                        '<p class="review-summary">'
                        + str(rating["ratingValue"])
                        + " / 5 · "
                        + str(rating["reviewCount"])
                        + ' customer reviews</p><div class="price-large">',
                        1,
                    )
                social_image = images[0]["image_name"] if images else p["image_name"]
                image_meta = (
                    (
                        '<meta property="og:image" content="'
                        + esc(base + "/uploads/" + quote(social_image), quote=True)
                        + '"><meta property="og:image:alt" content="'
                        + esc(p["name"], quote=True)
                        + '"><meta name="twitter:image" content="'
                        + esc(base + "/uploads/" + quote(social_image), quote=True)
                        + '">'
                    )
                    if social_image
                    else ""
                )
                extra_script = f'<script defer src="/product-detail.js"></script><script defer src="/reviews.js"></script><script>window.BONGORA_PRODUCT={json.dumps({"id":pid,"stock":p["stock"],"category":p["category"],"store_id":p["store_id"],"variants":display_variants,"images":images,"base_price_paisa":final_paisa},ensure_ascii=False).replace("</", "<\\/")};</script>'
            else:
                import catalog_browse

                try:
                    body, title, desc, canonical, robots = catalog_browse.listing(
                        self, db, base
                    )
                except ValueError as error:
                    return self.send_error(400, str(error))
                except LookupError as error:
                    return self.send_error(404, str(error))
                schema = {
                    "@context": "https://schema.org",
                    "@type": "CollectionPage",
                    "name": title,
                    "url": canonical,
                }
                image_meta = ""
                extra_script = ""
        schema_json = json.dumps(schema, ensure_ascii=False).replace("<", "\\u003c")
        page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)}</title>
<meta name="description" content="{esc(desc,quote=True)}"><meta name="robots" content="{robots}"><link rel="canonical" href="{esc(canonical,quote=True)}">
<meta property="og:type" content="{'product' if route=='/product.html' else 'website'}"><meta property="og:site_name" content="BongoraBD"><meta property="og:locale" content="bn_BD"><meta property="og:title" content="{esc(title,quote=True)}"><meta property="og:description" content="{esc(desc,quote=True)}"><meta property="og:url" content="{esc(canonical,quote=True)}">{image_meta}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(title,quote=True)}"><meta name="twitter:description" content="{esc(desc,quote=True)}">
<script type="application/ld+json">{schema_json}</script><link rel="stylesheet" href="/market.css"><link rel="stylesheet" href="/product-variants.css">{extra_script}</head>
<body><header class="market-header"><a class="brand" href="/">BONGORABD</a><nav><a href="/products.html">সব পণ্য</a><a href="/become-seller.html">Become a Seller</a><a data-guest-nav href="/signin.html">Sign In</a><a data-customer-nav hidden href="/profile.html">My Profile</a><a data-customer-nav hidden href="/orders.html">Orders</a><button data-signout hidden type="button">Sign Out</button><a href="/cart.html">Cart</a></nav></header><main class="market-main">{body}</main><footer>© BongoraBD · Local prototype · Prices in BDT</footer><script defer src="/account-nav.js"></script></body></html>"""
        return self.send_text(page)

    def save_cms_image(self, raw64, db):
        from media_validation import responsive_variants, validate_image
        import storage_usage

        raw, ext = validate_image(raw64)
        filename = secrets.token_hex(16) + "." + ext
        files = [(filename, raw), *responsive_variants(raw, filename)]

        if not db.in_transaction:
            db.execute("BEGIN IMMEDIATE")
        try:
            IMAGES.mkdir(parents=True, exist_ok=True)
            storage_usage.assert_upload_capacity(
                IMAGES,
                IMAGES.parent / "private",
                sum(len(content) for _, content in files),
                suspend_at_bytes=min(
                    PUBLIC_MEDIA_QUOTA_BYTES,
                    LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES,
                ),
                free_space_reserve_bytes=LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES,
            )
        except storage_usage.UploadSuspended as error:
            raise services.Invalid(str(error), 409) from error
        except OSError as error:
            raise services.Invalid("Public media storage is unavailable.", 503) from error
        incoming = sum(len(content) for _, content in files)
        written = []
        try:
            for name, content in files:
                path = IMAGES / name
                with path.open("xb") as output:
                    written.append(path)
                    output.write(content)
            storage_usage.record(db, "public_upload", incoming)
        except (OSError, sqlite3.Error) as error:
            cleanup_error = None
            for path in written:
                try:
                    path.unlink(missing_ok=True)
                except OSError as cleanup:
                    cleanup_error = cleanup
            if cleanup_error:
                raise services.Invalid(
                    "Upload failed and partial public media needs administrator cleanup.",
                    503,
                ) from cleanup_error
            if isinstance(error, sqlite3.Error):
                raise services.Invalid(
                    "Storage usage could not be recorded; upload was not saved.",
                    503,
                ) from error
            raise services.Invalid("Public media could not be saved.", 503) from error
        return filename

    def website_settings(self, db):
        defaults = {
            "hero_title": "নতুন কিছু খুঁজুন, নিজের মানুষদের কাছ থেকে।",
            "hero_description": "দেশের সৃজনশীল উদ্যোক্তাদের পণ্য, গল্প আর স্বপ্ন—সব এক জায়গায়।",
            "announcement": "বাংলাদেশের উদ্যোক্তাদের জন্য নতুন বাজার",
            "featured_title": "নতুন এসেছে",
            "recommendation_title": "Just For You",
            "homepage_meta_title": "BongoraBD — বাংলাদেশের অনলাইন মার্কেটপ্লেস",
            "homepage_meta_description": "BongoraBD-তে পণ্য ও উদ্যোক্তাদের দোকান খুঁজুন।",
            "show_featured": "1",
            "show_categories": "1",
            "show_recommendations": "1",
            "featured_product_ids": "",
            "hidden_categories": "",
            "category_order": "",
            "category_section_title": "আপনার পছন্দের ক্যাটাগরি",
            "hero_button_text": "পণ্য দেখুন ↗",
            "flash_product_ids": "",
            "flash_discount_percent": "0",
            "flash_start_utc": "",
            "flash_end_utc": "",
            "shipping_dhaka_paisa": "6000",
            "shipping_outside_paisa": "12000",
        }
        defaults.update(
            {
                r["setting_key"]: r["setting_value"]
                for r in db.execute(
                    "SELECT setting_key,setting_value FROM website_settings"
                )
            }
        )
        return defaults

    def public_categories(self, db):
        hidden = {
            x.strip().casefold()
            for x in self.website_settings(db)["hidden_categories"].split(",")
            if x.strip()
        }
        rows = [
            dict(r)
            for r in db.execute(
                "SELECT * FROM marketplace_categories ORDER BY position,name"
            )
        ]
        allowed = {
            r["id"] for r in rows if r["visible"] and r["name"].casefold() not in hidden
        }
        while True:
            blocked = {
                r["id"]
                for r in rows
                if r["id"] in allowed
                and r["parent_id"]
                and r["parent_id"] not in allowed
            }
            if not blocked:
                break
            allowed -= blocked
        return [r for r in rows if r["id"] in allowed]

    def render_category(self):
        """Crawlable category page backed by approved products and admin taxonomy."""
        params = parse_qs(urlsplit(self.path).query)
        selected = (params.get("cat", [""])[0] or "").strip()
        if len(selected) > 90:
            return self.send_error(400)
        with connect() as db:
            cats = self.public_categories(db)
            allowed = {c["id"]: c for c in cats}
            roots = [
                c for c in cats if not c["parent_id"] or c["parent_id"] not in allowed
            ]
            current = next(
                (c for c in cats if c["name"].casefold() == selected.casefold()), None
            )
            if selected and not current:
                return self.send_error(404, "Category not found")
            descendants = set()
            if current:
                descendants.add(current["id"])
                changed = True
                while changed:
                    old = len(descendants)
                    descendants.update(
                        c["id"] for c in cats if c["parent_id"] in descendants
                    )
                    changed = len(descendants) > old
            names = [c["name"] for c in cats if c["id"] in descendants]
            if names:
                placeholders = ",".join("?" * len(names))
                rows = db.execute(
                    f"SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' AND p.category COLLATE NOCASE IN ({placeholders}) ORDER BY p.id DESC LIMIT 1",
                    names,
                ).fetchall()
            else:
                rows = []
            suggestions = (
                db.execute(
                    "SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' ORDER BY p.id DESC LIMIT 8"
                ).fetchall()
                if current and not rows
                else []
            )
        title = current["name"] if current else "সব ক্যাটাগরি"
        desc = (
            current["description"]
            if current
            else "বাংলাদেশের অনলাইন মার্কেটপ্লেসে আপনার পছন্দের ক্যাটাগরি খুঁজুন"
        ) or ("BongoraBD-তে " + title + " ক্যাটাগরির পণ্য দেখুন")
        base = self.base_url()
        canonical = (
            base
            + "/category.html"
            + ("?cat=" + quote(current["name"]) if current else "")
        )

        def link(c):
            return category_card_html(c)

        visible = (
            [c for c in cats if c["parent_id"] == current["id"]] if current else roots
        )
        if current and not visible:
            visible = [
                c
                for c in cats
                if c["parent_id"] == current["parent_id"] and c["id"] != current["id"]
            ][:8]
        crumb = '<a href="/">হোম</a> / <a href="/category.html">ক্যাটাগরি</a>'
        if current and current["parent_id"] in allowed:
            crumb += (
                ' / <a href="/category.html?cat='
                + quote(allowed[current["parent_id"]]["name"])
                + '">'
                + esc(allowed[current["parent_id"]]["name"])
                + "</a>"
            )
        if current:
            crumb += " / " + esc(title)
        product_html = (
            ("".join(self.product_card(r) for r in rows) if not current else "")
            or '<p class="empty">এই ক্যাটাগরিতে এখনো অনুমোদিত পণ্য নেই। অন্য ক্যাটাগরি দেখুন।</p>'
        )
        related = "".join(self.product_card(r) for r in suggestions)
        schema = json.dumps(
            {
                "@context": "https://schema.org",
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": "Home",
                        "item": base + "/",
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": title,
                        "item": canonical,
                    },
                ],
            },
            ensure_ascii=False,
        ).replace("<", "\u003c")
        template = (FRONTEND / "category.html").read_text(encoding="utf-8")
        page = (
            template.replace("{{TITLE}}", esc(title))
            .replace("{{DESCRIPTION}}", esc(desc))
            .replace("{{CANONICAL}}", esc(canonical, quote=True))
            .replace("{{BREADCRUMB}}", crumb)
            .replace("{{CATEGORIES}}", "".join(map(link, visible)))
            .replace("{{PRODUCTS}}", product_html)
            .replace("{{RELATED}}", related)
            .replace("{{COUNT}}", str(len(rows)))
            .replace("{{SCHEMA}}", schema)
        )
        if current:
            import catalog_browse

            with connect() as db:
                try:
                    fragment, seo_title, seo_description, canonical, robots = (
                        catalog_browse.listing(self, db, base)
                    )
                except ValueError as e:
                    return self.send_error(400, str(e))
                except LookupError as e:
                    return self.send_error(404, str(e))
            fragment = fragment.replace("<h1>", "<h2>", 1).replace("</h1>", "</h2>", 1)
            page = re.sub(
                r'<section>\s*<div class="section-title">\s*<h2>পণ্যসমূহ.*?</section>',
                lambda m: fragment,
                page,
                count=1,
                flags=re.S,
            )
            page = re.sub(
                r"<title>.*?</title>",
                lambda m: "<title>" + esc(seo_title) + "</title>",
                page,
                count=1,
                flags=re.S,
            )
            page = re.sub(
                r'<meta (?:name="description"|property="og:description") content="[^"]*">',
                lambda m: (
                    '<meta name="description"'
                    if "name=" in m[0]
                    else '<meta property="og:description"'
                )
                + ' content="'
                + esc(seo_description, quote=True)
                + '">',
                page,
            )
            page = re.sub(
                r'<meta property="og:title" content="[^"]*">',
                lambda m: '<meta property="og:title" content="'
                + esc(seo_title, quote=True)
                + '">',
                page,
            )
            page = re.sub(
                r'<meta property="og:url" content="[^"]*">',
                lambda m: '<meta property="og:url" content="'
                + esc(canonical, quote=True)
                + '">',
                page,
            )
            page = re.sub(
                r'<meta name="twitter:title" content="[^"]*">',
                lambda m: '<meta name="twitter:title" content="'
                + esc(seo_title, quote=True)
                + '">',
                page,
            )
            page = re.sub(
                r'<meta name="twitter:description" content="[^"]*">',
                lambda m: '<meta name="twitter:description" content="'
                + esc(seo_description, quote=True)
                + '">',
                page,
            )
            page = page.replace('content="index,follow"', 'content="' + robots + '"')
            page = re.sub(
                r'<link rel="canonical"[^>]*>',
                lambda m: '<link rel="canonical" href="'
                + esc(canonical, quote=True)
                + '">',
                page,
                count=1,
            )
        return self.send_text(page)

    def render_home(self):
        with connect() as db:
            settings = self.website_settings(db)
            user = self.current_user(db)
            hidden = {
                x.strip().casefold()
                for x in settings["hidden_categories"].split(",")
                if x.strip()
            }
            rows = self.recommendation_rows(db, user)
            all_recent = db.execute(
                """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
                FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' ORDER BY p.id DESC LIMIT 12"""
            ).fetchall()
            hidden_filter = ""
            hidden_args = ()
            if hidden:
                hidden_filter = " AND p.category COLLATE NOCASE NOT IN (" + ",".join(
                    "?" for _ in hidden
                ) + ")"
                hidden_args = tuple(sorted(hidden))
            best_sellers = list(
                db.execute(
                    """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,
                    s.name store_name,SUM(i.quantity) units_sold
                    FROM order_items i JOIN available_products p ON p.id=i.product_id
                    JOIN stores s ON s.id=p.store_id
                    WHERE i.status='delivered' AND p.status='approved' AND p.stock>0
                    AND NOT EXISTS(SELECT 1 FROM financial_entries f
                        WHERE f.item_id=i.id AND f.kind='refund')"""
                    + hidden_filter
                    + """ GROUP BY p.id,p.name,p.category,p.price_paisa,p.stock,
                    p.image_name,s.name ORDER BY units_sold DESC,p.id DESC LIMIT 8""",
                    hidden_args,
                )
            )
            testimonials = list(
                db.execute(
                    """SELECT r.body,r.rating,p.id,p.name
                    FROM customer_reviews r
                    JOIN available_products p ON p.id=r.target_id
                    WHERE r.target_type='product' AND r.deleted_at IS NULL
                    AND p.status='approved' AND p.stock>0
                    AND EXISTS(
                        SELECT 1 FROM order_items i
                        JOIN orders o ON o.id=i.order_id
                        WHERE o.customer_id=r.author_id AND i.product_id=p.id
                        AND i.status='delivered'
                    )
                    ORDER BY r.updated_at DESC,r.id DESC LIMIT 3"""
                )
            )
            wanted = []
            for raw in settings["featured_product_ids"].split(",")[:12]:
                try:
                    wanted.append(int(raw.strip()))
                except ValueError:
                    continue
            featured = []
            if wanted:
                marks = ",".join("?" for _ in wanted)
                featured = list(
                    db.execute(
                        f"""SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
                    FROM available_products p JOIN stores s ON s.id=p.store_id WHERE p.status='approved' AND p.id IN ({marks})""",
                        wanted,
                    )
                )
                featured.sort(key=lambda p: wanted.index(p["id"]))
            if not featured:
                featured = all_recent[:8]
            featured_ids = (
                {p["id"] for p in featured}
                if settings["show_featured"] == "1"
                else set()
            )
            discounts = {
                p["id"]: self.flash_discount(db, p["id"], settings)
                for p in list(rows) + list(featured) + best_sellers
            }
            configured_categories = self.public_categories(db)

        priority = [
            x.strip() for x in settings["category_order"].split(",") if x.strip()
        ]
        configured = {c["name"].casefold(): c for c in configured_categories}
        visible_ids = {c["id"] for c in configured_categories if c["visible"]}
        # Explicitly configured visible categories appear even without approved products.
        cats = [
            c["name"]
            for c in configured_categories
            if c["visible"]
            and (not c["parent_id"] or c["parent_id"] in visible_ids)
            and c["name"].casefold() not in hidden
        ]
        for product in rows:
            cat = product["category"]
            if (
                cat.casefold() not in hidden
                and cat.casefold() not in configured
                and cat not in cats
            ):
                cats.append(cat)
        cats.sort(
            key=lambda c: (
                (
                    configured[c.casefold()]["position"]
                    if c.casefold() in configured
                    else 1000
                ),
                priority.index(c) if c in priority else len(priority),
                c.casefold(),
            )
        )
        # Build parent-child category relationships for the public storefront.
        category_tree = {}
        for c in configured_categories:
            if c["visible"] and c["name"].casefold() not in hidden:
                parent = next(
                    (
                        p["name"]
                        for p in configured_categories
                        if p["id"] == c["parent_id"]
                    ),
                    None,
                )
                if parent and parent.casefold() not in hidden:
                    category_tree.setdefault(parent, []).append(c["name"])
        cards = "".join(
            self.product_card(
                p,
                discounts.get(p["id"], 0),
                hidden=p["id"] in featured_ids,
            )
            for p in rows
        )
        fresh = "".join(
            self.product_card(p, discounts.get(p["id"], 0)) for p in featured
        )
        best_seller_cards = "".join(
            self.product_card(p, discounts[p["id"]]) for p in best_sellers
        )
        best_seller_section = (
            '<section class="section" id="best-sellers" aria-labelledby="bestSellersTitle">'
            '<div class="sectionhead"><div><h2 id="bestSellersTitle" data-i18n="bestSellers">Best sellers</h2>'
            '<p data-i18n="bestSellersIntro">Popular products from completed orders.</p></div>'
            '<a class="viewall" href="/products.html">SHOP ALL PRODUCTS →</a></div>'
            '<div class="products">'
            + best_seller_cards
            + "</div></section>"
            if best_seller_cards
            else ""
        )
        testimonial_cards = []
        for raw in testimonials:
            review = self.localized_product(dict(raw))
            body = review["body"].strip()
            if len(body) > 280:
                body = body[:279].rstrip() + "…"
            stars = "★" * review["rating"] + "☆" * (5 - review["rating"])
            testimonial_cards.append(
                '<figure class="testimonial"><blockquote><p>'
                + esc(body)
                + '</p></blockquote><figcaption><span class="testimonial-rating">'
                + '<span aria-hidden="true">'
                + stars
                + '</span><span class="testimonial-score">'
                + str(review["rating"])
                + '/5</span></span><cite>'
                + esc(review["name"])
                + '</cite><span class="testimonial-verified" data-i18n="verifiedPurchase">Verified purchase</span></figcaption></figure>'
            )
        testimonial_section = (
            '<section class="section" id="testimonials" aria-labelledby="testimonialsTitle">'
            '<div class="sectionhead"><div><h2 id="testimonialsTitle" data-i18n="customerStories">Customer stories</h2>'
            '<p data-i18n="customerStoriesIntro">Thoughts from verified purchases.</p></div></div>'
            '<div class="testimonials">'
            + "".join(testimonial_cards)
            + "</div></section>"
            if testimonial_cards
            else ""
        )

        def category_card(c):
            return category_card_html(
                configured.get(c.casefold(), {"name": c, "image_name": ""})
            )

        # Home shows only top-level categories; full hierarchy lives on category pages.
        main_categories = [
            c["name"]
            for c in configured_categories
            if c["visible"]
            and not c["parent_id"]
            and c["name"].casefold() not in hidden
        ]
        category_cards = "".join(category_card(c) for c in main_categories)
        with connect() as db:
            banners = [
                dict(r)
                for r in db.execute(
                    "SELECT title,description,image_name,button_label,button_url FROM homepage_banners WHERE visible=1 ORDER BY position,id LIMIT 8"
                )
                if r["title"].strip().casefold() not in ("title", "banner title")
                and r["description"].strip().casefold()
                not in ("description", "banner description")
            ]
        template = (FRONTEND / "index.html").read_text(encoding="utf-8")
        page = (
            template.replace(
                "{{BONGORA_APPROVED_PRODUCTS}}",
                cards,
            )
            .replace("<!-- BONGORA_BEST_SELLERS -->", best_seller_section)
            .replace("<!-- BONGORA_TESTIMONIALS -->", testimonial_section)
            .replace("{{BONGORA_NEW_ARRIVALS}}", fresh or "<p>এখনো পণ্য নেই।</p>")
            .replace(
                "{{BONGORA_CATEGORIES}}",
                category_cards or "<p>ক্যাটাগরি পাওয়া যায়নি।</p>",
            )
            .replace(
                "{{BONGORA_CATEGORY_TREE}}",
                esc(json.dumps(category_tree, ensure_ascii=False), quote=False),
            )
        )
        if banners:
            slides = []
            for index, b in enumerate(banners):
                image = (
                    '<img loading="lazy" alt="" src="/uploads/'
                    + quote(b["image_name"])
                    + '">'
                    if b["image_name"]
                    else ""
                )
                slides.append(
                    '<article class="bongora-slide'
                    + (" has-image" if image else "")
                    + '"'
                    + ("" if index == 0 else " hidden")
                    + "><div><h2>"
                    + esc(b["title"])
                    + "</h2><p>"
                    + esc(b["description"])
                    + '</p><a href="'
                    + esc(b["button_url"], quote=True)
                    + '">'
                    + esc(b["button_label"])
                    + " →</a></div>"
                    + image
                    + "</article>"
                )
            page = page.replace(
                "<!-- BONGORA_BANNER_SLIDER -->",
                '<section class="bongora-slider" aria-label="Promotions"><div id="bongoraSlides">'
                + "".join(slides)
                + '</div><div class="slide-controls"><button type="button" id="slidePrev" aria-label="Previous banner">‹</button><span id="slideCount">1 / '
                + str(len(slides))
                + '</span><button type="button" id="slideNext" aria-label="Next banner">›</button></div></section>',
            )
        else:
            page = page.replace("<!-- BONGORA_BANNER_SLIDER -->", "")
        # Admin-managed text is always HTML-escaped before insertion.
        for tag, value in [
            ("heroTitle", settings["hero_title"]),
            ("homepageAnnouncement", settings["announcement"]),
        ]:
            page = re.sub(
                r'(<[^>]+id="' + tag + r'"[^>]*>).*?(</[^>]+>)',
                lambda m: m.group(1) + esc(value) + m.group(2),
                page,
                count=1,
                flags=re.S,
            )
        page = re.sub(
            r'(<p id="heroDescription">).*?(</p>)',
            lambda m: m.group(1) + esc(settings["hero_description"]) + m.group(2),
            page,
            count=1,
            flags=re.S,
        )
        page = re.sub(
            r'(<h2 id="categorySectionTitle">).*?(</h2>)',
            lambda m: m.group(1) + esc(settings["category_section_title"]) + m.group(2),
            page,
            count=1,
        )
        page = re.sub(
            r'(<a class="hero-cta" id="heroButton"[^>]*aria-label=")[^"]*(")',
            lambda m: m.group(1) + esc(settings["hero_button_text"]) + m.group(2),
            page,
            count=1,
            flags=re.S,
        )
        page = re.sub(
            r'(<h2 id="featuredTitle">).*?(</h2>)',
            lambda m: m.group(1) + esc(settings["featured_title"]) + m.group(2),
            page,
            count=1,
        )
        page = re.sub(
            r'(<h2 id="recommendationTitle">).*?(</h2>)',
            lambda m: m.group(1) + esc(settings["recommendation_title"]) + m.group(2),
            page,
            count=1,
        )
        for section, key in [
            ("flash-sale", "show_featured"),
            ("categories", "show_categories"),
            ("products", "show_recommendations"),
        ]:
            enabled = settings[key] == "1"
            enabled_text = "true" if enabled else "false"
            marker = 'id="' + section + '"'
            replacement = marker + ' data-home-enabled="' + enabled_text + '"'
            if not enabled:
                replacement += " hidden"
            page = page.replace(marker, replacement, 1)
        if (
            settings["show_recommendations"] == "1"
            and not any(p["id"] not in featured_ids for p in rows)
        ):
            page = page.replace(
                'id="products" data-home-enabled="true"',
                'id="products" data-home-enabled="true" hidden',
                1,
            )
        page = seo_static(page, "index.html", self.base_url())
        page = re.sub(
            r"<title>.*?</title>",
            "<title>" + esc(settings["homepage_meta_title"]) + "</title>",
            page,
            count=1,
            flags=re.S | re.I,
        )
        page = re.sub(
            r'<meta name="description" content="[^"]*">',
            '<meta name="description" content="'
            + esc(settings["homepage_meta_description"], quote=True)
            + '">',
            page,
            count=0,
        )
        page = re.sub(
            r'(<meta property="og:title" content=")[^"]*(")',
            lambda m: m.group(1)
            + esc(settings["homepage_meta_title"], quote=True)
            + m.group(2),
            page,
        )
        page = re.sub(
            r'(<meta property="og:description" content=")[^"]*(")',
            lambda m: m.group(1)
            + esc(settings["homepage_meta_description"], quote=True)
            + m.group(2),
            page,
        )
        for name in ("twitter:title", "twitter:description"):
            value = (
                settings["homepage_meta_title"]
                if name == "twitter:title"
                else settings["homepage_meta_description"]
            )
            page = re.sub(
                r'(<meta name="' + re.escape(name) + r'" content=")[^"]*(")',
                lambda m, value=value: m.group(1)
                + esc(value, quote=True)
                + m.group(2),
                page,
            )
        return self.send_text(page)

    def recalculate_order(self, db, order_id):
        active = db.execute(
            "SELECT COALESCE(SUM(line_total_paisa),0) FROM order_items WHERE order_id=? AND status!='cancelled'",
            (order_id,),
        ).fetchone()[0]
        row = db.execute(
            "SELECT shipping_paisa FROM orders WHERE id=?", (order_id,)
        ).fetchone()
        shipping = row["shipping_paisa"] if active else 0
        db.execute(
            "UPDATE orders SET subtotal_paisa=?,shipping_paisa=?,total_paisa=? WHERE id=?",
            (active, shipping, active + shipping, order_id),
        )

    def restore_item_stock(self, db, item):
        pid = item["product_id"]
        qty = item["quantity"]
        has_variants = db.execute(
            "SELECT 1 FROM product_variants WHERE product_id=? AND active=1", (pid,)
        ).fetchone()
        if item["variant_id"]:
            db.execute(
                "UPDATE product_variants SET stock=stock+? WHERE id=?",
                (qty, item["variant_id"]),
            )
            if has_variants:
                self.sync_variant_stock(db, pid)
            # An inactive option must not create purchasable standard stock.
        elif has_variants:
            self.sync_variant_stock(db, pid)
            db.execute(
                "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES(?,?,?,?)",
                ("cancelled_standard_item_needs_stock_review", "system", pid, now()),
            )
        else:
            db.execute("UPDATE products SET stock=stock+? WHERE id=?", (qty, pid))

    def order_rows(self, db, user):
        if user["role"] not in ("customer", "seller", "admin"):
            return []
        if user["role"] == "customer":
            orders = db.execute(
                "SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC LIMIT 100",
                (user["id"],),
            ).fetchall()
            for_order = "SELECT id,order_id,product_id,store_id,product_name,quantity,unit_price_paisa,line_total_paisa,status,courier_name,tracking_number,variant_id,variant_label FROM order_items WHERE order_id=? ORDER BY id"
            result = []
            for o in orders:
                its = [dict(i) for i in db.execute(for_order, (o["id"],))]
                states = [i["status"] for i in its]
                current = (
                    "cancelled"
                    if states and all(x == "cancelled" for x in states)
                    else (
                        "delivered"
                        if states
                        and all(x in ("delivered", "cancelled") for x in states)
                        else (
                            "shipped"
                            if "shipped" in states or "delivered" in states
                            else "processing" if "processing" in states else "placed"
                        )
                    )
                )
                result.append({**dict(o), "status": current, "items": its})
            return result
        if user["role"] == "seller":
            store = self.seller_store(db)
            if not store:
                return []
            rows = db.execute(
                """SELECT i.id item_id,i.order_id,i.product_id,i.product_name,i.quantity,
                i.unit_price_paisa,i.line_total_paisa,i.variant_label,i.status,o.created_at,o.customer_name,o.phone,
                o.delivery_address,o.payment_method,i.courier_name,i.tracking_number FROM order_items i JOIN orders o ON o.id=i.order_id
                WHERE i.store_id=? ORDER BY i.id DESC LIMIT 150""",
                (store["id"],),
            ).fetchall()
            return [dict(r) for r in rows]
        rows = db.execute(
            """SELECT i.id item_id,i.order_id,i.product_id,i.product_name,i.quantity,
            i.unit_price_paisa,i.line_total_paisa,i.variant_label,i.status,o.created_at,o.customer_name,o.phone,
            o.delivery_address,o.payment_method,i.courier_name,i.tracking_number,s.name store_name FROM order_items i
            JOIN orders o ON o.id=i.order_id JOIN stores s ON s.id=i.store_id
            ORDER BY i.id DESC LIMIT 250"""
        ).fetchall()
        return [dict(r) for r in rows]

    def chat_access(self, db, user, conversation):
        if not user or not conversation:
            return False
        if user["role"] == "customer":
            return user["id"] == conversation["customer_id"]
        if user["role"] == "admin":
            return conversation["kind"] == "support"
        if user["role"] == "seller" and conversation["kind"] == "seller":
            store = self.seller_store(db)
            return bool(store and store["id"] == conversation["store_id"])
        return False

    def download_invoice(self):
        """Download an order-scoped invoice in PDF or PNG; never exposes other sellers' lines."""
        from io import BytesIO

        args = parse_qs(urlsplit(self.path).query)
        try:
            order_id = int(args.get("order_id", ["0"])[0])
        except (ValueError, TypeError):
            return self.reply(400, {"error": "Invalid order ID"})
        fmt = args.get("format", ["pdf"])[0].lower()
        if order_id <= 0 or fmt not in ("pdf", "png"):
            return self.reply(400, {"error": "Choose PDF or PNG and a valid order ID"})
        with connect() as db:
            user = self.current_user(db)
            if not user:
                return self.reply(401, {"error": "Sign in required"})
            order = db.execute(
                "SELECT * FROM orders WHERE id=?", (order_id,)
            ).fetchone()
            if not order:
                return self.reply(404, {"error": "Order not found"})
            store = None
            if user["role"] == "customer":
                if order["customer_id"] != user["id"]:
                    return self.reply(403, {"error": "Not your order"})
            elif user["role"] == "seller":
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller store required"})
            elif user["role"] != "admin":
                return self.reply(403, {"error": "Not authorized"})
            sql = """SELECT i.product_name,i.variant_label,i.quantity,i.unit_price_paisa,i.line_total_paisa,i.status,
                        s.name store_name FROM order_items i JOIN stores s ON s.id=i.store_id
                        WHERE i.order_id=?"""
            params = [order_id]
            if store:
                sql += " AND i.store_id=?"
                params.append(store["id"])
            lines = [dict(x) for x in db.execute(sql + " ORDER BY i.id", params)]
            if not lines:
                return self.reply(
                    403, {"error": "No order items available for this account"}
                )
            # Snapshot item prices, not current catalog prices. Exclude cancelled lines from amount due.
            subtotal = sum(
                x["line_total_paisa"] for x in lines if x["status"] != "cancelled"
            )
            # Multi-seller invoice cannot allocate shared shipping without an explicit policy.
            shipping = (
                order["shipping_paisa"]
                if not store and any(x["status"] != "cancelled" for x in lines)
                else 0
            )
            total = subtotal + shipping
            invoice = {
                "id": order_id,
                "date": order["created_at"],
                "buyer": order["customer_name"],
                "seller": store["name"] if store else "BongoraBD marketplace",
                "items": lines,
                "subtotal": subtotal,
                "shipping": shipping,
                "total": total,
                "payment": order["payment_method"],
                "phone": order["phone"],
                "address": order["delivery_address"],
                "shipping_note": (
                    "Shared order shipping is excluded from this seller-scoped copy."
                    if store
                    else "Shipping is excluded if every order line is cancelled."
                ),
            }
        try:
            from invoice_export import render_invoice

            raw, mime = render_invoice(invoice, fmt)
        except ImportError:
            return self.reply(
                503,
                {
                    "error": "Invoice libraries missing. Install: python -m pip install -r requirements-invoice.txt"
                },
            )
        except Exception:
            return self.reply(500, {"error": "Invoice rendering failed"})
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header(
            "Content-Disposition",
            f'attachment; filename="BongoraBD-Invoice-{order_id}.{fmt}"',
        )
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(raw)

    def do_HEAD(self):
        original = self.wfile
        self._head_response = True
        try:
            self.do_GET()
        finally:
            self.wfile = original
            self._head_response = False

    def do_GET(self):
        import account_security

        account_security.touch_request(self, connect)
        route = urlsplit(self.path).path
        if not account_security.require_recent(self, route, connect, read=True):
            return
        import growth_tools

        if growth_tools.public(self, route, connect):
            return
        import security_center

        if security_center.handle(self, route, connect, ROOT):
            return
        if route.startswith("/p/"):
            import discovery
            from urllib.parse import unquote

            match = re.fullmatch(r"/p/(\d+)/([^/]+)", route)
            if not match:
                return self.send_error(404)
            with connect() as db:
                product = db.execute(
                    "SELECT id,name FROM available_products WHERE id=? AND status='approved'",
                    (int(match[1]),),
                ).fetchone()
                if not product:
                    return self.send_error(404)
                try:
                    suffix = discovery.variant_query(self.path)
                except ValueError:
                    return self.send_error(400)
                expected = discovery.path(db, product)
                if unquote(route) != unquote(expected):
                    known = db.execute(
                        "SELECT 1 FROM discovery_slugs WHERE product_id=? AND slug=?",
                        (product["id"], unquote(match[2])),
                    ).fetchone()
                    if not known:
                        return self.send_error(404)
                    self.send_response(301)
                    self.send_header("Location", expected + suffix)
                    self.end_headers()
                    return
            original = self.path
            self.path = (
                "/product.html?id=" + str(product["id"]) + suffix.replace("?", "&")
            )
            try:
                return self.render_catalog("/product.html")
            finally:
                self.path = original
        if route == "/product.html":
            import discovery

            try:
                pid = int(parse_qs(urlsplit(self.path).query).get("id", ["0"])[0])
            except ValueError:
                return self.send_error(400)
            with connect() as db:
                product = db.execute(
                    "SELECT id,name FROM available_products WHERE id=? AND status='approved'",
                    (pid,),
                ).fetchone()
            if not product:
                return self.send_error(404)
            try:
                suffix = discovery.variant_query(self.path)
            except ValueError:
                return self.send_error(400)
            with connect() as db:
                target = discovery.path(db, product) + suffix
            self.send_response(301)
            self.send_header("Location", target)
            self.end_headers()
            return
        if route == "/api/catalog":
            import catalog_browse

            try:
                with connect() as db:
                    body, title, desc, canonical, robots = catalog_browse.listing(
                        self, db, self.base_url()
                    )
                # API HTML is built by the same SSR renderer, with the same escaped inputs.
                body = decorate_page(
                    "<html><head></head><body>" + body + "</body></html>",
                    "/api/catalog",
                )
                body = re.search(r"<body>(.*)</body>", body, re.S)[1]
                return self.reply(
                    200, {"html": body, "canonical": canonical, "robots": robots}
                )
            except ValueError as e:
                return self.reply(400, {"error": str(e)})
            except LookupError as e:
                return self.reply(404, {"error": str(e)})
        if route == "/customer.html":
            self.send_response(302)
            self.send_header("Location", "/profile.html")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        if route == "/store.html":
            import business

            return business.render_store(self, connect)
        if route == "/healthz":
            try:
                with connect() as db:
                    db.execute("SELECT 1").fetchone()
            except sqlite3.Error:
                return self.reply(503, {"status": "unavailable"})
            return self.reply(200, {"status": "ok", "version": APP_VERSION})
        if not self.authorize_api(route):
            return
        import workspace_services
        import experience
        import business
        import discovery, team, store_governance
        import account_security
        import account_recovery

        if account_recovery.handle(
            self, route, None, connect, make_password, verify_password
        ):
            return
        if account_security.handle(self, route, None, connect, verify_password):
            return
        if team.handle(self, route, None, connect, make_password, verify_password):
            return
        import seller_staff

        if seller_staff.handle(
            self, route, None, connect, make_password, verify_password
        ):
            return
        if store_governance.handle(self, route, None, connect):
            return
        if discovery.handle(self, route, None, connect):
            return
        if notifications.handle(self, route, None, connect):
            return
        if business.handle_get(self, route, connect):
            return
        if experience.handle_get(self, route, connect):
            return
        import marketing_local

        if marketing_local.handle(self, route, None, connect):
            return
        import editorial_links

        if editorial_links.handle(self, route, None, connect):
            return
        import technical_seo

        if technical_seo.handle(self, route, None, connect):
            return
        import campaigns

        if campaigns.handle(self, route, None, connect):
            return
        import coupons

        if coupons.handle(self, route, None, connect):
            return
        import bulk_products

        if bulk_products.handle(self, route, None, connect):
            return
        import financial_approvals

        if financial_approvals.handle(self, route, None, connect):
            return
        import private_files

        if private_files.handle(
            self,
            route,
            None,
            connect,
            IMAGES,
            min(PUBLIC_MEDIA_QUOTA_BYTES, LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES),
            LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES,
        ):
            return
        import account_control

        if account_control.handle(self, route, None, connect):
            return
        if growth_tools.handle(self, route, None, connect, IMAGES):
            return
        if workspace_services.handle_get(self, route, connect):
            return
        if services.handle_get(self, route, connect):
            return
        if route == "/api/chat/stores":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                stores = db.execute(
                    "SELECT id,name FROM stores ORDER BY name LIMIT 300"
                ).fetchall()
                return self.reply(200, {"stores": [dict(x) for x in stores]})
        if route == "/api/chat/conversations":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign in required"})
                rows = db.execute(
                    """SELECT c.id,c.kind,c.store_id,c.customer_id,c.created_at,
                    s.name store_name,u.fullname customer_name FROM conversations c
                    LEFT JOIN stores s ON s.id=c.store_id JOIN users u ON u.id=c.customer_id
                    ORDER BY c.id DESC LIMIT 300"""
                ).fetchall()
                return self.reply(
                    200,
                    {
                        "conversations": [
                            dict(r) for r in rows if self.chat_access(db, user, r)
                        ]
                    },
                )
        if route == "/api/chat/messages":
            with connect() as db:
                user = self.current_user(db)
                try:
                    cid = int(
                        __import__("urllib.parse", fromlist=["parse_qs"])
                        .parse_qs(urlsplit(self.path).query)
                        .get("conversation_id", ["0"])[0]
                    )
                except ValueError:
                    return self.reply(400, {"error": "Invalid conversation"})
                c = db.execute(
                    "SELECT * FROM conversations WHERE id=?", (cid,)
                ).fetchone()
                if not self.chat_access(db, user, c):
                    return self.reply(403, {"error": "Chat access denied"})
                rows = db.execute(
                    """SELECT m.id,m.sender_id,u.fullname sender_name,m.body,m.created_at
                    FROM chat_messages m JOIN users u ON u.id=m.sender_id
                    WHERE m.conversation_id=? ORDER BY m.id DESC LIMIT 100""",
                    (cid,),
                ).fetchall()
                return self.reply(200, {"messages": [dict(r) for r in reversed(rows)]})
        if route == "/api/seller/categories":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "seller":
                    return self.reply(403, {"error": "Seller access required"})
                cats = self.public_categories(db)
                return self.reply(200, {"categories": [dict(r) for r in cats]})
        if route == "/api/seller/category-requests":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "seller":
                    return self.reply(403, {"error": "Seller access required"})
                rows = db.execute(
                    "SELECT id,name,parent_id,status,created_at FROM seller_category_requests WHERE seller_id=? ORDER BY id DESC LIMIT 100",
                    (user["id"],),
                ).fetchall()
                return self.reply(200, {"requests": [dict(r) for r in rows]})
        if route == "/api/admin/storage-usage":
            import storage_usage

            try:
                with connect() as db:
                    user = self.current_user(db)
                    if not user or user["role"] != "admin":
                        return self.reply(403, {"error": "Admin access required"})
                    report = storage_usage.usage_report(
                        db,
                        IMAGES,
                        IMAGES.parent / "private",
                        public_hard_limit_bytes=PUBLIC_MEDIA_QUOTA_BYTES,
                        suspend_at_bytes=min(
                            PUBLIC_MEDIA_QUOTA_BYTES,
                            LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES,
                        ),
                        free_space_reserve_bytes=LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES,
                    )
            except (OSError, sqlite3.Error):
                return self.reply(
                    503, {"error": "Local storage usage is temporarily unavailable"}
                )
            return self.reply(200, report)
        if route == "/api/admin/category-requests":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                rows = db.execute(
                    "SELECT r.id,r.name,r.parent_id,r.status,r.created_at,COALESCE(c.name,'Unknown main category') parent_name,u.fullname seller_name FROM seller_category_requests r LEFT JOIN marketplace_categories c ON c.id=r.parent_id LEFT JOIN users u ON u.id=r.seller_id ORDER BY r.id DESC LIMIT 200"
                ).fetchall()
                return self.reply(200, {"requests": [dict(r) for r in rows]})
        if route == "/api/admin/categories":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                rows = db.execute(
                    "SELECT id,name,description,icon,position,visible,image_name,parent_id FROM marketplace_categories ORDER BY position,name"
                ).fetchall()
                return self.reply(200, {"categories": [dict(r) for r in rows]})
        if route == "/api/admin/backup":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
            import io

            payload = io.BytesIO()
            with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED) as z:
                # SQLite online backup is transaction-consistent even in WAL mode.
                import tempfile

                with tempfile.TemporaryDirectory() as tmp:
                    target = Path(tmp) / "bongora.sqlite3"
                    with connect() as src, closing(sqlite3.connect(target)) as dest:
                        src.backup(dest)
                    z.write(target, "backend/bongora.sqlite3")
                if IMAGES.exists():
                    for photo in IMAGES.iterdir():
                        if photo.is_file() and re.fullmatch(
                            r"[a-f0-9]{32}\.(?:png|jpg|webp)", photo.name
                        ):
                            z.write(photo, "backend/uploads/" + photo.name)
                if SETUP_KEY_FILE.exists():
                    z.write(SETUP_KEY_FILE, "backend/admin_setup_key.txt")
            raw = payload.getvalue()
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header(
                "Content-Disposition", 'attachment; filename="BongoraBD_Backup.zip"'
            )
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            return self.wfile.write(raw)
        if route == "/api/admin/banners":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                rows = db.execute(
                    "SELECT * FROM homepage_banners ORDER BY position,id"
                ).fetchall()
                return self.reply(200, {"banners": [dict(r) for r in rows]})
        if route == "/api/admin/website-settings":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                return self.reply(200, {"settings": self.website_settings(db)})
        if route == "/api/admin/website-products":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                rows = db.execute(
                    "SELECT id,name,category FROM products WHERE status='approved' ORDER BY id DESC LIMIT 200"
                ).fetchall()
                return self.reply(200, {"products": [dict(x) for x in rows]})
        if route == "/api/wishlist/status":
            try:
                ids = parse_qs(urlsplit(self.path).query).get("ids", [""])[0].split(",")
                if not 1 <= len(ids) <= 100 or any(
                    not i.isdigit() or len(i) > 12 or int(i) <= 0 for i in ids
                ):
                    raise ValueError()
                ids = list(set(map(int, ids)))
            except ValueError:
                return self.reply(400, {"error": "Provide 1–100 valid product IDs"})
            with connect() as db:
                user = self.current_user(db)
                saved = (
                    [
                        r[0]
                        for r in db.execute(
                            "SELECT product_id FROM wishlists WHERE user_id=? AND product_id IN ("
                            + ",".join("?" for _ in ids)
                            + ")",
                            [user["id"]] + ids,
                        )
                    ]
                    if user and user["role"] == "customer"
                    else []
                )
                return self.reply(
                    200, {"role": user["role"] if user else None, "saved_ids": saved}
                )
        if route == "/api/wishlist":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                rows = db.execute(
                    """SELECT p.id,p.name,p.category,p.price_paisa,p.stock,p.image_name,s.name store_name
                    FROM wishlists w JOIN available_products p ON p.id=w.product_id
                    JOIN stores s ON s.id=p.store_id
                    WHERE w.user_id=? AND p.status='approved' ORDER BY w.created_at DESC,p.id DESC LIMIT 200""",
                    (user["id"],),
                ).fetchall()
                return self.reply(200, {"products": [dict(x) for x in rows]})
        if route == "/api/admin/support/users":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin required"})
                q = parse_qs(urlsplit(self.path).query)
                term = q.get("q", [""])[0].strip()[:80]
                role = q.get("role", [""])[0]
                if role not in ("", "customer", "seller", "seller_pending", "admin"):
                    return self.reply(400, {"error": "Invalid role"})
                where = ["1=1"]
                args = [int(time.time())]
                if term:
                    where.append(
                        "(u.fullname LIKE ? OR u.email LIKE ? OR CAST(u.id AS TEXT)=?)"
                    )
                    args.extend(["%" + term + "%", "%" + term + "%", term])
                if role:
                    where.append("u.role=?")
                    args.append(role)
                rows = db.execute(
                    """SELECT u.id,u.fullname,u.email,u.role,u.created_at,
                    (SELECT MAX(s.expires_at) FROM sessions s WHERE s.user_id=u.id AND s.expires_at>?) AS active_session_until,
                    (SELECT COUNT(*) FROM orders o WHERE o.customer_id=u.id) AS order_count
                    FROM users u WHERE """
                    + " AND ".join(where)
                    + " ORDER BY u.id DESC LIMIT 100",
                    args,
                ).fetchall()
                return self.reply(200, {"users": [dict(x) for x in rows]})
        if route == "/api/admin/support/audit":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin required"})
                rows = db.execute(
                    "SELECT id,event,actor,target_id,created_at FROM audit_events ORDER BY id DESC LIMIT 100"
                ).fetchall()
                return self.reply(200, {"events": [dict(x) for x in rows]})
        if route == "/api/seller/inventory.csv":
            import csv
            from io import StringIO

            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "seller":
                    return self.reply(403, {"error": "Seller required"})
                store = db.execute(
                    "SELECT id FROM stores WHERE user_id=?", (user["id"],)
                ).fetchone()
                if not store:
                    return self.reply(404, {"error": "Store not found"})
                products = db.execute(
                    "SELECT id,name,category,status,price_paisa,stock,created_at FROM products WHERE store_id=? ORDER BY id DESC LIMIT 10000",
                    (store["id"],),
                ).fetchall()
            output = StringIO(newline="")
            writer = csv.writer(output)
            writer.writerow(
                ["ID", "Product", "Category", "Status", "Price BDT", "Stock", "Created"]
            )
            for x in products:
                writer.writerow(
                    [
                        csv_cell(v)
                        for v in [
                            x["id"],
                            x["name"],
                            x["category"],
                            x["status"],
                            f'{x["price_paisa"]/100:.2f}',
                            x["stock"],
                            x["created_at"],
                        ]
                    ]
                )
            raw = ("\ufeff" + output.getvalue()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header(
                "Content-Disposition", 'attachment; filename="bongorabd_inventory.csv"'
            )
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            return self.wfile.write(raw)
        if route == "/api/version":
            return self.reply(
                200,
                {
                    "version": APP_VERSION,
                    "seller_registration": "separate",
                    "customer_signin_required": False,
                },
            )
        if route == "/robots.txt":
            return self.send_text(
                "User-agent: *\nDisallow: /api/\nDisallow: /admin.html\nDisallow: /seller.html\nDisallow: /customer.html\nDisallow: /signin.html\nDisallow: /signup.html\nDisallow: /become-seller.html\nDisallow: /seller-signin.html\nSitemap: "
                + self.base_url()
                + "/sitemap.xml\n",
                "text/plain; charset=utf-8",
            )
        if route in (
            "/sitemap.xml",
            "/sitemap-products.xml",
            "/sitemap-pages.xml",
            "/sitemap-journal.xml",
        ):
            import discovery

            try:
                with connect() as db:
                    xml = discovery.sitemap(self, db, route)
            except (ValueError, LookupError):
                return self.send_error(404)
            return self.send_text(xml, "application/xml; charset=utf-8")
        if route in ("/products.html", "/product.html"):
            return self.render_catalog(route)
        if route == "/api/personalization":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer Sign In required"})
                settings = db.execute(
                    "SELECT enabled FROM customer_preferences WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                searches = db.execute(
                    "SELECT term,created_at FROM customer_searches WHERE user_id=? ORDER BY id DESC LIMIT 30",
                    (user["id"],),
                ).fetchall()
                return self.reply(
                    200,
                    {
                        "enabled": bool(settings["enabled"]) if settings else False,
                        "searches": [dict(x) for x in searches],
                    },
                )
        if route == "/api/cart/quote":
            return self.reply(405, {"error": "Use POST for cart quote"})
        if route == "/api/invoice":
            return self.download_invoice()
        if route == "/api/orders/history":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign in required"})
                try:
                    item_id = int(
                        parse_qs(urlsplit(self.path).query).get("item_id", [""])[0]
                    )
                    if item_id <= 0:
                        raise ValueError()
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid order item"})
                item = db.execute(
                    """SELECT i.id,i.store_id,o.customer_id FROM order_items i
                    JOIN orders o ON o.id=i.order_id WHERE i.id=?""",
                    (item_id,),
                ).fetchone()
                if not item:
                    return self.reply(404, {"error": "Order item not found"})
                permitted = user["role"] == "admin" or (
                    user["role"] == "customer" and item["customer_id"] == user["id"]
                )
                if user["role"] == "seller":
                    store = self.seller_store(db)
                    permitted = bool(store and store["id"] == item["store_id"])
                if not permitted:
                    return self.reply(403, {"error": "Access denied"})
                events = db.execute(
                    """SELECT h.old_status,h.new_status,h.created_at,u.role actor_role FROM order_status_history h LEFT JOIN users u ON u.id=h.actor_id
                    WHERE h.order_item_id=? ORDER BY h.id ASC LIMIT 200""",
                    (item_id,),
                ).fetchall()
                return self.reply(
                    200,
                    {
                        "history": [dict(x) for x in events],
                        "shipments": [
                            dict(r)
                            for r in db.execute(
                                "SELECT courier_name,tracking_number,created_at FROM shipment_history WHERE item_id=? ORDER BY id LIMIT 200",
                                (item_id,),
                            )
                        ],
                    },
                )
        if route == "/api/orders":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign in required"})
                return self.reply(200, {"orders": self.order_rows(db, user)})
        if route == "/api/customer/profile":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                row = db.execute(
                    "SELECT phone,delivery_address,delivery_zone FROM customer_profiles WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                return self.reply(
                    200,
                    {
                        "profile": {
                            "fullname": user["fullname"],
                            "email": user["email"],
                            **(
                                dict(row)
                                if row
                                else {
                                    "phone": "",
                                    "delivery_address": "",
                                    "delivery_zone": "outside",
                                }
                            ),
                        }
                    },
                )
        if route == "/api/me":
            import seller_staff

            with connect() as db:
                user = self.current_user(db)
                import team

                return self.reply(
                    200,
                    {
                        "user": dict(user) if user else None,
                        "staff": (
                            team.staff(db, user["id"])
                            if user and user["role"] == "employee"
                            else None
                        ),
                        "store_staff": (
                            seller_staff.member(db, user["id"])
                            if user and user["role"] == "seller_staff"
                            else None
                        ),
                    },
                )
        if route.startswith("/uploads/"):
            name = route[len("/uploads/") :]
            if not re.fullmatch(r"[a-f0-9]{32}\.(?:png|jpg|webp)", name):
                return self.send_error(404)
            file = IMAGES / name
            if not file.is_file():
                return self.send_error(404)
            raw = file.read_bytes()
            import storage_usage

            try:
                with connect() as db:
                    storage_usage.record(
                        db,
                        "public_read",
                        0 if self.command == "HEAD" else len(raw),
                    )
            except sqlite3.Error:
                return self.send_error(
                    503, "Local storage usage monitoring is unavailable"
                )
            self.send_response(200)
            self.send_header(
                "Content-Type",
                {".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"}[
                    file.suffix
                ],
            )
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
            self.end_headers()
            return self.wfile.write(raw)
        if route == "/api/product":
            try:
                product_id = int(parse_qs(urlsplit(self.path).query).get("id", [""])[0])
            except ValueError:
                return self.reply(400, {"error": "Invalid product ID"})
            with connect() as db:
                row = db.execute(
                    """SELECT p.id,p.product_code,p.name,p.category,p.description,p.price_paisa,p.stock,p.image_name,
                    s.id AS store_id,s.name AS store_name,s.seller_code FROM available_products p JOIN stores s ON s.id=p.store_id
                    WHERE p.id=? AND p.status='approved'""",
                    (product_id,),
                ).fetchone()
                if not row:
                    return self.reply(200, {"product": None})
                images, variants = self.product_options(db, product_id)
                return self.reply(
                    200,
                    {"product": {**dict(row), "images": images, "variants": variants}},
                )
        if route == "/api/products":
            with connect() as db:
                rows = db.execute(
                    """SELECT p.id,p.product_code,p.name,p.category,p.description,p.price_paisa,p.stock,p.image_name,
                    s.id AS store_id,s.name AS store_name,s.seller_code FROM available_products p JOIN stores s ON s.id=p.store_id
                    WHERE p.status='approved' ORDER BY p.id DESC LIMIT 1000"""
                ).fetchall()
                return self.reply(200, {"products": [dict(r) for r in rows]})
        if route == "/api/chatbot/business-info":
            import public_info

            about = public_info.content().get("about", {})
            english = about.get("en", []) if isinstance(about, dict) else []
            owner = next(
                (
                    paragraph[len("Website owner: ") : -1].strip()
                    for paragraph in english
                    if isinstance(paragraph, str)
                    and paragraph.startswith("Website owner: ")
                    and paragraph.endswith(".")
                ),
                "",
            )
            if not owner or len(owner) > 160:
                return self.reply(
                    503, {"error": "Verified business owner information is unavailable"}
                )
            return self.reply(
                200,
                {
                    "owner": owner,
                    "about_url": self.base_url() + "/info.html?topic=about",
                },
            )
        if route == "/api/chatbot/catalog":
            query = parse_qs(urlsplit(self.path).query)
            term = query.get("q", [""])[0].strip()[:100]
            browse = query.get("browse", ["false"])[0].lower() == "true"
            try:
                product_id = int(query.get("product_id", ["0"])[0] or 0)
                limit = int(query.get("limit", ["5"])[0])
            except ValueError:
                return self.reply(400, {"error": "Invalid catalog search"})
            if (
                product_id < 0
                or not 1 <= limit <= 10
                or (not term and not product_id and not browse)
            ):
                return self.reply(400, {"error": "Provide a product or search term"})
            with connect() as db:
                params = []
                where = ["p.status='approved'"]
                if product_id:
                    where.append("p.id=?")
                    params.append(product_id)
                elif term:
                    words = list(dict.fromkeys(re.findall(r"[\w-]+", term, re.UNICODE)))[:8]
                    if not words:
                        return self.reply(200, {"products": [], "alternatives": []})
                    matches = []
                    for word in words:
                        pattern = "%" + word + "%"
                        matches.append(
                            "(p.name LIKE ? COLLATE NOCASE OR p.product_code LIKE ? COLLATE NOCASE "
                            "OR p.category LIKE ? COLLATE NOCASE OR p.short_description LIKE ? COLLATE NOCASE "
                            "OR p.description LIKE ? COLLATE NOCASE OR s.name LIKE ? COLLATE NOCASE)"
                        )
                        params.extend([pattern] * 6)
                    where.append("(" + " OR ".join(matches) + ")")
                available_stock_sql = """CASE WHEN EXISTS(
                    SELECT 1 FROM product_variants existing WHERE existing.product_id=p.id)
                    THEN COALESCE((SELECT SUM(v.stock) FROM product_variants v
                        WHERE v.product_id=p.id AND v.active=1),0)
                    ELSE p.stock END"""
                select = f"""SELECT p.id,p.product_code,p.name,p.category,p.description,
                    p.price_paisa,p.stock,p.image_name,s.id store_id,s.name store_name,s.seller_code,
                    {available_stock_sql} available_stock
                    FROM available_products p JOIN stores s ON s.id=p.store_id WHERE """
                rows = db.execute(
                    select
                    + " AND ".join(where)
                    + " ORDER BY (p.stock>0) DESC,p.id DESC LIMIT ?",
                    params + [limit],
                ).fetchall()

                def catalog_product(row):
                    product = dict(row)
                    images, variants = self.product_options(db, row["id"])
                    image_name = (
                        images[0]["image_name"]
                        if images
                        else row["image_name"]
                    )
                    product["available"] = row["available_stock"] > 0
                    product["image_url"] = (
                        "/uploads/" + quote(image_name)
                        if image_name
                        else ""
                    )
                    product["url"] = "/product.html?id=" + str(row["id"])
                    product["variants"] = [
                        {
                            "size": variant["size"],
                            "color": variant["color"],
                            "model": variant["model"],
                            "price_paisa": variant["price_paisa"],
                            "stock": variant["stock"],
                        }
                        for variant in variants[:20]
                    ]
                    return product

                products = [catalog_product(row) for row in rows]
                alternatives = []
                out_of_stock = next(
                    (row for row in rows if row["available_stock"] == 0), None
                )
                if out_of_stock:
                    alternative_rows = db.execute(
                        select
                        + f"""p.status='approved' AND p.category=? AND p.id<>? AND
                        ({available_stock_sql})>0
                        ORDER BY p.id DESC LIMIT 3""",
                        (out_of_stock["category"], out_of_stock["id"]),
                    ).fetchall()
                    alternatives = [catalog_product(row) for row in alternative_rows]
                return self.reply(
                    200,
                    {"products": products, "alternatives": alternatives},
                )
        if route == "/api/seller/products":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "seller":
                    return self.reply(403, {"error": "Seller access required."})
                rows = db.execute(
                    """SELECT p.id,p.product_code,p.name,p.category,p.description,p.price_paisa,p.stock,p.status,p.image_name,p.rejection_reason,s.seller_code
                    FROM products p JOIN stores s ON s.id=p.store_id
                    WHERE s.id=? ORDER BY p.id DESC LIMIT 1000""",
                    (self.seller_store(db)["id"],),
                ).fetchall()
                return self.reply(200, {"products": [dict(r) for r in rows]})
        if route == "/api/seller/product-options":
            try:
                pid = int(parse_qs(urlsplit(self.path).query).get("id", ["0"])[0])
            except (TypeError, ValueError):
                return self.reply(400, {"error": "Invalid product"})
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required"})
                p = db.execute(
                    "SELECT * FROM products WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                ).fetchone()
                if not p:
                    return self.reply(404, {"error": "Product not found"})
                images, variants = self.product_options(db, pid)
                return self.reply(
                    200, {"product": dict(p), "images": images, "variants": variants}
                )
        if route == "/api/admin/setup-status":
            with connect() as db:
                active = db.execute(
                    "SELECT 1 FROM users WHERE role='admin' LIMIT 1"
                ).fetchone()
            return self.reply(200, {"setup_available": not bool(active)})
        if route == "/api/admin/products":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required."})
                rows = db.execute(
                    """SELECT p.id,p.product_code,p.name,p.category,p.description,p.price_paisa,p.stock,p.image_name,
                    p.status,p.rejection_reason,s.name AS store_name,s.seller_code FROM products p JOIN stores s ON s.id=p.store_id
                    ORDER BY p.id DESC LIMIT 100"""
                ).fetchall()
                return self.reply(200, {"products": [dict(r) for r in rows]})
        if route == "/api/admin/sellers":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required."})
                rows = db.execute(
                    """SELECT s.id,s.name,s.category,s.about,s.created_at,
                    u.fullname,u.email,(SELECT COUNT(*) FROM products p WHERE p.store_id=s.id) AS product_count
                    FROM stores s JOIN users u ON u.id=s.user_id ORDER BY s.id DESC LIMIT 200"""
                ).fetchall()
                return self.reply(200, {"sellers": [dict(r) for r in rows]})
        if route == "/api/admin/applications":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required."})
                apps = db.execute(
                    """SELECT a.id,a.shop,a.category,a.about,a.phone,a.status,a.submitted_at,
                    u.email,u.fullname FROM seller_applications a JOIN users u ON a.user_id=u.id
                    ORDER BY a.id DESC LIMIT 100"""
                ).fetchall()
                return self.reply(200, {"applications": [dict(x) for x in apps]})
        if route == "/api/seller/store":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "seller":
                    return self.reply(403, {"error": "Seller approval required."})
                store = db.execute(
                    "SELECT id,name,category,about,created_at FROM stores WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                return self.reply(200, {"store": dict(store) if store else None})
        if route == "/api/seller-status":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "আগে Sign In করুন।"})
                app = db.execute(
                    "SELECT id,shop,status,submitted_at FROM seller_applications WHERE user_id=?",
                    (user["id"],),
                ).fetchone()
                return self.reply(200, {"application": dict(app) if app else None})
        if route in ("/", "/index.html"):
            return self.render_home()
        if route == "/info.html":
            import public_info

            return public_info.render(self, FRONTEND)
        if route == "/category.html":
            return self.render_category()
        if route.startswith("/assets/categories/"):
            name = route.rsplit("/", 1)[-1]
            if not re.fullmatch(
                r"(?:fashion|electronics|home|beauty|groceries|sports|books|baby|automotive|health|jewelry|pets|general)\.webp",
                name,
            ):
                return self.send_error(404)
            file = FRONTEND / "assets/categories" / name
            if not file.is_file():
                return self.send_error(404)
            raw = file.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "image/webp")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "public, max-age=604800")
            self.end_headers()
            return self.wfile.write(raw)
        if route.startswith("/fonts/"):
            name = route[len("/fonts/") :]
            if name not in (
                "montserrat-variable.woff2",
                "noto-sans-bengali-variable.woff2",
            ) and not re.fullmatch(
                r"(?:inter-latin-(?:400|500|600|700|800)|hind-siliguri-bengali-(?:400|500|600|700)|noto-sans-arabic-arabic-(?:400|600)|noto-sans-devanagari-devanagari-(?:400|600))-normal\.woff2",
                name,
            ):
                return self.send_error(404)
            font = FRONTEND / "fonts" / name
            if not font.is_file():
                return self.send_error(404)
            raw = font.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "font/woff2")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "public, max-age=604800")
            self.end_headers()
            return self.wfile.write(raw)
        if route == "/chatbot-widget.js":
            if not CHATBOT_WIDGET.is_file():
                return self.send_error(404)
            raw = CHATBOT_WIDGET.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "public, max-age=300")
            self.end_headers()
            return self.wfile.write(raw)
        filename = route.lstrip("/")
        # Explicit allowlist: never expose database, backend, or documentation.
        if filename not in {
            "index.html",
            "assets/homepage-hero-premium.png",
            "signin.html",
            "signup.html",
            "become-seller.html",
            "seller-signin.html",
            "seller-pending.html",
            "seller-pending.js",
            "auth.css",
            "auth.js",
            "admin.html",
            "admin-login.html",
            "admin-setup.html",
            "admin-setup.js",
            "seller.html",
            "dashboard.css",
            "home.js",
            "product-detail.js",
            "market.css",
            "dashboard-modern.css",
            "dashboard-v2.css",
            "dashboard-v2.js",
            "website-manager.js",
            "personalization.js",
            "cart.html",
            "cart.js",
            "orders.html",
            "orders.js",
            "cart.css",
            "profile.html",
            "profile.js",
            "chat.html",
            "account-nav.js",
            "wishlist.html",
            "wishlist.js",
            "wishlist-product.js",
            "premium-v085.css",
            "website-v087.css",
            "slider-v087.js",
            "advanced-product.html",
            "advanced-product.js",
            "advanced-product.css",
            "admin-category-requests.html",
            "admin-category-requests.js",
            "product-variants.css",
            "category-premium.css",
            "category-premium.js",
            "account-security.html",
            "account-security.js",
            "reauth.js",
            "account-recovery.html",
            "account-recovery.js",
            "admin-support.html",
            "admin-support.js",
            "inquiries.html",
            "inquiries.js",
            "reviews.js",
            "service-center.html",
            "service-center.css",
            "design-system.css",
            "shared-nav.js",
            "workspace.html",
            "workspace.js",
            "seo-tools.html",
            "seo-tools.js",
            "editorial.js",
            "security-center.html",
            "security-center.js",
            "accounts.html",
            "accounts.js",
            "private-documents.html",
            "private-documents.js",
            "bulk-products.html",
            "bulk-products.js",
            "seller-staff.html",
            "seller-staff.js",
            "campaigns.html",
            "campaigns.js",
            "unsubscribe.html",
            "unsubscribe.js",
            "financial-approvals.html",
            "financial-approvals.js",
            "marketing.js",
            "experience.css",
            "404.css",
            "i18n.js",
            "i18n-bn.json",
            "i18n-hi.json",
            "i18n-ar.json",
            "support-inbox.js",
            "operations.js",
            "info.html",
            "finance.html",
            "info.js",
            "moderation.html",
            "moderation.js",
            "store.html",
            "store.js",
            "business.html",
            "business.js",
            "notifications.html",
            "notifications.js",
            "ui-core.js",
            "polish.css",
            "workspace-ui.js",
            "mobile-nav.js",
            "discovery.css",
            "theme.css",
            "theme.js",
            "catalogue.js",
            "seller-seo.js",
            "seo-template.js",
            "team.html",
            "team.js",
            "team.css",
            "store-requests.html",
            "store-settings.js",
            "identity-nav.js",
        }:
            self.send_error(404)
            return
        file = FRONTEND / filename
        if not file.is_file():
            return self.send_error(404)
        content = file.read_bytes()
        if file.suffix == ".html":
            content = self.secure_html(
                decorate_page(
                    seo_static(content.decode("utf-8"), filename, self.base_url()),
                    route,
                )
            ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", MIME[file.suffix])
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Cache-Control",
            "no-store" if file.suffix == ".html" else "public, max-age=300",
        )
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        # Acknowledge writes after connection contexts commit successfully.
        self._defer_reply = True
        self._pending_reply = None
        try:
            import account_security

            account_security.touch_request(self, connect)
            self.handle_post_request()
        except sqlite3.OperationalError:
            self._pending_reply = (
                503,
                {
                    "error": "Database busy or unavailable. Retry safely with the same checkout key."
                },
                None,
            )
        except services.Invalid as error:
            self._pending_reply = (
                error.status,
                {"error": str(error)},
                None,
            )
        except Exception:
            import logging

            logging.exception("Request failed for %s", urlsplit(self.path).path)
            self._pending_reply = (
                500,
                {"error": "Request failed. Contact support if the problem persists."},
                None,
            )
        finally:
            self._defer_reply = False
        if self._pending_reply:
            if 200 <= self._pending_reply[0] < 300:
                import public_cache

                public_cache.invalidate()
            self.reply(*self._pending_reply)

    def handle_post_request(self):
        route = urlsplit(self.path).path
        if not self.allow_auth_attempt(route):
            return
        if not self.require_origin():
            return self.reply(403, {"error": "Invalid request origin."})
        try:
            data = self.body()
        except (ValueError, json.JSONDecodeError):
            return self.reply(400, {"error": "অনুরোধের তথ্য সঠিক নয়।"})
        if not self.allow_account_attempt(route, data):
            return
        if not self.authorize_api(route):
            return
        import account_security

        if not account_security.require_recent(self, route, connect):
            return
        if route in (
            "/api/signup",
            "/api/seller-register",
            "/api/admin/first-setup",
            "/api/team/create",
            "/api/team/reset-password",
        ):
            try:
                import password_policy

                password_policy.validate(data.get("password"))
            except ValueError as err:
                return self.reply(400, {"error": str(err)})
        import workspace_services
        import experience
        import business

        if route.startswith("/api/admin-mfa/"):
            try:
                with connect() as db:
                    user = services.user_required(self, db, ("admin",))
                    db.execute("BEGIN IMMEDIATE")
                    result = admin_mfa.handle(
                        self, route.rsplit("/", 1)[-1], data, db, user, verify_password
                    )
                return self.reply(200, result)
            except services.Invalid as e:
                return self.reply(e.status, {"error": str(e)})
        if route == "/api/account/mfa":
            try:
                with connect() as db:
                    user = services.user_required(self, db, ("customer",))
                    db.execute("BEGIN IMMEDIATE")
                    result = admin_mfa.handle(
                        self, data.get("action"), data, db, user, verify_password
                    )
                return self.reply(200, result)
            except services.Invalid as e:
                return self.reply(e.status, {"error": str(e)})
        import discovery, team, store_governance
        import account_security
        import account_recovery

        if account_recovery.handle(
            self, route, data, connect, make_password, verify_password
        ):
            return
        if account_security.handle(self, route, data, connect, verify_password):
            return
        import coupons

        if coupons.handle(self, route, data, connect):
            return
        if team.handle(self, route, data, connect, make_password, verify_password):
            return
        import seller_staff

        if seller_staff.handle(
            self, route, data, connect, make_password, verify_password
        ):
            return
        if store_governance.handle(self, route, data, connect):
            return
        if discovery.handle(self, route, data, connect):
            return
        if notifications.handle(self, route, data, connect):
            return
        if business.handle_post(self, route, data, connect):
            return
        if experience.handle_post(self, route, data, connect):
            return
        import growth_tools
        import marketing_local

        if marketing_local.handle(self, route, data, connect):
            return
        import editorial_links

        if editorial_links.handle(self, route, data, connect):
            return
        import technical_seo

        if technical_seo.handle(self, route, data, connect):
            return
        import campaigns

        if campaigns.handle(self, route, data, connect):
            return
        import bulk_products

        if bulk_products.handle(self, route, data, connect):
            return
        import financial_approvals

        if financial_approvals.handle(self, route, data, connect):
            return
        import private_files

        if private_files.handle(
            self,
            route,
            data,
            connect,
            IMAGES,
            min(PUBLIC_MEDIA_QUOTA_BYTES, LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES),
            LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES,
        ):
            return
        import account_control

        if account_control.handle(self, route, data, connect):
            return
        if growth_tools.handle(self, route, data, connect, IMAGES):
            return
        if workspace_services.handle_post(self, route, data, connect):
            return
        if services.handle_post(self, route, data, connect):
            return
        if route == "/api/account/change-password":
            old = data.get("current_password", "")
            new = data.get("new_password", "")
            if (
                not isinstance(old, str)
                or not isinstance(new, str)
                or not 8 <= len(new) <= 128
                or old == new
            ):
                return self.reply(
                    400, {"error": "Use a different password of 8-128 characters"}
                )
            try:
                import password_policy

                password_policy.validate(new)
            except ValueError as err:
                return self.reply(400, {"error": str(err)})
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign in required"})
                record = db.execute(
                    "SELECT password_hash FROM users WHERE id=?", (user["id"],)
                ).fetchone()
                if not record or not verify_password(old, record["password_hash"]):
                    return self.reply(403, {"error": "Current password is incorrect"})
                db.execute(
                    "UPDATE users SET password_hash=? WHERE id=?",
                    (make_password(new), user["id"]),
                )
                db.execute(
                    "UPDATE employees SET must_change_password=0,updated_at=? WHERE user_id=?",
                    (now(), user["id"]),
                )
                db.execute(
                    "UPDATE seller_staff SET must_change_password=0,updated_at=? WHERE user_id=?",
                    (now(), user["id"]),
                )
                db.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    ("password_changed", f"user_{user['id']}", user["id"], now()),
                )
            return self.reply(
                200,
                {"message": "Password updated. Please sign in again."},
                f"{COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
            )
        if route == "/api/admin/banners/save":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                try:
                    bid = int(data.get("id", 0))
                    position = int(data.get("position", 100))
                    visible = int(data.get("visible", 1))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid banner fields"})
                title = str(data.get("title", "")).strip()
                desc = str(data.get("description", "")).strip()
                label = str(data.get("button_label", "Shop now")).strip()
                url = str(data.get("button_url", "/products.html")).strip()
                if not (
                    0 <= bid
                    and 2 <= len(title) <= 120
                    and len(desc) <= 500
                    and 1 <= len(label) <= 40
                    and 0 <= position <= 9999
                    and visible in (0, 1)
                ):
                    return self.reply(400, {"error": "Invalid banner data"})
                if not (
                    url.startswith("/")
                    and not url.startswith("//")
                    and re.fullmatch(r"/[a-zA-Z0-9_/?=&%#.-]{0,180}", url)
                ):
                    return self.reply(
                        400, {"error": "Banner link must be a safe local path"}
                    )
                old = (
                    db.execute(
                        "SELECT image_name FROM homepage_banners WHERE id=?", (bid,)
                    ).fetchone()
                    if bid
                    else None
                )
                if bid and not old:
                    return self.reply(404, {"error": "Banner not found"})
                image = old["image_name"] if old else ""
                if data.get("image_base64"):
                    try:
                        image = self.save_cms_image(data["image_base64"], db)
                    except ValueError as ex:
                        return self.reply(400, {"error": str(ex)})
                if visible:
                    existing = db.execute(
                        "SELECT COUNT(*) FROM homepage_banners WHERE visible=1 AND id!=?",
                        (bid,),
                    ).fetchone()[0]
                    if existing >= 8:
                        return self.reply(409, {"error": "Maximum 8 visible banners"})
                if bid:
                    db.execute(
                        "UPDATE homepage_banners SET title=?,description=?,image_name=?,button_label=?,button_url=?,position=?,visible=? WHERE id=?",
                        (title, desc, image, label, url, position, visible, bid),
                    )
                else:
                    db.execute(
                        "INSERT INTO homepage_banners(title,description,image_name,button_label,button_url,position,visible,created_at) VALUES(?,?,?,?,?,?,?,?)",
                        (title, desc, image, label, url, position, visible, now()),
                    )
                return self.reply(200, {"message": "Banner saved"})
        if route == "/api/admin/banners/delete":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                try:
                    bid = int(data.get("id", 0))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid banner ID"})
                changed = db.execute(
                    "DELETE FROM homepage_banners WHERE id=?", (bid,)
                ).rowcount
                return self.reply(
                    200 if changed else 404,
                    {"message": "Banner deleted" if changed else "Banner not found"},
                )
        if route == "/api/seller/category-request":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "seller":
                    return self.reply(403, {"error": "Seller access required"})
                name = str(data.get("name", "")).strip()
                try:
                    parent_id = int(data.get("parent_id", 0))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid parent category"})
                if not (3 <= len(name) <= 70) or any(ord(c) < 32 for c in name):
                    return self.reply(
                        400, {"error": "Subcategory must be 3–70 characters"}
                    )
                parent = db.execute(
                    "SELECT id FROM marketplace_categories WHERE id=? AND parent_id IS NULL AND visible=1",
                    (parent_id,),
                ).fetchone()
                if not parent:
                    return self.reply(400, {"error": "Select a valid main category"})
                if db.execute(
                    "SELECT id FROM marketplace_categories WHERE name=? COLLATE NOCASE",
                    (name,),
                ).fetchone():
                    return self.reply(409, {"error": "Category already exists"})
                if db.execute(
                    "SELECT id FROM seller_category_requests WHERE name=? COLLATE NOCASE AND parent_id=? AND status='pending'",
                    (name, parent_id),
                ).fetchone():
                    return self.reply(
                        409, {"error": "This category is already pending approval"}
                    )
                db.execute(
                    "INSERT INTO seller_category_requests(seller_id,parent_id,name,status,created_at) VALUES (?,?,?,?,?)",
                    (user["id"], parent_id, name, "pending", now()),
                )
                return self.reply(
                    200,
                    {
                        "message": "Request submitted for admin approval",
                        "request_id": db.execute(
                            "SELECT last_insert_rowid()"
                        ).fetchone()[0],
                    },
                )
        if route == "/api/admin/category-request-review":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                try:
                    rid = int(data.get("id", 0))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid request"})
                decision = str(data.get("decision", ""))
                if decision not in ("approve", "reject"):
                    return self.reply(400, {"error": "Invalid decision"})
                row = db.execute(
                    "SELECT * FROM seller_category_requests WHERE id=? AND status='pending'",
                    (rid,),
                ).fetchone()
                if not row:
                    return self.reply(404, {"error": "Pending request not found"})
                if decision == "approve":
                    db.execute(
                        "INSERT OR IGNORE INTO marketplace_categories(name,description,icon,position,visible,created_at,parent_id) VALUES (?,?,?,?,?,?,?)",
                        (row["name"], "", "◈", 100, 1, now(), row["parent_id"]),
                    )
                db.execute(
                    "UPDATE seller_category_requests SET status=?,reviewed_at=? WHERE id=?",
                    ("approved" if decision == "approve" else "rejected", now(), rid),
                )
                return self.reply(200, {"message": "Request reviewed"})
        if route == "/api/admin/categories/save":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                name = str(data.get("name", "")).strip()
                description = str(data.get("description", "")).strip()
                icon = str(data.get("icon", "◈")).strip() or "◈"
                try:
                    cid = int(data.get("id", 0))
                    position = int(data.get("position", 100))
                    visible = int(data.get("visible", 1))
                    parent_id = int(data.get("parent_id", 0))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid category data"})
                if not (
                    2 <= len(name) <= 80
                    and len(description) <= 250
                    and len(icon) <= 8
                    and 0 <= position <= 9999
                    and visible in (0, 1)
                    and cid >= 0
                    and parent_id >= 0
                ):
                    return self.reply(400, {"error": "Invalid category fields"})
                if parent_id:
                    parent = db.execute(
                        "SELECT id,parent_id FROM marketplace_categories WHERE id=?",
                        (parent_id,),
                    ).fetchone()
                    if not parent or parent_id == cid or parent["parent_id"]:
                        return self.reply(
                            400, {"error": "Choose a valid top-level parent category"}
                        )
                image = ""
                if cid:
                    current = db.execute(
                        "SELECT image_name FROM marketplace_categories WHERE id=?",
                        (cid,),
                    ).fetchone()
                    image = current["image_name"] if current else ""
                if data.get("image_base64"):
                    try:
                        image = self.save_cms_image(data["image_base64"], db)
                    except ValueError as ex:
                        return self.reply(400, {"error": str(ex)})
                try:
                    if cid:
                        original = db.execute(
                            "SELECT name FROM marketplace_categories WHERE id=?", (cid,)
                        ).fetchone()
                        if not original:
                            return self.reply(404, {"error": "Category not found"})
                        if original["name"].casefold() != name.casefold():
                            used = db.execute(
                                "SELECT 1 FROM products WHERE category=? COLLATE NOCASE LIMIT 1",
                                (original["name"],),
                            ).fetchone()
                            if used:
                                return self.reply(
                                    409,
                                    {
                                        "error": "Category has products. Keep its name; change visibility instead."
                                    },
                                )
                        db.execute(
                            "UPDATE marketplace_categories SET name=?,description=?,icon=?,position=?,visible=?,image_name=?,parent_id=? WHERE id=?",
                            (
                                name,
                                description,
                                icon,
                                position,
                                visible,
                                image,
                                parent_id or None,
                                cid,
                            ),
                        )
                    else:
                        db.execute(
                            "INSERT INTO marketplace_categories(name,description,icon,position,visible,created_at,image_name,parent_id) VALUES (?,?,?,?,?,?,?,?)",
                            (
                                name,
                                description,
                                icon,
                                position,
                                visible,
                                now(),
                                image,
                                parent_id or None,
                            ),
                        )
                except sqlite3.IntegrityError:
                    return self.reply(409, {"error": "Category name already exists"})
                db.commit()
                return self.reply(200, {"message": "Category saved"})
        if route == "/api/admin/categories/delete":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                try:
                    cid = int(data.get("id", 0))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid ID"})
                row = db.execute(
                    "SELECT name FROM marketplace_categories WHERE id=?", (cid,)
                ).fetchone()
                if not row:
                    return self.reply(404, {"error": "Category not found"})
                if db.execute(
                    "SELECT 1 FROM products WHERE category=? COLLATE NOCASE LIMIT 1",
                    (row["name"],),
                ).fetchone():
                    return self.reply(
                        409,
                        {
                            "error": "Category has products. Hide it instead of deleting."
                        },
                    )
                if db.execute(
                    "SELECT 1 FROM marketplace_categories WHERE parent_id=? LIMIT 1",
                    (cid,),
                ).fetchone():
                    return self.reply(
                        409, {"error": "Delete or move subcategories first"}
                    )
                db.execute("DELETE FROM marketplace_categories WHERE id=?", (cid,))
                db.commit()
                return self.reply(200, {"message": "Category deleted"})
        if route in ("/api/wishlist/toggle", "/api/wishlist/save"):
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                pid = data.get("product_id")
                if type(pid) != int or not 0 < pid <= 10**12:
                    return self.reply(400, {"error": "Invalid product"})
                if route.endswith("/save") and type(data.get("saved")) != bool:
                    return self.reply(400, {"error": "Explicit save state required"})
                db.execute("BEGIN IMMEDIATE")
                product = db.execute(
                    "SELECT id FROM products WHERE id=? AND status='approved'", (pid,)
                ).fetchone()
                if not product and not (
                    route.endswith("/save") and data["saved"] is False
                ):
                    return self.reply(404, {"error": "Approved product not found"})
                existing = db.execute(
                    "SELECT 1 FROM wishlists WHERE user_id=? AND product_id=?",
                    (user["id"], pid),
                ).fetchone()
                saved = data["saved"] if route.endswith("/save") else not bool(existing)
                if not saved:
                    db.execute(
                        "DELETE FROM wishlists WHERE user_id=? AND product_id=?",
                        (user["id"], pid),
                    )
                else:
                    db.execute(
                        "INSERT OR IGNORE INTO wishlists(user_id,product_id,created_at) VALUES (?,?,?)",
                        (user["id"], pid, now()),
                    )
                return self.reply(200, {"saved": saved})
        if route == "/api/chat/handoff":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                summary = data.get("summary", "")
                product_id = data.get("product_id")
                order_item_id = data.get("order_item_id")
                chat_session_id = data.get("chat_session_id")
                handoff_key = data.get("handoff_key")
                if (
                    not isinstance(chat_session_id, str)
                    or not isinstance(handoff_key, str)
                ):
                    return self.reply(400, {"error": "Valid chatbot session and handoff key required"})
                try:
                    chat_session_id = str(uuid.UUID(chat_session_id))
                    handoff_key = str(uuid.UUID(handoff_key))
                except (ValueError, AttributeError):
                    return self.reply(400, {"error": "Invalid chatbot session or handoff key"})
                if not isinstance(summary, str) or len(summary) > 3500:
                    return self.reply(400, {"error": "Invalid handoff summary"})
                if (
                    product_id is not None
                    and (type(product_id) is not int or product_id <= 0)
                ):
                    return self.reply(400, {"error": "Invalid product"})
                if (
                    order_item_id is not None
                    and (type(order_item_id) is not int or order_item_id <= 0)
                ):
                    return self.reply(400, {"error": "Invalid order item"})
                if product_id is not None and order_item_id is not None:
                    return self.reply(400, {"error": "Choose a product or order item"})
                summary = re.sub(
                    r"\b[\w.%+-]+@[\w.-]+\.[A-Z]{2,}\b",
                    "[email removed]",
                    summary,
                    flags=re.IGNORECASE,
                )
                summary = re.sub(
                    r"(password|passcode|পাসওয়ার্ড|পাসওয়ার্ড)\s*[:=]\s*\S+",
                    r"\1: [removed]",
                    summary,
                    flags=re.IGNORECASE,
                )
                summary = re.sub(
                    r"\+?\d[\d\s().-]{7,}\d",
                    "[number removed]",
                    summary,
                )
                summary = summary.strip()[:2500] or "Customer requested human assistance."
                request_hash = hashlib.sha256(
                    json.dumps(
                        [chat_session_id, product_id, order_item_id, summary],
                        ensure_ascii=False,
                        separators=(",", ":"),
                    ).encode("utf-8")
                ).hexdigest()
                db.execute("BEGIN IMMEDIATE")
                existing = db.execute(
                    "SELECT id inquiry_id,request_hash FROM chatbot_inquiries WHERE customer_id=? AND handoff_key=?",
                    (user["id"], handoff_key),
                ).fetchone()
                if existing:
                    if not hmac.compare_digest(
                        existing["request_hash"], request_hash
                    ):
                        return self.reply(409, {"error": "Handoff key was already used for a different request"})
                    inquiry = db.execute(
                        """SELECT i.id inquiry_id,i.conversation_id,i.recipient,
                        i.product_id,i.order_item_id,i.store_id,i.last_message_id,
                        i.status,p.name subject
                        FROM chatbot_inquiries i LEFT JOIN products p ON p.id=i.product_id
                        WHERE i.id=?""",
                        (existing["inquiry_id"],),
                    ).fetchone()
                    if not inquiry:
                        return self.reply(409, {"error": "Handoff record is unavailable"})
                    return self.reply(
                        200,
                        {
                            "inquiry_id": inquiry["inquiry_id"],
                            "conversation_id": inquiry["conversation_id"],
                            "kind": "chat",
                            "recipient": inquiry["recipient"],
                            "subject": inquiry["subject"] or "BongoraBD Support",
                            "last_message_id": inquiry["last_message_id"],
                            "status": inquiry["status"],
                        },
                    )
                recipient = "admin"
                store_id = None
                kind = "support"
                subject = "BongoraBD Support"
                if product_id is not None:
                    product = db.execute(
                        """SELECT p.id,p.product_code,p.name,s.id store_id,s.name store_name,
                        s.seller_code FROM available_products p JOIN stores s ON s.id=p.store_id
                        WHERE p.id=? AND p.status='approved'""",
                        (product_id,),
                    ).fetchone()
                    if not product:
                        return self.reply(404, {"error": "Approved product not found"})
                    recipient = "seller"
                    store_id = product["store_id"]
                    kind = "seller"
                    subject = product["name"]
                    context = (
                        f"Product: {product['name']} ({product['product_code']}); "
                        f"seller: {product['store_name']} ({product['seller_code']})."
                    )
                elif order_item_id is not None:
                    item = db.execute(
                        """SELECT i.id,i.order_id,i.product_id,i.store_id,i.product_name,
                        p.product_code,s.name store_name,s.seller_code
                        FROM order_items i JOIN orders o ON o.id=i.order_id
                        JOIN products p ON p.id=i.product_id
                        JOIN stores s ON s.id=i.store_id
                        WHERE i.id=? AND o.customer_id=?""",
                        (order_item_id, user["id"]),
                    ).fetchone()
                    if not item:
                        return self.reply(404, {"error": "Order item not found"})
                    recipient = "seller"
                    store_id = item["store_id"]
                    kind = "seller"
                    subject = item["product_name"]
                    context = (
                        f"Order item #{item['id']} from order #{item['order_id']}: "
                        f"{item['product_name']} ({item['product_code']}); "
                        f"seller: {item['store_name']} ({item['seller_code']})."
                    )
                else:
                    context = "General BongoraBD support request."
                body = f"AI chat handoff — {context}\n\nRecent conversation:\n{summary}"
                db.execute(
                    "INSERT OR IGNORE INTO conversations(customer_id,store_id,kind,created_at) VALUES(?,?,?,?)",
                    (user["id"], store_id, kind, now()),
                )
                conversation = db.execute(
                    "SELECT id FROM conversations WHERE customer_id=? AND kind=? AND store_id IS ?",
                    (user["id"], kind, store_id),
                ).fetchone()
                message_id = db.execute(
                    "INSERT INTO chat_messages(conversation_id,sender_id,body,created_at) VALUES(?,?,?,?)",
                    (conversation["id"], user["id"], body, now()),
                ).lastrowid
                timestamp = now()
                inquiry_id = db.execute(
                    """INSERT INTO chatbot_inquiries(
                        handoff_key,request_hash,chatbot_session_id,conversation_id,
                        customer_id,product_id,order_item_id,store_id,recipient,
                        handoff_summary,last_message_id,created_at,updated_at
                    ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        handoff_key,
                        request_hash,
                        chat_session_id,
                        conversation["id"],
                        user["id"],
                        product_id if product_id is not None else (
                            item["product_id"] if order_item_id is not None else None
                        ),
                        order_item_id,
                        store_id,
                        recipient,
                        summary,
                        message_id,
                        timestamp,
                        timestamp,
                    ),
                ).lastrowid
                return self.reply(
                    200,
                    {
                        "conversation_id": conversation["id"],
                        "inquiry_id": inquiry_id,
                        "kind": "chat",
                        "recipient": recipient,
                        "subject": subject,
                        "last_message_id": message_id,
                        "status": "new",
                    },
                )
        if route == "/api/chat/start":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                kind = data.get("kind")
                sid = data.get("store_id")
                if kind not in ("seller", "support"):
                    return self.reply(400, {"error": "Invalid chat type"})
                if kind == "seller":
                    if (
                        type(sid) != int
                        or not db.execute(
                            "SELECT 1 FROM stores WHERE id=?", (sid,)
                        ).fetchone()
                    ):
                        return self.reply(404, {"error": "Store not found"})
                else:
                    sid = None
                db.execute("BEGIN IMMEDIATE")
                existing = db.execute(
                    "SELECT id FROM conversations WHERE customer_id=? AND kind=? AND store_id IS ?",
                    (user["id"], kind, sid),
                ).fetchone()
                if existing:
                    return self.reply(200, {"conversation_id": existing["id"]})
                db.execute(
                    "INSERT OR IGNORE INTO conversations(customer_id,store_id,kind,created_at) VALUES(?,?,?,?)",
                    (user["id"], sid, kind, now()),
                )
                c = db.execute(
                    "SELECT id FROM conversations WHERE customer_id=? AND kind=? AND store_id IS ?",
                    (user["id"], kind, sid),
                ).fetchone()
                return self.reply(200, {"conversation_id": c["id"]})
        if route == "/api/chat/send":
            with connect() as db:
                user = self.current_user(db)
                cid = data.get("conversation_id")
                body = data.get("body")
                if (
                    type(cid) != int
                    or not isinstance(body, str)
                    or not 1 <= len(body.strip()) <= 2000
                ):
                    return self.reply(
                        400, {"error": "Message must be 1–2000 characters"}
                    )
                c = db.execute(
                    "SELECT * FROM conversations WHERE id=?", (cid,)
                ).fetchone()
                if not self.chat_access(db, user, c):
                    return self.reply(403, {"error": "Chat access denied"})
                message_id = db.execute(
                    "INSERT INTO chat_messages(conversation_id,sender_id,body,created_at) VALUES(?,?,?,?)",
                    (cid, user["id"], body.strip(), now()),
                ).lastrowid
                db.execute(
                    "UPDATE chatbot_inquiries SET updated_at=? WHERE conversation_id=?",
                    (services.now(), cid),
                )
                return self.reply(201, {"message": "Sent", "message_id": message_id})
        if route == "/api/orders/tracking":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] not in ("seller", "admin"):
                    return self.reply(403, {"error": "Seller/Admin required"})
                iid = data.get("item_id")
                courier = str(data.get("courier_name", "")).strip()
                number = str(data.get("tracking_number", "")).strip()
                if (
                    type(iid) != int
                    or len(courier) > 100
                    or len(number) > 100
                    or (number and not courier)
                ):
                    return self.reply(400, {"error": "Invalid tracking details"})
                item = db.execute(
                    "SELECT store_id,status FROM order_items WHERE id=?", (iid,)
                ).fetchone()
                if not item:
                    return self.reply(404, {"error": "Order item not found"})
                if user["role"] == "seller":
                    st = self.seller_store(db)
                    if not st or st["id"] != item["store_id"]:
                        return self.reply(403, {"error": "Not your order"})
                if item["status"] not in ("shipped", "delivered"):
                    return self.reply(
                        409, {"error": "Tracking available after shipment"}
                    )
                db.execute(
                    "UPDATE order_items SET courier_name=?,tracking_number=? WHERE id=?",
                    (courier, number, iid),
                )
                db.execute(
                    "INSERT INTO shipment_history(item_id,actor_id,courier_name,tracking_number,created_at) VALUES(?,?,?,?,?)",
                    (iid, user["id"], courier, number, now()),
                )
                services.audit(db, user, "shipment_tracking_updated", iid)
                db.commit()
                return self.reply(200, {"message": "Tracking updated"})
        if route == "/api/customer/profile":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                fullname = str(data.get("fullname", "")).strip()
                phone = str(data.get("phone", "")).strip()
                address = str(data.get("delivery_address", "")).strip()
                zone = data.get("delivery_zone", "outside")
                if not (
                    2 <= len(fullname) <= 100
                    and (not phone or re.fullmatch(r"\+?[0-9]{10,15}", phone))
                    and len(address) <= 400
                    and zone in ("dhaka", "outside")
                ):
                    return self.reply(400, {"error": "Invalid profile details"})
                db.execute(
                    "UPDATE users SET fullname=? WHERE id=?", (fullname, user["id"])
                )
                db.execute(
                    """INSERT INTO customer_profiles(user_id,phone,delivery_address,delivery_zone,updated_at)
                    VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone,
                    delivery_address=excluded.delivery_address,delivery_zone=excluded.delivery_zone,
                    updated_at=excluded.updated_at""",
                    (user["id"], phone, address, zone, now()),
                )
                return self.reply(200, {"message": "Profile saved"})
        if route == "/api/orders/cancel":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer login required"})
                item_id = data.get("item_id")
                if type(item_id) != int:
                    return self.reply(400, {"error": "Invalid order item"})
                db.execute("BEGIN IMMEDIATE")
                item = db.execute(
                    """SELECT i.id,i.order_id,i.product_id,i.variant_id,i.quantity,i.status FROM order_items i JOIN orders o ON o.id=i.order_id
                    WHERE i.id=? AND o.customer_id=?""",
                    (item_id, user["id"]),
                ).fetchone()
                if not item:
                    return self.reply(404, {"error": "Order item not found"})
                if item["status"] not in ("placed", "processing"):
                    return self.reply(
                        409,
                        {
                            "error": "Shipped, delivered or cancelled items cannot be cancelled"
                        },
                    )
                db.execute(
                    "UPDATE order_items SET status='cancelled' WHERE id=?", (item_id,)
                )
                db.execute(
                    "INSERT INTO order_status_history(order_item_id,actor_id,old_status,new_status,created_at) VALUES(?,?,?,?,?)",
                    (item_id, user["id"], item["status"], "cancelled", now()),
                )
                self.restore_item_stock(db, item)
                self.recalculate_order(db, item["order_id"])
                db.commit()
                return self.reply(200, {"message": "Item cancelled; stock restored"})
        if route in ("/api/cart/quote", "/api/orders/place"):
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer Sign In required"})
                items = data.get("items")
                if not isinstance(items, list) or not 1 <= len(items) <= 30:
                    return self.reply(400, {"error": "Cart must contain 1–30 products"})
                normalized = {}
                for item in items:
                    if (
                        not isinstance(item, dict)
                        or type(item.get("id")) is not int
                        or type(item.get("quantity")) is not int
                    ):
                        return self.reply(400, {"error": "Invalid cart item"})
                    pid = item["id"]
                    qty = item["quantity"]
                    vid = item.get("variant_id")
                    if vid is not None and (type(vid) is not int or vid <= 0):
                        return self.reply(400, {"error": "Invalid variant"})
                    key = (pid, vid)
                    if pid <= 0 or not 1 <= qty <= 20 or key in normalized:
                        return self.reply(
                            400, {"error": "Invalid quantity or duplicate product"}
                        )
                    normalized[key] = qty
                if route == "/api/orders/place":
                    request_key = data.get("request_key")
                    if not isinstance(request_key, str) or not re.fullmatch(
                        r"[a-zA-Z0-9_-]{16,100}", request_key
                    ):
                        return self.reply(
                            400,
                            {
                                "error": "Invalid order request. Refresh checkout and try again."
                            },
                        )
                    if data.get("delivery_confirmed") is not True:
                        return self.reply(
                            400,
                            {
                                "error": "Confirm delivery address and contact information before ordering"
                            },
                        )
                    name = str(data.get("customer_name", "")).strip()
                    phone = str(data.get("phone", "")).strip()
                    address = str(data.get("delivery_address", "")).strip()
                    if not (
                        2 <= len(name) <= 100
                        and re.fullmatch(r"\+?[0-9]{10,15}", phone)
                        and 10 <= len(address) <= 400
                    ):
                        return self.reply(
                            400,
                            {"error": "Enter valid name, phone and delivery address"},
                        )
                    if data.get("delivery_zone") not in ("dhaka", "outside"):
                        return self.reply(400, {"error": "Choose a delivery zone"})
                    if data.get("payment_method") != "cod":
                        return self.reply(
                            400, {"error": "Only COD is supported in this prototype"}
                        )
                    coupon_code = str(data.get("coupon_code", "")).strip()
                    payload_hash = hashlib.sha256(
                        json.dumps(
                            {
                                "items": sorted(
                                    (pid, vid or 0, qty)
                                    for (pid, vid), qty in normalized.items()
                                ),
                                "name": name,
                                "phone": phone,
                                "address": address,
                                "zone": data["delivery_zone"],
                                "payment": "cod",
                                "coupon": coupon_code,
                            },
                            sort_keys=True,
                            ensure_ascii=False,
                            separators=(",", ":"),
                        ).encode()
                    ).hexdigest()
                # BEGIN IMMEDIATE serializes concurrent orders to prevent overselling.
                try:
                    db.execute("BEGIN IMMEDIATE")
                    if route == "/api/orders/place":
                        previous = db.execute(
                            "SELECT order_id,payload_hash FROM order_request_keys WHERE customer_id=? AND request_key=?",
                            (user["id"], request_key),
                        ).fetchone()
                        if previous:
                            if (
                                previous["payload_hash"]
                                and previous["payload_hash"] != payload_hash
                            ):
                                db.rollback()
                                return self.reply(
                                    409,
                                    {
                                        "error": "This checkout key was already used for different order details. Start a new checkout."
                                    },
                                )
                            order = db.execute(
                                "SELECT total_paisa,shipping_paisa,subtotal_paisa FROM orders WHERE id=? AND customer_id=?",
                                (previous["order_id"], user["id"]),
                            ).fetchone()
                            if order:
                                db.rollback()
                                return self.reply(
                                    200,
                                    {
                                        "message": "Order already placed",
                                        "order_id": previous["order_id"],
                                        "subtotal_paisa": order["subtotal_paisa"],
                                        "total_paisa": order["total_paisa"],
                                        "shipping_paisa": order["shipping_paisa"],
                                        "already_placed": True,
                                    },
                                )
                    cfg = self.website_settings(db)
                    quote = []
                    total = 0
                    for (pid, vid), qty in normalized.items():
                        p = db.execute(
                            """SELECT p.id,p.store_id,p.name,p.price_paisa,p.stock
                            FROM available_products p WHERE p.id=? AND p.status='approved'""",
                            (pid,),
                        ).fetchone()
                        if not p:
                            db.rollback()
                            return self.reply(
                                409, {"error": f"Product #{pid} unavailable"}
                            )
                        has_variants = db.execute(
                            "SELECT 1 FROM product_variants WHERE product_id=? AND active=1",
                            (pid,),
                        ).fetchone()
                        if bool(has_variants) != bool(vid):
                            db.rollback()
                            return self.reply(
                                409, {"error": "Select a valid product variant"}
                            )
                        variant = None
                        if vid:
                            variant = db.execute(
                                "SELECT * FROM product_variants WHERE id=? AND product_id=? AND active=1",
                                (vid, pid),
                            ).fetchone()
                            if not variant or variant["stock"] < qty:
                                db.rollback()
                                return self.reply(
                                    409,
                                    {
                                        "error": "Selected variant is unavailable or insufficient stock"
                                    },
                                )
                        elif p["stock"] < qty:
                            db.rollback()
                            return self.reply(409, {"error": "Insufficient stock"})
                        discount = self.flash_discount(db, pid, cfg)
                        base = variant["price_paisa"] if variant else p["price_paisa"]
                        unit = base * (100 - discount) // 100 if discount else base
                        line = unit * qty
                        total += line
                        label = (
                            " · ".join(
                                x
                                for x in (
                                    variant["size"],
                                    variant["color"],
                                    variant["model"],
                                )
                                if x
                            )
                            if variant
                            else ""
                        )
                        quote.append(
                            {
                                "id": pid,
                                "variant_id": vid,
                                "variant_label": label,
                                "store_id": p["store_id"],
                                "name": p["name"],
                                "quantity": qty,
                                "unit_price_paisa": unit,
                                "line_total_paisa": line,
                                "stock": variant["stock"] if variant else p["stock"],
                            }
                        )
                    zone = data.get("delivery_zone", "outside")
                    if zone not in ("dhaka", "outside"):
                        db.rollback()
                        return self.reply(400, {"error": "Choose a delivery zone"})
                    # Fixed prototype rates: Dhaka ৳60, outside Dhaka ৳120 per order.
                    try:
                        shipping = int(
                            cfg["shipping_dhaka_paisa"]
                            if zone == "dhaka"
                            else cfg["shipping_outside_paisa"]
                        )
                        if not 0 <= shipping <= 500000:
                            raise ValueError()
                    except (ValueError, TypeError):
                        db.rollback()
                        return self.reply(
                            500, {"error": "Invalid shipping configuration"}
                        )
                    coupon_code = str(data.get("coupon_code", "")).strip()
                    discount = 0
                    if coupon_code:
                        import coupons

                        try:
                            discount, coupon_code = coupons.apply(
                                db, coupon_code, total, user["id"]
                            )
                        except core.Invalid as error:
                            db.rollback()
                            return self.reply(error.status, {"error": str(error)})
                    grand = max(0, total + shipping - discount)
                    if route == "/api/cart/quote":
                        db.rollback()
                        return self.reply(
                            200,
                            {
                                "items": quote,
                                "subtotal_paisa": total,
                                "shipping_paisa": shipping,
                                "total_paisa": grand,
                                "discount_paisa": discount,
                                "coupon_code": coupon_code,
                                "delivery_zone": zone,
                            },
                        )
                    cur = db.execute(
                        """INSERT INTO orders(customer_id,customer_name,phone,delivery_address,
                        payment_method,total_paisa,status,created_at,discount_paisa,coupon_code) VALUES (?,?,?,?,?,?,?,?,?,?)""",
                        (
                            user["id"],
                            name,
                            phone,
                            address,
                            "cod",
                            total,
                            "placed",
                            now(),
                            discount,
                            coupon_code,
                        ),
                    )
                    oid = cur.lastrowid
                    for item in quote:
                        updated = db.execute(
                            "UPDATE products SET stock=stock-? WHERE id=? AND stock>=?",
                            (item["quantity"], item["id"], item["quantity"]),
                        )
                        if updated.rowcount != 1:
                            raise sqlite3.IntegrityError("Insufficient stock")
                        if item["variant_id"]:
                            updated_variant = db.execute(
                                "UPDATE product_variants SET stock=stock-? WHERE id=? AND stock>=? AND active=1",
                                (
                                    item["quantity"],
                                    item["variant_id"],
                                    item["quantity"],
                                ),
                            )
                            if updated_variant.rowcount != 1:
                                raise sqlite3.IntegrityError(
                                    "Insufficient variant stock"
                                )
                        db.execute(
                            """INSERT INTO order_items(order_id,product_id,store_id,product_name,
                            quantity,unit_price_paisa,line_total_paisa,variant_id,variant_label) VALUES (?,?,?,?,?,?,?,?,?)""",
                            (
                                oid,
                                item["id"],
                                item["store_id"],
                                item["name"],
                                item["quantity"],
                                item["unit_price_paisa"],
                                item["line_total_paisa"],
                                item["variant_id"],
                                item["variant_label"],
                            ),
                        )
                        item_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
                        services.record_sale(db, item_id)
                        db.execute(
                            "INSERT INTO order_status_history(order_item_id,actor_id,old_status,new_status,created_at) VALUES(?,?,?,?,?)",
                            (item_id, user["id"], None, "placed", now()),
                        )
                    db.execute(
                        "UPDATE orders SET shipping_paisa=?,subtotal_paisa=?,delivery_zone=?,total_paisa=? WHERE id=?",
                        (shipping, total, zone, grand, oid),
                    )
                    db.execute(
                        "INSERT INTO order_request_keys(customer_id,request_key,order_id,created_at,payload_hash) VALUES(?,?,?,?,?)",
                        (user["id"], request_key, oid, now(), payload_hash),
                    )
                    if coupon_code and discount:
                        coupon = db.execute(
                            "SELECT id FROM marketplace_coupons WHERE code=? AND active=1",
                            (coupon_code,),
                        ).fetchone()
                        if coupon:
                            db.execute(
                                "INSERT OR IGNORE INTO coupon_redemptions(coupon_id,customer_id,order_id,discount_paisa,redeemed_at) VALUES(?,?,?,?,?)",
                                (coupon["id"], user["id"], oid, discount, int(time.time())),
                            )
                            db.execute(
                                "UPDATE marketplace_coupons SET used_count=used_count+1 WHERE id=?",
                                (coupon["id"],),
                            )
                    import marketing_local

                    marketing_local.bind_order(db, user["id"], oid)
                    db.commit()
                    return self.reply(
                        201,
                        {
                            "message": "COD order placed",
                            "order_id": oid,
                            "subtotal_paisa": total,
                            "total_paisa": grand,
                            "shipping_paisa": shipping,
                            "discount_paisa": discount,
                            "coupon_code": coupon_code,
                        },
                    )
                except sqlite3.Error:
                    db.rollback()
                    return self.reply(
                        409,
                        {"error": "Order could not be placed. Please refresh cart."},
                    )
        if route == "/api/orders/item-status":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] not in ("seller", "admin"):
                    return self.reply(403, {"error": "Seller/Admin access required"})
                item_id = data.get("item_id")
                status = data.get("status")
                if type(item_id) is not int or status not in (
                    "processing",
                    "shipped",
                    "delivered",
                    "cancelled",
                ):
                    return self.reply(400, {"error": "Invalid item or status"})
                db.execute("BEGIN IMMEDIATE")
                item = db.execute(
                    "SELECT id,order_id,store_id,product_id,variant_id,quantity,status FROM order_items WHERE id=?",
                    (item_id,),
                ).fetchone()
                if not item:
                    return self.reply(404, {"error": "Order item not found"})
                if user["role"] == "seller":
                    store = self.seller_store(db)
                    if not store or store["id"] != item["store_id"]:
                        return self.reply(403, {"error": "Not your order item"})
                allowed = {
                    "placed": ("processing", "cancelled"),
                    "processing": ("shipped", "cancelled"),
                    "shipped": ("delivered",),
                    "delivered": (),
                    "cancelled": (),
                }
                if status not in allowed[item["status"]]:
                    return self.reply(409, {"error": "Invalid status transition"})
                if status == "cancelled":
                    self.restore_item_stock(db, item)
                db.execute(
                    "UPDATE order_items SET status=? WHERE id=?", (status, item_id)
                )
                db.execute(
                    "INSERT INTO order_status_history(order_item_id,actor_id,old_status,new_status,created_at) VALUES(?,?,?,?,?)",
                    (item_id, user["id"], item["status"], status, now()),
                )
                if status == "cancelled":
                    self.recalculate_order(db, item["order_id"])
                db.commit()
                return self.reply(200, {"message": "Order item updated"})
        if route == "/api/admin/website-settings":
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required"})
                allowed = self.website_settings(db)
                updates = {}
                for key, value in data.items():
                    if key not in allowed or not isinstance(value, str):
                        return self.reply(400, {"error": "Invalid setting"})
                    if key.startswith("show_"):
                        if value not in ("0", "1"):
                            return self.reply(
                                400, {"error": "Invalid visibility setting"}
                            )
                    elif len(value) > (500 if key == "hero_description" else 250):
                        return self.reply(400, {"error": "Text is too long"})
                    elif key in ("shipping_dhaka_paisa", "shipping_outside_paisa"):
                        try:
                            if not 0 <= int(value) <= 500000:
                                raise ValueError()
                        except ValueError:
                            return self.reply(
                                400, {"error": "Shipping fee must be 0–500000 paisa"}
                            )
                    elif key == "category_order":
                        names = [x.strip() for x in value.split(",") if x.strip()]
                        if len(names) > 100 or len(names) != len(set(names)):
                            return self.reply(400, {"error": "Invalid category order"})
                    elif key == "featured_product_ids":
                        try:
                            ids = [
                                int(x.strip()) for x in value.split(",") if x.strip()
                            ]
                        except ValueError:
                            return self.reply(
                                400,
                                {"error": "Use comma-separated numeric product IDs"},
                            )
                        if len(ids) > 12 or any(i <= 0 for i in ids):
                            return self.reply(400, {"error": "Maximum 12 product IDs"})
                        if ids:
                            marks = ",".join("?" for _ in ids)
                            valid = db.execute(
                                f"SELECT COUNT(*) FROM products WHERE status='approved' AND id IN ({marks})",
                                ids,
                            ).fetchone()[0]
                            if valid != len(set(ids)):
                                return self.reply(
                                    400, {"error": "Only approved product IDs allowed"}
                                )
                    updates[key] = value.strip()
                combined = {**allowed, **updates}
                try:
                    pct = int(combined["flash_discount_percent"])
                    ids = [
                        int(x.strip())
                        for x in combined["flash_product_ids"].split(",")
                        if x.strip()
                    ]
                    if (
                        not 0 <= pct <= 90
                        or len(ids) > 12
                        or any(i <= 0 for i in ids)
                        or len(ids) != len(set(ids))
                    ):
                        raise ValueError(
                            "Discount 0–90%; maximum 12 unique product IDs"
                        )
                    if ids:
                        marks = ",".join("?" for _ in ids)
                        count = db.execute(
                            f"SELECT COUNT(*) FROM products WHERE status='approved' AND id IN ({marks})",
                            ids,
                        ).fetchone()[0]
                        if count != len(ids):
                            raise ValueError("Only approved products may be promoted")
                    start = combined["flash_start_utc"]
                    end = combined["flash_end_utc"]
                    if start or end:
                        a = datetime.fromisoformat(start.replace("Z", "+00:00"))
                        b = datetime.fromisoformat(end.replace("Z", "+00:00"))
                        if not a.tzinfo or not b.tzinfo or a >= b:
                            raise ValueError(
                                "Use timezone-aware start/end, end after start"
                            )
                    if pct > 0 and ids and (not start or not end):
                        raise ValueError("Set start and end dates")
                except (ValueError, OverflowError) as ex:
                    return self.reply(
                        400, {"error": "Invalid Flash Sale configuration: " + str(ex)}
                    )
                if not updates:
                    return self.reply(400, {"error": "No changes"})
                for key, value in updates.items():
                    db.execute(
                        "INSERT INTO website_settings(setting_key,setting_value) VALUES (?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value",
                        (key, value),
                    )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    ("website_settings_updated", str(user["id"]), 0, now()),
                )
                return self.reply(
                    200,
                    {
                        "message": "Website settings saved",
                        "settings": self.website_settings(db),
                    },
                )
        if route in (
            "/api/personalization/enable",
            "/api/personalization/clear",
            "/api/personalization/event",
        ):
            with connect() as db:
                user = self.current_user(db)
                if not user or user["role"] != "customer":
                    return self.reply(401, {"error": "Customer Sign In required"})
                uid = user["id"]
                if route.endswith("/enable"):
                    enabled = 1 if data.get("enabled") is True else 0
                    db.execute(
                        "INSERT INTO customer_preferences(user_id,enabled) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled",
                        (uid, enabled),
                    )
                    return self.reply(200, {"enabled": bool(enabled)})
                if route.endswith("/clear"):
                    db.execute("DELETE FROM customer_searches WHERE user_id=?", (uid,))
                    db.execute("DELETE FROM customer_interests WHERE user_id=?", (uid,))
                    return self.reply(
                        200, {"message": "Personalization history cleared"}
                    )
                enabled = db.execute(
                    "SELECT enabled FROM customer_preferences WHERE user_id=?", (uid,)
                ).fetchone()
                if not enabled or not enabled["enabled"]:
                    return self.reply(200, {"saved": False})
                kind = data.get("kind")
                term = str(data.get("term", "")).strip()[:100]
                if kind == "search" and 2 <= len(term) <= 100:
                    db.execute(
                        "INSERT INTO customer_searches(user_id,term,created_at) VALUES (?,?,?)",
                        (uid, term, now()),
                    )
                    db.execute(
                        "DELETE FROM customer_searches WHERE user_id=? AND id NOT IN (SELECT id FROM customer_searches WHERE user_id=? ORDER BY id DESC LIMIT 100)",
                        (uid, uid),
                    )
                    matches = db.execute(
                        "SELECT DISTINCT category FROM products WHERE status='approved' AND (name LIKE ? OR category LIKE ?) LIMIT 5",
                        ("%" + term + "%", "%" + term + "%"),
                    ).fetchall()
                    categories = [x["category"] for x in matches]
                elif kind == "view":
                    try:
                        pid = int(data.get("product_id"))
                    except (TypeError, ValueError):
                        return self.reply(400, {"error": "Invalid product"})
                    row = db.execute(
                        "SELECT category FROM products WHERE id=? AND status='approved'",
                        (pid,),
                    ).fetchone()
                    categories = [row["category"]] if row else []
                else:
                    return self.reply(400, {"error": "Invalid event"})
                for cat in categories:
                    db.execute(
                        """INSERT INTO customer_interests(user_id,category,score,updated_at) VALUES (?,?,1,?)
                        ON CONFLICT(user_id,category) DO UPDATE SET score=MIN(score+1,100),updated_at=excluded.updated_at""",
                        (uid, cat, now()),
                    )
                return self.reply(200, {"saved": True})
        if route == "/api/admin/first-setup":
            if self.client_address[0] not in ("127.0.0.1", "::1"):
                return self.reply(403, {"error": "Local setup only."})
            fullname = str(data.get("fullname", "")).strip()
            email = str(data.get("email", "")).strip().lower()
            password = data.get("password", "")
            key = str(data.get("setup_key", "")).strip()
            if not (
                2 <= len(fullname) <= 100
                and 5 <= len(email) <= 254
                and re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email)
                and isinstance(password, str)
                and 8 <= len(password) <= 128
            ):
                return self.reply(
                    400, {"error": "নাম, ইমেইল ও কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।"}
                )
            if not SETUP_KEY_FILE.is_file():
                return self.reply(403, {"error": "Admin setup বন্ধ আছে।"})
            expected = SETUP_KEY_FILE.read_text(encoding="utf-8").strip()
            if not hmac.compare_digest(key, expected):
                return self.reply(
                    403,
                    {"error": "Setup Key সঠিক নয়। backend/admin_setup_key.txt দেখুন।"},
                )
            with connect() as db:
                # Serialize bootstrap so only one admin can be created even under concurrent requests.
                db.execute("BEGIN IMMEDIATE")
                if db.execute(
                    "SELECT 1 FROM users WHERE role='admin' LIMIT 1"
                ).fetchone():
                    return self.reply(409, {"error": "Admin ইতিমধ্যে তৈরি হয়েছে।"})
                if db.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
                    return self.reply(
                        409, {"error": "ইমেইলটি আগে ব্যবহৃত হয়েছে। নতুন ইমেইল দিন।"}
                    )
                cur = db.execute(
                    "INSERT INTO users(fullname,email,password_hash,created_at,role) VALUES (?,?,?,?,?)",
                    (fullname, email, make_password(password), now(), "admin"),
                )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    ("admin_first_setup", "localhost_setup", cur.lastrowid, now()),
                )
            # Preserve the private setup-key file; first-setup is now disabled by the admin check.
            return self.reply(
                201, {"message": "Admin Account তৈরি হয়েছে। এখন Admin Sign In করুন।"}
            )
        if route == "/api/seller/product-gallery":
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required"})
                try:
                    pid = int(data.get("product_id"))
                    iid = int(data.get("image_id", 0))
                    position = int(data.get("position", 0))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid image fields"})
                if not db.execute(
                    "SELECT 1 FROM products WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                ).fetchone():
                    return self.reply(404, {"error": "Product not found"})
                action = data.get("action")
                if action == "reorder":
                    order = data.get("image_ids")
                    existing = [
                        r[0]
                        for r in db.execute(
                            "SELECT id FROM product_images WHERE product_id=?", (pid,)
                        )
                    ]
                    if (
                        not isinstance(order, list)
                        or any(type(x) is not int for x in order)
                        or len(order) != len(existing)
                        or set(order) != set(existing)
                    ):
                        return self.reply(400, {"error": "Invalid gallery order"})
                    for n, image_id in enumerate(order):
                        db.execute(
                            "UPDATE product_images SET position=? WHERE id=?",
                            (n, image_id),
                        )
                    db.execute(
                        "UPDATE products SET status='pending',reviewed_at=NULL WHERE id=?",
                        (pid,),
                    )
                    return self.reply(200, {"message": "Gallery order updated"})
                if action == "upload":
                    if (
                        db.execute(
                            "SELECT COUNT(*) FROM product_images WHERE product_id=?",
                            (pid,),
                        ).fetchone()[0]
                        >= 8
                    ):
                        return self.reply(409, {"error": "Maximum 8 product images"})
                    try:
                        filename = self.save_cms_image(data.get("image_base64"), db)
                    except ValueError as ex:
                        return self.reply(400, {"error": str(ex)})
                    existing = db.execute(
                        "SELECT COUNT(*) FROM product_images WHERE product_id=?", (pid,)
                    ).fetchone()[0]
                    db.execute(
                        "INSERT INTO product_images(product_id,image_name,position,is_primary,created_at) VALUES (?,?,?,?,?)",
                        (pid, filename, existing, 0 if existing else 1, now()),
                    )
                else:
                    image = db.execute(
                        "SELECT id,image_name FROM product_images WHERE id=? AND product_id=?",
                        (iid, pid),
                    ).fetchone()
                    if not image:
                        return self.reply(404, {"error": "Image not found"})
                    if action == "delete":
                        db.execute("DELETE FROM product_images WHERE id=?", (iid,))
                    elif action == "primary":
                        db.execute(
                            "UPDATE product_images SET is_primary=0 WHERE product_id=?",
                            (pid,),
                        )
                        db.execute(
                            "UPDATE product_images SET is_primary=1 WHERE id=?", (iid,)
                        )
                    elif action == "position":
                        if not 0 <= position <= 100:
                            return self.reply(400, {"error": "Invalid position"})
                        db.execute(
                            "UPDATE product_images SET position=? WHERE id=?",
                            (position, iid),
                        )
                    else:
                        return self.reply(400, {"error": "Invalid action"})
                first = db.execute(
                    "SELECT image_name FROM product_images WHERE product_id=? ORDER BY is_primary DESC,position,id LIMIT 1",
                    (pid,),
                ).fetchone()
                db.execute(
                    "UPDATE products SET image_name=?,status='pending',reviewed_at=NULL WHERE id=?",
                    (first["image_name"] if first else None, pid),
                )
                return self.reply(
                    200, {"message": "Gallery updated; admin review required"}
                )
        if route == "/api/seller/product-variants":
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required"})
                try:
                    pid = int(data.get("product_id"))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid product"})
                if not db.execute(
                    "SELECT 1 FROM products WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                ).fetchone():
                    return self.reply(404, {"error": "Product not found"})
                action = data.get("action", "save")
                if action == "delete":
                    try:
                        vid = int(data.get("variant_id"))
                    except (ValueError, TypeError):
                        return self.reply(400, {"error": "Invalid variant"})
                    # Preserve variants used in past orders; make them inactive instead.
                    row = db.execute(
                        "UPDATE product_variants SET active=0,stock=0 WHERE id=? AND product_id=?",
                        (vid, pid),
                    )
                    if not row.rowcount:
                        return self.reply(404, {"error": "Variant not found"})
                else:
                    values = data.get("variants")
                    if not isinstance(values, list) or not 1 <= len(values) <= 30:
                        return self.reply(400, {"error": "1–30 variants required"})
                    parsed = []
                    skus = set()
                    for v in values:
                        if not isinstance(v, dict):
                            return self.reply(400, {"error": "Invalid variant"})
                        sku = str(v.get("sku", "")).strip().upper()
                        size = str(v.get("size", "")).strip()
                        color = str(v.get("color", "")).strip()
                        model = str(v.get("model", "")).strip()
                        try:
                            price = int(v.get("price_paisa"))
                            stock = int(v.get("stock"))
                        except (ValueError, TypeError):
                            return self.reply(400, {"error": "Invalid price or stock"})
                        if not (
                            1 <= len(sku) <= 40
                            and sku not in skus
                            and all(len(x) <= 60 for x in (size, color, model))
                            and (size or color or model)
                            and 1 <= price <= 10_000_000_000
                            and 0 <= stock <= 1_000_000
                        ):
                            return self.reply(
                                400, {"error": "Invalid variant or duplicate SKU"}
                            )
                        skus.add(sku)
                        parsed.append((sku, size, color, model, price, stock))
                    # Never destroy order-linked variant IDs. Update by SKU and deactivate omitted variants.
                    for sku, size, color, model, price, stock in parsed:
                        db.execute(
                            """INSERT INTO product_variants(product_id,sku,size,color,model,price_paisa,stock,active) VALUES (?,?,?,?,?,?,?,1)
                            ON CONFLICT(product_id,sku) DO UPDATE SET size=excluded.size,color=excluded.color,model=excluded.model,price_paisa=excluded.price_paisa,stock=excluded.stock,active=1""",
                            (pid, sku, size, color, model, price, stock),
                        )
                    placeholders = ",".join("?" for _ in skus)
                    db.execute(
                        f"UPDATE product_variants SET active=0,stock=0 WHERE product_id=? AND sku NOT IN ({placeholders})",
                        (pid, *skus),
                    )
                self.sync_variant_stock(db, pid)
                db.execute(
                    "UPDATE products SET status='pending',reviewed_at=NULL WHERE id=?",
                    (pid,),
                )
                return self.reply(
                    200, {"message": "Variants saved; admin review required"}
                )
        if route == "/api/seller/product-edit":
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required."})
                try:
                    pid = int(data.get("product_id"))
                    price = int(data.get("price_paisa"))
                    stock = int(data.get("stock"))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid numeric fields."})
                name = str(data.get("name", "")).strip()
                category = str(data.get("category", "")).strip()
                description = str(data.get("description", "")).strip()
                short_description = str(data.get("short_description", "")).strip()
                if len(short_description) > 200:
                    return self.reply(
                        400, {"error": "Short description maximum 200 characters"}
                    )
                if not (
                    pid > 0
                    and 3 <= len(name) <= 120
                    and 2 <= len(category) <= 80
                    and 10 <= len(description) <= 1000
                    and 1 <= price <= 10_000_000_000
                    and 0 <= stock <= 1_000_000
                ):
                    return self.reply(400, {"error": "Invalid product details."})
                if db.execute(
                    "SELECT 1 FROM product_variants WHERE product_id=? AND active=1",
                    (pid,),
                ).fetchone():
                    stock = db.execute(
                        "SELECT COALESCE(SUM(stock),0) FROM product_variants WHERE product_id=? AND active=1",
                        (pid,),
                    ).fetchone()[0]
                prior = db.execute(
                    "SELECT id,name FROM products WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                ).fetchone()
                if not prior:
                    return self.reply(404, {"error": "Product not found"})
                import discovery

                db.execute(
                    "INSERT OR IGNORE INTO discovery_products(product_id,brand,slug) VALUES(?,?,?)",
                    (pid, "", discovery.slugify(prior["name"])),
                )
                cur = db.execute(
                    """UPDATE products SET name=?,category=?,description=?,short_description=?,price_paisa=?,stock=?,
                    status='pending',reviewed_at=NULL,rejection_reason=NULL WHERE id=? AND store_id=?""",
                    (
                        name,
                        category,
                        description,
                        short_description,
                        price,
                        stock,
                        pid,
                        store["id"],
                    ),
                )
                if cur.rowcount != 1:
                    return self.reply(404, {"error": "Product not found."})
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    ("product_edited", f"seller_store_{store['id']}", pid, now()),
                )
            return self.reply(
                200, {"message": "Product updated. Admin approval required again."}
            )
        if route == "/api/seller/product-delete":
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required."})
                try:
                    pid = int(data.get("product_id"))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid ID"})
                # Soft-delete from public display, preserving moderation history.
                cur = db.execute(
                    "UPDATE products SET status='rejected' WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                )
                if cur.rowcount != 1:
                    return self.reply(404, {"error": "Product not found"})
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    ("product_removed", f"seller_store_{store['id']}", pid, now()),
                )
            return self.reply(
                200,
                {"message": "Product removed from public listing (record retained)."},
            )
        if route == "/api/seller/product-image":
            with connect() as db:
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Seller access required."})
                try:
                    pid = int(data.get("product_id"))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid product ID"})
                product = db.execute(
                    "SELECT id FROM products WHERE id=? AND store_id=?",
                    (pid, store["id"]),
                ).fetchone()
                if not product:
                    return self.reply(404, {"error": "Product not found."})
                try:
                    filename = self.save_cms_image(data.get("image_base64"), db)
                except ValueError as error:
                    return self.reply(400, {"error": str(error)})
                db.execute(
                    "UPDATE products SET image_name=?,status='pending',reviewed_at=NULL,rejection_reason=NULL WHERE id=?",
                    (filename, pid),
                )
                db.execute(
                    "UPDATE product_images SET is_primary=0 WHERE product_id=?", (pid,)
                )
                db.execute(
                    "INSERT INTO product_images(product_id,image_name,position,is_primary,created_at) VALUES (?,?,?,?,?)",
                    (pid, filename, 0, 1, now()),
                )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    (
                        "product_image_changed",
                        f"seller_store_{store['id']}",
                        pid,
                        now(),
                    ),
                )
            return self.reply(
                200,
                {
                    "message": "Image saved. Product requires admin approval again.",
                    "image_name": filename,
                },
            )
        if route == "/api/seller/product-create":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "seller":
                    return self.reply(403, {"error": "Seller approval required."})
                store = self.seller_store(db)
                if not store:
                    return self.reply(403, {"error": "Store not found."})
                name = str(data.get("name", "")).strip()
                category = str(data.get("category", "")).strip()
                description = str(data.get("description", "")).strip()
                short_description = str(data.get("short_description", "")).strip()
                if len(short_description) > 200:
                    return self.reply(
                        400, {"error": "Short description maximum 200 characters"}
                    )
                try:
                    price_paisa = int(data.get("price_paisa"))
                    stock = int(data.get("stock"))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid price or stock."})
                if not (
                    3 <= len(name) <= 120
                    and 2 <= len(category) <= 80
                    and 10 <= len(description) <= 1000
                    and 1 <= price_paisa <= 100_000_000_00
                    and 0 <= stock <= 1_000_000
                ):
                    return self.reply(400, {"error": "Product information is invalid."})
                count = db.execute(
                    "SELECT COUNT(*) FROM products WHERE store_id=?", (store["id"],)
                ).fetchone()[0]
                # First five listings always require manual review; all subsequent
                # listings also remain pending until trust-based moderation exists.
                cur = db.execute(
                    """INSERT INTO products(store_id,name,category,description,short_description,
                    price_paisa,stock,status,created_at) VALUES (?,?,?,?,?,?,?,'pending',?)""",
                    (
                        store["id"],
                        name,
                        category,
                        description,
                        short_description,
                        price_paisa,
                        stock,
                        now(),
                    ),
                )
                import product_codes

                product_code = product_codes.assign_product_code(
                    db, cur.lastrowid, store["id"]
                )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    (
                        "product_created",
                        f"seller_user_{user['id']}",
                        cur.lastrowid,
                        now(),
                    ),
                )
            return self.reply(
                201,
                {
                    "message": "Product submitted for admin review.",
                    "product_id": cur.lastrowid,
                    "product_code": product_code,
                },
            )
        if route == "/api/admin/product-review":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required."})
                try:
                    product_id = int(data.get("product_id"))
                except (TypeError, ValueError):
                    return self.reply(400, {"error": "Invalid product ID."})
                decision = data.get("decision")
                if decision not in ("approved", "rejected") or product_id <= 0:
                    return self.reply(400, {"error": "Invalid decision."})
                reason = str(data.get("reason", "")).strip()[:500]
                if decision == "rejected" and len(reason) < 5:
                    return self.reply(
                        400, {"error": "Reject করার কারণ অন্তত ৫ অক্ষরে লিখুন।"}
                    )
                cur = db.execute(
                    "UPDATE products SET status=?,reviewed_at=?,rejection_reason=? WHERE id=? AND status='pending'",
                    (
                        decision,
                        now(),
                        reason if decision == "rejected" else None,
                        product_id,
                    ),
                )
                if cur.rowcount != 1:
                    return self.reply(
                        409, {"error": "Product not pending or not found."}
                    )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    (
                        f"product_{decision}",
                        f"admin_user_{user['id']}",
                        product_id,
                        now(),
                    ),
                )
            return self.reply(200, {"message": "Product " + decision})
        if route == "/api/admin/review":
            with connect() as db:
                user = self.current_user(db)
                if not user:
                    return self.reply(401, {"error": "Sign In করুন।"})
                if user["role"] != "admin":
                    return self.reply(403, {"error": "Admin access required."})
                try:
                    application_id = int(data.get("application_id"))
                except (ValueError, TypeError):
                    return self.reply(400, {"error": "Invalid application ID."})
                decision = data.get("decision")
                if decision not in ("approved", "rejected") or application_id <= 0:
                    return self.reply(400, {"error": "Invalid decision."})
                application = db.execute(
                    "SELECT * FROM seller_applications WHERE id=?", (application_id,)
                ).fetchone()
                if not application:
                    return self.reply(404, {"error": "Application not found."})
                if application["status"] != "pending":
                    return self.reply(409, {"error": "Application already reviewed."})
                target = db.execute(
                    "SELECT role FROM users WHERE id=?", (application["user_id"],)
                ).fetchone()
                if not target or target["role"] not in ("customer", "seller_pending"):
                    return self.reply(
                        409, {"error": "Applicant account is not eligible."}
                    )
                db.execute(
                    "UPDATE seller_applications SET status=?,reviewed_at=? WHERE id=?",
                    (decision, now(), application_id),
                )
                if decision == "approved":
                    db.execute(
                        "UPDATE users SET role='seller' WHERE id=?",
                        (application["user_id"],),
                    )
                    db.execute(
                        "INSERT INTO stores(user_id,name,category,about,created_at) VALUES (?,?,?,?,?)",
                        (
                            application["user_id"],
                            application["shop"],
                            application["category"],
                            application["about"],
                            now(),
                        ),
                    )
                db.execute(
                    "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                    (
                        f"seller_{decision}",
                        f"admin_user_{user['id']}",
                        application_id,
                        now(),
                    ),
                )
            return self.reply(200, {"message": "Application " + decision})
        if route == "/api/seller-register":
            if any(
                not isinstance(data.get(k), str)
                for k in [
                    "fullname",
                    "email",
                    "password",
                    "shop",
                    "phone",
                    "category",
                    "about",
                ]
            ):
                return self.reply(400, {"error": "Use valid text fields"})
            fullname = str(data.get("fullname", "")).strip()
            email = str(data.get("email", "")).strip().lower()
            password = data.get("password", "")
            shop = str(data.get("shop", "")).strip()
            phone = str(data.get("phone", "")).strip()
            category = str(data.get("category", "")).strip()
            about = str(data.get("about", "")).strip()
            if not (
                2 <= len(fullname) <= 100
                and 5 <= len(email) <= 254
                and re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email)
                and isinstance(password, str)
                and 8 <= len(password) <= 128
                and 2 <= len(shop) <= 100
                and 10 <= len(phone) <= 18
                and 1 <= len(category) <= 80
                and 10 <= len(about) <= 500
            ):
                return self.reply(
                    400, {"error": "Seller Registration-এর সব তথ্য ঠিকভাবে দিন।"}
                )
            try:
                with connect() as db:
                    cur = db.execute(
                        "INSERT INTO users(fullname,email,password_hash,created_at,role) VALUES (?,?,?,?,?)",
                        (
                            fullname,
                            email,
                            make_password(password),
                            now(),
                            "seller_pending",
                        ),
                    )
                    db.execute(
                        "INSERT INTO seller_applications(user_id,shop,phone,category,about,submitted_at) VALUES (?,?,?,?,?,?)",
                        (cur.lastrowid, shop, phone, category, about, now()),
                    )
            except sqlite3.IntegrityError:
                return self.reply(
                    201,
                    {
                        "message": "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval."
                    },
                )
            return self.reply(
                201,
                {
                    "message": "Continue with Seller Sign In or account recovery. Eligible applications require marketplace approval."
                },
            )
        if route == "/api/signup":
            if any(
                not isinstance(data.get(k), str)
                for k in ["fullname", "email", "password"]
            ):
                return self.reply(400, {"error": "Use valid text fields"})
            fullname = str(data.get("fullname", "")).strip()
            email = str(data.get("email", "")).strip().lower()
            password = data.get("password", "")
            if not (
                2 <= len(fullname) <= 100
                and 5 <= len(email) <= 254
                and "@" in email
                and isinstance(password, str)
                and 8 <= len(password) <= 128
            ):
                return self.reply(
                    400,
                    {"error": "সঠিক নাম, ইমেইল ও কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।"},
                )
            try:
                with connect() as db:
                    db.execute(
                        "INSERT INTO users(fullname,email,password_hash,created_at) VALUES (?,?,?,?)",
                        (fullname, email, make_password(password), now()),
                    )
            except sqlite3.IntegrityError:
                return self.reply(
                    201,
                    {"message": "Continue with customer Sign In or account recovery."},
                )
            return self.reply(
                201, {"message": "Continue with customer Sign In or account recovery."}
            )
        if route in ("/api/signin", "/api/seller-signin", "/api/admin-signin"):
            email = str(data.get("email", "")).strip().lower()
            password = data.get("password", "")
            if not isinstance(password, str) or len(password) > 128:
                return self.reply(400, {"error": "তথ্য সঠিক নয়।"})
            with connect() as db:
                user = db.execute(
                    "SELECT * FROM users WHERE email=?", (email,)
                ).fetchone()
                # Prevent an obvious timing difference for nonexistent accounts.
                candidate = (
                    user["password_hash"]
                    if user
                    else "pbkdf2_sha256$600000$" + "00" * 16 + "$" + "00" * 32
                )
                valid = verify_password(password, candidate)
                if not user or not valid:
                    import security_center

                    security_center.auth_failure(
                        db, self, user, "password_signin_failed"
                    )
                    return self.reply(401, {"error": "ইমেইল বা পাসওয়ার্ড সঠিক নয়।"})
                if route == "/api/signin" and user["role"] != "customer":
                    return self.reply(
                        403,
                        {
                            "error": (
                                "Admin-এর জন্য Admin Sign In ব্যবহার করুন।"
                                if user["role"] == "admin"
                                else "Seller-এর জন্য Seller Sign In ব্যবহার করুন।"
                            )
                        },
                    )
                if route == "/api/seller-signin" and user["role"] not in (
                    "seller",
                    "seller_pending",
                    "seller_staff",
                ):
                    return self.reply(
                        403,
                        {"error": "Customer-এর জন্য Customer Sign In ব্যবহার করুন।"},
                    )
                if route == "/api/admin-signin" and user["role"] not in (
                    "admin",
                    "employee",
                ):
                    return self.reply(
                        403, {"error": "Use an Admin or employee account."}
                    )
                db.execute("BEGIN IMMEDIATE")
                import account_control

                if not account_control.active(db, user["id"]):
                    return self.reply(
                        403, {"error": "Account unavailable. Contact support."}
                    )
                if user["role"] == "employee":
                    import team

                    employee = team.staff(db, user["id"])
                    if not employee or not employee["active"]:
                        return self.reply(403, {"error": "Staff account is inactive"})
                if user["role"] in ("admin", "employee", "seller_staff", "customer"):
                    row = db.execute(
                        "SELECT enabled FROM admin_mfa WHERE user_id=?", (user["id"],)
                    ).fetchone()
                    if (
                        row
                        and row["enabled"]
                        and not admin_mfa.verify(db, user["id"], data.get("otp"))
                    ):
                        import security_center

                        security_center.auth_failure(
                            db, self, user, "mfa_signin_failed"
                        )
                        return self.reply(
                            401,
                            {
                                "error": "Authenticator or recovery code required; wait for a fresh code if already used.",
                                "mfa_required": True,
                            },
                        )
                # Lazy rehash only after password, role, suspension and MFA checks.
                if int(user["password_hash"].split("$")[1]) < 600_000:
                    db.execute(
                        "UPDATE users SET password_hash=? WHERE id=? AND password_hash=?",
                        (make_password(password), user["id"], user["password_hash"]),
                    )
                token = secrets.token_hex(32)
                db.execute(
                    "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)",
                    (
                        hashlib.sha256(token.encode()).hexdigest(),
                        user["id"],
                        int(time.time())
                        + SESSION_BY_ROLE.get(user["role"], SESSION_SECONDS),
                    ),
                )
                import account_security

                account_security.record_login(db, token, self)
            duration = SESSION_BY_ROLE.get(user["role"], SESSION_SECONDS)
            cookie = f"{COOKIE_NAME}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={duration}"
            if self.base_url().startswith("https://"):
                cookie += "; Secure"
            return self.reply(
                200,
                {"message": "Sign In সফল হয়েছে।", "fullname": user["fullname"]},
                cookie,
            )
        if route == "/api/signout":
            with connect() as db:
                cookies = SimpleCookie()
                try:
                    cookies.load(self.headers.get("Cookie", ""))
                except Exception:
                    pass
                if COOKIE_NAME in cookies:
                    db.execute(
                        "DELETE FROM sessions WHERE token_hash=?",
                        (
                            hashlib.sha256(
                                cookies[COOKIE_NAME].value.encode()
                            ).hexdigest(),
                        ),
                    )
            return self.reply(
                200,
                {"message": "Sign Out হয়েছে।"},
                f"{COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
            )
        if route == "/api/seller-apply":
            return self.reply(
                410, {"error": "Become a Seller থেকে নতুন Seller Registration করুন।"}
            )
        return self.reply(404, {"error": "Unknown endpoint"})


def admin_cli(args):
    with connect() as db:
        if args.admin_action == "list":
            rows = db.execute("""SELECT a.id,u.email,a.shop,a.status,a.submitted_at
                                  FROM seller_applications a JOIN users u ON u.id=a.user_id
                                  ORDER BY a.id DESC""").fetchall()
            for row in rows:
                print(dict(row))
            if not rows:
                print("No seller applications yet.")
        else:
            status = args.admin_action
            row = db.execute(
                "SELECT status FROM seller_applications WHERE id=?",
                (args.application_id,),
            ).fetchone()
            if not row:
                raise SystemExit("Application not found")
            if row["status"] != "pending":
                raise SystemExit("Only pending applications can be reviewed")
            db.execute(
                "UPDATE seller_applications SET status=?,reviewed_at=? WHERE id=?",
                (status, now(), args.application_id),
            )
            if status == "approved":
                app = db.execute(
                    "SELECT * FROM seller_applications WHERE id=?",
                    (args.application_id,),
                ).fetchone()
                db.execute(
                    "UPDATE users SET role='seller' WHERE id=? AND role IN ('customer','seller_pending')",
                    (app["user_id"],),
                )
                db.execute(
                    "INSERT OR IGNORE INTO stores(user_id,name,category,about,created_at) VALUES (?,?,?,?,?)",
                    (app["user_id"], app["shop"], app["category"], app["about"], now()),
                )
            db.execute(
                "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                (f"seller_{status}", "local_cli_admin", args.application_id, now()),
            )
            print(f"Application #{args.application_id} → {status}")


def main_unlocked():
    configured_public_url()
    parser = argparse.ArgumentParser(description="BongoraBD local prototype server")
    sub = parser.add_subparsers(dest="command")
    serve = sub.add_parser("serve")
    serve.add_argument(
        "--port", type=int, default=int(os.environ.get("BONGORA_PORT", "5500"))
    )
    admin = sub.add_parser("admin")
    admin.add_argument("admin_action", choices=["list", "approved", "rejected"])
    bootstrap = sub.add_parser(
        "create-admin", help="Promote an existing local customer account to admin"
    )
    bootstrap.add_argument("email")
    admin.add_argument("application_id", nargs="?", type=int)
    args = parser.parse_args()
    init_db()
    if args.command == "create-admin":
        with connect() as db:
            user = db.execute(
                "SELECT id,role FROM users WHERE email=?", (args.email.strip().lower(),)
            ).fetchone()
            if not user:
                raise SystemExit("No account with this email. Sign Up first.")
            if user["role"] != "customer":
                raise SystemExit("Only customer accounts can be promoted.")
            phrase = input("Type PROMOTE to confirm local admin creation: ").strip()
            if phrase != "PROMOTE":
                raise SystemExit("Cancelled")
            db.execute("UPDATE users SET role='admin' WHERE id=?", (user["id"],))
            db.execute(
                "INSERT INTO audit_events(event,actor,target_id,created_at) VALUES (?,?,?,?)",
                ("admin_bootstrap", "local_cli", user["id"], now()),
            )
            print("Admin created. Sign in with this account and open /admin.html")
    elif args.command == "admin":
        if args.admin_action != "list" and args.application_id is None:
            parser.error("Application ID required")
        admin_cli(args)
    else:
        port = args.port if args.command == "serve" else 5500
        needs_setup = prepare_admin_setup()
        print(f"BongoraBD local server: http://127.0.0.1:{port}/", flush=True)
        if needs_setup:
            print(
                f"FIRST ADMIN SETUP: http://127.0.0.1:{port}/admin-setup.html",
                flush=True,
            )
            print(
                "Setup Key is in backend\\admin_setup_key.txt (open the file; do not share it).",
                flush=True,
            )
        server = BoundedHTTPServer(("127.0.0.1", port), Handler)
        server.serve_forever()


def main():
    from runtime_lock import project_lock

    with project_lock(ROOT):
        main_unlocked()


if __name__ == "__main__":
    main()
