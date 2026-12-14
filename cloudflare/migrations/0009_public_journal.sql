CREATE TABLE catalog_articles (
  record_id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  slug TEXT NOT NULL,
  published_at TEXT NOT NULL
);

CREATE INDEX catalog_articles_public_order
  ON catalog_articles(record_id DESC);

CREATE TABLE catalog_article_slug_history (
  record_id INTEGER NOT NULL REFERENCES catalog_articles(record_id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  PRIMARY KEY (record_id, slug)
);

CREATE INDEX catalog_article_slug_history_lookup
  ON catalog_article_slug_history(slug, record_id);
