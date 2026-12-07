# GIC shared storage (v359, historical)

The sections below describe the previous deployment. The [current production app](https://gic-service.akedesign2556.workers.dev/) runs on Cloudflare Workers. See the [production configuration](../wrangler.jsonc).

Vercel serves the existing static interface plus authenticated Node API functions.
Neon PostgreSQL stores users, sessions, customers, requests/jobs/documents, read
receipts, and lifecycle events in the `gic` schema. Private Cloudflare R2 holds
uploaded files. Existing `neon_auth` tables are not changed.

## Environments

- Vercel project: `gicservice` (`prj_dLeRMRc5HplsfabqICFr4VqEyC4U`).
- Neon project: `empty-surf-50522120`, Singapore, existing Vercel Marketplace plan.
- Production branch: `br-round-thunder-az6dxx8d`.
- Isolated test branch: `br-crimson-dawn-azdwz4tj`.
- Private file storage: Cloudflare R2 (private bucket, S3 API via SigV4).
- `DATABASE_URL` is an encrypted Vercel environment variable, with the test URL
  scoped to preview branch `work/neon-shared-storage`.
- Required R2 environment variables in Vercel: `R2_ACCOUNT_ID` (or `R2_ENDPOINT`),
  `R2_BUCKET`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. None are bundled
  into the browser.
- Configure R2 Bucket CORS to allow `PUT` and header `content-type` from the
  origin of that deployment.

## Bootstrap and sessions

Apply `backend/postgres/001_shared.sql` with a migration connection. Provision a
random one-time setup token by inserting only its SHA-256 hash in `gic.setup`,
with an expiry. The owner sets a password on `/setup.html#token=...`; the fragment
is immediately removed. There is no seeded public default password. Setup works
only when there are zero users and the token is unused and unexpired.

Passwords use PBKDF2-SHA256, 210,000 iterations with random salt. Opaque session
tokens are stored hashed and sent as Secure, HttpOnly, SameSite=Strict cookies.
Writes enforce same-origin requests. Login/setup are rate-limited in PostgreSQL.
All protected APIs validate the server session and current role. User role/password
changes invalidate affected sessions. Manager creates other accounts in Settings.

## Persistence and concurrency

`dist/cloud.js` is an explicit persistence adapter for existing form transactions;
it does not override IndexedDB or localStorage. The old browser databases remain
untouched. Forms wait for the central bootstrap before page initialization.
Themes and sidebar preferences remain device-local.

API writes run inside PostgreSQL transactions with an application advisory lock,
revision checks, server-allocated numbers, and server-generated lifecycle events.
A stale revision returns 409. Request commits accept mutation UUIDs for idempotent
replay. A successful UI save waits for the server acknowledgment. No offline/local
fallback silently claims success. Account and customer forms call their explicit
server APIs. Open customer/request forms retain their original revision.

Shared permissions and job-history modules are executed server-side with an
isolated per-request context. Server checks additionally protect signature owner,
assigned jobs, hidden job maps, account management, file ownership, notifications,
and metadata fields. Only the current recipient can mark an Audit Plan notice read.

## Files

The server reserves a private object key for the authenticated uploader in
`gic.files`. `/api/upload` issues a short-lived (15 min) AWS SigV4 presigned
`PUT` URL locked to that exact key, `Content-Type`, and `Content-Length`. The
browser uploads directly to private Cloudflare R2, avoiding the Vercel Function
body limit. The completion endpoint issues a signed `HEAD` to R2 and checks the
stored size before the file reference can be saved. Downloads are streamed by
`/api/gic?action=file&id=...` using a signed `GET` after checking that a
currently visible record references that file. Removing a document reference
revokes access through the app. Physical orphan cleanup is not automatic in this
release; this preserves evidence on failed saves and should be scheduled after a
retention policy is agreed. Private PDF responses are sandboxed and not cached.

## Legacy data migration

Settings contains export of the old browser database and import of the resulting
`gic-local-export-v1` JSON, including binary attachments. Export excludes password
hashes and salts. It only sees the current browser AND origin: data on a previous
ChatGPT Sites hostname must be exported from that hostname, not from Vercel.

Create staff accounts with matching usernames/auditor names before importing.
The importer remaps known account IDs; unmatched historical ownership remains
unknown, not assigned to a guessed user. It preserves old history/time evidence
and adds a separate server import event. It does not invent past dates.

Imports never overwrite an existing number. Reimporting the identical backup is
idempotent by source SHA-256 and record kind/id. Import is resumable per record;
a later error does not roll back earlier successfully imported records. Counters
advance to imported numbers so new jobs/requests do not reuse them. Original local
data is not deleted. Full database reset is disabled for central storage.

## Checks and operations

- `npm ci && npm run build` bundles the private Blob client SDK.
- `npm test` runs server permission/history tests.
- `backend/tests/preview-api.py`, `preview-flow.mjs`, `preview-dom.mjs` are isolated
  integration harnesses requiring local, uncommitted preview credentials. They
  are not production load tests. Never commit credential/session files.
- Git pushes to main trigger production deployment. Preview changes are tested
  with a separate Neon branch before release. A Vercel rollback changes code,
  not database records; export data before any schema rollback.
- Monitor Neon and Blob usage in Vercel; no paid plan change is included.
- Neon branch history is not a separate long-term backup. Arrange periodic
  database exports plus private Blob backups for production retention.
