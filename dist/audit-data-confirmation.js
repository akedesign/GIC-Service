(()=>{
const host=document.getElementById('pack-panel-5');let current,dirty=false,busy=false;
function fingerprint(job){const {auditPlan,auditConfirmation,auditChecklist,auditAttendance,auditDataConfirmation,auditReport,auditMatrix,auditImpartiality,auditPhotoPermission,auditMajorNC,updatedAt,auditPackStatus,...data}=job;return JSON.stringify(data);}
function saveToRecord(record,slot,number,expected,data,now){const job=record.auditJobs?.[slot];if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิด Audit Job ใหม่');if(fingerprint(job)!==expected.job||JSON.stringify(job.auditDataConfirmation||{})!==expected.document)throw Error('ข้อมูลเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่ก่อนบันทึก');return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,auditDataConfirmation:{...data,updatedAt:now}}}};}
function canLeave(){if(busy)return false;if(dirty&&!confirm('ยืนยันข้อมูลมีข้อมูลที่ยังไม่บันทึก ต้องการออกจากงานนี้หรือไม่?'))return false;dirty=false;return true;}
const W=595.32,H=842.04;
// Use one blank FM-07-05 layout on screen and when exporting to PDF.
async function drawTemplate(canvas){
 const logo=new Image();logo.src='assets/confirmation-logo.png';
 await Promise.all([logo.decode(),document.fonts.load('bold 11px '+font,'ภาษาไทย'),document.fonts.load('11px '+font,'ภาษาไทย')]);
 canvas.width=Math.ceil(W*3);canvas.height=Math.ceil(H*3);
 const pen=canvas.getContext('2d');pen.scale(canvas.width/W,canvas.height/H);
 pen.fillStyle='#fff';pen.fillRect(0,0,W,H);pen.fillStyle='#171717';pen.strokeStyle='#222';
 pen.drawImage(logo,26,8,84,25);
 function line(x,y,r,b){pen.lineWidth=.38;pen.beginPath();pen.moveTo(x,y);pen.lineTo(r,b);pen.stroke();}
 function box(x,y,r,b,weight=.85){pen.lineWidth=weight;pen.strokeRect(x,y,r-x,b-y);}
 function label(value,x,y,width,size=10,weight='bold'){
  pen.font=weight+' '+size+'px '+font;pen.fillText(value,x,y,width);
 }
 box(21,48,574,114,.38);line(326,48,326,88);line(439,48,439,88);line(326,68,574,68);line(21,88,574,88);
 label('การยืนยันรายละเอียดข้อมูลเพื่อการรับรอง',27,72,294,16);
 label('วันที่ตรวจประเมิน',331,61,105,11);label('งานตรวจประเมินเลขที่',331,81,105,11);
 pen.fillStyle='#c52828';
 label('กรุณาตรวจสอบรายละเอียดของข้อความ ตัวอักษร ตัวเล็กใหญ่ และตัวสะกดให้ถูกต้อง เนื่องจากจะเป็นข้อมูลที่ปรากฏบนใบรับรองขององค์กรลูกค้า ในกรณีที่มีความผิดพลาดอันเนื่องมาจากทางองค์กร',26,99,542,9,'normal');
 label('ลูกค้าเอง ทาง บริษัท โกลเด้น อินเตอร์เนชั่นแนล เซอร์ติฟิเคชั่น (ไทยแลนด์) จำกัด ขอสงวนสิทธิ์ในการเก็บค่าใช้จ่ายเพิ่มเติมสำหรับการเปลี่ยนใบรับรองใหม่',26,110,542,9,'normal');
 pen.fillStyle='#171717';
 for(const [,title,x,y] of choices){box(x,y,x+9,y+9);label(title,x+18,y+9,x===169&&y===155?93:124,11,'normal');}
 pen.setLineDash([1,2]);line(284,166,562,166);pen.setLineDash([]);
 for(const top of [190,290]){
  box(21,top-1,574,top+80);line(114,top-1,114,top+80);
  for(let i=1;i<5;i++)line(21,top+i*16.2-1,574,top+i*16.2-1);
  for(const x of [314,369])line(x,top+31.4,x,top+80);
  for(const b of boxes.filter(b=>b.y>=top&&b.y<top+80))label(b.label,b.x===116?26:318,b.y+10.8,b.x===116?86:49);
 }
 box(21,388,574,691);line(92,388,92,691);
 standardRows.forEach(([top,scope,en,enScope,end],i)=>{
  if(i)line(21,top-1,574,top-1);
  for(const y of [scope,en,enScope])line(21,y-1,574,y-1);
  for(const x of [348,438]){line(x,top-1,x,scope-1);line(x,en-1,x,enScope-1);}
  label('มาตรฐาน ('+(i+1)+')',26,top+11,62);label('การรับรองระบบงาน',353,top+11,82);
  label('ขอบข่าย',26,(scope+en)/2+3,62);label('Standard ('+(i+1)+')',26,en+11,62);
  label('Accreditation',353,en+11,82);label('Scope',26,(enScope+end)/2+3,62);
 });
 box(21,708,574,784);for(const x of [93,291,361])line(x,708,x,784);
 for(const y of [746,765])line(21,y,574,y);
 for(const x of [27,296]){
  label('Signature:',x,722,60);label(x===27?'(Company)':'(GIC)',x,738,60);
  label('Name in print:',x,758,60);label('Position:',x,778,60);
 }
 pen.textAlign='right';label('FM-07-05',574,813,120,9,'normal');label('Rev.00 (03/10/65) หน้าที่ 1/1',574,824,140,9,'normal');
}

const boxes=[];
function field(key,label,x,y,right,bottom){boxes.push({key,label,x,y,w:right-x,h:bottom-y});}
field('auditDate','วันที่ตรวจประเมิน',441,49,572,68);
field('number','งานตรวจประเมินเลขที่',441,70,572,88);
field('otherChange','รายละเอียดการเปลี่ยนแปลงอื่น ๆ',284,151,563,166);
function organizationRows(top,english){
 const rows=english?[['organization','Organization'],['addressEnglish','Address'],['contactEnglish','Contact person','positionEnglish','Position'],['emailEnglish','Email address','websiteEnglish','Website'],['phoneEnglish','Telephone','faxEnglish','Fax']]:
 [['company','ชื่อสถานประกอบการ'],['address','ที่อยู่'],['contact','ผู้ประสานงาน','position','ตำแหน่ง'],['email','อีเมล์','website','เว็บไซต์'],['phone','โทรศัพท์','fax','โทรสาร']];
 rows.forEach(([key,label,key2,label2],i)=>{
  const y=top+i*16.2;
  field(key,label,116,y,key2?312:572,y+15);
  if(key2)field(key2,label2,371,y,572,y+15);
 });
}
organizationRows(190,false);
organizationRows(290,true);
const standardRows=[[389.3,405.5,429.4,445.5,466],[467.6,483.8,504.9,521.1,540.8],[542.4,558.5,579.7,595.9,615.4],[617,633.2,654.5,670.7,690.3]];
standardRows.forEach(([top,scope,en,enScope,end],i)=>{
 const n=i+1;
 field('standard'+n,'มาตรฐาน ('+n+')',94,top,346,scope-1);
 field('accreditation'+n,'การรับรองระบบงาน '+n,440,top,572,scope-1);
 field('scope'+n,'ขอบข่าย '+n,94,scope,572,en-1);
 field('standardEnglish'+n,'Standard ('+n+')',94,en,346,enScope-1);
 field('accreditationEnglish'+n,'Accreditation '+n,440,en,572,enScope-1);
 field('scopeEnglish'+n,'Scope '+n,94,enScope,572,end);
});
for(const [side,x,r] of [['company',95,290],['gic',363,572]]){
 field(side+'Name','Name in print ('+side+')',x,747,r,764);
 field(side+'Position','Position ('+side+')',x,765,r,783);
 field(side+'Date','Date ('+side+')',x,785,r,800);
}
const choices=[['new','ลูกค้าใหม่',27,132],['address','เปลี่ยนแปลงสถานที่ผลิต/ที่อยู่',169,132],['scope','เพิ่ม/ลด ขอบข่าย',325,132],['standard','เพิ่ม/ลด มาตรฐาน',438,132],['special','ตรวจประเมินรอบพิเศษ',27,155],['other','เปลี่ยนแปลงข้อมูล อื่นๆ',169,155]];
function defaults(record,job,client={}){
 const a=GicAuditPlan.automatic(record,job,client);
 return {auditDate:[...new Set([a.start,a.end].filter(Boolean))].join(' ถึง '),number:a.number,standard1:a.standard,
  companyName:a.contact,companyPosition:job.contactPosition||client.contactPosition||'',
  gicName:window.GicAuditPeople?.fullName(a.lead)||a.lead,gicPosition:'Lead auditor',companyDate:a.end||a.start,gicDate:a.end||a.start};
}
function place(el,b){Object.assign(el.style,{left:b.x/W*100+'%',top:b.y/H*100+'%',width:b.w/W*100+'%',height:b.h/H*100+'%'});}
const font='GICDocumentThai';
const graphemes=new Intl.Segmenter('th',{granularity:'grapheme'});
function fit(ctx,value,box){
 const available=box.w-4;
 for(let size=12;size>=5;size-=.5){
  ctx.font=size+'px '+font;
  const lines=[];
  for(const para of value.split(/\r?\n/)){
   let line='';
   for(const {segment} of graphemes.segment(para)){
    if(line&&ctx.measureText(line+segment).width>available){lines.push(line);line='';}
    line+=segment;
   }
   lines.push(line);
  }
  if(lines.length*size<=box.h)return {lines,size};
 }
 return null;
}
async function makePdf(form){
 await document.fonts.load('12px '+font,'ภาษาไทย');
 const {PDFDocument}=await import('./vendor/pdf-template-lib.mjs');
 const pdf=await PDFDocument.create(),page=pdf.addPage([W,H]);
 const canvas=document.createElement('canvas');await drawTemplate(canvas);
 const pen=canvas.getContext('2d');pen.scale(canvas.width/W,canvas.height/H);pen.fillStyle='#173961';
 for(const b of boxes){
  const input=form.elements[b.key],value=input.value.trim();if(!value)continue;

  const fitted=fit(pen,value,b);
  if(!fitted){input.focus();throw Error('ข้อความในช่อง “'+b.label+'” ยาวเกินพื้นที่บนต้นฉบับ');}
  if(b.key==='gicPosition'){pen.fillStyle='white';pen.fillRect(b.x,b.y,b.w,b.h);pen.fillStyle='#173961';}
  const {lines,size}=fitted;const baseline=b.y+(b.h-lines.length*size)/2+size*.78;
  lines.forEach((line,i)=>pen.fillText(line,b.x+2,baseline+i*size));
 }
 pen.font='bold 10px '+font;pen.fillStyle='#202020';for(const x of [27,296])pen.fillText('Date:',x,796);
 pen.strokeStyle='#173961';pen.lineWidth=1.4;
 for(const [key,,x,y] of choices)if(form.elements['choice-'+key].checked){pen.beginPath();pen.moveTo(x+1,y+5);pen.lineTo(x+4,y+8);pen.lineTo(x+9,y+1);pen.stroke();}
 page.drawImage(await pdf.embedPng(canvas.toDataURL()),{x:0,y:0,width:page.getWidth(),height:page.getHeight()});
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
let downloadUrl;
function render(record,job,slot){
 if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrl=null;}
 const client=typeof readClients==='function'?readClients().find(c=>String(c.id)===String(record.clientId))||{}:{};
 const saved=job.auditDataConfirmation||{},auto=defaults(record,job,client),stored=saved.fields||{};
 current={id:record.id,slot:String(slot),number:job.number,expected:{job:fingerprint(job),document:JSON.stringify(saved)}};dirty=false;
 host.classList.add('audit-data-confirmation-panel');
 host.innerHTML='<form class="dc-form"><div class="dc-toolbar"><span>ยืนยันข้อมูล · FM-07-05</span><div><button type="button" data-dc-download>Download PDF</button><button type="submit">บันทึก</button></div><span data-dc-message role="status"></span></div><div class="dc-workspace"><div class="dc-original" role="group" aria-label="การยืนยันรายละเอียดข้อมูลเพื่อการรับรอง"><canvas aria-hidden="true"></canvas></div></div></form>';
 const form=host.querySelector('form'),sheet=form.querySelector('.dc-original'),message=form.querySelector('[role=status]');
 drawTemplate(sheet.querySelector('canvas')).catch(()=>message.textContent='โหลดแบบฟอร์มไม่สำเร็จ กรุณาเปิดใหม่');
 const measure=document.createElement('canvas').getContext('2d');
 function resize(el,b){
  const layout=fit(measure,el.value,b);el.style.setProperty('--dc-size',(layout?.size||8)+'pt');
 }
 for(const b of boxes){
  const el=document.createElement('textarea');el.name=b.key;el.dataset.dcField=b.key;el.setAttribute('aria-label',b.label);el.rows=1;el.spellcheck=false;
  el.readOnly=Object.hasOwn(auto,b.key);
  el.value=el.readOnly?(auto[b.key]||stored[b.key]||''):(stored[b.key]||'');
  if(b.key==='gicPosition')el.classList.add('dc-printed-position');
  place(el,b);sheet.append(el);resize(el,b);
 }
 function syncSigner(){
  for(const [key,from] of [['companyName','contact'],['companyPosition','position']]){
   form.elements[key].value=form.elements[from].value.trim()||auto[key]||stored[key]||'';
  }
 }
 syncSigner();
 for(const [key,label,x,y] of choices){
  const el=document.createElement('input');el.type='checkbox';el.name='choice-'+key;el.dataset.dcChange=key;el.setAttribute('aria-label',label);
  el.checked=(saved.changes||[]).includes(key);place(el,{x,y,w:10,h:10});sheet.append(el);
 }
 for(const x of [27,296]){const label=document.createElement('span');label.className='dc-date-label';label.textContent='Date:';place(label,{x,y:785,w:50,h:15});sheet.append(label);}
 document.fonts.load('12px '+font,'ภาษาไทย').then(()=>boxes.forEach(b=>resize(form.elements[b.key],b)));
 form.oninput=e=>{dirty=true;message.textContent='มีข้อมูลที่ยังไม่บันทึก';syncSigner();if(e.target.dataset.dcField){const b=boxes.find(b=>b.key===e.target.name);resize(e.target,b);}};
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;const button=form.querySelector('[type=submit]');button.disabled=true;
  try{
   const fields={...stored};for(const b of boxes)fields[b.key]=form.elements[b.key].value;
   const data={fields,changes:choices.filter(([key])=>form.elements['choice-'+key].checked).map(([key])=>key)},now=new Date().toISOString();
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
