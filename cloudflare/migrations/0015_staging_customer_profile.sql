INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0015_staging_customer_profile', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_customer_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL DEFAULT '',
  delivery_address TEXT NOT NULL DEFAULT '',
  delivery_zone TEXT NOT NULL DEFAULT 'outside'
    CHECK (delivery_zone IN ('dhaka', 'outside')),
  updated_at TEXT NOT NULL
);
