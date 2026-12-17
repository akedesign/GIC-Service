(()=>{
 'use strict';
 const clock=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const mounted=new WeakMap();
 let saving=false;
 function node(tag,cls,text){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text)el.textContent=text;
  return el;
 }
 function canComplete(record,job,key){
  const p=window.GicPermissions,entry=p?.moduleForPage(window.auditPackEntry)||'pack';
  return job.status==='confirmed'&&!record.requestCancellation&&!job.delivery?.at&&
   !['report-inbox','status:schedule','audit-plan'].includes(window.auditPackEntry)&&
   p?.can(key==='report'?'reports':'pack','edit',record,job)&&(entry==='plan'||p.can(entry,'edit',record,job));
 }
 function previousFiles(record,job,slot,key){
  if(key==='report'||key==='matrix')return [job[key==='report'?'auditReport':'auditMatrix']?.uploadedPdf].filter(Boolean);
  return GicAuditEvidence.files(record,{slot,number:job.number},key);
 }
 function mount(host,record,job,slot,key,title){
  host.querySelector('.drive-step')?.remove();
  const card=node('section','drive-step'),copy=node('div','drive-step-info'),heading=node('h3','',title);
  card.dataset.driveStep=key;
  card.setAttribute('aria-label',title);
  const status=node('div','drive-step-status'),actions=node('div','drive-step-actions');
  status.setAttribute('role','status');
  copy.append(heading,status);
  const review=node('div','drive-step-review');
  if(key==='report')copy.append(review);
  card.append(copy,actions);
  host.prepend(card);
  const url=GicAuditChecklist.driveUrl(key==='report'&&job.driveReport?.url)||GicAuditChecklist.driveUrl(job.jobDriveUrl);
  if(url&&!(key==='checklist'&&GicAuditChecklist.driveUrl(job.auditChecklist?.driveUrl))){
   const link=node('a','drive-step-link','เปิด Google Drive ↗');
   link.href=url;link.target='_blank';link.rel='noopener noreferrer';actions.append(link);
  }
  const done=node('button','drive-step-confirm','ดำเนินการแล้ว');
  done.type='button';
  actions.append(done);
  for(const file of previousFiles(record,job,slot,key)){
   if(!file.blob||!GicCloud.isFile(file.blob))continue;
   const view=node('button','drive-step-legacy','ดู PDF เดิม · '+file.name);
   view.type='button';view.onclick=()=>GicAuditReport.viewCorrection(file,'เอกสารเดิม · '+title);
   copy.append(view);
  }
  function sync(latest,current){
   const stamp=current.driveSteps?.[key],editable=canComplete(latest,current,key);
   if(key==='report'){
    const state=current.driveReport?.status||current.auditReport?.review?.status;
    const label={pending:'รออนุมัติ',rejected:'ส่งกลับให้แก้ไข',approved:'อนุมัติแล้ว'}[state];
    review.textContent=label?'การพิจารณารายงาน · '+label:stamp?'ขั้นตอนถัดไป · ส่งลิงก์ให้ผู้ทบทวนในหน้ารายงานการตรวจประเมิน':'';
   }
   done.disabled=!!stamp||!editable;
   card.classList.toggle('is-complete',!!stamp);
   if(stamp){
    const time=node('time','',clock.format(new Date(stamp.at))+' น.');
    time.dateTime=stamp.at;
    status.replaceChildren('เสร็จเมื่อ ',time,' · '+stamp.by);
   }else{
    status.textContent=editable?'กดยืนยันหลังจากอัปโหลดเอกสารไปยัง Google Drive ของงานนี้แล้ว':'ยังไม่ได้ยืนยัน';
   }
  }
  mounted.set(card,sync);
  sync(record,job);
  done.onclick=async()=>{
   if(done.disabled||!canComplete(record,job,key))return;
   if(saving){status.textContent='กำลังบันทึกหัวข้อก่อนหน้า กรุณากดอีกครั้งเมื่อบันทึกเสร็จ';return;}
   saving=true;done.disabled=true;card.setAttribute('aria-busy','true');
   status.textContent='กำลังบันทึก…';
   try{
    const result=await GicSigning.update(record.id,r=>GicAuditWorkflow.completeDriveStep(r,slot,job.number,key,GicAccounts.current()));
    if(!card.isConnected)return;
    const saved=result.auditJobs[slot];
    sync(result,saved);
    GicPackProgress.render(result,saved,slot);
   }catch(e){
    if(!card.classList.contains('is-complete')){
     status.textContent=e.message||'บันทึกไม่สำเร็จ กรุณาลองใหม่';
     done.disabled=false;
    }
   }finally{saving=false;card.removeAttribute('aria-busy');}
  };
 }
 function refresh(record,job){
  if(saving)return;
  for(const card of document.querySelectorAll('#audit-pack-detail .drive-step'))mounted.get(card)?.(record,job);
 }
 window.GicDriveSteps={mount,refresh,canLeave:()=>!saving};
})();
