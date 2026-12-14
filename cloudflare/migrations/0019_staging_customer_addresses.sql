INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0019_staging_customer_addresses', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_customer_addresses (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  recipient TEXT NOT NULL CHECK (length(recipient) BETWEEN 2 AND 100),
  phone TEXT NOT NULL CHECK (length(phone) BETWEEN 10 AND 16),
  address TEXT NOT NULL CHECK (length(address) BETWEEN 10 AND 400),
  zone TEXT NOT NULL CHECK (zone IN ('dhaka', 'outside')),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_customer_address_default
  ON staging_customer_addresses(user_id) WHERE is_default=1;
CREATE INDEX IF NOT EXISTS idx_staging_customer_address_user
  ON staging_customer_addresses(user_id, is_default DESC, id DESC);

CREATE TRIGGER IF NOT EXISTS staging_customer_address_limit
BEFORE INSERT ON staging_customer_addresses
WHEN (SELECT COUNT(*) FROM staging_customer_addresses WHERE user_id=NEW.user_id) >= 20
BEGIN
  SELECT RAISE(ABORT, 'Maximum 20 addresses');
END;
