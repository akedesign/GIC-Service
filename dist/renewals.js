(async () => {
  const model = await import('./renewal-model.mjs?v=2');
  const $ = id => document.getElementById('rn-'+id);
  const dialog=$('dialog'), form=$('form');
  const permitted = (action='view') => GicPermissions.canRenewals(action);
  const clients = () => permitted() ? GicCloud.data.cache.clients || [] : [];
  const date = value => value ? new Date(value+'T12:00:00+07:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}) : '—';
  const count = rows => new Set(rows.map(x=>x.client.id)).size;
  const windowOf = days => days<0?'late':days<=30?'near':days<=60?'mid':days<=90?'far':'later';
  const remaining = days => days<0?'เกิน '+(-days)+' วัน':days===0?'ครบวันนี้':days+' วัน';
  const periods = {soon:'ทั้งหมด 90 วัน',near:'0–30 วัน',mid:'31–60 วัน',far:'61–90 วัน',late:'เกินกำหนด',all:'ทุกรอบ'};
  let period='soon',saving=false;
  function el(tag,text,cls) {
    const node=document.createElement(tag);
    if(text!=null) node.textContent=text;
    if(cls) node.className=cls;
    return node;
  }
  function button(label,fn,cls) {
    const b=el('button',label,cls); b.type='button'; b.onclick=fn; return b;
  }
  function options(select,pairs,value) {
    select.replaceChildren(...pairs.map(([key,label])=>new Option(label,key)));
    if([...select.options].some(o=>o.value===value)) select.value=value;
  }
  function owners() {
    const list=new Map();
    for(const p of [...(GicAccounts.officeContacts?.()||[]),...(GicAccounts.auditContacts?.()||[])]) if(p.name) list.set(p.id,p.name);
    const me=GicAccounts.current(); if(me) list.set(me.id,me.auditName||me.username);
    return list;
  }
  const matchesPeriod=(row,key)=>key==='all'||(key==='soon'?row.left>=0&&row.left<=90:windowOf(row.left)===key);
  function render() {
    if(document.getElementById('renewals-content').hidden) return;
    if(!permitted()){if(dialog.open)dialog.close();showPage('Dashboard');return;}
    const all=model.entries(clients()), roster=owners();
    const portraits=new Map((GicAccounts.auditContacts?.()||[]).map(p=>[p.id,p.avatar]));
    const ownerName=id=>roster.get(id)|| (id?'บัญชีเดิม':'ยังไม่ระบุ');
    const ownerSelect=$('owner'), current=ownerSelect.value;
    options(ownerSelect,[['','ทั้งหมด'],['-','ยังไม่ระบุ'],...[...new Set(all.map(x=>x.r.owner).filter(Boolean))].map(id=>[id,ownerName(id)])],current);
    $('add').hidden=!permitted('edit'); $('date').textContent='ข้อมูล ณ '+date(model.today());
    const term=$('search').value.trim().toLocaleLowerCase();
    const matchesFilters=({client,cycle,r})=>(!ownerSelect.value||(r.owner||'-')===ownerSelect.value)
      && (!$('status').value||String(r.status)===$('status').value)
      && [client.company,client.id,cycle.number,cycle.standard].some(x=>String(x||'').toLocaleLowerCase().includes(term));
    const base=all.filter(matchesFilters);
    const history=model.entries(clients(),model.today(),true).filter(matchesFilters);
    const within=base.filter(row=>matchesPeriod(row,'soon'));
    $('cards').replaceChildren(...[['ภายใน 30 วัน','near'],['31–60 วัน','mid'],['61–90 วัน','far'],['ยังไม่ติดต่อ','contact']].map(([label,key])=>{
      const rows=within.filter(x=>key==='contact'?x.r.status===0:matchesPeriod(x,key));
      const card=button('',()=>{if(key==='contact'){$('status').value='0';$('status').dispatchEvent(new Event('change',{bubbles:true}));period='soon';}else period=key;render();},'rn-stat '+key);
      const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
      icon.innerHTML=key==='contact'?'<path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"/>':'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 5h3"/>';
      card.append(icon);
      const val=el('div');val.append(el('strong',count(rows)),el('small',' บริษัท'));card.append(el('span',label),val);return card;
    }));
    $('tabs').replaceChildren(...Object.entries(periods).map(([key,label])=>{
      const b=button(label+' ('+count(key==='all'?history:base.filter(row=>matchesPeriod(row,key)))+')',()=>{period=key;render();});
      b.setAttribute('aria-pressed',String(period===key));return b;
    }));
    const visible=period==='all'?history:base.filter(x=>matchesPeriod(x,period));
    const body=$('rows');body.replaceChildren();
    for(const row of visible){
      const {client,cycle,r,index,left}=row, tr=el('tr'),who=el('td');
      who.append(el('strong',client.company),el('small',' / '+cycle.standard+(cycle.number?' · '+cycle.number:'')));
      const time=el('td');time.append(el('span',cycle.closedAt?'ต่ออายุแล้ว':r.doneAt?'ตรวจแล้ว':remaining(left),'rn-pill '+(cycle.closedAt||r.doneAt?'status-3':windowOf(left))));
      const status=el('td');status.append(el('span',model.statuses[r.status],'rn-pill status-'+r.status));
      const act=el('td');act.append(button('ดูรายละเอียด',()=>detail(row),'rn-outline'));
      const person=el('td'),line=el('span',null,'rn-person'),src=portraits.get(r.owner);
      if(src){const img=el('img');img.alt='';img.src=src;line.append(img);}
      line.append(document.createTextNode(ownerName(r.owner)));person.append(line);
      tr.append(who,el('td',model.rounds[index]),el('td',date(r.due)),time,status,person,el('td',date(r.next)),act);body.append(tr);
    }
    if(!visible.length){const td=el('td',all.length?'ไม่มีรอบที่ตรงกับช่วงเวลาและตัวกรองนี้':'ยังไม่มีรอบตรวจหรือต่ออายุที่กำลังติดตาม','rn-empty');td.colSpan=8;const tr=el('tr');tr.append(td);body.append(tr);}
    const priority=base.filter(x=>x.left<0||(x.r.next&&x.r.next<=model.today())||(x.left<=30&&x.r.status!==3)).slice(0,5);
    $('priority').replaceChildren(...priority.map(row=>{const b=button('',()=>detail(row),'rn-priority');const line=el('span');line.append(el('strong',row.client.company),el('small',row.cycle.standard+' · '+model.rounds[row.index]));b.append(line,el('span',remaining(row.left),'rn-pill '+windowOf(row.left)));return b;}));
    if(!priority.length)$('priority').append(el('p','ยังไม่มีรายการเร่งติดตาม','rn-muted'));
    $('bars').replaceChildren(...model.statuses.map((label,i)=>{
      const row=el('div',null,'rn-bar'),bar=el('progress'),n=count(within.filter(x=>x.r.status===i));
      bar.max=count(within)||1;bar.value=n;bar.setAttribute('aria-label',label);row.append(el('span',label),bar,el('span',n+' บริษัท'));return row;
    }));
  }
  function openForm(title) {
    form.replaceChildren();form.onsubmit=null;$('dialog-title').textContent=title;
    if(!dialog.open)dialog.showModal();
  }
  function field(label,kind,value='',choices) {
    const wrap=el('label',label),input=el(kind==='select'?'select':kind==='textarea'?'textarea':'input');
    if(kind==='select') options(input,choices,value);
    else {if(kind!=='textarea')input.type=kind;if(kind==='date'){input.dataset.calendarPicker='';input.setAttribute('aria-label',label);}input.value=value;}
    wrap.append(input);form.append(wrap);return input;
  }
  function ownerField(id) {
    const choices=owners();if(id&&!choices.has(id))choices.set(id,'บัญชีเดิม');
    return field('ผู้รับผิดชอบ','select',id||'',[['','ยังไม่ระบุ'],...choices]);
  }
  function submit(label,save) {
    const msg=el('p','','rn-error');msg.setAttribute('role','alert');
    const b=el('button',label,'rn-primary');b.type='submit';form.append(msg,b);
    form.onsubmit=async event=>{
      event.preventDefault();if(saving)return;
      b.disabled=saving=true;
      try{await save();dialog.close();render();window.refreshNotifications?.();}
      catch(e){msg.textContent=e.message;}
      finally{saving=false;b.disabled=false;}
    };
    return b;
  }
  async function persist(client,action) {
    if(!permitted('edit'))throw Error('ไม่มีสิทธิ์แก้ไขรอบตรวจ / ต่ออายุ');
    const commit=()=>{
      const latest=clients().find(c=>c.id===client.id);
      if(!latest || latest._cloudRevision!==client._cloudRevision)throw Error('ทะเบียนลูกค้ามีการเปลี่ยนแปลง กรุณาปิดและเปิดรายการอีกครั้ง');
      return GicCloud.client(client.id,{renewalAction:action},client._cloudRevision);
    };
    const saved=await (navigator.locks?navigator.locks.request('gic-client-renewals:'+client.id,commit):commit());
    if(JSON.stringify(saved.certificateCycles)===JSON.stringify(client.certificateCycles))throw Error('ยังไม่มีการบันทึกการเปลี่ยนแปลง กรุณาเปิดรายการอีกครั้ง');
  }
  function register(row) {
    if(!permitted('edit'))return;
    openForm(row?'ลงทะเบียนใบรับรองรอบใหม่':'ลงทะเบียนใบรับรอง');
    const available=clients().filter(c=>!['revoked','cancelled','cancel-job'].includes(c.status));
    if(!available.length){form.append(el('p','เพิ่มบริษัทในทะเบียนลูกค้าก่อนลงทะเบียนใบรับรอง'));return;}
    const company=field('บริษัท','select',row?.client.id||'',[['','เลือกบริษัท'],...available.map(c=>[c.id,c.company+' · '+c.id])]);
    company.required=true;company.disabled=!!row;
    const standard=field('มาตรฐาน','text',row?.cycle.standard),number=field('เลขที่ใบรับรอง (ถ้ามี)','text');
    standard.required=true;standard.maxLength=160;number.maxLength=100;
    const issue=field('วันออกใบรับรอง','date'),expiry=field('วันหมดอายุตามใบรับรอง','date');
    issue.required=expiry.required=true;issue.max=model.today();
    issue.onchange=()=>{expiry.value=model.anniversary(issue.value,3);expiry.dispatchEvent(new Event('input',{bubbles:true}));};
    const owner=ownerField(row?.r.owner);
    form.append(el('p','ระบบตั้งรอบตรวจปีที่ 1 และ 2 จากวันออกใบรับรอง และเสนอวันหมดอายุในปีที่ 3 ปรับวันหมดอายุให้ตรงกับใบจริงได้','rn-muted'));
    const saveButton=submit('บันทึกใบรับรอง',async()=>{
      const client=row?.client||available.find(c=>c.id===company.value);
      if(!client)throw Error('กรุณาเลือกบริษัท');
      await persist(client,{type:row?'renew':'add',id:row?.cycle.id,standard:standard.value,number:number.value,issue:issue.value,expiry:expiry.value,owner:owner.value});
      period='all';$('message').textContent='บันทึกใบรับรองแล้ว';
    });
    saveButton.dataset.gicAction='';
  }
  function detail(row) {
    if(!permitted())return;
    const {client,cycle,r,index}=row,edit=permitted('edit')&&!cycle.closedAt;
    openForm(model.rounds[index]);
    form.append(el('strong',client.company),el('p',cycle.standard+(cycle.number?' · '+cycle.number:'')+' · ออก '+date(cycle.issue)+' · หมดอายุ '+date(cycle.expiry),'rn-muted'));
    if(cycle.closedAt)form.append(el('p','ต่ออายุใบรับรองแล้ว '+date(model.today(new Date(cycle.closedAt)))));
    const due=field('วันครบกำหนด','date',r.due);due.disabled=!edit||index===2;due.required=true;
    const status=field('สถานะติดต่อ','select',String(r.status),model.statuses.map((s,i)=>[i,s]));
    const owner=ownerField(r.owner),next=field('ติดตามครั้งถัดไป','date',r.next),note=field('บันทึกการติดตาม','textarea',r.note);note.maxLength=1200;
    for(const input of [status,owner,next,note])input.disabled=!edit;
    let done;
    if(index!==2){done=field('ตรวจรอบนี้แล้ว','checkbox');done.checked=!!r.doneAt;done.disabled=!edit;}
    if(edit){
      submit('บันทึกการติดตาม',()=>persist(client,{type:'update',id:cycle.id,index,status:Number(status.value),owner:owner.value,next:next.value,note:note.value,done:!!done?.checked,due:due.value}));
      if(index===2)form.append(button('ลงทะเบียนใบรับรองรอบใหม่',()=>register(row),'rn-outline'));
    }
  }
  function notices() {
    if(!permitted())return [];
    const reads=JSON.parse(GicCloud.cacheGet(GicPlanNotifications.READ_KEY)||'{}')[GicAccounts.current().id]||{};
    return model.notices(clients(),new Date(),GicCloud.data.cache.renewalAlerts,GicAccounts.current().id).map(n=>({...n,read:!!reads[n.id]}));
  }
  async function openNotice(item) {
    const row=model.entries(clients(),model.today(),true).find(x=>x.client.id===item.clientId&&x.cycle.id===item.cycleId&&x.index===item.index&&x.r.due===item.due);
    if(!row)throw Error('ไม่พบรายการติดตามนี้');
    showPage('renewals');if(document.getElementById('renewals-content').hidden)return false;
    await GicPlanNotifications.markRead(item);detail(row);return true;
  }
  options($('status'),[['','ทั้งหมด'],...model.statuses.map((s,i)=>[i,s])]);
  $('search').oninput=render;$('status').onchange=$('owner').onchange=render;
  $('add').onclick=()=>register();$('close').onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  for(const evt of ['focus','storage','gic-permissions-change'])window.addEventListener(evt,render);
  window.GicRenewals={render,date,notices,openNotice,model};
  let lastDay=model.today();
  setInterval(()=>{const day=model.today();if(day!==lastDay){lastDay=day;render();window.refreshNotifications?.();}},60000);
  function openLinkedPage(){if(location.hash==='#renewals'&&permitted())showPage('renewals');}
  window.addEventListener('gic-account-ready',openLinkedPage);
  if(!document.documentElement.classList.contains('checking-session'))openLinkedPage();
  render();window.refreshNotifications?.();
})().catch(e=>{document.getElementById('rn-message').textContent='โหลดรอบตรวจไม่สำเร็จ · '+e.message;});
