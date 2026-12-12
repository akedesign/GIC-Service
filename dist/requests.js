(()=>{
const el=id=>document.getElementById(id),form=el('request-form'),message=el('req-message');let dbPromise,recordId=null,recordRevision=null,attachments=[],savedFiles=new Set(),urls=[],ready=false,busy=false,dirty=false;let parentId=null,requestSlot=1;
async function db(){return GicCloud.database();}
async function allRecords(){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readonly'),q=tx.objectStore('requests').getAll();q.onsuccess=()=>resolve(window.GicPermissions?GicPermissions.filterRecords(q.result.filter(r=>r.kind!=='impartiality-meeting'),'requests'):q.result.filter(r=>r.kind!=='impartiality-meeting'));q.onerror=()=>reject(q.error);});}
const sections=[];
const sectionHost=document.createElement('div');sectionHost.className='request-standard-sections';
const primary=document.createElement('section');primary.className='request-standard-card';
const standardWrap=el('req-standard').parentElement,addButton=el('add-standard');
el('additional-standards').remove();addButton.remove();
form.querySelector('.client-fields').after(sectionHost);sectionHost.append(primary);
const heading=document.createElement('div');heading.className='request-standard-heading';heading.innerHTML='<div><span class="request-standard-index">มาตรฐานที่ 1</span><h3>ข้อมูลเฉพาะมาตรฐาน</h3></div>';
primary.append(heading,standardWrap,form.querySelector('.request-types'),el('other-note-wrap'));
const sharedDocuments=document.createElement('section');sharedDocuments.className='request-shared-documents';sharedDocuments.setAttribute('aria-label','เอกสารลูกค้าใช้ร่วมกันทุกมาตรฐาน');sharedDocuments.append(form.querySelector('.upload-panel'),el('upload-list'));
primary.querySelectorAll('[id]').forEach(n=>n.dataset.requestField=n.id);
sharedDocuments.querySelector('.upload-panel p').textContent='อัปโหลดครั้งเดียว ใช้ร่วมกันทุกมาตรฐานในคำขอนี้ • สูงสุด 100 ไฟล์ / 300 MB ต่อคำขอ • PDF ไม่เกิน '+GicAuditEvidence.pdfLimit.label+' ต่อไฟล์ • ไฟล์ประเภทอื่นไม่เกิน 20 MB ต่อไฟล์';
sharedDocuments.querySelector('#upload-list').classList.add('request-section-files');
sectionHost.after(addButton);addButton.after(sharedDocuments);
const sectionTemplate=primary.cloneNode(true);
function field(section,id){return section.root.querySelector('[data-request-field="'+id+'"]');}
function requestAttachments(record){
 const seen=new Set();return [record.attachments||[],...(record.standardDetails||[]).map(d=>d.attachments||[])].flat().filter(file=>{const key=file?._gicFile||file;if(seen.has(key))return false;seen.add(key);return true;});
}
function sectionData(section){const types=[...section.root.querySelectorAll('input[type="checkbox"]:checked')].map(c=>c.value);return {standard:standardValue(field(section,'req-standard')),types,note:types.includes('Other')?field(section,'req-note').value.trim():''};}
function renumberSections(){sections.forEach((section,i)=>{section.root.querySelector('.request-standard-index').textContent='มาตรฐานที่ '+(i+1);});}
function wireSection(section){
 sections.push(section);
 section.root.addEventListener('change',()=>{dirty=true;other();message.textContent='';});
}
wireSection({root:primary});
el('choose-request-files').onclick=()=>{if(!busy)el('req-upload').click();};
el('req-upload').onchange=uploadFiles;
function configureStandard(select,value=''){
 select.customInput?.closest('.custom-standard-entry')?.remove();
 const group=document.createElement('div');group.className='custom-standard-entry';
 const input=document.createElement('input');input.type='text';input.maxLength=200;input.placeholder='ระบุมาตรฐานอื่นๆ';input.setAttribute('aria-label','ระบุมาตรฐานอื่นๆ');input.className='custom-standard';
 const ok=document.createElement('button');ok.type='button';ok.className='custom-standard-confirm';ok.textContent='ตกลง';
 group.append(input,ok);(select.closest('.gic-select')||select).after(group);select.customInput=input;
 if(value&&![...select.options].some(o=>o.value===value))select.add(new Option(value,value),select.querySelector('option[value="__other__"]'));
 select.value=value;
 const sync=()=>{const field=select.customInput;field.closest('.custom-standard-entry').hidden=select.value!=='__other__';field.required=select.value==='__other__';};
 if(!select.hasCustomHandler){select.addEventListener('change',sync);select.hasCustomHandler=true;}sync();
 function confirmStandard(){const name=input.value.trim();if(!name||name==='__other__'){input.setCustomValidity('กรุณาระบุชื่อมาตรฐาน');input.reportValidity();return;}input.setCustomValidity('');if(![...select.options].some(o=>o.value===name))select.add(new Option(name,name),select.querySelector('option[value="__other__"]'));select.value=name;select.dispatchEvent(new Event('change',{bubbles:true}));dirty=true;select.focus();}
 ok.onclick=confirmStandard;input.addEventListener('input',()=>input.setCustomValidity(''));input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();confirmStandard();}});
}
function standardValue(select){return select.value==='__other__'?select.customInput.value.trim():select.value;}
configureStandard(el('req-standard'));
function setPrimaryStandard(value){const select=el('req-standard');configureStandard(select,value);}
function updateRequestContext(){el('request-form').querySelector('h3').textContent='ข้อมูลคำขอ'+(requestSlot>1?' '+requestSlot:'');el('back-main-request').hidden=!parentId;}
let sectionSerial=0;
function addStandard(value='',data={}){const root=sectionTemplate.cloneNode(true),serial=++sectionSerial;
 root.querySelectorAll('[id]').forEach(n=>n.id=n.id+'--standard-'+serial);
 root.querySelectorAll('[for]').forEach(n=>n.htmlFor=n.htmlFor+'--standard-'+serial);
 root.querySelectorAll('[name]').forEach(n=>n.name=n.name+'--standard-'+serial);
 const section={root};sectionHost.append(root);wireSection(section);
 const select=field(section,'req-standard');configureStandard(select,value);
 root.querySelectorAll('input[type="checkbox"]').forEach(c=>c.checked=(data.types||[]).includes(c.value));field(section,'req-note').value=data.note||'';
 const remove=document.createElement('button');remove.type='button';remove.className='request-standard-remove';remove.textContent='ลบมาตรฐาน';remove.onclick=()=>{if(busy)return;if(sectionData(section).types.length&&!confirm('นำมาตรฐานนี้ออกจากคำขอหรือไม่? เอกสารลูกค้าที่ใช้ร่วมกันจะยังอยู่'))return;sections.splice(sections.indexOf(section),1);root.remove();dirty=true;renumberSections();renderImages();};root.querySelector('.request-standard-heading').append(remove);
 renumberSections();other();renderImages();return section;
}
el('add-standard').onclick=()=>{addStandard();dirty=true;};
const requestSeries = import('./request-series.mjs');
function nextId(rows, series, at) {
  const period = series.requestPeriod(at);
  const key = 'request:' + period;
  const floor = (GicCloud.data?.registerCounters?.[key] || 0) + 1;
  return series.requestNumber(period, series.nextRequestSerial(rows.map(row => row.id), period, floor));
}
async function persist(fields){const series=await requestSeries,d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),store=tx.objectStore('requests');let saved;const q=store.getAll();q.onsuccess=()=>{try{const old=recordId?q.result.find(r=>r.id===recordId):null;if(old?.requestCancellation)throw Error('คำขอนี้ Cancel job แล้ว ไม่สามารถส่งหรือแก้ไขได้');if(old&&recordRevision!==old._cloudRevision)throw Error('คำขอถูกแก้จากเครื่องอื่น กรุณาเปิดข้อมูลใหม่ก่อนบันทึก');window.GicPermissions?.assert('requests',old?'edit':'create',old);if(fields.workflowStatus==='submitted'&&(old?.requestStageCompletedAt||Object.values(old?.auditJobs||{}).some(j=>j.status==='confirmed')))throw Error('คำขอนี้จบขั้นตอนคำขอแล้ว กรุณาดำเนินการต่อใน Audit Job');if(fields.workflowStatus==='submitted'&&old?.workflowStatus==='submitted')throw Error('คำขอนี้ส่งแล้ว ไม่สามารถส่งซ้ำได้ กรุณาเปิดจากทะเบียนหมายเลขคำขอ');if(fields.workflowStatus==='submitted'&&old?.workflowStatus==='rejected')throw Error('คำขอไม่ผ่าน กรุณาแก้ผลตรวจสอบก่อนส่งอีกครั้ง');saved={...old,...fields,createdById:old?.createdById||GicAccounts.current()?.id,...(fields.workflowStatus==='submitted'?{submittedAt:old?.submittedAt||fields.submittedAt}:{}),id:recordId||nextId(q.result,series),createdAt:old?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),attachments};if(old?.review&&(old.clientId!==fields.clientId||old.company!==fields.company||JSON.stringify(old.standards||[old.standard])!==JSON.stringify(fields.standards))){saved.review={...old.review,revision:(old.review.revision||1)+1,signRequests:Object.fromEntries(Object.entries(old.review.signRequests||{}).map(([role,n])=>[role,{...n,status:'superseded',signature:null,read:true}]))};}saved=GicJobHistory.capture(old,saved,GicAccounts.current());store.put(saved);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>resolve(saved);tx.onabort=()=>reject(tx.error||Error('บันทึกไม่สำเร็จ'));tx.onerror=()=>reject(tx.error);});}
function lookup(){let row;try{row=readClients().find(r=>r.id===el('req-client').value.trim());}catch(e){message.textContent=e.message;}el('req-company').value=row?.company||'';el('req-client-hint').textContent=row?(row.status==='cancelled'?'พบลูกค้า • สถานะยกเลิก':'พบข้อมูลลูกค้าแล้ว'):(el('req-client').value?'ไม่พบ Client ID ในทะเบียนลูกค้า':'');return row;}
function other(){sections.forEach(section=>{const enabled=!!section.root.querySelector('input[value="Other"]:checked');field(section,'other-note-wrap').hidden=!enabled;field(section,'req-note').required=enabled;});}
function fileIcon(file){
 const ext=(file.name.split('.').pop()||'').toLowerCase(),mime=file.type||'';
 let type='generic';
 if(mime.startsWith('image/')||['jpg','jpeg','png','webp','gif','heic','heif','bmp','tif','tiff','avif'].includes(ext))type='image';
 else if(ext==='pdf'||mime==='application/pdf')type='pdf';
 else if(['doc','docx','txt','rtf','odt'].includes(ext))type='document';
 else if(['xls','xlsx','csv','ods'].includes(ext))type='sheet';
 else if(['ppt','pptx','odp'].includes(ext))type='slides';
 else if(mime.startsWith('audio/')||['mp3','wav','aac','m4a','ogg','flac'].includes(ext))type='audio';
 else if(mime.startsWith('video/')||['mp4','mov','webm','avi','mkv'].includes(ext))type='video';
 else if(['zip','rar','7z','tar','gz'].includes(ext))type='archive';
 const symbols={image:'<rect x="13" y="31" width="30" height="24" rx="2" fill="white"/><circle cx="34" cy="37" r="3" fill="currentColor"/><path d="m17 50 8-9 6 6 4-4 4 7Z" fill="currentColor"/>',pdf:'<path d="M19 52c6-6 13-23 10-24-5-2-4 9 1 15 5 6 12 6 12 3 0-4-14-2-23 2-8 4-4 8 0 4Z" fill="none" stroke="white" stroke-width="2.3" stroke-linecap="round"/>',document:'<path d="M14 33h28M14 39h28M14 45h28M14 51h17" stroke="white" stroke-width="3"/>',sheet:'<path d="M14 31h28v25H14ZM14 38h28M14 47h28M23 38v18M33 38v18" fill="none" stroke="white" stroke-width="2.5"/>',slides:'<path d="M30 29v14h14A14 14 0 0 0 30 29" fill="white"/><path d="M26 33a13 13 0 1 0 13 14H26Z" fill="white" opacity=".7"/>',audio:'<path d="M25 49V32l17-4v17M25 36l17-4" stroke="white" stroke-width="3" fill="none"/><ellipse cx="20" cy="50" rx="6" ry="4" fill="white"/><ellipse cx="37" cy="46" rx="6" ry="4" fill="white"/>',video:'<rect x="12" y="34" width="25" height="21" rx="2" fill="white"/><path d="m37 40 8-6v21l-8-6" fill="white"/><path d="m21 39 9 6-9 6Z" fill="currentColor"/>',archive:'<path d="M26 25v22M30 25v22" stroke="white" stroke-width="3" stroke-dasharray="3 3"/><rect x="24" y="47" width="8" height="9" rx="2" fill="none" stroke="white" stroke-width="2"/>',generic:'<path d="M16 35h24M16 42h24M16 49h16" stroke="white" stroke-width="3" stroke-linecap="round"/>'};
 return {type,markup:'<svg viewBox="0 0 56 68" aria-hidden="true" focusable="false"><path d="M8 2h26l20 20v36a8 8 0 0 1-8 8H8a6 6 0 0 1-6-6V10a8 8 0 0 1 6-8Z" fill="currentColor"/><path d="M34 2v14a6 6 0 0 0 6 6h14Z" fill="white" opacity=".38"/><path d="M34 16a7 7 0 0 0 7 8h13v-2H40a6 6 0 0 1-6-6Z" fill="black" opacity=".08"/>'+symbols[type]+'</svg>'};
}
function formatSize(size){return size>=1024*1024?(size/1024/1024).toFixed(1)+' MB':Math.max(1,Math.round(size/1024))+' KB';}
function attachmentApp(file){
 const ext=(file.name||'').split('.').pop().toLowerCase();
 if(['doc','docx','odt','rtf'].includes(ext))return 'Word';
 if(['xls','xlsx','csv','ods'].includes(ext))return 'Excel';
 if(['ppt','pptx','odp'].includes(ext))return 'PowerPoint';
 return '';
}
function renderImages(){el('review-request').disabled=busy||!attachments.length;el('review-request').title=attachments.length?'':'กรุณาอัปโหลดเอกสารลูกค้าก่อนตรวจสอบคำขอ';renderSharedFiles();}
function renderSharedFiles(){el('upload-list').replaceChildren();attachments.forEach((file,i)=>{const item=document.createElement('div');item.className='attachment-row';const icon=document.createElement('span');const graphic=fileIcon(file);icon.className='attachment-file-icon file-type-'+graphic.type;icon.innerHTML=graphic.markup;icon.setAttribute('aria-hidden','true');const info=document.createElement('div');info.className='attachment-info';const name=document.createElement('strong');name.textContent=file.name;name.title=file.name;const details=document.createElement('div');details.className='attachment-details';const size=document.createElement('span');size.textContent=formatSize(file.size);const status=document.createElement('span');status.className='attachment-status'+(savedFiles.has(file)?' is-saved':'');status.textContent=savedFiles.has(file)?'✓ บันทึกแล้ว':'พร้อมแนบ • รอบันทึกคำขอ';details.append(size,status);info.append(name,details);const remove=document.createElement('button');remove.type='button';remove.className='attachment-remove';remove.disabled=busy;remove.setAttribute('aria-label','นำไฟล์ '+file.name+' ออก');remove.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';remove.onclick=()=>{attachments.splice(i,1);dirty=true;renderImages();};const app=attachmentApp(file);if(app){const download=window.GicAttachmentDownload.create(file);if(download.url)urls.push(download.url);item.append(icon,info,download.element,remove);}else{const view=document.createElement('button');view.type='button';view.className='attachment-view';view.textContent='View';view.setAttribute('aria-label','ดูไฟล์ '+file.name);view.onclick=()=>{try{const url=GicCloud.fileUrl(file);urls.push(url);window.open(url,'_blank','noopener');}catch(error){message.textContent='เปิดไฟล์ไม่สำเร็จ กรุณาลองอีกครั้ง';}};item.append(icon,info,view,remove);}el('upload-list').append(item);});el('upload-count').textContent=attachments.length+' / 100 ไฟล์';}

const savedSelect=document.createElement('select');savedSelect.id='saved-request-select';savedSelect.setAttribute('aria-label','ค้นหาหรือเปิดคำขอที่บันทึก');savedSelect.style.cssText='max-width:400px;padding:10px;border:1px solid #dce2e6;border-radius:9px;background:white;color:#1e2e3a';el('new-request').before(savedSelect);
let searchableRequests=[],searchOpening=false;
function isDraftRequest(r){return !r.submittedAt&&!r.requestStageCompletedAt&&!r.removedFromRequestQueueAt&&(!r.workflowStatus||r.workflowStatus==='draft')&&!Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed');}
function searchEntries(requests){const clients=readClients(),byId=new Map(clients.map(c=>[c.id,c])),used=new Set(requests.map(r=>r.clientId));return [...clients.filter(c=>!used.has(c.id)).slice().reverse().map(c=>({clientId:c.id,company:c.company,newClient:true})),...requests.filter(isDraftRequest).slice().reverse().map(r=>({...r,company:byId.get(r.clientId)?.company||r.company}))];}
async function selectRequestEntry(entry){if(entry.newClient){const client=readClients().find(c=>c.id===entry.clientId);if(!client)throw Error('ไม่พบลูกค้านี้ในทะเบียนลูกค้า');await reset(client.id);message.textContent='เริ่มคำขอใหม่สำหรับ '+client.company;}else{const latest=(await allRecords()).find(row=>row.id===entry.id);if(!latest)throw Error('ไม่พบคำขอนี้ อาจถูกล้างข้อมูลแล้ว');if(!isDraftRequest(latest)){await refreshSaved();throw Error('คำขอนี้ส่งแล้ว กรุณาเปิดจากทะเบียนหมายเลขคำขอ');}await restore(latest);message.textContent='เปิดทะเบียนคำขอ '+latest.id+' เรียบร้อยแล้ว';}}

function requestMatches(r,query){const q=String(query||'').normalize('NFKC').trim().toLocaleLowerCase();return !q||GicAuditSearch.matches(r,q)||[r.company,r.clientId,r.id].some(value=>String(value||'').normalize('NFKC').toLocaleLowerCase().includes(q));}
function drawRequestResults(){const list=el('request-search-results'),rows=searchableRequests.filter(r=>requestMatches(r,el('request-search-input').value));list.replaceChildren();el('request-search-count').textContent='พบ '+rows.length+' รายการ';if(!rows.length){const empty=document.createElement('p');empty.className='request-search-empty';empty.textContent=searchableRequests.length?'ไม่พบลูกค้าหรือคำขอที่ตรงกับการค้นหา ลองชื่อบริษัทหรือ Client ID อื่น':'ยังไม่มีลูกค้าหรือคำขอที่บันทึกไว้';list.append(empty);return;}rows.forEach(r=>{const button=document.createElement('button');button.type='button';button.className='request-search-result';const name=document.createElement('strong'),details=document.createElement('span');name.textContent=r.company||'ไม่ระบุชื่อบริษัท';details.textContent='Client ID: '+r.clientId+(r.newClient?'  •  ยังไม่มีคำขอ — เริ่มคำขอใหม่':'  •  หมายเลขคำขอ: '+r.id);button.append(name,details);button.onclick=async()=>{if(searchOpening||busy)return;if(dirty&&!confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการเปิดคำขออื่นหรือไม่?'))return;searchOpening=true;button.disabled=true;try{await selectRequestEntry(r);el('request-search-dialog').close();showPage('ทะเบียนคำขอ');el('req-number').focus();window.GicWorkspace.scrollTo(0,0);}catch(e){el('request-search-count').textContent=e.message;}finally{searchOpening=false;button.disabled=false;}};list.append(button);});}
async function openRequestSearch(){if(busy||el('request-search-dialog').open)return;searchableRequests=[];el('request-search-input').value='';el('request-search-results').replaceChildren();el('request-search-count').textContent='กำลังค้นหาข้อมูล…';el('request-search-dialog').showModal();el('request-search-input').focus();try{searchableRequests=searchEntries(await allRecords());drawRequestResults();}catch(e){el('request-search-count').textContent='เปิดข้อมูลไม่สำเร็จ: '+e.message;}}
el('request-search-input').addEventListener('input',drawRequestResults);el('close-request-search').onclick=()=>{if(!searchOpening)el('request-search-dialog').close();};el('request-search-dialog').addEventListener('cancel',e=>{if(searchOpening)e.preventDefault();});
async function refreshSaved(){const rows=await allRecords();savedSelect.replaceChildren(new Option('Search','__search__'));searchEntries(rows).forEach(r=>savedSelect.add(new Option(r.newClient?r.clientId+' · '+r.company+' · เริ่มคำขอใหม่':r.id+' · '+r.company,r.newClient?'client:'+r.clientId:r.id)));savedSelect.value=[...savedSelect.options].some(o=>o.value===recordId)?recordId:'__search__';return rows;}
async function reset(clientId=''){parentId=null;requestSlot=1;updateRequestContext();recordId=null;recordRevision=null;form.reset();setPrimaryStandard('');sections.splice(1).forEach(s=>s.root.remove());renumberSections();attachments=[];savedFiles=new Set();dirty=false;lookup();other();renderImages();el('req-client').value=clientId;lookup();el('req-number').value=nextId(await refreshSaved(),await requestSeries);message.textContent='';ready=true;}
async function restore(r){parentId=r.parentId||null;requestSlot=r.requestSlot||1;updateRequestContext();recordId=r.id;recordRevision=r._cloudRevision;el('req-client').value=r.clientId;sections.splice(1).forEach(s=>s.root.remove());const data=r.standardDetails?.length?r.standardDetails:(r.standards||[r.standard]).map((standard,i)=>({standard,types:i?[]:r.types||[],note:i?'':r.note||'',attachments:i?[]:r.attachments||[]}));const first=data[0]||{};setPrimaryStandard(first.standard||'');attachments=requestAttachments(r);primary.querySelectorAll('input[type="checkbox"]').forEach(c=>c.checked=(first.types||[]).includes(c.value));el('req-note').value=first.note||'';data.slice(1).forEach(d=>addStandard(d.standard,d));savedFiles=new Set(attachments);el('req-number').value=r.id;lookup();other();renumberSections();renderImages();dirty=false;ready=true;await refreshSaved();}
window.prepareRequest=async()=>{try{if(ready){await refreshSaved();return;}const rows=await allRecords();const requested=new URLSearchParams(location.search).get('request');const selected=rows.find(r=>r.id===requested)||rows.filter(isDraftRequest).at(-1);if(selected)await restore(selected);else await reset();}catch(e){message.textContent='เปิดข้อมูลไม่สำเร็จ: '+e.message;}};
window.beginClientRequest=async id=>{try{await reset(id);}catch(e){message.textContent=e.message;}};
async function startNewRequest(fromRegister=false){if(busy)return;if(dirty&&!confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการเริ่มคำขอใหม่หรือไม่?'))return;const button=el(fromRegister?'submitted-new-request':'new-request');button.disabled=true;try{await reset();if(fromRegister){showPage('ทะเบียนคำขอ');el('req-client').focus();window.GicWorkspace.scrollTo(0,0);}}catch(e){(fromRegister?el('submitted-request-message'):message).textContent=e.message;}finally{button.disabled=false;}}
el('new-request').onclick=()=>startNewRequest();
el('submitted-new-request').onclick=()=>startNewRequest(true);
savedSelect.onchange=async()=>{if(busy)return;if(savedSelect.value==='__search__'){savedSelect.value=[...savedSelect.options].some(o=>o.value===recordId)?recordId:'__search__';await openRequestSearch();return;}if(!savedSelect.value)return;if(dirty&&!confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการเปิดคำขออื่นหรือไม่?')){savedSelect.value=[...savedSelect.options].some(o=>o.value===recordId)?recordId:'__search__';return;}try{const value=savedSelect.value;if(value.startsWith('client:'))await selectRequestEntry({newClient:true,clientId:value.slice(7)});else await selectRequestEntry({id:value});}catch(e){message.textContent=e.message;}};
el('req-client').addEventListener('input',lookup);form.addEventListener('input',()=>{dirty=true;other();message.textContent='';});
function uploadFiles(){
 const input=el('req-upload'),errors=[];
 let size=attachments.reduce((n,f)=>n+f.size,0);
 for(const f of input.files){
  const pdf=/\.pdf$/i.test(f.name);
  if(!(pdf || (f.type.startsWith('image/')&&f.type!=='image/svg+xml') || /\.(docx?|xlsx?|pptx?|txt|csv)$/i.test(f.name))){
   errors.push(f.name+': ไม่รองรับไฟล์ชนิดนี้');continue;
  }
  const limit=pdf?GicAuditEvidence.pdfLimit:{bytes:20*1024*1024,label:'20 MB'};
  if(f.size>limit.bytes){errors.push(f.name+': เกิน '+limit.label);continue;}
  if(attachments.length>=100||size+f.size>300*1024*1024){errors.push(f.name+': เกินจำนวนหรือขนาดรวมที่กำหนด');continue;}
  attachments.push(f);size+=f.size;dirty=true;
 }
 input.value='';renderImages();message.textContent=errors.join('\n');
}
function showRequestSent(number){
 return new Promise(resolve=>{
  const dialog=document.getElementById('audit-success-dialog').cloneNode(true);
  dialog.id='request-success-dialog';
  dialog.querySelectorAll('[id]').forEach(node=>{node.id=node.id.replace('audit-success','request-success');});
  dialog.setAttribute('aria-labelledby','request-success-title');
  dialog.setAttribute('aria-describedby','request-success-description');
  dialog.querySelector('h2').textContent='ส่งคำขอสำเร็จแล้ว';
  const description=dialog.querySelector('p');description.replaceChildren();
  const code=document.createElement('strong');code.textContent=number;
  description.append('หมายเลขคำขอ ',code,document.createElement('br'),'สามารถดำเนินการต่อในหน้า Audit Job ได้');
  const button=dialog.querySelector('button');button.textContent='ตกลง';button.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();resolve();},{once:true});
  document.body.append(dialog);dialog.showModal();button.focus();
 });
}
form.addEventListener('submit',async event=>{event.preventDefault();if(busy)return;const client=lookup(),details=sections.map(sectionData),sending=event.submitter?.id==='send-request';if(!client){message.textContent='กรุณากรอก Client ID ที่มีในทะเบียนลูกค้า';return;}
 for(let i=0;i<details.length;i++){const d=details[i],prefix='มาตรฐานที่ '+(i+1)+': ';const error=!d.standard?'กรุณาระบุมาตรฐาน':!d.types.length?'กรุณาเลือกประเภทคำขออย่างน้อย 1 รายการ':d.types.includes('Other')&&!d.note?'กรุณากรอกหมายเหตุสำหรับ Other':'';if(error){message.textContent=prefix+error;sections[i].root.scrollIntoView({block:'center'});return;}}
 const standards=details.map(d=>d.standard);if(new Set(standards).size!==standards.length){message.textContent='กรุณาเลือกมาตรฐานไม่ซ้ำกัน';return;}const types=[...new Set(details.flatMap(d=>d.types))];const fields={parentId,requestSlot,...(sending?{workflowStatus:'submitted',submittedAt:new Date().toISOString()}:{}),clientId:client.id,company:client.company,standard:standards[0],standards,standardDetails:details,types,note:details.map(d=>d.note?d.standard+': '+d.note:'').filter(Boolean).join(' / ')};busy=true;const controls=[...form.querySelectorAll('input,select,textarea,button'),savedSelect,el('new-request')];controls.forEach(c=>c.disabled=true);message.textContent='กำลังบันทึกข้อมูลและภาพ…';try{const saved=await persist(fields);savedFiles=new Set(attachments);recordId=saved.id;recordRevision=saved._cloudRevision;el('req-number').value=saved.id;dirty=false;await refreshSaved();message.textContent=(sending?'ส่งคำขอ ':'บันทึกคำขอ ')+saved.id+' เรียบร้อยแล้ว';await refreshWorkflowCounts();if(sending){await showRequestSent(saved.id);await reset();showPage('status:requests');}if(window.GicSigning)GicSigning.signal();}catch(e){message.textContent=e.name==='QuotaExceededError'?'พื้นที่เบราว์เซอร์ไม่เพียงพอ กรุณาลดจำนวนภาพแล้วบันทึกอีกครั้ง ข้อมูลเดิมยังอยู่':'บันทึกไม่สำเร็จ: '+e.message;}finally{busy=false;controls.forEach(c=>c.disabled=false);renderImages();}});
el('review-request').onclick=()=>{if(busy||!attachments.length)return;if(!recordId||dirty){message.textContent='กรุณาบันทึกข้อมูลคำขอล่าสุดก่อนเปิดแบบตรวจสอบ';return;}window.location.href='review.html?id='+encodeURIComponent(recordId);};
el('back-main-request').onclick=async()=>{if(busy||!parentId)return;if(dirty&&!confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการกลับคำขอหลักหรือไม่?'))return;try{const r=(await allRecords()).find(r=>r.id===parentId);if(r)await restore(r);}catch(e){message.textContent=e.message;}};
async function refreshWorkflowCounts(){if(window.refreshSubmittedRequests)return window.refreshSubmittedRequests();}
window.openSubmittedRequest=async requestId=>{if(busy)return;if(dirty&&!confirm('มีข้อมูลยังไม่ได้บันทึก ต้องการเปิดคำขอนี้หรือไม่?'))return;try{const r=(await allRecords()).find(r=>r.id===requestId);if(!r)throw Error('ไม่พบคำขอ');await restore(r);showPage('ทะเบียนคำขอ');window.GicWorkspace.scrollTo(0,0);}catch(e){el('submitted-request-message').textContent=e.message;}};
window.refreshRequestWorkflowCounts=refreshWorkflowCounts;
setTimeout(()=>refreshWorkflowCounts().catch(()=>{}),0);
const resetDialog=el('reset-dialog');
const canReset=()=>GicAccounts.current()?.role==='Manager';
el('reset-data').onclick=()=>{
 if(!canReset())return;
 if(busy||saving){el('reset-message').textContent='กรุณารอให้บันทึกข้อมูลเสร็จก่อน';return;}
 resetDialog.showModal();
};
el('dismiss-reset').onclick=()=>resetDialog.close();
el('confirm-reset').onclick=async()=>{
 const button=el('confirm-reset'),cancel=el('dismiss-reset'),status=el('reset-message');
 if(!canReset()||!resetDialog.open||button.disabled||busy||saving)return;
 button.disabled=cancel.disabled=true;
 const label=button.textContent;
 button.textContent='กำลังล้างงานและไฟล์ใน R2…';
 let result;
 try {
  result=await GicCloud.api('reset-jobs',{confirmed:true,resetMonthlyStats:true});
 }catch(e){
  resetDialog.close();status.textContent=e.status?e.message:'ไม่สามารถยืนยันผลได้ กรุณาโหลดหน้าใหม่เพื่อตรวจสอบสถานะก่อนดำเนินการต่อ';
  button.textContent=label;button.disabled=cancel.disabled=false;return;
 }
 dirty=false;
 window.resetAuditJob?.();
 resetDialog.close();
 status.textContent='ล้างงานและสถิติรายเดือนของพนักงานทุกคนแล้ว';
 if(typeof BroadcastChannel!=='undefined'){
  const channel=new BroadcastChannel('gic-data-reset');channel.postMessage('reset');channel.close();
 }
 try{sessionStorage.setItem('gic-jobs-reset-notice',JSON.stringify(result.cleanup||{}));}catch{}
 location.reload();
};
const retryFiles=el('retry-reset-files');
function showCleanup(pending,removed){
 retryFiles.hidden=!pending;
 el('reset-message').textContent=pending
  ?'ล้างงานแล้ว แต่ยังมีไฟล์ใน R2 ที่ต้องตรวจสอบ กดลองลบไฟล์ค้างได้โดยไม่กระทบงานใหม่'
  :'ล้างงานและสถิติรายเดือนแล้ว'+(Number.isInteger(removed)?' • ลบไฟล์งานใน R2 แล้ว '+removed+' ไฟล์':'')+' • Audit Job เริ่ม 2027-0001';
}
retryFiles.onclick=async()=>{
 if(!canReset()||retryFiles.disabled)return;
 retryFiles.disabled=true;
 try{
  const result=await GicCloud.api('retry-reset-files',{generation:GicCloud.data.jobGeneration});
  if(result.pending)showCleanup(true);
  else{
   retryFiles.hidden=true;
   el('reset-message').textContent='ลบไฟล์ค้างใน R2 ครบแล้ว';
  }
 }catch(error){el('reset-message').textContent=error.message;}
 finally{retryFiles.disabled=false;}
};
window.addEventListener('gic-account-ready',()=>{
 if(!canReset())return;
 let notice;
 try{
  notice=JSON.parse(sessionStorage.getItem('gic-jobs-reset-notice'));
  sessionStorage.removeItem('gic-jobs-reset-notice');
 }catch{}
 if(notice)showPage('Setting');
 if(notice||GicCloud.data.resetFilesPending)showCleanup(!!GicCloud.data.resetFilesPending,notice?.removed);
},{once:true});
if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel('gic-data-reset');channel.onmessage=event=>{if(event.data==='reset'){dirty=false;window.location.reload();}};}
if(location.hash==='#requests')window.prepareRequest();
window.addEventListener('beforeunload' ,event=>{if(dirty){event.preventDefault();event.returnValue='';}});
})();
