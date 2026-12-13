(async()=>{
 const {mapUrl}=await import('./checkin-rules.mjs?v=462');
 const $=id=>document.getElementById(id);
 const panel=$('team-presence');
 const access=(action='view')=>window.GicPermissions?.can('teamPresence',action);
 const labels={leave:'ลางาน',office:'อยู่สำนักงาน',field:'ออกปฏิบัติงาน',holiday:'วันหยุด',unknown:'ยังไม่บันทึก'};
 const dayNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const store=window.GicTeamPresenceStore;
 let revision=0,writing=false,lastSnapshot='';
 function displayName(person){
  return String(person.username||'').trim();
 }
 function officeTeam(){
  return GicAccounts.presenceRoster().filter(person=>{
   const name=displayName(person);
   return name&&name.toLowerCase()!=='admin'&&
    String(person.auditName||'').trim().toLowerCase()!=='admin';
  });
 }
 function groupCaption(status){
  const text={office:'อยู่สำนักงาน (สำนักงานใหญ่)',field:'ออกปฏิบัติงาน (ภายนอก)'};
  return el('h4',text[status]||labels[status],'tp-caption');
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
 function defaultStatus(day){
  const weekday=new Date(day+'T00:00:00Z').getUTCDay();
  return weekday===0||weekday===6?'holiday':'unknown';
 }
 function monthTotals(schedule,manual){
  const days=new Map();
  for(const [day,ids] of schedule)for(const id of ids)days.set(day+'|'+id,{day,id,status:'field'});
  for(const row of manual)days.set(row.day+'|'+row.id,row);
  return [...days.values()];
 }
 function el(tag,text,cls){const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;}
 const dateFormat=new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 function canReadNote(actor,owner){return !!actor?.id&&(actor.role==='Manager'||actor.id===owner);}
 function leaveBadge(person,row){
  const label=GicLeave.types[row.type],actor=GicAccounts.current();
  if(!canReadNote(actor,person.id))return el('span',label,'leave-badge '+row.type);
  const button=el('button',label,'leave-badge tp-leave-detail '+row.type);
  button.type='button';button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-label','ดูรายละเอียด'+label+'ของ '+displayName(person)+(row.hasNote?' มีหมายเหตุ':''));
  button.onclick=async()=>{
   button.disabled=true;
   try{
    const current=()=>GicAccounts.current();
    if(!access()||!canReadNote(current(),person.id))return;
    const detail=await GicCloud.api('leave',{operation:'detail',userId:person.id,id:row.id});
    if(!button.isConnected||current()?.id!==actor.id||!access()||!canReadNote(current(),person.id))return;
    const dialog=el('dialog',null,'tp-leave-dialog'),title=el('h3','รายละเอียดการลา');
    title.id='tp-leave-dialog-title';dialog.setAttribute('aria-labelledby',title.id);
    const close=el('button','ปิด');close.type='button';close.dataset.uiClose='';close.onclick=()=>dialog.close();
    const header=el('header');header.append(title,close);
    const employee=el('p',displayName(person)+(person.auditName?' ('+person.auditName+')':''));
    const period=el('p',GicLeave.types[detail.type]+' · '+dateFormat.format(new Date(detail.start+'T00:00:00Z'))+
     (detail.start===detail.end?'':' – '+dateFormat.format(new Date(detail.end+'T00:00:00Z'))));
    dialog.append(header,employee,period,el('strong','หมายเหตุถึง Manager'),el('p',detail.note?.trim()||'ไม่ได้ระบุหมายเหตุ','tp-leave-note'));
    const protect=()=>{if(current()?.id!==actor.id||!access()||!canReadNote(current(),person.id))dialog.close();};
    for(const event of ['storage','focus','gic-permissions-change'])window.addEventListener(event,protect);
    dialog.onclose=()=>{
     for(const event of ['storage','focus','gic-permissions-change'])window.removeEventListener(event,protect);
     dialog.remove();if(button.isConnected)button.focus();
    };
    document.body.append(dialog);dialog.showModal();
   }catch(e){$('tp-message').textContent=e.message;}
   finally{button.disabled=false;}
  };
  return button;
 }
 function portrait(person){
  const img=el('img');img.alt='';img.src=person.avatar||'assets/profile-presets/default.jpg';return img;
 }
 function clear(){
  $('tp-roster').replaceChildren();$('tp-rows').replaceChildren();
  $('tp-holiday').parentElement.hidden=true;
  $('tp-holiday').textContent=$('tp-leave').textContent=$('tp-office').textContent=$('tp-field').textContent='0';$('tp-message').textContent='';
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
   let migrationError='';
   try{await store.migrate();}catch{migrationError='ยังนำข้อมูลเดิมจากเครื่องนี้เข้าฐานกลางไม่ได้ ระบบจะลองใหม่เมื่อโหลดอีกครั้ง';}
   const [{rows:manual,monthlyResetDay},jobs,leaves]=await Promise.all([store.listWithReset(day,period),store.schedule(),GicLeave.list('presence')]);
   const daily=manual.filter(row=>row.day===day);
   const manualMonth=manual.filter(row=>row.day.startsWith(period+'-')&&row.status!=='unknown');
   if(turn!==revision||!access())return;
   clear();
   $('tp-message').textContent=migrationError;
   lastSnapshot=JSON.stringify([day,period,manual,monthlyResetDay]);
   $('tp-total').textContent='พนักงานสำนักงาน '+people.length+' คน';
   const today=dayNow(),dayMonth=day.slice(0,7);
   const schedule=scheduledDays(jobs,people,period,today);
   const assigned=(period===dayMonth?schedule:scheduledDays(jobs,people,dayMonth,today)).get(day)||new Set();
   const leaveToday=new Map(leaves.filter(row=>row.start<=day&&row.end>=day).map(row=>[row.userId,row]));
   const absentDays=[],weekends=new Set();
   const last=new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5)),0)).getUTCDate();
   for(let n=1;n<=last;n++){
    const date=period+'-'+String(n).padStart(2,'0');
    if(date>today)break;
    if(date>monthlyResetDay&&defaultStatus(date)==='holiday')weekends.add(date);
    for(const row of leaves)if(row.start<=date&&row.end>=date)absentDays.push({id:row.userId,day:date,status:row.type});
   }
   const monthly=monthTotals(schedule,[...manualMonth,...absentDays]);
   const overrides=new Map(daily.filter(row=>row.status!=='unknown').map(row=>[row.id,row.status]));
   const fallback=defaultStatus(day);
   $('tp-holiday').parentElement.hidden=fallback!=='holiday';
   const states=new Map(people.map(p=>[p.id,leaveToday.has(p.id)?'leave':overrides.get(p.id)||(assigned.has(p.id)?'field':fallback)]));
   for(const status of ['office','field','leave','holiday','unknown']){
    const group=people.filter(p=>(states.get(p.id)||'unknown')===status);
    if(status!=='unknown')$('tp-'+status).textContent=group.length;
    if(!group.length)continue;
    const section=el('div',null,'tp-group '+status),list=el('div',null,'tp-people');
    section.append(list,groupCaption(status));
    for(const person of group){
     const name=displayName(person),card=el('div',null,'tp-person'),select=el('select');
     select.disabled=writing||!access('edit');
     select.setAttribute('aria-label','สถานะของ '+name);
     const defaultLabel=assigned.has(person.id)?'ตามตารางงาน':labels[fallback];
     for(const key of ['unknown','office','field'])select.add(new Option(key==='unknown'?defaultLabel:labels[key],key));
     select.value=overrides.get(person.id)||'unknown';
     select.onchange=async()=>{
      if(writing||!access('edit'))return;
      writing=true;
      const expected=daily.find(row=>row.id===person.id)?.revision||0;
      const status=select.value;
      panel.querySelectorAll('.tp-person select').forEach(control=>control.disabled=true);
      $('tp-message').textContent='กำลังบันทึก…';
      try{
       await store.save(person.id,day,status,expected);
       await refresh();
       if(access()&&date.value===day&&!$('tp-message').textContent)$('tp-message').textContent='บันทึกสถานะของ '+name+' แล้ว';
      }catch(error){
       await refresh();
       $('tp-message').textContent=error.message;
      }finally{writing=false;panel.querySelectorAll('.tp-person select').forEach(control=>control.disabled=!access('edit'));}

     };
     card.append(portrait(person),el('span',name,'tp-username'));
     if(status==='leave')card.append(leaveBadge(person,leaveToday.get(person.id)));
     else card.append(select);
     const entry=daily.find(row=>row.id===person.id);
     if(status!=='leave'&&entry?.source==='checkin'){
      if(entry.location)card.append(el('small',entry.location,'tp-site'));
      const time=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'}).format(new Date(entry.updatedAt));
      card.append(el('small','เช็กอินแล้ว '+time+' น.'));
      if(status==='office'&&entry.officeCheck)card.append(el('small','ยืนยันภายในเขตสำนักงาน'));
      if(status==='field'){
       const url=mapUrl(entry.point);
       if(url){
        const link=el('a','ดูแผนที่','tp-map');
        link.href=url;link.target='_blank';link.rel='noopener noreferrer';
        link.setAttribute('aria-label','ดูแผนที่จุดเช็กอินของ '+name);
        card.append(link,el('small','ความแม่นยำ ±'+Math.ceil(entry.point.accuracy)+' ม.'));
       }else card.append(el('small','ไม่มีพิกัดในรายการนี้'));
      }
     }else if(status!=='leave'&&assigned.has(person.id)&&!overrides.has(person.id))card.append(el('small','ตามตารางงาน · รอเช็กอิน'));
     list.append(card);
    }
    $('tp-roster').append(section);
   }
   for(const person of people){
    const days=monthly.filter(r=>r.id===person.id),office=days.filter(r=>r.status==='office').length,field=days.filter(r=>r.status==='field').length;
    const sick=days.filter(r=>r.status==='sick').length,personal=days.filter(r=>r.status==='personal').length,worked=office+field;
    const holidays=weekends.size-days.filter(row=>weekends.has(row.day)).length;
    const row=el('tr'),who=el('td'),name=el('div',null,'tp-name');
    const nickname=displayName(person),fullName=String(person.auditName||'').trim();
    const label=fullName&&fullName.toLowerCase()!==nickname.toLowerCase()?nickname+' ('+fullName+')':nickname;
    name.append(portrait(person),el('span',label,'tp-username'));who.append(name);
    const graph=el('td'),bar=el('div',null,'tp-bar'),fill=el('span');
    if(worked){bar.classList.add('recorded');fill.style.width=(100*office/worked)+'%';}
    bar.setAttribute('aria-hidden','true');bar.append(fill);if(worked)graph.append(bar);else graph.append(el('small',days.length?'ไม่มีวันทำงานที่บันทึก':'ยังไม่มีข้อมูล','tp-no-data'));
    row.append(who,el('td',office+' วัน'),el('td',field+' วัน'),el('td',sick+' วัน'),el('td',personal+' วัน'),el('td',holidays+' วัน'),el('td',days.length+' วัน'),graph);$('tp-rows').append(row);
   }
   if(!people.length)$('tp-message').textContent='ยังไม่มีบัญชี Staff, Admin หรือ Auditor ในระบบ';
  }catch(error){if(turn===revision){lastSnapshot='';clear();$('tp-message').textContent='โหลดข้อมูลไม่ได้ · '+error.message;}}
 }
 $('tp-date').onchange=refresh;$('tp-month').onchange=refresh;
 window.addEventListener('gic-permissions-change',refresh);
 window.addEventListener('gic-leave-change',refresh);window.addEventListener('gic-sign-change',refresh);
 window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);
 new MutationObserver(()=>{if(!$('dashboard-content').hidden)refresh();}).observe($('dashboard-content'),{attributes:true,attributeFilter:['hidden']});
 let polling=false;
 setInterval(async()=>{
  if(polling||writing||document.hidden||$('dashboard-content').hidden||!access())return;
  polling=true;
  const day=$('tp-date').value,period=$('tp-month').value;
  const turn=revision;
  try{
   const {rows,monthlyResetDay}=await store.listWithReset(day,period);
   if(turn===revision&&!writing&&JSON.stringify([day,period,rows,monthlyResetDay])!==lastSnapshot)await refresh();
  }catch{if(turn===revision){lastSnapshot='';$('tp-message').textContent='อัปเดตสถานะไม่สำเร็จ กำลังรอเชื่อมต่อใหม่';}}
  finally{polling=false;}
 },30000);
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
