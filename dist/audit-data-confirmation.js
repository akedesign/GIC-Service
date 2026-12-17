(()=>{
const host=document.getElementById('pack-panel-5');let current,dirty=false,busy=false;
function fingerprint(job){const {reportCompletion,driveSteps,auditPlan,auditConfirmation,auditChecklist,auditAttendance,auditDataConfirmation,auditReport,auditMatrix,auditImpartiality,auditPhotoPermission,auditMajorNC,updatedAt,auditPackStatus,...data}=job;return JSON.stringify(data);}
function saveToRecord(record,slot,number,expected,data,now){const job=record.auditJobs?.[slot];if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิด Audit Job ใหม่');if(fingerprint(job)!==expected.job||JSON.stringify(job.auditDataConfirmation||{})!==expected.document)throw Error('ข้อมูลเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่ก่อนบันทึก');return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,auditDataConfirmation:{...data,updatedAt:now}}}};}
function canLeave(){if(busy)return false;if(dirty&&!confirm('ยืนยันข้อมูลมีข้อมูลที่ยังไม่บันทึก ต้องการออกจากงานนี้หรือไม่?'))return false;dirty=false;return true;}
const W=595.32,H=842.04;
const template='assets/fm-07-05-r01';
// Bounds are in PDF points from the top left of FM-07-05 Rev.01.
// The printed "ถึง", "Lead auditor" and Date labels are part of the PDF.
const boxes=[];
function field(key,label,x,y,right,bottom,center=false){boxes.push({key,label,x,y,w:right-x,h:bottom-y,center});}
field('auditStart','วันที่เริ่มตรวจประเมิน',440,49,499,67,true);
field('auditEnd','วันที่สิ้นสุดการตรวจประเมิน',515,49,573,67,true);
field('number','งานตรวจประเมินเลขที่',440,69,573,87,true);
field('otherChange','รายละเอียดการเปลี่ยนแปลงอื่น ๆ',284,151,563,165);
field('company','ชื่อสถานประกอบการ',115,190,573,213);
field('organization','Organization',115,214,573,236.5);
field('address','ที่อยู่',115,239.5,573,262.5);
field('addressEnglish','Address',115,263.5,573,286);
field('contact','ผู้ประสานงาน',115,289,312.5,304);
field('position','ตำแหน่ง',370,289,573,304);
field('email','อีเมล์',115,305.3,312.5,320.3);
field('website','เว็บไซต์',370,305.3,573,320.3);
field('phone','โทรศัพท์',115,321.5,312.5,336.5);
field('fax','โทรสาร',370,321.5,573,336.5);
const standardRows=[
 [373,389.3,413.2,429.4,449.5],
 [451.5,467.7,488.8,505,524.2],
 [526.3,542.5,563.6,579.8,599],
 [601,617.2,638.4,654.5,673.8]
];
standardRows.forEach(([top,scope,en,enScope,end],i)=>{
 const n=i+1;
 field('standard'+n,'มาตรฐาน ('+n+')',94,top,346.5,scope-1);
 field('accreditation'+n,'การรับรองระบบงาน '+n,439.5,top,573,scope-1);
 field('scope'+n,'ขอบข่าย '+n,94,scope,573,en-1);
 field('standardEnglish'+n,'Standard ('+n+')',94,en,346.5,enScope-1);
 field('accreditationEnglish'+n,'Accreditation '+n,439.5,en,573,enScope-1);
 field('scopeEnglish'+n,'Scope '+n,94,enScope,573,end);
});
field('companyName','Name in print (Company)',94,730.6,290,747.8);
field('gicName','Name in print (GIC)',362,730.6,573,747.8);
field('companyPosition','Position (Company)',94,749,198,766.4);
field('companyDate','Date (Company)',232.5,749,290,766.4,true);
field('gicDate','Date (GIC)',517.5,749,573,766.4,true);
const choices=[['new','ลูกค้าใหม่',27.3,133],['address','เปลี่ยนแปลงสถานที่ผลิต/ที่อยู่',169.4,133],['scope','เพิ่ม/ลด ขอบข่าย',325.3,133],['standard','เพิ่ม/ลด มาตรฐาน',438.7,133],['special','ตรวจประเมินรอบพิเศษ',27.3,156.3],['other','เปลี่ยนแปลงข้อมูล อื่นๆ',169.4,156.3]];
function defaults(record,job,client={}){
 const a=GicAuditPlan.automatic(record,job,client);
 const saved=job.auditDataConfirmation?.fields||{};
 const [oldStart,oldEnd]=String(saved.auditDate||'').split(/\s+ถึง\s+/);
 const valid=date=>date&&date!=='—'?date:'';
 const auditStart=valid(a.start)||valid(saved.auditStart)||valid(oldStart);
 const auditEnd=valid(a.end)||(valid(a.start)?a.start:valid(saved.auditEnd)||valid(oldEnd)||auditStart);
 return {auditStart,auditEnd,number:a.number,standard1:a.standard,
  companyName:a.contact,companyPosition:job.contactPosition||client.contactPosition||'',
  gicName:window.GicAuditPeople?.fullName(a.lead)||a.lead,companyDate:auditEnd,gicDate:auditEnd};
}
function place(el,b){Object.assign(el.style,{left:b.x/W*100+'%',top:b.y/H*100+'%',width:b.w/W*100+'%',height:b.h/H*100+'%'});}
const font='GICDocumentThai';
const graphemes=new Intl.Segmenter('th',{granularity:'grapheme'});
function fit(ctx,value,box){
 const available=box.w-4;
 for(let size=12;size>=5;size-=.5){
  const lineHeight=size*1.08;
  ctx.font=size+'px '+font;
  const lines=[];
  for(const para of value.split(/\r?\n/)){
   let line='';
   for(const {segment} of graphemes.segment(para)){
    if(line&&ctx.measureText(line+segment).width>available){lines.push(line);line='';}
    line+=segment;
   }
   lines.push(line);
   if(lines.length*lineHeight>box.h)break;
  }
  if(lines.length*lineHeight<=box.h)return {lines,size,lineHeight,pad:(box.h-lines.length*lineHeight)/2};
 }
 return null;
}
// Display and export the same blank form. Never cache a customer's filled page.
let observer,blankForm;
function templateBytes(){
 return blankForm??=fetch(template+'.pdf').then(res=>{
  if(!res.ok)throw Error('โหลดต้นฉบับ FM-07-05 ไม่สำเร็จ');
  return res.arrayBuffer();
 }).catch(error=>{blankForm=null;throw error;});
}
async function drawTemplate(canvas){
 const base=new URL('vendor/pdfjs/',document.baseURI).href;
 const [pdfjs,bytes]=await Promise.all([import('./vendor/pdfjs/pdf.min.mjs'),templateBytes()]);
 if(!canvas.isConnected)return;
 pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
 // PDF.js transfers its buffer to the worker. Keep the source intact for download.
 const task=pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false,
  cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/'});
 try{
  const pdf=await task.promise,page=await pdf.getPage(1);
  if(!canvas.isConnected)return;
  const viewport=page.getViewport({scale:3});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 }finally{await task.destroy();}
}
function showTemplate(sheet){
 observer?.disconnect();
 const canvas=sheet.querySelector('canvas'),status=sheet.querySelector('.dc-loading');
 async function draw(){
  status.textContent='กำลังโหลดแบบฟอร์ม…';
  try{await drawTemplate(canvas);status.remove();}
  catch{
   const retry=document.createElement('button');
   retry.type='button';retry.textContent='โหลดแบบฟอร์มอีกครั้ง';retry.onclick=draw;
   status.replaceChildren(retry);
  }
 }
 // Audit Pack mounts its hidden tabs together. Wait until this one is visible.
 if(!window.IntersectionObserver){draw();return;}
 observer=new IntersectionObserver((entries,self)=>{
  if(!entries.some(e=>e.isIntersecting))return;
  self.disconnect();draw();
 });
 observer.observe(sheet);
}
async function makePdf(form){
 await document.fonts.load('12px '+font,'ภาษาไทย');
 const {PDFDocument}=await import('./vendor/pdf-template-lib.mjs');
 const pdf=await PDFDocument.load(await templateBytes()),page=pdf.getPage(0);
 const canvas=document.createElement('canvas');canvas.width=Math.ceil(W*3);canvas.height=Math.ceil(H*3);
 const pen=canvas.getContext('2d');pen.scale(canvas.width/W,canvas.height/H);pen.fillStyle='#173961';
 for(const b of boxes){
  const input=form.elements[b.key],value=input.value.trim();if(!value)continue;
  const fitted=fit(pen,value,b);
  if(!fitted){input.focus();throw Error('ข้อความในช่อง “'+b.label+'” ยาวเกินพื้นที่บนต้นฉบับ');}
  const {lines,size,lineHeight,pad}=fitted;
  const baseline=b.y+pad+size*.8;
  pen.textAlign=b.center?'center':'left';
  lines.forEach((line,i)=>pen.fillText(line,b.x+(b.center?b.w/2:2),baseline+i*lineHeight));
 }
 pen.strokeStyle='#173961';pen.lineWidth=1.4;
 for(const [key,,x,y] of choices)if(form.elements['choice-'+key].checked){pen.beginPath();pen.moveTo(x+1,y+5);pen.lineTo(x+4,y+8);pen.lineTo(x+9,y+1);pen.stroke();}
 page.drawImage(await pdf.embedPng(canvas.toDataURL()),{x:0,y:0,width:page.getWidth(),height:page.getHeight()});
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
let downloadUrl;
function render(record,job,slot){
 if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrl=null;}
 const client=typeof readClients==='function'?readClients().find(c=>String(c.id)===String(record.clientId))||{}:{};
 const saved=job.auditDataConfirmation||{},auto=defaults(record,job,client),stored={...saved.fields};
 // Rev.00 had separate English contact fields. Preserve both sets on save.
 if(saved.revision!=='01'){
  for(const key of ['contact','position','email','website','phone','fax'])stored[key]||=stored[key+'English']||'';
 }
 current={id:record.id,slot:String(slot),number:job.number,expected:{job:fingerprint(job),document:JSON.stringify(saved)}};dirty=false;
 host.classList.add('audit-data-confirmation-panel');
 host.innerHTML='<form class="dc-form"><div class="dc-toolbar"><span>ยืนยันข้อมูล · FM-07-05 Rev.01 (07.02.2569)</span><div><button type="button" data-dc-download>Download PDF</button><button type="submit">บันทึก</button></div><span data-dc-message role="status"></span></div><div class="dc-workspace"><div class="dc-sheet dc-original" role="group" aria-label="การยืนยันรายละเอียดข้อมูลเพื่อการรับรอง"><canvas role="img" aria-label="แบบฟอร์ม FM-07-05 Rev.01"></canvas><div class="dc-loading" role="status">กำลังโหลดแบบฟอร์ม…</div></div></div></form>';
 const form=host.querySelector('form'),sheet=form.querySelector('.dc-original'),message=form.querySelector('[role=status]');
 showTemplate(sheet);
 const measure=document.createElement('canvas').getContext('2d');
 function resize(el,b){
  const layout=fit(measure,el.value.trim(),b);
  el.style.setProperty('--dc-size',(layout?.size||8)+'pt');
  el.style.setProperty('--dc-pad',(layout?.pad||0)+'pt');
 }
 for(const b of boxes){
  const el=document.createElement('textarea');el.name=b.key;el.dataset.dcField=b.key;el.setAttribute('aria-label',b.label);el.rows=1;el.spellcheck=false;
  el.readOnly=Object.hasOwn(auto,b.key);
  el.value=el.readOnly?(auto[b.key]||stored[b.key]||''):(stored[b.key]||'');
  if(b.center)el.style.textAlign='center';
  place(el,b);sheet.append(el);resize(el,b);
 }
 function syncSigner(){
  for(const [key,from] of [['companyName','contact'],['companyPosition','position']]){
   const input=form.elements[key],value=form.elements[from].value.trim()||auto[key]||stored[key]||'';
   if(input.value!==value){input.value=value;resize(input,boxes.find(b=>b.key===key));}
  }
 }
 syncSigner();
 for(const [key,label,x,y] of choices){
  const el=document.createElement('input');el.type='checkbox';el.name='choice-'+key;el.dataset.dcChange=key;el.setAttribute('aria-label',label);
  el.checked=(saved.changes||[]).includes(key);place(el,{x,y,w:10,h:10});sheet.append(el);
 }
 document.fonts.load('12px '+font,'ภาษาไทย').then(()=>boxes.forEach(b=>resize(form.elements[b.key],b)));
 form.oninput=e=>{dirty=true;message.textContent='มีข้อมูลที่ยังไม่บันทึก';syncSigner();if(e.target.dataset.dcField){const b=boxes.find(b=>b.key===e.target.name);resize(e.target,b);}};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;const button=form.querySelector('[type=submit]');button.disabled=true;
  try{
   const fields={...stored};for(const b of boxes)fields[b.key]=form.elements[b.key].value;
   fields.auditDate=[...new Set([fields.auditStart,fields.auditEnd].filter(Boolean))].join(' ถึง ');
   fields.gicPosition='Lead auditor';
   const data={revision:'01',fields,changes:choices.filter(([key])=>form.elements['choice-'+key].checked).map(([key])=>key)},now=new Date().toISOString();
   await GicSigning.update(current.id,r=>saveToRecord(r,current.slot,current.number,current.expected,data,now));
   current.expected.document=JSON.stringify({...data,updatedAt:now});dirty=false;message.textContent='บันทึกแบบยืนยันข้อมูลแล้ว';
  }catch(error){message.textContent=error.message;}finally{busy=false;button.disabled=false;}
 };
 form.querySelector('[data-dc-download]').onclick=async e=>{
  if(busy)return;busy=true;const button=e.currentTarget;button.disabled=true;message.textContent='กำลังสร้าง PDF…';
  try{
   const blob=await makePdf(form);if(downloadUrl)URL.revokeObjectURL(downloadUrl);downloadUrl=URL.createObjectURL(blob);
   const link=document.createElement('a');link.href=downloadUrl;link.download='FM-07-05 ยืนยันข้อมูล '+job.number+'.pdf';link.textContent='ดาวน์โหลดไฟล์อีกครั้ง';
   message.replaceChildren(link);link.click();
  }catch(error){message.textContent=error.message;}finally{busy=false;button.disabled=false;}
 };
}
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
window.GicAuditDataConfirmation={render,canLeave,saveToRecord,fingerprint,defaults};
})();
