(()=>{
'use strict';
const stages=['คำขอ','Audit Job','กำหนดการ','ตรวจประเมิน','NC / OFI','รายงาน','ใบรับรอง','จัดส่ง'];
const documents={'audit-plan':[2,0,'Audit Plan'],'confirmation':[2,1,'ยืนยันการตรวจ'],'checklist':[3,2,'Audit Check list'],'attendance':[3,3,'ลงชื่อประชุม'],'major-nc':[4,4,'รายงานข้อบกพร่อง'],'data-confirmation':[3,5,'ยืนยันข้อมูล'],'report':[5,6,'Audit Report'],'matrix':[5,7,'Audit Matrix'],'impartiality':[3,8,'ส่วนได้ส่วนเสีย'],'photo-permission':[3,9,'ขอถ่ายภาพ'],'nc-follow-up':[4,10,'ติดตาม NC']};
const latest=values=>values.filter(v=>Number.isFinite(Date.parse(v))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||'';
function delivered(record,job){
 return !record.requestCancellation&&job.status==='confirmed'&&!!job.number&&job.delivery?.number===job.number&&Number.isFinite(Date.parse(job.delivery.at));
}
function driveApprovedAt(job){
 const review=job.driveReport;
 if(review?.status!=='approved')return '';
 const last=review.events?.at(-1);
 return [review.approvedAt,last?.status==='approved'?last.at:null,review.updatedAt]
  .find(value=>Number.isFinite(Date.parse(value)))||'';
}
function derive(record,job,slot){
 const route=record.ncRouting?.[slot]?.number===job.number?record.ncRouting[slot]:{};
 const closure=record.ncClosures?.[slot]?.number===job.number?record.ncClosures[slot]:{};
 const reviews={...job.documentReviews};if(!Object.hasOwn(reviews,'audit-plan'))reviews['audit-plan']=job.auditPlanReview||{status:job.auditPackStatus,at:job.auditPackUpdatedAt};
 let scheduleAt='',stage=1,label='รอยืนยัน Audit Job',tone='waiting',detail='ตรวจสอบข้อมูลและยืนยัน Audit Job',entry='cert:audit-pack',tab=0;
 if(job.status==='confirmed'){
 stage=2;label='รอจัดทำกำหนดการ';detail='จัดทำ Audit Plan และยืนยันการตรวจ';
 if(job.auditPlanSubmittedAt){label='รอพิจารณา Audit Plan';detail='รอผู้มีสิทธิ์พิจารณาเอกสาร';}
 if(reviews['audit-plan']?.status==='approved'&&!job.inProgressAt){
  const workflow=typeof module!=='undefined'?require('./audit-workflow.js'):window.GicAuditWorkflow;
  const schedule=workflow.scheduleState(record,job);
  if(schedule.ready){
   label='รอส่งกำหนดการ';detail='ดำเนินการในหน้าส่งกำหนดการ';entry='status:schedule';scheduleAt=schedule.at;
  }else{
   label='รออนุมัติครบกลุ่ม';detail='อนุมัติงานนี้แล้ว รอผลของงานอื่นในกลุ่มก่อนส่งกำหนดการ';
  }
 }
 if(job.inProgressAt){stage=3;label='อยู่ระหว่างตรวจประเมิน';detail='บันทึกเอกสารและส่งผลข้อบกพร่อง';entry='status:in-progress';tab=2;}
 if(route.submittedAt){stage=4;tab=4;label=route.outcome==='findings'?'รอแก้ไข / ปิด NC':'ไม่พบข้อบกพร่อง';detail=route.outcome==='findings'?'ติดตามการแก้ไขและการปิด NC':'จัดทำรายงานการตรวจประเมิน';tone=route.outcome==='findings'?'attention':'waiting';entry=route.outcome==='findings'?'status:nc-followup':'status:audit-report';if(route.outcome==='findings')tab=10;}
 if(route.submittedAt&&(route.outcome==='none'||(closure.closed&&(route.correctedAt||closure.correctedPdf?.id)))){stage=5;label='รอจัดทำ / ตรวจรายงาน';detail='จัดทำและตรวจสอบ Audit Report';entry='status:audit-report';tab=6;tone='waiting';if((job.driveReport||reviews.report)?.status==='approved'){stage=6;label='รอออกใบรับรอง';detail='รายงานผ่านแล้ว • รอออกใบรับรองและจัดส่ง';entry='status:certificates';}}
 const rejected=Object.entries(reviews).filter(([,r])=>r?.status==='rejected').sort((a,b)=>(Date.parse(b[1].at)||0)-(Date.parse(a[1].at)||0));
 if(rejected.length){const [key,r]=rejected[0],doc=documents[key]||[3,0,key];stage=doc[0];tab=doc[1];label='Rejected • '+doc[2];tone='rejected';detail=rejected.map(([k,v])=>(documents[k]?.[2]||k)+': '+(v.note||'ไม่ได้ระบุเหตุผล')).join('\n');entry='cert:audit-pack';}
 }
 if(delivered(record,job)){stage=7;label='จัดส่งแล้ว • ปิดงาน';tone='completed';detail='ยืนยันการจัดส่งและปิดงานแล้ว';entry='status:delivery';}
 return {id:record.id+'|'+slot,record,job,slot,number:job.number||'ยังไม่ยืนยัน',company:job.company||record.company||'—',stage,label,tone,detail,entry,tab,scheduleAt,owner:job.team?.['Lead Auditor']||'ยังไม่ระบุ',updatedAt:latest([job.delivery?.at,job.updatedAt,job.confirmedAt,job.inProgressAt,route.submittedAt,route.correctedAt,closure.updatedAt,...Object.values(reviews).map(r=>r?.at),...Object.values(job).filter(v=>v&&typeof v==='object').map(v=>v.updatedAt)])};
}

const api={derive,stages,delivered,documents,driveApprovedAt};if(typeof module!=='undefined')module.exports=api;if(typeof window!=='undefined')window.GicJobLifecycle=api;
})();
