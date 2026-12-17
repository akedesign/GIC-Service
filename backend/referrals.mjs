// D1 adapter. Only actor() and the server-side permission context supply identity.
import createReferralModel from '../dist/referral-model.js';
import {context} from './policy.mjs';
const M=createReferralModel(context({}).GicSigningIdentity);
const fail=(message,status=403)=>{throw Object.assign(Error(message),{status})};
const version="COALESCE((SELECT revision FROM settings WHERE key='job-reset'),0)=? AND COALESCE((SELECT revision FROM referral_ledger WHERE generation=?),0)=?";
const upsert='INSERT INTO referral_ledger(generation,revision,payload) SELECT ?,?,? WHERE ';
const update=' ON CONFLICT(generation) DO UPDATE SET payload=excluded.payload, revision=excluded.revision';
export async function referrals(db,who,P,gen,records,ops,attached=false,scope='registry',before=null){
 const namesOnly=attached||scope==='names';
 if(!(namesOnly?M.canChoose(who):M.allowed(who))||!P.can('jobs','view'))fail('ไม่มีสิทธิ์ดูข้อมูลผู้แนะนำ');
 if(!Array.isArray(ops)||ops.length>100||(!attached&&ops.length>1))fail('รายการไม่ถูกต้อง',400);
 const actions=attached?['assign']:namesOnly?['add']:['set','pay','add'];
 if(ops.some(op=>!op||!actions.includes(op.action)))fail('รายการไม่ถูกต้อง',400);
 if(namesOnly&&ops.length&&!P.can('jobs','create')&&!P.can('jobs','edit'))fail('ไม่มีสิทธิ์แก้ไขผู้แนะนำ');
 if(ops.some(op=>op.action==='pay')&&!M.canPay(who))fail('เฉพาะ Manager ยืนยันการจ่ายได้');
 const list=M.jobs(records,(r,j)=>P.can('jobs','view',r,j));
 const row=await db.first('SELECT revision,payload FROM referral_ledger WHERE generation=?',[gen]);
 const old=row?JSON.parse(row.payload):M.empty();
 if(!ops.length)return M.view(old,who,list,namesOnly);
 if(attached){
  const r=records[0];
  ops=ops.map(op=>{
   if(!Object.hasOwn(r.auditJobs||{},op.slot))fail('ไม่พบงาน',400);
   const oldJob=before?.auditJobs?.[op.slot];
   if(!P.can('jobs','view',r,r.auditJobs[op.slot])||
      !P.can('jobs',oldJob?'edit':'create',before||r,oldJob))fail('ไม่มีสิทธิ์แก้ไขผู้แนะนำ');
   return {...op,key:M.key(r,op.slot,r.auditJobs[op.slot])};
  });
 }
 let next;
 try{next=M.apply(old,who,list,ops,undefined,namesOnly)}catch(e){fail(e.message,409)}
 const rev=row?.revision||0,guard=[gen,gen,rev],payload=[gen,rev+1,JSON.stringify(next)];
 // Run the ledger write immediately after the guarded job UPDATE inside its D1 batch.
 if(attached)return {where:' AND '+version,args:guard,statement:db.raw.prepare(upsert+'changes()=1'+update).bind(...payload)};
 let sql=upsert+version,args=[...payload,...guard];
 if(ops[0].action!=='add'){
  const job=list.find(j=>j.key===ops[0].key);
  const r=records.find(item=>item.id===job.request);
  sql+=" AND EXISTS(SELECT 1 FROM records WHERE kind='request' AND id=? AND revision=?)";
  args.push(String(r.id),r._cloudRevision);
 }
 if((await db.run(sql+update,args)).changes!==1)fail('ข้อมูลเปลี่ยนไป กรุณาเปิดทะเบียนใหม่',409);
 return M.view(next,who,list,namesOnly);
}
