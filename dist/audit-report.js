(()=>{
const panel=GicAuditUploadDocument.create({panel:'pack-panel-6',key:'auditReport',title:'Audit Report'});
const flow=GicReportReview;
const button=label=>{const b=document.createElement('button');b.type='button';b.textContent=label;return b;};
let writing=false;
function viewCorrection(file,label='เอกสารที่ผู้ตรวจส่งให้แก้ไข'){
 const dialog=document.createElement('dialog');dialog.className='report-correction-dialog';
 dialog.setAttribute('aria-label',label);
 const close=button('ปิด'),title=document.createElement('strong'),pages=document.createElement('div');
 title.textContent=file.name;pages.className='audit-upload-pages';close.onclick=()=>dialog.close();
 dialog.append(title,close,pages);document.body.append(dialog);dialog.showModal();
 const viewer=GicAuditUploadDocument.createPageViewer(pages,file.name);
 dialog.onclose=()=>{viewer.clear();dialog.remove();};
 viewer.show(file,()=>{}).catch(e=>{pages.textContent=e.message;});
}
function render(record,job,slot){
 const actor=GicAccounts.current(),review=job.auditReport?.review;
 const inbox=window.auditPackEntry==='report-inbox';
 const host=document.getElementById('pack-panel-6');
 // Existing PDF reviews can still be completed by the assigned reviewer.
 const deciding=review?.status==='pending'&&review.reviewerId===actor?.id;
 if(!inbox&&!deciding){
  panel.cleanup();
  host.classList.remove('audit-upload-panel');
  host.replaceChildren();
  GicDriveSteps.mount(host,record,job,slot,'report','Audit Report');
  if(review?.attachment){
   const view=button('ดูไฟล์ที่ผู้ตรวจส่งให้แก้ไข');
   view.onclick=()=>viewCorrection(review.attachment);host.append(view);
  }
  return;
 }
 const ui=panel.render(record,job,slot,{readOnly:true});
 if(!inbox)GicDriveSteps.mount(host,record,job,slot,'report','Audit Report');
 if(!deciding)return;
 const decide=button('การพิจารณา');
 decide.className='ap-review-open';ui.bar.after(decide);
 async function update(change){
  if(writing)throw Error('กำลังบันทึก');writing=true;
  try{
   const result=await GicSigning.reviewDecision(record.id,slot,'pdf',r=>{
    const j=r.auditJobs?.[slot];if(!j||j.number!==job.number)throw Error('ไม่พบงานนี้');
    return {...r,auditJobs:{...r.auditJobs,[slot]:{...j,auditReport:{...j.auditReport,review:change(r,j)}}}};
   });
   Object.assign(job,{auditReport:result.auditJobs[slot].auditReport});return job;
  }finally{writing=false;}
 }
 decide.onclick=()=>GicAuditApproval.openReport(job,{message:ui.message,async save(status,attachment,date){
  let correction=null;
  if(status==='rejected'){await GicAuditUploadDocument.validateReadablePdf(attachment);correction={id:crypto.randomUUID(),name:attachment.name,size:attachment.size,blob:new Blob([attachment],{type:'application/pdf'})};}
  return update((r,j)=>flow.decide(r,j,review.round,status,correction,date,crypto.randomUUID(),new Date().toISOString()));
 },afterReview:async()=>{render(record,job,slot);await window.refreshNotifications?.();}},decide);
}
async function openNotice(n){
 try{
  if(n.recipientId!==GicAccounts.current()?.id)throw Error('ไม่พบแจ้งเตือนสำหรับบัญชีนี้');
  if(n.channel==='drive')return await GicDriveReport.openNotice(n);
  const previous=window.auditPackEntry;
  window.auditPackEntry=n.status==='pending'?'report-inbox':'status:audit-report';
  let opened;
  try{opened=await window.openAuditPack(n.requestId,n.slot,6);}finally{if(!opened)window.auditPackEntry=previous;}
  if(!opened)throw Error(document.getElementById('audit-pack-message').textContent||'กรุณาบันทึกงานที่เปิดอยู่ก่อน');
  await GicPlanNotifications.markRead(n);await window.refreshNotifications?.();return true;
 }catch(error){document.getElementById('notification-message').textContent=error.message;return false;}
}
window.GicAuditReport={render,viewCorrection,openNotice,cleanup:panel.cleanup,canLeave:()=>!writing&&GicDriveSteps.canLeave()&&panel.canLeave()};
})();
