(()=>{
function create(file){
 const group=document.createElement('div');group.className='attachment-download-actions';
 const feedback=document.createElement('small');feedback.className='attachment-download-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const report=(text,error=false)=>{feedback.textContent=text;feedback.classList.toggle('is-error',error);};
 if(!(GicCloud.isFile(file))){report('ไม่พบเนื้อหาไฟล์ กรุณาอัปโหลดไฟล์นี้ใหม่',true);group.append(feedback);return {element:group,url:null};}
 const url=GicCloud.fileUrl(file),name=file.name||'attachment';
 const link=document.createElement('a');link.className='attachment-view';link.href=url;link.download=name;link.target='_blank';link.rel='noopener';link.textContent='ดาวน์โหลด';link.setAttribute('aria-label','ดาวน์โหลด '+name);
 link.addEventListener('click',()=>{report('ตรวจไฟล์ในรายการดาวน์โหลดของเบราว์เซอร์ (PC: Ctrl+J) หากไม่มีไฟล์ ให้ลอง “บันทึกเป็น…” หรือเปิดแอปในแท็บเบราว์เซอร์โดยตรง');});
 group.append(link);
 if(typeof window.showSaveFilePicker==='function'){
  const save=document.createElement('button');save.type='button';save.className='attachment-view';save.textContent='บันทึกเป็น…';save.setAttribute('aria-label','เลือกตำแหน่งบันทึก '+name);
  save.addEventListener('click',async()=>{
   if(save.disabled)return;save.disabled=true;let writable;
   try{
    const handle=await window.showSaveFilePicker({suggestedName:name,startIn:'downloads'});
    writable=await handle.createWritable();await writable.write(await GicCloud.fileBlob(file));await writable.close();writable=null;
    report('บันทึกไฟล์ '+handle.name+' เรียบร้อยแล้ว ในโฟลเดอร์ที่คุณเลือก');
   }catch(error){
    if(writable)try{await writable.abort();}catch(_){}
    if(error.name==='AbortError')report('ยกเลิกการบันทึกไฟล์');
    else if(error.name==='SecurityError'||error.name==='NotAllowedError')report('เบราว์เซอร์ไม่อนุญาตให้เลือกโฟลเดอร์จากหน้านี้ ลองปุ่มดาวน์โหลด หรือเปิดแอปในแท็บเบราว์เซอร์โดยตรง',true);
    else report('บันทึกไฟล์ไม่สำเร็จ กรุณาลองใหม่ หรือใช้ปุ่มดาวน์โหลด',true);
   }finally{save.disabled=false;}
  });group.append(save);
 }
 group.append(feedback);return {element:group,url};
}
window.GicAttachmentDownload={create};
})();
