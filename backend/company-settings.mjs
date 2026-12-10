import {requestPeriod} from '../dist/request-series.mjs';
import {defaults,preferences,registers,validateNumber,formatted} from '../dist/company-options.mjs';

import {annualKey,highestIssued} from './annual-documents.mjs';

function reject(message,status=400){throw Object.assign(new Error(message),{status});}
const tables={
  users:'SELECT id,username,role,profile,disabled,created_at FROM users',
  records:'SELECT * FROM records',settings:'SELECT * FROM settings',
  events:'SELECT * FROM events',reads:'SELECT * FROM reads',sequences:'SELECT * FROM sequences',
  files:'SELECT * FROM files WHERE verified=1'
};
async function registerState(db){
  const period=requestPeriod(),requestKey='request:'+period;
  const seq=await db.all('SELECT name,value FROM sequences');
  const used=await db.first(`SELECT
    (SELECT MAX(CAST(substr(id,3) AS INTEGER)) FROM records WHERE kind='client' AND id GLOB '27[0-9][0-9][0-9][0-9]') client,
    (SELECT MAX(CAST(substr(id,5) AS INTEGER)) FROM records WHERE kind='request' AND id GLOB ?) request,
    (SELECT MAX(CAST(substr(number,6) AS INTEGER)) FROM (
      SELECT json_extract(j.value,'$.number') number FROM records r,json_each(r.payload,'$.auditJobs') j WHERE r.kind='request'
      UNION ALL SELECT j.value FROM records r,json_each(r.payload,'$.deletedAuditJobNumbers') j WHERE r.kind='request'
    ) WHERE number GLOB '2027-[0-9][0-9][0-9][0-9]') job`,[period+'[0-9][0-9][0-9]']);
  const overrides=await db.all("SELECT key,payload FROM settings WHERE key LIKE 'register-floor:%'");
  const numbers={},minimum={};
  for(const family of Object.keys(registers)){
    const kind=family==='request'?requestKey:family;
    const counter=1+(seq.find(r=>r.name===kind)?.value||0);
    const saved=JSON.parse(overrides.find(r=>r.key==='register-floor:'+kind)?.payload||'null');
    numbers[kind]=counter;
    minimum[kind]=Math.max(1+(used[family]||0),saved?.next===counter?saved.minimum:counter);
  }
  const key=annualKey(Date.now());
  const documents=await db.all("SELECT payload FROM records WHERE kind='request' AND (json_type(payload,'$.impartialitySubmissions') IS NOT NULL OR json_type(payload,'$.impartialityDocuments') IS NOT NULL OR json_extract(payload,'$.kind')='impartiality-meeting')");
  const high=highestIssued(documents.map(r=>JSON.parse(r.payload)),key);
  const allocated=seq.find(r=>r.name===key)?.value||0;
  const floor=JSON.parse(overrides.find(r=>r.key==='register-floor:'+key)?.payload||'null');
  numbers[key]=Math.max(high,allocated)+1;
  minimum[key]=Math.max(high+1,floor?.next===numbers[key]?floor.minimum:numbers[key]);
  return {numbers,minimum,annualAllocated:allocated};
}
export async function companySettings(db,who,input,readFile){
  if(who.role!=='Manager')reject('เฉพาะ Manager เท่านั้น',403);
  const stmt=(sql,...args)=>db.raw.prepare(sql).bind(...args);
  const at=new Date().toISOString();
  const log=(kind,ref,detail,onlyOnChange=false)=>stmt(
    "INSERT INTO events(id,entity_kind,entity_id,event_type,actor_id,occurred_at,payload) SELECT ?, 'company-setting', ?, ?, ?, ?, ?"+(onlyOnChange?' WHERE changes()=1':''),
    crypto.randomUUID(),ref,kind,who.id,at,JSON.stringify(detail));
  switch(input.operation){
    case 'storage':{
      const result=await db.raw.prepare(
        'SELECT COUNT(*) AS fileCount, COALESCE(SUM(size),0) AS fileBytes FROM files WHERE verified=1'
      ).all();
      const databaseBytes=result.meta?.size_after;
      if(!Number.isSafeInteger(databaseBytes)||databaseBytes<=0)reject('อ่านขนาดฐานข้อมูลไม่สำเร็จ',503);
      return {databaseBytes,...result.results[0],at};
    }
    case 'snapshot':{
      const results=await db.raw.batch(Object.values(tables).map(sql=>db.raw.prepare(sql)));
      const data=Object.fromEntries(Object.keys(tables).map((key,i)=>[key,results[i].results]));
      return {...data,source:'company',at};
    }
    case 'attachment':{
      const f=await db.first('SELECT pathname,size FROM files WHERE id=? AND verified=1',[input.id]);
      if(!f)reject('ไม่พบเอกสารในทะเบียน',404);
      const obj=await readFile(f.pathname);
      if(!obj?.stream||obj.statusCode!==200||obj.size!==f.size)reject('เอกสารในคลังไม่ครบ',409);
      return new Response(obj.stream,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    }
    case 'status':{
      const state=await registerState(db);
      const pref=await db.first("SELECT payload,revision FROM settings WHERE key='renewal-alerts'");
      const latest=await db.all("SELECT event_type,MAX(occurred_at) AS at,payload FROM events WHERE entity_kind='company-setting' AND event_type IN ('backup.created','backup.tested') GROUP BY event_type");
      return {numbers:state.numbers,minimum:state.minimum,alerts:pref?JSON.parse(pref.payload):defaults,revision:pref?.revision||0,latest};
    }
    case 'backup.created':case 'backup.tested':{
      if(!Number.isFinite(Date.parse(input.snapshot))||!Number.isSafeInteger(input.files)||input.files<0||!Number.isSafeInteger(input.records)||input.records<0)reject('ข้อมูลสรุปสำเนาไม่ถูกต้อง');
      await log(input.operation,'backup',{snapshot:input.snapshot,files:input.files,records:input.records}).run();return {ok:true};
    }
    case 'alerts':{
      const users=await db.all('SELECT id,role,disabled FROM users WHERE disabled=0');
      let value;try{value=preferences(input,users);}catch(e){reject(e.message);}
      const old=await db.first("SELECT payload,revision FROM settings WHERE key='renewal-alerts'");
      if((old?.revision||0)!==input.expected)reject('มีการเปลี่ยนค่าแล้ว กรุณาเปิดใหม่',409);
      const write=old?stmt("UPDATE settings SET payload=?,revision=revision+1 WHERE key='renewal-alerts' AND revision=?",JSON.stringify(value),input.expected):
        stmt("INSERT OR IGNORE INTO settings(key,payload,revision) VALUES('renewal-alerts',?,1)",JSON.stringify(value));
      const [result]=await db.raw.batch([write,log('alerts.updated','renewal-alerts',{before:old?JSON.parse(old.payload):defaults,after:value},true)]);
      if(result.meta.changes!==1)reject('มีการเปลี่ยนค่าแล้ว กรุณาเปิดใหม่',409);return {ok:true};
    }
    case 'sequence':{
      try{validateNumber(input);}catch(e){reject(e.message);}
      // Do not recycle numbers allocated by another pending write or a deleted job.
      const state=await registerState(db),minimum=state.minimum[input.kind];
      if(!Object.hasOwn(state.numbers,input.kind)||input.expected!==state.numbers[input.kind])reject('เลขทะเบียนเปลี่ยนไปแล้ว กรุณาเปิดใหม่',409);
      if(input.next===input.expected||input.next<minimum)reject('เลขนี้ถูกใช้หรือถูกจัดสรรแล้ว กรุณาเลือกเลขใหม่');
      const [result]=await db.raw.batch([
        stmt("INSERT INTO sequences(name,value) SELECT ?,? WHERE COALESCE((SELECT value FROM sequences WHERE name=?),0)=? ON CONFLICT(name) DO UPDATE SET value=excluded.value",input.kind,input.next-1,input.kind,input.kind.startsWith('impartiality:')?state.annualAllocated:input.expected-1),
        stmt("INSERT INTO settings(key,payload,revision) SELECT ?,?,1 WHERE changes()=1 ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,revision=revision+1",'register-floor:'+input.kind,JSON.stringify({next:input.next,minimum})),
        log('sequence.updated',input.kind,{before:formatted(input.kind,input.expected),after:formatted(input.kind,input.next),reason:input.reason.trim()},true)
      ]);
      if(result.meta.changes!==1)reject('เลขทะเบียนเปลี่ยนไปแล้ว กรุณาเปิดใหม่',409);return {ok:true};
    }
    case 'history':{
      const q=String(input.q||'').trim().slice(0,160),offset=Math.max(0,Math.trunc(Number(input.offset)||0));
      const result=await db.all(`SELECT e.entity_kind kind,e.entity_id ref,e.event_type type,e.occurred_at at,u.username actor,e.payload
        FROM events e LEFT JOIN users u ON u.id=e.actor_id
        WHERE e.entity_kind IN ('client','request','company-setting','user','setting','system')
        AND (?='' OR instr(e.entity_id,?)>0 OR instr(e.payload,?)>0)
        ORDER BY e.occurred_at DESC,e.id DESC LIMIT 26 OFFSET ?`,[q,q,q,offset]);
      return {items:result.slice(0,25).map(r=>{
        const p=JSON.parse(r.payload);
        return {...r,payload:{before:p.before,after:p.after,reason:p.reason,changes:p.changes,history:p.history,jobHistory:p.jobHistory,revision:p.revision}};
      }),more:result.length>25};
    }
    default:reject('ไม่พบคำสั่ง');
  }
}
