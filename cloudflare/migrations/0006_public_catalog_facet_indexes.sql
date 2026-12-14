CREATE INDEX catalog_products_public_brand
  ON catalog_products(status, brand, store_id);

CREATE INDEX catalog_variants_public_color
  ON catalog_variants(active, color, product_id);

CREATE INDEX catalog_variants_public_size
  ON catalog_variants(active, size, product_id);
