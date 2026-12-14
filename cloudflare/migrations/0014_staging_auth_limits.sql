INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0014_staging_auth_limits', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_auth_attempts (
  subject_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0)
);

CREATE INDEX IF NOT EXISTS idx_staging_auth_attempts_window
  ON staging_auth_attempts(window_start);
