CREATE TABLE catalog_categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT '◈',
  position INTEGER NOT NULL DEFAULT 100,
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  parent_id INTEGER REFERENCES catalog_categories(id)
);

CREATE INDEX catalog_categories_public_order
  ON catalog_categories(visible, parent_id, position, name);

CREATE TABLE catalog_variants (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  size TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  price_paisa INTEGER NOT NULL CHECK (price_paisa > 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (product_id, sku)
);

CREATE INDEX catalog_variants_filter
  ON catalog_variants(product_id, active, color, size, price_paisa, stock);

ALTER TABLE catalog_products
  ADD COLUMN brand TEXT NOT NULL DEFAULT '';
