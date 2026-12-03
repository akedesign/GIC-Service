(()=>{
const dateKey=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
function jobsToday(records,day){
 const jobs=[];
 for(const r of records)for(const [slot,j] of Object.entries(r.auditJobs||{})){
  if(j.status!=='confirmed'||!j.startDate||!j.endDate||j.startDate>day||j.endDate<day)continue;
  const team=[...new Set(Object.values(j.team||{}).filter(Boolean).map(n=>window.GicAuditPeople?.fullName(n)||String(n).trim()).filter(Boolean))];
  jobs.push({...j,company:j.company||r.company||'ไม่ระบุบริษัท',team,key:String(r.id)+'|'+slot,clientKey:r.clientId||j.company||r.company||String(r.id)});
 }
 return jobs.sort((a,b)=>(a.startTime||'').localeCompare(b.startTime||'')||String(a.number||'').localeCompare(String(b.number||'')));
}
const timeLabel=j=>j.mode==='all-day'?'All day':j.mode==='timed'&&j.startTime?j.startTime+(j.endTime?' – '+j.endTime:''):'ไม่ระบุเวลา';
window.GicTodayOverview={jobsToday,dateKey,timeLabel};
const host=document.getElementById('today-overview');if(!host)return;
const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let seq=0;const expandedTeams=new Set();
async function refresh(){if(!window.GicPermissions.canViewDataOverview())return;
 const turn=++seq,day=dateKey();
 $('today-date').textContent=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'long',year:'numeric'}).format(new Date(day+'T12:00:00+07:00'));
 try{
 const rows=await GicSigning.all();if(turn!==seq)return;
 const jobs=jobsToday(rows,day),body=$('today-rows');body.replaceChildren();
 $('today-count').textContent=jobs.length+' งาน';
 $('today-empty').textContent=jobs.length?'':'วันนี้ยังไม่มีงานตรวจที่ยืนยันแล้ว';
 $('today-empty').hidden=!!jobs.length;
 for(const j of jobs){
 const tr=el('tr'),time=el('td'),company=el('td'),team=el('td');
 time.append(el('span',timeLabel(j),'today-time'));
 company.append(el('strong',j.company,'today-company'),el('span','Job ID: '+(j.number||'—'),'today-job'));
 const standards=el('div',undefined,'today-standards');for(const s of j.standards||[])standards.append(el('span',s,'today-standard'));company.append(standards);
 if(j.team.length){
 const wrap=el('div',undefined,'today-team-wrap'),toggle=el('button','⋮','today-team-toggle'),stack=el('div',undefined,'today-avatar-stack'),names=el('div',undefined,'today-team-names');
 toggle.type='button';const namesId='today-team-'+encodeURIComponent(j.key);names.id=namesId;toggle.setAttribute('aria-controls',namesId);
 const contacts=window.GicAccounts?.auditContacts?.()||[];
 for(const name of j.team.slice(0,3)){
 const person=contacts.find(p=>(window.GicAuditPeople?.fullName(p.name)||p.name)===name);
 const img=el('img');img.src=person?.avatar||'assets/profile-presets/default.jpg';img.alt=name;img.title=name;img.className='today-team-avatar';stack.append(img);
 }
 if(j.team.length>3){const more=el('span','+'+(j.team.length-3),'today-team-more');more.setAttribute('aria-label','ผู้ตรวจอีก '+(j.team.length-3)+' คน');stack.append(more);}
 for(const name of j.team)names.append(el('div',name,'today-person'));
 function showTeam(){const open=expandedTeams.has(j.key);names.hidden=!open;stack.hidden=open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',(open?'ย่อ':'แสดง')+'รายชื่อทีมผู้ตรวจทั้งหมด '+j.team.length+' คน');}
 toggle.onclick=()=>{if(expandedTeams.has(j.key))expandedTeams.delete(j.key);else expandedTeams.add(j.key);showTeam();};
 showTeam();wrap.append(toggle,stack,names);team.append(wrap);
 }else team.textContent='ยังไม่ระบุทีมผู้ตรวจ';
 tr.append(time,company,team);body.append(tr);
 }
 $('today-summary').textContent='ผู้ตรวจ '+new Set(jobs.flatMap(j=>j.team)).size+' คน • ลูกค้า '+new Set(jobs.map(j=>j.clientKey)).size+' บริษัท';
 }catch(e){if(turn!==seq)return;$('today-rows').replaceChildren();$('today-count').textContent='—';$('today-summary').textContent='';$('today-empty').hidden=false;$('today-empty').textContent='โหลดงานตรวจวันนี้ไม่สำเร็จ กรุณาลองใหม่';}
}
$('today-calendar').onclick=()=>showPage('job-calendar');
window.addEventListener('gic-sign-change',refresh);window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
const dashboard=document.getElementById('dashboard-content');new MutationObserver(()=>{if(!dashboard.hidden)refresh();}).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
setInterval(()=>{if(!document.hidden&&!dashboard.hidden)refresh();},60000);
refresh();
})();
