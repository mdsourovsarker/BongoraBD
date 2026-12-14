INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0012_atomic_staging_checkout', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_order_sequences (
  name TEXT PRIMARY KEY CHECK (name = 'orders'),
  value INTEGER NOT NULL CHECK (value >= 0)
);

INSERT OR IGNORE INTO staging_order_sequences (name, value)
SELECT 'orders', COALESCE(MAX(id), 0) FROM staging_orders;

CREATE TRIGGER IF NOT EXISTS staging_order_item_validate
BEFORE INSERT ON staging_order_items
BEGIN
  SELECT CASE
    WHEN NEW.line_total_paisa != NEW.quantity * NEW.unit_price_paisa
    THEN RAISE(ABORT, 'Order item total is invalid')
  END;

  SELECT CASE
    WHEN NEW.variant_id IS NULL AND NOT EXISTS (
      SELECT 1
      FROM catalog_products p
      JOIN catalog_stores s ON s.id = p.store_id
      WHERE p.id = NEW.product_id
        AND p.store_id = NEW.store_id
        AND p.status = 'approved'
        AND s.active = 1
        AND p.price_paisa = NEW.unit_price_paisa
        AND p.stock >= NEW.quantity
    )
    THEN RAISE(ABORT, 'Product changed or stock is insufficient')
  END;

  SELECT CASE
    WHEN NEW.variant_id IS NOT NULL AND NOT EXISTS (
      SELECT 1
      FROM catalog_products p
      JOIN catalog_stores s ON s.id = p.store_id
      JOIN catalog_variants v ON v.product_id = p.id
      WHERE p.id = NEW.product_id
        AND p.store_id = NEW.store_id
        AND p.status = 'approved'
        AND s.active = 1
        AND v.id = NEW.variant_id
        AND v.active = 1
        AND v.price_paisa = NEW.unit_price_paisa
        AND v.stock >= NEW.quantity
    )
    THEN RAISE(ABORT, 'Product variant changed or stock is insufficient')
  END;
END;

CREATE TRIGGER IF NOT EXISTS staging_coupon_redemption_validate
BEFORE INSERT ON staging_coupon_redemptions
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
      FROM staging_checkout_coupons c
      JOIN staging_orders o ON o.id = NEW.order_id
      WHERE c.code = NEW.coupon_code
        AND c.active = 1
        AND o.customer_id = NEW.customer_id
        AND o.coupon_code = c.code
        AND o.subtotal_paisa >= c.minimum_paisa
        AND NEW.discount_paisa = o.discount_paisa
        AND NEW.discount_paisa <= c.discount_paisa
    )
    THEN RAISE(ABORT, 'Coupon is no longer available')
  END;

  SELECT CASE
    WHEN (
      SELECT COUNT(*)
      FROM staging_coupon_redemptions r
      WHERE r.coupon_code = NEW.coupon_code
        AND r.customer_id = NEW.customer_id
    ) >= (
      SELECT per_customer_limit
      FROM staging_checkout_coupons
      WHERE code = NEW.coupon_code
    )
    THEN RAISE(ABORT, 'Coupon use limit reached')
  END;
END;
