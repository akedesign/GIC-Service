import {randomUUID} from 'node:crypto';
import model from '../dist/kpi-model.js';
import {fail} from './policy.mjs';

// The record CAS and append-only work history commit together. No form values are archived.
export async function recordWithWork(db, sql, args, before, after, actor, at, privateWrite) {
  const rows=model.journal(before,after,actor,at);
  const prior=model.historical(before?[before]:[]);
  const record=after||before;
  const entry=db.raw.prepare(sql).bind(...args);
  const log=db.raw.prepare("INSERT INTO events(id,entity_kind,entity_id,event_type,actor_id,occurred_at,payload) SELECT ?, 'kpi-work', ?, 'work.saved', ?, ?, ? WHERE changes()=1")
    .bind(randomUUID(),String(record.id),actor.id,at,JSON.stringify({rows}));
  const batch=privateWrite?[entry,privateWrite,log]:[entry,log];
  // Archive pre-feature history once; retain it after record removal or a register reset.
  if(prior.length)batch.push(db.raw.prepare("INSERT OR IGNORE INTO events(id,entity_kind,entity_id,event_type,actor_id,occurred_at,payload) SELECT ?, 'kpi-work', ?, 'work.legacy', ?, ?, ? WHERE changes()=1")
    .bind('kpi-legacy:'+prior[0].origin,String(record.id),actor.id,at,JSON.stringify({legacy:prior})));
  const results=await db.raw.batch(batch);
  return results[0].meta.changes;
}
export async function savePresenceWithHistory(db,sql,args,row,user) {
  const value={at:row.updatedAt,actor:user.id,name:user.username,ref:row.day,subject:row.id,
    label:(row.source==='checkin'?'เช็กอิน':'บันทึกสถานะทีม')+' · '+({office:'อยู่สำนักงาน',field:'ออกปฏิบัติงาน',unknown:'ยกเลิกสถานะ'}[row.status]||row.status)};
  const [result]=await db.raw.batch([db.raw.prepare(sql).bind(...args),
    db.raw.prepare("INSERT INTO events(id,entity_kind,entity_id,event_type,actor_id,occurred_at,payload) SELECT ?, 'kpi-work', ?, 'presence.saved', ?, ?, ? WHERE changes()=1")
      .bind(randomUUID(),row.id,user.id,row.updatedAt,JSON.stringify({rows:[value]}))]);
  return {changes:result.meta.changes};
}
const labels={'request.deleted':'ลบคำขอ','client.created':'สร้างลูกค้า','client.updated':'ปรับปรุงลูกค้า','client.deleted':'ลบลูกค้า','leave.save':'บันทึกวันลา','leave.cancel':'ยกเลิกวันลา'};
async function people(db){return db.all('SELECT id,username,disabled FROM users ORDER BY username');}
async function jobRecords(db) {
  const rows=await db.all(`SELECT id,revision,json_extract(payload,'$.company') company,json_extract(payload,'$.createdAt') createdAt,json_extract(payload,'$.requestCancellation') requestCancellation,
    (SELECT json_group_object(j.key,json_object('number',json_extract(j.value,'$.number'),'company',json_extract(j.value,'$.company'),'status',json_extract(j.value,'$.status'),'createdAt',json_extract(j.value,'$.createdAt'),'auditPlanSubmittedAt',json_extract(j.value,'$.auditPlanSubmittedAt'),'delivery',json_object('at',json_extract(j.value,'$.delivery.at')),'auditReport',json_object('uploadedPdf',json_extract(j.value,'$.auditReport.uploadedPdf.id')))) FROM json_each(records.payload,'$.auditJobs') j) jobs,
    json_extract(payload,'$.jobHistory') history FROM records WHERE kind='request'`);
  return rows.map(r=>({...r,auditJobs:JSON.parse(r.jobs||'{}'),jobHistory:JSON.parse(r.history||'[]')}));
}
export async function annualKpi(db,actor,input,policy){
  const readOnly = input.operation === 'list' || input.operation === 'attendance';
  if(actor.role !== 'Manager' && !(actor.role === 'Admin' && readOnly && policy?.can('annualKpi'))) {
    fail('ไม่มีสิทธิ์ดำเนินการกับ KPI รายปี',403);
  }
  if(input.operation==='attendance'){
    if(!/^\d{4}$/.test(input.year))fail('ปีไม่ถูกต้อง');
    const rows=await db.all(`SELECT json_extract(payload,'$.id') id,json_extract(payload,'$.day') day,json_extract(payload,'$.status') status FROM settings WHERE key LIKE ? AND json_extract(payload,'$.status') IN ('office','field')`,['team-presence:'+input.year+'-%']);
    const leaves=await db.all(`SELECT substr(s.key,7) id,json_extract(r.value,'$.start') start,json_extract(r.value,'$.end') end FROM settings s,json_each(s.payload) r WHERE s.key LIKE 'leave:%' AND json_extract(r.value,'$.start')<=? AND json_extract(r.value,'$.end')>=?`,[input.year+'-12-31',input.year+'-01-01']);
    return {rows,leaves};
  }
  if(!['list','assign'].includes(input.operation))fail('คำสั่งไม่ถูกต้อง');
  const [employees,records]=await Promise.all([people(db),jobRecords(db)]);
  const jobs=model.jobs(records);
  if(input.operation==='assign'){
    const at=new Date().toISOString();let p;
    try{p=model.validatePlan(input,employees,jobs,model.day(at));}catch(e){fail(e.message);}
    const source=records.find(r=>model.jobs([r]).some(j=>j.key===p.job));
    const changed=await db.run(`INSERT OR IGNORE INTO events(id,entity_kind,entity_id,event_type,actor_id,occurred_at,payload)
      SELECT ?, 'kpi-plan', ?, 'plan.created', ?, ?, ? WHERE EXISTS(SELECT 1 FROM records WHERE kind='request' AND id=? AND revision=?) AND EXISTS(SELECT 1 FROM users WHERE id=? AND disabled=0)`,
      ['kpi-plan:'+p.id,p.employee,actor.id,at,JSON.stringify({...p,created:at,by:actor.id}),source.id,source.revision,p.employee]);
    if(changed.changes!==1)fail('งานนี้มีแผนแล้วหรือข้อมูลเปลี่ยน กรุณาเปิดใหม่',409);
    return {ok:true};
  }
  const saved=await db.all("SELECT entity_kind AS kind,payload FROM events WHERE entity_kind IN ('kpi-work','kpi-plan')");
  const plans=[],work=[],legacy=model.historical(records);
  for(const x of saved){const v=JSON.parse(x.payload);if(x.kind==='kpi-plan')plans.push(v);else {work.push(...(v.rows||[]));legacy.push(...(v.legacy||[]));}}
  const other=await db.all("SELECT e.occurred_at AS at,e.actor_id AS actor,u.username AS name,e.entity_id AS ref,e.event_type AS type FROM events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.entity_kind IN ('client','leave') ORDER BY e.occurred_at");
  const presence=await db.all(`SELECT json_extract(s.payload,'$.updatedAt') AS at,json_extract(s.payload,'$.updatedBy') AS actor,u.username AS name,json_extract(s.payload,'$.day') AS ref,json_extract(s.payload,'$.id') AS subject,CASE json_extract(s.payload,'$.source') WHEN 'checkin' THEN 'เช็กอิน' ELSE 'บันทึกสถานะทีม' END AS label FROM settings s LEFT JOIN users u ON u.id=json_extract(s.payload,'$.updatedBy') WHERE s.key LIKE 'team-presence:____-__-__:%' AND json_extract(s.payload,'$.updatedAt') IS NOT NULL`);
  const captured=new Set(work.filter(e=>e.subject).map(e=>JSON.stringify([e.at,e.actor,e.subject])));
  return {people:employees,jobs,plans,events:[...model.mergeHistory(work,legacy),...other.filter(e=>labels[e.type]).map(e=>({...e,label:labels[e.type]})),...presence.filter(e=>!captured.has(JSON.stringify([e.at,e.actor,e.subject])))]};
}
