(()=>{
'use strict';
const cloud='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17H5a4 4 0 0 1-.6-8A7 7 0 0 1 18 8a4.5 4.5 0 0 1 1 9h-2M12 20V10m-4 4 4-4 4 4"/></svg>';
function attach(button,input,message){
 button.classList.add('pdf-motion');button.classList.remove('gic-upload-pdf-action');
 button.innerHTML='<span class="pdf-motion-access">Upload PDF</span><span class="pdf-motion-cloud" aria-hidden="true">'+cloud+'</span><span class="pdf-motion-check" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m4 12 5 5L20 6"/></svg></span><span class="pdf-motion-label" aria-hidden="true">Upload PDF</span><span class="pdf-motion-file" aria-hidden="true"><i></i><b>PDF</b></span><span class="pdf-motion-caption" aria-hidden="true"></span>';
 const label=button.querySelector('.pdf-motion-label'),caption=button.querySelector('.pdf-motion-caption');
 const originalLabel=button.getAttribute('aria-label')||'Upload PDF';button.setAttribute('aria-label',originalLabel);button.title='คลิกเลือกไฟล์ หรือลาก PDF มาวาง';
 let timer,started=0;
 function reset(){clearTimeout(timer);button.dataset.uploadState='idle';label.textContent='Upload PDF';caption.textContent='';button.removeAttribute('aria-busy');button.setAttribute('aria-label',originalLabel);}
 reset();
 const allowed=()=>!button.disabled&&!button.hidden&&!input.disabled&&button.dataset.uploadState!=='saving';
 button.addEventListener('dragover',e=>{e.preventDefault();if(!allowed()){if(e.dataTransfer)e.dataTransfer.dropEffect='none';return;}if(e.dataTransfer)e.dataTransfer.dropEffect='copy';button.dataset.uploadState='drag';label.textContent='Release to upload';});
 button.addEventListener('dragleave',e=>{if(!button.contains(e.relatedTarget)&&button.dataset.uploadState==='drag')reset();});
 button.addEventListener('drop',e=>{e.preventDefault();const permitted=allowed();if(!permitted)return;reset();const files=Array.from(e.dataTransfer?.files||[]);if(files.length!==1){message.textContent='กรุณาวางไฟล์ PDF ครั้งละ 1 ไฟล์';return;}input.onchange?.({droppedFiles:files});});
 return {
  begin(file){clearTimeout(timer);started=performance.now();button.dataset.uploadState='saving';button.setAttribute('aria-busy','true');label.textContent=file.name;caption.textContent='กำลังบันทึก';button.setAttribute('aria-label','กำลังบันทึก '+file.name);},
  async success(){const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;await new Promise(r=>setTimeout(r,reduced?0:Math.max(0,2600-(performance.now()-started))));button.dataset.uploadState='success';button.removeAttribute('aria-busy');label.textContent='Uploaded';caption.textContent='';button.setAttribute('aria-label','บันทึก PDF สำเร็จ');await new Promise(r=>setTimeout(r,reduced?0:1000));timer=setTimeout(reset,1800);},
  error(){button.dataset.uploadState='error';button.removeAttribute('aria-busy');label.textContent='ลองอีกครั้ง';caption.textContent='ไม่สำเร็จ';button.setAttribute('aria-label','อัปโหลดไม่สำเร็จ คลิกเพื่อลองอีกครั้ง');}
 };
}
window.GicPdfUploadMotion={attach};
})();
