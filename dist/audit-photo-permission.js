(()=>{
 'use strict';
 let saving=false;
 function mount(host,record,job,slot,onSaved){
  host.querySelector('.photo-choice')?.remove();
  const group=document.createElement('fieldset');
  group.className='photo-choice';
  group.innerHTML='<legend>ภาพถ่ายของงานตรวจประเมิน</legend><label><input type="radio" name="audit-photo-choice" value="with"> มีภาพถ่าย</label><label><input type="radio" name="audit-photo-choice" value="without"> ไม่มีภาพถ่าย</label><span role="status"></span>';
  host.prepend(group);
  const options=[...group.querySelectorAll('input')],status=group.querySelector('[role="status"]');
  let choice=job.auditPhotoPermission?.photoChoice||'';
  function sync(){for(const input of options)input.checked=input.value===choice;onSaved(choice);}
  sync();
  group.onchange=async event=>{
   const value=event.target.value;
   if(saving||!options.includes(event.target)||value===choice)return;
   saving=true;group.disabled=true;status.textContent='';
   try{
    await GicSigning.update(record.id,current=>{
     const latest=current.auditJobs?.[slot];
     if(!latest||latest.status!=='confirmed'||latest.number!==job.number)throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
     const previous=latest.auditPhotoPermission||{};
     if((previous.photoChoice||'')!==choice&&previous.photoChoice!==value)throw Error('สถานะภาพถ่ายเปลี่ยนแล้ว กรุณาเปิดงานใหม่');
     return {...current,auditJobs:{...current.auditJobs,[slot]:{...latest,auditPhotoPermission:{...previous,photoChoice:value,updatedAt:new Date().toISOString()}}}};
    });
    choice=value;
   }catch(error){status.textContent=error.message;}
   finally{sync();saving=false;group.disabled=false;}
  };
 }
 window.GicAuditPhotoPermission={mount,canLeave:()=>!saving};
})();
