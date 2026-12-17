(()=>{
const defaultHost=document.getElementById('pack-panel-8');let host=defaultHost,current,dirty=false,busy=false,pdfUrl=null;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TEMPLATE={"intro": "หนังสือฉบับนี้จัดทำขึ้นเพื่อให้สอดคล้องกับหลักปฏิบัติสากลที่เกี่ยวข้องกับการแสดงความไม่มีส่วนได้ส่วนเสียในกิจกรรมการ รับรองของ บริษัท โกลเด้น อินเตอร์เนชั่นแนล เซอร์ติฟิเคชั่น (ไทยแลนด์) จำกัด โดยมีผลบังคับใช้กับบุคคลที่เกี่ยวข้อง ได้แก่ บุคคลใน คณะกรรมการความเป็นกลาง คณะกรรมการตัดสินให้การรับรอง ผู้พิจารณาอุทธรณ์ หรือในคณะทำงานที่ได้รับการแต่งตั้งจากบริษัทฯ เจ้าหน้าที่ที่เกี่ยวข้อง ผู้ได้รับการแต่งตั้ง/ว่าจ้างจากบริษัทฯ เพื่อดำเนินการและได้รับเอกสารและข้อมูลต่างๆ ในกิจกรรมการรับรองของ บริษัทฯ รวมทั้งบุคคลอื่นใดที่เกี่ยวข้องกับบริษัทฯ ที่จะเข้าถึงข้อมูลของผู้ยื่นคำขอ/ผู้ได้รับการรับรองของบริษัทฯ", "criteria": ["(1)       เคยทำงาน หรือ ให้คำปรึกษากับผู้ยื่นคำขอ/ผู้ได้รับการรับรอง ที่มาดำเนินการขอการรับรองในระยะเวลา 2 ปีที่ผ่านมา หรือ ที่ได้มีการผูกพันไว้ล่วงหน้าแล้ว", "(2)       ผู้ยื่นคำขอ/ผู้ได้รับการรับรอง เป็นสมาชิกโดยตรงในครอบครัว", "(3)       เป็นผู้ถือหุ้น หรือ เคยเป็นผู้ถือหุ้น หรือ สมาชิกโดยตรงในครอบครัวเป็นผู้ถือหุ้น หรือ เคยเป็นผู้ถือหุ้นในองค์กรที่มายื่น ขอการรับรอง", "(4)       มีสมาชิกโดยตรงในครอบครัวมีตำแหน่งกรรมการ หรือ เป็นกรรมการในองค์กรที่มายื่นขอการรับรอง", "(5)       เป็นวิทยากรสอนภายใน (In house Training) ให้กับบริษัทหรือองค์กรที่มายื่นขอการรับรอง"], "none": "ไม่มีความสัมพันธ์ หรือ มีส่วนได้ส่วนเสีย (Conflict of interest) กับผู้ยื่นคำขอ/ผู้ได้รับการรับรอง", "context": "(ซึ่งเป็นบุคคล/หน่วยงานที่ข้าพเจ้าได้รับมอบหมายงานในครั้งนี้) ทั้งในอดีต ปัจจุบัน และ ไม่มีการผูกพันไว้ล่วงหน้า", "has": "เป็นผู้มีส่วนได้ส่วนเสียกับผู้สมัคร/ผู้ได้รับการรับรอง", "explain": "ซึ่งเป็นบุคคล/หน่วยงานที่ข้าพเจ้าได้รับมอบหมายงาน โดยมีความสัมพันธ์ ดังนี้ (อธิบายความสัมพันธ์ และ ช่วงเวลาที่เกี่ยวข้อง กับบุคคล/หน่วยงานที่ขอรับการรับรอง)", "closing": ["หากข้าพเจ้ามีความเกี่ยวข้องกับบุคคล/หน่วยงานใด แม้จะไม่ได้เป็นการเกี่ยวข้องกับบุคคล/หน่วยงาน ที่ข้าพเจ้าได้รับมอบหมาย งานโดยตรง แต่มีโอกาสที่จะทำให้เกิดผลกระทบต่อความเป็นกลางในการปฏิบัติงานให้กับบริษัทฯ ในครั้งนี้ ข้าพเจ้าจะแจ้งให้บริษัทฯ ทราบ ก่อนการรับมอบหมายงาน", "นอกจากนี้ ข้าพเจ้าขอยืนยันว่าจะไม่รับสินบนว่าจ้าง และจะปฏิบัติงานโดยปราศจากผลประโยชน์ทางการค้า การเงิน และ ไม่อยู่ ภายใต้แรงกดดันใดๆ ที่จะมีอิทธิพลต่อการดำเนินงาน", "กรณีที่ข้าพเจ้าได้รับมอบหมายให้เป็นผู้ตรวจประเมิน คณะกรรมการตัดสินให้การรับรอง การให้การรับรอง การปฎิเสธไม่ให้การ รับรอง การคงไว้ การต่ออายุการรับรอง การพักใช้ การคืนสิทธิ์ การเพิกถอน และยกเลิกการรับรอง หรือ การตัดสินกรณีร้องเรียน อุทธรณ์ ต่อบุคคล/หน่วยงานใดใดที่ข้าพเจ้า หรือ สมาชิกในครอบครัวเคยมีความสัมพันธ์ตามที่ระบุข้างต้น หรือ เป็นคู่แข่งกับบุคคล/หน่วยงานที่ ข้าพเจ้า หรือ สมาชิกในครอบครัวของข้าพเจ้ามีความสัมพันธ์ ข้าพเจ้าจะแจ้งให้บริษัทฯ ทราบก่อนรับมอบหมายงาน"]};
// Office witness policy
const WITNESS_NAMES=Object.freeze(['นางสาวนิชาภา บุตรน้อย','นางสาววินิตา เนตรวิจิตร','นางสาวปาริฉัตร สมรูป','นางสาวเมธาวี ทัดภู่','นางสาววาสิณีย์ สมสกุล','นางสาวณภาไร พรมศักดิ์','นางสาวอริยา ศรีลากลาง','นางสาวนุชจรี เสนาะจำนงค์']);
// Only resolve a unique, fully identified person on the office witness roster.
function witnessKey(value){
 const clean=String(value||'').normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').trim().replace(/\s+/g,' ');
 const full=window.GicAuditPeople?.fullName(clean)||clean;
 return full.replace(/^(?:นางสาว|น\s*\.\s*ส\s*\.?)/,'').replace(/\s+/g,'');
}
function witnessAccount(value){
 const key=witnessKey(value);
 if(!key||!WITNESS_NAMES.some(n=>witnessKey(n)===key))return null;
 const contacts=window.GicAccounts?.auditContacts?.()||[];
 const ids=new Set(contacts.filter(p=>p.id&&witnessKey(p.name)===key).map(p=>p.id));
 return ids.size===1?[...ids][0]:null;
}
Object.assign(GicSigningIdentity,{witnessNames:WITNESS_NAMES,witnessAccount,witnessKey});
// End office witness policy
const ROLES=[['Lead Auditor','หัวหน้าผู้ตรวจประเมิน'],['Auditor1','ผู้ตรวจประเมิน'],['Auditor2','ผู้ตรวจประเมิน'],['Auditor3','ผู้ตรวจประเมิน'],['Trainee Auditor','ผู้ตรวจประเมินฝึกหัด'],['Technical','ผู้เชี่ยวชาญ'],['Observer','ผู้สังเกตการณ์']];
function participants(job){const team=job.team||{};const people=ROLES.flatMap(([base,role])=>GicAuditPlan.teamRoleKeys(team,base).filter(key=>team[key]).map(key=>({key,name:team[key],role})));return people.length?people:[{key:'declarant',name:'',role:''}];}
function issueDate(job){const value=job.confirmedAt;if(!value||!Number.isFinite(Date.parse(value)))return '';return new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(value));}
function defaults(record,job,client={}){const a=GicAuditPlan.automatic(record,job,client),v={};for(const p of participants(job)){v[p.key+'_name']=p.name;v[p.key+'_role']=p.role;v[p.key+'_affiliation']='บริษัท โกลเด้น อินเตอร์เนชั่นแนล เซอร์ติฟิเคชั่น (ไทยแลนด์) จำกัด';v[p.key+'_relationship']=p.role;v[p.key+'_company']=a.company;}return v;}
function fingerprint(job){const {reportCompletion,driveSteps,auditPlan,auditConfirmation,auditChecklist,auditAttendance,auditDataConfirmation,auditImpartiality,auditReport,auditMatrix,auditPhotoPermission,auditMajorNC,updatedAt,auditPackStatus,...data}=job;return JSON.stringify(data);}
function saveToRecord(record,slot,number,expected,data,now){const job=record.auditJobs?.[slot];if(!job||job.number!==number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิด Audit Job ใหม่');if(fingerprint(job)!==expected.job||JSON.stringify(job.auditImpartiality||{})!==expected.document)throw Error('ข้อมูลเปลี่ยนจากหน้าอื่น กรุณาเปิดงานใหม่ก่อนบันทึก');return {...record,auditJobs:{...record.auditJobs,[slot]:{...job,auditImpartiality:{...data,updatedAt:now}}}};}
function canLeave(){if(busy)return false;if(dirty&&!confirm('ส่วนได้ส่วนเสียมีข้อมูลที่ยังไม่บันทึก ต้องการออกจากงานนี้หรือไม่?'))return false;dirty=false;return true;}
// Coordinates are PDF points from the top left of the original FM-24-04 page.
const formWidth=595.32,formHeight=842.04;
const slots={
 documentNumber:[489,63.7,64],name:[79,318.1,255],role:[367,318.1,185],
 affiliation:[134,333.8,417],relationship:[400,349.7,152],
 company:[85,411.9,464],conflictCompany:[270,446.4,273],details:[219,478.1,331],
 signature:[198,688.1,172],printedName:[197,703.9,166],signedDate:[219,719.7,144],
 witness1:[90,747.6,171],witness1Name:[89,763.4,166],witness1Date:[114,779.3,142],
 witness2:[341,747.6,172],witness2Name:[340,763.4,167],witness2Date:[365,779.3,143],
 none:[50.2,396.1,10.3],conflict:[50.2,446.4,10.3]
};
// Keep the ink on the signing line and the original baselines for names and dates.
const signatureHeight=22*1.2;
const signatureCenter=y=>y-signatureHeight/2;
const loadingInk=new WeakMap();
function fieldPosition(slot){
 const [x,y,width]=slots[slot],checkbox=slot==='none'||slot==='conflict';
 const ink=slot==='signature'||slot==='witness1'||slot==='witness2';
 const height=ink?signatureHeight:checkbox?10.5:16;
 const top=checkbox?y-10.5:(ink?signatureCenter(y):y-7.5)-height/2;
 return 'left:'+100*x/formWidth+'%;top:'+100*top/formHeight+
  '%;width:'+100*width/formWidth+'%;height:'+100*height/formHeight+'%';
}
function syncName(root,input){
 const key=input.dataset?.ciField;if(!key?.endsWith('_name'))return;
 root.querySelectorAll('[data-ci-field]').forEach(n=>{if(n!==input&&n.dataset.ciField===key)n.value=input.value;});
}
function witnessLoader(record,job,slot,options){
 const requests=new Map();
 return name=>{
  const id=GicSigningIdentity.witnessAccount(name);
  if(!id)return Promise.resolve({message:'ไม่พบบัญชีพยานที่ตรงกัน'});
  if(requests.has(id))return requests.get(id);
  // Preview uses browser profiles. Central profiles are fetched for this document only.
  const request=(async()=>{
   if(window.GicCloud?.preview||!window.GicCloud?.api){
    return {image:GicSigning.profiles()['account:'+id]?.image||''};
   }
   return GicCloud.api('impartiality-witness',{
    requestId:record.id,slot:String(slot),number:job.number,
    documentNumber:options.documentNumber||'',witness:name
   });
  })();
  requests.set(id,request);
  request.catch(()=>requests.delete(id));
  return request;
 };
}
function refreshSignatures(form,lookup,witness){
 const names=new Map(Array.from(form.querySelectorAll('[data-ci-field]'),n=>[n.dataset.ciField,n.value]));
 for(const label of form.querySelectorAll('[data-ci-printed-witness]')){
  label.textContent=names.get(label.dataset.ciPrintedWitness)||'';
 }
 for(const line of form.querySelectorAll('[data-ci-signature]')){
  const name=names.get(line.dataset.ciSignature)||'';
  const picker=line.parentElement.querySelector('[data-ci-witness]');
  if(picker)picker.classList.toggle('ci-picked',!!name);
  if(line.dataset.forName===name)continue;
  line.dataset.forName=name;
  line.replaceChildren();
  loadingInk.delete(line);
  if(!name)continue;
  const show=({image:src,message})=>{
   if(line.dataset.forName!==name)return;
   if(!src){if(picker)line.textContent=message||'ยังไม่มีลายเซ็น';return;}
   const image=document.createElement('img');
   image.alt='ลายเซ็น '+name;
   image.onerror=()=>{if(image.parentElement===line)line.textContent='โหลดลายเซ็นไม่สำเร็จ';};
   image.src=src;line.replaceChildren(image);
  };
  if(!picker){show({image:lookup(name)});continue;}
  line.textContent='กำลังโหลดลายเซ็น…';
  const loading=witness(name).then(show).catch(()=>show({message:'โหลดลายเซ็นไม่สำเร็จ'}));
  loadingInk.set(line,loading);
 }
}
function adjustFields(){
 for(const box of host.querySelectorAll('[data-slot]')){
  const node=box.firstElementChild;if(!node||node.hasAttribute('data-ci-choice')||node.hasAttribute('data-ci-signature')||!box.clientWidth)continue;
  const value=('value' in node?node.value:node.textContent)||node.placeholder||'';
  const ctx=measure||(measure=document.createElement('canvas').getContext('2d'));
  const size=18;ctx.font=size+'px GICDocumentThai';
  const room=box.clientWidth-4;
  box.style.setProperty('--ci-text-size',Math.min(size,size*room/Math.max(ctx.measureText(value.replace(/\s+/g,' ')).width,1))+'px');
 }
}
let measure;
function resize(){adjustFields();}
function allowedWitness(name){return !/อิสรีย์/.test(String(name||''))&&!['admin','akedesign'].includes(String(name||'').trim().toLowerCase());}
function syncWitness(root,select){
 const suffix=select.dataset.ciWitness.match(/_witness[12]Name$/)?.[0];if(!suffix)return;
 const value=allowedWitness(select.value)?select.value:'';
 root.querySelectorAll('[data-ci-witness]').forEach(n=>{if(n.dataset.ciWitness.endsWith(suffix))n.value=value;});
}
function render(record,job,slot,options={}){if(pdfUrl){URL.revokeObjectURL(pdfUrl);pdfUrl=null;}host=options.host||defaultHost;const client=typeof readClients==='function'?readClients().find(c=>String(c.id)===String(record.clientId))||{}:{};const a=GicAuditPlan.automatic(record,job,client),saved=job.auditImpartiality||{},values={...defaults(record,job,client),...(saved.fields||{})};current={id:record.id,slot:String(slot),number:job.number,expected:{job:fingerprint(job),document:JSON.stringify(saved)}};dirty=false;host.classList.add('audit-impartiality-panel');
const people=options.people||participants(job),target={slot:String(slot),number:job.number};
for(const p of people){
 const number=options.documentNumber||GicImpartialityRegister.issuedFor(record,target,p);
 values[p.key+'_documentNumber']=number||'';
 let date=options.issuedDate;
 if(options.meeting)date=options.issuedDate??issueDate(job);
 else if(date==null){
  const timestamp=number?GicImpartialityRegister.issuedAtFor(record,target,p):new Date().toISOString();
  date=GicImpartialityRegister.issueDate(timestamp);
 }
 for(const suffix of ['signedDate','witness1Date','witness2Date'])values[p.key+'_'+suffix]=options.meeting&&options.readOnly?(saved.fields?.[p.key+'_'+suffix]??date):date;
}
// A job uses one pair of witnesses, controlled from its first declaration.
if(!options.meeting&&!options.readOnly&&people.length){for(const n of [1,2]){const suffix='_witness'+n+'Name',name=values[people[0].key+suffix]||'';for(const p of people)values[p.key+suffix]=allowedWitness(name)?name:'';}}
for(const key of Object.keys(values)){if(/_witness[12]Name$/.test(key)&&!allowedWitness(values[key])&&!options.readOnly)values[key]='';}
const lookup=GicSigningIdentity.signatureLookup(),witness=witnessLoader(record,job,slot,options);
const pages=people.map((p,index)=>{
 const key=p.key;
 const get=suffix=>String(values[key+'_'+suffix]??'');
 const place=(slot,control)=>`<div class="ci-slot" data-slot="${slot}" style="${fieldPosition(slot)}">${control}</div>`;
 const input=(slot,suffix,label)=>{
  const attrs=`data-ci-field="${esc(key+'_'+suffix)}" aria-label="${esc(label)} ผู้แสดงตน ${index+1}"`;
  return place(slot,suffix==='details'?`<textarea rows="1" wrap="off" ${attrs}>${esc(get(suffix))}</textarea>`:
   `<input type="text" ${attrs} value="${esc(get(suffix))}">`);
 };
 const choice=(value,label)=>place(value,`<input type="checkbox" name="ci-choice-${index}" data-ci-choice="${esc(key)}" value="${value}" aria-label="${esc(label)}" ${get('declaration')===value?'checked':''}>`);
 const signature=place('signature',`<span data-ci-signature="${esc(key+'_name')}"></span>`)+
  input('printedName','name','ชื่อผู้แสดงตน')+input('signedDate','signedDate','วันที่ผู้แสดงตน');
 const witnesses=[1,2].map(n=>{
  const slot='witness'+n,suffix=slot+'Name',nameKey=key+'_'+suffix;
  const name=options.readOnly||allowedWitness(get(suffix))?get(suffix):'';
  const list=[...new Set([...WITNESS_NAMES,...(name?[name]:[])])];
  const select=`<select data-native-select data-ci-field="${esc(nameKey)}" data-ci-witness="${esc(nameKey)}" aria-label="ชื่อพยาน ${n} ผู้แสดงตน ${index+1}" ${!options.meeting&&index>0?'disabled title="ใช้พยานเดียวกับใบแรกของ Job"':''}><option value="">เลือกพยาน</option>${list.map(v=>`<option value="${esc(v)}" ${v===name?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
  return place(slot,`<span data-ci-signature="${esc(nameKey)}" aria-live="polite"></span>`+select)+
   place(suffix,`<span data-ci-printed-witness="${esc(nameKey)}"></span>`)+input(slot+'Date',slot+'Date','วันที่พยาน '+n);
 }).join('');
 const context=options.meeting?`<span data-ci-activity>${esc(options.activityLabel||'ประชุม')}</span>`:esc('Job '+a.number);
 return `<div class="ci-toolbar ci-person-toolbar"><span>${[context,esc(get('name')),esc(get('documentNumber'))].filter(Boolean).join(' · ')}</span></div>
 <article class="ci-sheet ci-original" aria-label="หนังสือแสดงความไม่มีส่วนได้ส่วนเสีย ผู้แสดงตน ${index+1}">
 <img class="ci-original-page" src="assets/fm-24-04-r00.svg" alt="หนังสือแสดงความไม่มีส่วนได้ส่วนเสีย FM-24-04 REV.00 (03/10/65)">
 <div class="ci-transcript">${[TEMPLATE.intro,...TEMPLATE.criteria,TEMPLATE.none,TEMPLATE.context,TEMPLATE.has,TEMPLATE.explain,...TEMPLATE.closing].map(line=>`<p>${esc(line)}</p>`).join('')}</div>
 ${input('documentNumber','documentNumber','เลขที่หนังสือ')}${input('name','name','ข้าพเจ้า')}${input('role','role','ตำแหน่ง')}
 ${input('affiliation','affiliation','สังกัดหน่วยงาน/บริษัท')}${input('relationship','relationship','ความสัมพันธ์กับ GIC')}
 ${choice('none',TEMPLATE.none)}${choice('conflict',TEMPLATE.has)}
 ${input(get('declaration')==='conflict'?'conflictCompany':'company','company','บริษัทลูกค้า')}
 ${input('details','details','รายละเอียดส่วนได้ส่วนเสีย')}${signature}${witnesses}</article>`;
}).join('');
const actionStyle=options.readOnly?' data-gic-action="save-pdf"':options.meeting?' data-gic-action':'';
const registerArrow=options.meeting?'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>':'';
host.innerHTML=`<form class="ci-form"><div class="ci-toolbar"><span>ส่วนได้ส่วนเสีย · A4 · ${people.length} ฉบับ</span><div><button type="button" data-ci-pdf${actionStyle}>${options.readOnly?'บันทึกเป็น PDF':'บันทึก PDF'}${people.length>1?' รวมทุกคน':''}</button>${options.readOnly?'':`<button type="submit"${actionStyle}>${options.meeting&&!options.documentNumber?'ส่งเข้าทะเบียน':'บันทึก'}${registerArrow}</button>`}</div><span data-ci-message role="status"></span></div><div class="ci-workspace">${pages}</div></form>`;
host.querySelectorAll('[data-ci-field]').forEach(n=>{if(n.dataset.ciField.endsWith('_documentNumber'))n.placeholder='รอส่งเข้าทะเบียน';if(/_(documentNumber|signedDate|witness[12]Date)$/.test(n.dataset.ciField))n.readOnly=true;});const form=host.querySelector('form'),message=host.querySelector('[data-ci-message]');refreshSignatures(form,lookup,witness);form.querySelector('[data-ci-pdf]').onclick=event=>{
 if(!options.readOnly&&options.meeting&&!options.isSaved()){message.textContent='กรุณาส่งเข้าทะเบียนเพื่อรับเลขหนังสือก่อนดาวน์โหลด PDF';return;}
 downloadDocument(event.currentTarget);
};
if(options.readOnly){
 form.onsubmit=e=>e.preventDefault();
 form.querySelectorAll('textarea,input[type=text]').forEach(n=>n.readOnly=true);
 form.querySelectorAll('[data-ci-choice],select').forEach(n=>n.disabled=true);
 requestAnimationFrame(resize);document.fonts?.ready.then(resize);
 return;
}
form.oninput=e=>{syncName(host,e.target);
 if(e.target.matches('[data-ci-choice]')){
  const sheet=e.target.closest('.ci-sheet');
  for(const choice of sheet.querySelectorAll('[data-ci-choice]')){
   if(e.target.checked&&choice!==e.target)choice.checked=false;
   choice.removeAttribute('aria-invalid');
  }
  const box=sheet.querySelector('[data-ci-field$="_company"]').parentElement;
  box.dataset.slot=e.target.checked&&e.target.value==='conflict'?'conflictCompany':'company';
  box.style.cssText=fieldPosition(box.dataset.slot);
 }
 dirty=true;message.textContent='มีข้อมูลที่ยังไม่บันทึก';if(e.target.dataset.ciField?.endsWith('_name'))refreshSignatures(form,lookup,witness);adjustFields();};form.querySelectorAll('[data-ci-witness]').forEach(select=>{select.onchange=()=>{dirty=true;message.textContent='มีข้อมูลที่ยังไม่บันทึก';syncWitness(form,select);refreshSignatures(form,lookup,witness);adjustFields();};});form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const button=form.querySelector('[type="submit"]');button.disabled=true;message.textContent='กำลังบันทึก…';try{const data={fields:{...Object.fromEntries([...host.querySelectorAll('[data-ci-field]')].map(n=>[n.dataset.ciField,n.value])),...Object.fromEntries([...host.querySelectorAll('[data-ci-choice]:checked')].map(n=>[n.dataset.ciChoice+'_declaration',n.value]))},changes:[...host.querySelectorAll('[data-ci-change]:checked')].map(n=>n.dataset.ciChange)},now=new Date().toISOString();if(options.meeting){await options.save(data,host);dirty=false;message.textContent='บันทึกหนังสือเข้าทะเบียนแล้ว';busy=false;options.onSaved?.();return;}const result=await GicSigning.update(current.id,r=>saveToRecord(r,current.slot,current.number,current.expected,data,now));current.expected.document=JSON.stringify({...data,updatedAt:now});dirty=false;message.textContent='บันทึกแบบส่วนได้ส่วนเสียแล้ว';GicImpartialityRegister.mount(result,result.auditJobs[current.slot],current.slot);}catch(error){message.textContent=error.message;}finally{busy=false;button.disabled=false;}};requestAnimationFrame(resize);document.fonts?.ready.then(resize);
}
async function downloadDocument(button){
if(busy)return;const pages=[...host.querySelectorAll('.ci-sheet')];if(!pages.length)return;
const status=button.closest('.ci-toolbar').querySelector('[role=status]');
const missing=[];
for(const [index,sheet] of pages.entries()){
 if(sheet.querySelector('[data-ci-choice]:checked'))continue;
 missing.push(sheet.querySelector('[data-ci-field$="_name"]').value.trim()||'ผู้แสดงตนคนที่ '+(index+1));
 sheet.querySelectorAll('[data-ci-choice]').forEach(choice=>choice.setAttribute('aria-invalid','true'));
}
if(missing.length){
 status.textContent='กรุณาระบุสถานะส่วนได้ส่วนเสียของผู้แสดงตนให้ครบทุกคนก่อนบันทึก PDF — ยังไม่ได้เลือก: '+missing.join(', ');
 return;
}
busy=true;const controls=[...host.querySelectorAll('button,input,textarea,select')].map(n=>[n,n.disabled]);controls.forEach(([n])=>n.disabled=true);status.textContent='กำลังสร้าง PDF…';
try{
const page=pages[0],name=page.querySelector('[data-ci-field$="_name"]').value,number=page.querySelector('[data-ci-field$="_documentNumber"]').value;
const filename=(pages.length>1?'ส่วนได้ส่วนเสีย Job '+current.number+' รวม '+pages.length+' คน':'ส่วนได้ส่วนเสีย '+number+' '+name+' '+current.number).replace(/[\\/:*?"<>|]/g,'-')+'.pdf';
const {PDFDocument}=await import('./vendor/pdf-template-lib.mjs');
const response=await fetch('assets/fm-24-04-r00.pdf');if(!response.ok)throw Error('โหลดต้นฉบับ FM-24-04 ไม่สำเร็จ');
const original=await PDFDocument.load(await response.arrayBuffer()),pdf=await PDFDocument.create();
await document.fonts.load('18px GICDocumentThai','ผู้แสดงตน');
const template=await pdf.embedPage(original.getPage(0));
for(const sheet of pages){
 const output=pdf.addPage([formWidth,formHeight]);output.drawPage(template);
 const canvas=document.createElement('canvas'),scale=3;
 canvas.width=Math.ceil(formWidth*scale);canvas.height=Math.ceil(formHeight*scale);
 const pen=canvas.getContext('2d');pen.scale(scale,scale);pen.fillStyle=pen.strokeStyle='#162f54';
 for(const box of sheet.querySelectorAll('[data-slot]')){
  const slot=box.dataset.slot,control=box.firstElementChild,[x,y,width]=slots[slot];
  if(control.hasAttribute('data-ci-signature')){
   await loadingInk.get(control);
   const image=control.querySelector('img');
   if(image){
    await image.decode();
    const ratio=Math.min((width-4)/image.naturalWidth,signatureHeight/image.naturalHeight);
    const w=image.naturalWidth*ratio,h=image.naturalHeight*ratio;
    pen.drawImage(image,x+(width-w)/2,signatureCenter(y)-h/2,w,h);
   }
   continue;
  }
  if(control.hasAttribute('data-ci-choice')){
   if(control.checked){pen.lineWidth=1.4;pen.beginPath();pen.moveTo(x+1.7,y-6);pen.lineTo(x+4.1,y-3);pen.lineTo(x+8.8,y-9.6);pen.stroke();}
   continue;
  }
  const value=('value' in control?control.value:control.textContent).trim().replace(/\s+/g,' ');
  if(!value)continue;
  const center=box.matches('[data-slot^="witness"],[data-slot="signature"],[data-slot="printedName"],[data-slot="signedDate"]');
  pen.font='13.5px GICDocumentThai';const size=Math.min(13.5,13.5*(width-3)/Math.max(1,pen.measureText(value).width));
  pen.font=size+'px GICDocumentThai';pen.textAlign=center?'center':'left';
  pen.fillText(value,x+(center?width/2:1.5),y-2.3,width-3);
 }
 const ink=await pdf.embedPng(canvas.toDataURL('image/png'));
 output.drawImage(ink,{x:0,y:0,width:formWidth,height:formHeight});
}
const blob=new Blob([await pdf.save()],{type:'application/pdf'});if(!blob.size)throw Error('ไฟล์ PDF ว่าง กรุณาลองใหม่');
if(pdfUrl)URL.revokeObjectURL(pdfUrl);pdfUrl=URL.createObjectURL(blob);
status.textContent='PDF พร้อมแล้ว · '+pages.length+' ฉบับในไฟล์เดียว ';
const download=document.createElement('a');download.href=pdfUrl;download.download=filename;download.textContent='ดาวน์โหลดไฟล์ PDF';download.style.cssText='display:inline-block;margin:8px;padding:10px 16px;border-radius:8px;background:#203440;color:#fff;text-decoration:none';
const open=document.createElement('a');open.href=pdfUrl;open.target='_blank';open.rel='noopener';open.textContent='เปิด PDF ในแท็บใหม่';open.style.cssText='display:inline-block;margin:8px;text-decoration:underline';
status.append(download,open);
// Keep real file links available when embedded browsers suppress automatic saves.
download.click();
}catch(error){status.textContent='สร้าง PDF ไม่สำเร็จ: '+error.message;}finally{controls.forEach(([n,disabled])=>n.disabled=disabled);busy=false;}
}

new MutationObserver(()=>{if(host===defaultHost&&!host.hidden)requestAnimationFrame(resize);}).observe(defaultHost,{attributes:true,attributeFilter:['hidden']});window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});window.GicAuditImpartiality={syncName,syncWitness,allowedWitness,witnessNames:WITNESS_NAMES,restoreHost:()=>{host=defaultHost;current=null;dirty=false;},markDirty:()=>{dirty=true;},render,canLeave,isBusy:()=>busy,hasUnsaved:()=>dirty,participants,saveToRecord,fingerprint,defaults};
})();
