CREATE TABLE catalog_stores (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  seller_code TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE catalog_products (
  id INTEGER PRIMARY KEY,
  product_code TEXT,
  store_id INTEGER NOT NULL REFERENCES catalog_stores(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  price_paisa INTEGER NOT NULL CHECK (price_paisa > 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  image_name TEXT,
  short_description TEXT NOT NULL DEFAULT ''
);

CREATE INDEX catalog_products_public_order
  ON catalog_products(status, id DESC, store_id);

CREATE INDEX catalog_stores_active
  ON catalog_stores(active, id);
