import {createHash} from 'node:crypto';
import {createAssignmentWindow} from './generated/shared-modules.mjs';
import {context, visible} from './policy.mjs';
import {parseJson} from './d1-db.mjs';

function notices(record, actor, policy, directory) {
  if (!record || record.kind === 'impartiality-meeting') return [];
  const row = visible(record, policy.GicPermissions);
  if (!row) return [];
  const plans = directory.GicPlanNotifications.collect([row], actor);
  if (row.requestCancellation) return plans;
  const signingName = policy.GicSigningIdentity.name(actor);
  const signatures = Object.values(row.review?.signRequests || {}).filter(n =>
    n.recipient === signingName && n.sender && n.sender !== n.recipient
  );
  const corrections = (row.review?.correctionNotices || [])
    .filter(n => n.recipientId === actor.id).map(n => ({...n, type: 'signature-correction'}));
  return [...plans, ...directory.GicAssignmentNotifications.collect([row], actor), ...signatures, ...corrections];
}

// Archive only a notice which actually existed in the saved record. A failed
// or retried edit cannot invent a notification or overwrite a newer snapshot.
export async function archiveDeparting(db, before, after, permissions) {
  if (!before || (!before.auditJobs && !before.review)) return;
  if (after && ['review','auditJobs','requestCancellation','assignedUserIds','createdById'].every(
    key => JSON.stringify(before[key]) === JSON.stringify(after[key]))) return;
  const users = (await db.all('SELECT id, username, CASE WHEN role=\'Freelance\' AND json_extract(profile, \'$.auditorRole\')=1 THEN \'Auditor\' ELSE role END AS role, json_extract(profile, \'$.auditName\') AS auditName FROM users WHERE disabled = 0'));
  const contacts = users.filter(u => u.auditName).map(u => ({id: u.id, name: u.auditName}));
  for (const user of users) {
    const policy = context(user, permissions);
    const directory = createAssignmentWindow(user, contacts);
    const previous = notices(before, user, policy, directory);
    if (!previous.length) continue;
    const remaining = new Map(notices(after, user, policy, directory).map(n => [n.id,n]));
    for (const notice of previous) {
      if (!notice.id || !notice.createdAt || remaining.get(notice.id)?.status === notice.status && remaining.has(notice.id)) continue;
      const {id, type, createdAt, status, role, number, note, by} = notice;
      const entry = {id, type, createdAt, status, role, number, note, by, requestId:before.id, company:before.company};
      const key = 'notice:' + createHash('sha256').update(JSON.stringify([user.id,id])).digest('hex');
      await db.run(`INSERT INTO events(id,entity_kind,entity_id,event_type,occurred_at,payload)
        VALUES(?,'notification-history',?,'notification.archived',?,?)
        ON CONFLICT(id) DO UPDATE SET payload=excluded.payload
        WHERE json_extract(excluded.payload,'$.revision') > json_extract(events.payload,'$.revision')`,
        [key,user.id,createdAt,JSON.stringify({revision:before._cloudRevision,entry})]);
    }
  }
}

export async function notificationHistory(db, userId) {
  const rows = await db.all("SELECT payload FROM events WHERE entity_kind='notification-history' AND entity_id=? ORDER BY occurred_at DESC", [userId]);
  return rows.map(row => parseJson(row.payload).entry);
}
