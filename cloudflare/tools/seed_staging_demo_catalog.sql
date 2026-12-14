-- Synthetic staging fixtures only. Never apply this file to production.
INSERT OR IGNORE INTO catalog_stores
  (id, name, seller_code, active, category, about, created_at, avatar, banner)
VALUES
  (900000000, 'DEMO ONLY - BongoraBD Staging Store', 'DEMO-STAGING', 1,
   'Demo catalog',
   'Synthetic staging data only. This is not a real seller or inventory; do not fulfill orders.',
   '2026-12-14', '', '');

INSERT OR IGNORE INTO catalog_products
  (id, product_code, store_id, name, category, description, price_paisa, stock,
   status, created_at, image_name, short_description, brand, slug)
VALUES
  (900000001, 'DEMO-PANJABI', 900000000,
   'DEMO ONLY - Cotton Panjabi (Staging)',
   'Fashion & Clothing',
   'Synthetic staging data only. Not a real item; do not fulfill orders.',
   129900, 8, 'approved', '2026-12-14', NULL,
   'Staging demo item; no real sale.', 'DEMO', 'demo-cotton-panjabi'),
  (900000002, 'DEMO-NOTEBOOK', 900000000,
   'DEMO ONLY - Hardcover Notebook (Staging)',
   'Books',
   'Synthetic staging data only. Not a real item; do not fulfill orders.',
   29500, 20, 'approved', '2026-12-14', NULL,
   'Staging demo item; no real sale.', 'DEMO', 'demo-hardcover-notebook'),
  (900000003, 'DEMO-SMARTPHONE', 900000000,
   'DEMO ONLY - Entry Smartphone (Staging)',
   'Mobile Phones',
   'Synthetic staging data only. Not a real item; do not fulfill orders.',
   849000, 5, 'approved', '2026-12-14', NULL,
   'Staging demo item; no real sale.', 'DEMO', 'demo-entry-smartphone'),
  (900000004, 'DEMO-DESK-ORGANIZER', 900000000,
   'DEMO ONLY - Wooden Desk Organizer (Staging)',
   'Furniture',
   'Synthetic staging data only. Not a real item; do not fulfill orders.',
   159900, 12, 'approved', '2026-12-14', NULL,
   'Staging demo item; no real sale.', 'DEMO', 'demo-wooden-desk-organizer');

INSERT OR IGNORE INTO catalog_variants
  (id, product_id, sku, size, color, price_paisa, stock, active, model)
VALUES
  (900000101, 900000001, 'DEMO-PANJABI-M-NAVY', 'M', 'Navy', 129900, 4, 1, 'DEMO'),
  (900000102, 900000001, 'DEMO-PANJABI-L-BLACK', 'L', 'Black', 129900, 4, 1, 'DEMO'),
  (900000103, 900000003, 'DEMO-PHONE-64GB', '', 'Black', 849000, 2, 1, '64 GB'),
  (900000104, 900000003, 'DEMO-PHONE-128GB', '', 'Blue', 949000, 3, 1, '128 GB');
