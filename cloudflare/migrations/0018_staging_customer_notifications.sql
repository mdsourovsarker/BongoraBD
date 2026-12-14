INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0018_staging_customer_notifications', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_notification_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id) ON DELETE CASCADE,
  product_alerts INTEGER NOT NULL DEFAULT 0 CHECK (product_alerts IN (0, 1)),
  marketing_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (marketing_opt_in IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_notification_consent_history (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  product_alerts INTEGER NOT NULL CHECK (product_alerts IN (0, 1)),
  marketing_opt_in INTEGER NOT NULL CHECK (marketing_opt_in IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_product_watches (
  user_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  last_price INTEGER NOT NULL CHECK (last_price > 0),
  last_stock INTEGER NOT NULL CHECK (last_stock >= 0),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE IF NOT EXISTS staging_notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE (user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_staging_notifications_user
  ON staging_notifications(user_id, id);
CREATE INDEX IF NOT EXISTS idx_staging_product_watches_product
  ON staging_product_watches(product_id);
