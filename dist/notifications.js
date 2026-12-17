(()=>{
const S=GicSigning,$=id=>document.getElementById(id);let opened=null,working=false,refreshTurn=0,cachedItems=[],cachedActor=null;
const signaturePicker=$('signature-user'),signatureInput=$('signature-upload');
let uploadingSignature=false;
function showSignature(){
 const preview=$('signature-preview'),actor=GicAccounts.current();
 const target=actor?.role==='Manager'?GicAccounts.list().find(u=>u.id===signaturePicker.value):actor;
 const image=target&&S.profileFor(target)?.image;
 preview.hidden=!image;
 if(image)preview.src=image;else preview.removeAttribute('src');
}
function signatureOptions(){
 const actor=GicAccounts.current(),manager=actor?.role==='Manager';
 $('signature-user-picker').hidden=!manager;
 const selected=signaturePicker.value;
 const accounts=manager?GicAccounts.list():actor?[actor]:[];
 signaturePicker.replaceChildren(...accounts.map(u=>new Option(u.username+' · '+u.role,u.id)));
 signaturePicker.value=accounts.some(u=>u.id===selected)?selected:actor?.id||'';
 signaturePicker.disabled=!manager||uploadingSignature;
 showSignature();
}
signaturePicker.onchange=()=>{$('signature-message').textContent='';showSignature();};
$('signature-user-picker').addEventListener('focusin',signatureOptions);
function corrections(rows){
 const viewer=window.GicAccounts.current()?.id;
 if(!viewer)return [];
 const notices=rows.filter(r=>!r.requestCancellation&&r.review?.correctionNotices?.length);
 if(!notices.length)return [];
 const reads=JSON.parse(GicCloud.cacheGet(GicPlanNotifications.READ_KEY)||'{}')[viewer]||{};
 return notices.flatMap(r=>r.review.correctionNotices.filter(n=>n.recipientId===viewer).map(n=>({
  ...n,type:'signature-correction',requestId:r.id,company:r.company,read:!!reads[n.id]
 })));
}
async function openCorrection(n){
 try{
  const item=corrections(await S.all()).find(entry=>entry.id===n.id&&entry.requestId===n.requestId);
  if(!item)throw Error('ไม่พบแจ้งเตือนสำหรับบัญชีนี้');
  await GicPlanNotifications.markRead(item);
  if(item.recipientId!==window.GicAccounts.current()?.id)return false;
  $('signature-correction-detail').textContent='คำขอ '+item.requestId+' · '+item.company+'\nส่งกลับโดย '+item.by+' ('+item.role+')';
  $('signature-correction-note').textContent=item.note;
  $('signature-correction-open').href='review.html?id='+encodeURIComponent(item.requestId);
  $('signature-correction-dialog').showModal();
  await refresh();return true;
 }catch(e){$('notification-message').textContent=e.message;return false;}
}
$('signature-correction-close').onclick=()=>$('signature-correction-dialog').close();
const leaveDates=new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
async function managerLeaveItems(){
 if(GicAccounts.current()?.role!=='Manager')return [];
 const actor=GicAccounts.current().id;
 const {rows}=await GicCloud.api('leave',{operation:'list',scope:'notices'});
 const reads=JSON.parse(GicCloud.cacheGet(GicPlanNotifications.READ_KEY)||'{}')[actor]||{};
 const date=day=>leaveDates.format(new Date(day+'T00:00:00Z'));
 return rows.filter(row=>row.type==='employee-leave').map(row=>({...row,
  title:row.employee+' · '+(row.leaveType==='sick'?'ลาป่วย':'ลากิจ'),
  period:date(row.start)+(row.start===row.end?'':' – '+date(row.end)),read:!!reads[row.id]
 }));
}
async function openLeave(item){
 const actor=GicAccounts.current();
 try{
  if(actor?.role!=='Manager')throw Error('เฉพาะ Manager เท่านั้น');
  await GicPlanNotifications.markRead(item);
  if(GicAccounts.current()?.id!==actor.id||GicAccounts.current()?.role!=='Manager')return false;
  showPage('แจ้งเตือน');
  await refresh();
  return true;
 }catch(error){$('notification-message').textContent=error.message;return false;}
}
function signatureHistory(rows){
 const name=S.user();
 return rows.flatMap(r=>Object.values(r.review?.signRequests||{})
  .filter(n=>n.recipient===name && n.sender && n.sender!==name && (n.status!=='pending'||r.requestCancellation))
  .map(n=>({...n,requestId:r.id,company:r.company})));
}

function historyCard(n){
 const card=document.createElement(n.historical?'article':'button');
 if(!n.historical)card.type='button';
 card.className='notification-card'+(!n.read?' unread':'');
 const title=document.createElement('strong'),text=document.createElement('span');
 const state=document.createElement('small'),sent=document.createElement('time');
 const isRenewal=n.type==='certificate-renewal',isAssignment=n.type==='audit-assignment',isPlan=n.type==='audit-plan-rejected',isCorrection=n.type==='signature-correction';
 const isLeave=n.type==='employee-leave',isSchedule=n.type==='audit-schedule';
 title.textContent=isSchedule||n.type==='report-review'?n.title:isLeave?n.title:isRenewal?n.title:isCorrection?'เอกสารคำขอต้องแก้ไข • '+n.by:isAssignment?'ได้รับมอบหมายงาน • '+n.number:
  isPlan?'Audit Plan ถูก Reject • Job '+n.number:'ขอลายเซ็น • '+n.role;
 text.textContent=isLeave?n.period:isRenewal?n.company+' · ครบกำหนด '+GicRenewals.date(n.due):'คำขอ '+n.requestId+' · '+n.company;
 const stateLabels={accepted:'รับแล้ว',rejected:'ไม่รับ',superseded:'เอกสารถูกแก้ไข • ต้องส่ง Check ใหม่'};
 state.textContent=isSchedule||n.type==='report-review'?n.note:(isRenewal||isLeave)?(n.read?'อ่านแล้ว':'ยังไม่ได้อ่าน'):isCorrection?'หมายเหตุ: '+n.note:isAssignment?'ตำแหน่ง: '+n.role:isPlan?'เหตุผล: '+n.note:
  stateLabels[n.status]||(n.historical?'สิ้นสุดแล้ว':'รอพิจารณา');
 if(n.historical)state.textContent+=' · ประวัติ';
 else if(isAssignment||isSchedule)state.textContent+=n.read?' · อ่านแล้ว':' · ยังไม่ได้อ่าน';
 const date=new Date(n.createdAt);
 sent.className='notification-sent-at';
 if(n.createdAt&&Number.isFinite(date.getTime())){
  sent.dateTime=date.toISOString();
  sent.textContent='ส่งเมื่อ '+date.toLocaleString('th-TH',{day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})+' น.';
 }else sent.textContent='ไม่พบวันที่ส่ง';
 card.append(title,text,state,sent);
 if(!n.historical)card.onclick=()=>window.GicNotifications.open(n).catch(e=>{$('notification-message').textContent=e.message;});
 return card;
}

async function refresh(){
 const turn=++refreshTurn,actor=window.GicAccounts?.current()?.id;
 const stale=()=>turn!==refreshTurn||actor!==window.GicAccounts?.current()?.id;
 try{
  signatureOptions();
  const [{rows,reportNotices},leaveItems]=await Promise.all([S.all({withReportNotices:true}),managerLeaveItems().catch(error=>{
   if(!stale())$('notification-message').textContent='โหลดแจ้งเตือนการลาไม่ได้ · '+error.message;
   return !stale()&&cachedActor===actor&&GicAccounts.current()?.role==='Manager'?cachedItems.filter(item=>item.type==='employee-leave'):[];
  })]);
  if(stale())return;
  const signatures=rows.filter(r=>!r.requestCancellation).flatMap(r=>Object.values(r.review?.signRequests||{})
   .filter(n=>n.recipient===S.user()&&n.status==='pending')
   .map(n=>({...n,requestId:r.id,company:r.company,standards:r.standards||[r.standard]})));
  const newest=(a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''));
  const live=[...reportNotices,...leaveItems,...(window.GicRenewals?.notices()||[]),...corrections(rows),...GicAssignmentNotifications.collect(rows),...GicPlanNotifications.schedules(rows),...GicPlanNotifications.collect(rows),...signatures].sort(newest);
  cachedItems=live;cachedActor=actor;
  window.dispatchEvent(new Event('gic-notifications-change'));
  const unread=live.filter(n=>!n.read).length,badge=$('notification-count');
  badge.textContent=String(unread);badge.hidden=!unread;badge.setAttribute('aria-label',unread+' ข้อความยังไม่ได้อ่าน');
  if($('notifications-content').hidden)return;
  let archived=[];
  try{archived=(await GicCloud.api('notification-history')).items;$('notification-message').textContent='';}
  catch(e){if(!stale())$('notification-message').textContent='โหลดประวัติย้อนหลังไม่สำเร็จ · '+e.message;}
  if(stale())return;
  const byId=new Map();
  for(const n of [...(archived||[]),...signatureHistory(rows)])byId.set(n.id,{...n,historical:true,read:true});
  for(const n of live)byId.set(n.id,n);
  const list=$('notification-list');
  list.replaceChildren(...Array.from(byId.values()).sort(newest).map(historyCard));
  if(!byId.size){const empty=document.createElement('p');empty.className='notification-empty';empty.textContent='ยังไม่มีแจ้งเตือนสำหรับ '+S.user();list.append(empty);}
 }catch(e){if(!stale())$('notification-message').textContent=e.message;}
}
const planDialog=document.createElement('dialog');planDialog.className='notification-dialog plan-notification-dialog';
const planTitle=document.createElement('h2'),planHeader=document.createElement('div');
const planCompany=document.createElement('div'),planIds=document.createElement('div');
const planReason=document.createElement('div'),reasonLabel=document.createElement('b'),reasonNote=document.createElement('div');
const planFooter=document.createElement('div'),planMeta=document.createElement('div');
const planBy=document.createElement('div'),planDate=document.createElement('time'),planMessage=document.createElement('p');
const planClose=document.createElement('button'),planOpen=document.createElement('button');
planTitle.textContent='Audit Plan ถูก Reject';
planTitle.id='plan-notification-title';
planDialog.setAttribute('aria-labelledby',planTitle.id);
planHeader.className='plan-notice-header';
planCompany.className='plan-notice-company';
planIds.className='plan-notice-ids';
planReason.className='plan-notice-reason';
reasonLabel.textContent='เหตุผลที่ Reject';
planReason.append(reasonLabel,reasonNote);
planMessage.setAttribute('role','status');
planFooter.className='plan-notice-footer';
planMeta.className='plan-notice-meta';
planClose.type=planOpen.type='button';
planClose.textContent='ปิด';
planClose.dataset.uiClose='';
planClose.onclick=()=>planDialog.close();
planOpen.textContent='เปิด Audit Plan';
planOpen.className='continue-btn';
planHeader.append(planTitle,planClose);
planMeta.append(planBy,planDate);
planFooter.append(planMeta,planOpen);
planDialog.append(planHeader,planCompany,planIds,planReason,planMessage,planFooter);
document.body.append(planDialog);
function displayPlanRejection(item){
 planCompany.textContent=item.company;
 planIds.textContent='Job '+item.number+' · คำขอ '+item.requestId;
 reasonNote.textContent=item.note || 'ไม่ได้ระบุเหตุผล';
 planBy.textContent='ผู้พิจารณา · '+(item.by || '—');
 const sent=new Date(item.createdAt);
 planDate.textContent=Number.isNaN(sent.getTime())?'—':sent.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'medium',timeZone:'Asia/Bangkok'})+' น.';
 if(Number.isNaN(sent.getTime()))planDate.removeAttribute('datetime');else planDate.dateTime=sent.toISOString();
}
async function resolvePlanItem(item){const rows=await S.all();const found=GicPlanNotifications.collect(rows).find(n=>n.id===item.id);if(!found)throw Error('ไม่พบแจ้งเตือนนี้ หรือคุณไม่ได้เป็นหัวหน้าทีมตรวจของงานนี้แล้ว');return {item:found,record:rows.find(r=>String(r.id)===String(found.requestId))};}
async function openPlanItem(n,direct=false){try{const {item,record}=await resolvePlanItem(n);if(direct){window.GicPermissions?.assert('pack','view',record,record.auditJobs[item.slot]);const previous=window.auditPackEntry;window.auditPackEntry='cert:audit-pack';const success=await window.openAuditPack(item.requestId,item.slot,0);if(!success){window.auditPackEntry=previous;throw Error($('audit-pack-message')?.textContent||'ยังไม่ได้เปิดงาน กรุณาบันทึกการแก้ไขก่อน');}await GicPlanNotifications.markRead(item);await refresh();return true;}await GicPlanNotifications.markRead(item);displayPlanRejection(item);planMessage.textContent='';planOpen.disabled=false;planOpen.onclick=async()=>{planOpen.disabled=true;try{const latest=await resolvePlanItem(item);window.GicPermissions?.assert('pack','view',latest.record,latest.record.auditJobs[item.slot]);window.auditPackEntry='cert:audit-pack';planDialog.close();await window.openAuditPack(item.requestId,item.slot,0);}catch(e){planMessage.textContent=e.message;if(!planDialog.open)planDialog.showModal();}finally{planOpen.disabled=false;}};planDialog.showModal();await refresh();}catch(e){$('notification-message').textContent=e.message;if(direct)throw e;}}
// Customer files stay inside the signature notification, with no editing controls.
const documentLink=$('notification-document'),documentActions=document.createElement('div'),filesButton=document.createElement('button'),filesPanel=document.createElement('section');
let attachmentUrls=[];
documentActions.className='notification-document-actions';documentLink.parentNode.insertBefore(documentActions,documentLink);documentActions.append(documentLink);
filesButton.type='button';filesButton.className='notification-customer-files';filesButton.textContent='ดูเอกสารลูกค้า';filesButton.setAttribute('aria-expanded','false');filesButton.setAttribute('aria-controls','notification-customer-files');documentActions.append(filesButton);
filesPanel.id='notification-customer-files';filesPanel.className='notification-customer-files-panel';filesPanel.hidden=true;filesPanel.setAttribute('aria-label','เอกสารลูกค้าที่แนบกับคำขอนี้');documentActions.after(filesPanel);
function clearCustomerFiles(){attachmentUrls.forEach(url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url);});attachmentUrls=[];filesPanel.replaceChildren();filesPanel.hidden=true;filesButton.setAttribute('aria-expanded','false');filesButton.disabled=false;}
function customerFiles(record){const seen=new Set();return [record.attachments||[],...(record.standardDetails||[]).map(d=>d.attachments||[])].flat().filter(file=>{if(!file)return false;const key=file._gicFile||file;if(seen.has(key))return false;seen.add(key);return true;});}
filesButton.onclick=async()=>{
 if(!opened)return;
 if(!filesPanel.hidden){filesPanel.hidden=true;filesButton.setAttribute('aria-expanded','false');return;}
 const selected=opened,actor=S.user();filesButton.disabled=true;
 try{
  const record=(await S.all()).find(r=>String(r.id)===String(selected.requestId)),request=record?.review?.signRequests?.[selected.role];
  if(!request||request.id!==selected.id||request.recipient!==actor||actor!==S.user())throw Error('ไม่สามารถเปิดเอกสารของแจ้งเตือนนี้ได้ กรุณาเปิดรายการใหม่');
  if(opened!==selected||!$('notification-dialog').open)return;
  clearCustomerFiles();const files=customerFiles(record);const heading=document.createElement('strong');heading.textContent='เอกสารลูกค้า • '+files.length+' ไฟล์';filesPanel.append(heading);
  if(!files.length){const empty=document.createElement('p');empty.textContent='ยังไม่มีเอกสารลูกค้าแนบในคำขอนี้';filesPanel.append(empty);}
  for(const file of files){
   const row=document.createElement('div');row.className='notification-file-row';const name=document.createElement('span');name.textContent=file.name||'เอกสารแนบ';row.append(name);
   if(!GicCloud.isFile(file)){const error=document.createElement('small');error.textContent='ไม่พบเนื้อหาไฟล์ กรุณาให้เจ้าหน้าที่อัปโหลดใหม่';row.append(error);}
   else{const url=GicCloud.fileUrl(file);attachmentUrls.push(url);const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';
    const previewable=/^(application\/pdf|image\/)/i.test(file.type||'')||/\.(pdf|png|jpe?g|webp|gif)$/i.test(file.name||'');
    link.textContent=previewable?'เปิดดู':'ดาวน์โหลด';if(!previewable)link.download=file.name||'attachment';link.setAttribute('aria-label',link.textContent+' '+name.textContent);row.append(link);
   }filesPanel.append(row);
  }
  filesPanel.hidden=false;filesButton.setAttribute('aria-expanded','true');
 }catch(e){$('decision-message').textContent=e.message;}finally{filesButton.disabled=false;}
};
$('notification-dialog').addEventListener('close',clearCustomerFiles);
function resetReturnForm(){
 $('signature-return-fields').hidden=true;
 $('signature-return-note').value='';
 $('signature-return-note').removeAttribute('aria-invalid');
 $('reject-signature').textContent='ไม่รับ';
 $('accept-signature').hidden=false;
}
async function openItem(n){if(working)return;try{const record=await S.update(n.requestId,r=>{const current=r.review?.signRequests?.[n.role];if(!current||current.id!==n.id||current.recipient!==S.user())throw Error('รายการนี้เปลี่ยนแปลงแล้ว กรุณาเปิดใหม่');return {...r,review:{...r.review,signRequests:{...r.review.signRequests,[n.role]:{...current,read:true}}}};});clearCustomerFiles();resetReturnForm();opened={...record.review.signRequests[n.role],requestId:record.id};$('notification-detail').textContent='หมายเลขคำขอ '+record.id+'\n'+record.company+'\nมาตรฐาน: '+(record.standards||[record.standard]).join(', ')+'\n'+opened.role+' • ผู้รับผิดชอบ '+opened.recipient;$('notification-document').href='review.html?id='+encodeURIComponent(record.id);$('decision-message').textContent=opened.status==='pending'?'':({accepted:'รับและลงลายเซ็นแล้ว',rejected:'ไม่รับคำขอลายเซ็นนี้',superseded:'เอกสารถูกแก้ไขแล้ว กรุณาส่ง Check ใหม่'})[opened.status];$('accept-signature').disabled=opened.status!=='pending';$('reject-signature').disabled=opened.status!=='pending';$('notification-dialog').showModal();await refresh();return true;}catch(e){$('notification-message').textContent=e.message;return false;}}
async function decision(accept){if(working||!opened)return;const note=accept?'':$('signature-return-note').value.trim();
 if(!accept&&!note){$('decision-message').textContent='กรุณาระบุสิ่งที่ต้องแก้ไขก่อนส่งกลับ';$('signature-return-note').setAttribute('aria-invalid','true');$('signature-return-note').focus();return;}
 working=true;$('accept-signature').disabled=true;$('reject-signature').disabled=true;try{const nextDocument=accept&&opened.role==='ผู้ตรวจสอบคำขอ'?'review.html?id='+encodeURIComponent(opened.requestId)+'#review-summary':null;await S.decide(opened.requestId,opened.role,opened.id,accept,note);$('notification-message').textContent=accept?'รับแล้ว • ลายเซ็นปรากฏในเอกสารเรียบร้อยแล้ว':'ส่งหมายเหตุให้ '+S.correctionRecipient(opened.role)+' แล้ว';$('notification-dialog').close();opened=null;if(nextDocument){location.assign(nextDocument);return;}await refresh();}catch(e){$('decision-message').textContent=e.message;$('accept-signature').disabled=false;$('reject-signature').disabled=false;}finally{working=false;}}
$('accept-signature').onclick=()=>decision(true);$('reject-signature').onclick=()=>{
 if(working||!opened)return;
 if(!$('signature-return-fields').hidden)return decision(false);
 $('signature-return-fields').hidden=false;
 $('signature-return-target').textContent='แจ้งให้ '+S.correctionRecipient(opened.role)+' แก้ไขเอกสาร';
 $('reject-signature').textContent='ยืนยันส่งกลับ';
 $('accept-signature').hidden=true;
 $('signature-return-note').focus();
};$('close-notification').onclick=()=>{if(!working)$('notification-dialog').close();};
signatureInput.onchange=async()=>{
 const file=signatureInput.files[0],actor=GicAccounts.current();
 if(!file||!actor||uploadingSignature)return;
 const targetId=actor.role==='Manager'?signaturePicker.value:actor.id;
 const targetLabel=signaturePicker.selectedOptions[0]?.textContent||actor.username;
 const message=$('signature-message');
 uploadingSignature=true;signatureInput.disabled=true;signaturePicker.disabled=true;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2*1024*1024)throw Error('กรุณาใช้ PNG / JPG / WebP ไม่เกิน 2 MB');
  const image=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(Error('อ่านภาพไม่สำเร็จ'));f.readAsDataURL(file);});
  await new Promise((resolve,reject)=>{const img=new Image();img.onload=resolve;img.onerror=()=>reject(Error('ไฟล์ภาพไม่ถูกต้อง'));img.src=image;});
  const write=()=>{
   if(GicAccounts.current()?.id!==actor.id)throw Error('บัญชีที่เข้าสู่ระบบเปลี่ยนแล้ว');
   return GicCloud.setting('profile:'+targetId,{image,updatedAt:new Date().toISOString()});
  };
  if(navigator.locks)await navigator.locks.request('gic-sign-profiles',write);else await write();
  message.textContent='บันทึกลายเซ็นของ '+targetLabel+' แล้ว';S.signal();
 }catch(error){message.textContent=error.name==='QuotaExceededError'?'พื้นที่เก็บข้อมูลไม่พอ กรุณาลดขนาดภาพ':error.message;}
 finally{uploadingSignature=false;signatureInput.value='';signatureInput.disabled=false;signatureOptions();}
};
window.GicNotifications={items:()=>cachedActor===window.GicAccounts?.current()?.id?cachedItems.filter(n=>(n.type!=='employee-leave'||GicAccounts.current()?.role==='Manager')&&(n.type!=='certificate-renewal'||GicPermissions.canRenewals())):[],open:async item=>item.type==='audit-schedule'?GicPlanNotifications.openSchedule(item):item.type==='report-review'?GicAuditReport.openNotice(item):item.type==='employee-leave'?openLeave(item):item.type==='certificate-renewal'?GicRenewals.openNotice(item):item.type==='signature-correction'?openCorrection(item):item.type==='audit-assignment'?GicAssignmentNotifications.open(item):item.type==='audit-plan-rejected'?openPlanItem(item,true):openItem(item)};
window.addEventListener('gic-leave-change',refresh);window.addEventListener('gic-permissions-change',refresh);window.addEventListener('gic-account-ready',refresh);window.refreshNotifications=refresh;window.addEventListener('gic-sign-change',refresh);refresh();if(location.hash==='#notifications')showPage('แจ้งเตือน');
})();
