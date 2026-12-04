import {teamPresence} from '../backend/team-presence.mjs';
import {changeLeave} from '../dist/leave-rules.mjs';
import {randomBytes,randomUUID,createHash,pbkdf2Sync,timingSafeEqual} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {headObject,getObject} from '../backend/r2.mjs';
import {assignmentNotificationIds} from '../backend/assignment-notifications.mjs';
import {db,transaction} from '../backend/db.mjs';
import {context,visible,mergeVisible,validateMutation,same,refs,fail} from '../backend/policy.mjs';
export const digest=v=>createHash('sha256').update(String(v)).digest('hex');
export const isUuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const hash=(password,salt)=>pbkdf2Sync(password,salt,210000,32,'sha256').toString('hex');
const validHash=(password,salt,expected)=>{const actual=Buffer.from(hash(password,salt),'hex'),target=Buffer.from(String(expected||''),'hex');return actual.length===target.length&&timingSafeEqual(actual,target);};
const validPassword=p=>{if(typeof p!=='string'||p.length<10||p.length>128)fail('รหัสผ่านต้องมี 10–128 ตัวอักษร');};
const publicUser=u=>({id:u.id,username:u.username,role:u.role,createdAt:u.created_at,...u.profile});
export function checkOrigin(req) {
 const origin=req.headers.origin;
 const host=req.headers['x-forwarded-host']||req.headers.host;
 if(origin!==`https://${host}`&&!(process.env.GIC_LOCAL_TEST==='1'&&origin===`http://${host}`))fail('คำขอนี้มาจากเว็บไซต์อื่น',403);
}
export async function actor(req,c=db()) {
 const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gic_session='))?.slice(12);
 if(!token)fail('กรุณาเข้าสู่ระบบ',401);
 const {rows}=await c.query('SELECT u.* FROM gic.sessions s JOIN gic.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.disabled',[digest(token)]);
 if(!rows[0])fail('หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่',401);
 return publicUser(rows[0]);
}
async function session(c,res,user) {
 const token=randomBytes(32).toString('base64url');
 await c.query("INSERT INTO gic.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')",[digest(token),user.id]);
 res.setHeader('Set-Cookie',`gic_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${process.env.GIC_LOCAL_TEST==='1'?'':'; Secure'}`);
}
async function rate(req,key) {
 const ip=String(req.headers['x-forwarded-for']||'local').split(',')[0].trim();
 const {rows}=await db().query("INSERT INTO gic.rate_limits(key,count,expires_at) VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN gic.rate_limits.expires_at<now() THEN 1 ELSE gic.rate_limits.count+1 END,expires_at=CASE WHEN gic.rate_limits.expires_at<now() THEN now()+interval '15 minutes' ELSE gic.rate_limits.expires_at END RETURNING count",[digest(ip+':'+key)]);
 if(rows[0].count>30)fail('ลองเข้าสู่ระบบหลายครั้ง กรุณารอ 15 นาที',429);
}
export async function state(c,who) {
 const settings=(await c.query("SELECT key,payload,revision FROM gic.settings WHERE key NOT LIKE 'leave:%' AND key NOT LIKE 'team-presence:%'")).rows;
 const config=settings.find(x=>x.key==='permissions')?.payload;
 const ctx=context(who,config); return {settings,ctx,P:ctx.GicPermissions};
}
async function rows(c) {return (await c.query("SELECT id,payload,revision FROM gic.records WHERE kind='request' ORDER BY id")).rows.map(r=>({...r.payload,_cloudRevision:r.revision}));}
async function event(c,who,kind,id,type,payload={}) {await c.query('INSERT INTO gic.events(id,entity_kind,entity_id,event_type,actor_id,payload) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),kind,String(id),type,who.id,JSON.stringify(payload)]);}
// A reset reuses human-readable job numbers. Old forms must never write into the new register.
const jobGeneration=settings=>settings.find(s=>s.key==='job-reset')?.revision||0;
function checkJobGeneration(expected,current) {
 if((expected??0)!==current)fail('มีการรีเซ็ตงานจากอีกหน้าต่าง กรุณาโหลดหน้าใหม่ก่อนดำเนินการ',409);
}
async function sequence(c,name,prefix,max=9999) {
 const {rows}=await c.query('INSERT INTO gic.sequences(name,value) VALUES($1,1) ON CONFLICT(name) DO UPDATE SET value=gic.sequences.value+1 RETURNING value',[name]);
 if(rows[0].value>max)fail('เลขทะเบียนเต็มแล้ว');return prefix+String(rows[0].value).padStart(4,'0');
}
function replaceExact(value,from,to) {
 if(value===from)return to;if(Array.isArray(value))return value.map(v=>replaceExact(v,from,to));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,replaceExact(v,from,to)]));return value;
}
async function validateFiles(c,who,before,after) {
 const previous=refs(before),ids=[...refs(after)];
 if(!ids.length)return;
 if(ids.some(id=>!isUuid(id)))fail('ไม่มีสิทธิ์ใช้ไฟล์นี้ หรืออัปโหลดยังไม่สำเร็จ',403);
 const found=(await c.query('SELECT id,owner_id,verified FROM gic.files WHERE id=ANY($1::uuid[])',[ids])).rows;
 for(const id of ids){const file=found.find(f=>f.id===id);if(!file?.verified||!previous.has(id)&&file.owner_id!==who.id)fail('ไม่มีสิทธิ์ใช้ไฟล์นี้ หรืออัปโหลดยังไม่สำเร็จ',403);}
}
async function notificationIds(records,who) {
 const contacts=(await db().query("SELECT id,profile->>'auditName' AS name FROM gic.users WHERE NOT disabled")).rows;
 const ids=assignmentNotificationIds(records,who,contacts);
 const norm=v=>String(v||'').normalize('NFC').replace(/\s+/g,' ').trim();
 for(const r of records)for(const [slot,j] of Object.entries(r.auditJobs||{})) {
  if(![who.auditName,who.username].filter(Boolean).some(n=>norm(n)===norm(j.team?.['Lead Auditor'])))continue;
  for(const n of [...(j.auditPlanReviewHistory||[]),j.documentReviews?.['audit-plan']||j.auditPlanReview].filter(Boolean))if(n.status==='rejected'&&n.at&&(!n.notification?.recipientId||n.notification.recipientId===who.id))ids.add(n.notification?.id||`audit-plan:${r.id}:${slot}:${n.at}`);
 }
 return ids;
}
export default async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try {
  if(req.method!=='GET'&&req.method!=='POST')fail('Method not allowed',405);
  if(req.method==='POST')checkOrigin(req);
  const action=new URL(req.url,'https://local').searchParams.get('action');
  const input=req.body||{};
  if(req.method==='GET'&&!['health','bootstrap','records','file'].includes(action))fail('Method not allowed',405);
  if(action==='health') {await db().query('SELECT 1');return res.json({ok:true,storage:'postgres',version:359});}
  if(action==='login') {
   await rate(req,'login');const username=String(input.username||'').trim().toLowerCase();const password=String(input.password||'');
   if(password.length>128)fail('Username หรือ Password ไม่ถูกต้อง',401);
   const u=(await db().query('SELECT * FROM gic.users WHERE lower(username)=$1 AND NOT disabled',[username])).rows[0];
   const ok=validHash(password,u?.salt||'invalid-salt',u?.password_hash);
   if(!u||!ok)fail('Username หรือ Password ไม่ถูกต้อง',401);
   await session(db(),res,u);return res.json({user:publicUser(u)});
  }
  if(action==='setup') {
   await rate(req,'setup');validPassword(input.password);
   const result=await transaction(async c=>{
    const token=(await c.query('SELECT * FROM gic.setup WHERE token_hash=$1 AND used_at IS NULL AND expires_at>now() FOR UPDATE',[digest(input.token)])).rows[0];
    if(!token||(await c.query('SELECT 1 FROM gic.users LIMIT 1')).rows.length)fail('ลิงก์ตั้งค่าถูกใช้แล้วหรือหมดอายุ',403);
    const salt=randomBytes(16).toString('hex'),id=randomUUID();
    await c.query("INSERT INTO gic.users(id,username,role,password_hash,salt) VALUES($1,'akedesign','Manager',$2,$3)",[id,hash(input.password,salt),salt]);
    await c.query('UPDATE gic.setup SET used_at=now() WHERE token_hash=$1',[digest(input.token)]);
    await event(c,{id},'user',id,'owner.setup');return {id,username:'akedesign',role:'Manager'};
   });await session(db(),res,result);return res.json({user:result});
  }
  const who=await actor(req);
  if(action==='reset-jobs') {
   const result=await transaction(async c=>{
    const manager=await actor(req,c);
    if(manager.role!=='Manager')fail('เฉพาะ Manager เท่านั้นที่ Reset ข้อมูลได้',403);
    if(input.confirmed!==true||!Number.isSafeInteger(input.generation))fail('กรุณายืนยันการล้างงาน');
    const current=(await c.query("SELECT revision FROM gic.settings WHERE key='job-reset'")).rows[0]?.revision||0;
    checkJobGeneration(input.generation,current);
    const removed=await c.query("DELETE FROM gic.records WHERE kind='request'");
    await c.query("DELETE FROM gic.events WHERE entity_kind='request'");
    // These two tables hold only job notification reads and request commit results.
    await c.query('DELETE FROM gic.reads');
    await c.query('DELETE FROM gic.receipts');
    await c.query("DELETE FROM gic.sequences WHERE name IN ('request','job')");
    await c.query(`INSERT INTO gic.settings(key,payload,revision) VALUES('job-reset','{}',1)
     ON CONFLICT(key) DO UPDATE SET revision=gic.settings.revision+1`);
    await event(c,manager,'system',String(current+1),'jobs.reset',{removed:removed.rowCount});
    return {ok:true,generation:current+1};
   });return res.json(result);
  }
  if(action==='team-presence'){
   if(who.role!=='Manager')fail('เฉพาะ Manager เท่านั้น',403);
   const result=input.operation==='list'?await teamPresence(db(),who,input):
    await transaction(async c=>teamPresence(c,await actor(req,c),input));
   return res.json(result);
  }
  const {settings,ctx,P}=await state(db(),who);
  if(action==='leave') {
   const internal=user=>['Manager','Admin','Staff'].includes(user.role);
   if(!internal(who))fail('สำหรับพนักงานภายในเท่านั้น',403);
   if(input.operation==='list'){
    const team=input.scope==='team';
    if(team&&who.role!=='Manager'&&!P.can('jobs'))fail('ไม่มีสิทธิ์ดูปฏิทินทีม',403);
    const result=await db().query(`SELECT u.id,u.username,u.profile,s.payload FROM gic.users u
      JOIN gic.settings s ON s.key='leave:'||u.id::text
      WHERE ($1::boolean OR u.id=$2) AND u.role IN ('Manager','Admin','Staff')`,[team,who.id]);
    return res.json({rows:result.rows.flatMap(u=>u.payload.map(({note,...row})=>({
     ...row,userId:u.id,username:u.username,auditName:u.profile?.auditName||'',...(team?{}:{note})
    })))});
   }
   await transaction(async c=>{
    const user=await actor(req,c);
    if(!internal(user))fail('สำหรับพนักงานภายในเท่านั้น',403);
    const key='leave:'+user.id;
    const old=(await c.query('SELECT payload FROM gic.settings WHERE key=$1',[key])).rows[0]?.payload||[];
    let next;
    try{next=changeLeave(old,input);}catch(e){fail(e.message,400);}
    await c.query(`INSERT INTO gic.settings(key,payload,revision) VALUES($1,$2,1)
     ON CONFLICT(key) DO UPDATE SET payload=EXCLUDED.payload,revision=gic.settings.revision+1`,[key,JSON.stringify(next)]);
    await event(c,user,'leave',input.operation==='cancel'?input.id:next.at(-1).id,'leave.'+input.operation);
   });
   return res.json({ok:true});
  }
  if(action==='logout') {
   const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gic_session='))?.slice(12);
   await db().query('DELETE FROM gic.sessions WHERE token_hash=$1',[digest(token)]);res.setHeader('Set-Cookie',`gic_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${process.env.GIC_LOCAL_TEST==='1'?'':'; Secure'}`);return res.json({ok:true});
  }
  if(action==='bootstrap') {
   const users=(await db().query('SELECT * FROM gic.users WHERE NOT disabled ORDER BY created_at')).rows.map(publicUser);
   const clients=P.can('clients','view')||P.can('requests','view')?(await db().query("SELECT payload,revision FROM gic.records WHERE kind='client' ORDER BY id")).rows.map(r=>({...r.payload,_cloudRevision:r.revision})):[];
   const cache={clients,permissions:settings.find(s=>s.key==='permissions')?.payload||null,people:settings.find(s=>s.key==='people')?.payload||[],profiles:{},reads:{[who.id]:Object.fromEntries((await db().query('SELECT notification_id FROM gic.reads WHERE user_id=$1',[who.id])).rows.map(r=>[r.notification_id,true]))}};
   const own=settings.find(s=>s.key==='profile:'+who.id);if(own)cache.profiles[ctx.GicSigningIdentity.name(who)]=own.payload;
   return res.json({user:who,jobGeneration:jobGeneration(settings),users:users.map(u=>P.can('users','view')?u:{id:u.id,username:u.username,role:u.role,auditName:u.auditName,avatar:u.avatar,email:u.email}),cache,settingsRevisions:Object.fromEntries(settings.filter(s=>['permissions','people','profile:'+who.id].includes(s.key)).map(s=>[s.key,s.revision]))});
  }
  if(action==='records')return res.json({records:(await rows(db())).map(r=>visible(r,P)).filter(Boolean)});
  if(action==='commit') {
   if(!Array.isArray(input.operations)||input.operations.length>100||!/^[0-9a-f-]{36}$/.test(input.mutationId||''))fail('คำขอบันทึกไม่ถูกต้อง');
   const result=await transaction(async c=>{
    const u=await actor(req,c),{ctx,P,settings}=await state(c,u);
    checkJobGeneration(input.generation,jobGeneration(settings));
    const receipt=(await c.query('SELECT result FROM gic.receipts WHERE user_id=$1 AND mutation_id=$2',[u.id,input.mutationId])).rows[0];if(receipt)return receipt.result;
    const all=await rows(c),saved=[];
    for(const op of input.operations) {
     if(op.type==='clear')fail('การล้างงานทั้งหมดปิดไว้สำหรับฐานข้อมูลกลาง กรุณาลบเฉพาะงานที่ต้องการ',403);
     if(op.expected!==null&&(!Number.isInteger(op.expected)||op.expected<1))fail('Record revision required');
     const before=op.expected===null?null:all.find(r=>String(r.id)===String(op.id)),shown=before&&visible(before,P);
     if(before&&!shown)fail('ไม่มีสิทธิ์เข้าถึงคำขอนี้',403);
     if((before?before._cloudRevision:null)!==op.expected)fail('ข้อมูลถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่ก่อนบันทึก',409);
     if(op.type==='delete') {P.manager();if(!before)fail('ไม่พบรายการ',404);await c.query("DELETE FROM gic.records WHERE kind='request' AND id=$1",[op.id]);await event(c,u,'request',op.id,'request.deleted',{snapshot:before});saved.push({id:op.id,deleted:true});continue;}
     if(op.type!=='put'||!op.data||typeof op.data!=='object')fail('รายการบันทึกไม่ถูกต้อง');
     let next=structuredClone(op.data);delete next._cloudRevision;
     if(before&&String(next.id)!==String(before.id))fail('ไม่สามารถเปลี่ยนหมายเลขคำขอ');
     validateMutation(shown,next,ctx,u);
     await validateFiles(c,u,shown,next);
     if(before)next=mergeVisible(before,shown,next);
     const now=new Date().toISOString();
     if(!before) {
      if(next.kind==='impartiality-meeting'){
       if(next.id!==undefined&&!/^impartiality-meeting:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(next.id)))fail('รหัสเอกสารประชุมไม่ถูกต้อง');
       next.id=next.id||'impartiality-meeting:'+randomUUID();
       if(all.some(r=>String(r.id)===String(next.id)))fail('หมายเลขรายการนี้มีอยู่แล้ว',409);
      }
      else {const old=next.id;next.id=await sequence(c,'request','27');next=replaceExact(next,old,next.id);}
      next.createdAt=now;next.createdById=u.id;
     }else {next.createdAt=before.createdAt;next.createdById=before.createdById;}
     next.updatedAt=now;
     for(const [slot,j] of Object.entries(next.auditJobs||{})) {
      const old=before?.auditJobs?.[slot];if(same(old,j))continue;
      if(old?.number&&j.number!==old.number)fail('ไม่สามารถเปลี่ยนเลข Job');
      if(j.number&&!old?.number)next.auditJobs[slot].number=await sequence(c,'job','2027-');
      const job=next.auditJobs[slot];job.createdById=old?.createdById||u.id;job.createdAt=old?.createdAt||now;job.updatedAt=now;
      if(job.confirmedAt&&!old?.confirmedAt)job.confirmedAt=now;
      for(const k of ['auditPlanSubmittedAt','inProgressAt'])if(job[k]!==old?.[k]&&job[k]){job[k]=now;job[k.replace('At','By')]=u.username;}
      const review=job.documentReviews?.['audit-plan']||job.auditPlanReview;
      const previous=old?.documentReviews?.['audit-plan']||old?.auditPlanReview;
      if(review&&!same(review,previous)) {
       review.at=now;review.by=u.username;
       if(review.status==='rejected') {
        const recipients=(await c.query("SELECT id,username,profile->>'auditName' AS name FROM gic.users WHERE NOT disabled")).rows.filter(x=>[x.name,x.username].includes(job.team?.['Lead Auditor']));
        review.notification={id:randomUUID(),recipientId:recipients.length===1?recipients[0].id:null,recipientName:job.team?.['Lead Auditor']||''};
       }
       if(job.documentReviews?.['audit-plan'])job.documentReviews['audit-plan']=review;
       if(job.auditPlanReview)job.auditPlanReview=review;
       job.auditPlanReviewHistory=[...(old?.auditPlanReviewHistory||[]),...(previous?[previous]:[])];
      }
      if(job.status==='confirmed') {
       const conflicts=ctx.GicAuditConflicts.find(all.filter(r=>r.id!==next.id).concat({...next,auditJobs:Object.fromEntries(Object.entries(next.auditJobs).filter(([k])=>k!==slot))}),next.id,[{key:slot}],[job]);
       if(conflicts.flat().length)fail('ทีมผู้ตรวจมีงานซ้ำ กรุณาตรวจวันเวลาและจำนวน Job',409);
      }
     }
     if(next.auditEmailNotification&&!same(before?.auditJobs,next.auditJobs)){
      const contacts=(await c.query("SELECT id,profile->>'auditName' AS name,profile->>'email' AS email FROM gic.users WHERE NOT disabled")).rows;
      next.auditEmailNotification=ctx.GicAuditEmail.buildBatch(Object.values(next.auditJobs||{}).filter(j=>j.status==='confirmed'),contacts);
     }
     for(const [role,n] of Object.entries(next.review?.signRequests||{})) {
      const prior=before?.review?.signRequests?.[role];if(same(prior,n))continue;
      if(n.status==='accepted'&&(!same(n.signature,prior?.signature)||prior?.status!=='accepted')){
       const profile=(await c.query('SELECT payload FROM gic.settings WHERE key=$1',['profile:'+u.id])).rows[0]?.payload;
       if(!profile?.image)fail('กรุณาบันทึกลายเซ็นของตนเองก่อน');n.signature=profile.image;n.signer=ctx.GicSigningIdentity.name(u);n.actedBy=u.username;n.decidedAt=now;n.testAdmin=false;
      }
      if(n.status==='pending'&&prior?.id!==n.id){n.createdAt=now;n.sender=ctx.GicSigningIdentity.name(u);}
     }
     // Lifecycle events are produced on the server; client history cannot overwrite them.
     next.jobHistory=before?.jobHistory||[];
     next=ctx.GicJobHistory.capture(before||{},next,u,now);
     next.jobHistory=next.jobHistory?.map((e,i)=>i>=(before?.jobHistory||[]).length?{...e,clockSource:'server'}:e);
     const revision=(before?before._cloudRevision:0)+1;
     if(!before)await c.query("INSERT INTO gic.records(kind,id,payload,revision) VALUES('request',$1,$2,$3)",[String(next.id),JSON.stringify(next),revision]);
     else await c.query("UPDATE gic.records SET payload=$2,revision=$3,updated_at=now() WHERE kind='request' AND id=$1",[String(next.id),JSON.stringify(next),revision]);
     await event(c,u,'request',next.id,before?'request.updated':'request.created',{revision,jobHistory:next.jobHistory.slice((before?.jobHistory||[]).length)});
     const result=visible({...next,_cloudRevision:revision},P);saved.push(result);
     const ix=all.findIndex(r=>r.id===next.id);if(ix>=0)all.splice(ix,1);all.push({...next,_cloudRevision:revision});
    }
    const result={saved};await c.query('INSERT INTO gic.receipts(user_id,mutation_id,result) VALUES($1,$2,$3)',[u.id,input.mutationId,JSON.stringify(result)]);return result;
   });return res.json(result);
  }
  if(action==='client') {
   const saved=await transaction(async c=>{
    const u=await actor(req,c),{ctx,P}=await state(c,u);
    const before=input.id?(await c.query("SELECT payload,revision FROM gic.records WHERE kind='client' AND id=$1",[input.id])).rows[0]:null;
    P.assert('clients',before?'edit':'create');
    if(input.id&&!before)fail('ไม่พบลูกค้า',404);
    if(before&&before.revision!==input.expected)fail('ลูกค้าถูกแก้จากเครื่องอื่น กรุณาเปิดรายการใหม่',409);
    const changes={};for(const k of ['company','address','province','phone','contact','status','jobCancelled'])if(Object.hasOwn(input.data||{},k))changes[k]=input.data[k];
    if(!before){changes.status='pending';changes.jobCancelled=false;}
    if(changes.status==='cancel-job'){changes.status='cancelled';changes.jobCancelled=true;}
    if(Object.hasOwn(changes,'status')&&!Object.hasOwn(changes,'jobCancelled'))changes.jobCancelled=false;
    const base={...before?.payload,...changes};for(const k of ['company','address','phone','contact'])if(typeof base[k]!=='string'||!base[k].trim()||base[k].length>10000)fail('กรุณากรอกข้อมูลลูกค้าให้ครบถ้วน');
    if(base.status&&!Object.hasOwn(ctx.GicClientHistory.labels,base.status)||base.jobCancelled!==undefined&&typeof base.jobCancelled!=='boolean')fail('สถานะลูกค้าไม่ถูกต้อง');
    const now=new Date().toISOString();
    const next=before?ctx.GicClientHistory.update(before.payload,changes,u,now):ctx.GicClientHistory.initialize({...base,id:await sequence(c,'client','27'),createdAt:now,createdById:u.id},u,now);
    const revision=(before?.revision||0)+1;
    await c.query("INSERT INTO gic.records(kind,id,payload,revision) VALUES('client',$1,$2,$3) ON CONFLICT(kind,id) DO UPDATE SET payload=EXCLUDED.payload,revision=EXCLUDED.revision,updated_at=now()",[next.id,JSON.stringify(next),revision]);
    await event(c,u,'client',next.id,before?'client.updated':'client.created',{revision,history:next.history.slice(before?.payload.history?.length||0)});return {...next,_cloudRevision:revision};
   });return res.json({saved});
  }
  if(action==='settings') {
   const result=await transaction(async c=>{
    const u=await actor(req,c),{P}=await state(c,u);const key=input.key;
    if(key==='permissions')P.manager();else if(key==='people')P.assert('jobs','create');else if(key!=='profile:'+u.id)fail('ไม่มีสิทธิ์แก้การตั้งค่านี้',403);
    const old=(await c.query('SELECT revision FROM gic.settings WHERE key=$1',[key])).rows[0];
    if((old?.revision||0)!==input.expected)fail('การตั้งค่าถูกแก้จากเครื่องอื่น กรุณาเปิดใหม่',409);
    if(key==='people'&&(!Array.isArray(input.data)||input.data.some(x=>typeof x!=='string'||x.length>200)))fail('รายชื่อไม่ถูกต้อง');
    if(key.startsWith('profile:')&&!/^data:image\/(png|jpeg|webp);base64,/.test(input.data?.image||''))fail('ลายเซ็นไม่ถูกต้อง');
    if(JSON.stringify(input.data).length>3000000)fail('ข้อมูลมีขนาดใหญ่เกินไป');
    const revision=(old?.revision||0)+1;await c.query('INSERT INTO gic.settings(key,payload,revision) VALUES($1,$2,$3) ON CONFLICT(key) DO UPDATE SET payload=EXCLUDED.payload,revision=EXCLUDED.revision',[key,JSON.stringify(input.data),revision]);
    await event(c,u,'setting',key,'setting.updated',{revision});return {revision};
   });return res.json(result);
  }
  if(action==='read') {
   if(!(await notificationIds((await rows(db())).map(r=>visible(r,P)).filter(Boolean),who)).has(input.id))fail('แจ้งเตือนนี้ไม่ได้ส่งถึงคุณ',403);
   await db().query('INSERT INTO gic.reads(user_id,notification_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[who.id,input.id]);return res.json({ok:true});
  }
  if(action==='import') {
   P.manager();
   if(!['client','request'].includes(input.kind)||!input.data?.id||!/^[a-f0-9]{64}$/.test(input.sourceHash||''))fail('ไฟล์นำเข้าไม่ถูกต้อง');
   const result=await transaction(async c=>{
    const u=await actor(req,c);if(u.role!=='Manager')fail('เฉพาะ Manager',403);
    if(input.kind==='request')checkJobGeneration(input.generation,jobGeneration((await state(c,u)).settings));
    const old=(await c.query('SELECT payload FROM gic.records WHERE kind=$1 AND id=$2',[input.kind,String(input.data.id)])).rows[0];
    if(old){if(old.payload._importSourceHash===input.sourceHash)return {skipped:true};fail('หมายเลข '+input.data.id+' มีอยู่แล้ว ระบบจะไม่เขียนทับข้อมูลเดิม',409);}
    let data=structuredClone(input.data);delete data._cloudRevision;
    if(input.kind==='client'&&!/^27\d{4}$/.test(data.id))fail('Client ID ไม่ถูกต้อง');
    if(input.kind==='request'&&data.kind!=='impartiality-meeting'&&!/^27\d{4}$/.test(data.id))fail('เลขคำขอไม่ถูกต้อง');
    if(input.kind==='request') {
     const existingNumbers=new Set((await rows(c)).flatMap(r=>Object.values(r.auditJobs||{}).map(j=>j.number).filter(Boolean)));
     for(const job of Object.values(data.auditJobs||{}))if(job.number){if(existingNumbers.has(job.number))fail('เลข Job '+job.number+' มีอยู่แล้ว ระบบจะไม่เขียนทับ',409);existingNumbers.add(job.number);}
    }
    await validateFiles(c,u,null,data);
    const accounts=(await c.query('SELECT id,username FROM gic.users WHERE NOT disabled')).rows;
    const map=Object.fromEntries((Array.isArray(input.users)?input.users:[]).map(x=>[x.id,accounts.find(a=>a.username.toLowerCase()===String(x.username||'').toLowerCase())?.id]).filter(([,id])=>id));
    const remap=value=>{if(Array.isArray(value))return value.map(remap);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='createdById'||k==='recipientId'?map[v]||null:k==='assignedUserIds'&&Array.isArray(v)?v.map(id=>map[id]).filter(Boolean):remap(v)]));return value;};
    data=remap(data);data._importSourceHash=input.sourceHash;data._importedAt=new Date().toISOString();data._importedBy=u.id;
    await c.query('INSERT INTO gic.records(kind,id,payload) VALUES($1,$2,$3)',[input.kind,String(data.id),JSON.stringify(data)]);
    const numbers=[];if(/^27\d{4}$/.test(data.id))numbers.push([input.kind==='client'?'client':'request',Number(data.id.slice(2))]);
    if(input.kind==='request')for(const job of Object.values(data.auditJobs||{}))if(/^2027-\d{4}$/.test(job.number||''))numbers.push(['job',Number(job.number.slice(5))]);
    for(const [name,value] of numbers)await c.query('INSERT INTO gic.sequences(name,value) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET value=greatest(gic.sequences.value,EXCLUDED.value)',[name,value]);
    await event(c,u,input.kind,data.id,'legacy.imported',{sourceHash:input.sourceHash});return {imported:true};
   });return res.json(result);
  }
  if(action==='user') {
   if(input.operation==='password')await rate(req,'password');
   await transaction(async c=>{
    const u=await actor(req,c),{P}=await state(c,u);const list=(await c.query('SELECT * FROM gic.users WHERE NOT disabled')).rows;
    const old=input.id?list.find(x=>x.id===input.id):null;if(input.id&&!old)fail('ไม่พบผู้ใช้',404);
    const self=old?.id===u.id;
    if(!['password','avatar'].includes(input.operation)||!self)P.assert('users',old?'edit':'create');
    if(input.operation==='password') {
     const oldPassword=String(input.oldPassword||'');
     if(!self||oldPassword.length>128||!validHash(oldPassword,old.salt,old.password_hash))fail('รหัสผ่านปัจจุบันไม่ถูกต้อง',403);
     validPassword(input.password);const salt=randomBytes(16).toString('hex');await c.query('UPDATE gic.users SET password_hash=$1,salt=$2 WHERE id=$3',[hash(input.password,salt),salt,u.id]);
     await c.query('DELETE FROM gic.sessions WHERE user_id=$1',[u.id]);return;
    }
    if(input.operation==='avatar') {
     if(!self&&u.role!=='Manager'&&!['Staff','Freelance'].includes(old.role))fail('เฉพาะ Manager แก้บัญชีนี้ได้',403);
     if(input.avatar!==null&&(typeof input.avatar!=='string'||input.avatar.length>700000||!/^data:image\/(png|jpeg|webp);base64,/.test(input.avatar)))fail('รูปไม่ถูกต้อง');
     await c.query('UPDATE gic.users SET profile=profile || $1::jsonb WHERE id=$2',[JSON.stringify({avatar:input.avatar}),old.id]);return;
    }
    if(u.role!=='Manager'&&(!['Staff','Freelance'].includes(input.role||old?.role)||old&&!['Staff','Freelance'].includes(old.role)))fail('เฉพาะ Manager จัดการสิทธิ์ระดับนี้ได้',403);
    if(input.operation==='remove') {
     if(self)fail('ไม่สามารถลบบัญชีตนเอง');if(old.role==='Manager'&&list.filter(x=>x.role==='Manager').length===1)fail('ต้องมี Manager อย่างน้อย 1 คน');
     await c.query('UPDATE gic.users SET disabled=true WHERE id=$1',[old.id]);await c.query('DELETE FROM gic.sessions WHERE user_id=$1',[old.id]);await event(c,u,'user',old.id,'user.disabled');return;
    }
    if(!['create','edit'].includes(input.operation))fail('คำสั่งไม่ถูกต้อง');
    if(!/^[A-Za-z0-9._-]{2,50}$/.test(input.username||'')||!['Manager','Admin','Staff','Freelance'].includes(input.role))fail('ชื่อผู้ใช้หรือสิทธิ์ไม่ถูกต้อง');
    if(old?.role==='Manager'&&input.role!=='Manager'&&list.filter(x=>x.role==='Manager').length===1)fail('ต้องมี Manager อย่างน้อย 1 คน');
    if(input.auditName&&list.some(x=>x.id!==old?.id&&x.profile.auditName===input.auditName))fail('ชื่อนี้ผูกกับผู้ใช้อื่นแล้ว');
    const profile={...old?.profile,email:String(input.email||'').slice(0,254),auditName:String(input.auditName||'').slice(0,200)};
    if(!old&&input.avatar){if(typeof input.avatar!=='string'||input.avatar.length>700000||!/^data:image\/(png|jpeg|webp);base64,/.test(input.avatar))fail('รูปไม่ถูกต้อง');profile.avatar=input.avatar;}
    let passwordHash=old?.password_hash,salt=old?.salt;
    if(!old||input.password){validPassword(input.password);salt=randomBytes(16).toString('hex');passwordHash=hash(input.password,salt);}
    const id=old?.id||randomUUID();await c.query('INSERT INTO gic.users(id,username,role,password_hash,salt,profile) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET username=EXCLUDED.username,role=EXCLUDED.role,password_hash=EXCLUDED.password_hash,salt=EXCLUDED.salt,profile=EXCLUDED.profile',[id,input.username,input.role,passwordHash,salt,JSON.stringify(profile)]);
    if(old&&(input.password||old.role!==input.role))await c.query('DELETE FROM gic.sessions WHERE user_id=$1',[id]);await event(c,u,'user',id,old?'user.updated':'user.created');
   });return res.json({ok:true});
  }
  if(action==='file-init') {
   if(!['requests','pack','impartiality','nc'].some(m=>P.can(m,'edit')||P.can(m,'create')))fail('ไม่มีสิทธิ์อัปโหลด',403);
   const name=String(input.name||'file').slice(0,180),size=Number(input.size);
   const rawMime=String(input.type||'').trim();
   const mime=/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(rawMime)?rawMime.toLowerCase():'application/octet-stream';
   if(!Number.isInteger(size)||size<1||size>20971520||!/\.(pdf|png|jpe?g|webp|docx?|xlsx?|pptx?|txt|csv)$/i.test(name))fail('รองรับไฟล์เอกสารหรือรูปภาพ ไม่เกิน 20 MB');
   const id=randomUUID(),pathname=`gic/${who.id}/${id}/${name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
   await db().query('INSERT INTO gic.files(id,owner_id,pathname,name,mime,size) VALUES($1,$2,$3,$4,$5,$6)',[id,who.id,pathname,name,mime,size]);return res.json({id,pathname});
  }
  if(action==='file-complete') {
   if(!isUuid(input.id))fail('ไม่พบไฟล์',404);
   const f=(await db().query('SELECT * FROM gic.files WHERE id=$1 AND owner_id=$2',[input.id,who.id])).rows[0];if(!f)fail('ไม่พบไฟล์',404);
   const info=await headObject(f.pathname);if(!info||info.size!==Number(f.size))fail('ขนาดไฟล์ไม่ตรงกับที่อัปโหลด');
   await db().query('UPDATE gic.files SET verified=true WHERE id=$1',[f.id]);return res.json({_gicFile:f.id,name:f.name,type:f.mime,size:Number(f.size),lastModified:Date.now()});
  }
  if(action==='file') {
   const id=new URL(req.url,'https://local').searchParams.get('id');if(!isUuid(id))fail('ไม่พบไฟล์',404);
   const f=(await db().query('SELECT * FROM gic.files WHERE id=$1 AND verified',[id])).rows[0];if(!f)fail('ไม่พบไฟล์',404);
   const records=(await rows(db())).map(r=>visible(r,P)).filter(Boolean);
   if(!records.some(r=>refs(r).has(id)))fail('ไม่มีสิทธิ์เปิดไฟล์นี้',403);
   const file=await getObject(f.pathname);if(!file||file.statusCode!==200||!file.stream)fail('ไม่พบไฟล์',404);
   const inline=['application/pdf','image/png','image/jpeg','image/webp'].includes(f.mime);
   res.setHeader('Content-Type',inline?f.mime:'application/octet-stream');res.setHeader('Content-Disposition',`${inline?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`);
   res.setHeader('Content-Security-Policy',"sandbox");await pipeline(Readable.fromWeb(file.stream),res);return;
  }
  fail('ไม่พบคำสั่ง',404);
 } catch(e) {
  if(res.headersSent){res.end();return;}
  const status=e.status|| (e.code==='23505'?409:500);
  if(status===500)console.error('GIC API error',e.code||e.name,e.message);
  res.status(status).json({error:status===500?'บันทึกหรือโหลดจากเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่':e.code==='23505'?'ข้อมูลนี้มีอยู่แล้ว':e.message});
 }
}
