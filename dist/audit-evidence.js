(()=>{
 const sections=[['confirmation',1,'ยืนยันการตรวจ'],['checklist',2,'Audit Check list'],['attendance',3,'ลงชื่อผู้เข้าร่วมประชุม'],['data-confirmation',5,'ยืนยันข้อมูล'],['impartiality',8,'ส่วนได้ส่วนเสีย'],['photo-permission',9,'ขอถ่ายภาพ']];
 const pdfLimit=Object.freeze({bytes:100_000_000,label:'100 MB'});
 async function validate(file){if(!file||!file.size)throw Error('กรุณาเลือกไฟล์ PDF');if(file.size>pdfLimit.bytes)throw Error('ไฟล์ PDF ต้องไม่เกิน '+pdfLimit.label);if(!/\.pdf$/i.test(file.name))throw Error('รองรับไฟล์ PDF เท่านั้น');const header=await file.slice(0,1024).text();if(!header.includes('%PDF-'))throw Error('ไฟล์นี้ไม่ใช่ PDF ที่ถูกต้อง');}
 function files(record,target,key){const saved=record.auditEvidence?.[target.slot];return saved?.number===target.number?saved.documents?.[key]||[]:[];}
 function append(record,target,key,file){const job=record.auditJobs?.[target.slot];if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');if(key==='photo-permission')throw Error('กรุณาจัดเก็บเอกสารใน Google Drive แล้วกดดำเนินการแล้ว');if(key!=='nc'&&!sections.some(s=>s[0]===key))throw Error('หัวข้อเอกสารไม่ถูกต้อง');const previous=record.auditEvidence?.[target.slot];const saved=previous?.number===target.number?previous:{number:target.number,documents:{}};const entries=files(record,target,key);if(entries.some(f=>f.id===file.id))return record;return {...record,auditEvidence:{...record.auditEvidence,[target.slot]:{...saved,documents:{...saved.documents,[key]:[...entries,file]}}}};}
 function removeFile(record,target,key,id){
  const job=record.auditJobs?.[target.slot];if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
  if(!sections.some(s=>s[0]===key)||key==='impartiality')throw Error('หัวข้อเอกสารไม่ถูกต้อง');
  const entries=files(record,target,key);if(!entries.some(f=>f.id===id))return record;
  const saved=record.auditEvidence[target.slot];return {...record,auditEvidence:{...record.auditEvidence,[target.slot]:{...saved,documents:{...saved.documents,[key]:entries.filter(f=>f.id!==id)}}}};
 }
 function deleteControl({name,onDelete,onDone,onError,warning=''}){
  const group=element('div',undefined,'evidence-delete'),trigger=element('button',undefined,'evidence-trash'),choices=element('div',undefined,'evidence-delete-choices'),yes=element('button',undefined,'evidence-delete-yes'),no=element('button',undefined,'evidence-delete-no');
  const svg=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
  const check=svg('<path class="evidence-check-path" d="m5 12 4 4L19 6"/>');
  trigger.innerHTML=svg('<g class="evidence-trash-lid"><path d="M4 6h16M9 6V3h6v3"/></g><path d="m6 9 1 12h10l1-12M10 10v7M14 10v7"/>');yes.innerHTML=check;no.innerHTML=svg('<path d="m7 7 10 10M17 7 7 17"/>');
  for(const [button,label] of [[trigger,'ลบ '+name],[yes,'ลบไฟล์ ยืนยัน '+name],[no,'ยกเลิกการลบ '+name]]){button.type='button';button.title=label;button.setAttribute('aria-label',label);button.append(element('span',label,'evidence-sr-only'));}
  trigger.setAttribute('aria-expanded','false');choices.hidden=true;choices.append(yes,no);group.append(trigger,choices);group.setAttribute('role','group');group.setAttribute('aria-label','ลบไฟล์ '+name);
  let busy=false;const reset=()=>{if(busy)return;group.classList.remove('is-confirming');choices.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();group.querySelector('.evidence-delete-warning')?.remove();};
  trigger.onclick=()=>{if(busy)return;if(!choices.hidden){reset();return;}group.classList.add('is-confirming');choices.hidden=false;trigger.setAttribute('aria-expanded','true');if(warning){const note=element('span',warning,'evidence-delete-warning');note.setAttribute('role','status');group.append(note);}yes.focus();};no.onclick=reset;
  group.onkeydown=e=>{if(e.key==='Escape'&&!choices.hidden){e.preventDefault();reset();}};
  yes.onclick=async()=>{if(busy)return;busy=true;trigger.disabled=yes.disabled=no.disabled=true;group.setAttribute('aria-busy','true');try{const result=await onDelete();if(result===false)return;group.classList.remove('is-confirming');group.classList.add('is-deleted');choices.hidden=true;group.querySelector('.evidence-delete-warning')?.remove();trigger.innerHTML=check;trigger.setAttribute('aria-label','ลบไฟล์แล้ว');await new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:500));onDone?.(result);}catch(error){onError?.(error);}finally{busy=false;group.removeAttribute('aria-busy');trigger.disabled=yes.disabled=no.disabled=false;}};
  return group;
 }
 function element(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
 function mount(record,job,slot){
 const target={slot:String(slot),number:job.number};
 for(const [key,panel,title] of sections){
  if(key==='confirmation')continue;
  if(key==='impartiality'){GicImpartialityRegister.mount(record,job,slot);continue;}
  const host=document.getElementById('pack-panel-'+panel);
  if(key!=='data-confirmation'){
   GicDriveSteps.mount(host,record,job,slot,key,title);
   continue;
  }
  host.querySelector('.audit-evidence')?.remove();const box=element('section',undefined,'audit-evidence'),bar=element('div',undefined,'audit-evidence-heading'),label=element('strong','หลักฐานเอกสารที่ลูกค้าเซ็น'),upload=element('button','Upload PDF'),picker=element('input'),list=element('div',undefined,'audit-evidence-list'),message=element('p');picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;picker.setAttribute('aria-label','อัปโหลด PDF '+title);upload.type='button';upload.setAttribute('aria-label','Upload PDF '+title);message.setAttribute('role','status');bar.append(label,upload);box.append(bar,element('small','PDF ไม่เกิน '+pdfLimit.label+' ต่อไฟล์ • เก็บในฐานข้อมูลกลาง'),picker,list,message);host.prepend(box);
 function render(items){list.replaceChildren();for(const item of items){const row=element('div',undefined,'audit-evidence-file'),details=element('div'),view=element('button','View');details.append(element('strong',item.name),element('small',Math.ceil(item.size/1024)+' KB • '+new Intl.DateTimeFormat('th-TH',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(item.uploadedAt))+' • '+item.by));view.type='button';view.setAttribute('aria-label','View '+item.name);view.onclick=()=>{if(!(GicCloud.isFile(item.blob))){message.textContent='ไม่พบไฟล์ PDF กรุณาอัปโหลดอีกครั้ง';return;}const url=GicCloud.fileUrl(item.blob);window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),300000);};const actions=element('div',undefined,'evidence-file-actions'),remove=deleteControl({name:item.name,onDelete:async()=>{if(uploading)return false;uploading=true;upload.disabled=true;message.textContent='กำลังลบ PDF…';try{return await GicSigning.update(record.id,r=>removeFile(r,target,key,item.id));}finally{uploading=false;upload.disabled=false;}},onDone:result=>{render(files(result,target,key));message.textContent='ลบไฟล์ PDF แล้ว';upload.focus();},onError:error=>{message.textContent='ลบไม่สำเร็จ: '+error.message;}});actions.append(view,remove);row.append(details,actions);list.append(row);}}
 render(files(record,target,key));upload.onclick=()=>picker.click();let uploading=false;
 const motion=GicPdfUploadMotion.attach(upload,picker,message);picker.onchange=async event=>{if(uploading)return;const file=event?.droppedFiles?.[0]||picker.files?.[0];if(!file)return;uploading=true;upload.disabled=true;motion.begin(file);message.textContent='กำลังบันทึก PDF…';try{await validate(file);const item={id:crypto.randomUUID(),name:file.name,size:file.size,blob:new Blob([file],{type:'application/pdf'}),uploadedAt:new Date().toISOString(),by:window.GicAccounts?.current()?.username||'ผู้ใช้งาน'};const result=await GicSigning.update(record.id,r=>append(r,target,key,item));render(files(result,target,key));await motion.success();message.textContent='บันทึก PDF แล้ว • กด View เพื่อเปิดดู';}catch(error){motion.error();message.textContent='อัปโหลดไม่สำเร็จ: '+(error.name==='QuotaExceededError'?'พื้นที่จัดเก็บในเบราว์เซอร์ไม่เพียงพอ':error.message);}finally{uploading=false;upload.disabled=false;picker.value='';}};
 }
 }
 const api={pdfLimit,validate,files,append,removeFile,deleteControl,mount};if(typeof window!=='undefined')window.GicAuditEvidence=api;if(typeof module!=='undefined')module.exports=api;
})();
