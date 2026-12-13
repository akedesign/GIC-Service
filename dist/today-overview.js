(()=>{
'use strict';
const bangkok=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
const dateKey=(now=new Date())=>bangkok.format(now);
const utc=key=>new Date(key+'T00:00:00Z');
const iso=date=>date.toISOString().slice(0,10);
const valid=key=>typeof key==='string'&&/^\d{4}-\d\d-\d\d$/.test(key)&&Number.isFinite(+utc(key))&&iso(utc(key))===key;
function weekOf(day){
 // Do calendar arithmetic on the Bangkok date, independent of the device's time zone.
 const d=utc(day);
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 const first=iso(d);
 d.setUTCDate(d.getUTCDate()+6);
 return {first,last:iso(d)};
}
const fullName=n=>window.GicAuditPeople?.fullName(n)||String(n||'').trim();
function jobsInWeek(records,{first,last}){
 const jobs=[];
 for(const r of records)for(const [slot,j] of Object.entries(r.auditJobs||{})){
  if(j?.status!=='confirmed'||!valid(j.startDate)||!valid(j.endDate)||j.endDate<j.startDate||j.startDate>last||j.endDate<first)continue;
  const teamRoles=window.GicJobCalendar.teamRoles(j.team);
  jobs.push({...j,company:j.company||r.company||'ไม่ระบุบริษัท',team:[...teamRoles.keys()],teamRoles,key:String(r.id)+'|'+slot,clientKey:r.clientId||j.clientId||j.company||r.company||String(r.id)});
 }
 const time=j=>j.mode==='all-day'?'':j.startTime||'99:99';
 return jobs.sort((a,b)=>a.startDate.localeCompare(b.startDate)||time(a).localeCompare(time(b))||String(a.number||'').localeCompare(String(b.number||'')));
}
const timeLabel=j=>j.mode==='all-day'?'ตลอดวัน':j.mode==='timed'&&j.startTime?j.startTime+(j.endTime?' – '+j.endTime:''):'ไม่ระบุเวลา';
function dateRange(first,last,withYear=false){
 const fmt=(key,month,year)=>utc(key).toLocaleDateString('th-TH',{timeZone:'UTC',day:'numeric',month,year:year?'numeric':undefined});
 const month=withYear?'long':'short',differentYear=first.slice(0,4)!==last.slice(0,4);
 const end=fmt(last,month,withYear||differentYear);
 if(first===last)return end;
 const sameMonth=first.slice(0,7)===last.slice(0,7);
 return fmt(first,sameMonth?undefined:month,differentYear)+(sameMonth?'–':' – ')+end;
}
window.GicTodayOverview={weekOf,jobsInWeek,dateKey,dateRange,timeLabel};
const host=document.getElementById('today-overview');if(!host)return;
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const days=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'];
const expandedTeams=new Set();
const roleTitles={LA:'Lead Auditor',A:'Auditor',PA:'Trainee Auditor',TE:'Technical',OBS:'Observer'};
function jobCard(j,day,photos){
 const card=el('li',null,'week-job'),weekday=utc(j.startDate).getUTCDay();
 card.dataset.weekday=weekday;
 const main=el('div',null,'week-main'),meta=el('div',null,'week-meta');
 meta.append(el('span',j.number||'—','week-id'));
 for(const s of j.standards||[])if(s)meta.append(el('span',s));
 main.append(meta,el('strong',j.company,'week-company'));
 const time=el('div',timeLabel(j),'week-time');
 if(j.mode==='all-day')time.classList.add('week-all-day');
 const team=el('div',null,'week-team');
 const date=el('div',null,'week-date');
 const current=j.startDate<=day&&day<=j.endDate;
 const label=current?'วันนี้':j.startDate===j.endDate?days[weekday]:'หลายวัน';
 date.append(el('span',label,current?'week-current':''),el('strong',dateRange(j.startDate,j.endDate)));
 card.append(main,time,team,date);
 if(!j.team.length){
  team.textContent='ยังไม่ระบุทีม';
  return card;
 }
 for(const name of j.team.slice(0,3)){
  const img=el('img');img.src=photos.get(name)||'assets/profile-presets/default.jpg';img.alt=name;img.title=name;team.append(img);
 }
 if(j.team.length>3)team.append(el('span','+'+(j.team.length-3),'week-more'));
 const toggle=el('button',null,'week-toggle'),names=el('div',null,'week-names');
 toggle.type='button';
 names.id='week-team-'+encodeURIComponent(j.key);
 toggle.setAttribute('aria-controls',names.id);
 names.append(el('strong','ทีมผู้ตรวจ'));
 for(const [name,roles] of j.teamRoles){
  const member=el('span',null,'week-member');
  for(const role of roles){
   const badge=el('abbr',role,'week-role');
   badge.dataset.role=role;
   badge.title=roleTitles[role]||role;
   member.append(badge);
  }
  member.append(el('span',name));
  names.append(member);
 }
 function showTeam(){
  const open=expandedTeams.has(j.key);
  names.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
  toggle.title=(open?'ซ่อน':'ดู')+'รายชื่อทีมผู้ตรวจ '+j.team.length+' คน';
  toggle.setAttribute('aria-label',toggle.title+' งาน '+(j.number||j.company));
 }
 toggle.onclick=()=>{
  if(expandedTeams.has(j.key))expandedTeams.delete(j.key);else expandedTeams.add(j.key);
  showTeam();
 };
 showTeam();card.append(toggle,names);
 return card;
}
let seq=0;
const list=$('today-rows'),empty=$('today-empty');
async function refresh(){
 const turn=++seq;
 if(!window.GicPermissions.canViewDataOverview()){
  list.replaceChildren();expandedTeams.clear();$('today-count').textContent='—';$('today-summary').textContent='';return;
 }
 const day=dateKey(),week=weekOf(day);
 $('today-date').textContent=dateRange(week.first,week.last,true);
 try{
  const rows=await GicSigning.all();if(turn!==seq)return;
  const jobs=jobsInWeek(rows,week);
  const photos=new Map((window.GicAccounts?.auditContacts?.()||[]).map(p=>[fullName(p.name),p.avatar]));
  const focusId=list.contains(document.activeElement)?document.activeElement.getAttribute('aria-controls'):null;
  list.replaceChildren(...jobs.map(j=>jobCard(j,day,photos)));
  if(focusId)$(focusId)?.previousElementSibling?.focus({preventScroll:true});
  $('today-count').textContent=jobs.length+' งาน';
  empty.textContent=jobs.length?'':'สัปดาห์นี้ยังไม่มีงานตรวจที่ยืนยันแล้ว';
  empty.hidden=!!jobs.length;
  $('today-summary').textContent='ผู้ตรวจ '+new Set(jobs.flatMap(j=>j.team)).size+' คน • ลูกค้า '+new Set(jobs.map(j=>j.clientKey)).size+' บริษัท';
 }catch(e){
  if(turn!==seq)return;
  list.replaceChildren();$('today-count').textContent='—';$('today-summary').textContent='';
  empty.hidden=false;empty.textContent='โหลดงานตรวจสัปดาห์นี้ไม่สำเร็จ กรุณาลองใหม่';
 }
}
$('today-calendar').onclick=()=>showPage('job-calendar');
for(const event of ['gic-sign-change','gic-permissions-change','focus','storage'])window.addEventListener(event,refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
const dashboard=$('dashboard-content');
new MutationObserver(()=>{if(!dashboard.hidden)refresh();}).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
setInterval(()=>{if(!document.hidden&&!dashboard.hidden)refresh();},60000);
refresh();
})();
