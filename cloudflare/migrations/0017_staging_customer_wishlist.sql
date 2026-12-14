INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0017_staging_customer_wishlist', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_wishlists (
  customer_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (customer_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_staging_wishlist_product
  ON staging_wishlists(product_id);
CREATE INDEX IF NOT EXISTS idx_staging_wishlist_customer_date
  ON staging_wishlists(customer_id, created_at DESC, product_id DESC);
