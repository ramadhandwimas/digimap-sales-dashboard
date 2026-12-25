-- Run only against a new, isolated shared storage database, never the legacy
-- Price Ticket D1 archive. No drop/truncate/overwrite of existing tables.
CREATE TABLE IF NOT EXISTS m238_shared_objects (
  namespace TEXT NOT NULL CHECK(namespace IN ('price-ticket','queue')),
  object_key TEXT NOT NULL,
  etag TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('json','binary')),
  size INTEGER NOT NULL CHECK(size >= 0),
  chunks INTEGER NOT NULL CHECK(chunks >= 0),
  sha256 TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(namespace, object_key)
);
CREATE TABLE IF NOT EXISTS m238_shared_chunks (
  namespace TEXT NOT NULL,
  object_key TEXT NOT NULL,
  seq INTEGER NOT NULL,
  payload BLOB NOT NULL,
  PRIMARY KEY(namespace,object_key,seq),
  FOREIGN KEY(namespace, object_key) REFERENCES m238_shared_objects(namespace,object_key)
);
