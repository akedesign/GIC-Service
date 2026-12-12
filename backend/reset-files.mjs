// The reset transaction moves only this app's job uploads into a durable
// outbox. R2 actions are idempotent and happen only after D1 commits.
const ensureQueue = db => db.raw.prepare(
  'CREATE TABLE IF NOT EXISTS job_file_cleanup (pathname TEXT PRIMARY KEY, generation INTEGER NOT NULL)'
).run();

export async function prepareCleanup(db, bucket) {
  if (typeof bucket?.delete !== 'function') {
    throw Object.assign(new Error('เชื่อมต่อ R2 ไม่ได้ ยังไม่ได้ล้างข้อมูล'), {status:503});
  }
  await ensureQueue(db);
}

export function stageCleanup(statement, matches, generation) {
  // The request rows have already been removed in this same batch. Preserve
  // files referenced by any surviving records, profiles or settings. Include
  // abandoned uploads and files left by earlier versions of Reset.
  return [
    statement(`INSERT INTO job_file_cleanup(pathname,generation)
      SELECT f.pathname, ? FROM files f
      WHERE instr(f.pathname,'gic/'||f.owner_id||'/'||f.id||'/')=1
        AND NOT EXISTS (SELECT 1 FROM records WHERE instr(payload,f.id)>0)
        AND NOT EXISTS (SELECT 1 FROM settings WHERE instr(payload,f.id)>0)
        AND NOT EXISTS (SELECT 1 FROM users WHERE instr(profile,f.id)>0)
        AND ${matches}`, generation+1),
    statement(`DELETE FROM files WHERE pathname IN
      (SELECT pathname FROM job_file_cleanup WHERE generation=?) AND ${matches}`, generation+1)
  ];
}

export async function drainCleanup(db, bucket, generation) {
  let removed = 0;
  try {
    // Each request is bounded. A retry processes only previously queued keys,
    // never the current files table or an entire bucket prefix.
    for (let i=0; i<10; i++) {
      const rows = await db.all(
        'SELECT pathname FROM job_file_cleanup WHERE generation<=? ORDER BY pathname LIMIT 500',
        [generation]
      );
      if (!rows.length) break;
      const keys = rows.map(row=>row.pathname);
      await bucket.delete(keys);
      const result = await db.run(
        'DELETE FROM job_file_cleanup WHERE generation<=? AND pathname IN (SELECT value FROM json_each(?))',
        [generation, JSON.stringify(keys)]
      );
      removed += result.changes;
      if (rows.length<500) break;
    }
    const {changes} = await db.run(
      `UPDATE settings SET payload='{}' WHERE key='job-reset' AND revision=?
       AND NOT EXISTS (SELECT 1 FROM job_file_cleanup)`, [generation]
    );
    return {removed, pending:!changes};
  } catch (error) {
    // A failed R2 call or acknowledgement must not re-run the job reset.
    console.error('GIC reset: file cleanup pending', generation, error.name);
    return {removed, pending:true};
  }
}
