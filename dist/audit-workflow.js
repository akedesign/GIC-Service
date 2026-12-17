(()=>{
// The operator confirms an external Drive upload. This never approves a review.
const driveKeys=['checklist','attendance','photo-permission','report','matrix'];
function completeDriveStep(record,slot,number,key,actor,at=new Date().toISOString()){
 const job=record.auditJobs?.[slot];
 if(!driveKeys.includes(key))throw Error('ไม่พบหัวข้อเอกสารนี้');
 if(!number||job?.number!==number||job.status!=='confirmed'||record.requestCancellation||job.delivery?.at)
  throw Error('งานนี้เปลี่ยนสถานะแล้ว กรุณาเปิดงานใหม่');
 if(!actor?.id||!actor.username)throw Error('กรุณาเข้าสู่ระบบใหม่');
 if(job.driveSteps?.[key])return record;
 if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)throw Error('เวลาที่บันทึกไม่ถูกต้อง');
 const stamp={at,by:actor.username,actorId:actor.id};
 return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,driveSteps:{...job.driveSteps,[key]:stamp}}}};
}
function review(job){if(Object.prototype.hasOwnProperty.call(job.documentReviews||{},'audit-plan'))return job.documentReviews['audit-plan'];return job.auditPlanReview||(['approved','rejected'].includes(job.auditPackStatus)?{status:job.auditPackStatus}:null);}
function approved(job){return review(job)?.status==='approved';}
const retentionMs=7*24*60*60*1000;
function started(job){return Number.isFinite(Date.parse(job.inProgressAt));}
function pendingScheduleCount(jobs){return jobs.filter(job=>!started(job)).length;}
function scheduleUntil(job){return started(job)?Date.parse(job.inProgressAt)+retentionMs:null;}
 const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('th-TH').replace(/[–—−]/g,'-').trim();
 const validTime=value=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
 function appointment(job,requestId){
  // Audit Job records use local Thailand dates and times, regardless of device zone.
  const day=job.startDate,last=job.endDate||day;
  const timed=job.mode==='timed'||(!job.mode&&(job.startTime||job.endTime));
  const complete=validTime(job.startTime)&&validTime(job.endTime);
  const hours=timed&&complete;
  const start=Date.parse(day+'T'+(hours?job.startTime:'00:00')+':00+07:00');
  const end=Date.parse(last+'T'+(hours?job.endTime:'00:00')+':00+07:00')+(hours?0:86400000);
  if(!(end>start))return {start:Infinity,end:Infinity,label:''};
  const label=hours?job.startTime+' – '+job.endTime+' น.':timed?'ไม่ระบุเวลา':'ตลอดวัน';
  let key;
  if(requestId&&(!timed||complete)){
   const names=Object.values(job.team||{}).map(name=>
    normalize((typeof window!=='undefined'&&window.GicAuditPeople?.fullName(name))||name).replace(/\s+/g,' ')
   ).filter(Boolean);
   if(names.length)key=JSON.stringify([String(requestId),start,end,!!hours,[...new Set(names)].sort()]);
  }
  return {start,end,label,key};
 }
// The register, approval queue and notifications share one visit identity.
function visits(jobs,requestId){
 const groups=new Map();
 for(const job of jobs){
  const slot=appointment(job,requestId??job.requestId??job._record?.id);
  // A job without a reliable time/team must not block unrelated work.
  const key=slot.key??job;
  if(!groups.has(key))groups.set(key,{...slot,jobs:[]});
  groups.get(key).jobs.push(job);
 }
 for(const group of groups.values())group.jobs.sort((a,b)=>String(a.number).localeCompare(String(b.number)));
 return [...groups.values()];
}
function release(group,record){
 const jobs=group.jobs;
 const count=jobs.filter(approved).length;
 const blocked=record?.requestCancellation||jobs.some(j=>record?._scheduleHolds?.includes(j.number));
 const ready=!blocked&&count===jobs.length&&jobs.every(j=>j.status==='confirmed');
 const times=jobs.map(j=>Date.parse(review(j)?.at||j.auditPackUpdatedAt||j.confirmedAt)).filter(Number.isFinite);
 return {jobs,count,ready,at:ready&&times.length?new Date(Math.max(...times)).toISOString():''};
}
function scheduleState(record,job){
 const jobs=Object.values(record?.auditJobs||{}).filter(j=>j.status==='confirmed');
 const group=visits(jobs,record?.id).find(g=>g.jobs.some(j=>j===job||job.number&&j.number===job.number));
 return release(group||{jobs:[job]},record);
}
function scheduleNotices(records,actor,permissions){
 if(!actor?.id||normalize(actor.username)!=='ing'||!permissions?.can('schedule','view'))return [];
 const items=[];
 for(const record of records){
  if(record.requestCancellation)continue;
  const confirmed=Object.values(record.auditJobs||{}).filter(j=>j.status==='confirmed');
  for(const group of visits(confirmed,record.id)){
   const {ready,at,jobs}=release(group,record);
   if(!ready||jobs.every(started))continue;
   const visible=jobs.filter(j=>permissions.can('schedule','view',record,j));
   if(!visible.some(j=>!started(j)))continue;
   const numbers=visible.map(j=>j.number);
   // Stable across refreshes and when one member has already been processed.
   const id='audit-schedule:'+JSON.stringify([record.id,numbers,at]);
   items.push({id,type:'audit-schedule',recipientId:actor.id,requestId:record.id,
    company:record.company||visible[0].company,createdAt:at,numbers,
    title:'พร้อมส่งกำหนดการ • '+numbers.length+' งาน',note:'Job '+numbers.join(', ')});
  }
 }
 return items;
}
function split(jobs,now=Date.now()){
 const confirmed=jobs.filter(job=>job.status==='confirmed');
 const auditJobs=confirmed.filter(job=>{
  const until=scheduleUntil(job);
  return until===null||now<until;
 });
 const retained=new Set(auditJobs),schedule=[];
 for(const group of visits(confirmed)){
  const {ready}=release(group,group.jobs[0]._record);
  for(const job of group.jobs){
   if(retained.has(job)&&(ready||(started(job)&&approved(job)&&!job._record?.requestCancellation)))schedule.push(job);
  }
 }
 return {
  auditJobs,
  review:confirmed.filter(job=>!approved(job)&&(job.auditPlanSubmittedAt||review(job)?.status==='rejected')),
  schedule,
  inProgress:confirmed.filter(started)
 };
}
function begin(record,target,now=new Date().toISOString(),by=''){
 const job=record.auditJobs?.[target.slot];
 if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 if(!approved(job))throw Error('งานนี้ยังไม่ผ่าน Approve');
 if(started(job))return record;
 if(!scheduleState(record,job).ready)throw Error('ต้องอนุมัติ Audit Plan ให้ครบทุกงานในกลุ่มก่อนส่งกำหนดการ');
 if(!Number.isFinite(Date.parse(now)))throw Error('วันที่ดำเนินการไม่ถูกต้อง');
 return {...record,auditJobs:{...record.auditJobs,[target.slot]:{...job,revision:0,inProgressAt:now,inProgressBy:by,updatedAt:now}}};
}
function preparationFile(record,slot,key){
 const job=record.auditJobs?.[slot];
 if(!job)return null;
 if(Object.hasOwn(job[key]||{},'uploadedPdf'))return job[key].uploadedPdf?.blob?job[key].uploadedPdf:null;
 const evidence=record.auditEvidence?.[slot];
 if(evidence?.number!==job.number)return null;
 const previous=evidence.documents?.[key==='auditPlan'?'audit-plan':'confirmation']||[];
 return previous.filter(file=>file?.blob).at(-1)||null;
}
function preparationEditable(job){
 return !approved(job)&&!started(job)&&(!job.auditPlanSubmittedAt||review(job)?.status==='rejected');
}
function submit(record,target,now=new Date().toISOString(),by=''){
 const job=record.auditJobs?.[target.slot];
 if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 if(approved(job)||started(job))throw Error('งานนี้ผ่านการพิจารณาแล้ว');
 if(job.auditPlanSubmittedAt&&review(job)?.status!=='rejected')return record;
 for(const [key,label] of [['auditPlan','Audit Plan'],['auditConfirmation','ยืนยันการตรวจ']]){
  if(!preparationFile(record,target.slot,key))throw Error('กรุณาอัปโหลด PDF '+label+' ก่อนส่งตรวจ');
 }
 const previous=review(job),history=[...(job.auditPlanReviewHistory||[])];if(previous?.status==='rejected')history.push({...previous});
 return {...record,auditJobs:{...record.auditJobs,[target.slot]:{...job,auditPlanSubmittedAt:now,auditPlanSubmittedBy:by,auditPlanReviewHistory:history,auditPlanReview:null,documentReviews:{...job.documentReviews,'audit-plan':{status:'pending',at:now}},auditPackStatus:'pending',updatedAt:now}}};
}
const api={completeDriveStep,visits,scheduleState,scheduleNotices,review,approved,split,begin,started,scheduleUntil,retentionMs,preparationFile,preparationEditable,submit,pendingScheduleCount};if(typeof window!=='undefined')window.GicAuditWorkflow=api;if(typeof module!=='undefined')module.exports=api;
})();
