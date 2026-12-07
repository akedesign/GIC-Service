import {savePresenceWithHistory} from './annual-kpi.mjs';
import {parseJson} from './d1-db.mjs';
import {createAssignmentWindow} from './generated/shared-modules.mjs';
import {assignedSites, bangkokDay, eligible, makeCheckin, officeSettings} from '../dist/checkin-rules.mjs';
import {fail} from './policy.mjs';

const officeKey = 'team-presence:office-zone';

export async function scheduleRecords(db) {
  const rows = await db.all(`SELECT id, json_extract(payload, '$.company') AS company,
      json_extract(payload, '$.auditJobs') AS jobs FROM records WHERE kind = 'request'
      AND json_type(payload, '$.auditJobs') = 'object'
      AND coalesce(json_extract(payload, '$.requestCancellation'), 0) IN (0, '')`);
  return rows.map(({id, company, jobs}) => ({id, company, auditJobs: parseJson(jobs, {})}));
}

async function writeSetting(db, key, payload, expected, actor) {
  const sql = expected === 0
    ? 'INSERT INTO settings(payload, key, revision) VALUES(?, ?, 1) ON CONFLICT(key) DO NOTHING'
    : 'UPDATE settings SET payload = ?, revision = revision + 1 WHERE key = ? AND revision = ?';
  const args = [JSON.stringify(payload), key];
  if (expected) args.push(expected);
  const result = actor ? await savePresenceWithHistory(db,sql,args,payload,actor) : await db.run(sql,args);
  if (!result.changes) fail('ข้อมูลเปลี่ยนแล้ว กรุณาเปิดใหม่อีกครั้ง', 409);
}

export async function checkin(db, user, input) {
  if (['getOffice', 'setOffice'].includes(input.operation)) {
    const saved = await db.first('SELECT payload, revision FROM settings WHERE key = ?', [officeKey]);
    const result = officeSettings(user, input, saved && {office: parseJson(saved.payload), revision: saved.revision});
    if (input.operation === 'setOffice') await writeSetting(db, officeKey, result.office, input.expected);
    return result;
  }
  if (!eligible(user)) fail('สำหรับบัญชีพนักงานสำนักงานเท่านั้น', 403);
  if (!['today', 'confirm'].includes(input.operation)) fail('คำสั่งไม่ถูกต้อง');
  const now = new Date(), day = bangkokDay(now), key = 'team-presence:' + day + ':' + user.id;
  const leaveKey = 'leave:' + user.id;
  const [records, settings] = await Promise.all([
    scheduleRecords(db),
    db.all('SELECT key, payload, revision FROM settings WHERE key IN (?, ?, ?)', [key, leaveKey, officeKey])
  ]);
  const byKey = new Map(settings.map(s => [s.key, {...s, payload: parseJson(s.payload)}]));
  const office = byKey.get(officeKey)?.payload, saved = byKey.get(key);
  const state = {day, officeRadius: office?.radius || null,
    sites: assignedSites(records, user, day, createAssignmentWindow(user, []).GicAuditPeople.fullName),
    leave: byKey.get(leaveKey)?.payload?.find(r => r.start <= day && r.end >= day)?.type || '',
    row: saved ? {...saved.payload, revision: saved.revision} : null};
  if (input.operation === 'confirm') {
    let next;
    try { next = makeCheckin(user, input, {...state, office}, now); }
    catch (e) { fail(e.message, 409); }
    if (next !== state.row) await writeSetting(db, key, next, input.expected, user);
    state.row = next;
  }
  return state;
}
