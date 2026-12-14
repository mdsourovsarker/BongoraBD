ALTER TABLE catalog_stores
  ADD COLUMN category TEXT NOT NULL DEFAULT '';

ALTER TABLE catalog_stores
  ADD COLUMN about TEXT NOT NULL DEFAULT '';

ALTER TABLE catalog_stores
  ADD COLUMN created_at TEXT NOT NULL DEFAULT '';

ALTER TABLE catalog_stores
  ADD COLUMN avatar TEXT NOT NULL DEFAULT '';

ALTER TABLE catalog_stores
  ADD COLUMN banner TEXT NOT NULL DEFAULT '';

CREATE TABLE catalog_reviews (
  id INTEGER PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('product', 'seller')),
  target_id INTEGER NOT NULL,
  fullname TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX catalog_reviews_public_target
  ON catalog_reviews(target_type, target_id, deleted_at, id DESC);
