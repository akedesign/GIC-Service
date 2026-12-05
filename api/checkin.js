// Company deployment uses the existing authenticated session and presence register.
import {actor, checkOrigin} from './gic.js';
import {transaction} from '../backend/db.mjs';
import {bangkokDay, eligible, assignedSites, makeCheckin, officeSettings} from '../dist/checkin-rules.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const directory = {window:{}};
vm.runInNewContext(readFileSync(new URL('../dist/audit-people.js', import.meta.url),'utf8'), directory);
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  try {
    if (req.method !== 'POST') return res.status(405).end();
    checkOrigin(req);
    const result = await transaction(async c => {
      const user = await actor(req,c);
      const input = req.body || {};
      const officeKey='team-presence:office-zone';
      if (['getOffice','setOffice'].includes(input.operation)) {
        const saved=(await c.query('SELECT payload,revision FROM gic.settings WHERE key=$1',[officeKey])).rows[0];
        const result=officeSettings(user,input,saved && {office:saved.payload,revision:saved.revision});
        if (input.operation==='setOffice') await c.query(`INSERT INTO gic.settings(key,payload,revision) VALUES($1,$2,$3)
          ON CONFLICT(key) DO UPDATE SET payload=EXCLUDED.payload,revision=EXCLUDED.revision`,
          [officeKey,JSON.stringify(result.office),result.revision]);
        return result;
      }
      if (!eligible(user)) throw Object.assign(Error('สำหรับบัญชีพนักงานสำนักงานเท่านั้น'),{status:403});
      if (!['today','confirm'].includes(input.operation)) throw Object.assign(Error('คำสั่งไม่ถูกต้อง'),{status:400});
      const now = new Date(), day = bangkokDay(now), key = 'team-presence:'+day+':'+user.id;
      const records = await c.query(`SELECT id,payload->>'company' AS company,payload->'auditJobs' AS "auditJobs"
        FROM gic.records WHERE kind='request' AND payload ? 'auditJobs'
        AND coalesce(payload->>'requestCancellation','') IN ('','false')`);
      const settings = await c.query('SELECT key,payload,revision FROM gic.settings WHERE key=ANY($1::text[])',[[key,'leave:'+user.id,officeKey]]);
      const office = settings.rows.find(item=>item.key===officeKey)?.payload;
      const saved = settings.rows.find(item=>item.key===key);
      const state = {day, officeRadius:office?.radius || null, sites:assignedSites(records.rows,user,day,directory.window.GicAuditPeople.fullName),
        leave:settings.rows.find(item=>item.key==='leave:'+user.id)?.payload.find(r=>r.start<=day && r.end>=day)?.type || '',
        row:saved ? {...saved.payload,revision:saved.revision} : null};
      if (input.operation === 'confirm') {
        let next;
        try { next = makeCheckin(user,input,{...state,office},now); }
        catch(e) { throw Object.assign(e,{status:409}); }
        if (next !== state.row) await c.query(`INSERT INTO gic.settings(key,payload,revision) VALUES($1,$2,1)
          ON CONFLICT(key) DO UPDATE SET payload=EXCLUDED.payload,revision=gic.settings.revision+1`,[key,JSON.stringify(next)]);
        state.row = next;
      }
      return state;
    });
    return res.json(result);
  } catch(e) {
    return res.status(e.status || 500).json({error:e.status ? e.message : 'เชื่อมต่อฐานข้อมูลไม่ได้ กรุณาลองอีกครั้ง'});
  }
}
