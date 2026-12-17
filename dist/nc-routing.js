(()=>{
const labels={'status:nc-followup':'ติดตาม NC','status:corrections':'แก้ไขข้อบกพร่อง','status:audit-report':'รายงานการตรวจประเมิน','status:report-review':'ทบทวนรายงาน','status:certificates':'ออกใบรับรอง/หนังสือ'};
const read=(record,target)=>record.ncRouting?.[target.slot]?.number===target.number?record.ncRouting[target.slot]:{};
function reports(job){const doc=job.auditMajorNC;if(!doc?.updatedAt)throw Error('กรุณาบันทึกรายงานข้อบกพร่องก่อนส่ง');if(doc.reportMode==='none')return [];const rows=doc.reports?.length?doc.reports:[{fields:doc.fields||{}}];if(!doc.reportMode&&rows[0]?.fields?.severity==='none')return [];if(rows.some(r=>!['major','minor'].includes(r.fields?.severity)))throw Error('กรุณาเลือกระดับข้อบกพร่องให้ครบทุกฉบับ');return rows;}
function missingReportFiles(record,target,doc){
 const evidence=record.auditEvidence?.[target.slot];
 const files=evidence?.number===target.number?evidence.documents?.nc||[]:[];
 const kinds=new Set(files.filter(file=>GicCloud.isFile(file.blob)).map(file=>GicJobFilesModel.ncDocumentKind(file,doc)));
 const required=doc.ofi?['none','opportunity']:['none'];
 return required.filter(kind=>!kinds.has(kind)).map(kind=>GicJobFilesModel.ncTitles[kind]+'.pdf');
}
function send(record,target,kind,now=new Date().toISOString(),by=''){
 const job=record.auditJobs?.[target.slot];if(!job||job.status!=='confirmed'||job.number!==target.number)throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 if(target.document!==JSON.stringify(job.auditMajorNC||{}))throw Error('เอกสารถูกแก้ไข กรุณาเปิดงานใหม่ก่อนส่ง');
 const rows=reports(job),old=read(record,target);if(kind==='initial'&&old.submittedAt)return record;if(kind==='corrected'&&old.correctedAt)return record;
 let next={...old,number:target.number};
 if(kind==='initial'){
  if(!rows.length){
   const missing=missingReportFiles(record,target,job.auditMajorNC);
   if(missing.length)throw Error('กรุณาแนบ '+missing.join(' และ ')+' ก่อนส่ง');
  }
  next={...next,submittedAt:now,submittedBy:by,outcome:rows.length?'findings':'none'};}
 else if(kind==='corrected'){
  if(!old.submittedAt||old.outcome!=='findings'||!rows.length)throw Error('กรุณาส่งข้อบกพร่องไปติดตาม NC ก่อน');
  rows.forEach((row,i)=>{for(const [key,label] of [['nonconformity','รายละเอียดความไม่สอดคล้อง'],['cause','สาเหตุ'],['correction','การแก้ไข'],['prevention','การป้องกันการเกิดซ้ำ']])if(!String(row.fields?.[key]||'').trim())throw Error('กรุณากรอก'+label+' ในรายงานข้อที่ '+(i+1)+' และบันทึกก่อนส่ง');});
  const evidence=record.auditEvidence?.[target.slot];const files=evidence?.number===target.number?evidence.documents?.nc||[]:[];
  if(!files.some(f=>f.documentVersion===job.auditMajorNC.updatedAt&&GicCloud.isFile(f.blob)))throw Error('กรุณา Upload เอกสาร PDF หลังบันทึกรายงานฉบับล่าสุด');
  next={...next,correctedAt:now,correctedBy:by};
 }else throw Error('ขั้นตอนไม่ถูกต้อง');
 return {...record,ncRouting:{...record.ncRouting,[target.slot]:next}};
}
function removeFile(record,target,id){
 const job=record.auditJobs?.[target.slot];if(!job||job.status!=='confirmed'||job.number!==target.number)throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
 const evidence=record.auditEvidence?.[target.slot];if(evidence?.number!==target.number)return record;
 const files=evidence.documents?.nc||[];if(!files.some(f=>f.id===id))return record;
 return {...record,auditEvidence:{...record.auditEvidence,[target.slot]:{...evidence,documents:{...evidence.documents,nc:files.filter(f=>f.id!==id)}}}};
}
function hasNoFindings(job){
 const doc=job.auditMajorNC;
 if(doc?.reportMode)return doc.reportMode==='none';
 const severity=doc?.reports?.[0]?.fields?.severity||doc?.fields?.severity;
 return (severity||job.ncRoute?.outcome)==='none';
}
function needsFollowup(job){
 return !!job.ncRoute?.submittedAt&&job.ncRoute.outcome==='findings'&&!hasNoFindings(job);
}
function readyForDecision(job){
 if(!job.ncRoute?.submittedAt)return false;
 if(hasNoFindings(job))return true;
 const closure=job._record?.ncClosures?.[job.slot];
 return needsFollowup(job)&&closure?.number===job.number&&closure.closed&&!!closure.correctedPdf?.id;
}
function inReportQueue(job){return !!job.ncRoute?.correctedAt||readyForDecision(job);}
// The latest Drive submission supersedes PDF reviews. Completing the Drive task
// only confirms the upload, and cannot stand in for an approval.
function reportApprovalKey(job){
 const pdf=job.auditReport,review=job.driveReport||pdf?.review||job.documentReviews?.report;
 if(review?.status!=='approved')return '';
 if(!job.driveReport&&pdf?.review&&(!review.fileId||review.fileId!==pdf.uploadedPdf?.id))return '';
 const source=job.driveReport?'drive':pdf?.review?'pdf':'legacy';
 return JSON.stringify([job.number,source,review.round,review.fileId,review.approvedAt||review.at||review.updatedAt,review.events?.at(-1)?.id]);
}
function reportCompletion(job){
 const stamp=job.reportCompletion;
 return stamp?.printed===true&&stamp.managerSigned===true&&stamp.approvalKey&&
  stamp.approvalKey===reportApprovalKey(job)&&Number.isFinite(Date.parse(stamp.at))?stamp:null;
}
// A record of the printed certificate, never a digital signature on behalf of the Manager.
function finishReport(record,slot,confirmation,at=new Date().toISOString()){
 const job=record.auditJobs?.[slot],actor=window.GicAccounts.current();
 if(!job?.number||job.status!=='confirmed'||record.requestCancellation||
    !confirmation?.approvalKey||confirmation.approvalKey!==reportApprovalKey(job)||
    !inReportQueue({...job,slot,_record:record,ncRoute:read(record,{slot,number:job.number})}))
  throw Error('รายงานเปลี่ยนแปลงหรือยังไม่ผ่านการอนุมัติ กรุณาเปิดรายการใหม่');
 if(!window.GicPermissions.canFinishReport(record,job))throw Error('ไม่มีสิทธิ์บันทึกสถานะใบรับรอง');
 if(reportCompletion(job))throw Error('มีการบันทึกเสร็จสิ้นแล้ว กรุณาเปิดรายการใหม่');
 if(confirmation.printed!==true||confirmation.managerSigned!==true)
  throw Error('กรุณายืนยันว่าพิมพ์ใบรับรองและ Manager ลงนามแล้ว');
 if(!actor?.id||!actor.username||typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)
  throw Error('ข้อมูลผู้บันทึกหรือเวลาไม่ถูกต้อง');
 const stamp={approvalKey:confirmation.approvalKey,printed:true,managerSigned:true,at,by:actor.username,actorId:actor.id};
 return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,reportCompletion:stamp}}};
}
function queues(jobs){
 const corrected=jobs.filter(j=>j.ncRoute?.correctedAt);
 return {
  followup:jobs.filter(needsFollowup),
  corrections:corrected,
  report:jobs.filter(inReportQueue),
  decisionReview:jobs.filter(readyForDecision),
  certificates:jobs.filter(j=>{
   // A Drive submission replaces the legacy report handoff for this job.
   if(j.driveReport)return j.driveReport.status==='approved'&&(readyForDecision(j)||j.ncRoute?.correctedAt);
   return j.ncRoute?.correctedAt||(j.ncRoute?.outcome==='none'&&j.ncRoute.submittedAt&&j.documentReviews?.report?.status==='approved');
  })
 };
}
function element(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}
function mount(record,job,slot){
 const host=document.getElementById('pack-panel-4');host.querySelector('.nc-attachments')?.remove();const target={slot:String(slot),number:job.number,document:JSON.stringify(job.auditMajorNC||{})};
 const box=element('section');box.className='audit-evidence nc-attachments';const bar=element('div');bar.className='audit-evidence-heading';const initial=element('button','ส่งข้อบกพร่อง'),upload=element('button','Upload PDF'),final=element('button','ส่งรายงานข้อบกพร่อง'),input=element('input'),list=element('div'),message=element('p');
 initial.className='nc-send-findings';
 for(const b of [initial,upload,final])b.type='button';input.type='file';input.accept='.pdf,application/pdf';input.hidden=true;input.setAttribute('aria-label','Upload เอกสารรายงานข้อบกพร่อง');message.setAttribute('role','status');list.className='audit-evidence-list';const routing=element('div');routing.className='nc-routing';routing.append(initial,final);routing.hidden=!['none','opportunity','findings'].includes(host.dataset.ncMode);
 bar.append(element('strong','เอกสารแนบรายงานข้อบกพร่อง'),upload);box.append(bar,element('small','PDF ไม่เกิน '+GicAuditEvidence.pdfLimit.label+' ต่อไฟล์'),input,list,message,routing);host.querySelector('.nc-form').before(box);let busy=false;
 const state=read(record,target),files=window.GicAuditEvidence.files(record,target,'nc');
 initial.disabled=!!state.submittedAt;initial.textContent=state.submittedAt?'ส่งข้อบกพร่องแล้ว':'ส่งข้อบกพร่อง';final.hidden=!(state.outcome==='findings'&&files.length);final.disabled=!!state.correctedAt;final.textContent=state.correctedAt?'ส่งรายงานข้อบกพร่องแล้ว':'ส่งรายงานข้อบกพร่อง';
 if(state.correctedAt)message.textContent='ส่งไปแก้ไขข้อบกพร่อง • รายงานการตรวจประเมิน • ออกใบรับรอง/หนังสือแล้ว';else if(state.submittedAt)message.textContent=state.outcome==='none'?'แจ้งรายงานการตรวจประเมินและทบทวนการตัดสินแล้ว':'ส่งไปติดตาม NC แล้ว';
 for(const file of files){const row=element('div');row.className='audit-evidence-file';const kind=GicJobFilesModel.ncDocumentKind(file,job.auditMajorNC),title=GicJobFilesModel.ncTitles[kind],displayName=title?title+'.pdf':file.name;const view=element('button','View');view.type='button';view.setAttribute('aria-label','View '+displayName);view.onclick=()=>{if(!(GicCloud.isFile(file.blob))){message.textContent='ไม่พบไฟล์ กรุณาอัปโหลดอีกครั้ง';return;}const url=GicCloud.fileUrl(file.blob);window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),300000);};const actions=element('div');actions.className='evidence-file-actions';const remove=GicAuditEvidence.deleteControl({name:displayName,onDelete:async()=>{if(busy)return false;busy=true;initial.disabled=final.disabled=upload.disabled=true;try{return await GicSigning.update(record.id,r=>removeFile(r,target,file.id));}finally{busy=false;initial.disabled=!!state.submittedAt;final.disabled=!!state.correctedAt;upload.disabled=false;}},onDone:result=>{mount(result,result.auditJobs[slot],slot);host.querySelector('.nc-attachments .audit-evidence-heading button:not(:disabled)')?.focus();},onError:error=>{message.textContent='ลบไม่สำเร็จ: '+error.message;}});actions.append(view,remove);const details=element('div',displayName);
 if(!kind&&job.auditMajorNC?.ofi&&job.auditMajorNC?.reportMode==='none'&&(!window.GicPermissions||GicPermissions.can('pack','edit',record,job))){
  const select=element('select');select.setAttribute('aria-label','ประเภทเอกสารของ '+file.name);
  select.add(new Option('ระบุประเภทเอกสาร',''));
  for(const [value,text] of Object.entries(GicJobFilesModel.ncTitles))select.add(new Option(text,value));
  select.onchange=async()=>{
   const chosen=select.value;if(!chosen||busy)return;busy=true;select.disabled=true;
   try{
    const result=await GicSigning.update(record.id,r=>{
     const saved=r.auditEvidence?.[slot],entries=saved?.documents?.nc;
     if(saved?.number!==target.number||!entries?.some(f=>f.id===file.id&&!f.ncDocumentKind))throw Error('เอกสารเปลี่ยนแล้ว กรุณาเปิดงานใหม่');
     return {...r,auditEvidence:{...r.auditEvidence,[slot]:{...saved,documents:{...saved.documents,nc:entries.map(f=>f.id===file.id?{...f,ncDocumentKind:chosen}:f)}}}};
    });
    mount(result,result.auditJobs[slot],slot);
   }catch(error){message.textContent=error.message;select.value='';}finally{busy=false;select.disabled=false;}
  };
  details.append(select);
 }
 row.append(details,actions);list.append(row);}
 async function act(kind){if(busy)return;if(window.GicAuditMajorNC.hasUnsaved()){message.textContent='มีข้อมูลที่ยังไม่บันทึก กรุณาบันทึกรายงานและ OFI ก่อนส่ง';return;}busy=true;initial.disabled=final.disabled=upload.disabled=true;try{const result=await GicSigning.update(record.id,r=>send(r,target,kind,new Date().toISOString(),window.GicAccounts?.current()?.username||'ผู้ใช้งาน'));mount(result,result.auditJobs[slot],slot);await window.refreshSubmittedRequests?.();if(kind==='initial'){showPage('Dashboard');window.GicWorkspace.scrollTo(0,0);}}catch(error){message.textContent=error.message;initial.disabled=!!state.submittedAt;final.disabled=!!state.correctedAt;upload.disabled=false;}finally{busy=false;}}
 initial.onclick=()=>act('initial');final.onclick=()=>act('corrected');upload.onclick=()=>input.click();const motion=GicPdfUploadMotion.attach(upload,input,message);input.onchange=async event=>{const file=event?.droppedFiles?.[0]||input.files?.[0];if(!file||busy)return;busy=true;upload.disabled=true;motion.begin(file);try{const selectedMode=host.dataset.ncMode;
 const ncDocumentKind=GicJobFilesModel.ncDocumentKind({name:file.name},{})||selectedMode||GicJobFilesModel.ncDocumentKind(file,job.auditMajorNC);
 const documentVersion=window.GicAuditMajorNC.hasUnsaved()?null:job.auditMajorNC?.updatedAt||null;await GicAuditEvidence.validate(file);const item={id:crypto.randomUUID(),name:file.name,ncDocumentKind,size:file.size,blob:new Blob([file],{type:'application/pdf'}),documentVersion,uploadedAt:new Date().toISOString(),by:window.GicAccounts?.current()?.username||'ผู้ใช้งาน'};const result=await GicSigning.update(record.id,r=>{if(JSON.stringify(r.auditJobs?.[slot]?.auditMajorNC||{})!==target.document)throw Error('เอกสารเปลี่ยน กรุณาเปิดงานใหม่');return GicAuditEvidence.append(r,target,'nc',item);});await motion.success();mount(result,result.auditJobs[slot],slot);}catch(error){motion.error();message.textContent='อัปโหลดไม่สำเร็จ: '+error.message;upload.disabled=false;}finally{busy=false;input.value='';}};
}
const api={labels,read,reports,send,reportApprovalKey,reportCompletion,finishReport,hasNoFindings,needsFollowup,queues,mount,removeFile};if(typeof window!=='undefined')window.GicNCFlow=api;if(typeof module!=='undefined')module.exports=api;
})();
