-- GIC owns only the gic schema. Existing neon_auth data is not modified.
CREATE SCHEMA IF NOT EXISTS gic;
CREATE TABLE IF NOT EXISTS gic.users (
 id uuid PRIMARY KEY, username text NOT NULL, role text NOT NULL CHECK(role IN ('Manager','Admin','Staff','Freelance')),
 password_hash text NOT NULL, salt text NOT NULL, profile jsonb NOT NULL DEFAULT '{}',
 disabled boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username ON gic.users(lower(username));
CREATE TABLE IF NOT EXISTS gic.sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES gic.users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS gic.records (
 kind text NOT NULL CHECK(kind IN ('client','request')), id text NOT NULL,
 payload jsonb NOT NULL, revision integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind,id), CHECK(jsonb_typeof(payload)='object'), CHECK(octet_length(payload::text)<4000000)
);
CREATE TABLE IF NOT EXISTS gic.settings (
 key text PRIMARY KEY, payload jsonb NOT NULL, revision integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS gic.files (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL REFERENCES gic.users(id), pathname text NOT NULL UNIQUE,
 name text NOT NULL, mime text NOT NULL, size bigint NOT NULL CHECK(size BETWEEN 0 AND 20971520),
 verified boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS gic.events (
 id uuid PRIMARY KEY, entity_kind text NOT NULL, entity_id text NOT NULL,
 event_type text NOT NULL, actor_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(),
 payload jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS events_entity ON gic.events(entity_kind,entity_id,occurred_at);
CREATE TABLE IF NOT EXISTS gic.reads (
 user_id uuid NOT NULL REFERENCES gic.users(id) ON DELETE CASCADE,
 notification_id text NOT NULL, read_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,notification_id)
);
CREATE TABLE IF NOT EXISTS gic.sequences (name text PRIMARY KEY, value integer NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS gic.setup (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL, used_at timestamptz);
CREATE TABLE IF NOT EXISTS gic.rate_limits (key text PRIMARY KEY, count integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS gic.receipts (
 user_id uuid NOT NULL REFERENCES gic.users(id), mutation_id uuid NOT NULL, result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,mutation_id)
);
