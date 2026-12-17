(()=>{
const $=id=>document.getElementById(id),status=$('review-status'),id=new URLSearchParams(location.search).get('id');let database,record,dirty=false,saving=false,documentDate;
new MutationObserver(()=>{$('bottom-status').textContent=status.textContent;}).observe(status,{childList:true,characterData:true,subtree:true});
const fields=[...document.querySelectorAll('[data-field]')];
async function openDb(){return GicCloud.database();}
function fetchRecord(){return new Promise((resolve,reject)=>{const q=database.transaction('requests').objectStore('requests').get(id);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
function collect(){const values={};fields.forEach(f=>{if(['reviewInternalAuditors','reviewExternalAuditors','reviewManday'].includes(f.dataset.field)&&!f.checked&&!(f.dataset.field in (record?.review?.values||{})))return;if(f.type==='radio'){if(f.checked)values[f.dataset.field]=f.value;}else values[f.dataset.field]=f.type==='checkbox'?f.checked:f.value;});return values;}
function fit(f){if(f.tagName!=='TEXTAREA')return;const overflowing=f.scrollHeight>f.clientHeight+2;f.classList.toggle('has-overflow',overflowing);}
function overflow(){return fields.some(f=>f.tagName==='TEXTAREA'&&f.scrollHeight>f.clientHeight+2);}
function applyValues(values){fields.forEach(f=>{const value=values[f.dataset.field];if(f.type==='checkbox')f.checked=!!value;else if(f.type==='radio')f.checked=value===f.value;else f.value=value??'';fit(f);});}
const reviewer='ผู้ตรวจสอบคำขอ',verifier='ผู้ทวนสอบคำขอ';
const negative=values=>!!(values.f141||values.f146);
const locked=r=>!!(r?.requestCancellation||r?.workflowStatus==='rejected'&&negative(r.review?.values||{}));
function saveReview(r,values,explicit,signVerifier){
 if(locked(r))throw Error('คำขอนี้เป็น Cancel Job แล้ว กรุณาเปิดเอกสารใหม่');
 const old=r.review,actor=GicSigning.user(),version=GicSigning.version(old);
 if(version!==GicSigning.version(record.review))throw Error('เอกสารถูกแก้ไขจากแท็บอื่น กรุณาเปิดใหม่ก่อนบันทึก');
 for(const [keys,owner] of [[['f140','f141','f142','f143','f144'],'น้ำแข็ง'],[['f145','f146','f147'],'หนู']]){
  if(!GicSigning.isTestAdmin()&&actor!==owner&&keys.some(k=>(old?.values?.[k]??(typeof values[k]==='boolean'?false:''))!==values[k]))throw Error('เฉพาะ '+owner+' เท่านั้นที่แก้ผลการตรวจส่วนนี้ได้');
 }
 if((values.f145||values.f146)&&!values.f140)throw Error('ต้องให้น้ำแข็งรับคำขอก่อน');
 const changedFields=Object.keys({...old?.values,...values}).filter(k=>{
  const blank=typeof values[k]==='boolean'||typeof old?.values?.[k]==='boolean'?false:'';
  return (old?.values?.[k]??blank)!==(values[k]??blank);
 });
 const changed=changedFields.length>0;
 const revision=version+(changed?1:0),now=new Date().toISOString();
 const finalOnly=changed&&changedFields.every(k=>['f145','f146','f147'].includes(k));
 const signRequests=Object.fromEntries(Object.entries(old?.signRequests||{}).map(([role,n])=>{
  if(!changed)return [role,n];
  if(finalOnly&&role===reviewer&&n.status==='accepted'&&n.revision===version)return [role,{...n,revision}];
  return [role,{...n,status:'superseded',signature:null,read:true}];
 }));
 const review={...old,values,documentDate,revision,signRequests,updatedAt:now};
 // Saving or printing an unchanged form must not restart the register's seven days.
 if(!values.f145||negative(values)){
  delete review.approvedAt;
  delete review.approvedRevision;
 }else if(!old?.values?.f145){
  review.approvedAt=now;
  review.approvedRevision=revision;
 }else if(old.approvedRevision==null&&!old.signRequests?.[verifier]){
  review.approvedAt=old.approvedAt||old.updatedAt;
  review.approvedRevision=version;
 }
 if(signVerifier || (values.f145 && !old?.values?.f145)) {
  if(!values.f145 || negative(values))throw Error('กรุณาตรวจสอบผลการทวนสอบ');
  return GicSigning.signOwn({...r,review},verifier,old?.signRequests?.[verifier]);
 }
 if(!negative(values))return {...r,review};
 if(!explicit)throw Error('กรุณากดบันทึกเพื่อยืนยันการยกเลิกคำขอ');
 const role=values.f141?reviewer:verifier,owner=GicSigning.recipientForRole(role);
 if(owner!==actor)throw Error('เฉพาะ '+owner+' เท่านั้นที่ลงนามยกเลิกคำขอนี้ได้');
 const reason=values.f141?String(values.f143||'').trim():'ทวนสอบไม่ถูกต้อง';
 if(values.f141&&!reason&&(values.f142||!values.f144))throw Error('กรุณาระบุเหตุผลที่ไม่รับคำขอ หรือเลือกเอกสารไม่ครบถ้วน');
 if(values.f146&&!String(values.f147||'').trim())throw Error('กรุณาระบุวันที่แจ้งยกเลิกคำขอ');
 const signature=GicSigning.profileFor()?.image;
 if(!signature)throw Error('กรุณาเพิ่มลายเซ็นของ '+actor+' ใน Setting ก่อนบันทึกการยกเลิก');
 const user=GicAccounts.current();
 signRequests[role]={id:crypto.randomUUID(),role,recipient:actor,signer:actor,actedBy:user.username,
  status:'signed-cancellation',signature,read:true,revision,createdAt:now,decidedAt:now};
 return {...GicRequestStatus.cancelledRecord(r,user,now),review,workflowStatus:'rejected',
  rejectedBy:actor,rejectedAt:now,rejectionReason:reason||'เอกสารไม่ครบถ้วน'};
}
async function save(explicit=false,signVerifier=false){
 if(saving||!record)return false;
 if(locked(record))return !dirty;
 saving=true;renderSignatures();
 try{
  const values=collect();
  record=await GicSigning.update(id,r=>saveReview(r,values,explicit,signVerifier));
  dirty=false;
  status.textContent=locked(record)?'คำขอ '+id+' • ลงลายเซ็นและบันทึกเป็น Cancel Job แล้ว':'บันทึกแบบตรวจสอบคำขอ '+id+' เรียบร้อยแล้ว';
  return true;
 }catch(e){status.textContent=e.message;return false;}
 finally{saving=false;renderSignatures();}
}
function preparePrint(){document.documentElement.classList.add('review-print-layout');fields.forEach(fit);}
function finishPrint(){fields.forEach(fit);}
window.addEventListener('beforeprint',preparePrint);window.addEventListener('afterprint',finishPrint);
matchMedia('(max-width:650px)').addEventListener('change',()=>fields.forEach(fit));
async function print(asPdf=false){if(!record||saving)return;const mobile=matchMedia('(max-width:650px)').matches;if(mobile)preparePrint();try{if(await save()){if(overflow()){status.textContent='มีข้อความเกินช่องที่ทำเครื่องหมายสีแดง กรุณาย่อข้อความก่อนพิมพ์';return;}if(document.fonts)await document.fonts.ready;if(asPdf){status.textContent='บันทึกข้อมูลแล้ว • เลือก Save as PDF / บันทึกเป็น PDF ในช่องปลายทาง แล้วกดบันทึก';const title=document.title;document.title='ใบรายการตรวจสอบคำขอ-'+id;try{window.GicDocumentLayout?.paginateAll();window.print();}finally{document.title=title;}}else {window.GicDocumentLayout?.paginateAll();window.print();}}}finally{if(mobile)finishPrint();}}
$('back-to-requests').onclick=()=>{location.href=document.querySelector('.toolbar a').href;};
$('save-review').onclick=()=>save(true);$('save-bottom').onclick=()=>save(true);$('pdf-bottom').onclick=()=>print(true);
for(const [key,opposite] of [['f140','f141'],['f141','f140'],['f145','f146'],['f146','f145']]){
 const field=document.querySelector('[data-field="'+key+'"]');field.addEventListener('input',()=>{if(field.checked)document.querySelector('[data-field="'+opposite+'"]').checked=false;});
 field.addEventListener('change',async()=>{if(!record||locked(record))return;dirty=true;if(negative(collect())){status.textContent='กรอกเหตุผลหรือวันที่ แล้วกดบันทึกเพื่อลงลายเซ็นและยกเลิกคำขอ';renderSignatures();return;}const signing=key==='f145' && field.checked;
 const saved=await save(false,signing);
 if(signing && !saved){
  field.checked=!!record.review?.values?.f145;
  document.querySelector('[data-field="f146"]').checked=!!record.review?.values?.f146;
 }
 renderSignatures();});
}
fields.forEach(f=>f.addEventListener('input',()=>{dirty=true;fit(f);renderSignatures();status.textContent=overflow()?'ข้อความเกินพื้นที่หน้า กรุณาย่อข้อความก่อนพิมพ์':'มีการแก้ไขที่ยังไม่ได้บันทึก';}));
let signatureRole='';
function signerFullName(signer){
 const value=String(signer||'').trim();
 const role=value.toLowerCase()==='admin'?'หนู':value;
 if(!['หนู','น้ำแข็ง'].includes(role))return '';
 return window.GicAuditPeople?.names.find(auditName=>window.GicSigningIdentity.name({auditName})===role)||'';
}
function renderSignatures(){
 const values=collect(),closed=locked(record),rejected=closed||negative(values),actor=GicSigning.user();
 $('save-review').disabled=$('save-bottom').disabled=saving||closed;
 if(closed)for(const field of fields)field.disabled=true;
 for(const key of ['f140','f141','f142','f143','f144'])document.querySelector('[data-field="'+key+'"]').disabled=saving||closed||(!GicSigning.isTestAdmin()&&actor!=='น้ำแข็ง');
 for(const key of ['f145','f146','f147'])document.querySelector('[data-field="'+key+'"]').disabled=saving||closed||!values.f140||(!GicSigning.isTestAdmin()&&actor!=='หนู');
document.querySelectorAll('.signature').forEach(box=>{const role=box.querySelector('.check-sign').dataset.role,item=record?.review?.signRequests?.[role],line=box.querySelector('.signature-line span'),name=box.querySelector('.signature-line + p'),date=box.querySelector('[data-date]'),note=box.querySelector('small');line.replaceChildren();const accepted=!dirty&&(item?.status==='accepted'||item?.status==='signed-cancellation')&&item.revision===GicSigning.version(record.review);box.dataset.accepted=String(accepted);box.querySelector('.check-sign').hidden=accepted||(item?.status==='pending'&&item.revision===GicSigning.version(record.review))||rejected||(role==='ผู้ทวนสอบคำขอ'&&!values.f140);note.hidden=accepted;if(accepted){const img=document.createElement('img');img.className='approved-signature';img.alt=signerFullName(item.signer)?'ลายเซ็น '+signerFullName(item.signer):'ลายเซ็นผู้ลงนาม';img.src=item.signature;line.append(img);name.textContent='( '+(signerFullName(item.signer)||'............................................................')+' )';date.textContent=new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(item.decidedAt));note.textContent='';}else{line.textContent='............................................................';name.textContent='( ............................................................ )';date.textContent=new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(documentDate));note.textContent=rejected?'คำขอไม่ผ่าน':role==='ผู้ทวนสอบคำขอ'&&!values.f140?'รอน้ำแข็งตรวจคุณสมบัติผู้ยื่นคำขอ':dirty?'มีการแก้ไข • ต้องบันทึกและขอลายเซ็นใหม่':item?.status==='pending'?'รอ '+item.recipient:item?.status==='rejected'?'ไม่รับ • '+item.recipient:item?.status==='superseded'?'เอกสารถูกแก้ไข • ต้องส่ง Check ใหม่':'ยังไม่ได้ลงนาม';}});}
document.querySelectorAll('.check-sign').forEach(b=>b.onclick=async()=>{if(saving||!record)return;if(!(await save()))return;signatureRole=b.dataset.role;try{GicSigning.assertStage(record,signatureRole);if(GicSigning.isTestAdmin()||GicSigning.user()===GicSigning.recipientForRole(signatureRole)){record=await GicSigning.signSelf(id,signatureRole,GicSigning.version(record.review));applyValues(record.review?.values||{});renderSignatures();status.textContent='ลงชื่อและลายเซ็นเรียบร้อยแล้ว';return;}}catch(e){status.textContent=e.message;return;}$('sign-role').textContent=signatureRole;const recipient=GicSigning.recipientForRole(signatureRole);$('signature-recipient').replaceChildren(new Option(recipient,recipient));$('signature-recipient').disabled=true;$('send-sign-message').textContent='';$('signature-dialog').showModal();});$('close-sign').onclick=()=>$('signature-dialog').close();
$('send-sign').onclick=async()=>{const recipient=GicSigning.recipientForRole(signatureRole);if(!recipient){$('send-sign-message').textContent='กรุณาเลือกผู้รับผิดชอบ';return;}$('send-sign').disabled=true;try{record=await GicSigning.send(id,signatureRole,recipient,GicSigning.version(record.review));renderSignatures();$('signature-dialog').close();status.textContent='ส่ง Check ถึง '+recipient+' แล้ว • ดูได้ที่เมนูแจ้งเตือนของผู้ใช้งานนี้';}catch(e){$('send-sign-message').textContent=e.message;}finally{$('send-sign').disabled=false;}};
window.addEventListener('gic-sign-change',async()=>{if(!record||saving)return;try{const fresh=await fetchRecord();if(!fresh)return;if(locked(fresh)||!dirty&&GicSigning.version(fresh.review)===GicSigning.version(record.review)){if(locked(fresh)){dirty=false;status.textContent='คำขอ '+id+' • Cancel Job';}record=fresh;applyValues(record.review?.values||{});renderSignatures();}}catch(e){status.textContent=e.message;}});

window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel('gic-data-reset');channel.onmessage=e=>{if(e.data==='reset'){dirty=false;location.replace('dashboard.html');}};}
(async()=>{try{if(!/^(?:27\d{4}|\d{2}(?:0[1-9]|1[0-2])\d{3})$/.test(id||''))throw Error('กรุณาเปิดจากปุ่มตรวจสอบคำขอในทะเบียนคำขอ');database=await openDb();record=await fetchRecord();if(!record)throw Error('ไม่พบคำขอนี้ในเบราว์เซอร์ กรุณากลับไปบันทึกคำขอก่อน');document.querySelector('.toolbar a').href='dashboard.html?request='+encodeURIComponent(id)+'#requests';documentDate=record.review?.documentDate||new Date().toISOString();document.querySelectorAll('[data-request]').forEach(e=>e.textContent=record.id);document.querySelectorAll('[data-company]').forEach(e=>e.textContent=record.company);document.querySelectorAll('[data-date]').forEach(e=>e.textContent=new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(documentDate)));const values=record.review?.values||{};fields.forEach(f=>{const value=values[f.dataset.field];if(f.type==='checkbox')f.checked=!!value;else if(f.type==='radio')f.checked=value===f.value;else f.value=value||'';});if(!record.review){(record.standards||[record.standard]).slice(0,6).forEach((s,i)=>document.querySelector('[data-field="f'+(109+i*5)+'"]').value=s||'');dirty=true;}$('review-pages').hidden=false;if(document.fonts)await document.fonts.ready;fields.forEach(fit);renderSignatures();status.textContent='คำขอ '+id+(locked(record)?' • Cancel Job':' • เอกสาร A4 • กรุณาบันทึกเมื่อกรอกเสร็จ');if(location.hash==='#review-summary'){const summary=$('review-summary');summary.focus({preventScroll:true});summary.scrollIntoView({block:'start',behavior:'instant'});}}catch(e){status.textContent=e.message;$('save-review').disabled=true;$('save-bottom').disabled=true;$('pdf-bottom').disabled=true;}})();
})();
