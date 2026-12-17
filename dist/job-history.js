(()=>{
'use strict';
const lifecycle=typeof module!=='undefined'?require('./job-lifecycle.js'):window.GicJobLifecycle;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function actor(u){return u?{id:u.id||null,username:u.username||null,role:u.role||null}:null;}
function state(record,job,slot){
 const progress=lifecycle.derive(record,job,slot);
 const route=record.ncRouting?.[slot]?.number===job.number?record.ncRouting[slot]:null;
 const closure=record.ncClosures?.[slot]?.number===job.number?record.ncClosures[slot]:null;
 const reviews=Object.fromEntries(Object.entries(job.documentReviews||{}).map(([key,r])=>[key,{status:r?.status||null,at:r?.at||null,note:r?.note||null}]));
 return {stage:progress.stage,label:progress.label,tone:progress.tone,status:job.status||null,owner:job.team?.['Lead Auditor']||null,createdAt:job.createdAt||null,confirmedAt:job.confirmedAt||null,submittedAt:job.auditPlanSubmittedAt||null,inProgressAt:job.inProgressAt||null,planReview:job.auditPlanReview||null,...(job.reportCompletion?{reportCompletion:job.reportCompletion}:{}),...(job.driveSteps?{driveSteps:job.driveSteps}:{}),reviews,nc:route?{outcome:route.outcome,submittedAt:route.submittedAt||null,correctedAt:route.correctedAt||null}:null,closure:closure?{closed:!!closure.closed,updatedAt:closure.updatedAt||null}:null};
}
function capture(before,after,user,now=new Date().toISOString()){
 if(after.kind==='impartiality-meeting')return after;
 if(before?.jobHistory!==undefined&&!Array.isArray(before.jobHistory))throw Error('ประวัติ Job ไม่ถูกต้อง');
 const events=[...(before?.jobHistory||[])];
 function add(slot,job,type,previous,current,source='live'){
  const last=events.filter(e=>e.jobSlot===String(slot)).at(-1);const jobId=last&&last.eventType!=='job.removed'?last.jobId:crypto.randomUUID();
  events.push({schemaVersion:1,eventId:crypto.randomUUID(),jobId,requestId:after.id,clientId:after.clientId||null,jobSlot:String(slot),jobNumber:job.number||null,companyName:job.company||after.company||null,eventType:type,occurredAt:now,recordedAt:now,timeZone:'Asia/Bangkok',clockSource:'device',source,actor:source==='legacy-snapshot'?null:actor(user),previous,current});
 }
 for(const slot of new Set([...Object.keys(before?.auditJobs||{}),...Object.keys(after.auditJobs||{})])){
  const old=before?.auditJobs?.[slot],job=after.auditJobs?.[slot];
  const prev=old?state(before,old,slot):null,next=job?state(after,job,slot):null;
  if(old&&!events.some(e=>e.jobSlot===String(slot)&&e.jobNumber===(old.number||null)))add(slot,old,'job.snapshot',null,prev,'legacy-snapshot');
  if(!old&&job)add(slot,job,'job.created',null,next);
  else if(old&&!job)add(slot,old,'job.removed',prev,null);
  else if(!same(prev,next))add(slot,job,'job.changed',prev,next);
 }
 return {...after,jobHistorySchemaVersion:1,jobHistory:events};
}
// Export-ready elapsed-time measures. Unknown final completion is deliberately null.
function summarize(events,asOf=new Date().toISOString()){
 const ordered=events.slice().sort((a,b)=>Date.parse(a.recordedAt)-Date.parse(b.recordedAt));
 const created=ordered.find(e=>e.eventType==='job.created');
 const first=ordered[0],knownStart=created?.occurredAt||first?.current?.createdAt||first?.current?.confirmedAt||null;
 const startBasis=created?'job.created':first?.current?.createdAt?'legacy.createdAt':first?.current?.confirmedAt?'legacy.confirmedAt':null;
 const spans=[];let open=null;
 for(const e of ordered){const s=e.current;if(!s||s.status==='cancelled'){if(open){spans.push({...open,endedAt:e.occurredAt,durationMs:Math.max(0,Date.parse(e.occurredAt)-Date.parse(open.startedAt))});open=null;}continue;}
  if(!open||open.stage!==s.stage||open.tone!==s.tone||open.owner!==s.owner){if(open)spans.push({...open,endedAt:e.occurredAt,durationMs:Math.max(0,Date.parse(e.occurredAt)-Date.parse(open.startedAt))});open={stage:s.stage,tone:s.tone,owner:s.owner,startedAt:e.occurredAt,partial:e.source==='legacy-snapshot'};}
 }
 if(open)spans.push({...open,endedAt:null,durationMs:Math.max(0,Date.parse(asOf)-Date.parse(open.startedAt))});
 return {startedAt:knownStart,startBasis,completedAt:null,totalCompletedDays:null,elapsedCalendarDays:knownStart?Math.max(0,(Date.parse(asOf)-Date.parse(knownStart))/86400000):null,asOf,spans,waitingTimeClassified:false};
}
async function exportData(){
 if(window.GicAccounts?.current()?.role!=='Manager')throw Error('เฉพาะ Manager เท่านั้นที่ส่งออกประวัติ KPI ได้');
 const records=await window.GicSigning.all();
 return {schemaVersion:1,exportedAt:new Date().toISOString(),storage:'browser-indexeddb',clockSource:'device',events:records.flatMap(r=>r.jobHistory||[])};
}
const api={capture,state,summarize,exportData};if(typeof module!=='undefined')module.exports=api;if(typeof window!=='undefined')window.GicJobHistory=api;
})();
