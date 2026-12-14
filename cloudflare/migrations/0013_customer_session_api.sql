INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0013_customer_session_api', '2026-12-14');

ALTER TABLE staging_users
  ADD COLUMN fullname TEXT NOT NULL DEFAULT '';
