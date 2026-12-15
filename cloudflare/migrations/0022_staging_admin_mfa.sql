INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0022_staging_admin_mfa', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_admin_mfa (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  last_step INTEGER NOT NULL DEFAULT -1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_admin_recovery (
  user_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  PRIMARY KEY (user_id, code_hash)
);

CREATE TABLE IF NOT EXISTS staging_admin_bootstrap (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  claim_token TEXT,
  claim_expires INTEGER,
  completed_at TEXT,
  owner_user_id INTEGER REFERENCES staging_users(id)
);

INSERT OR IGNORE INTO staging_admin_bootstrap (id)
VALUES (1);

CREATE TABLE IF NOT EXISTS staging_audit_events (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER NOT NULL REFERENCES staging_users(id),
  event TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staging_audit_actor_time
  ON staging_audit_events(actor_id, created_at);

ALTER TABLE catalog_stores
  ADD COLUMN owner_user_id INTEGER REFERENCES staging_users(id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_catalog_stores_owner
  ON catalog_stores(owner_user_id)
  WHERE owner_user_id IS NOT NULL;
