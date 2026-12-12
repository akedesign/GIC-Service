(()=>{
function read(record,target){const value=record.ncClosures?.[target.slot];return value?.number===target.number?value:null;}
function update(record,target,closed,now,by,file){
 const job=record.auditJobs?.[target.slot];
 if(record.requestCancellation||!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 const route=GicNCFlow.read(record,target);
 if(!GicNCFlow.needsFollowup({...job,ncRoute:route}))throw Error('งานนี้ไม่มีข้อบกพร่องที่ส่งมาติดตาม');
 const old=read(record,target);
 if((old?.updatedAt||null)!==(target.expected||null)||route.submittedAt!==target.submittedAt||
    job.auditMajorNC?.updatedAt!==target.documentVersion)throw Error('ข้อมูล NC เปลี่ยนแล้ว กรุณาเปิดงานใหม่');
 if(closed&&(!file?.id||!GicCloud.isFile(file.blob)||!file.size||!file.name))throw Error('กรุณาอัปโหลด PDF ฉบับแก้ไขก่อนปิด NC');
 if(!!old?.closed===closed&&(!closed||old.correctedPdf))return record;
 const next={
  number:target.number,closed,closedAt:closed?(old?.closedAt||now):null,by,updatedAt:now,
  correctedPdf:closed?file:old?.correctedPdf,
  history:[...(old?.history||[]),{closed,at:now,by,fileId:file?.id}]
 };
 return {...record,ncClosures:{...record.ncClosures,[target.slot]:next}};
}
function render(record,job,slot){const host=document.getElementById('pack-panel-10');host.replaceChildren();const title=document.createElement('h3');title.textContent='ติดตาม NC';const wrap=document.createElement('div');wrap.className='table-scroll';const table=document.createElement('table');table.className='confirmed-audit-table audit-pack-table nc-followup-table';table.innerHTML='<colgroup></colgroup><thead></thead><tbody></tbody>';const message=document.createElement('p');message.setAttribute('role','status');wrap.append(table);host.append(title,wrap,message);const target={slot:String(slot),number:job.number};
const entry={...job,requestId:record.id,slot:String(slot),_record:record,ncRoute:GicNCFlow.read(record,target)};
GicAuditStatus.renderFollowup(GicNCFlow.needsFollowup(entry)?[entry]:[],{table,tbody:table.querySelector('tbody'),onOpenJob:()=>document.getElementById('pack-tab-4').click(),appendClosure:row=>appendClosure(row,record,job,slot,message)});
}
function fileLink(file){
 const link=document.createElement('button');
 link.type='button';link.className='nc-closure-action nc-closure-view';
 link.textContent='ดูไฟล์ฉบับแก้ไข';link.title=file.name;
 link.onclick=()=>{
  const url=GicCloud.fileUrl(file.blob);
  window.open(url,'_blank','noopener');
  setTimeout(()=>URL.revokeObjectURL(url),300000);
 };
 return link;
}
function appendClosure(row,record,job,slot,message){
 const target={slot:String(slot),number:job.number,documentVersion:job.auditMajorNC?.updatedAt};
 target.submittedAt=GicNCFlow.read(record,target).submittedAt;
 let status=read(record,target),busy=false;
 const editable=GicPermissions.can('nc','edit',record,job);
 const cell=document.createElement('td'),label=document.createElement('label');
 const check=document.createElement('input'),stamp=document.createElement('div');
 const picker=document.createElement('input'),upload=document.createElement('button');
 const feedback=document.createElement('small');
 cell.className='nc-closure-cell';check.type='checkbox';check.checked=!!status?.closed;
 check.setAttribute('aria-label','ปิด NC '+job.number);label.append(check,'ปิด NC');
 stamp.className='nc-closed-stamp';
 picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;
 picker.setAttribute('aria-label','เอกสารแก้ไข NC '+job.number);
 upload.type='button';upload.className='nc-closure-action';upload.textContent='Upload PDF';
 upload.setAttribute('aria-label','Upload PDF ฉบับแก้ไข NC '+job.number);
 feedback.setAttribute('role','status');
 cell.append(label,stamp,upload,picker,feedback);row.append(cell);
 function paint(){
  const file=status?.closed&&status.correctedPdf;
  check.disabled=busy||!editable;
  stamp.hidden=!status?.closed;
  stamp.textContent=status?.closed?'✓ ปิด NC\n'+new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'}).format(new Date(status.closedAt)):'';
  upload.hidden=!editable||!check.checked||!!file;
  upload.disabled=picker.disabled=busy||upload.hidden;
  cell.querySelector('.nc-closure-view')?.remove();
  if(file)cell.append(fileLink(file));
 }
 async function save(file){
  if(busy||!editable)return;
  const actor=GicAccounts.current();
  busy=true;paint();feedback.textContent=file?'กำลังอัปโหลด…':'กำลังบันทึก…';
  try{
   if(file)await GicAuditUploadDocument.validateReadablePdf(file);
   const now=new Date().toISOString();
   const item=file?{id:crypto.randomUUID(),name:file.name,size:file.size,blob:new Blob([file],{type:'application/pdf'}),uploadedAt:now,by:actor.username}:null;
   const result=await GicSigning.update(record.id,r=>{
    if(GicAccounts.current()?.id!==actor.id)throw Error('บัญชีที่เข้าสู่ระบบเปลี่ยนแล้ว');
    GicPermissions.assert('nc','edit',r,r.auditJobs?.[slot]);
    return update(r,{...target,expected:status?.updatedAt||null},!!item,now,actor.username,item);
   });
   status=read(result,target);check.checked=!!status?.closed;
   feedback.textContent='';
   message.textContent=file?'ปิด NC แล้ว แจ้งรายงานการตรวจประเมินและทบทวนการตัดสินแล้ว':'ยกเลิกการปิด NC แล้ว';
   await window.refreshSubmittedRequests?.();
  }catch(error){
   if(!file)check.checked=!!status?.closed;
   feedback.textContent=error.name==='QuotaExceededError'?'พื้นที่จัดเก็บไม่เพียงพอ':error.message;
  }finally{busy=false;picker.value='';paint();}
 }
 check.onchange=()=>{
  feedback.textContent='';
  if(!check.checked&&status?.closed)return save(null);
  paint();
  if(check.checked)upload.focus();
 };
 upload.onclick=()=>picker.click();
 picker.onchange=()=>{if(check.checked&&picker.files[0])return save(picker.files[0]);};
 paint();
}
const api={read,update,render,appendClosure,fileLink};if(typeof window!=='undefined')window.GicNCFollowup=api;if(typeof module!=='undefined')module.exports=api;
})();
