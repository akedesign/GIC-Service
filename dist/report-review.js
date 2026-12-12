(()=>{
'use strict';
const people=[
 ['หนู','นางสาวนิชาภา บุตรน้อย'],
 ['น้ำแข็ง','นางสาววินิตา เนตรวิจิตร'],
 ['ปุย','นางสาวณภาไร พรมศักดิ์']
];
const full=name=>String(window.GicAuditPeople?.fullName(name)||name||'').normalize('NFC').replace(/\s/g,'');
function accountFor(name){
 const matches=GicAccounts.auditContacts().filter(person=>full(person.name)===full(name));
 return matches.length===1?matches[0].id:null;
}
function reviewers(){return people.map(([label,name])=>({label,name,id:(label==='ปุย'&&GicAccounts.puiReviewerId?.())||accountFor(name)}));}
function locked(report){return ['pending','approved'].includes(report?.review?.status);}
function submit(record,job,fileId,reviewerId,id,at){
 const report=job.auditReport,previous=report?.review,actor=GicAccounts.current();
 GicPermissions.assert('reports','edit',record,job);
 if(record.requestCancellation||job.status!=='confirmed'||!fileId||report?.uploadedPdf?.id!==fileId||locked(report))throw Error('สถานะหรือไฟล์เปลี่ยนแล้ว กรุณาเปิดรายงานใหม่');
 if(previous&&(previous.fileId===fileId||previous.reviewerId!==reviewerId))throw Error('กรุณาอัปโหลดฉบับแก้ไขและส่งให้ผู้ตรวจคนเดิม');
 const selected=previous||reviewers().find(p=>p.id&&p.id===reviewerId);
 if(!selected||!reviewerId||actor.id===reviewerId)throw Error('ไม่พบบัญชีผู้ตรวจที่เลือก');
 const ownerId=previous?.ownerId||accountFor(job.team?.['Lead Auditor'])||actor.id;
 const event={id,status:'pending',recipientId:reviewerId,at};
 return {...previous,status:'pending',reviewerId,reviewerName:previous?.reviewerName||selected.label,
  ownerId,fileId,round:id,at,by:actor.username,decisionDate:null,events:[...(previous?.events||[]),event]};
}
function decide(record,job,round,status,attachment,decisionDate,id,at){
 const review=job.auditReport?.review,actor=GicAccounts.current();
 if(record.requestCancellation||job.status!=='confirmed'||!actor?.id||actor.id!==review?.reviewerId||review.status!=='pending'||review.round!==round||job.auditReport.uploadedPdf?.id!==review.fileId)throw Error('รอบพิจารณานี้ปิดแล้วหรือไม่ได้มอบหมายให้บัญชีนี้');
 if(!['approved','rejected'].includes(status))throw Error('กรุณาเลือกผลการพิจารณา');
 if(status==='rejected'&&(!attachment?.blob||!attachment.name||!attachment.size||attachment.size>GicAuditEvidence.pdfLimit.bytes))throw Error('กรุณาแนบ PDF ที่ระบุสิ่งที่ต้องแก้ไข');
 const event={id,status,recipientId:review.ownerId,at};
 return {...review,status,attachment:status==='rejected'?attachment:null,decisionDate,at,by:actor.username,events:[...review.events,event]};
}
function notices(records,actor){
 if(!actor?.id)return [];
 const reads=JSON.parse(GicCloud.cacheGet(GicPlanNotifications.READ_KEY)||'{}')[actor.id]||{};
 const labels={pending:'รอพิจารณา',approved:'ผ่านการพิจารณา',rejected:'ส่งกลับให้แก้ไข'};
 const result=[];
 for(const record of records){
  if(record.requestCancellation)continue;
  for(const [slot,job] of Object.entries(record.auditJobs||{})){
   if(job.status!=='confirmed')continue;
   const drive=job.driveReport;
   for(const event of drive?.events||[]){
    if(GicDriveReport.recipient(event.recipientId)!==actor.id||drive.senderId===actor.id&&event.status==='pending')continue;
    const note=event.status==='rejected'?(event.note||'กรุณาแก้ไขเอกสารแล้วส่งตรวจอีกครั้ง'):'เปิดรายงานใน Google Drive';
    result.push({id:event.id,type:'report-review',channel:'drive',title:'รายงาน Google Drive '+labels[event.status]+' · '+job.number,
     note,recipientId:actor.id,status:event.status,read:!!reads[event.id]||event.id!==drive.events.at(-1).id,
     createdAt:event.at,slot,requestId:record.id,number:job.number,company:job.company||record.company});
   }
   for(const event of job.auditReport?.review?.events||[]){
    if(event.recipientId!==actor.id)continue;
    result.push({id:event.id,type:'report-review',title:'Audit Report '+labels[event.status]+' · '+job.number,
     note:event.status==='rejected'?'เปิดดูเอกสารที่ผู้ตรวจแนบเพื่อแก้ไข':'เปิด Audit Report',
     recipientId:actor.id,status:event.status,read:!!reads[event.id],createdAt:event.at,slot,requestId:record.id,number:job.number,company:job.company||record.company});
   }
  }
 }
 return result;
}
function reviewerRecord(record,slot){
 const j=record?.auditJobs?.[slot],actor=GicAccounts.current();
 if(!actor?.id||!j||record.requestCancellation||j.status!=='confirmed'||j.auditReport?.review?.reviewerId!==actor.id)throw Error('ไม่พบรายงานที่มอบหมายให้บัญชีนี้');
 return {id:record.id,company:record.company,auditJobs:{[slot]:{number:j.number,status:j.status,company:j.company,standards:j.standards,auditReport:j.auditReport}}};
}
window.GicReportReview={reviewers,submit,decide,locked,notices,reviewerRecord};
})();
