DELETE FROM catalog_reviews
WHERE target_type='product'
  AND target_id BETWEEN 900000001 AND 900000004;

DELETE FROM catalog_reviews
WHERE target_type='seller' AND target_id=900000001;

DELETE FROM catalog_variants
WHERE product_id BETWEEN 900000001 AND 900000004;

DELETE FROM catalog_products
WHERE id BETWEEN 900000001 AND 900000004
  AND name LIKE 'DEMO ONLY -%'
  AND description LIKE '%Synthetic staging data only%';

DELETE FROM catalog_stores
WHERE id=900000001
  AND name='DEMO ONLY - Synthetic Staging Store';
