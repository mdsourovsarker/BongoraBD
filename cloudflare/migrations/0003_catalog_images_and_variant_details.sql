CREATE TABLE catalog_images (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  image_name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  is_primary INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
  alt TEXT NOT NULL DEFAULT ''
);

CREATE INDEX catalog_images_product_order
  ON catalog_images(product_id, is_primary DESC, position, id);

ALTER TABLE catalog_variants
  ADD COLUMN model TEXT NOT NULL DEFAULT '';
