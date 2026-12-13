(()=>{const aliases={"นางสาวปาริจัตร สมรูป":"นางสาวปาริฉัตร สมรูป","นิชาภา บ.": "นางสาวนิชาภา บุตรน้อย", "นพวรรณ พ.": "นางนพวรรณ แพงวิเศษ", "ชนสิพัชญ์ ค.": "นางสาวชนสิพัชญ์ โคตรพงศ์ธนัน", "วาสิณีย์ ส.": "นางสาววาสิณีย์ สมสกุล", "ณภาไร พ.": "นางสาวณภาไร พรมศักดิ์", "วรวรัณญ์ ป.": "นางสาววรวรัณญ์ ปะทิ", "วินิตา น.": "นางสาววินิตา เนตรวิจิตร", "พรแก้ว ซ.": "นายพรแก้ว แซ่เฮง", "อุทัย ก.": "นายอุทัย กิติตุ้ย", "ปาริฉัตร ส.": "นางสาวปาริฉัตร สมรูป", "ธเนศ จ.": "นายธเนศ จันทร์อินทร์", "อิสรีย์ ย.": "นางอิสรีย์ เยียระติกานต์", "ภูวิษณุ์ พ.": "นายภูวิษณุ์ โพธิสุข", "เมธาวี ท.": "นางสาวเมธาวี ทัดภู่", "นรีเทพ ก.": "นางสาวนรีเทพ เกษแดงสกลวุฒิ"};window.GicAuditPeople={names:["นางสาวนิชาภา บุตรน้อย", "นางนพวรรณ แพงวิเศษ", "นางสาวชนสิพัชญ์ โคตรพงศ์ธนัน", "นางสาววาสิณีย์ สมสกุล", "นางสาวณภาไร พรมศักดิ์", "นางสาววรวรัณญ์ ปะทิ", "นางสาววินิตา เนตรวิจิตร", "นายพรแก้ว แซ่เฮง", "นายอุทัย กิติตุ้ย", "นางสาวปาริฉัตร สมรูป", "นายธเนศ จันทร์อินทร์", "นายภูวิษณุ์ โพธิสุข", "นางสาวเมธาวี ทัดภู่", "นางสาวนรีเทพ เกษแดงสกลวุฒิ"],isSelectable:name=>!/(อิสรีย์|เยียระติกานต์)/.test(String(name||"")),fullName:name=>aliases[String(name||"").trim()]||String(name||"").trim()};})();(()=>{
const standards=r=>[...new Set((r.standards?.length?r.standards:[r.standard]).map(s=>String(s||'').trim()).filter(Boolean))];
const pending=r=>!r.requestCancellation&&r.workflowStatus==='submitted'&&!r.requestStageCompletedAt&&!Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed');
function plan(r){
 const existing=Object.entries(r.auditJobs||{}),used=new Set(),reserved=new Set(existing.map(([key])=>key));
 return standards(r).map(standard=>{
  let match=existing.find(([key,j])=>!used.has(key)&&(j.standardKey===standard||(j.standards?.length===1&&j.standards[0]===standard)));
  if(!match)match=existing.find(([key,j])=>!used.has(key)&&!j.standardKey&&(!j.standards?.length||j.standards.includes(standard)));
  let key;if(match){key=match[0];used.add(key);}else{let n=1;while(reserved.has(String(n)))n++;key=String(n);reserved.add(key);}
  return {key,standard,saved:match?.[1]||null};
 });
}
function duplicateTeam(team){
 const names=new Map();
 for(const [role,value] of Object.entries(team||{})){const name=window.GicAuditPeople.fullName(value).normalize('NFC').replace(/\s+/g,' ').trim();if(!name)continue;const roles=names.get(name)||[];roles.push(role);names.set(name,roles);}
 return [...names].filter(([,roles])=>roles.length>1).map(([name,roles])=>({name,roles}));
}
function duplicateMessage(team){const duplicates=duplicateTeam(team);return duplicates.length?'คุณเลือกผู้ตรวจประเมินซ้ำกัน: '+duplicates.map(d=>d.name+' ('+d.roles.join(' / ')+')').join(' • ')+' กรุณาเลือกบุคลากรไม่ซ้ำกันก่อนบันทึกหรือยืนยันงาน':'';}
const driveError='กรุณาใช้ลิงก์ https://drive.google.com หรือ https://docs.google.com';
function validate(v,confirming){
 if(v.jobDriveUrl&&!window.GicAuditChecklist?.driveUrl(v.jobDriveUrl))return driveError;
 const duplicate=duplicateMessage(v.team);if(duplicate)return duplicate;
 if(v.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.contactEmail))return 'กรุณากรอก Email ผู้ประสานงานให้ถูกต้อง';
 if(v.auditTypes.includes('surveillance')&&((confirming&&!v.surveillanceVisit)||(v.surveillanceVisit&&(!Number.isSafeInteger(Number(v.surveillanceVisit))||Number(v.surveillanceVisit)<1))))return 'กรุณาระบุครั้งที่เป็นจำนวนเต็มตั้งแต่ 1';
 if(confirming&&v.auditTypes.includes('other')&&!v.otherAuditType)return 'กรุณาระบุประเภทการตรวจประเมินอื่น';
 if(confirming&&(!v.startDate||!v.endDate))return 'กรุณาระบุวันที่เริ่มต้นและวันที่สิ้นสุด';
 if(v.startDate&&v.endDate&&v.endDate<v.startDate)return 'วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น';
 if(confirming&&v.mode==='timed'&&(!v.startTime||!v.endTime))return 'กรุณาระบุเวลาเริ่มต้นและเวลาสิ้นสุด';
 if(v.mode==='timed'&&v.startDate&&v.startDate===v.endDate&&v.startTime&&v.endTime&&v.endTime<=v.startTime)return 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
 if(confirming&&!v.team['Lead Auditor'])return 'กรุณาเลือก Lead Auditor ก่อนยืนยัน';return '';
}
// Only direct Audit Job form fields affect the job revision; document reviews have their own history.
const revisionFields=['contactEmail','province','travel','notes','jobDriveUrl','auditMethods','isic','subcategory','accredit','manday','address','contact','phone','scope','auditTypes','surveillanceVisit','otherAuditType','mode','startDate','endDate','startTime','endTime','team','teamMultiJob','teamStars','clientId','company','standards','standardKey'];
function revision(old,data){
 if(!old||!Number.isFinite(Date.parse(old.inProgressAt)))return 0;
 function normalize(value,shape){if(Array.isArray(shape))return [...(Array.isArray(value)?value:[])].sort();if(shape&&typeof shape==='object')return Object.fromEntries(Object.keys(shape).sort().map(k=>[k,normalize(value?.[k],shape[k])]));return String(value??'');}
 const shape=Object.fromEntries(revisionFields.filter(key=>Object.hasOwn(data,key)).map(key=>[key,data[key]]));
 // Include removed assignments when comparing an edited team's revision.
 if(shape.team)shape.team={...old.team,...shape.team};
 return (Number.isSafeInteger(old.revision)?old.revision:0)+(JSON.stringify(normalize(old,shape))!==JSON.stringify(normalize(data,shape))?1:0);
}
function prepareSave(rows,snapshot,entries,values,indices,confirming,now,contacts){
 const r=rows.find(x=>String(x.id)===String(snapshot.id));if(!r)throw Error('ไม่พบคำขอ อาจถูกล้างข้อมูลจากแท็บอื่น');
 if(JSON.stringify(r.auditJobs||{})!==JSON.stringify(snapshot.auditJobs||{})||JSON.stringify(standards(r))!==JSON.stringify(standards(snapshot))||r.clientId!==snapshot.clientId||r.company!==snapshot.company)throw Error('ข้อมูลคำขอหรืองานตรวจถูกแก้ไขจากแท็บอื่น กรุณาเปิดคำขอใหม่ก่อนบันทึก');
 if(!pending(r)&&!(r.requestStageCompletedAt&&Object.keys(r.auditJobs||{}).length)&&!Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed'))throw Error('คำขอนี้ยังไม่ได้ส่งหรือถูกนำออกจากรายการแล้ว');
 if(confirming&&indices.length!==entries.length)throw Error('ต้องยืนยันทุกมาตรฐานพร้อมกัน');
 if(confirming){const conflicts=window.GicAuditConflicts.find(rows,r.id,entries,values).flat();if(conflicts.length)throw Error('ไม่สามารถยืนยันได้: '+conflicts.map(GicAuditConflicts.describe).join(' • '));}
 for(const i of indices){const error=validate(values[i],confirming);if(error)throw Error('Job '+(i+1)+' • '+entries[i].standard+': '+error);}
 let max=rows.flatMap(row=>[...Object.values(row.auditJobs||{}).map(j=>j.number),...(row.deletedAuditJobNumbers||[])]).reduce((m,n)=>/^2027-\d{4}$/.test(n||'')?Math.max(m,Number(n.slice(5))):m,GicCloud.data?.registerCounters?.['job']||0);
 const auditJobs={...r.auditJobs},legacyAuditJobSnapshots={...r.legacyAuditJobSnapshots};
 for(const i of indices){
  const entry=entries[i],old=auditJobs[entry.key];
  if(old?.status==='cancelled')throw Error('งานนี้ถูก Cancel job แล้ว ไม่สามารถยืนยันซ้ำได้');
  if(old?.standards?.length>1&&!legacyAuditJobSnapshots[entry.key])legacyAuditJobSnapshots[entry.key]=old;
  let number=old?.number;if(!number&&confirming){if(max>=9999)throw Error('เลขงานตรวจประเมินปี 2027 ครบ 9999 รายการแล้ว');number='2027-'+String(++max).padStart(4,'0');}
  const data={...values[i],clientId:r.clientId,company:r.company,standards:[entry.standard],standardKey:entry.standard};
  const job={...old,...data,revision:revision(old,data),number,requestId:r.id,slot:entry.key,status:confirming?'confirmed':'draft',confirmedAt:confirming?(old?.confirmedAt||now):null,createdAt:old?.createdAt||now,updatedAt:now};delete job.emailNotification;auditJobs[entry.key]=job;
 }
 const currentJobs=entries.map(e=>auditJobs[e.key]).filter(Boolean);
 const result={...r,auditJobs,legacyAuditJobSnapshots,auditBatchStatus:confirming?'confirmed':'draft',auditBatchUpdatedAt:now,auditEmailNotification:confirming?window.GicAuditEmail.buildBatch(currentJobs,contacts):null};
 if(confirming){result.workflowStatus='audit-job';result.requestStageCompletedAt=r.requestStageCompletedAt||now;}
 return result;
}
function updateConfirmed(rows,snapshot,entry,value,now,contacts){
 const old=rows.find(r=>String(r.id)===String(snapshot.id))?.auditJobs?.[entry.key];
 if(!old||old.status!=='confirmed'||old.number!==entry.saved?.number)throw Error('ไม่พบงานที่ยืนยันแล้ว กรุณาเปิดจากตารางใหม่');
 const result=prepareSave(rows,snapshot,[entry],[value],[0],true,now,contacts);
 result.auditEmailNotification=window.GicAuditEmail.buildBatch(Object.values(result.auditJobs).filter(j=>j.status==='confirmed'),contacts);
 return result;
}
const retentionMs=7*24*60*60*1000;
function requestQueueEntry(record,standard,now=Date.now()){
 if(record.requestCancellation||record.removedFromRequestQueueAt)return null;
 const match=plan(record).find(e=>e.standard===standard);
 const job=match?.saved;
 if(job?.status==='cancelled')return {approved:false,cancelled:true,slot:match.key,until:null};
 if(job?.status==='confirmed'){
  const approvedAt=Date.parse(job.confirmedAt||record.requestStageCompletedAt);
  if(!Number.isFinite(approvedAt)||now>=approvedAt+retentionMs)return null;
  return {approved:true,slot:match.key,until:approvedAt+retentionMs};
 }
 return pending(record)?{approved:false,slot:match?.key||'1',until:null}:null;
}
window.GicAuditModel={driveError,requestQueueEntry,retentionMs,revision,duplicateTeam,duplicateMessage,standards,pending,plan,validate,prepareSave,updateConfirmed};
})();
(()=>{
const $=id=>document.getElementById(id),container=$('audit-job-forms'),template=$('audit-job-template'),batch=$('audit-batch-actions'),message=$('audit-batch-message'),picker=$('audit-record-picker'),M=GicAuditModel,peopleKey='gic-service.audit-people.v1';
let dbPromise,snapshot=null,entries=[],busy=false,opening=false,detailMode=false;
const dirty=()=>entries.some(e=>e.dirty);
async function db(){return GicCloud.database();}
async function all(){const d=await db();return new Promise((resolve,reject)=>{const q=d.transaction('requests').objectStore('requests').getAll();q.onsuccess=()=>resolve(window.GicPermissions?GicPermissions.filterRecords(q.result.filter(r=>r.kind!=='impartiality-meeting'),'jobs'):q.result.filter(r=>r.kind!=='impartiality-meeting'));q.onerror=()=>reject(q.error);});}
window.isPendingAuditRequest=M.pending;
// Legacy arrays supplement the built-in list. A versioned list can omit retired people.
const activeRosterTag='@gic/active-roster:v2';
function people(){
 const stored=JSON.parse(GicCloud.cacheGet(peopleKey)||'[]');
 if(!Array.isArray(stored)||stored.some(name=>typeof name!=='string'))throw Error('อ่านรายชื่อบุคลากรไม่สำเร็จ');
 const names=stored[0]===activeRosterTag?stored.slice(1):[...GicAuditPeople.names,...stored];
 return [...new Set(names.map(GicAuditPeople.fullName))].filter(name=>name&&GicAuditPeople.isSelectable(name));
}
window.gicAuditPeople=people;
const field=(e,id)=>e.form.querySelector('[data-field="'+id+'"]');
const group=(e,name)=>[...e.form.querySelectorAll('[data-group="'+name+'"]')];
const mark=(e,role)=>[...e.form.querySelectorAll('[data-audit-star]')].find(n=>n.dataset.auditStar===role);
function populateRole(select,list,selected,saved){
 select.replaceChildren(new Option('เลือกบุคลากร',''));
 for(const name of list)select.add(new Option(name,name));
 if(saved&&saved===selected&&!list.includes(saved)){
  const historical=new Option(saved+' (ออกจากรายชื่อแล้ว)',saved);
  historical.disabled=true;select.add(historical);
 }
 select.value=selected;
 if(select.selectedIndex<0)select.value='';
}
function refreshRoster(){
 const list=people();
 for(const e of entries){
  for(const select of e.form.querySelectorAll('[data-audit-role]')){
   const saved=GicAuditPeople.fullName(e.saved?.team?.[select.dataset.auditRole]),selected=select.value;
   populateRole(select,list,selected,saved);
   if(selected!==select.value)select.dispatchEvent(new Event('change',{bubbles:true}));
  }
 }
}
window.addEventListener('storage',event=>{if(event.key===peopleKey)refreshRoster();});
function mode(e){for(const [kind,wrap] of [['surveillance','audit-visit-wrap'],['other','audit-other-wrap']])field(e,wrap).hidden=!group(e,'audit-kind').find(n=>n.value===kind).checked;const timed=group(e,'audit-mode').some(n=>n.checked&&n.value==='timed');e.form.querySelectorAll('.audit-time').forEach(n=>n.hidden=!timed);}
function badge(){$('audit-status').hidden=!entries.length;const confirmed=entries.length&&entries.every(e=>e.saved?.status==='confirmed'&&!e.dirty);$('audit-status').textContent=confirmed?'ยืนยันแล้ว '+entries.length+' Jobs':dirty()?'มีการแก้ไขที่ยังไม่บันทึก':'ฉบับร่าง';$('audit-status').classList.toggle('confirmed',!!confirmed);}
function updateMeta(e){field(e,'audit-number').value=e.saved?.number||'';field(e,'audit-number').placeholder='รันเลขเมื่อกดยืนยัน';field(e,'audit-revision').value=window.GicAuditModel.revision(e.saved,{});field(e,'audit-context').textContent=e.standard+' • คำขอ '+snapshot.id+' • '+(e.dirty?'ยังไม่บันทึก':e.saved?.status==='confirmed'?'ยืนยันแล้ว':e.saved?'บันทึกฉบับร่างแล้ว':'งานใหม่');}
function values(e){const read=id=>field(e,'audit-'+id).value.trim(),timed=group(e,'audit-mode').some(n=>n.checked&&n.value==='timed'),selected=name=>group(e,name).filter(n=>n.checked).map(n=>n.value),team=[...e.form.querySelectorAll('[data-audit-role]')].filter(select=>!select.hasAttribute('data-extra-role')||select.value);return {jobDriveUrl:read('job-drive'),contactEmail:read('contact-email'),province:e.saved?.province||(typeof readClients==='function'?readClients().find(c=>String(c.id)===String(snapshot.clientId))?.province:'')||'',travel:read('travel'),notes:read('notes'),auditMethods:selected('audit-method'),isic:read('isic'),subcategory:read('subcategory'),accredit:read('accredit'),manday:read('manday'),address:read('address'),contact:read('contact'),phone:read('phone'),scope:read('scope'),auditTypes:selected('audit-kind'),surveillanceVisit:selected('audit-kind').includes('surveillance')?read('visit'):'',otherAuditType:selected('audit-kind').includes('other')?read('other'):'',mode:timed?'timed':'all-day',startDate:read('start'),endDate:read('end'),startTime:timed?read('start-time'):'',endTime:timed?read('end-time'):'',team:Object.fromEntries(team.map(s=>[s.dataset.auditRole,s.value])),teamMultiJob:Object.fromEntries(team.map(s=>[s.dataset.auditRole,!!s.value&&[...e.form.querySelectorAll('[data-audit-multi]')].find(n=>n.dataset.auditMulti===s.dataset.auditRole).checked])),teamStars:Object.fromEntries(team.map(s=>[s.dataset.auditRole,!!s.value&&mark(e,s.dataset.auditRole).checked]))};}
let conflictSequence=0,conflictTimer;
function lockConfirmation(locked){container.querySelectorAll('[data-confirm-all],'+(detailMode?'[data-field="audit-save"]':'[data-unused-confirm]')).forEach(button=>{button.disabled=busy||locked;button.title=locked?'กรุณาตรวจจำนวนงานต่อวันและช่องมากกว่า 1 Job หรือรอการตรวจสอบให้เสร็จ':'';});$('audit-confirm-all').disabled=busy||locked;}
function showConflicts(conflicts){lockConfirmation(conflicts.some(c=>c.length));entries.forEach((e,i)=>{const box=e.form.querySelector('.audit-conflicts');box.replaceChildren();box.hidden=!conflicts[i]?.length;if(box.hidden)return;const title=document.createElement('strong');title.textContent='ตรวจจำนวนงานของผู้ตรวจต่อวัน';const list=document.createElement('ul');for(const conflict of conflicts[i]){const item=document.createElement('li');item.textContent=GicAuditConflicts.describe(conflict);list.append(item);}box.append(title,list);});}
function leaveMessage(match){
 const date=value=>value.split('-').reverse().join('/');
 const period=date(match.start)+(match.end!==match.start?' – '+date(match.end):'');
 return match.person+' ไม่ว่าง · '+GicLeave.types[match.type]+' · '+period;
}
async function loadConflicts(record,jobs,data){
 const checkLeave=window.GicLeave?.internal()&&data.some(job=>job.startDate&&Object.values(job.team).some(Boolean));
 const [rows,leaves]=await Promise.all([all(),checkLeave?GicLeave.list('team'):[]]);
 const contacts=leaves.length?GicAccounts.auditContacts():[];
 return {work:GicAuditConflicts.find(rows,record.id,jobs,data),leave:data.map(job=>GicAuditConflicts.findLeave(job,leaves,contacts))};
}
function displayChecks(result){
 showConflicts(result.work);
 entries.forEach((entry,index)=>{
  for(const warning of entry.form.querySelectorAll('[data-leave-role]')){
   const messages=result.leave[index].filter(match=>match.role===warning.dataset.leaveRole).map(leaveMessage);
   warning.textContent=messages.join('\n');warning.hidden=!messages.length;
  }
 });
}
async function checkConflicts(){
 const turn=++conflictSequence;
 if(!snapshot||!entries.length)return;
 try{
  const result=await loadConflicts(snapshot,entries,entries.map(values));
  if(turn===conflictSequence&&snapshot)displayChecks(result);
 }catch(error){
  if(turn!==conflictSequence)return;
  entries.forEach(e=>{const box=e.form.querySelector('.audit-conflicts');box.hidden=false;box.textContent='ตรวจตารางงานและวันลาไม่สำเร็จ กรุณาลองใหม่: '+error.message;});
 }
}
function scheduleConflictCheck(){lockConfirmation(true);++conflictSequence;clearTimeout(conflictTimer);conflictTimer=setTimeout(checkConflicts,150);}
window.addEventListener('gic-sign-change',scheduleConflictCheck);
window.addEventListener('gic-leave-change',scheduleConflictCheck);
window.addEventListener('focus',scheduleConflictCheck);
function showTeamDuplicates(e){
 const selects=[...e.form.querySelectorAll('[data-audit-role]')],team=Object.fromEntries(selects.map(s=>[s.dataset.auditRole,s.value])),duplicates=M.duplicateTeam(team),box=e.form.querySelector('.audit-team-duplicates');
 box.textContent=M.duplicateMessage(team);box.hidden=!duplicates.length;
 const roles=new Set(duplicates.flatMap(d=>d.roles));selects.forEach(s=>{if(roles.has(s.dataset.auditRole))s.setAttribute('aria-invalid','true');else s.removeAttribute('aria-invalid');});
}
// The handle moves in equal steps. Only the displayed Man Day value belongs in the job.
const manDays = ['0', '0.25', '0.5', '1', '1.5', '2', '2.5', '3'];
function setupManDay(entry) {
 const fieldValue = field(entry, 'audit-manday');
 const slider = field(entry, 'audit-manday-slider');
 const track = slider.parentElement;
 const reel = track.querySelector('.md-reel');
 const last = manDays.length - 1;
 slider.max = last;
 const saved = entry.saved ? String(entry.saved.manday ?? '').trim() : manDays[0];
 fieldValue.value = saved;
 const initial = saved === '' ? -1 : manDays.findIndex(day => Number(day) === Number(saved));
 slider.value = Math.max(initial, 0);
 // Keep older free-text and empty fields intact until the user makes a selection.
 const labels = initial < 0 ? [...manDays, saved || '—'] : manDays;
 for (const label of labels) {
  const row = document.createElement('div');
  row.textContent = label;
  reel.append(row);
 }
 function render(index, position) {
  track.style.setProperty('--md-progress', position / last);
  reel.style.transform = 'translateY(' + (-100 * index) + '%)';
  slider.setAttribute('aria-valuetext', labels[index] + ' Man Day');
 }
 render(initial < 0 ? last + 1 : initial, slider.valueAsNumber);
 if (initial < 0 && saved) track.title = saved;
 function select(index, position) {
  fieldValue.value = manDays[index];
  slider.value = index;
  track.removeAttribute('title');
  render(index, position);
 }
 slider.addEventListener('input', () => select(slider.valueAsNumber, slider.valueAsNumber));
 // A legacy value starts at the left edge, where Home would not emit a native input event.
 if (initial < 0) slider.addEventListener('keydown', event => {
  if (event.key === 'Home' && slider.valueAsNumber === 0 && fieldValue.value !== manDays[0]) {
   slider.dispatchEvent(new Event('input', {bubbles:true}));
  }
 });

 // Measure the travel between grip centres in viewport pixels, including workspace zoom.
 let drag = null;
 function move(event) {
  if (event.pointerId !== drag?.id || slider.disabled) return;
  // Let vertical touch scrolling pass through without selecting a different workload.
  if (drag.pending && event.type !== 'pointerup' && Math.abs(event.clientX - drag.downX) < 7) return;
  drag.pending = false;
  const position = Math.max(0, Math.min(last, (event.clientX - drag.start) * last / drag.width));
  const index = Math.round(position);
  const changed = fieldValue.value !== manDays[index];
  select(index, position);
  if (changed) fieldValue.dispatchEvent(new Event('input', {bubbles:true}));
 }
 track.addEventListener('pointerdown', event => {
  if (slider.disabled || event.button !== 0 || !event.isPrimary || drag) return;
  const bounds = slider.getBoundingClientRect();
  if (!bounds.width) return;
  event.preventDefault();
  slider.focus({preventScroll:true});
  const offset = event.clientX - (bounds.left + bounds.width * slider.valueAsNumber / last);
  const nearGrip = Math.abs(offset) < Math.min(bounds.height / 2, bounds.width / (2 * last));
  drag = {id:event.pointerId, width:bounds.width, start:bounds.left + (nearGrip ? offset : 0),
          pending:event.pointerType === 'touch', downX:event.clientX};
  track.setPointerCapture(event.pointerId);
  track.classList.add('md-dragging');
  move(event);
 });
 track.addEventListener('pointermove', move);
 track.addEventListener('pointerup', move);
 track.addEventListener('lostpointercapture', event => {
  if (event.pointerId !== drag?.id) return;
  drag = null;
  track.classList.remove('md-dragging');
  track.style.setProperty('--md-progress', slider.valueAsNumber / last);
 });
}
function makeForm(e,i,total,client){
 const form=template.content.firstElementChild.cloneNode(true);e.form=form;form.id='audit-job-'+i;
 form.querySelectorAll('[id]').forEach(n=>{n.dataset.field=n.id;n.id=n.id+'--job-'+i;});
 form.querySelectorAll('[for]').forEach(n=>n.htmlFor=n.htmlFor+'--job-'+i);
 form.querySelectorAll('[name]').forEach(n=>{n.dataset.group=n.name;n.name=n.name+'--job-'+i;});
 form.querySelector('h3').textContent=detailMode?'Audit Job '+e.saved.number:'Audit Job '+(i+1)+' / '+total;
 const job=e.saved||{},fill=(id,value)=>field(e,'audit-'+id).value=value||'';
 fill('job-drive',job.jobDriveUrl);
 const driveInput=field(e,'audit-job-drive'),driveOpen=form.querySelector('.audit-drive-open'),driveWarning=field(e,'audit-drive-error');
 driveInput.setAttribute('aria-describedby',driveWarning.id);
 function syncDrive(){
  const value=driveInput.value.trim(),href=value&&window.GicAuditChecklist?.driveUrl(value);
  if(href)driveOpen.href=href;
  else driveOpen.removeAttribute('href');
  driveOpen.setAttribute('aria-disabled',String(!href));
  const invalid=!!value&&!href;
  driveInput.setAttribute('aria-invalid',String(invalid));
  driveWarning.hidden=!invalid;
  driveWarning.textContent=invalid?M.driveError:'';
 }
 driveInput.addEventListener('input',syncDrive);
 driveInput.addEventListener('change',syncDrive);
 syncDrive();
 fill('request',snapshot.id);fill('standards',e.standard);fill('company',snapshot.company);fill('address',job.address||client?.address);fill('contact',job.contact||client?.contact);fill('phone',job.phone||client?.phone);fill('contact-email',job.contactEmail||client?.email);
 // Keep a previously typed value on its own job until a replacement is chosen.
 const travel=field(e,'audit-travel');
 if(job.travel&&![...travel.options].some(option=>option.value===job.travel)){
  const previous=new Option(job.travel,job.travel);
  previous.disabled=true;
  travel.add(previous);
 }
 for(const key of ['scope','isic','subcategory','accredit','travel','notes'])fill(key,job[key]);
 setupManDay(e);
 for(const [key,prop] of [['start','startDate'],['end','endDate'],['start-time','startTime'],['end-time','endTime'],['visit','surveillanceVisit'],['other','otherAuditType']])fill(key,job[prop]);
 for(const [name,prop] of [['audit-kind','auditTypes'],['audit-method','auditMethods']])group(e,name).forEach(n=>n.checked=(job[prop]||[]).includes(n.value));
 group(e,'audit-mode').forEach(n=>n.checked=n.value===(job.mode||'all-day'));
 function setupRole(select){
  const role=select.dataset.auditRole,choice=select.closest('.audit-person-choice');
  const name=GicAuditPeople.fullName(job.team?.[role]);
  populateRole(select,people(),name,name);
  const multi=document.createElement('input'),label=document.createElement('label');
  multi.type='checkbox';multi.dataset.auditMulti=role;multi.checked=!!name&&job.teamMultiJob?.[role]===true;
  multi.disabled=!name;multi.setAttribute('aria-label','มากกว่า 1 Job สำหรับ '+role);
  label.className='audit-multi-job';label.append(multi,document.createTextNode('มากกว่า 1 Job'));
  const starLabel=choice.querySelector('.audit-person-mark'),star=starLabel.querySelector('input');
  star.dataset.auditStar=role;star.setAttribute('aria-label','ทำเครื่องหมายในอีเมลสำหรับ '+role);
  star.checked=!!name&&!!job.teamStars?.[role];
  const symbol=document.createElement('span');
  symbol.className='audit-red-star';
  symbol.setAttribute('aria-hidden','true');
  symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>';
  starLabel.append(symbol);
  const row=document.createElement('div');row.className='audit-person-options';row.append(label,starLabel);
  const leave=document.createElement('p');leave.className='audit-leave-warning';leave.dataset.leaveRole=role;leave.hidden=true;
  leave.id=select.id+'-leave';leave.setAttribute('role','status');select.setAttribute('aria-describedby',leave.id);
  choice.after(leave,row);
  select.addEventListener('change',()=>{multi.checked=false;multi.disabled=!select.value;star.checked=false;});
 }
 function slotButton(text,title){
  const button=document.createElement('button');button.type='button';button.className='audit-slot-button';
  button.textContent=text;button.title=title;button.setAttribute('aria-label',title);return button;
 }
 for(const select of form.querySelectorAll('[data-audit-role]')){
  setupRole(select);
  const base=select.dataset.auditRole;
  if(base!=='Observer'&&base!=='Technical')continue;
  const host=select.closest('.audit-person-choice').parentElement;
  let next=2;
  function addSlot(number){
   const role=base+' '+number;
   const source=template.content.querySelector('[data-audit-role="'+base+'"]');
   const block=source.closest('.audit-person-choice').parentElement.cloneNode(true);
   block.className='audit-extra-slot';
   const extra=block.querySelector('select'),label=block.querySelector('label'),id=select.id+'-slot-'+number;
   extra.dataset.auditRole=role;extra.dataset.extraRole='';extra.id=id;label.htmlFor=id;label.textContent=role;
   host.append(block);setupRole(extra);
   const remove=slotButton('−','เอาช่อง '+role+' ออกจากงานนี้');
   extra.closest('.audit-person-choice').append(remove);
   remove.onclick=()=>{const assigned=!!extra.value;block.remove();if(assigned)host.dispatchEvent(new Event('change',{bubbles:true}));add.focus();};
   next=Math.max(next,number+1);return extra;
  }
  const add=slotButton('+','เพิ่ม '+base);select.closest('.audit-person-choice').append(add);
  add.onclick=()=>{const extra=addSlot(next);requestAnimationFrame(()=>{(extra.closest('.gic-select')?.querySelector('[role="combobox"]')||extra).focus();});};
  const numbers=Object.keys(job.team||{}).filter(key=>key.startsWith(base+' ')).map(key=>Number(key.slice(base.length+1))).filter(n=>Number.isSafeInteger(n)&&n>=2);
  numbers.sort((a,b)=>a-b).forEach(addSlot);
 }
 const warning=document.createElement('div');warning.className='audit-conflicts';warning.hidden=true;warning.setAttribute('role','status');warning.setAttribute('aria-live','polite');form.querySelector('.audit-actions').before(warning);
 const duplicateWarning=document.createElement('div');duplicateWarning.className='audit-conflicts audit-team-duplicates';duplicateWarning.setAttribute('role','alert');form.querySelector('.audit-actions').before(duplicateWarning);showTeamDuplicates(e);
 const changed=event=>{if(busy)return;
 if(!detailMode){const copied=GicAuditShared.copy(entries,e,event.target);for(const target of copied){
 if(event.target.dataset.auditRole){const role=event.target.dataset.auditRole;const multi=[...target.form.querySelectorAll('[data-audit-multi]')].find(n=>n.dataset.auditMulti===role);if(multi){multi.checked=false;multi.disabled=!event.target.value;}mark(target,role).checked=false;}
 target.dirty=true;mode(target);showTeamDuplicates(target);updateMeta(target);field(target,'audit-message').textContent='เติมข้อมูลจาก Job 1 แล้ว • ยังไม่บันทึก';
 }}showTeamDuplicates(e);scheduleConflictCheck();e.dirty=true;mode(e);updateMeta(e);badge();field(e,'audit-message').textContent='';message.textContent='';$('audit-email-preview').hidden=true;};
 form.addEventListener('input',changed);form.addEventListener('change',changed);
 form.onsubmit=event=>{event.preventDefault();persist(detailMode,i);};field(e,'audit-save').textContent=detailMode?'บันทึกการแก้ไข':'บันทึก Job '+(i+1);
 field(e,'add-auditor').onclick=()=>openRoster(false);
 field(e,'remove-auditor').onclick=()=>openRoster(true);
 if(!detailMode&&i===total-1){const confirm=document.createElement('button');confirm.type='button';confirm.className='continue-btn';confirm.dataset.confirmAll='true';confirm.textContent='ยืนยันทุกมาตรฐาน ('+total+' Jobs)';confirm.onclick=()=>persist(true);form.querySelector('.audit-actions').append(confirm);}
 window.GicReferrals?.mount(e,snapshot);updateMeta(e);mode(e);return form;
}
function renderEmail(){const jobs=entries.map(e=>e.saved);const show=jobs.length&&jobs.every(j=>j?.status==='confirmed')&&!dirty();$('audit-email-preview').hidden=!show;if(!show)return;const email=GicAuditEmail.buildBatch(jobs,GicAccounts.auditContacts());$('audit-email-state').textContent='อีเมลรวม '+jobs.length+' Jobs • เตรียมข้อความแล้ว ยังไม่ได้ส่งอีเมล รอเชื่อมอีเมลผู้ส่ง'+(email.missing.length?' • ยังไม่มีอีเมลของ: '+email.missing.join(', '):'');$('audit-email-to').textContent='ถึง: '+(email.recipients.join(', ')||'ยังไม่มีอีเมลผู้รับ');$('audit-email-subject').textContent=email.subject;$('audit-email-body').innerHTML=email.html;}
window.openAuditJob=async(id,key,single=false)=>{
 if(busy||opening)return;if(dirty()&&!confirm('มีข้อมูลที่ยังไม่บันทึก ต้องการเปิดคำขออื่นหรือไม่?'))return;opening=true;picker.disabled=true;
 try{$('audit-load-message').textContent='กำลังโหลดข้อมูลคำขอ…';const d=await db();const r=await new Promise((resolve,reject)=>{const tx=d.transaction('requests','readonly'),q=tx.objectStore('requests').get(String(id));q.onsuccess=()=>{try{const result=q.result;if(!result)throw Error('ไม่พบคำขอ');window.GicPermissions?.assert('jobs','view',result,single?result.auditJobs?.[String(key)]:null);resolve(result);}catch(error){reject(error);}};q.onerror=()=>reject(q.error);tx.onabort=()=>reject(tx.error||Error('อ่านคำขอไม่สำเร็จ'));});if(!r)throw Error('ไม่พบคำขอ');if(!M.pending(r)&&!r.requestStageCompletedAt&&!Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed'))throw Error('กรุณาส่งคำขอจากทะเบียนคำขอก่อนสร้าง Audit Job');const selected=r.auditJobs?.[String(key)];if(single&&selected?.status!=='confirmed')throw Error('ไม่พบงานที่ยืนยันแล้ว');const planned=single?[{key:String(key),standard:selected.standardKey||selected.standards?.[0]||'',saved:selected}]:M.plan(r);if(!planned.length)throw Error('คำขอนี้ยังไม่ได้ระบุมาตรฐาน');people();detailMode=single;snapshot=r;entries=planned.map(e=>({...e,dirty:false}));const client=readClients().find(c=>c.id===r.clientId);container.replaceChildren(...entries.map((e,i)=>makeForm(e,i,entries.length,client)));batch.hidden=false;$('audit-confirm-all').hidden=true;message.textContent='';$('audit-load-message').textContent='';picker.closest('.client-panel').hidden=detailMode;$('audit-back-label').textContent=detailMode?'กลับตาราง Audit Job':'กลับทะเบียนคำขอ';renderEmail();badge();scheduleConflictCheck();showPage('Audit Job');const target=entries.find(e=>e.key===String(key))||entries[0];target.form.scrollIntoView({block:'start'});
 }catch(error){$('audit-load-message').textContent='โหลดคำขอไม่สำเร็จ: '+error.message;}finally{opening=false;picker.disabled=false;scheduleConflictCheck();}
};
window.prepareAuditMenu=async()=>{try{const rows=await all();picker.replaceChildren(new Option('เลือกคำขอ',''));rows.filter(M.pending).sort((a,b)=>(b.submittedAt||'').localeCompare(a.submittedAt||'')).forEach(r=>picker.add(new Option(r.id+' · '+r.company+(GicAuditSearch.numbers(r).length?' · '+GicAuditSearch.numbers(r).join(', '):''),r.id+'|1')));picker.value=snapshot&&M.pending(snapshot)?snapshot.id+'|1':'';}catch(error){$('audit-load-message').textContent=error.message;}};
picker.onchange=()=>{if(picker.value){const [id,key]=picker.value.split('|');window.openAuditJob(id,key);}};
async function persist(confirming,index){
 if(busy||opening||!snapshot)return;const data=entries.map(values),indices=confirming?entries.map((_,i)=>i):[index];message.textContent='';
 for(const i of indices){const error=M.validate(data[i],confirming);field(entries[i],'audit-message').textContent=error;if(error){message.textContent='Job '+(i+1)+' • '+entries[i].standard+': '+error;field(entries[i],'audit-message').scrollIntoView({block:'center'});return;}}
 const checkingSnapshot=snapshot;
 try{
  const checks=await loadConflicts(checkingSnapshot,entries,data);
  if(snapshot!==checkingSnapshot||JSON.stringify(entries.map(values))!==JSON.stringify(data)){scheduleConflictCheck();return;}
  displayChecks(checks);
  if(confirming&&checks.work.some(c=>c.length)){message.textContent='ไม่สามารถยืนยันได้: ทีมผู้ตรวจมีตารางงานซ้ำ กรุณาแก้วันเวลา หรือเปลี่ยนผู้ตรวจก่อนยืนยัน';return;}
  const warnings=[...new Set(checks.leave.flat().map(leaveMessage))];
  if(confirming&&warnings.length&&!window.confirm(warnings.join('\n')+'\n\nยังต้องการยืนยันทีมผู้ตรวจชุดนี้หรือไม่?'))return;
 }catch(error){message.textContent='ตรวจตารางงานและวันลาไม่สำเร็จ: '+error.message;return;}
 if(busy||opening||!snapshot)return;
 busy=true;container.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=true);picker.disabled=true;
 try{const contacts=GicAccounts.auditContacts(),d=await db();let changedRefs=false;const saved=await new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),store=tx.objectStore('requests'),q=store.getAll();let result,failure;q.onsuccess=()=>{try{result=detailMode?M.updateConfirmed(q.result,snapshot,entries[0],data[0],new Date().toISOString(),contacts):M.prepareSave(q.result,snapshot,entries,data,indices,confirming,new Date().toISOString(),contacts);window.GicPermissions?.assert('jobs',detailMode?'edit':'create',snapshot,detailMode?snapshot.auditJobs?.[entries[0].key]:null);for(const i of indices){const job=result.auditJobs[entries[i].key];job.createdById=job.createdById||GicAccounts.current()?.id;}result=GicJobHistory.capture(q.result.find(r=>r.id===result.id),result,GicAccounts.current());const referrals=window.GicReferrals?.changes(entries,indices,result);if(referrals?.length){tx.referrals=referrals;changedRefs=true;}store.put(result);}catch(error){failure=error;tx.abort();}};tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(failure||tx.error||Error('บันทึกไม่สำเร็จ'));tx.onerror=()=>reject(failure||tx.error);});snapshot=saved;if(changedRefs&&!confirming)for(const i of indices)window.GicReferrals.mount(entries[i],saved);for(const i of indices){const e=entries[i];e.saved=saved.auditJobs[e.key];e.dirty=false;updateMeta(e);field(e,'audit-message').textContent=e.saved.number?'บันทึก '+e.saved.number+' เรียบร้อยแล้ว':'บันทึกฉบับร่างแล้ว • จะออกเลขงานเมื่อกดยืนยัน';}badge();renderEmail();window.GicSigning?.signal();await window.refreshSubmittedRequests?.();if(confirming){$('audit-success-number').textContent=entries.map(e=>e.saved.number).join(', ');$('audit-success-dialog').showModal();window.resetAuditJob();await window.prepareAuditMenu();}if(!confirming)message.textContent=(entries[index].saved.number?'บันทึก '+entries[index].saved.number+' แล้ว':'บันทึกฉบับร่างแล้ว • จะออกเลขงานเมื่อกดยืนยัน')+' • ฟอร์มมาตรฐานอื่นยังคงข้อมูลที่กรอกไว้';
 }catch(error){message.textContent=error.message;}finally{busy=false;container.querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=false);picker.disabled=false;scheduleConflictCheck();}
}
$('audit-confirm-all').onclick=()=>persist(true);
$('audit-success-ok').onclick=()=>{$('audit-success-dialog').close();showPage('status:audit-job');window.GicWorkspace.scrollTo(0,0);};$('audit-success-dialog').addEventListener('cancel',e=>e.preventDefault());$('audit-back').onclick=()=>{if(dirty()&&!confirm('มีข้อมูลที่ยังไม่บันทึก ต้องการกลับหรือไม่?'))return;const target=detailMode?'status:audit-job':'ทะเบียนคำขอ';window.resetAuditJob();showPage(target);};
function openRoster(remove){
 const form=$('auditor-form'),picker=$('auditor-remove-name');
 form.reset();form.dataset.mode=remove?'remove':'add';
 $('auditor-error').textContent='';$('auditor-add-fields').hidden=remove;$('auditor-remove-fields').hidden=!remove;
 $('auditor-name').disabled=remove;picker.disabled=!remove;picker.required=remove;
 const action=remove?'ลบรายชื่อ':'เพิ่มรายชื่อ';
 form.querySelector('h2').textContent=action+'บุคลากร';
 form.querySelector('[type="submit"]').textContent=action;
 if(remove)picker.replaceChildren(new Option('เลือกบุคลากร',''),...people().map(name=>new Option(name,name)));
 $('auditor-dialog').showModal();
}
$('auditor-cancel').onclick=()=>$('auditor-dialog').close();
$('auditor-form').onsubmit=async event=>{
 event.preventDefault();
 const form=event.currentTarget,submit=form.querySelector('[type="submit"]');
 if(submit.disabled)return;
 const remove=form.dataset.mode==='remove',name=GicAuditPeople.fullName($(remove?'auditor-remove-name':'auditor-name').value);
 if(!name||name===activeRosterTag||!GicAuditPeople.isSelectable(name)){$('auditor-error').textContent='กรุณาระบุชื่อบุคลากรที่เลือกได้';return;}
 submit.disabled=true;
 try{
  const save=()=>{const list=people();return GicCloud.setting('people',[activeRosterTag,...(remove?list.filter(n=>n!==name):new Set([...list,name]))]);};
  if(navigator.locks)await navigator.locks.request('gic-audit-people',save);else await save();
  refreshRoster();$('auditor-dialog').close();
 }catch(error){$('auditor-error').textContent=error.message;}finally{submit.disabled=false;}
};
window.prepareAuditPage=()=>{if(!opening&&detailMode)window.resetAuditJob();return Promise.all([window.prepareAuditMenu(),window.refreshSubmittedRequests?.()]);};
window.resetAuditJob=()=>{detailMode=false;picker.value='';picker.closest('.client-panel').hidden=false;$('audit-back-label').textContent='กลับทะเบียนคำขอ';snapshot=null;entries=[];container.replaceChildren();batch.hidden=true;$('audit-email-preview').hidden=true;message.textContent='';$('audit-load-message').textContent='';badge();};badge();window.addEventListener('beforeunload',event=>{if(dirty()){event.preventDefault();event.returnValue='';}});
})();
