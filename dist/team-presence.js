(()=>{
 const $=id=>document.getElementById(id);
 const panel=$('team-presence');
 const access=()=>window.GicAccounts.current()?.role==='Manager';
 const labels={office:'อยู่สำนักงาน',field:'ออกปฏิบัติงาน',unknown:'ยังไม่บันทึก'};
 const dayNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 let connection,revision=0;
 function database(){
  if(!access())throw Error('เฉพาะ Manager');
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open('gic-preview.team-presence',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('days',{keyPath:['day','id']});
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>{connection=null;reject(req.error);};
  });
  return connection;
 }
 async function records(from,to){
  const db=await database();
  return new Promise((resolve,reject)=>{
   const req=db.transaction('days').objectStore('days').getAll(IDBKeyRange.bound([from],[to,[]]));
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }
 function displayName(person){
  return String(person.auditName||'').trim()||String(person.username||'').trim();
 }
 function officeTeam(){
  return GicAccounts.list().filter(person=>{
   const name=displayName(person);
   return ['Staff','Admin'].includes(person.role)&&name&&name.toLowerCase()!=='admin'&&
    String(person.username||'').trim().toLowerCase()!=='admin';
  });
 }
 function groupCaption(status){
  const caption=el('h4',null,'tp-caption');
  const text={office:'อยู่สำนักงาน (สำนักงานใหญ่)',field:'ออกปฏิบัติงาน (ภายนอก)'};
  const paths={
   office:'M3 21h18 M5 21V3h10v18 M15 9h4v12 M8 7h1m2 0h1M8 11h1m2 0h1M8 15h1m2 0h1M9 21v-3h2v3',
   field:'M3 8h18v12H3z M8 8V5h8v3 M3 12q9 5 18 0 M12 13v3'
  };
  if(paths[status]){
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   const path=document.createElementNS(svg.namespaceURI,'path');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   path.setAttribute('d',paths[status]);svg.append(path);caption.append(svg);
  }
  caption.append(el('span',text[status]||labels[status]));
  return caption;
 }
 function scheduledDays(records,people,month,today){
  const key=value=>String(window.GicAuditPeople?.fullName(value)||value||'').normalize('NFC').trim().replace(/\s+/g,' ');
  const accounts=new Map();
  for(const person of people){
   const name=key(person.auditName||person.username);
   accounts.set(name,accounts.has(name)?null:person.id);
  }
  const result=new Map();
  const calendar=window.GicJobCalendar.model(records.filter(r=>!r.requestCancellation),month);
  for(const person of calendar.people){
   const id=accounts.get(key(person.name));
   if(!id)continue;
   for(const job of person.jobs){
    const attends=Object.entries(job.team||{}).some(([role,name])=>key(name)===key(person.name)&&!job.teamStars?.[role]);
    if(!attends)continue;
    for(let n=job.firstDay;n<=job.lastDay;n++){
     const day=month+'-'+String(n).padStart(2,'0');
     if(day>today)break;
     if(!result.has(day))result.set(day,new Set());
     result.get(day).add(id);
    }
   }
  }
  return result;
 }
 function monthTotals(schedule,manual){
  const days=new Map();
  for(const [day,ids] of schedule)for(const id of ids)days.set(day+'|'+id,{day,id,status:'field'});
  for(const row of manual)days.set(row.day+'|'+row.id,row);
  return [...days.values()];
 }
 async function save(id,day,status){
  const db=await database();
  if(!access()||!officeTeam().some(person=>person.id===id))throw Error('สิทธิ์หรือบัญชีพนักงานเปลี่ยนแล้ว');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>dayNow()||!Object.hasOwn(labels,status))throw Error('กรุณาตรวจสอบวันที่และสถานะ');
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('days','readwrite'),store=tx.objectStore('days');
   if(status==='unknown')store.delete([day,id]);
   else store.put({day,id,status,updatedBy:GicAccounts.current().id,updatedAt:new Date().toISOString()});
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('บันทึกไม่สำเร็จ'));
  });
 }
 function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;}
 function portrait(person){
  const img=el('img');img.alt='';img.src=person.avatar||'assets/profile-presets/default.jpg';return img;
 }
 function clear(){
  $('tp-roster').replaceChildren();$('tp-rows').replaceChildren();
  $('tp-office').textContent=$('tp-field').textContent='0';$('tp-message').textContent='';
 }
 async function refresh(){
  const turn=++revision;
  panel.hidden=!access();
  if(panel.hidden){clear();return;}
  const date=$('tp-date'),month=$('tp-month');
  date.max=dayNow();if(!date.value||date.value>date.max)date.value=date.max;
  if(!month.value)month.value=date.value.slice(0,7);
  const day=date.value,period=month.value;
  try{
   const people=officeTeam();
   const [daily,manualMonth,jobs]=await Promise.all([records(day,day),records(period+'-01',period+'-31'),GicSigning.all()]);
   if(turn!==revision||!access())return;
   clear();
   $('tp-total').textContent='พนักงานสำนักงาน '+people.length+' คน';
   const today=dayNow(),dayMonth=day.slice(0,7);
   const schedule=scheduledDays(jobs,people,period,today);
   const assigned=(period===dayMonth?schedule:scheduledDays(jobs,people,dayMonth,today)).get(day)||new Set();
   const monthly=monthTotals(schedule,manualMonth);
   const overrides=new Map(daily.map(row=>[row.id,row.status]));
   const states=new Map(people.map(p=>[p.id,overrides.get(p.id)||(assigned.has(p.id)?'field':'unknown')]));
   for(const status of ['office','field','unknown']){
    const group=people.filter(p=>(states.get(p.id)||'unknown')===status);
    if(status!=='unknown')$('tp-'+status).textContent=group.length;
    if(!group.length)continue;
    const section=el('div',null,'tp-group '+status),list=el('div',null,'tp-people');
    section.append(list,groupCaption(status));
    for(const person of group){
     const name=displayName(person),card=el('div',null,'tp-person'),select=el('select');
     select.setAttribute('data-native-select','');
     select.setAttribute('aria-label','สถานะของ '+name);
     for(const key of ['unknown','office','field'])select.add(new Option(key==='unknown'&&assigned.has(person.id)?'ตามตารางงาน':labels[key],key));
     select.value=overrides.get(person.id)||'unknown';
     select.onchange=async()=>{
      select.disabled=true;
      try{await save(person.id,day,select.value);await refresh();}
      catch(error){select.value=overrides.get(person.id)||'unknown';select.disabled=false;$('tp-message').textContent=error.message;}
     };
     card.append(portrait(person),el('strong',name),select);if(assigned.has(person.id)&&!overrides.has(person.id))card.append(el('small','อัตโนมัติจาก Job Calendar'));list.append(card);
    }
    $('tp-roster').append(section);
   }
   for(const person of people){
    const days=monthly.filter(r=>r.id===person.id),office=days.filter(r=>r.status==='office').length,field=days.length-office;
    const row=el('tr'),who=el('td'),name=el('div',null,'tp-name');
    const identity=el('div',null,'tp-identity');identity.append(el('strong',displayName(person)));
    name.append(portrait(person),identity);who.append(name);
    const graph=el('td'),bar=el('div',null,'tp-bar'),fill=el('span');
    if(days.length){bar.classList.add('recorded');fill.style.width=(100*office/days.length)+'%';}
    bar.setAttribute('aria-hidden','true');bar.append(fill);if(days.length)graph.append(bar);else graph.append(el('small','ยังไม่มีข้อมูล','tp-no-data'));
    row.append(who,el('td',office+' วัน'),el('td',field+' วัน'),el('td',days.length+' วัน'),graph);$('tp-rows').append(row);
   }
   if(!people.length)$('tp-message').textContent='ยังไม่มีบัญชี Staff หรือ Admin ในระบบ';
  }catch(error){if(turn===revision){clear();$('tp-message').textContent='โหลดข้อมูลไม่ได้ · '+error.message;}}
 }
 $('tp-date').onchange=refresh;$('tp-month').onchange=refresh;
 window.addEventListener('gic-sign-change',refresh);
 window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);
 new MutationObserver(()=>{if(!$('dashboard-content').hidden)refresh();}).observe($('dashboard-content'),{attributes:true,attributeFilter:['hidden']});
 let lastToday=dayNow();
 setInterval(()=>{
  const today=dayNow();
  if(today===lastToday)return;
  if($('tp-date').value===lastToday)$('tp-date').value=today;
  lastToday=today;
  refresh();
 },60000);
 refresh();
})();
