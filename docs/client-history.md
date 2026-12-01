# Customer lifecycle history (v354)

Browser storage: `gic-service.clients.v1`; each customer contains `historySchemaVersion: 1` and append-only-through-app `history` entries. No list UI is added. Existing backup/export of the complete customer rows must retain these fields.

Fields: schemaVersion, eventId (UUID), clientId, companyName (event-time snapshot), eventType, occurredAt (UTC ISO 8601), recordedAt (UTC ISO 8601), timeZone (Asia/Bangkok for display), previousStatus, status, statusLabel, actor (id/username/name/role only), source.

Events: `client.created`, `client.status_changed`, `client.status_snapshot` (migration only). Status values: active, cancelled, cancel-job. A newly registered customer starts active. Re-selecting an unchanged status is not a transition. Changing ordinary customer details preserves history. Company names and actor names in past events remain snapshots.

Legacy rows: import only a valid existing createdAt as creation evidence; initial status and unavailable actor details are null. Record present status as a migration snapshot at migration time, never as its historical transition time. Migration is idempotent. Existing data with malformed history fails rather than overwriting it.

Customer and event are saved in the same localStorage write while holding the existing gic-client-register lock. Failure (including quota) leaves both unchanged. Existing customer permission checks remain in the write path.

Limits: this is browser-local data, with device-clock timestamps, not a centralized backend or tamper-proof audit store. Clearing browser data removes it; other devices do not receive it. Future central storage should ingest full history keyed by eventId to deduplicate, preserve clientId, distinguish legacy snapshot/source records from actual transitions, and use authenticated server timestamps for new events. No past transition dates are invented.
