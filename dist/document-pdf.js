(()=>{
 let loading;
 function script(src){return new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=src;tag.onload=resolve;tag.onerror=()=>reject(Error('โหลดเครื่องมือ PDF ไม่สำเร็จ กรุณาลองใหม่'));document.head.append(tag);});}
 async function download(pages,filename,options={}){
  window.GicDocumentLayout?.pause();try{
  if(!loading)loading=Promise.all([script('vendor/html2canvas.min.js'),script('vendor/jspdf.umd.min.js')]).catch(e=>{loading=null;throw e;});
  await loading;
  for(const doc of new Set(pages.map(p=>p.ownerDocument))){await doc.fonts.ready;await Promise.all([...doc.images].map(i=>i.decode().catch(()=>{})));window.GicDocumentLayout?.paginateAll(doc);}
  pages=pages.flatMap(p=>p.classList?.contains('gic-paged-document')?[...p.querySelectorAll(':scope > .gic-a4-page')]:[p]);
  let pageCount=0;const pdf=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
  for(let i=0;i<pages.length;i++){
   const page=pages[i],doc=page.ownerDocument;await doc.fonts.ready;await Promise.all([...doc.images].map(img=>img.decode().catch(()=>{})));
   const source=await window.html2canvas(page,{scale:2,backgroundColor:'#ffffff',logging:false,useCORS:true});
   // Capture only the content box; apply the same binding margins on every PDF page.
   const compact=!!page.closest('.nc-sheet,.dc-sheet,.ap-sheet,.ap-print-page,.ac-sheet'),left=compact?10:30,topMargin=compact?10:25,bottom=compact?10:20,right=compact?10:20,width=210-left-right,height=297-topMargin-bottom;
   const sourceScale=source.width/210,canvas=doc.createElement('canvas');
   canvas.width=Math.round(width*sourceScale);canvas.height=Math.max(1,Math.round(source.height-(topMargin+bottom)*sourceScale));
   canvas.getContext('2d').drawImage(source,left*sourceScale,topMargin*sourceScale,width*sourceScale,canvas.height,0,0,canvas.width,canvas.height);
   // Preserve physical font size: paginate long sheets instead of shrinking them.
   const pxPerMm=canvas.width/width,context=canvas.getContext('2d');let top=0;
   while(top<canvas.height){
    const capacity=Math.round(height*pxPerMm);
    let end=Math.min(canvas.height,top+capacity);
    if(end<canvas.height){
     // Prefer a low-ink row between text lines; table vertical borders are tolerated.
     const start=Math.max(top+Math.floor(capacity*.8),end-Math.ceil(12*pxPerMm));
     const pixels=context.getImageData(0,start,canvas.width,end-start).data;
     let best=Infinity,cut=end;
     for(let y=end-start-1;y>=0;y--){let ink=0;for(let x=0;x<canvas.width;x+=2){const k=(y*canvas.width+x)*4;if(pixels[k]<210||pixels[k+1]<210||pixels[k+2]<210)ink++;}if(ink<best){best=ink;cut=start+y;}if(ink===0)break;}
     end=Math.max(top+1,cut);
    }
    const slice=doc.createElement('canvas');slice.width=canvas.width;slice.height=end-top;
    slice.getContext('2d').drawImage(canvas,0,top,canvas.width,end-top,0,0,canvas.width,end-top);
    if(pageCount++)pdf.addPage();
    pdf.addImage(slice.toDataURL('image/jpeg',0.96),'JPEG',left,topMargin,width,Math.min(height,slice.height/pxPerMm));
    top=end;
   }
  }
  if(options.save!==false)pdf.save(filename.replace(/[\\/:*?"<>|]/g,'-')+'.pdf');
  return pdf;
  }finally{window.GicDocumentLayout?.resume();}
 }
 window.GicDocumentPDF={download};
})();
