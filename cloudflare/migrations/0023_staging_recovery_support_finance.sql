INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0023_staging_recovery_support_finance', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_recovery_requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES staging_users(id),
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'issued', 'completed', 'closed'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_recovery_pending
  ON staging_recovery_requests(user_id)
  WHERE status='pending';

CREATE TABLE IF NOT EXISTS staging_recovery_tokens (
  token_hash TEXT PRIMARY KEY,
  request_id INTEGER NOT NULL UNIQUE REFERENCES staging_recovery_requests(id),
  user_id INTEGER NOT NULL REFERENCES staging_users(id),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  issued_by INTEGER NOT NULL REFERENCES staging_users(id)
);

CREATE TABLE IF NOT EXISTS staging_recovery_limits (
  subject_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_support_tickets (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES staging_users(id),
  kind TEXT NOT NULL CHECK (kind IN ('support', 'refund', 'dispute')),
  item_id INTEGER REFERENCES staging_order_items(id),
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'approved', 'rejected', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  refund_reference TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_ticket_active_item
  ON staging_support_tickets(owner_id,item_id,kind)
  WHERE kind IN ('refund','dispute') AND status NOT IN ('rejected','resolved');

CREATE INDEX IF NOT EXISTS idx_staging_support_ticket_owner
  ON staging_support_tickets(owner_id,id);

CREATE TABLE IF NOT EXISTS staging_shipment_history (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES staging_order_items(id),
  actor_id INTEGER NOT NULL REFERENCES staging_users(id),
  courier_name TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_shipment_history_item
  ON staging_shipment_history(item_id,id);

CREATE TABLE IF NOT EXISTS staging_ticket_messages (
  id INTEGER PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES staging_support_tickets(id),
  author_id INTEGER NOT NULL REFERENCES staging_users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_sale_snapshots (
  item_id INTEGER PRIMARY KEY REFERENCES staging_order_items(id),
  store_id INTEGER NOT NULL REFERENCES catalog_stores(id),
  gross_paisa INTEGER NOT NULL CHECK (gross_paisa >= 0),
  commission_bps INTEGER NOT NULL CHECK (commission_bps BETWEEN 0 AND 5000),
  commission_paisa INTEGER NOT NULL CHECK (commission_paisa >= 0),
  net_paisa INTEGER NOT NULL CHECK (net_paisa >= 0),
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS staging_sale_snapshot_no_update
BEFORE UPDATE ON staging_sale_snapshots
BEGIN
  SELECT RAISE(ABORT, 'Sale snapshots are immutable');
END;

CREATE TRIGGER IF NOT EXISTS staging_sale_snapshot_no_delete
BEFORE DELETE ON staging_sale_snapshots
BEGIN
  SELECT RAISE(ABORT, 'Sale snapshots are immutable');
END;

CREATE TABLE IF NOT EXISTS staging_financial_policy (
  id INTEGER PRIMARY KEY CHECK (id=1),
  commission_bps INTEGER NOT NULL DEFAULT 500 CHECK (commission_bps=500),
  refund_threshold_paisa INTEGER NOT NULL DEFAULT 10000000
    CHECK (refund_threshold_paisa >= 100),
  payout_threshold_paisa INTEGER NOT NULL DEFAULT 10000000
    CHECK (payout_threshold_paisa >= 100),
  revision INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO staging_financial_policy (id)
VALUES (1);

CREATE TABLE IF NOT EXISTS staging_payout_request_keys (
  user_id INTEGER NOT NULL REFERENCES staging_users(id),
  request_key TEXT NOT NULL,
  payout_id INTEGER NOT NULL REFERENCES staging_seller_payouts(id),
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  PRIMARY KEY (user_id,request_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_payout_pending_amount
  ON staging_seller_payouts(store_id,amount_paisa)
  WHERE status IN ('requested','approved');

CREATE TABLE IF NOT EXISTS staging_financial_approval_requests (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('refund', 'payout')),
  target_id INTEGER NOT NULL,
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  payload_hash TEXT NOT NULL,
  operation_key TEXT NOT NULL UNIQUE,
  initiator_id INTEGER NOT NULL REFERENCES staging_users(id),
  reviewer_id INTEGER REFERENCES staging_users(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'consumed')),
  revision INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_staging_financial_approval_status
  ON staging_financial_approval_requests(status,id);
