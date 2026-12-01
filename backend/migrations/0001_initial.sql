-- Draft schema. Not connected to the live app until the Worker and client adapter ship.
-- Apply through the migration runner; no BEGIN/COMMIT inside D1 batch().
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL COLLATE NOCASE UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('Manager','Admin','Staff','Freelance')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algorithm TEXT NOT NULL,
  profile_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(profile_json)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

-- Each logical record/document is separate, never the entire workspace in one row.
-- Files are private R2 objects, not base64 in payload_json.
CREATE TABLE records (
  kind TEXT NOT NULL CHECK (kind IN ('client','request','job','document','meeting')),
  id TEXT NOT NULL,
  client_id TEXT,
  request_id TEXT,
  job_id TEXT,
  display_number TEXT,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)
    AND length(CAST(payload_json AS BLOB)) <= 1000000),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id),
  deleted_at TEXT,
  PRIMARY KEY(kind,id)
);
CREATE UNIQUE INDEX record_numbers ON records(kind,display_number)
  WHERE display_number IS NOT NULL;
CREATE INDEX records_client ON records(client_id,kind);
CREATE INDEX records_request ON records(request_id,kind);
CREATE INDEX records_job ON records(job_id,kind);
CREATE INDEX records_changed ON records(updated_at,kind,id);

CREATE TABLE number_sequences (
  namespace TEXT PRIMARY KEY NOT NULL,
  last_value INTEGER NOT NULL CHECK (last_value >= 0)
);

CREATE TABLE files (
  id TEXT PRIMARY KEY NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  owner_kind TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
  sha256 TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('staged','committed','deleted')),
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  committed_at TEXT,
  deleted_at TEXT,
  FOREIGN KEY(owner_kind,owner_id) REFERENCES records(kind,id)
);
CREATE INDEX files_owner ON files(owner_kind,owner_id,state);

-- Keep history even when a client/job is deleted. No cascading record foreign key.
CREATE TABLE events (
  event_id TEXT PRIMARY KEY NOT NULL,
  entity_kind TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  client_id TEXT,
  job_id TEXT,
  event_type TEXT NOT NULL,
  actor_json TEXT NOT NULL CHECK (json_valid(actor_json)),
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)
    AND length(CAST(payload_json AS BLOB)) <= 1000000),
  occurred_at TEXT,
  server_received_at TEXT NOT NULL,
  clock_source TEXT NOT NULL CHECK (clock_source IN ('server','device','unknown')),
  source TEXT NOT NULL
);
CREATE INDEX events_entity ON events(entity_kind,entity_id,server_received_at);
CREATE INDEX events_job ON events(job_id,server_received_at);
CREATE INDEX events_client ON events(client_id,server_received_at);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY NOT NULL,
  recipient_user_id TEXT NOT NULL REFERENCES users(id),
  event_id TEXT NOT NULL REFERENCES events(event_id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE(recipient_user_id,event_id)
);
CREATE INDEX notifications_recipient ON notifications(recipient_user_id,read_at,created_at);

CREATE TABLE settings (
  key TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id)
);

-- Retry keys scoped to an authenticated user and operation, with a payload hash.
CREATE TABLE mutation_receipts (
  user_id TEXT NOT NULL REFERENCES users(id),
  operation TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  result_json TEXT NOT NULL CHECK (json_valid(result_json)),
  created_at TEXT NOT NULL,
  PRIMARY KEY(user_id,operation,idempotency_key)
);

CREATE TABLE imports (
  id TEXT PRIMARY KEY NOT NULL,
  source_origin TEXT NOT NULL,
  manifest_sha256 TEXT NOT NULL,
  imported_by TEXT NOT NULL REFERENCES users(id),
  state TEXT NOT NULL CHECK (state IN ('staged','validated','committed','failed')),
  counts_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(counts_json)),
  created_at TEXT NOT NULL,
  completed_at TEXT,
  UNIQUE(source_origin,manifest_sha256)
);
