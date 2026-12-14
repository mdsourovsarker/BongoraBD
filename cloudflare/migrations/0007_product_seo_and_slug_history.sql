CREATE TABLE catalog_slug_history (
  product_id INTEGER NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  PRIMARY KEY (product_id, slug)
);

CREATE INDEX catalog_slug_history_lookup
  ON catalog_slug_history(slug, product_id);

CREATE TABLE catalog_seo_templates (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT NOT NULL,
  description TEXT NOT NULL
);

INSERT INTO catalog_seo_templates (id, title, description)
VALUES (
  1,
  '{name} | {category} | BongoraBD',
  'Shop {name} in {category} on BongoraBD. Price: BDT {price}. Sold by {seller}.'
);

CREATE TABLE catalog_product_seo (
  product_id INTEGER PRIMARY KEY REFERENCES catalog_products(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL
);
