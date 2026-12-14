INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0011_staging_identity_and_checkout', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_credentials (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_credentials_email
  ON staging_credentials(email);

CREATE TABLE IF NOT EXISTS staging_checkout_coupons (
  code TEXT PRIMARY KEY,
  discount_paisa INTEGER NOT NULL CHECK (discount_paisa >= 0),
  minimum_paisa INTEGER NOT NULL DEFAULT 0 CHECK (minimum_paisa >= 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  per_customer_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 1)
);

CREATE TABLE IF NOT EXISTS staging_coupon_redemptions (
  coupon_code TEXT NOT NULL REFERENCES staging_checkout_coupons(code),
  customer_id INTEGER NOT NULL REFERENCES staging_users(id),
  order_id INTEGER NOT NULL REFERENCES staging_orders(id),
  discount_paisa INTEGER NOT NULL CHECK (discount_paisa >= 0),
  redeemed_at TEXT NOT NULL,
  PRIMARY KEY (coupon_code, customer_id, order_id)
);
