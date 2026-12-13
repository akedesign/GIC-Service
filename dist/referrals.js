(()=>{
 'use strict';
 const openJobs=new WeakMap();
 const M=GicReferralModel,S=GicReferralStore,$=(el,q)=>el.querySelector(q);
 const user=()=>GicAccounts.current(),manager=()=>user()?.role==='Manager';
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const fmt=n=>(n/100).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2});
 const date=s=>s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+(+s.slice(0,4)+543):'—';
 const who=(d,id)=>d.people.find(p=>p.id===id)?.name||'';
 const options=(list,value)=>list.map(([id,label])=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(label)+'</option>').join('');
 // dropdowns.js supplies the visible combobox. Keep its caption separate from the hidden native picker.
 const picker=(key,title,list,value)=>'<div class="rf-picker"><span>'+title+'</span><select class="rf-'+key+'" aria-label="'+title+'">'+options(list,value)+'</select></div>';
 const personList=(d,first)=>[['',first],...d.people.map(p=>[p.id,p.name]).sort((a,b)=>a[1].localeCompare(b[1],'th'))];
 const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
 const lock=icon('M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3');
 const group=icon('M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4a3 3 0 0 1 0 6M17 14q4 0 4 6');
 const kpiIcons={
  jobs:'<circle cx="16" cy="12" r="7"/><path d="M22 23c-1.6-.8-3.6-1.2-6-1.2C8 21.8 2 26.4 2 32v1a1 1 0 0 0 1 1h26v-2"/><circle cx="30.5" cy="23.5" r="8.4"/><path d="M27 23.5h7m-3.5-3.5v7"/>',
  commission:'<rect x="2" y="9.5" width="36" height="21" rx="1.5"/><path d="M8 9.5a6 6 0 0 1-6 6m30-6a6 6 0 0 0 6 6m-36 9a6 6 0 0 1 6 6m24 0a6 6 0 0 1 6-6M17 24.5l6-9"/><circle cx="15.8" cy="16.7" r="1.65"/><circle cx="24.2" cy="23.3" r="1.65"/>',
  paid:'<circle cx="26.5" cy="11" r="8.6"/><path d="m23 11 2.5 2.5 4.5-5M8 25l4.2-3.1c2-1.4 4.2-1.4 6.4-.7l6.1 1.5a2.6 2.6 0 0 1-.7 5.1h-6m6 0 10-4.6c3.4-1.5 5.6 2.3 2.7 4.5l-8.5 5.5a12 12 0 0 1-6.5 1.8H15l-7-1.5"/><rect x="2" y="24" width="6" height="11" rx="1.4"/>',
  pending:'<path d="M30.5 17V5a1.5 1.5 0 0 0-1.5-1.5H4.5A1.5 1.5 0 0 0 3 5v29l5-3.5 4.5 3.5 4.5-3.5 2.5 1.8M10 13.5h13M10 20.5h9"/><circle cx="30" cy="28.5" r="8.5"/><path d="M30 24v4.5l3 1.8"/>'
 };
 const privacy='<span class="rf-private">'+lock+'เฉพาะ Admin และ Manager</span>';
 const art='<img class="rf-art" src="assets/referral.svg" alt="">';
 const add='<button class="rf-btn rf-alt rf-add" type="button">＋ เพิ่มผู้แนะนำ</button>';
 const status=e=>'<span class="rf-pill '+(e.paid?'done':e.total?'pending':'')+'">'+(e.paid?'✓ จ่ายแล้ว':e.total?'รอจ่าย':'รอระบุยอด')+'</span>';
 const error='<div class="rf-err" role="alert"></div>';
 function dialog(title,html){
  const el=document.createElement('dialog');
  el.className='rf rf-dialog';
  el.setAttribute('aria-label',title);
  el.innerHTML='<div class="rf-head"><div><small class="rf-cap">GIC SERVICE　/　AUDIT JOB</small><h2>'+title+'</h2></div><button type="button" data-ui-close aria-label="ปิด">×</button></div>'+html;
  $(el,'[data-ui-close]').onclick=()=>el.close();
  el.onclose=()=>el.remove();
  document.body.append(el);el.showModal();return el;
 }
 function submit(el,fn){
  const form=$(el,'form');
  form.onsubmit=async event=>{
   event.preventDefault();
   const button=$(form,'[type=submit]');if(button.disabled)return;
   button.disabled=true;$(el,'.rf-err').textContent='';
   try{await fn(form);el.close()}catch(e){$(el,'.rf-err').textContent=e.message;button.disabled=false}
  };
 }
 function addPerson(callback){
  const el=dialog('เพิ่มผู้แนะนำงาน','<form><label>ชื่อ–นามสกุล หรือชื่อบริษัท<input maxlength="100" required placeholder="กรอกชื่อผู้แนะนำ" autocomplete="off"></label>'+error+'<button type="submit" class="rf-btn">บันทึกผู้แนะนำ</button></form>');
  $(el,'input').focus();
  submit(el,async form=>{
   const d=await S.load([{action:'add',name:$(form,'input').value}]);
   callback(d,d.people.at(-1).id);
   document.querySelectorAll('.rf-job').forEach(block=>openJobs.get(block)?.(d));
  });
 }
 function fields(box,d,entry={},standalone=false){
  const locked=entry.paid||(entry.person&&!manager());
  box.innerHTML='<div class="rf-pair">'+picker('person','ผู้แนะนำงาน',personList(d,'ไม่มีผู้แนะนำ'),entry.person)+add+'</div>'+
   '<div class="rf-more"><div class="rf-line">'+picker('type','รูปแบบค่าคอมมิชชัน',[['fixed','จำนวนเงิน (บาท)'],['percent','เปอร์เซ็นต์ (%)']],entry.type)+
   [['total','จำนวนเงิน (บาท)',0],['base','ยอดฐาน (บาท)',0],['rate','อัตรา (%)',0]].map(([key,name])=>'<label>'+name+'<input type="text" inputmode="decimal" class="rf-'+key+'" maxlength="13" placeholder="0.00" value="'+(entry[key]?entry[key]/100:'')+'"></label>').join('')+'</div>'+
   '<div class="rf-calc" aria-live="polite"></div><label>หมายเหตุภายใน<textarea rows="2" maxlength="500" placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)">'+esc(entry.note)+'</textarea></label></div>';
  const node=k=>$(box,'.rf-'+k);
  const read=()=>Object.fromEntries(['person','type','total','base','rate'].map(k=>[k,node(k).value]).concat([['note',$(box,'textarea').value]]));
  const initial=JSON.stringify(read());
  function refresh(){
   const op=read(),pct=op.type==='percent';
   node('more').hidden=!op.person;
   node('total').parentNode.hidden=pct;
   for(const k of ['base','rate'])node(k).parentNode.hidden=!pct;
   let amount='รอระบุยอด';
   try{const n=M.fee(op).total;if(n)amount=fmt(n)+' บาท'}catch(e){amount=e.message}
   node('calc').textContent='ค่าคอมมิชชัน　'+amount;
  }
  if(locked){
   box.innerHTML='<div class="rf-read"><strong>'+esc(who(d,entry.person))+'</strong> '+status(entry)+'<p>'+fmt(entry.total)+' บาท'+(entry.paid?' · '+date(entry.paid):'')+'</p>'+esc(entry.note)+'</div>';
   return {id:()=>entry.person,op:()=>null};
  }
  box.oninput=box.onchange=refresh;refresh();
  node('add').onclick=()=>addPerson((next,id)=>{
   d.people=next.people;
   node('person').innerHTML=options(next.people.map(p=>[p.id,p.name]),id);
   node('person').prepend(new Option('ไม่มีผู้แนะนำ',''));
   node('person').value=id;
   node('person').dispatchEvent(new Event('change',{bubbles:true}));
  });
  return {id:()=>node('person').value,op:()=>{
   const op=read();
   if(!standalone&&(JSON.stringify(op)===initial||(!op.person&&!entry.person)))return null;
   if(op.person)M.fee(op);
   return {...op,action:'set',version:entry.version||0};
  }};
 }
 function renderJob(e,r,d){
  const block=e.refBlock;
  const k=M.key(r,e.key,r.auditJobs?.[e.key]),entry=d.jobs.find(j=>j.key===k)?.entry;
  block.innerHTML='<div class="rf-head"><h3>'+lock+' ผู้แนะนำงาน</h3>'+privacy+'</div><div class="rf-grid"><div class="rf-form"></div><div class="rf-summary"></div></div>';
  const box=$(block,'.rf-form'),aside=$(block,'.rf-summary');
  const controls=fields(box,d,entry);
  e.refRead=controls.op;
  openJobs.set(block,latest=>{
   let dirty=true;
   try{dirty=!!controls.op()}catch{}
   if(!dirty){e.refData=latest;renderJob(e,r,latest);return}
   // Refresh options for other standards without overwriting their unsaved selections.
   d.people=latest.people;
   const picker=$(box,'.rf-person');
   if(picker)for(const p of latest.people)if(!Array.from(picker.options).some(o=>o.value===p.id))picker.add(new Option(p.name,p.id));
  });
  function summary(){
   const id=controls.id(),n=M.report(d,{person:id}).rows.length;
   aside.innerHTML=art+'<div><small>'+(id?'ผู้แนะนำที่เลือก':'ข้อมูลภายใน')+'</small><strong>'+esc(who(d,id)||'ไม่มีผู้แนะนำ')+'</strong><p>'+(id?'แนะนำแล้ว '+n+' งาน':'เลือกผู้แนะนำเฉพาะงานที่มีการแนะนำ')+'</p><button type="button" class="rf-link">'+(id?'ดูงานที่แนะนำทั้งหมด':'เปิดทะเบียนผู้แนะนำงาน')+'　→</button></div>';
   $(aside,'button').onclick=()=>showPage('referrals',{person:id,jobBlock:block});
  }
  box.addEventListener('change',summary);summary();
 }
 let pending;
 function mount(e,r){
  e.refBlock?.remove();delete e.refRead;delete e.refData;
  if(!S.allowed())return;
  const block=e.refBlock=document.createElement('section');block.className='rf rf-job';
  $(e.form,'.audit-team-heading').before(block);
  block.textContent='กำลังโหลดข้อมูลผู้แนะนำ…';
  pending??=S.load().finally(()=>pending=null);
  pending.then(d=>{if(block.isConnected&&S.allowed()){e.refData=d;renderJob(e,r,d)}}).catch(err=>block.textContent=err.message);
 }
 function changes(entries,indices,r){
  return indices.flatMap(i=>{
   const e=entries[i],op=e.refBlock?.isConnected?e.refRead?.():null;
   return op?[{...op,slot:e.key,key:M.key(r,e.key,r.auditJobs[e.key])}]:[];
  });
 }
 function saved(entries,indices,r,d){
  if(!d)return;
  for(const i of indices){
   const e=entries[i];if(!e.refData)continue;
   const data={people:d.people,jobs:[...e.refData.jobs.filter(j=>j.request!==r.id),...d.jobs.filter(j=>j.request===r.id)]};
   e.refData=data;renderJob(e,r,data);
  }
 }
 function edit(d,j,cb,pay=false){
  const e=j.entry||{},editable=!e.paid&&(manager()||!e.person);
  const history=(e.history||[]).slice().reverse().map(h=>'<li>'+date(M.today(h.at))+' · '+esc(h.actor)+'　'+(h.paid?'ยืนยันการจ่าย':esc(who(d,h.person)||'ลบผู้แนะนำ'))+' · '+fmt(h.total)+' บาท'+(h.rate?' ('+h.rate/100+'% × '+fmt(h.base)+')':'')+(h.note?'<br>'+esc(h.note):'')+'</li>').join('');
  const body=pay?'<div class="rf-pay">'+esc(who(d,e.person))+'<strong>'+fmt(e.total)+' บาท</strong></div><div class="rf-picker"><span>วันที่จ่ายจริง</span><input type="date" name="paidDate" data-calendar-picker aria-label="วันที่จ่ายจริง" value="'+M.today()+'" max="'+M.today()+'" required></div><small>ยืนยันเมื่อจ่ายเงินจริงแล้ว เมื่อบันทึกจะล็อกยอดและผู้แนะนำของงานนี้</small>':'<div class="rf-form"></div>';
  const el=dialog(pay?'ยืนยันการจ่าย':'ผู้แนะนำงาน','<p>'+esc(j.number)+' · '+esc(j.company)+' · '+esc(j.standard)+'</p><form>'+body+error+(editable?'<button type="submit" class="rf-btn">'+(pay?'ยืนยันว่าจ่ายแล้ว':'บันทึกข้อมูล')+'</button>':'')+'</form>'+(history?'<details><summary>ประวัติการเปลี่ยนแปลง</summary><ul>'+history+'</ul></details>':''));
  const inputs=!pay&&fields($(el,'.rf-form'),d,e,true);
  if(editable)submit(el,async()=>{
   const op=pay?{action:'pay',version:e.version,date:$(el,'[name=paidDate]').value}:inputs.op();
   if(!pay&&!op.person&&!e.person)throw Error('กรุณาเลือกผู้แนะนำงาน');
   if(!pay&&!op.person&&!confirm('ยืนยันนำผู้แนะนำออกจากงานนี้?'))throw Error('ยังไม่ได้บันทึก');
   cb(await S.load([{...op,key:j.key}]));
  });
 }
 function assign(d,cb){
  const rows=d.jobs.filter(j=>j.number&&j.status==='confirmed'&&!j.entry?.person);
  const el=dialog('เลือกงานที่ยังไม่มีผู้แนะนำ',rows.length?'<form>'+picker('choose','งานตรวจประเมิน',rows.map((j,i)=>[i,j.number+' · '+j.company+' · '+j.standard]))+error+'<button class="rf-btn" type="submit">ดำเนินการต่อ</button></form>':'<p>ไม่มีงานที่ยืนยันแล้วรอระบุผู้แนะนำ</p>');
  if(rows.length)submit(el,()=>edit(d,rows[$(el,'select').value],cb));
 }
 // The registry shares the workspace and its scrolling/navigation with the other pages.
 let page=null,returnBlock=null;
 function navigate(name,options={}){
  if(name!=='referrals'||!S.allowed()){
   page?.remove();page=null;
   const target=returnBlock;returnBlock=null;
   if(name==='Audit Job'&&target?.isConnected){
    requestAnimationFrame(()=>{if(!target.closest('[hidden]'))target.scrollIntoView({block:'center'})});
    return true;
   }
   return false;
  }
  const audit=document.getElementById('audit-content');
  returnBlock=options.jobBlock||(!audit.hidden?audit.querySelector('.rf-job'):returnBlock);
  page?.remove();
  page=document.createElement('section');
  page.id='referrals-content';
  page.className='rf rf-wide';
  page.setAttribute('aria-labelledby','rf-title');
  page.innerHTML='<div class="rf-head"><div><small class="rf-cap">GIC SERVICE　/　REFERRALS</small><h2 id="rf-title">ทะเบียนผู้แนะนำงาน</h2></div>'+privacy+'</div><div class="rf-body">กำลังโหลดข้อมูล…</div>'+error;
  document.getElementById('job-files-content').before(page);
  if(returnBlock?.isConnected){
   const back=document.createElement('button');
   back.type='button';back.className='rf-btn rf-alt';back.textContent='← กลับ Audit Job';
   back.onclick=()=>showPage('Audit Job');
   $(page,'.rf-head').append(back);
  }
  registry(page,options.person||'');
  return false;
 }
 async function registry(el,person){
  const box=$(el,'.rf-body'),filters={person,month:'',year:'',status:''};
  let d;
  const filter=(key,title,list)=>picker(key,title,list,filters[key]);
  function draw(next){
   if(el!==page||!S.allowed())return;
   d=next;
   document.querySelectorAll('.rf-job').forEach(block=>openJobs.get(block)?.(d));
   const years=[...new Set([M.today().slice(0,4),...d.jobs.filter(j=>j.entry?.date).map(j=>j.entry.date.slice(0,4))])].sort().reverse();
   const months='มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม'.split(' ');
   box.innerHTML='<div class="rf-tools"><div>'+add+'<button type="button" class="rf-btn rf-assign">＋ ระบุผู้แนะนำให้งานเดิม</button></div><button type="button" class="rf-btn rf-export">'+icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')+'ส่งออก Excel</button></div>'+
    '<div class="rf-filters">'+
    filter('person','ผู้แนะนำงาน',personList(d,'ผู้แนะนำทั้งหมด'))+
    filter('month','เดือนที่บันทึก',[['','ทุกเดือน'],...months.map((m,i)=>[String(i+1).padStart(2,'0'),m])])+
    filter('year','ปี พ.ศ.',[['','ทุกปี'],...years.map(y=>[y,+y+543])])+
    filter('status','สถานะการจ่าย',[['','ทุกสถานะ'],['due','ยังไม่จ่าย'],['paid','จ่ายแล้ว']])+
    '</div><div class="rf-results"></div>';
   $(box,'.rf-assign').onclick=()=>assign(d,data=>{Object.keys(filters).forEach(k=>filters[k]='');draw(data)});
   $(box,'.rf-add').onclick=()=>addPerson((data,id)=>{filters.person=id;draw(data)});
   for(const k of Object.keys(filters))$(box,'.rf-'+k).onchange=event=>{filters[k]=event.target.value;results()};
   results();
  }
  function results(){
   const report=M.report(d,filters),{rows,sum,paid,due}=report;
   const cards=[
    ['งานที่แนะนำ',rows.length+' งาน','jobs'],
    ['ค่าคอมมิชชันรวม',fmt(sum),'commission'],
    ['จ่ายแล้ว',fmt(paid),'paid'],
    ['รอจ่าย',fmt(due),'pending']
   ];
   const head=['เลขงาน','สถานประกอบการ / มาตรฐาน','ผู้แนะนำงาน','วันที่บันทึก','ค่าคอมมิชชัน (บาท)','สถานะ','วันที่จ่าย','จัดการ'];
   const table='<div class="rf-scroll"><table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.map((j,i)=>{
    const e=j.entry;
    return '<tr><td><button class="rf-link" data-row="'+i+'">'+esc(j.number)+'</button></td><td>'+esc(j.company)+'<small>'+esc(j.standard)+'</small></td><td>'+esc(who(d,e.person))+'</td><td>'+date(e.date)+'</td><td>'+fmt(e.total)+(e.rate?'<small>'+e.rate/100+'% × '+fmt(e.base)+'</small>':'')+'</td><td>'+status(e)+'</td><td>'+date(e.paid)+'</td><td><button class="rf-link" data-row="'+i+'">'+(!e.paid&&manager()?'แก้ไข':'ดูข้อมูล')+'</button>'+(manager()&&!e.paid&&e.total?'<button type="button" class="rf-btn rf-small" data-pay="'+i+'">บันทึกจ่าย</button>':'')+'</td></tr>';
   }).join('')+'</tbody><tfoot><tr><td colspan="4">รวม '+rows.length+' งาน</td><td>'+fmt(sum)+'</td><td colspan="3"></td></tr></tfoot></table></div>';
   const summary=cards.map(([label,value,key])=>`
    <div>
     <span class="rf-kpi-icon" aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${kpiIcons[key]}</svg>
     </span>
     <div>${label}<strong>${value}</strong></div>
    </div>`).join('');
   $(box,'.rf-results').innerHTML='<div class="rf-kpis">'+summary+'</div><h3>รายการงานที่แนะนำ</h3><small>เฉพาะงานที่ยืนยันแล้ว · ยอดเงินเป็นบาท</small>'+(rows.length?table:'<div class="rf-empty"><img src="assets/referrals/contacts.webp" width="544" height="432" alt=""><strong>'+(d.people.length?'ไม่พบงานตามตัวกรอง':'เริ่มต้นด้วยการเพิ่มผู้แนะนำ')+'</strong>เลือกผู้แนะนำใน Audit Job หรือระบุให้กับงานเดิมได้ที่นี่</div>');
   box.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>edit(d,rows[b.dataset.row],draw));
   box.querySelectorAll('[data-pay]').forEach(b=>b.onclick=()=>edit(d,rows[b.dataset.pay],draw,true));
   const button=$(box,'.rf-export');button.disabled=!rows.length;
   button.onclick=async()=>{
    try{
     if(!S.allowed())return;
     const file=await referralWorkbook(d,report),a=document.createElement('a');
     a.href=URL.createObjectURL(file);a.download='ทะเบียนผู้แนะนำงาน-'+M.today()+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(err){$(el,'.rf-err').textContent=err.message}
   };
  }
  try{draw(await S.load())}catch(err){box.textContent=err.message}
 }
 window.GicReferrals={mount,changes,saved,navigate};
 function syncAccess(){
  const old=document.getElementById('referral-register');
  if(!S.allowed()){
   old?.remove();
   if(page)showPage('Dashboard');
   document.querySelectorAll('dialog.rf').forEach(el=>el.close());
   document.querySelectorAll('.rf-job').forEach(el=>el.remove());
   return;
  }
  if(old)return;
  const nav=document.createElement('button');nav.type='button';nav.className='nav-item submenu-item';nav.id='referral-register';nav.dataset.page='referrals';
  nav.innerHTML=group+'<span>ทะเบียนผู้แนะนำงาน</span>';nav.title='ทะเบียนผู้แนะนำงาน';
  $(nav,'svg').classList.add('ui-icon');nav.onclick=()=>showPage(nav.dataset.page);
  document.getElementById('finance-submenu').append(nav);
 }
 syncAccess();
 window.addEventListener('gic-permissions-change',syncAccess);
 window.addEventListener('storage',e=>{if(!e.key||[GicPermissions.KEY,'gic-service.users.v1'].includes(e.key))syncAccess()});
})();
