(()=>{
'use strict';
const labels={pending:'รอตรวจ',rejected:'ส่งกลับให้แก้ไข',approved:'Approved'};
// A named inbox holds the request until the person has one unambiguous account.
const personKey=name=>String(window.GicAuditPeople?.fullName(name)||name||'')
 .normalize('NFC').replace(/[\s\u200b-\u200d\ufeff]/g,'').replace(/^(นางสาว|นาง|นาย|น\.ส\.)/,'');
function directory(){
 const contacts=GicAccounts.auditContacts(),puiId=GicAccounts.puiReviewerId();
 return GicReportReview.reviewers().map(person=>{
  const key=personKey(person.name);
  const matches=person.label==='ปุย'&&puiId?[{id:puiId}]:
   contacts.filter(contact=>contact.id!==puiId&&personKey(contact.name)===key);
  const accountId=matches.length===1?matches[0].id:null;
  return {...person,key,accountId,inbox:'drive-reviewer:'+key,ids:matches.map(contact=>contact.id)};
 });
}
function choices(){
 const actor=GicAccounts.current();
 return directory().filter(p=>!p.ids.includes(actor.id)&&p.key!==personKey(actor.auditName))
  .map(p=>({...p,id:p.accountId||p.inbox}));
}
function recipient(id){
 if(!String(id).startsWith('drive-reviewer:'))return id;
 return directory().find(p=>p.inbox===id)?.accountId||null;
}
function canReview(review,actor){
 return !!actor?.id&&review?.status==='pending'&&actor.id!==review.senderId&&recipient(review.reviewerId)===actor.id;
}
function eligible(record,job,slot){
 if(!job||record.requestCancellation||job.status!=='confirmed'||GicJobLifecycle.delivered(record,job))return false;
 const ncRoute=GicNCFlow.read(record,{slot,number:job.number});
 return GicNCFlow.queues([{...job,slot,_record:record,ncRoute}]).report.length===1;
}
function transition(record,slot,action){
 const job=record.auditJobs?.[slot],actor=GicAccounts.current();
 if(!actor?.id||!eligible(record,job,slot)||job.number!==action.number)throw Error('งานนี้ไม่อยู่ในขั้นตอนส่งรายงานแล้ว');
 const previous=job.driveReport;
 const {id,at,status}=action;
 if(!id||!Number.isFinite(Date.parse(at))||previous?.events.some(event=>event.id===id))throw Error('ข้อมูลการส่งรายงานไม่ถูกต้อง');
 if((previous?.round||null)!==action.round)throw Error('มีการส่งรายงานรอบใหม่แล้ว กรุณาเปิดงานอีกครั้ง');
 if(status==='pending'){
  GicPermissions.assert('reports','edit',record,job);
  if(previous&&(previous.status!=='rejected'||previous.senderId!==actor.id))throw Error('รายงานนี้ส่งตรวจแล้ว');
  const url=GicAuditChecklist.driveUrl(action.url);
  if(!url)throw Error('กรุณาวางลิงก์ Google Drive หรือ Google Docs ที่ถูกต้อง');
  const reviewer=choices().find(p=>p.id===action.reviewerId||p.inbox===action.reviewerId);
  if(!reviewer||reviewer.id===actor.id||previous&&previous.reviewerId!==reviewer.id)throw Error('ข้อมูลผู้ตรวจเปลี่ยนไป กรุณาเปิดหน้าส่งรายงานอีกครั้ง');
  const event={id,at,status,recipientId:reviewer.id};
  return {status,url,round:id,senderId:actor.id,sender:actor.username,reviewerId:reviewer.id,
   reviewerName:reviewer.label,updatedAt:at,events:[...(previous?.events||[]),event]};
 }
 if(!['approved','rejected'].includes(status)||!canReview(previous,actor))
  throw Error('เฉพาะผู้ตรวจที่ได้รับมอบหมายเท่านั้นที่พิจารณารายงานรอบนี้ได้');
 const note=status==='rejected'?String(action.note||'').trim().slice(0,1500):'';
 const event={id,at,status,recipientId:previous.senderId,note};
 // Pin the reviewer once they respond so revisions always go to the same account.
 const events=previous.events.map(e=>e.status==='pending'?{...e,recipientId:actor.id}:e);
 return {...previous,reviewerId:actor.id,status,note,updatedAt:at,
  ...(status==='approved'?{approvedAt:at}:{}),events:[...events,event]};
}
function assertChange(record,slot,next){
 const event=next?.events?.at(-1);
 if(!event)throw Error('ไม่พบข้อมูลการส่งรายงาน');
 const job=record.auditJobs[slot];
 const expected=transition(record,slot,{
  number:job.number,round:next.status==='pending'?(job.driveReport?.round||null):next.round,
  id:event.id,at:event.at,status:next.status,url:next.url,reviewerId:next.reviewerId,note:next.note
 });
 if(JSON.stringify(next)!==JSON.stringify(expected))throw Error('ข้อมูลการพิจารณาไม่ตรงกับรายงาน');
}
function details(record,job,slot){
 const actor=GicAccounts.current(),review=job.driveReport;
 const sender=!review||review.senderId===actor?.id;
 const ready=eligible(record,job,slot);
 return {requestId:record.id,number:job.number,company:job.company||record.company,slot,review,
  canSend:ready&&sender&&(!review||review.status==='rejected')&&GicPermissions.can('reports','edit',record,job),
  canDecide:ready&&canReview(review,actor)};
}
function noticeDetails(record,slot,notice){
 const job=record?.auditJobs?.[slot],actor=GicAccounts.current();
 const event=job?.driveReport?.events.find(e=>e.id===notice.id);
 if(!event||!actor?.id||recipient(event.recipientId)!==actor.id||record.requestCancellation||
    job.number!==notice.number||job.status!=='confirmed')throw Error('ไม่พบรายงานที่ส่งให้บัญชีนี้');
 const data=details(record,job,slot);
 if(event.id!==job.driveReport.events.at(-1).id)data.canDecide=data.canSend=false;
 return data;
}
function element(tag,text,css){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 if(css)node.className=css;
 return node;
}
function reviewState(review){
 const state=element('strong',labels[review.status]+' · '+review.reviewerName,'drive-report-state');
 state.dataset.status=review.status;
 const at=GicJobLifecycle.driveApprovedAt({driveReport:review});
 if(at){
  const date=new Date(at);
  const day=date.toLocaleDateString('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Bangkok'});
  const time=element('time',day,'drive-approved-date');
  time.dateTime=date.toISOString();
  time.title='วันที่อนุมัติ '+day;
  time.setAttribute('aria-label',time.title);
  state.append(time);
 }
 return state;
}
function openDialog(data){
 const {review,number,slot,requestId,canSend,canDecide}=data;
 const dialog=element('dialog','','ap-review-dialog drive-report-dialog');
 const title=canDecide?'ตรวจรายงาน':!canSend?'รายละเอียดรายงาน':review?'ส่งรายงานอีกครั้ง':'ส่งรายงาน';
 dialog.setAttribute('aria-label',title+' '+number);
 const head=element('div','','drive-report-head'),close=element('button','ปิด');
 close.type='button';close.dataset.uiClose='';close.onclick=()=>dialog.close();
 head.append(element('h2',title),close);
 dialog.append(head,element('p',number+' · '+data.company,'drive-report-job'));
 const form=element('form'),feedback=element('p','','drive-feedback');
 feedback.setAttribute('role','status');
 let busy=false;
 async function save(action){
  if(busy)return;
  busy=true;close.disabled=true;
  const controls=[...form.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')];
  controls.forEach(node=>node.disabled=true);
  feedback.textContent='กำลังบันทึก…';
  try{
   const change={...action,id:crypto.randomUUID(),at:new Date().toISOString(),number,round:review?.round||null};
   const saveReview=action.status==='pending'?GicSigning.update:((id,change)=>GicSigning.reviewDecision(id,slot,'drive',change));
   await saveReview(requestId,record=>{
    const next=transition(record,slot,change);
    return {...record,auditJobs:{...record.auditJobs,[slot]:{...record.auditJobs[slot],driveReport:next}}};
   });
   dialog.close();
   await Promise.all([window.refreshSubmittedRequests?.(),window.refreshNotifications?.()]);
  }catch(error){
   feedback.textContent=error.message;
   controls.forEach(node=>node.disabled=false);close.disabled=false;busy=false;
  }
 }
 if(review){
  form.append(reviewState(review));
  if(review.status==='pending'&&!recipient(review.reviewerId))form.append(element('small','เก็บคำขอไว้แล้ว ระบบจะแจ้งเตือนเมื่อพบบัญชีผู้ตรวจในระบบ'));
  if(review.note)form.append(element('p',review.note,'drive-note'));
  const url=GicAuditChecklist.driveUrl(review.url);
  if(url){
   const link=element('a','เปิด Google Drive ↗','drive-file');
   link.href=url;link.target='_blank';link.rel='noopener noreferrer';form.append(link);
  }
 }
 if(canSend){
  const label=element('label','ลิงก์ Google Drive'),url=element('input');
  url.type='url';url.required=true;url.placeholder='https://drive.google.com/…';url.value=review?.url||'';
  label.append(url);form.append(label);
  if(review)form.append(element('small','อัปโหลดฉบับแก้ไขใน Google Drive แล้วใช้ลิงก์เดิมหรือวางลิงก์ใหม่'));
  else{
   const group=element('fieldset');group.append(element('legend','เลือกผู้ตรวจ'));
   for(const person of choices()){
    const radio=element('input'),option=element('label');
    radio.type='radio';radio.name='reviewer';radio.value=person.id;
    option.title=person.name;
    option.append(radio,person.label);
    group.append(option);
   }
   form.append(group,element('small','กรุณาให้สิทธิ์ผู้ตรวจเปิดไฟล์หรือโฟลเดอร์ใน Google Drive ก่อนส่ง'));
  }
  const submit=element('button',review?'ส่งตรวจอีกครั้งให้'+review.reviewerName:'ส่งตรวจ','drive-primary');
  submit.type='submit';form.append(submit);
  form.onsubmit=event=>{
   event.preventDefault();
   const reviewerId=review?.reviewerId||form.elements.reviewer?.value;
   if(!reviewerId){feedback.textContent='กรุณาเลือกผู้ตรวจ';return;}
   save({status:'pending',url:url.value.trim(),reviewerId});
  };
 }else if(canDecide){
  const note=element('textarea'),label=element('label','จุดที่ต้องแก้ไข (ถ้ามี)');
  note.maxLength=1500;note.rows=3;label.append(note);
  const actions=element('div','','drive-decisions');
  for(const [status,name] of [['rejected','Reject'],['approved','Approve']]){
   const button=element('button',name);button.type='button';button.dataset.status=status;
   button.onclick=()=>save({status,note:note.value});actions.append(button);
  }
  form.append(label,actions);
 }
 form.append(feedback);dialog.append(form);document.body.append(dialog);
 dialog.oncancel=event=>{if(busy)event.preventDefault();};
 dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function appendCompletionCell(row,job){
 const stamp=GicNCFlow.reportCompletion(job),cell=element('td','','report-finish');
 row.append(cell);
 if(stamp||!GicPermissions.canFinishReport(job._record,job)){
  const state=element('span',stamp?'เสร็จสิ้น':'รอดำเนินการ','report-finish-state');
  state.dataset.workflowTone=stamp?'complete':'working';
  cell.append(state);
  if(stamp){
   const time=element('time',new Date(stamp.at).toLocaleString('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}));
   time.dateTime=stamp.at;time.title='บันทึกโดย '+stamp.by;
   cell.append(time);
  }
  return;
 }
 const select=element('select');
 select.setAttribute('aria-label','สถานะทบทวนรายงาน '+job.number);
 select.dataset.workflowTone='working';
 select.add(new Option('รอดำเนินการ','pending'));
 select.add(new Option('เสร็จสิ้น','complete'));
 select.onchange=()=>{
  if(select.value!=='complete')return;
  select.value='pending';
  confirmCertificate(job);
 };
 cell.append(select);
}
function confirmCertificate(job){
 const approvalKey=GicNCFlow.reportApprovalKey(job);
 const dialog=element('dialog','','ap-review-dialog drive-report-dialog report-finish-dialog');
 dialog.setAttribute('aria-label','ยืนยันการออกใบรับรอง '+job.number);
 const heading=element('h2','ยืนยันการออกใบรับรอง');
 const head=element('div','','drive-report-head');head.append(heading);
 const form=element('form'),feedback=element('p','','drive-feedback');
 feedback.setAttribute('role','alert');
 const check=(name,text)=>{
  const label=element('label'),input=element('input');
  input.type='checkbox';input.required=true;input.name=name;
  label.append(input,element('span',text));form.append(label);return input;
 };
 const printed=check('printed','พิมพ์ใบรับรองแล้ว');
 const managerSigned=check('managerSigned','Manager ลงนามบนใบรับรองแล้ว');
 const actions=element('div','','drive-decisions'),cancel=element('button','ยกเลิก'),save=element('button','บันทึกเสร็จสิ้น');
 cancel.type='button';cancel.onclick=()=>dialog.close();
 save.type='submit';save.disabled=true;save.dataset.status='approved';
 actions.append(cancel,save);form.append(feedback,actions);
 dialog.append(head,element('p',job.number+' · '+(job.company||job._record.company||job.requestId),'drive-report-job'),form);
 let busy=false;
 form.onchange=()=>{save.disabled=busy||!printed.checked||!managerSigned.checked;};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy||!printed.checked||!managerSigned.checked)return;
  const confirmation={approvalKey,printed:printed.checked,managerSigned:managerSigned.checked};
  busy=true;save.disabled=cancel.disabled=printed.disabled=managerSigned.disabled=true;
  feedback.textContent='กำลังบันทึก…';
  try{
   await GicSigning.update(job.requestId,record=>GicNCFlow.finishReport(record,job.slot,confirmation));
   dialog.close();
   await window.refreshSubmittedRequests();
  }catch(error){
   feedback.textContent=error.message;
   busy=false;save.disabled=cancel.disabled=printed.disabled=managerSigned.disabled=false;
  }
 };
 dialog.oncancel=e=>{if(busy)e.preventDefault();};
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
}
function appendCell(row,job,reviewPage=false){
 const cell=element('td','','drive-report-cell');
 row.append(cell);
 if(reviewPage&&!job.driveReport){
  const review=job.auditReport?.review||job.documentReviews?.report;
  cell.append(reviewState({...review,approvedAt:review.approvedAt||review.at,reviewerName:review.by||'Audit Report'}));
  return;
 }
 const data=details(job._record,job,job.slot),review=data.review;
 if(review)cell.append(reviewState(review));
 if(!data.canSend&&!review){cell.textContent='—';return;}
 const label=data.canSend?(review?'ส่งตรวจอีกครั้ง':'ส่งรายงาน'):data.canDecide?'ตรวจรายงาน':'ดูรายงาน';
 const button=element('button',label,'drive-row-action');
 button.type='button';button.onclick=()=>openDialog(data);cell.append(button);
}
async function openNotice(notice){
 const data=await GicSigning.reportReviewRecord(notice.requestId,notice.slot,notice);
 openDialog(data);
 await GicPlanNotifications.markRead(notice);
 await window.refreshNotifications?.();
 return true;
}
window.GicDriveReport={choices,recipient,transition,assertChange,appendCell,appendCompletionCell,noticeDetails,openNotice};
})();
