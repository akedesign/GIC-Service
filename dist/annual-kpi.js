(() => {
  'use strict';
  const manager=()=>window.GicAccounts?.current()?.role==='Manager';
  const canView=()=>window.GicPermissions.can('annualKpi');
  const host=document.querySelector('#team-presence .tp-monthly .tp-heading') || document.querySelector('#team-presence .tp-heading');
  if(!host)return;
  const model=GicKpiModel, local=window.GicKpiPreview;
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
  const entry=el('button','ดู KPI รายปี');entry.type='button';entry.className='kpi-launch';
  const dialog=el('dialog');dialog.className='annual-kpi';dialog.setAttribute('aria-labelledby','kpi-title');document.body.append(dialog);
  const today=()=>model.day(new Date().toISOString());
  const dateText=day=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00Z'));
  const percent=(n,d)=>d?Math.round(100*n/d)+'%':'—';
  const $=s=>dialog.querySelector(s);
  const option=(select,value,text)=>select.add(new Option(text,value));
  const close=()=>{if(dialog.open)dialog.close();};
  let data,attendance,turn=0,period=0;
  let avatars=new Map(), historyExpanded=false, historyFilter=null;
  function sync(){
    if(canView()){
      if(!entry.isConnected)host.append(entry);
    }else{
      entry.remove();
      close();
    }
  }
  function access(){sync();return dialog.open && canView();}
  dialog.addEventListener('close',()=>{turn++;period++;data=null;attendance=null;avatars.clear();historyFilter=null;dialog.replaceChildren();entry.focus();});
  for(const event of ['storage','gic-account-ready','gic-permissions-change','focus'])window.addEventListener(event,sync);
  sync();
  const template=`
    <header class="kpi-head"><div><h2 id="kpi-title">ผลงานทีมประจำปี</h2><p>ผลจากงานที่รับผิดชอบและประวัติการทวนเอกสาร</p></div><button data-ui-close type="button" data-close aria-label="ปิดหน้า KPI">ปิด</button></header>
    <div class="kpi-filters"><label>ปีประเมิน <select data-year></select></label><label class="kpi-person-filter">พนักงาน <select data-person></select></label><button type="button" data-plan>กำหนดแผนงาน</button></div>
    <p data-message role="status"></p>
    <form data-form hidden><h3>กำหนดผู้รับผิดชอบและวันส่ง</h3><label>งานตรวจ <select name="job" required></select></label><label>ขั้นตอน <select name="phase" required></select></label><label>ผู้รับผิดชอบ <select name="employee" required></select></label><div class="kpi-plan-actions"><label>กำหนดส่ง <input name="due" type="date" data-calendar-picker aria-label="กำหนดส่ง" required></label><button type="submit">บันทึกแผน</button></div></form>
    <div data-report hidden><div class="kpi-cards" data-cards></div>
    <div class="kpi-panels"><section><h3>แนวโน้มการส่งงานตรงเวลา</h3><div class="kpi-trend" data-trend></div></section><section><h3>รูปแบบการทำงาน</h3><small>จำนวนวันที่มีบันทึก · แยกจากคะแนน KPI</small><div data-presence></div></section></div>
    <section><h3>ผลงานรายบุคคล</h3><div class="kpi-scroll"><table><thead><tr><th>พนักงาน</th><th>ตรงเวลา</th><th>ผ่านครั้งแรก</th><th>ปิดตามแผน</th><th>คะแนน / 100</th></tr></thead><tbody data-rows></tbody></table></div><small>น้ำหนัก 40% / 35% / 25% ตามลำดับ · แสดงคะแนนรวมเมื่อมีหลักฐานครบทั้งสามด้าน</small></section>
    <section><h3>แผนงานและหลักฐานการประเมิน</h3><div data-evidence></div></section>
    <section><div class="kpi-history-heading"><h3>ประวัติการทำงาน</h3><button type="button" data-history-toggle aria-controls="kpi-work-history" aria-expanded="false" hidden>ดูประวัติทั้งหมด</button></div><div class="kpi-log" id="kpi-work-history" data-log></div></section></div>`;
  async function load(){
    const token=++turn;
    try {
      const next=local?await local.load():await GicCloud.api('annual-kpi',{operation:'list'});
      if(token!==turn || !access())return;
      data=next;
      avatars=new Map((manager()?GicAccounts.list():GicAccounts.presenceRoster()).map(p=>[p.id,p.avatar]));
      const year=$('[data-year]'),person=$('[data-person]'),y=year.value,id=person.value;
      const years=new Set([today().slice(0,4),...data.plans.map(p=>p.due.slice(0,4)),...data.events.map(e=>model.day(e.at).slice(0,4)),...(data.years||[])]);
      // Allow looking up attendance-only years even before work histories were introduced.
      const earliest=Math.min(...years,Number(today().slice(0,4))-5);
      for(let n=earliest;n<=Number(today().slice(0,4));n++)years.add(String(n));
      year.replaceChildren();for(const v of [...years].sort().reverse())option(year,v,String(Number(v)+543));
      year.value=years.has(y)?y:today().slice(0,4);
      person.replaceChildren();option(person,'','ทั้งทีม');
      const names=new Map(data.people.map(p=>[p.id,p.username]));
      for(const e of data.events)if(e.actor && !names.has(e.actor))names.set(e.actor,e.name||e.actor);
      for(const p of data.plans)if(!names.has(p.employee))names.set(p.employee,p.name);
      for(const [key,name] of names)option(person,key,name);
      if(names.has(id))person.value=id;
      const form=$('[data-form]');form.elements.job.replaceChildren();form.elements.employee.replaceChildren();
      for(const j of data.jobs)option(form.elements.job,j.key,j.number+' · '+j.company);
      for(const p of data.people.filter(p=>!p.disabled))option(form.elements.employee,p.id,p.username);
      form.elements.due.min=today();refreshPhases();$('[data-plan]').disabled=!data.jobs.length;
      $('[data-report]').hidden=false;$('[data-message]').textContent='';await refreshYear();
    }catch(e){if(token===turn && access())$('[data-message]').textContent=e.message;}
  }
  function refreshPhases(){
    const f=$('[data-form]').elements,j=data.jobs.find(j=>j.key===f.job.value);
    f.phase.replaceChildren();
    for(const [key,name] of Object.entries(model.phases))if(j && !j.submitted[key] && !data.plans.some(p=>p.job===j.key && p.phase===key))option(f.phase,key,name);
    f.phase.required=true;$('[data-form] button[type=submit]').disabled=!f.phase.length;
  }
  async function refreshYear(){
    const id=++period,y=$('[data-year]').value;attendance=null;render();
    try {
      const next=local?await local.attendance(y):await GicCloud.api('annual-kpi',{operation:'attendance',year:y});
      if(id===period && access()){attendance=next;render();}
    }catch(e){if(id===period && access())$('[data-presence]').textContent=e.message;}
  }
  function presence(y,id) {
    const area=$('[data-presence]');area.replaceChildren();
    if(!attendance){area.textContent='กำลังอ่านสถิติ…';return;}
    const days=new Map(),start=y+'-01-01',end=[today(),y+'-12-31'].sort()[0];
    for(const r of attendance.rows)if((!id||r.id===id)&&r.day>=start&&r.day<=end)days.set(r.id+'|'+r.day,r.status);
    for(const r of attendance.leaves){
      if(id && r.id!==id)continue;
      for(let day=[r.start,start].sort().at(-1); day<=r.end && day<=end; day=new Date(Date.parse(day)+86400000).toISOString().slice(0,10))days.set(r.id+'|'+day,'leave');
    }
    const counters={office:0,field:0,leave:0};for(const s of days.values())if(Object.hasOwn(counters,s))counters[s]++;
    for(const [key,label] of Object.entries({office:'อยู่สำนักงาน',field:'ออกปฏิบัติงาน',leave:'ลางาน'})){
      const line=el('div');line.className='kpi-pres '+key;line.append(el('span',label),el('b',counters[key]+' วัน'));area.append(line);
    }
  }
  function render(){
    if(!data||!access())return;
    const y=$('[data-year]').value,id=$('[data-person]').value,r=model.report(data,y,id,today()),t=r.totals;
    const cards=$('[data-cards]');cards.replaceChildren();
    for(const [label,n,d] of [['ส่งงานตรงเวลา',t.timely,t.planned],['ผ่านการทวนครั้งแรก',t.passed,t.reviewed],['งานที่ปิดได้ตามแผน',t.done,t.planned]]){
      const c=el('article');c.append(el('h3',label),el('strong',percent(n,d)),el('small',d?n+' / '+d+' งาน':'ยังไม่มีงานที่เข้าเกณฑ์'));cards.append(c);
    }
    const chart=$('[data-trend]');chart.replaceChildren();
    const labels=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
    r.months.forEach((m,i)=>{const cell=el('div'),bar=el('i'),value=percent(m.timely,m.planned);bar.style.height=(m.planned?100*m.timely/m.planned:0)+'%';const rail=el('div');rail.append(bar);cell.title=labels[i]+' '+m.timely+'/'+m.planned+' งาน';cell.append(el('small',value),rail,el('small',labels[i]));chart.append(cell);});
    presence(y,id);
    const rows=$('[data-rows]');rows.replaceChildren();
    for(const m of r.members){
      const tr=el('tr'),td=el('td'),button=el('button'),portrait=el('img');
      const fallback='assets/profile-presets/default.jpg';
      portrait.alt='';portrait.width=32;portrait.height=32;portrait.loading='lazy';
      portrait.onerror=()=>{portrait.onerror=null;portrait.src=fallback;};
      portrait.src=avatars.get(m.id)||fallback;
      button.type='button';button.className='kpi-employee';
      button.append(portrait,el('span',m.name));
      button.onclick=()=>{$('[data-person]').value=m.id;render();};
      td.append(button);tr.append(td);
      for(const v of [percent(m.timely,m.planned),percent(m.passed,m.reviewed),percent(m.done,m.planned),m.score??'ข้อมูลไม่พอ'])tr.append(el('td',v));
      rows.append(tr);
    }
    const evidence=$('[data-evidence]');evidence.replaceChildren();
    const eligible=new Map(r.evidence.map(p=>[p.id,p]));
    for(const p of data.plans.filter(p=>p.due.startsWith(y+'-')&&(!id||id===p.employee))){
      const e=eligible.get(p.id);const status=e?(e.completed?'เสร็จ '+dateText(model.day(e.completed)):'ยังไม่มีหลักฐานส่งงาน'):(p.due>today()?'ยังไม่ถึงกำหนด':'ยกเว้นงานที่ยกเลิก');
      evidence.append(el('p',p.number+' · '+model.phases[p.phase]+' · '+p.name+' · กำหนด '+dateText(p.due)+' · '+status));
    }
    for(const q of r.quality)evidence.append(el('p',(q.number||q.ref)+' · '+model.phases[q.phase]+' · '+q.name+' · '+dateText(model.day(q.at))+' · '+(q.result==='approved'?'ผ่านครั้งแรก':'ส่งกลับแก้ไขครั้งแรก')));
    if(!evidence.children.length)evidence.append(el('p','ยังไม่มีแผนหรือผลทวนที่เข้าเกณฑ์ในปีนี้'));
    const filter=JSON.stringify([y,id]);
    if(historyFilter!==filter){historyExpanded=false;historyFilter=filter;}
    const log=$('[data-log]'),toggle=$('[data-history-toggle]');
    function showHistory(){
      const limit=5, fragment=document.createDocumentFragment();
      for(const e of historyExpanded?r.events:r.events.slice(0,limit)){
        const line=el('p');
        line.append(el('time',new Date(e.at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'})),el('span',(e.name||e.actor)+' · '+e.label+' · '+(e.number||e.ref||'')));
        fragment.append(line);
      }
      if(!r.events.length)fragment.append(el('p','ยังไม่มีบันทึกการทำงานในช่วงนี้'));
      log.replaceChildren(fragment);
      toggle.hidden=r.events.length<=limit;
      toggle.setAttribute('aria-expanded',String(historyExpanded));
      toggle.textContent=historyExpanded?'ย่อประวัติ':'ดูประวัติทั้งหมด ('+r.events.length+' รายการ)';
    }
    toggle.onclick=()=>{historyExpanded=!historyExpanded;showHistory();};
    showHistory();
  }
  entry.onclick=()=>{
    if(!canView())return;dialog.innerHTML=template;dialog.showModal();$('[data-close]').onclick=close;
    $('[data-year]').onchange=refreshYear;$('[data-person]').onchange=render;
    const f=$('[data-form]');$('[data-plan]').hidden=!manager();$('[data-plan]').onclick=()=>{if(manager())f.hidden=!f.hidden;};f.elements.job.onchange=refreshPhases;
    f.onsubmit=async ev=>{ev.preventDefault();if(!manager()||!access())return;const input=Object.fromEntries(new FormData(f));f.querySelector('button[type=submit]').disabled=true;try{if(local)await local.assign(input);else await GicCloud.api('annual-kpi',{operation:'assign',...input});if(!access())return;f.hidden=true;await load();}catch(e){if(access()){$('[data-message]').textContent=e.message;refreshPhases();}}};
    $('[data-message]').textContent='กำลังโหลดผลงาน…';load();
  };
})();
