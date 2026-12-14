ALTER TABLE catalog_categories
  ADD COLUMN image_name TEXT NOT NULL DEFAULT '';

ALTER TABLE catalog_products
  ADD COLUMN slug TEXT NOT NULL DEFAULT '';
