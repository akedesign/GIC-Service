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
export async function teamPresence(c, user, input) {
  if (user.role !== 'Manager') reject('เฉพาะ Manager เท่านั้น', 403);
  if (input.operation === 'list') {
    if (!validDay(input.day) || !validDay(input.month + '-01')) reject('วันที่หรือเดือนไม่ถูกต้อง');
    const keys = [prefix + input.day + ':%', prefix + input.month + '-%'];
    const result = await c.query('SELECT payload,revision FROM gic.settings WHERE key LIKE ANY($1::text[]) ORDER BY key', [keys]);
    return {rows:result.rows.map(({payload, revision}) => ({...payload, revision}))};
  }
  const importing = input.operation === 'import';
  if (!importing && input.operation !== 'save') reject('คำสั่งไม่ถูกต้อง');
  const entries = importing ? input.rows : [input];
  if (!Array.isArray(entries) || entries.length > 100) reject('ชุดข้อมูลไม่ถูกต้อง');
  const people = await c.query(`SELECT id FROM gic.users WHERE NOT disabled AND role IN ('Admin','Staff')
    AND lower(trim(username)) <> 'admin' AND lower(trim(coalesce(profile->>'auditName',''))) <> 'admin'`);
  const ids = new Set(people.rows.map(p => String(p.id)));
  const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  for (const row of entries) {
    if (!ids.has(row?.id)) {
      if (importing) continue;
      reject('บัญชีพนักงานเปลี่ยนแล้ว', 409);
    }
    if (!validDay(row.day) || row.day > today || !validStatus(row.status)) reject('กรุณาตรวจสอบวันที่และสถานะ');
    const key = prefix + row.day + ':' + row.id;
    const old = (await c.query('SELECT revision,payload FROM gic.settings WHERE key=$1', [key])).rows[0];
    const payload = {id:row.id, day:row.day, status:row.status, updatedBy:user.id, updatedAt:new Date().toISOString()};
    if (importing) {
      if (!Number.isFinite(Date.parse(row.updatedAt)) || row.status === 'unknown') reject('ข้อมูลเดิมไม่ถูกต้อง');
      const sourceTime = new Date(row.updatedAt).toISOString();
      // Manual changes (including a reset) always supersede any legacy import.
      if (old && (!old.payload.legacyAt || old.payload.legacyAt >= sourceTime)) continue;
      payload.legacyAt = sourceTime;
    } else if (!Number.isInteger(row.expected) || row.expected !== (old?.revision || 0)) {
      if (old?.payload.status === row.status) continue;
      reject('สถานะถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาตรวจสอบก่อนบันทึกอีกครั้ง', 409);
    }
    await c.query(`INSERT INTO gic.settings(key,payload,revision) VALUES($1,$2,1)
      ON CONFLICT(key) DO UPDATE SET payload=EXCLUDED.payload,revision=gic.settings.revision+1`, [key, JSON.stringify(payload)]);
  }
  return {ok:true};
}
