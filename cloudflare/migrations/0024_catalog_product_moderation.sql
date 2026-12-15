INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0024_catalog_product_moderation', '2026-12-14');

ALTER TABLE catalog_products
  ADD COLUMN reviewed_at TEXT;

ALTER TABLE catalog_products
  ADD COLUMN rejection_reason TEXT;
