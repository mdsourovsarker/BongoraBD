INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0026_store_identity_change_requests', '2026-12-14');

CREATE TABLE IF NOT EXISTS catalog_store_change_requests (
  id INTEGER PRIMARY KEY,
  store_id INTEGER NOT NULL REFERENCES catalog_stores(id),
  requester_id INTEGER NOT NULL REFERENCES staging_users(id),
  previous_json TEXT NOT NULL,
  proposed_json TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewer_id INTEGER REFERENCES staging_users(id),
  review_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS catalog_store_one_pending_change
  ON catalog_store_change_requests(store_id)
  WHERE status='pending';

CREATE INDEX IF NOT EXISTS catalog_store_change_queue
  ON catalog_store_change_requests(status,id DESC);
