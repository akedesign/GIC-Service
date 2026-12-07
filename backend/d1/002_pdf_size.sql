-- Run as one D1 batch so the metadata change is atomic. R2 objects keep their keys.
CREATE TABLE files_v125 (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  pathname TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL CHECK(size BETWEEN 0 AND CASE WHEN lower(substr(name,-4))='.pdf' THEN 100000000 ELSE 20971520 END),
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO files_v125 (id, owner_id, pathname, name, mime, size, verified, created_at)
SELECT id, owner_id, pathname, name, mime, size, verified, created_at FROM files;
DROP TABLE files;
ALTER TABLE files_v125 RENAME TO files;
