(()=>{
function review(job){if(Object.prototype.hasOwnProperty.call(job.documentReviews||{},'audit-plan'))return job.documentReviews['audit-plan'];return job.auditPlanReview||(['approved','rejected'].includes(job.auditPackStatus)?{status:job.auditPackStatus}:null);}
function approved(job){return review(job)?.status==='approved';}
const retentionMs=7*24*60*60*1000;
function started(job){return Number.isFinite(Date.parse(job.inProgressAt));}
function pendingScheduleCount(jobs){return jobs.filter(job=>!started(job)).length;}
function scheduleUntil(job){return started(job)?Date.parse(job.inProgressAt)+retentionMs:null;}
function split(jobs,now=Date.now()){
 const confirmed=jobs.filter(job=>job.status==='confirmed');
 const auditJobs=confirmed.filter(job=>{
  const until=scheduleUntil(job);
  return until===null||now<until;
 });
 return {
  auditJobs,
  review:confirmed.filter(job=>!approved(job)&&(job.auditPlanSubmittedAt||review(job)?.status==='rejected')),
  schedule:auditJobs.filter(approved),
  inProgress:confirmed.filter(started)
 };
}
function begin(record,target,now=new Date().toISOString(),by=''){
 const job=record.auditJobs?.[target.slot];
 if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 if(!approved(job))throw Error('งานนี้ยังไม่ผ่าน Approve');
 if(started(job))return record;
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
const api={review,approved,split,begin,started,scheduleUntil,retentionMs,preparationFile,preparationEditable,submit,pendingScheduleCount};if(typeof window!=='undefined')window.GicAuditWorkflow=api;if(typeof module!=='undefined')module.exports=api;
})();
