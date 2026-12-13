(()=>{
const roles={'Lead Auditor':'LA',Auditor1:'A',Auditor2:'A',Auditor3:'A','Trainee Auditor':'PA',Technical:'TE',Observer:'OBS'};
const types={stage1:'Stage 1',stage2:'Stage 2',surveillance:'Sur.',recertification:'Re-certification','follow-up':'Follow-up',other:'Other'};
const canonical=n=>window.GicAuditPeople?.fullName(n)||String(n||'').trim();
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function teamRoles(assignments){
 const team=new Map();
 for(const [role,value] of Object.entries(assignments||{})){
  const name=canonical(value);
  if(!name)continue;
  const label=roles[role.replace(/^(Observer|Technical) \d+$/,'$1')]||role;
  if(!team.has(name))team.set(name,[]);
  const labels=team.get(name);
  if(!labels.includes(label))labels.push(label);
 }
 return team;
}
function model(records,month,roster=[],query=''){
 const [year,m]=month.split('-').map(Number),days=new Date(Date.UTC(year,m,0)).getUTCDate(),first=month+'-01',last=month+'-'+String(days).padStart(2,'0');const people=new Map(roster.map(canonical).filter(n=>n&&(!window.GicAuditPeople?.isSelectable||GicAuditPeople.isSelectable(n))).map(name=>[name,{name,jobs:[]} ]));let invalid=0;const unique=new Set();const needle=window.GicAuditSearch?GicAuditSearch.normalize(query):query.trim().toLocaleLowerCase();
 for(const r of records)for(const [slot,j] of Object.entries(r.auditJobs||{})){
 if(j.status!=='confirmed')continue;if(!validDate(j.startDate)||!validDate(j.endDate)||j.endDate<j.startDate){invalid++;continue;}if(j.endDate<first||j.startDate>last)continue;
 const team=teamRoles(j.team);
 for(const [name,personRoles] of team){if(!people.has(name))people.set(name,{name,jobs:[]});const item={...j,company:j.company||r.company||'',clientId:j.clientId||r.clientId||'',requestId:r.id,slot,roles:personRoles,nameOnly:Object.entries(j.team||{}).some(([role,n])=>canonical(n)===name&&!!j.teamStars?.[role]),firstDay:Number((j.startDate<first?first:j.startDate).slice(-2)),lastDay:Number((j.endDate>last?last:j.endDate).slice(-2))};
 const match=(window.GicAuditSearch?GicAuditSearch.normalize([name,j.number,item.company,...(j.standards||[])].join(' ')):[name,j.number,item.company,...(j.standards||[])].join(' ').toLocaleLowerCase()).includes(needle);if(match){people.get(name).jobs.push(item);unique.add(String(r.id)+'|'+slot);}}
 }
 return {days,people:[...people.values()].filter(p=>!needle||p.jobs.length||p.name.toLocaleLowerCase().includes(needle)).map(p=>({...p,jobs:p.jobs.sort((a,b)=>a.startDate.localeCompare(b.startDate)||(a.startTime||'').localeCompare(b.startTime||'')||a.number.localeCompare(b.number))})).sort((a,b)=>Number(b.jobs.some(j=>j.roles.includes('LA')))-Number(a.jobs.some(j=>j.roles.includes('LA')))),count:unique.size,invalid};
}
window.GicJobCalendar={model,teamRoles};
const root=document.getElementById('job-calendar-content');if(!root)return;
const $=id=>document.getElementById(id),month=$('jc-month'),search=$('jc-search'),scroll=$('jc-scroll');let data=[],leaveRows=[],sequence=0;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());month.value=today().slice(0,7);
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
const nameOnlyText='มีชื่อในทีม แต่ไม่ได้ออกไซต์งานจริง';
function star(){
 const badge=el('span',undefined,'jc-name-only-star');
 badge.title=nameOnlyText;
 badge.setAttribute('role','img');
 badge.setAttribute('aria-label',nameOnlyText);
 badge.append(icon('asterisk'));
 return badge;
}
function personLabel(name,contacts,nameOnly=false){
 const key=n=>canonical(n).normalize('NFC').replace(/\s+/g,' ').trim();
 const contact=contacts.find(p=>key(p.name)===key(name));
 const wrap=el('span',undefined,'jc-person-label'),image=el('img',undefined,'jc-person-avatar');
 image.alt='';image.width=38;image.height=38;image.loading='lazy';
 image.onerror=()=>{image.onerror=null;image.src='assets/profile-presets/default.jpg';};
 image.src=contact?.avatar||'assets/profile-presets/default.jpg';
 const avatar=el('span',undefined,'jc-avatar-wrap');avatar.append(image);if(nameOnly)avatar.append(star());wrap.append(avatar,el('span',name));return wrap;
}
// Job details stay in the calendar; text nodes keep saved job content inert.
const iconPaths={asterisk:'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',calendar:'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2',clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',file:'M14 3H5v18h14V8ZM14 3v5h5M8 12h8m-8 4h6',pin:'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',check:'m5 12 4 4L19 6',close:'m6 6 12 12M6 18 18 6'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');path.setAttribute('d',iconPaths[name]||iconPaths.file);svg.append(path);return svg;}
$('jc-today').prepend(icon('calendar'));
const drawer=el('dialog',undefined,'jc-details');drawer.id='jc-details';drawer.setAttribute('aria-labelledby','jc-details-title');document.body.append(drawer);
let drawerOpener=null;
drawer.addEventListener('close',()=>{drawerOpener?.focus({preventScroll:true});drawerOpener=null;});
let outsideDown=false;
drawer.addEventListener('pointerdown',e=>{outsideDown=e.target===drawer&&outside(e);});
drawer.addEventListener('click',e=>{if(outsideDown&&e.target===drawer&&outside(e))drawer.close();outsideDown=false;});
function outside(e){const r=drawer.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;}
function auditType(j){return (j.auditTypes||[]).map(t=>t==='surveillance'?'Surveillance '+(j.surveillanceVisit||''):t==='other'?(j.otherAuditType||'Other'):(types[t]||t)).join(' / ')||'—';}
function dateLabel(value){return validDate(value)?new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'—';}
function openDetails(j,opener){
 closePicker();drawerOpener=opener;drawer.replaceChildren();
 const header=el('header',undefined,'jc-details-header'),title=el('h2',j.number||'รายละเอียดงาน');title.id='jc-details-title';
 const heading=el('div');heading.append(el('p','รายละเอียดงาน','jc-details-eyebrow'),title);
 const close=el('button',undefined,'jc-details-close');close.type='button';close.dataset.uiClose='';close.setAttribute('aria-label','ปิดรายละเอียดงาน');close.append(icon('close'));close.onclick=()=>drawer.close();header.append(heading,close);
 const content=el('div',undefined,'jc-details-body'),company=el('section',undefined,'jc-details-company'),status=el('span',undefined,'jc-details-status');status.append(icon('check'),el('span','ยืนยัน Audit Job แล้ว'));company.append(el('h3',j.company||'ไม่ระบุบริษัท'),status);content.append(company);
 const details=el('dl',undefined,'jc-details-fields');
 function field(label,value,symbol='file'){const row=el('div'),dt=el('dt'),dd=el('dd',value||'—');dt.append(icon(symbol),el('span',label));row.append(dt,dd);details.append(row);}
 field('Client ID',j.clientId);field('หมายเลขคำขอ',j.requestId);field('มาตรฐาน',(j.standards||[]).join(' / '));field('ประเภทการตรวจ',auditType(j));
 field('วันที่ตรวจประเมิน',dateLabel(j.startDate)+(j.endDate!==j.startDate?' – '+dateLabel(j.endDate):''),'calendar');
 field('เวลา',j.mode==='timed'?(j.startTime||'—')+' – '+(j.endTime||'—')+' น.':'เต็มวัน','clock');
 if(j.auditMethods?.length)field('วิธีการตรวจ',j.auditMethods.map(m=>({'on-site':'On site',onsite:'On site',remote:'Remote Audit'}[m]||m)).join(' / '));
 field('ที่อยู่',j.address||j.province,'pin');
 field('ขอบข่าย (Scope)',j.scope);
 field('Man Day',j.manday!==undefined&&j.manday!==null&&String(j.manday).trim()!==''?String(j.manday).trim().replace(/\s*MD$/i,'')+' MD':'');
 field('ISIC',j.isic);field('Sub-category',j.subcategory);field('Accredited',j.accredit);
 field('การเดินทาง',j.travel,'pin');
 field('ผู้ติดต่อ',j.contact);field('E-mail',j.contactEmail);field('โทรศัพท์',j.phone);content.append(details);
 const team=el('section',undefined,'jc-details-team');team.append(el('h3','ทีมตรวจประเมิน'));const contacts=window.GicAccounts?.auditContacts?.()||[];
 for(const [role,name] of Object.entries(j.team||{}).sort(([a],[b])=>Number(b==='Lead Auditor')-Number(a==='Lead Auditor'))){if(!name)continue;const member=el('div',undefined,'jc-details-member');member.append(personLabel(canonical(name),contacts,!!j.teamStars?.[role]),el('span',role,'jc-details-role'));team.append(member);}
 if(team.querySelector('.jc-name-only-star')){
  const note=el('p',nameOnlyText,'jc-star-note');
  note.prepend(icon('asterisk'));
  team.append(note);
 }
 content.append(team);
 if(j.notes){const notes=el('section',undefined,'jc-details-notes');notes.append(el('h3','หมายเหตุ'),el('p',j.notes));content.append(notes);}
 const footer=el('footer',undefined,'jc-details-footer'),done=el('button','ปิดรายละเอียด');done.dataset.uiClose='';done.type='button';done.onclick=()=>drawer.close();footer.append(el('span','เวลาอ้างอิงประเทศไทย'),done);drawer.append(header,content,footer);drawer.showModal();close.focus();
}
// The table remains the scroll source for touch, trackpads and the bottom scrollbar.
const table=$('jc-table'),pan=el('div',undefined,'jc-pan'),slider=el('input');
function panButton(direction,label){
 const button=el('button');
 button.type='button';
 button.title=label;
 button.setAttribute('aria-label',label);
 button.setAttribute('aria-controls',scroll.id);
 button.append(icon(direction));
 button.onclick=()=>stepDay(direction==='left'?-1:1);
 return button;
}
const back=panButton('left','เลื่อนตารางไปวันก่อนหน้า'),forward=panButton('right','เลื่อนตารางไปวันถัดไป');
slider.type='range';
slider.min='0';
slider.step='1';
slider.setAttribute('aria-label','เลื่อนตารางตามวันที่');
slider.setAttribute('aria-controls',scroll.id);
pan.hidden=true;
pan.append(back,slider,forward);
scroll.before(pan);
let dayWidth=0,visibleWidth=0,lastOffset=0;
function syncPan(){
 if(pan.hidden)return;
 const x=Math.min(lastOffset,Math.max(0,scroll.scrollLeft));
 slider.value=String(Math.round(x));
 back.disabled=x<0.5;
 forward.disabled=x>=lastOffset-0.5;
 const first=Math.floor(x/dayWidth)+1,last=Math.ceil((x+visibleWidth)/dayWidth);
 slider.setAttribute('aria-valuetext',first===last?'วันที่ '+first:'วันที่ '+first+' ถึง '+last);
}
function measurePan(){
 // Use the space left after the vertical scrollbar, including on narrow screens.
 scroll.style.setProperty('--jc-viewport',scroll.clientWidth+'px');
 const head=table.querySelector('[data-calendar-day]');
 dayWidth=head?.offsetWidth||0;
 visibleWidth=scroll.clientWidth-(table.querySelector('.jc-person')?.offsetWidth||0);
 lastOffset=scroll.scrollWidth-scroll.clientWidth;
 pan.hidden=!dayWidth||visibleWidth<=0||lastOffset<=0;
 if(pan.hidden)return;
 slider.max=String(lastOffset);
 slider.style.setProperty('--jc-thumb',Math.max(36,Math.round(slider.clientWidth*visibleWidth/(visibleWidth+lastOffset)))+'px');
 syncPan();
}
function stepDay(delta){
 if(!dayWidth)return;
 const index=delta>0?Math.floor(scroll.scrollLeft/dayWidth):Math.ceil(scroll.scrollLeft/dayWidth);
 panTo((index+delta)*dayWidth);
}
slider.oninput=()=>{scroll.scrollLeft=slider.valueAsNumber;syncPan();};
slider.onkeydown=e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  e.preventDefault();
  stepDay(e.key==='ArrowLeft'?-1:1);
 }
};
scroll.addEventListener('scroll',syncPan,{passive:true});
if(window.ResizeObserver){
 const resize=new ResizeObserver(measurePan);
 resize.observe(scroll);
 resize.observe(table);
}else window.addEventListener('resize',measurePan);
function goDay(day){
 const cell=table.querySelector('[data-calendar-day="'+day+'"]');
 if(!cell)return;
 panTo(cell.offsetLeft-table.querySelector('.jc-person').offsetWidth);
}
function panTo(left){
 scroll.scrollTo({left:Math.max(0,left),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function render(){if(!/^\d{4}-\d{2}$/.test(month.value))return;const contacts=window.GicAccounts?.auditContacts?.()||[],roster=[...(window.GicAuditPeople?.names||[]),...contacts.map(p=>p.name)];const view=model(data,month.value,roster,search.value),[y,m]=month.value.split('-').map(Number);$('jc-month-title').textContent=new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));$('jc-count').textContent=view.count+' งานที่ยืนยันแล้ว';$('jc-message').textContent=view.invalid?'มี '+view.invalid+' งานที่วันที่ตรวจไม่ครบหรือไม่ถูกต้อง กรุณาตรวจสอบ Audit Job':view.count?'':'ยังไม่มี Audit Job ที่ยืนยันแล้วตรงกับเดือนหรือการค้นหานี้';
 const monthEnd=month.value+'-'+view.days;
 const leaveByPerson=new Map();
 const query=search.value.trim().toLocaleLowerCase();
 for(const entry of leaveRows){
  if(entry.start>monthEnd||entry.end<month.value+'-01')continue;
  const name=canonical(entry.auditName||entry.username);
  if(query&&![name,entry.username,GicLeave.types[entry.type]].join(' ').toLocaleLowerCase().includes(query))continue;
  if(!leaveByPerson.has(name))leaveByPerson.set(name,[]);
  leaveByPerson.get(name).push(entry);
  if(!view.people.some(person=>person.name===name))view.people.push({name,jobs:[]});
 }
 if(leaveByPerson.size&&!view.count&&!view.invalid)$('jc-message').textContent='';
 const thead=el('thead'),hr=el('tr'),head=el('th','ผู้ตรวจประเมิน','jc-person');head.scope='col';hr.append(head);const ruler=$('jc-ruler');ruler.replaceChildren();
 for(let day=1;day<=view.days;day++){const date=new Date(Date.UTC(y,m-1,day)),iso=month.value+'-'+String(day).padStart(2,'0'),weekend=[0,6].includes(date.getUTCDay());const th=el('th',undefined,(weekend?'jc-weekend ':'')+(iso===today()?'jc-today':''));th.scope='col';th.dataset.calendarDay=String(day);th.append(el('strong',String(day)),el('span',new Intl.DateTimeFormat('th-TH',{weekday:'long',timeZone:'UTC'}).format(date)));hr.append(th);const button=el('button',String(day),iso===today()?'jc-date-today':'');button.type='button';button.setAttribute('aria-label','ดูวันที่ '+day);button.onclick=()=>goDay(day);ruler.append(button);}
 thead.append(hr);const body=el('tbody');for(const person of view.people){const tr=el('tr'),label=el('th',undefined,'jc-person');label.scope='row';label.append(personLabel(person.name,contacts));tr.append(label);for(let day=1;day<=view.days;day++){const date=new Date(Date.UTC(y,m-1,day)),td=el('td',undefined,[0,6].includes(date.getUTCDay())?'jc-weekend':'');const iso=month.value+'-'+String(day).padStart(2,'0');
 for(const entry of leaveByPerson.get(person.name)||[]){
  if(iso>=entry.start&&iso<=entry.end)td.append(el('span',GicLeave.types[entry.type],'leave-badge '+entry.type));
 }
 for(const j of person.jobs.filter(j=>day>=j.firstDay&&day<=j.lastDay)){const color=j.roles.includes('LA')?'lead':j.roles.includes('PA')?'trainee':'auditor';const card=el('button',undefined,'jc-job jc-'+color);card.type='button';card.setAttribute('aria-haspopup','dialog');card.setAttribute('aria-controls','jc-details');card.setAttribute('aria-label','ดูรายละเอียดงาน '+j.number+' '+j.company);card.onclick=()=>openDetails(j,card);card.append(el('strong',j.number),el('span',(j.standards||[]).join(' / '),'jc-standard'));const badges=el('div',undefined,'jc-badges');badges.append(el('span',(j.auditTypes||[]).map(t=>t==='surveillance'?'Sur.'+(j.surveillanceVisit||''):t==='other'?(j.otherAuditType||'Other'):(types[t]||t)).join(' / ')||'—'),el('b',j.roles.join(' / ')));card.append(badges);if(j.mode==='timed'&&j.startTime)card.append(el('small',j.startTime+(j.endTime?'–'+j.endTime:'')));card.title=[j.company,j.number,(j.standards||[]).join(' / '),j.startDate+' – '+j.endDate,j.roles.join(' / ')].join('\n');td.append(card);}tr.append(td);}body.append(tr);}if(!view.people.length){const tr=el('tr'),td=el('td','ไม่พบผู้ตรวจประเมิน');td.colSpan=view.days+1;tr.append(td);body.append(tr);}table.replaceChildren(thead,body);measurePan();}
async function refresh(){const turn=++sequence;try{const [rows,absences]=await Promise.all([GicSigning.all(),window.GicLeave?.internal()?GicLeave.list('team'):[]]);if(turn!==sequence)return;data=rows;leaveRows=absences;render();}catch(e){if(turn===sequence){data=[];leaveRows=[];table.replaceChildren();pan.hidden=true;$('jc-count').textContent='';$('jc-message').textContent='โหลดปฏิทินไม่สำเร็จ: '+e.message;}}}
function shift(delta){const [y,m]=month.value.split('-').map(Number),d=new Date(Date.UTC(y,m-1+delta,1));month.value=d.toISOString().slice(0,7);render();scroll.scrollLeft=0;}
$('jc-prev').onclick=()=>shift(-1);$('jc-next').onclick=()=>shift(1);$('jc-today').onclick=()=>{month.value=today().slice(0,7);render();goDay(Number(today().slice(-2)));};month.onchange=()=>{if(!month.value)month.value=today().slice(0,7);render();scroll.scrollLeft=0;};search.oninput=render;
const picker=$('jc-month-picker'),trigger=$('jc-month-trigger'),grid=$('jc-month-grid');let pickerMonth=month.value,selectedDate=today();
function closePicker(focus=false){picker.hidden=true;trigger.setAttribute('aria-expanded','false');if(focus)trigger.focus();}
function drawPicker(){
 const [year,m]=pickerMonth.split('-').map(Number),first=new Date(Date.UTC(year,m-1,1)),days=new Date(Date.UTC(year,m,0)).getUTCDate();
 $('jc-picker-year').textContent=new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric',timeZone:'UTC'}).format(first);grid.replaceChildren();
 for(const name of ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'])grid.append(el('span',name,'jc-weekday-label'));
 for(let i=0;i<first.getUTCDay();i++)grid.append(el('span','','jc-date-space'));
 const focusDay=selectedDate.startsWith(pickerMonth+'-')?Number(selectedDate.slice(-2)):1;
 for(let day=1;day<=days;day++){
 const value=pickerMonth+'-'+String(day).padStart(2,'0'),current=value===today(),b=el('button',String(day),'jc-day-option'+(current?' jc-current-day':''));b.type='button';b.dataset.pickerDate=value;b.setAttribute('aria-pressed',String(value===selectedDate));b.setAttribute('aria-label',day+' '+$('jc-picker-year').textContent+(current?' วันนี้':''));if(current)b.setAttribute('aria-current','date');b.tabIndex=day===focusDay?0:-1;
 b.onclick=()=>{selectedDate=value;month.value=pickerMonth;render();goDay(day);closePicker(true);};
 b.onkeydown=e=>{let next=day;if(e.key==='ArrowRight')next++;else if(e.key==='ArrowLeft')next--;else if(e.key==='ArrowDown')next+=7;else if(e.key==='ArrowUp')next-=7;else if(e.key==='Home')next=1;else if(e.key==='End')next=days;else return;e.preventDefault();next=Math.max(1,Math.min(days,next));const buttons=[...grid.querySelectorAll('button')];buttons.forEach((n,i)=>n.tabIndex=i===next-1?0:-1);buttons[next-1].focus();};grid.append(b);
 }
}
trigger.onclick=()=>{if(!picker.hidden){closePicker();return;}pickerMonth=month.value;drawPicker();picker.hidden=false;trigger.setAttribute('aria-expanded','true');grid.querySelector('[tabindex="0"]').focus();};
function shiftPicker(delta){const [y,m]=pickerMonth.split('-').map(Number),d=new Date(Date.UTC(y,m-1+delta,1));if(d.getUTCFullYear()<1900||d.getUTCFullYear()>9998)return;pickerMonth=d.toISOString().slice(0,7);drawPicker();}
$('jc-year-prev').onclick=()=>shiftPicker(-1);$('jc-year-next').onclick=()=>shiftPicker(1);
$('jc-current-month').onclick=()=>{selectedDate=today();month.value=today().slice(0,7);render();goDay(Number(today().slice(-2)));closePicker(true);};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.jc-month-select'))closePicker();});
$('jc-month-select').addEventListener('keydown',e=>{if(e.key==='Escape'&&!picker.hidden){e.preventDefault();e.stopPropagation();closePicker(true);}});
$('jc-month-select').addEventListener('focusout',e=>{if(e.relatedTarget&&!$('jc-month-select').contains(e.relatedTarget))closePicker();});

window.addEventListener('storage',e=>{if(e.key==='gic-service.users.v1'&&!root.hidden)render();});
window.addEventListener('gic-leave-change',()=>{if(!root.hidden)refresh();});window.refreshJobCalendar=refresh;window.addEventListener('gic-sign-change',()=>{if(!root.hidden)refresh();});window.addEventListener('focus',()=>{if(!root.hidden)refresh();});
})();
