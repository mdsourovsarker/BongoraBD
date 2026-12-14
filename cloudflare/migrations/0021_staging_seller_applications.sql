INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0021_staging_seller_applications', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_seller_applications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES staging_users(id),
  shop TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  about TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_staging_seller_applications_status
  ON staging_seller_applications(status, submitted_at, id);
