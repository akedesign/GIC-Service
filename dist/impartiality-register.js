(()=>{
const company='บริษัท โกลเด้น อินเตอร์เนชั่นแนล เซอร์ติฟิเคชั่น (ไทยแลนด์) จำกัด';
function documents(record,target){const value=record.impartialityDocuments?.[target.slot];return value?.number===target.number?value.people||{}:{};}
const bangkokYear=new Intl.DateTimeFormat('en-US-u-ca-buddhist',{timeZone:'Asia/Bangkok',year:'2-digit'});
function issueYear(now){return bangkokYear.formatToParts(new Date(now)).find(part=>part.type==='year').value;}
// Only issued documents participate in the annual register. Older drafts may have a reserved number.
function issuedNumbers(all){
 const used=new Set();
 for(const r of all){
  if(r.kind==='impartiality-meeting'&&r.documentNumber)used.add(r.documentNumber);
  for(const submission of Object.values(r.impartialitySubmissions||{}))
   for(const row of submission.rows||[])used.add(row.number);
  for(const group of Object.values(r.impartialityDocuments||{}))
   for(const doc of Object.values(group.people||{}))if(doc.issued)used.add(doc.number);
 }
 return used;
}
function nextSerial(used,yy,start=1){
 const prefix='ส-'+yy+'-';
 let n=start;
 while(n<=99999&&used.has(prefix+String(n).padStart(5,'0')))n++;
 return n;
}
function numberIssuer(used,yy){
 let next=typeof window!=='undefined'?window.GicCloud?.numberFloor?.('impartiality:'+yy)||1:1;
 return ()=>{
  next=nextSerial(used,yy,next);
  if(next>99999)throw Error('เลขหนังสือประจำปีเต็มแล้ว');
  const number='ส-'+yy+'-'+String(next++).padStart(5,'0');
  used.add(number);
  return number;
 };
}
function personRef(p){return JSON.stringify([p.key,p.name]);}
function matchesFile(file,p,doc){
 const refs=file.covers||[];
 if(refs.includes(personRef(p)))return true;
 const legacyNumber=doc?.issued?doc.legacyCover:doc?.number;
 return doc?.name===p.name&&!!legacyNumber&&refs.includes(legacyNumber);
}
function issuedFor(record,target,p){
 const doc=documents(record,target)[p.key];if(!doc||doc.name!==p.name)return null;
 const sent=record.impartialitySubmissions?.[target.slot];
 return (doc.issued||sent?.number===target.number&&sent.rows?.some(row=>row.number===doc.number))?doc.number:null;
}
function files(record,target){const e=record.auditEvidence?.[target.slot];return e?.number===target.number?e.documents?.impartiality||[]:[];}
function covered(record,target,people){const docs=documents(record,target),attachments=files(record,target);return people.length>0&&people.every(p=>attachments.some(f=>matchesFile(f,p,docs[p.key])));}
const issueDateFormatter=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'2-digit',year:'numeric'});
function issueDate(value){
 return value&&Number.isFinite(Date.parse(value))?issueDateFormatter.format(new Date(value)):'';
}
function issuedAtFor(record,target,person){
 const number=issuedFor(record,target,person);
 if(!number)return null;
 const submission=record.impartialitySubmissions?.[target.slot];
 return documents(record,target)[person.key].issuedAt||
  (submission?.number===target.number&&submission.rows?.some(r=>r.number===number)?submission.submittedAt:null);
}
function removeFile(record,target,id){const job=record.auditJobs?.[target.slot];if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้ กรุณาเปิดงานใหม่');const entries=files(record,target);if(!entries.some(f=>f.id===id))return record;const e=record.auditEvidence[target.slot],submissions={...record.impartialitySubmissions};if(submissions[target.slot]?.number===target.number){
  const numbers=new Set(submissions[target.slot].rows.map(row=>row.number));
  const group=record.impartialityDocuments?.[target.slot];
  if(group?.number===target.number){
   const people=Object.fromEntries(Object.entries(group.people||{}).map(([key,doc])=>[key,numbers.has(doc.number)?{...doc,issued:true,issuedAt:doc.issuedAt||submissions[target.slot].submittedAt,legacyCover:doc.issued?doc.legacyCover:doc.number}:doc]));
   record={...record,impartialityDocuments:{...record.impartialityDocuments,[target.slot]:{...group,people}}};
  }
  delete submissions[target.slot];
 }return {...record,impartialitySubmissions:submissions,auditEvidence:{...record.auditEvidence,[target.slot]:{...e,documents:{...e.documents,impartiality:entries.filter(f=>f.id!==id)}}}};}
function formatDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';const [y,m,d]=value.split('-');return d+'/'+m+'/'+(Number(y)+543);}
function submit(record,all,target,people,now,by){const job=record.auditJobs?.[target.slot];if(!job||job.number!==target.number||job.status!=='confirmed')throw Error('ไม่พบงานนี้');if(target.team!==undefined&&JSON.stringify(job.team||{})!==target.team)throw Error('ทีมผู้ตรวจเปลี่ยน กรุณาเปิดงานใหม่');if(JSON.stringify(job.auditImpartiality||{})!==target.document)throw Error('เอกสารเปลี่ยน กรุณาเปิดงานใหม่');const previous=record.impartialitySubmissions?.[target.slot];if(previous?.number===target.number)return record;if(!covered(record,target,people))throw Error('กรุณาอัปโหลดเอกสารให้ครบทุกผู้แสดงตน');if(!job.auditImpartiality?.updatedAt)throw Error('กรุณาบันทึกแบบส่วนได้ส่วนเสียก่อนส่ง');const fields=job.auditImpartiality.fields||{},docs=documents(record,target),date=formatDate(job.startDate),end=formatDate(job.endDate);const issue=numberIssuer(issuedNumbers(all),issueYear(now)),assigned={...docs};
 const numberedFields={...fields};
 for(const p of people){
  const old=docs[p.key],number=issuedFor(record,target,p)||issue();
  const issuedAt=issuedAtFor(record,target,p)||now;
  assigned[p.key]={name:p.name,number,issued:true,issuedAt,legacyCover:old?.name===p.name?(old.issued?old.legacyCover:old.number):undefined};
  numberedFields[p.key+'_documentNumber']=number;
  for(const suffix of ['signedDate','witness1Date','witness2Date'])numberedFields[p.key+'_'+suffix]=issueDate(issuedAt);
 }
 const rows=people.map(p=>{const get=k=>String(fields[p.key+'_'+k]||'').trim();if(!get('name'))throw Error('กรุณากรอกชื่อผู้แสดงตนให้ครบ');if(!['none','conflict'].includes(get('declaration')))throw Error('กรุณาติ๊กความสัมพันธ์ให้ครบทุกผู้แสดงตน');if(get('declaration')==='conflict'&&!get('details'))throw Error('กรุณาระบุรายละเอียดส่วนได้ส่วนเสีย');return {number:assigned[p.key].number,name:get('name'),affiliation:get('affiliation')||company,role:get('role')||p.role,issuedAt:assigned[p.key].issuedAt,date:issueDate(assigned[p.key].issuedAt),audit:true,meeting:false,decision:false,other:false,relationship:get('company'),notes:date+(end&&end!==date?' – '+end:''),document:{person:{...p},fields:{...numberedFields},job:{number:job.number,team:{...job.team},confirmedAt:job.confirmedAt,startDate:job.startDate,endDate:job.endDate,company:job.company}}};});return {...record,impartialityDocuments:{...record.impartialityDocuments,[target.slot]:{number:target.number,people:assigned}},impartialitySubmissions:{...record.impartialitySubmissions,[target.slot]:{number:target.number,rows,submittedAt:now,by}}};}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function mount(record,job,slot){const host=document.getElementById('pack-panel-8');host.querySelector('.ci-evidence')?.remove();const people=GicAuditImpartiality.participants(job),target={slot:String(slot),number:job.number,document:JSON.stringify(job.auditImpartiality||{}),team:JSON.stringify(job.team||{})},docs=documents(record,target),sent=record.impartialitySubmissions?.[slot]?.number===job.number;
 const box=el('section');box.className='audit-evidence ci-evidence';const bar=el('div');bar.className='audit-evidence-heading';const picker=el('input'),select=el('select'),upload=el('button','Upload PDF'),sendButton=el('button',sent?'ส่งเข้าทะเบียนแล้ว':'ส่งไปยังหนังสือแสดงความไม่มีส่วนได้ส่วนเสีย'),message=el('p');picker.type='file';picker.accept='.pdf,application/pdf';picker.hidden=true;select.setAttribute('aria-label','เอกสารของผู้แสดงตน');select.add(new Option('PDF รวมครบทุกผู้แสดงตน','all'));for(const p of people)select.add(new Option([p.name||p.role,issuedFor(record,target,p)].filter(Boolean).join(' • '),p.key));upload.type=sendButton.type='button';upload.disabled=sent;sendButton.disabled=sent||!covered(record,target,people);message.setAttribute('role','status');bar.append(el('strong','เอกสารลงนามส่วนได้ส่วนเสีย'),upload);box.append(bar,select,picker,el('small','เลือกผู้แสดงตนก่อนอัปโหลด • PDF ไม่เกิน '+GicAuditEvidence.pdfLimit.label+' ต่อไฟล์'));
 let busy=false;for(const file of files(record,target)){const row=el('div');row.className='audit-evidence-file';const text=el('div');text.append(el('strong',file.name),el('small',people.filter(p=>matchesFile(file,p,docs[p.key])).map(p=>p.name||p.role).join(', ')||'ยังไม่ระบุผู้แสดงตน'));const view=el('button','View');view.type='button';view.onclick=()=>{if(!(GicCloud.isFile(file.blob))){message.textContent='ไม่พบไฟล์ กรุณาอัปโหลดใหม่';return;}const url=GicCloud.fileUrl(file.blob);window.open(url,'_blank','noopener');setTimeout(()=>URL.revokeObjectURL(url),300000);};const actions=el('div');actions.className='evidence-file-actions';const remove=GicAuditEvidence.deleteControl({name:file.name,warning:sent?'เมื่อลบ ต้องอัปโหลดให้ครบและส่งเข้าทะเบียนอีกครั้ง':'',onDelete:async()=>{if(busy)return false;busy=true;upload.disabled=sendButton.disabled=true;try{return await GicSigning.update(record.id,r=>removeFile(r,target,file.id));}finally{busy=false;upload.disabled=sent;sendButton.disabled=sent||!covered(record,target,people);}},onDone:result=>{mount(result,result.auditJobs[slot],slot);refresh();host.querySelector('.audit-evidence-heading button')?.focus();},onError:error=>{message.textContent='ลบไม่สำเร็จ: '+error.message;}});actions.append(view,remove);row.append(text,actions);if(!people.some(p=>matchesFile(file,p,docs[p.key]))&&!sent){const assign=el('button','ระบุผู้แสดงตน');assign.type='button';assign.onclick=async()=>{if(busy)return;busy=true;try{const covers=selected();const result=await GicSigning.update(record.id,r=>{const e=r.auditEvidence?.[slot];if(e?.number!==job.number)throw Error('ไม่พบไฟล์');return {...r,auditEvidence:{...r.auditEvidence,[slot]:{...e,documents:{...e.documents,impartiality:(e.documents.impartiality||[]).map(f=>f.id===file.id?{...f,covers}:f)}}}};});mount(result,result.auditJobs[slot],slot);}catch(error){message.textContent=error.message;}finally{busy=false;}};row.append(assign);}box.append(row);}
 const progress=people.filter(p=>files(record,target).some(f=>matchesFile(f,p,docs[p.key]))).length;box.append(el('p','อัปโหลดครบ '+progress+' / '+people.length+' ผู้แสดงตน'),sendButton,message);host.prepend(box);
 function selected(){return (select.value==='all'?people:people.filter(p=>p.key===select.value)).map(personRef);}
 upload.onclick=()=>picker.click();const motion=GicPdfUploadMotion.attach(upload,picker,message);picker.onchange=async event=>{const file=event?.droppedFiles?.[0]||picker.files?.[0];if(!file||busy)return;busy=true;upload.disabled=true;motion.begin(file);try{await GicAuditEvidence.validate(file);const item={id:crypto.randomUUID(),name:file.name,size:file.size,blob:new Blob([file],{type:'application/pdf'}),uploadedAt:new Date().toISOString(),by:window.GicAccounts?.current()?.username||'',covers:selected()};const result=await GicSigning.update(record.id,r=>GicAuditEvidence.append(r,target,'impartiality',item));await motion.success();mount(result,result.auditJobs[slot],slot);}catch(error){motion.error();message.textContent='อัปโหลดไม่สำเร็จ: '+error.message;upload.disabled=false;}finally{busy=false;picker.value='';}};
 sendButton.onclick=async()=>{if(busy)return;if(GicAuditImpartiality.hasUnsaved()){message.textContent='กรุณาบันทึกแบบส่วนได้ส่วนเสียก่อนส่ง';return;}busy=true;sendButton.disabled=true;try{const result=await GicSigning.updateWithAll(record.id,(r,all)=>submit(r,all,target,people,new Date().toISOString(),window.GicAccounts?.current()?.username||''));mount(result,result.auditJobs[slot],slot);await refresh();showPage('cert:impartiality');window.GicWorkspace.scrollTo(0,0);}catch(error){message.textContent=error.message;sendButton.disabled=!covered(record,target,people);}finally{busy=false;}};
}
function resolveDocument(item){const {record,slot,number}=item.auditSource,job=record.auditJobs?.[slot];if(!job||job.number!==number)throw Error('ไม่พบงานต้นฉบับของหนังสือนี้');const snapshot=item.document;const key=Object.entries(documents(record,{slot,number})).find(([,doc])=>doc.number===item.number)?.[0];const person=snapshot?.person||(key?GicAuditImpartiality.participants(job).find(p=>p.key===key):null);if(!person)throw Error('ไม่พบหนังสือของผู้แสดงตนนี้');const fields=snapshot?.fields||job.auditImpartiality?.fields||{};return {record,slot,person,job:{...(snapshot?.job||job),auditImpartiality:{fields}},number:item.number};}
function openDocument(item){
 if(!GicAuditImpartiality.canLeave())return;let data;try{data=resolveDocument(item);window.GicPermissions?.assert('impartiality','view',data.record,data.record.auditJobs[data.slot]);}catch(error){alert(error.message);return;}
 const dialog=el('dialog');dialog.className='meeting-impartiality-dialog';dialog.setAttribute('aria-label','หนังสือ '+item.number);const bar=el('div'),title=el('h2','หนังสือ '+item.number),close=el('button','ปิด'),host=el('div');bar.className='meeting-controls';close.type='button';close.dataset.uiClose='';bar.append(title,close);dialog.append(bar,host);document.body.append(dialog);
 GicAuditImpartiality.render(data.record,data.job,data.slot,{host,people:[data.person],documentNumber:item.number,readOnly:true,issuedDate:item.date});host.querySelector('[data-ci-field$="_documentNumber"]').value=item.number;
 close.onclick=()=>{if(GicAuditImpartiality.canLeave())dialog.close();};dialog.addEventListener('cancel',e=>{e.preventDefault();close.click();});dialog.addEventListener('close',()=>{GicAuditImpartiality.restoreHost();dialog.remove();});dialog.showModal();
}
// Older register rows combined the company and the declaration in a single label.
function registerCompany(row,field){
 if(field!=null)return String(field).trim();
 const stored=String(row.relationship||'').split(' • ')[0].trim();
 return stored==='ไม่มีส่วนได้ส่วนเสีย'?'':stored;
}
function auditRow(record,slot,submission,row){
 const key=row.document?.person?.key;
 const issuedAt=row.issuedAt||submission.submittedAt;
 return {...row,date:issueDate(issuedAt),relationship:registerCompany(row,row.document?.fields?.[key+'_company']),
  auditSource:{record,slot,number:submission.number}};
}
function activityCell(selected,label){
 const cell=el('td');cell.className='register-activity-cell';
 if(selected){
  cell.innerHTML='<svg class="register-check" viewBox="0 0 24 24" role="img"><circle cx="12" cy="12" r="11" fill="var(--check-bg)"/><path d="m7.1 12.3 3.1 3.1 6.7-7" fill="none" stroke="var(--check-ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  cell.firstChild.setAttribute('aria-label',label);
 }
 return cell;
}
let sequence=0;async function refresh(){const seq=++sequence,body=document.querySelector('#impartiality-register-panel tbody');try{const [records,meetings]=await Promise.all([GicSigning.all(),GicSigning.meetings()]);if(seq!==sequence)return;const add=document.getElementById('add-meeting-impartiality');if(add){add.hidden=!!window.GicPermissions&&!GicPermissions.can('impartiality','edit');add.onclick=()=>GicMeetingImpartiality.open();}body.replaceChildren();const rows=records.flatMap(r=>Object.entries(r.impartialitySubmissions||{}).filter(([slot])=>!window.GicPermissions||GicPermissions.can('impartiality','view',r,r.auditJobs?.[slot])).flatMap(([slot,s])=>(s.rows||[]).map(item=>auditRow(r,slot,s,item)))).concat(meetings.map(r=>({...r.row,meetingId:r.id,relationship:registerCompany(r.row,r.fields?.declarant_company)}))).sort((a,b)=>a.number.localeCompare(b.number));for(const item of rows){const tr=el('tr');for(const value of [item.number,item.name,item.affiliation,item.role,item.date])tr.append(el('td',value));
 tr.append(activityCell(item.audit,'ตรวจประเมิน'),activityCell(item.meeting,'ประชุม'),activityCell(item.decision,'ตัดสิน'),activityCell(item.other,'อื่นๆ'),el('td',item.relationship),el('td',item.notes));const meetingRecord = item.meetingId && meetings.find(record => record.id === item.meetingId);
 const canOpenMeeting = meetingRecord && (!window.GicPermissions || GicPermissions.can('impartiality','view',meetingRecord));
 const canOpen = canOpenMeeting || item.auditSource;
 const badge = el(canOpen ? 'button' : 'span', item.number);
 const activity = ['audit','meeting','decision','other'].find(key => item[key]) || (item.meetingId ? 'meeting' : item.auditSource ? 'audit' : 'other');
 badge.className = 'register-serial';
 badge.dataset.activity = activity;
 if (canOpen) {
   badge.type = 'button';
   badge.onclick = canOpenMeeting ? () => GicMeetingImpartiality.open(meetingRecord) : () => openDocument(item);
 }
 tr.firstChild.replaceChildren(badge);
 body.append(tr);}if(!rows.length){const tr=el('tr'),td=el('td','ยังไม่มีหนังสือที่ส่งเข้าทะเบียน');td.colSpan=11;tr.append(td);body.append(tr);}}catch(error){body.replaceChildren();const tr=el('tr'),td=el('td','โหลดทะเบียนไม่สำเร็จ: '+error.message);td.colSpan=11;tr.append(td);body.append(tr);}}
const api={issueYear,nextSerial,issueDate,issuedAtFor,registerCompany,auditRow,resolveDocument,removeFile,documents,issuedNumbers,numberIssuer,personRef,issuedFor,files,covered,submit,formatDate,mount,refresh};if(typeof window!=='undefined'){window.GicImpartialityRegister=api;window.addEventListener('gic-sign-change',refresh);}if(typeof module!=='undefined')module.exports=api;
})();
