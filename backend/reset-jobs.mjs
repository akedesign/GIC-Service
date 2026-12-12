import {prepareCleanup, stageCleanup, drainCleanup} from './reset-files.mjs';
import {randomUUID} from 'node:crypto';

export async function resetJobs(db, who, generation, monthly, now = new Date(), bucket) {
  if (who.role !== 'Manager') throw Object.assign(new Error('เฉพาะ Manager เท่านั้น'), {status:403});
  await prepareCleanup(db, bucket);
  // D1 executes a batch as one transaction. A stale confirmation must affect no rows.
  const matches = "COALESCE((SELECT revision FROM settings WHERE key='job-reset'),0) = ?";
  const statement = (sql, ...args) => db.raw.prepare(sql).bind(...args, generation);
  const batch = [
    statement(`INSERT INTO events(id,entity_kind,entity_id,event_type,actor_id,payload)
      SELECT ?, 'system', ?, 'jobs.reset', ?, json_object('removed',
        (SELECT count(*) FROM records WHERE kind='request'), 'monthlyStats', json(?))
      WHERE ${matches}`, randomUUID(), String(generation + 1), who.id, JSON.stringify(monthly)),
    statement(`DELETE FROM records WHERE kind='request' AND ${matches}`),
    statement(`DELETE FROM events WHERE entity_kind IN ('request','notification-history') AND ${matches}`),
    statement(`DELETE FROM reads WHERE ${matches}`),
    statement(`DELETE FROM receipts WHERE ${matches}`),
    statement(`DELETE FROM sequences WHERE (name IN ('request','job') OR name GLOB 'request:[0-9][0-9][0-9][0-9]') AND ${matches}`),
    statement(`DELETE FROM settings WHERE (key IN ('register-floor:request','register-floor:job') OR key GLOB 'register-floor:request:[0-9][0-9][0-9][0-9]') AND ${matches}`)
  ];
  if (monthly) {
    const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Bangkok'}).format(now);
    batch.push(
      statement(`DELETE FROM settings WHERE (key GLOB 'team-presence:????-??-??:*' OR key GLOB 'leave:*') AND ${matches}`),
      statement(`INSERT INTO settings(key,payload,revision) SELECT 'monthly-stats-reset',?,1 WHERE ${matches}
        ON CONFLICT(key) DO UPDATE SET payload=excluded.payload, revision=settings.revision+1`, JSON.stringify({day}))
    );
  }
  batch.push(...stageCleanup(statement, matches, generation));
  batch.push(statement(`INSERT INTO settings(key,payload,revision) SELECT 'job-reset','{"pending":true}',1 WHERE ${matches}
    ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,revision=settings.revision+1`));
  const result = await db.raw.batch(batch);
  if (!result.at(-1).meta.changes) throw Object.assign(new Error('มีการรีเซ็ตงานจากอีกหน้าต่าง กรุณาโหลดหน้าใหม่ก่อนดำเนินการ'), {status:409});
  return {ok:true, generation:generation+1, cleanup:await drainCleanup(db, bucket, generation+1)};
}
