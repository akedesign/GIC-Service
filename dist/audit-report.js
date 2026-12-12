(()=>{
const panel=GicAuditUploadDocument.create({panel:'pack-panel-6',key:'auditReport',title:'Audit Report'});
const flow=GicReportReview;
const button=label=>{const b=document.createElement('button');b.type='button';b.textContent=label;return b;};
let writing=false;
function viewCorrection(file){
 const dialog=document.createElement('dialog');dialog.className='report-correction-dialog';
 dialog.setAttribute('aria-label','เอกสารที่ผู้ตรวจส่งให้แก้ไข');
 const close=button('ปิด'),title=document.createElement('strong'),pages=document.createElement('div');
 title.textContent=file.name;pages.className='audit-upload-pages';close.onclick=()=>dialog.close();
 dialog.append(title,close,pages);document.body.append(dialog);dialog.showModal();
 const viewer=GicAuditUploadDocument.createPageViewer(pages,file.name);
 dialog.onclose=()=>{viewer.clear();dialog.remove();};
 viewer.show(file,()=>{}).catch(e=>{pages.textContent=e.message;});
}
function chooseReviewer(onSend){
 const dialog=document.createElement('dialog');dialog.className='ap-review-dialog report-recipient-dialog';dialog.setAttribute('aria-label','เลือกผู้ตรวจ Audit Report');
 const title=document.createElement('h2'),close=button('ปิด'),form=document.createElement('form'),send=button('ส่งตรวจ'),status=document.createElement('p');
 title.textContent='เลือกผู้ตรวจ Audit Report';close.dataset.uiClose='';close.onclick=()=>dialog.close();
 status.setAttribute('role','status');send.type='submit';send.disabled=true;
 for(const person of flow.reviewers()){
  if(person.id===GicAccounts.current()?.id)continue;
  const label=document.createElement('label'),input=document.createElement('input');input.type='radio';input.name='reviewer';input.value=person.id||'';input.disabled=!person.id;
  input.onchange=()=>{send.disabled=false;};label.append(input,document.createTextNode(person.label+' · '+person.name+(person.id?'':' (ไม่พบบัญชีที่ผูกชื่อ)')));form.append(label);
 }
 send.className='ap-review-submit';form.append(status,send);dialog.append(close,title,form);document.body.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();
 form.onsubmit=async e=>{e.preventDefault();if(writing||!form.elements.reviewer.value)return;send.disabled=close.disabled=true;
  try{await onSend(form.elements.reviewer.value);dialog.close();}catch(error){status.textContent=error.message;}finally{send.disabled=close.disabled=false;}
 };dialog.oncancel=e=>{if(writing)e.preventDefault();};
}
function render(record,job,slot){
 const actor=GicAccounts.current(),report=job.auditReport||{},review=report.review;
 let file=report.uploadedPdf,uploading=false;
 const readOnly=window.auditPackEntry==='report-inbox'||flow.locked(report)||!GicPermissions.can('reports','edit',record,job);
 const ui=panel.render(record,job,slot,{readOnly,onUploadState(busy,saved){
  uploading=busy;file=saved;
  if(!busy){job.auditReport={...job.auditReport,uploadedPdf:saved};GicAuditApproval.stamp(job);}
  refresh();
 }});
 const send=button(review?'ส่งฉบับแก้ไขให้'+review.reviewerName:'ส่งตรวจ'),decide=button('การพิจารณา'),state=document.createElement('strong');
 const controls=document.createElement('div');controls.className='report-review-controls';ui.bar.after(controls);
 send.className='continue-btn';decide.className='ap-review-open';controls.append(state,send,decide);
 if(review?.attachment){const view=button('ดูไฟล์ที่ผู้ตรวจส่งให้แก้ไข');view.onclick=()=>viewCorrection(review.attachment);controls.append(view);}
 function refresh(){
  const status=review?.status;
  state.textContent=status==='pending'?'รอ '+review.reviewerName+' พิจารณา':status==='rejected'?'ส่งกลับให้แก้ไข':status==='approved'?'ผ่านการพิจารณาแล้ว':'';
  send.hidden=readOnly||!file;send.disabled=uploading||writing||(status==='rejected'&&review.fileId===file?.id);
  decide.hidden=status!=='pending'||review.reviewerId!==actor?.id;
 }
 async function update(change){
  if(writing)throw Error('กำลังบันทึก');writing=true;
  try{
   const saveReview=review?.status==='pending'?((id,change)=>GicSigning.reviewDecision(id,slot,'pdf',change)):GicSigning.update;
   const result=await saveReview(record.id,r=>{
    const j=r.auditJobs?.[slot];if(!j||j.number!==job.number)throw Error('ไม่พบงานนี้');
    return {...r,auditJobs:{...r.auditJobs,[slot]:{...j,auditReport:{...j.auditReport,review:change(r,j)}}}};
   });
   Object.assign(job,{auditReport:result.auditJobs[slot].auditReport});return job;
  }finally{writing=false;}
 }
 async function submit(id){
  if(uploading||!file)throw Error('กรุณารอให้ไฟล์อัปโหลดเสร็จ');
  await update((r,j)=>flow.submit(r,j,file.id,id,crypto.randomUUID(),new Date().toISOString()));
  render(record,job,slot);GicAuditApproval.stamp(job);await window.refreshNotifications?.();
 }
 send.onclick=()=>{if(send.disabled)return;if(review)submit(review.reviewerId).catch(e=>ui.message.textContent=e.message);else chooseReviewer(submit);};
 decide.onclick=()=>GicAuditApproval.openReport(job,{message:ui.message,async save(status,attachment,date){
  let correction=null;
  if(status==='rejected'){await GicAuditUploadDocument.validateReadablePdf(attachment);correction={id:crypto.randomUUID(),name:attachment.name,size:attachment.size,blob:new Blob([attachment],{type:'application/pdf'})};}
  return update((r,j)=>flow.decide(r,j,review.round,status,correction,date,crypto.randomUUID(),new Date().toISOString()));
 },afterReview:async()=>{render(record,job,slot);await window.refreshNotifications?.();}},decide);
 refresh();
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
window.GicAuditReport={render,viewCorrection,openNotice,cleanup:panel.cleanup,canLeave:()=>!writing&&panel.canLeave()};
})();
