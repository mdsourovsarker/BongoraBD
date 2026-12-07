"""Stable public seller and product codes; internal database IDs remain unchanged."""

import secrets
import sqlite3


ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
CODE_ATTEMPTS = 12


def _token(length):
    return "".join(secrets.choice(ALPHABET) for _ in range(length))


def _new_seller_code(db):
    for _ in range(CODE_ATTEMPTS):
        code = _token(4)
        if not db.execute("SELECT 1 FROM stores WHERE seller_code=?", (code,)).fetchone():
            return code
    raise RuntimeError("Could not generate a unique seller code")


def _new_product_code(db, seller_code):
    for _ in range(CODE_ATTEMPTS):
        code = f"BG-{seller_code}-P{_token(6)}"
        if not db.execute("SELECT 1 FROM products WHERE product_code=?", (code,)).fetchone():
            return code
    raise RuntimeError("Could not generate a unique product code")


def assign_seller_code(db, store_id):
    store = db.execute(
        "SELECT seller_code FROM stores WHERE id=?", (store_id,)
    ).fetchone()
    if not store:
        raise ValueError("Store not found")
    if store["seller_code"]:
        return store["seller_code"]

    for _ in range(CODE_ATTEMPTS):
        code = _new_seller_code(db)
        try:
            db.execute(
                "UPDATE stores SET seller_code=? WHERE id=? AND (seller_code IS NULL OR seller_code='')",
                (code, store_id),
            )
        except sqlite3.IntegrityError:
            continue
        updated = db.execute(
            "SELECT seller_code FROM stores WHERE id=?", (store_id,)
        ).fetchone()
        return updated["seller_code"]
    raise RuntimeError("Could not assign a unique seller code")


def assign_product_code(db, product_id, store_id):
    existing = db.execute(
        "SELECT product_code FROM products WHERE id=? AND store_id=?",
        (product_id, store_id),
    ).fetchone()
    if not existing:
        raise ValueError("Product not found in store")
    if existing["product_code"]:
        return existing["product_code"]

    seller_code = assign_seller_code(db, store_id)
    for _ in range(CODE_ATTEMPTS):
        code = _new_product_code(db, seller_code)
        try:
            db.execute(
                "UPDATE products SET product_code=? WHERE id=? AND store_id=? AND (product_code IS NULL OR product_code='')",
                (code, product_id, store_id),
            )
        except sqlite3.IntegrityError:
            continue
        updated = db.execute(
            "SELECT product_code FROM products WHERE id=? AND store_id=?",
            (product_id, store_id),
        ).fetchone()
        return updated["product_code"]
    raise RuntimeError("Could not assign a unique product code")


def init_schema(db):
    store_columns = {row[1] for row in db.execute("PRAGMA table_info(stores)")}
    if "seller_code" not in store_columns:
        db.execute("ALTER TABLE stores ADD COLUMN seller_code TEXT")
    product_columns = {row[1] for row in db.execute("PRAGMA table_info(products)")}
    if "product_code" not in product_columns:
        db.execute("ALTER TABLE products ADD COLUMN product_code TEXT")

    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_stores_seller_code "
        "ON stores(seller_code) WHERE seller_code IS NOT NULL AND seller_code!=''"
    )
    db.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_products_product_code "
        "ON products(product_code) WHERE product_code IS NOT NULL AND product_code!=''"
    )

    for row in db.execute("SELECT id FROM stores WHERE seller_code IS NULL OR seller_code=''"):
        assign_seller_code(db, row["id"])
    for row in db.execute(
        """SELECT p.id,p.store_id FROM products p
        WHERE p.product_code IS NULL OR p.product_code=''"""
    ):
        assign_product_code(db, row["id"], row["store_id"])
