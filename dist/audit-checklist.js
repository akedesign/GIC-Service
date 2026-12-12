(()=>{
 const host=document.getElementById('pack-panel-2');
 let dirty=false,busy=false;

 function driveUrl(value){
  try{
   const url=new URL(value);
   if(url.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(url.hostname)&&!url.username&&!url.password&&!url.port)return url.href;
  }catch{}
  return '';
 }

 function saveLink(record,slot,number,previous,url){
  const job=record.auditJobs?.[slot];
  if(job?.status!=='confirmed'||job.number!==number)throw Error('ไม่พบงานนี้ กรุณาเปิด Audit Job ใหม่');
  const checklist=job.auditChecklist||{},existing=checklist.driveUrl||'';
  if(existing===url)return record;
  if(existing!==previous)throw Error('ลิงก์ถูกแก้ไขจากหน้าอื่น กรุณาเปิดงานนี้ใหม่');
  return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,auditChecklist:{...checklist,driveUrl:url,updatedAt:new Date().toISOString()}}}};
 }

 function canLeave(){
  if(busy||dirty&&!confirm('ลิงก์ Google Drive ยังไม่ได้บันทึก ต้องการออกจากงานนี้หรือไม่?'))return false;
  dirty=false;return true;
 }

 function render(record,job,slot){
  let saved=job.auditChecklist?.driveUrl||'';
  const permissions=window.GicPermissions,entry=permissions?.moduleForPage(window.auditPackEntry)||'pack';
  const editable=!permissions||(permissions.can('pack','edit',record,job)&&(entry==='plan'||permissions.can(entry,'edit',record,job)));
  dirty=false;
  host.classList.add('audit-checklist-panel');
  host.innerHTML=`<section class="checklist-drive" aria-labelledby="checklist-drive-title">
   <h3 id="checklist-drive-title">Google Drive</h3>
   <div class="checklist-drive-actions" data-drive-view>
    <a class="checklist-drive-open" target="_blank" rel="noopener noreferrer">เปิด Google Drive <span aria-hidden="true">↗</span></a>
    <button type="button" data-drive-edit>แก้ไขลิงก์</button>
   </div>
   <form data-drive-form novalidate>
    <label class="evidence-sr-only" for="checklist-drive-url">ลิงก์ Google Drive สำหรับ Audit Check list</label>
    <input id="checklist-drive-url" type="url" inputmode="url" placeholder="วางลิงก์ Google Drive" autocomplete="off" aria-describedby="checklist-drive-status">
    <button type="submit">บันทึกลิงก์</button>
    <button type="button" data-drive-cancel>ยกเลิก</button>
   </form>
   <p role="status" id="checklist-drive-status"></p>
  </section>`;
  const form=host.querySelector('[data-drive-form]'),input=form.querySelector('input'),view=host.querySelector('[data-drive-view]');
  const link=view.querySelector('a'),edit=view.querySelector('button'),cancel=form.querySelector('[data-drive-cancel]'),status=host.querySelector('[role="status"]');

  function display(editing){
   const href=driveUrl(saved);
   if(href)link.href=href;else link.removeAttribute('href');
   view.hidden=editing||!href;form.hidden=!editable||!editing;edit.hidden=!editable;cancel.hidden=!href;
   input.value=saved;input.removeAttribute('aria-invalid');dirty=false;
   status.textContent=!editable&&!href?'ยังไม่มีลิงก์ Google Drive':'';
  }
  edit.onclick=()=>{display(true);input.focus();};
  cancel.onclick=()=>{display(false);edit.focus();};
  input.oninput=()=>{dirty=input.value.trim()!==saved;input.removeAttribute('aria-invalid');status.textContent='';};
  form.onsubmit=async event=>{
   event.preventDefault();
   if(busy||!editable)return;
   const value=input.value.trim(),url=driveUrl(value);
   if(!url&&(value||!saved)){
    status.textContent='กรุณาวางลิงก์ https://drive.google.com หรือ https://docs.google.com';
    input.setAttribute('aria-invalid','true');input.focus();return;
   }
   busy=true;
   for(const control of form.elements)control.disabled=true;
   try{
    await GicSigning.update(record.id,r=>saveLink(r,slot,job.number,saved,url));
    saved=url;display(!url);status.textContent=url?'บันทึกลิงก์แล้ว':'ลบลิงก์แล้ว';
   }catch(error){status.textContent=error.message;}
   finally{busy=false;for(const control of form.elements)control.disabled=false;}
   if(!view.hidden)link.focus();else input.focus();
  };
  display(!driveUrl(saved));
 }
 window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
 window.GicAuditChecklist={render,canLeave,driveUrl};
})();
