CREATE TABLE IF NOT EXISTS staging_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0010_staging_transaction_projection', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('customer', 'seller', 'seller_pending', 'admin', 'employee')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS staging_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES staging_users(id),
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  device TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS staging_reauth (
  session_id TEXT PRIMARY KEY REFERENCES staging_sessions(id),
  verified_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_customer_carts (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id),
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES staging_users(id),
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_zone TEXT NOT NULL CHECK (delivery_zone IN ('dhaka', 'outside')),
  payment_method TEXT NOT NULL CHECK (payment_method = 'cod'),
  subtotal_paisa INTEGER NOT NULL CHECK (subtotal_paisa >= 0),
  shipping_paisa INTEGER NOT NULL CHECK (shipping_paisa >= 0),
  discount_paisa INTEGER NOT NULL DEFAULT 0 CHECK (discount_paisa >= 0),
  total_paisa INTEGER NOT NULL CHECK (total_paisa >= 0),
  status TEXT NOT NULL DEFAULT 'placed',
  coupon_code TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES staging_orders(id),
  product_id INTEGER NOT NULL,
  store_id INTEGER NOT NULL,
  product_name TEXT NOT NULL,
  variant_id INTEGER,
  variant_label TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paisa INTEGER NOT NULL CHECK (unit_price_paisa > 0),
  line_total_paisa INTEGER NOT NULL CHECK (line_total_paisa >= 0),
  status TEXT NOT NULL DEFAULT 'placed'
    CHECK (status IN ('placed', 'processing', 'shipped', 'delivered', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS staging_order_request_keys (
  customer_id INTEGER NOT NULL REFERENCES staging_users(id),
  request_key TEXT NOT NULL,
  order_id INTEGER NOT NULL REFERENCES staging_orders(id),
  payload_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (customer_id, request_key)
);

CREATE TABLE IF NOT EXISTS staging_financial_entries (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL REFERENCES staging_order_items(id),
  kind TEXT NOT NULL CHECK (kind IN ('collection', 'refund')),
  gross_paisa INTEGER NOT NULL CHECK (gross_paisa >= 0),
  commission_paisa INTEGER NOT NULL CHECK (commission_paisa >= 0),
  net_paisa INTEGER NOT NULL CHECK (net_paisa >= 0),
  reference TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (item_id, kind)
);

CREATE TABLE IF NOT EXISTS staging_seller_payouts (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL,
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'approved', 'paid', 'rejected')),
  reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_financial_approvals (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('refund', 'payout')),
  target_id INTEGER NOT NULL,
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  operation_key TEXT NOT NULL UNIQUE,
  initiator_id INTEGER NOT NULL REFERENCES staging_users(id),
  reviewer_id INTEGER REFERENCES staging_users(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS staging_private_media (
  object_name TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('seller', 'customer', 'order')),
  owner_id INTEGER NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  uploaded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_sessions_user
  ON staging_sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS idx_staging_orders_customer
  ON staging_orders(customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_staging_order_items_order
  ON staging_order_items(order_id, id);
CREATE INDEX IF NOT EXISTS idx_staging_financial_store
  ON staging_financial_entries(store_id, created_at);
CREATE INDEX IF NOT EXISTS idx_staging_payout_store
  ON staging_seller_payouts(store_id, status);
