CREATE TABLE catalog_public_media (
  name TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('product', 'store', 'category')),
  owner_id INTEGER NOT NULL,
  content_type TEXT NOT NULL
    CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  PRIMARY KEY (name, owner_type, owner_id)
);

CREATE INDEX catalog_public_media_lookup
  ON catalog_public_media(name, owner_type, owner_id);
