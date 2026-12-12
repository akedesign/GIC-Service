(()=>{
 const states=new WeakMap();
 function addScheduleDownload(ui,file,title,number){
  const button=document.createElement('button');
  button.type='button';
  button.textContent='ดาวน์โหลด PDF';
  button.setAttribute('aria-label','ดาวน์โหลด PDF '+title);
  button.disabled=!file;
  ui.bar.append(button);
  button.onclick=async()=>{
   if(button.disabled)return;
   button.disabled=true;
   try{
    const blob=await GicCloud.fileBlob(file.blob);
    if(!(blob instanceof Blob)||!blob.size)throw Error('ไม่พบเนื้อหาไฟล์');
    if(!button.isConnected||window.auditPackEntry!=='status:schedule')return;
    const link=document.createElement('a');
    const url=URL.createObjectURL(blob);
    link.href=url;
    link.download=file.name||title+' '+number+'.pdf';
    document.body.append(link);
    try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
   }catch(error){
    ui.message.textContent='ดาวน์โหลด PDF ไม่สำเร็จ กรุณาลองอีกครั้ง • '+error.message;
   }finally{button.disabled=false;}
  };
 }
 function render(panel,record,job,slot,file,key){
  const inPack=window.auditPackEntry==='cert:audit-pack';
  const editable=inPack&&GicAuditWorkflow.preparationEditable(job);
  let state=states.get(job);
  if(!state){
   const files=new Set(['auditPlan','auditConfirmation'].filter(k=>GicAuditWorkflow.preparationFile(record,slot,k)));
   state={files,uploading:new Set(),submitting:false};
   states.set(job,state);
  }
  const ui=panel.render(record,job,slot,{file,readOnly:!editable,onUploadState(busy,saved){
   if(busy)state.uploading.add(key);else state.uploading.delete(key);
   if(saved)state.files.add(key);else state.files.delete(key);
   state.refresh?.();
  }});
  if(window.auditPackEntry==='status:schedule'){
   addScheduleDownload(ui,file,key==='auditPlan'?'Audit Plan':'ยืนยันการตรวจ',job.number);
  }
  if(key!=='auditConfirmation'||!inPack||GicAuditWorkflow.approved(job)||GicAuditWorkflow.started(job))return ui;
  const send=document.createElement('button');
  send.type='button';
  send.dataset.acSend='';
  send.dataset.gicAction='';
  send.textContent=editable?'ส่งตรวจ':'ส่งตรวจแล้ว';
  const permitted=()=>!window.GicPermissions||GicPermissions.can('pack','edit',record,job);
  state.refresh=()=>{
   send.disabled=!editable||!permitted()||state.files.size!==2||state.uploading.size>0||state.submitting;
   send.title=state.files.size!==2?'กรุณาอัปโหลด Audit Plan และยืนยันการตรวจให้ครบทั้งสองไฟล์':'';
  };
  state.refresh();
  ui.bar.append(send);
  send.onclick=async()=>{
   if(send.disabled)return;
   state.submitting=true;
   state.refresh();
   try{
    const target={slot:String(slot),number:job.number};
    await GicSigning.update(record.id,r=>GicAuditWorkflow.submit(r,target,new Date().toISOString(),GicAccounts.current().username));
    send.textContent='ส่งตรวจแล้ว';
    await window.refreshSubmittedRequests?.();
    showPage('audit-plan');
    window.GicWorkspace.scrollTo(0,0);
   }catch(error){
    ui.message.textContent=error.message;
    if(send.textContent!=='ส่งตรวจแล้ว'){state.submitting=false;state.refresh();}
   }
  };
  return ui;
 }
 window.GicPreparationPdf={render};
})();
