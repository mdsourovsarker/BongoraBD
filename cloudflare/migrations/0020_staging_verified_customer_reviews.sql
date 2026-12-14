INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0020_staging_verified_customer_reviews', '2026-12-14');

ALTER TABLE catalog_reviews
  ADD COLUMN author_id INTEGER REFERENCES staging_users(id) ON DELETE SET NULL;
ALTER TABLE catalog_reviews
  ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

UPDATE catalog_reviews SET updated_at=created_at WHERE updated_at='';

CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_review_author_target
  ON catalog_reviews(author_id,target_type,target_id) WHERE author_id IS NOT NULL;
