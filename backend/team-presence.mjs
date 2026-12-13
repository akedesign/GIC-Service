import {savePresenceWithHistory} from './annual-kpi.mjs';
import {parseJson} from './d1-db.mjs';

import {scheduleRecords} from './checkin.mjs';

// One central override per employee and Bangkok calendar day.
const prefix = 'team-presence:';
function reject(message, status = 400) {
  throw Object.assign(new Error(message), {status});
}
function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
function validStatus(value) {
  return ['office', 'field', 'unknown'].includes(value);
}
export async function teamPresence(db, user, input, policy) {
  const action = ['list', 'schedule'].includes(input.operation) ? 'view' : 'edit';
  if (user.role !== 'Manager' && !(user.role === 'Admin' && policy?.can('teamPresence', action))) reject('เฉพาะ Manager เท่านั้น', 403);
  if (input.operation === 'schedule') {
    const records = (await scheduleRecords(db)).map(({id, auditJobs}) => ({
      id, auditJobs: Object.fromEntries(Object.entries(auditJobs).map(([slot, job]) => {
        const {number, status, startDate, endDate, startTime, team, teamStars} = job;
        return [slot, {number, status, startDate, endDate, startTime, team, teamStars}];
      }))
    }));
    return {records};
  }
  if (input.operation === 'list') {
    if (!validDay(input.day) || !validDay(input.month + '-01')) reject('วันที่หรือเดือนไม่ถูกต้อง');
    const rows = await db.all(
      'SELECT payload, revision FROM settings WHERE key LIKE ? OR key LIKE ? ORDER BY key',
      [prefix + input.day + ':%', prefix + input.month + '-%']
    );
    return {
      monthlyResetDay: (await db.first("SELECT json_extract(payload,'$.day') AS day FROM settings WHERE key='monthly-stats-reset'"))?.day || '',
      rows: rows.map(({payload, revision}) => ({...parseJson(payload, {}), revision}))
    };
  }
  const importing = input.operation === 'import';
  if (!importing && input.operation !== 'save') reject('คำสั่งไม่ถูกต้อง');
  if (importing && await db.first("SELECT 1 FROM settings WHERE key='monthly-stats-reset'")) return {ok:true};
  const entries = importing ? input.rows : [input];
  if (!Array.isArray(entries) || entries.length > 100) reject('ชุดข้อมูลไม่ถูกต้อง');
  const people = await db.all(
    `SELECT id FROM users WHERE disabled = 0 AND role IN ('Admin','Staff','Auditor')
      AND lower(trim(username)) <> 'admin'
      AND lower(trim(coalesce(json_extract(profile, '$.auditName'), ''))) <> 'admin'`
  );
  const ids = new Set(people.map(p => String(p.id)));
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  for (const row of entries) {
    if (!ids.has(row?.id)) {
      if (importing) continue;
      reject('บัญชีพนักงานเปลี่ยนแล้ว', 409);
    }
    if (!validDay(row.day) || row.day > today || !validStatus(row.status)) {
      reject('กรุณาตรวจสอบวันที่และสถานะ');
    }
    const key = prefix + row.day + ':' + row.id;
    const oldRow = await db.first('SELECT revision, payload FROM settings WHERE key = ?', [key]);
    const oldPayload = oldRow ? parseJson(oldRow.payload, {}) : null;
    const payload = {
      id: row.id,
      day: row.day,
      status: row.status,
      updatedBy: user.id,
      updatedAt: new Date().toISOString()
    };
    if (importing) {
      if (!Number.isFinite(Date.parse(row.updatedAt)) || row.status === 'unknown') {
        reject('ข้อมูลเดิมไม่ถูกต้อง');
      }
      const sourceTime = new Date(row.updatedAt).toISOString();
      // Manual changes (including a reset) always supersede any legacy import.
      if (oldPayload && (!oldPayload.legacyAt || oldPayload.legacyAt >= sourceTime)) continue;
      payload.legacyAt = sourceTime;
    } else if (!Number.isInteger(row.expected) || row.expected !== (oldRow?.revision || 0)) {
      if (oldPayload?.status === row.status) continue;
      reject('สถานะถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาตรวจสอบก่อนบันทึกอีกครั้ง', 409);
    }
    const saved=await savePresenceWithHistory(db,
      `INSERT INTO settings(key, payload, revision) SELECT ?, ?, 1
       WHERE ${importing ? "NOT EXISTS (SELECT 1 FROM settings WHERE key='monthly-stats-reset')" : "1"}
       ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, revision = settings.revision + 1 WHERE settings.revision = ?`,
      [key, JSON.stringify(payload),oldRow?.revision||0],payload,user
    );
    if(importing && !saved.changes && await db.first("SELECT 1 FROM settings WHERE key='monthly-stats-reset'")) return {ok:true};
    if(!saved.changes)reject('สถานะถูกแก้ไขจากเครื่องอื่นแล้ว',409);
  }
  return {ok: true};
}
