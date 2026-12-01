# Shared storage migration — preparation only

Status: schema prepared and checked with local SQLite. No Cloudflare resources
have been created, no Worker is deployed, and the live app still uses browser
storage. Cloudflare authorization currently lacks `d1.write`,
`workers-scripts.write`, and `workers-r2.write`.

## Target

Keep the existing Vercel UI. Route `/api/*` to an authenticated Cloudflare Worker;
bind D1 for structured records and a private R2 bucket for PDFs, images and
signatures. No Cloudflare API credential goes in frontend code. A server-side
session, validated on every operation, replaces the local demo login. Preserve
the four roles and existing module, assignment and no-self-approval rules.

Do not enable the remote adapter until authentication, authorization, file access,
concurrency and migration checks below are implemented and tested.

## Existing storage inventory

| Existing source | Central destination |
| --- | --- |
| `gic-service.clients.v1` | client records; history becomes events |
| IndexedDB `gic-service.applications` / `requests` | request, job, document and meeting records |
| Nested `File` / `Blob` values, avatars, signatures | private R2 files, referenced by ID |
| `gic-service.users.v1` | users; credentials stay server-side |
| `gic-service.permissions.v1` | versioned settings, Manager writes only |
| Extra personnel names / signing profiles | settings or user profile records |
| Audit Plan notification read state | per-recipient notifications/read_at |
| Theme and collapsed sidebar | retain on each device |

Primary integration points: `accounts.js`, `permissions.js`, `dashboard.js`,
`requests.js`, `audit.js`, `review.js`, `signing.js`, `notifications.js`, and
`audit-plan-notifications.js`. Other modules call these shared entry points.
Replace their persistence explicitly; do not monkeypatch native browser storage.

## Required write semantics

- Read the current server record, validate session, role, assignment and allowed
  field changes. Never trust a browser-supplied role, actor or recipient.
- Use a server-assigned sequence for new client/request/job numbers. Allocate and
  create atomically; never scan browser records for the next number.
- Return revisions. Update with the expected revision; conflicts return 409 and
  retain the unsaved form. Do not silently overwrite or retry a stale full record.
- Persist a record change, history event, notification and idempotency receipt in
  the same D1 transaction/batch. A zero-row conditional update must prevent all
  associated effects; a successful batch alone does not prove the revision matched.
- Derive new lifecycle timestamps and actor identity on the server. Preserve
  imported device timestamps as device evidence, with a separate received time.
- Stage R2 uploads, verify ownership/type/size/hash, then commit the reference.
  A failed record save must not delete the previously referenced PDF. Authenticate
  downloads and deletes; do not expose the bucket publicly. Clean abandoned staged
  uploads separately. A successful local animation is not a server acknowledgement.
- Fetch only authorized fields/jobs. In particular, do not send password hashes,
  another user's notification, or unassigned job documents to the browser.
- Handle expired sessions and offline/network errors explicitly. Do not report
  "saved" or fall back silently to browser-only writes after remote mode is enabled.

## Import and release gates

1. Obtain Cloudflare authorization and inspect account resources/plan. Create
   isolated trial D1/R2 resources without enabling a paid plan automatically.
2. Implement and test Worker authentication, authorization, APIs and client adapters.
   Initialize the owner account through a server-only setup path; do not ship a
   public bootstrap endpoint or reuse public demo credentials as cloud protection.
3. Export from the browser/origin that holds the user's actual records. The GitHub
   source and a newly opened Vercel origin do not contain these records. Keep the
   original browser data intact. Allow a Manager to preview/import the export.
4. Preserve UUIDs and history, reconcile duplicate numbers explicitly, remap user
   IDs/assignments, upload files and verify hashes/counts before committing import.
   Unknown legacy times remain unknown. Reimport must be idempotent.
5. With two independent sessions, create/edit/reload a customer and job, upload and
   download a PDF, reject Audit Plan, and verify recipient-only unread counts. Test
   simultaneous edits/numbers, retries, unauthorized accesses and failure recovery.
6. Activate remote mode only after those checks; retain a rollback deployment and
   local export. Record the resource IDs and operational backup procedure.

## Local schema checks

Run `python3 backend/tests/test_schema.py`. This verifies schema constraints and
SQL concurrency assumptions, not Cloudflare integration or live synchronization.

References:
- https://developers.cloudflare.com/d1/worker-api/d1-database/
- https://developers.cloudflare.com/d1/platform/limits/

Each JSON payload is capped conservatively at 1 MB. Split large audit documents;
do not serialize an entire request with all files/history into a D1 row.
