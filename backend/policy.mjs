import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
const scripts=['permissions.js','client-history.js','job-lifecycle.js','job-history.js','audit-conflicts.js','audit-email.js','signing-identity.js'].map(name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'));
export function context(actor,settings={}) {
 const scope={window:{GicAccounts:{current:()=>actor}},GicCloud:{cacheGet:()=>settings ? JSON.stringify(settings):null},localStorage:{getItem:()=>settings ? JSON.stringify(settings):null},structuredClone,crypto:webcrypto,console,Event:class{}};
 scope.window.dispatchEvent=()=>{}; vm.createContext(scope);
 for(const script of scripts) { vm.runInContext(script,scope); Object.assign(scope,scope.window); }
 return scope.window;
}
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function fail(message,status=400) { const e=new Error(message); e.status=status; throw e; }
export function refs(value,result=new Set()) {
 if(value&&typeof value==='object') { if(value._gicFile)result.add(value._gicFile); else Object.values(value).forEach(x=>refs(x,result)); } return result;
}
export function visible(record,policy) {
 if(record.kind==='impartiality-meeting')return policy.can('impartiality','view',record)?record:null;
 const result=policy.filterRecords([record])[0]; if(!result)return null;
 // Historical job snapshots carry the same private documents as current jobs.
 if(result.legacyAuditJobSnapshots)result.legacyAuditJobSnapshots=Object.fromEntries(Object.entries(result.legacyAuditJobSnapshots).filter(([k])=>result.auditJobs?.[k]));
 return result;
}
const jobMaps=['auditJobs','auditEvidence','ncRouting','ncClosures','impartialityDocuments','impartialitySubmissions','legacyAuditJobSnapshots'];
export function mergeVisible(before,shown,after) {
 const result={...after};
 for(const field of jobMaps) if(before[field]) {
   result[field]={...after[field]};
   for(const [slot,value] of Object.entries(before[field]))if(!Object.hasOwn(shown[field]||{},slot))result[field][slot]=value;
 }
 return result;
}
export function validateMutation(before,after,ctx,actor) {
 const P=ctx.GicPermissions;
 const signingName=ctx.GicSigningIdentity.name(actor);
 if(before&&before.kind!==after.kind)fail('ไม่สามารถเปลี่ยนประเภทข้อมูล');
 if(after.kind==='impartiality-meeting'||before?.kind==='impartiality-meeting') { P.assert('impartiality','edit',before||{createdById:actor.id});return; }
 if(!before) { P.assert('requests','create');if(Object.keys(after.auditJobs||{}).length||after.review||after.requestStageCompletedAt||after.auditEvidence||!['draft','submitted',undefined].includes(after.workflowStatus))fail('สร้างคำขอก่อนดำเนินขั้นตอนอื่น'); return; }
 P.assertMutation(before,after);
 for(const slot of new Set([...Object.keys(before.impartialityDocuments||{}),...Object.keys(after.impartialityDocuments||{})]))if(!same(before.impartialityDocuments?.[slot],after.impartialityDocuments?.[slot]))P.assert('impartiality','edit',before,before.auditJobs?.[slot]);
 for(const [slot,job] of Object.entries(after.auditJobs||{})) {
  const old=before.auditJobs?.[slot];
  if(!old){
   for(const key of ['auditPlan','auditConfirmation','auditChecklist','auditAttendance','auditDataConfirmation','auditMatrix','auditImpartiality','auditPhotoPermission','auditMajorNC'])if(job[key])P.assert('pack','edit',before,job);
   if(job.auditReport)P.assert('reports','edit',before,job);
   if(job.inProgressAt)P.assert('schedule','edit',before,job);
  }
  if(!same(old?.auditPlanReview,job.auditPlanReview)&&['approved','rejected'].includes(job.auditPlanReview?.status)||old?.auditPackStatus!==job.auditPackStatus&&['approved','rejected'].includes(job.auditPackStatus))P.assert('plan','approve',before,old||job);
  for(const [key,review] of Object.entries(job.documentReviews||{}))if(!same(old?.documentReviews?.[key],review)&&['approved','rejected'].includes(review?.status))P.assert('plan','approve',before,old);
 }
 const managed=new Set([...jobMaps,'jobHistory','jobHistorySchemaVersion','updatedAt','_cloudRevision','review','removedFromRequestQueueAt','auditBatchStatus','auditBatchUpdatedAt','auditEmailNotification','requestStageCompletedAt','workflowStatus','deletedAuditJobNumbers']);
 for(const key of Object.keys({...before,...after})) if(!managed.has(key)&&!same(before[key],after[key]))P.assert('requests','edit',before);
 if(before.workflowStatus!==after.workflowStatus)P.assert(after.workflowStatus==='audit-job'?'jobs':'requests','edit',before);
 if(!same(before.auditEmailNotification,after.auditEmailNotification)||!same(before.deletedAuditJobNumbers,after.deletedAuditJobNumbers))P.assert('jobs','edit',before);
 if(!same(before.review,after.review)) {
  const a=before.review||{}, b=after.review||{};
  for(const [keys,owner] of [[['f140','f141','f142','f143','f144'],'น้ำแข็ง'],[['f145','f146','f147'],'หนู']]) {
    if(signingName!==owner&&keys.some(k=>!same(a.values?.[k]??(typeof b.values?.[k]==='boolean'?false:''),b.values?.[k]??(typeof a.values?.[k]==='boolean'?false:''))))fail('ไม่มีสิทธิ์แก้ผลการตรวจของผู้ลงนามคนอื่น',403);
  }
  for(const [role,n] of Object.entries(b.signRequests||{})) {
    const old=a.signRequests?.[role];if(same(old,n))continue;
    const recipient=({'ผู้ตรวจสอบคำขอ':'น้ำแข็ง','ผู้ทวนสอบคำขอ':'หนู'})[role];
    if(n.recipient!==recipient)fail('ผู้รับคำขอลงนามไม่ถูกต้อง',403);
    if(['accepted','rejected'].includes(n.status)&&(!same(n.signature,old?.signature)||n.status!==old?.status)&&signingName!==recipient)fail('ลงนามหรือปฏิเสธได้เฉพาะบัญชีผู้รับจริง',403);
    if(n.read&&!old?.read&&n.status==='pending'&&signingName!==recipient)fail('แจ้งเตือนนี้เป็นของผู้ใช้อื่น',403);
  }
 }
}
