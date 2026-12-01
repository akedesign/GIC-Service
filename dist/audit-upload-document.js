(()=>{
 let library;
 const pdfLibrary=()=>library||=(import('./vendor/pdfjs/pdf.min.mjs').then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;return pdf;}).catch(e=>{library=null;throw e;}));
 function saveToRecord(record,slot,number,key,expected,file){
  if(!['auditReport','auditMatrix'].includes(key))throw Error('หัวข้อเอกสารไม่ถูกต้อง');
  const job=record.auditJobs?.[slot];if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');
  if((job[key]?.uploadedPdf?.id||null)!==expected)throw Error('ไฟล์ถูกเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่');
  return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,[key]:{...job[key],uploadedPdf:file,updatedAt:file.uploadedAt}}}};
 }
 function create({panel,key,title}){
  const host=document.getElementById(panel);let busy=false,generation=0,loadingTask,observer,visibleObserver;
  function cleanup(){generation++;observer?.disconnect();visibleObserver?.disconnect();loadingTask?.destroy().catch(()=>{});loadingTask=null;}
  function render(record,job,slot){
   cleanup();const turn=generation;let saved=job[key]?.uploadedPdf||null;
   host.classList.add('audit-upload-panel');host.replaceChildren();
   const bar=document.createElement('div');bar.className='audit-evidence audit-upload-bar';
   const button=document.createElement('button');button.type='button';button.textContent='Upload PDF';button.setAttribute('aria-label','Upload PDF '+title);
   const picker=document.createElement('input');picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;picker.setAttribute('aria-label','อัปโหลด PDF '+title);
   const message=document.createElement('p');message.setAttribute('role','status');
   const info=document.createElement('p');info.className='audit-upload-info';
   const pages=document.createElement('div');pages.className='audit-upload-pages';pages.setAttribute('aria-label','หน้า PDF '+title);
   bar.append(button,picker);host.append(bar,message,info,pages);
   const motion=GicPdfUploadMotion.attach(button,picker,message);button.onclick=()=>picker.click();
   let previewVersion=0;
   async function preview(file){
    const version=++previewVersion;observer?.disconnect();loadingTask?.destroy().catch(()=>{});pages.replaceChildren();
    if(!file){info.textContent='อัปโหลด PDF เพื่อแสดงเอกสารทุกหน้า · ไม่เกิน 20 MB';return;}
    info.textContent=file.name;message.textContent='กำลังเปิด PDF…';
    try{
     const pdfjs=await pdfLibrary();const blob=await GicCloud.fileBlob(file.blob);
     if(turn!==generation||version!==previewVersion)return;
     const base=new URL('vendor/pdfjs/',document.baseURI).href;
     loadingTask=pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',isEvalSupported:false});
     const pdf=await loadingTask.promise;if(turn!==generation||version!==previewVersion)return;
     info.textContent=file.name+' · '+pdf.numPages+' หน้า';
     observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);draw(entry.target);}}, {rootMargin:'800px'});
     async function draw(figure){
      try{const page=await pdf.getPage(Number(figure.dataset.page));if(turn!==generation||version!==previewVersion)return;
       const viewport=page.getViewport({scale:1}),scale=Math.min(1.5,1500/viewport.width),sized=page.getViewport({scale});
       const canvas=document.createElement('canvas');canvas.width=Math.ceil(sized.width);canvas.height=Math.ceil(sized.height);canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title+' หน้า '+figure.dataset.page);
       await page.render({canvasContext:canvas.getContext('2d'),viewport:sized}).promise;
       if(turn!==generation||version!==previewVersion)return;figure.querySelector('.audit-upload-page-body').replaceChildren(canvas);page.cleanup();
      }catch(e){if(turn===generation&&version===previewVersion)figure.querySelector('.audit-upload-page-body').textContent='แสดงหน้านี้ไม่สำเร็จ: '+e.message;}
     }
     for(let n=1;n<=pdf.numPages;n++){
      const figure=document.createElement('figure');figure.dataset.page=n;
      const caption=document.createElement('figcaption');caption.textContent='หน้า '+n+' / '+pdf.numPages;
      const body=document.createElement('div');body.className='audit-upload-page-body';body.textContent='กำลังแสดงหน้า '+n+'…';figure.append(caption,body);pages.append(figure);observer.observe(figure);
     }
     message.textContent='แสดง PDF ครบ '+pdf.numPages+' หน้า · เลื่อนลงเพื่อตรวจสอบ';
    }catch(e){if(turn===generation&&version===previewVersion)message.textContent='เปิด PDF ไม่สำเร็จ: '+e.message;}
   }
   // Do not decode hidden reports while the user is working on another document.
   let started=false;const start=()=>{if(!host.hidden&&!started){started=true;preview(saved);}};
   visibleObserver=new MutationObserver(start);visibleObserver.observe(host,{attributes:true,attributeFilter:['hidden']});start();
   picker.onchange=async event=>{
    if(busy)return;const file=event?.droppedFiles?.[0]||picker.files?.[0];if(!file)return;
    busy=true;button.disabled=true;motion.begin(file);
    try{
     await GicAuditEvidence.validate(file);
     // Parse before saving so a damaged or password-protected PDF cannot replace the current file.
     const pdfjs=await pdfLibrary(),check=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
     try{await check.promise;}finally{await check.destroy();}
     const item={id:crypto.randomUUID(),name:file.name,size:file.size,blob:new Blob([file],{type:'application/pdf'}),uploadedAt:new Date().toISOString(),by:GicAccounts.current()?.username||''};
     const result=await GicSigning.update(record.id,r=>saveToRecord(r,String(slot),job.number,key,saved?.id||null,item));
     saved=result.auditJobs[String(slot)][key].uploadedPdf;await motion.success();if(turn===generation){started=true;await preview(saved);}
    }catch(e){motion.error();message.textContent='อัปโหลดไม่สำเร็จ: '+e.message;}finally{busy=false;button.disabled=false;picker.value='';}
   };
  }
  return {render,canLeave:()=>!busy};
 }
 window.GicAuditUploadDocument={create,saveToRecord};
})();
