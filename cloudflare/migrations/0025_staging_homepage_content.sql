INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0025_staging_homepage_content', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_website_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_banners (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_name TEXT NOT NULL DEFAULT '',
  button_label TEXT NOT NULL,
  button_url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 100 CHECK (position BETWEEN 0 AND 9999),
  visible INTEGER NOT NULL DEFAULT 1 CHECK (visible IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS catalog_banners_public_order
  ON catalog_banners(visible,position,id);
