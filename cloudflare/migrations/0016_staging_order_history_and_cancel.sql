INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0016_staging_order_history_and_cancel', '2026-12-14');

ALTER TABLE staging_order_items
  ADD COLUMN courier_name TEXT NOT NULL DEFAULT '';
ALTER TABLE staging_order_items
  ADD COLUMN tracking_number TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS staging_order_status_history (
  id INTEGER PRIMARY KEY,
  order_item_id INTEGER NOT NULL REFERENCES staging_order_items(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_order_history_item
  ON staging_order_status_history(order_item_id, id);

CREATE TRIGGER IF NOT EXISTS staging_order_item_history_insert
AFTER INSERT ON staging_order_items
BEGIN
  INSERT INTO staging_order_status_history
    (order_item_id,actor_role,old_status,new_status,created_at)
  SELECT NEW.id,'system','',NEW.status,o.created_at
  FROM staging_orders o WHERE o.id=NEW.order_id;
END;

CREATE TRIGGER IF NOT EXISTS staging_order_item_cancel_guard
BEFORE UPDATE OF status ON staging_order_items
WHEN OLD.status IN ('placed','processing') AND NEW.status='cancelled'
BEGIN
  SELECT CASE
    WHEN OLD.variant_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM catalog_variants WHERE id=OLD.variant_id AND product_id=OLD.product_id
    )
    THEN RAISE(ABORT, 'Order variant is no longer available')
  END;
  SELECT CASE
    WHEN OLD.variant_id IS NULL AND NOT EXISTS (
      SELECT 1 FROM catalog_products WHERE id=OLD.product_id
    )
    THEN RAISE(ABORT, 'Order product is no longer available')
  END;
END;

CREATE TRIGGER IF NOT EXISTS staging_order_item_cancel_effects
AFTER UPDATE OF status ON staging_order_items
WHEN OLD.status IN ('placed','processing') AND NEW.status='cancelled'
BEGIN
  UPDATE catalog_variants
    SET stock=stock+OLD.quantity
    WHERE id=OLD.variant_id AND OLD.variant_id IS NOT NULL;
  UPDATE catalog_products
    SET stock=stock+OLD.quantity
    WHERE id=OLD.product_id AND OLD.variant_id IS NULL;

  INSERT INTO staging_order_status_history
    (order_item_id,actor_role,old_status,new_status,created_at)
  VALUES (NEW.id,'customer',OLD.status,NEW.status,strftime('%Y-%m-%dT%H:%M:%fZ','now'));

  UPDATE staging_orders
  SET subtotal_paisa=(
        SELECT COALESCE(SUM(line_total_paisa),0)
        FROM staging_order_items
        WHERE order_id=OLD.order_id AND status!='cancelled'
      ),
      shipping_paisa=CASE
        WHEN EXISTS (
          SELECT 1 FROM staging_order_items
          WHERE order_id=OLD.order_id AND status!='cancelled'
        ) THEN shipping_paisa
        ELSE 0
      END,
      discount_paisa=MIN(
        discount_paisa,
        (
          SELECT COALESCE(SUM(line_total_paisa),0)
          FROM staging_order_items
          WHERE order_id=OLD.order_id AND status!='cancelled'
        )
      ),
      total_paisa=MAX(
        0,
        (
          SELECT COALESCE(SUM(line_total_paisa),0)
          FROM staging_order_items
          WHERE order_id=OLD.order_id AND status!='cancelled'
        )
        + CASE
            WHEN EXISTS (
              SELECT 1 FROM staging_order_items
              WHERE order_id=OLD.order_id AND status!='cancelled'
            ) THEN shipping_paisa
            ELSE 0
          END
        - MIN(
            discount_paisa,
            (
              SELECT COALESCE(SUM(line_total_paisa),0)
              FROM staging_order_items
              WHERE order_id=OLD.order_id AND status!='cancelled'
            )
          )
      )
  WHERE id=OLD.order_id;
END;
