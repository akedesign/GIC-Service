(()=>{
 let library;
 const pdfLibrary=()=>library||=(import('./vendor/pdfjs/pdf.min.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;return pdf;}).catch(e=>{library=null;throw e;}));
 function saveToRecord(record,slot,number,key,expected,file){
  const preparation=['auditPlan','auditConfirmation'].includes(key);
  if(key==='auditReport'&&window.GicReportReview?.locked(record.auditJobs?.[slot]?.auditReport))throw Error('รายงานฉบับนี้ถูกส่งพิจารณาแล้ว');
  if(!preparation&&!['auditReport','auditMatrix'].includes(key))throw Error('หัวข้อเอกสารไม่ถูกต้อง');
  const job=record.auditJobs?.[slot];if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
  if(Math.max(file.size||0,file.blob?.size||0)>GicAuditEvidence.pdfLimit.bytes)throw Error('ไฟล์ PDF ต้องไม่เกิน '+GicAuditEvidence.pdfLimit.label);
  if(preparation&&!GicAuditWorkflow.preparationEditable(job))throw Error('เอกสารถูกส่งตรวจแล้ว กรุณาเปิดงานใหม่');
  const previous=preparation?GicAuditWorkflow.preparationFile(record,slot,key):job[key]?.uploadedPdf;
  if((previous?.id||null)!==expected)throw Error('ไฟล์ถูกเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่');
  return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,...(preparation?{updatedAt:file.uploadedAt}:{}),[key]:{...job[key],...(preparation?{savedBy:file.by}:{}),uploadedPdf:file,updatedAt:file.uploadedAt}}}};
 }
 function deleteFromRecord(record,slot,number,key,id,by,now){
  const preparation=['auditPlan','auditConfirmation'].includes(key);
  if(key==='auditReport'&&window.GicReportReview?.locked(record.auditJobs?.[slot]?.auditReport))throw Error('รายงานฉบับนี้ถูกส่งพิจารณาแล้ว');
  if(!preparation&&!['auditReport','auditMatrix'].includes(key))throw Error('หัวข้อเอกสารไม่ถูกต้อง');
  const job=record.auditJobs?.[slot];
  if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
  if(preparation&&!GicAuditWorkflow.preparationEditable(job))throw Error('เอกสารถูกส่งตรวจแล้ว กรุณาเปิดงานใหม่');
  const current=preparation?GicAuditWorkflow.preparationFile(record,slot,key):job[key]?.uploadedPdf;
  if(!id||current?.id!==id)throw Error('ไฟล์ถูกเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่');
  const next={...record,auditJobs:{...record.auditJobs,[slot]:{...job,updatedAt:now,
   [key]:{...job[key],uploadedPdf:null,savedBy:by,updatedAt:now}}}};
  if(!preparation)return next;
  const evidence=record.auditEvidence?.[slot],section=key==='auditPlan'?'audit-plan':'confirmation';
  const entries=evidence?.number===number&&evidence.documents?.[section];
  if(entries&&entries.some(file=>file.id===id)){
   next.auditEvidence={...record.auditEvidence,[slot]:{...evidence,documents:{...evidence.documents,
    [section]:entries.filter(file=>file.id!==id)}}};
  }
  return next;
 }
 function createPageViewer(pages,title){
  let generation=0,loadingTask,observer;
  function clear(){
   generation++;observer?.disconnect();loadingTask?.destroy().catch(()=>{});loadingTask=null;
   pages.replaceChildren();
  }
  async function show(file,ready){
   clear();const version=generation;
   try{
     const pdfjs=await pdfLibrary();const blob=await GicCloud.fileBlob(file.blob);
     if(version!==generation)return;
     const base=new URL('vendor/pdfjs/',document.baseURI).href;
     const bytes=new Uint8Array(await blob.arrayBuffer());
     if(version!==generation)return;
     loadingTask=pdfjs.getDocument({data:bytes,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false});
     const pdf=await loadingTask.promise;if(version!==generation)return;
     ready(pdf.numPages);
     observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);draw(entry.target);}}, {rootMargin:'800px'});
     async function draw(figure){
      try{const page=await pdf.getPage(Number(figure.dataset.page));if(version!==generation)return;
       const viewport=page.getViewport({scale:1}),scale=Math.min(1.5,1500/viewport.width),sized=page.getViewport({scale});
       const canvas=document.createElement('canvas');canvas.width=Math.ceil(sized.width);canvas.height=Math.ceil(sized.height);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title+' หน้า '+figure.dataset.page);
       await page.render({canvasContext:canvas.getContext('2d'),viewport:sized}).promise;
       if(version!==generation)return;figure.querySelector('.audit-upload-page-body').replaceChildren(canvas);page.cleanup();
      }catch(e){if(version===generation)figure.querySelector('.audit-upload-page-body').textContent='แสดงหน้านี้ไม่สำเร็จ: '+e.message;}
     }
     for(let n=1;n<=pdf.numPages;n++){
      const figure=document.createElement('figure');figure.dataset.page=n;
      const caption=document.createElement('figcaption');caption.textContent='หน้า '+n+' / '+pdf.numPages;
      const body=document.createElement('div');body.className='audit-upload-page-body';body.textContent='กำลังแสดงหน้า '+n+'…';figure.append(caption,body);pages.append(figure);observer.observe(figure);
     }
   }catch(error){if(version===generation)throw error;}
  }
  return {show,clear};
 }
 async function validateReadablePdf(file){
  await GicAuditEvidence.validate(file);
  const pdfjs=await pdfLibrary();
  const check=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
  try{await check.promise;}finally{await check.destroy();}
 }
 function create({panel,key,title}){
  const host=document.getElementById(panel);let busy=false,generation=0,viewer,visibleObserver;
  function cleanup(){generation++;visibleObserver?.disconnect();viewer?.clear();}
  function render(record,job,slot,{file:initialFile=job[key]?.uploadedPdf,readOnly=false,onUploadState}={}){
   cleanup();const turn=generation;let saved=initialFile||null;
   host.classList.add('audit-upload-panel');host.replaceChildren();
   const bar=document.createElement('div');bar.className='audit-evidence audit-upload-bar';
   const button=document.createElement('button');button.type='button';button.textContent='Upload PDF';button.setAttribute('aria-label','Upload PDF '+title);
   const picker=document.createElement('input');picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;picker.setAttribute('aria-label','อัปโหลด PDF '+title);
   const message=document.createElement('p');message.setAttribute('role','status');
   const info=document.createElement('p');info.className='audit-upload-info';
   const pages=document.createElement('div');pages.className='audit-upload-pages';pages.setAttribute('aria-label','หน้า PDF '+title);
   viewer=createPageViewer(pages,title);
   const metadata=document.createElement('div');
   metadata.append(info);
   if(!readOnly)bar.append(button,picker);host.append(bar,message,metadata,pages);
   const motion=GicPdfUploadMotion.attach(button,picker,message);button.onclick=()=>picker.click();
   function updateDelete(file){
    metadata.querySelector('.evidence-delete')?.remove();
    const permission=key==='auditReport'?'reports':'pack';
    if(readOnly||!file||(window.GicPermissions&&!GicPermissions.can(permission,'edit',record,job)))return;
    metadata.className='audit-evidence audit-pdf-metadata';
    const control=GicAuditEvidence.deleteControl({
     name:file.name,warning:'ยืนยันการลบ '+file.name+'?',
     onDelete:async()=>{
      if(busy||turn!==generation)return false;
      busy=true;button.disabled=true;onUploadState?.(true,saved);
      try{
       await GicSigning.update(record.id,r=>deleteFromRecord(r,String(slot),job.number,key,file.id,GicAccounts.current().username,new Date().toISOString()));
       saved=null;
       await preview(null);
       message.textContent='ลบไฟล์แล้ว เลือก Upload PDF เพื่ออัปโหลดไฟล์ใหม่';
       button.focus();
      }finally{busy=false;button.disabled=false;onUploadState?.(false,saved);}
     },
     onError:error=>{message.textContent='ลบไฟล์ไม่สำเร็จ: '+error.message;}
    });
    metadata.append(control);
   }
   let previewVersion=0;
   async function preview(file){
    const version=++previewVersion;if(!file)viewer.clear();
    updateDelete(file);
    if(!file&&readOnly){info.textContent='ยังไม่มีไฟล์ PDF';return;}
    if(!file){info.textContent='อัปโหลด PDF เพื่อแสดงเอกสารทุกหน้า · ไม่เกิน '+GicAuditEvidence.pdfLimit.label;return;}
    info.textContent=file.name;message.textContent='กำลังเปิด PDF…';
    try{
     await viewer.show(file,count=>{
      info.textContent=file.name+' · '+count+' หน้า';
      message.textContent='แสดง PDF ครบ '+count+' หน้า · เลื่อนลงเพื่อตรวจสอบ';
     });
    }catch(e){if(turn===generation&&version===previewVersion)message.textContent='เปิด PDF ไม่สำเร็จ: '+e.message;}
   }
   // Do not decode hidden reports while the user is working on another document.
   let started=false;const start=()=>{if(!host.hidden&&!started){started=true;preview(saved);}};
   visibleObserver=new MutationObserver(start);visibleObserver.observe(host,{attributes:true,attributeFilter:['hidden']});start();
   picker.onchange=async event=>{
    if(busy||readOnly)return;const file=event?.droppedFiles?.[0]||picker.files?.[0];if(!file)return;
    busy=true;button.disabled=true;onUploadState?.(true,saved);motion.begin(file);message.textContent='กำลังตรวจสอบและบันทึก PDF…';
    try{
     await validateReadablePdf(file);
     const item={id:crypto.randomUUID(),name:file.name,size:file.size,blob:new Blob([file],{type:'application/pdf'}),uploadedAt:new Date().toISOString(),by:GicAccounts.current()?.username||''};
     const result=await GicSigning.update(record.id,r=>saveToRecord(r,String(slot),job.number,key,saved?.id||null,item));
     saved=result.auditJobs[String(slot)][key].uploadedPdf;if(turn===generation){started=true;await Promise.all([preview(saved),motion.success()]);}
    }catch(e){motion.error();message.textContent='อัปโหลดไม่สำเร็จ: '+(e.name==='QuotaExceededError'?'พื้นที่จัดเก็บไฟล์ไม่เพียงพอ':e.message||e.name);}finally{busy=false;button.disabled=false;picker.value='';onUploadState?.(false,saved);}
   };
   return {bar,message};
  }
  return {render,cleanup,canLeave:()=>!busy};
 }
 window.GicAuditUploadDocument={create,createPageViewer,validateReadablePdf,saveToRecord,deleteFromRecord};
})();
