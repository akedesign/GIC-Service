(async()=>{
  const host=document.getElementById('settings-content');
  if(!host||GicAccounts.current()?.role!=='Manager')return;
  const {registerFor,formatted}=await import('./company-options.mjs?v=request-series-1');
  async function call(operation,fields={}){
    const input={...fields,operation};
    return GicCloud.api('company-settings',input);
  }
  const titles=['สำรองข้อมูล','ประวัติการเปลี่ยนแปลง','การแจ้งเตือนรอบตรวจ','เลขทะเบียน'];
  const node=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
  const btn=(txt,fn)=>{const b=node('button',txt);b.type='button';b.onclick=fn;return b;};
  const card=node('section');card.className='client-panel cs-panel';
  const title=node('h2','จัดการบริษัท'),tabs=node('div'),body=node('div'),msg=node('p');
  tabs.className='cs-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','จัดการบริษัท');
  msg.setAttribute('role','status');body.className='cs-body';card.append(title,tabs,body,msg);host.prepend(card);
  const personal=node('h2','ส่วนตัว');
  const personalCards=['.personal-preferences','#workspace-size','#self-avatar-settings','.password-settings'].map(s=>host.querySelector(s)).filter(Boolean);
  host.prepend(personal,...personalCards);
  const reset=host.querySelector('.reset-panel');if(reset)host.append(reset);
  let selected=0,busy=false,generation=0,historyOffset=0,query='';
  const fmt=d=>new Date(d).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'});
  function message(t,error=false){msg.textContent=t;msg.classList.toggle('cs-error',error);}
  async function run(fn){
    if(busy)return;busy=true;card.setAttribute('aria-busy','true');body.inert=tabs.inert=true;message('');
    try{await fn();}catch(e){message(e.message||'ทำรายการไม่สำเร็จ',true);}
    finally{busy=false;body.inert=tabs.inert=false;card.removeAttribute('aria-busy');}
  }
  function field(label,input){const l=node('label');l.append(node('span',label),input);return l;}
  function checklist(text,checked){const input=node('input');input.type='checkbox';input.checked=checked;const label=node('label');label.className='cs-check';label.append(input,document.createTextNode(text));return {label,input};}
  function download(blob,name){const link=node('a');link.download=name;link.href=URL.createObjectURL(blob);document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
  function renderBackup(status){
    const storage=node('section');storage.className='cs-storage';storage.setAttribute('aria-label','พื้นที่จัดเก็บ');
    body.append(storage);
    import('./company-storage.mjs').then(({showStorage})=>{
      if(storage.isConnected)showStorage(storage,()=>call('storage'),false);
    }).catch(()=>{storage.textContent='โหลดการ์ดพื้นที่จัดเก็บไม่สำเร็จ';});
    body.append(node('p','ดาวน์โหลดทะเบียนลูกค้า คำขอ งานตรวจ การตั้งค่า ประวัติ และไฟล์เอกสารจากระบบบริษัทลงเครื่อง'));
    const last=type=>status.latest.find(e=>e.event_type===type);
    const info=node('dl');info.className='cs-summary';
    for(const [key,label] of [['backup.created','สร้างสำเนาล่าสุด'],['backup.tested','ทดสอบกู้คืนล่าสุด']]){
      const row=last(key),payload=typeof row?.payload==='string'?JSON.parse(row.payload):row?.payload;
      info.append(node('dt',label),node('dd',row?fmt(row.at)+' · ข้อมูล ณ '+fmt(payload.snapshot)+' · '+payload.records+' ทะเบียน · '+payload.files+' ไฟล์':'ยังไม่มีรายการ'));
    }
    body.append(info);
    const picker=node('input');picker.type='file';picker.accept='.tar,application/x-tar';picker.hidden=true;
    const actions=node('div');actions.className='cs-actions';
    actions.append(btn('ดาวน์โหลดข้อมูลและเอกสาร (.tar)',()=>run(async()=>{
      message('กำลังอ่านข้อมูลและตรวจเอกสาร…');
      const data=await call('snapshot');
      const fetchFile=async f=>{
        const res=await fetch('/api/gic?action=company-settings',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'attachment',id:f.id})});
        if(!res.ok||res.headers.get('content-type')!=='application/octet-stream')throw Error('อ่านเอกสารไม่ได้: '+f.name);
        return res.blob();
      };
      const {archive}=await import('./company-archive.mjs');
      const blob=await archive(data,fetchFile,(i,n)=>message('ตรวจเอกสาร '+i+' / '+n));
      download(blob,'GIC-'+data.source+'-'+data.at.replace(/[:.]/g,'-')+'.tar');
      await call('backup.created',{snapshot:data.at,files:data.files.length,records:data.records.length});
      await render();message('สร้างไฟล์สำหรับดาวน์โหลดแล้ว · '+data.records.length+' ทะเบียน · '+data.files.length+' เอกสาร');
    })),btn('เลือกไฟล์เพื่อทดสอบกู้คืน',()=>picker.click()),picker);
    picker.onchange=()=>{const file=picker.files[0];if(!file)return;run(async()=>{
      try{
        message('กำลังตรวจไฟล์และทดลองกู้คืนในฐานข้อมูลชั่วคราว…');
        const {verify}=await import('./company-archive.mjs'),{trialRestore}=await import('./company-restore.mjs');
        const result=await verify(file,async(data,files)=>{if(data.source!=='company')throw Error('กรุณาเลือกสำเนาจากระบบเดียวกัน');await trialRestore(data,files);});
        await call('backup.tested',{snapshot:result.at,files:result.files,records:result.records});await render();message('ทดสอบกู้คืนผ่าน · '+result.records+' ทะเบียน · '+result.files+' เอกสาร');
      }finally{picker.value='';}
    });};
    body.append(actions,node('small','การทดสอบจะแตกไฟล์ ตรวจ SHA-256 และทดลองกู้คืนในพื้นที่ชั่วคราวบนเครื่อง'));
  }
  const eventNames={'job.snapshot':'สถานะงานที่บันทึกไว้','job.removed':'นำงานตรวจออก','client.status_snapshot':'สถานะลูกค้าที่บันทึกไว้','client.updated':'แก้ไขลูกค้า','client.created':'เพิ่มลูกค้า','client.deleted':'ลบลูกค้า','client.status_changed':'เปลี่ยนสถานะลูกค้า','request.updated':'แก้ไขคำขอ','request.created':'เพิ่มคำขอ','request.deleted':'ลบคำขอ','job.changed':'แก้ไขงานตรวจ','job.created':'สร้างงานตรวจ','sequence.updated':'ตั้งเลขทะเบียน','alerts.updated':'ตั้งค่าการแจ้งเตือน','backup.created':'สร้างสำเนา','backup.tested':'ทดสอบกู้คืน','setting.updated':'แก้ไขการตั้งค่า','user.updated':'แก้ไขบัญชี','user.created':'สร้างบัญชี','user.disabled':'ปิดบัญชี','jobs.reset':'รีเซ็ตงาน'};
  function value(v){
    if(v==null||v==='')return '—';
    if(v&&Array.isArray(v.days)){
      const people=v.recipients===null?'Admin และ Manager ทุกคน':(v.recipients||[]).map(id=>GicAccounts.list().find(u=>u.id===id)?.username||id).join(', ')||'ไม่มีผู้รับ';
      return (v.days.length?v.days.join(', ')+' วัน':'ปิดแจ้งเตือน')+' · '+people;
    }
    return typeof v==='object'?JSON.stringify(v):String(v);
  }
  function details(p){
    const lines=(p.changes||[]).map(c=>c.field+' · '+value(c.before)+' → '+value(c.after));
    for(const h of p.history||[])lines.push('สถานะ · '+value(h.previousStatus)+' → '+value(h.status));
    for(const h of p.jobHistory||[]){const changes=['label','status','owner'].filter(k=>(h.previous?.[k]??null)!==(h.current?.[k]??null)).map(k=>value(h.previous?.[k])+' → '+value(h.current?.[k]));lines.push([h.jobNumber,...changes].filter(Boolean).join(' · '));}
    if(p.before!==undefined||p.after!==undefined)lines.push(value(p.before)+' → '+value(p.after));
    if(p.reason)lines.push(p.reason);return lines.filter(Boolean).join('\n')||(p.revision?'รุ่นข้อมูล '+p.revision:'—');
  }
  async function history(token){
    const result=await call('history',{q:query,offset:historyOffset});if(token!==generation)return;
    const form=node('form'),search=node('input');search.type='search';search.value=query;search.placeholder='ค้นหา Client ID หรือเลขงานตรวจ';search.setAttribute('aria-label',search.placeholder);
    form.className='cs-actions';form.append(search,node('button','ค้นหา'));form.onsubmit=e=>{e.preventDefault();query=search.value.trim();historyOffset=0;render();};body.append(form);
    const scroll=node('div'),table=node('table');scroll.className='cs-scroll';const head=table.createTHead().insertRow();
    for(const h of ['วันเวลา','ผู้ดำเนินการ','รายการ','เลขอ้างอิง','รายละเอียด'])head.append(node('th',h));
    const rows=table.createTBody();for(const e of result.items){const tr=rows.insertRow();for(const t of [fmt(e.at),e.actor||'—',eventNames[e.type]||e.type,e.ref,details(e.payload)])tr.append(node('td',t));}
    scroll.append(table);body.append(result.items.length?scroll:node('p','ไม่พบประวัติที่ตรงกับการค้นหา'));
    const nav=node('div');nav.className='cs-actions';const prev=btn('ก่อนหน้า',()=>{historyOffset-=25;render();}),next=btn('ถัดไป',()=>{historyOffset+=25;render();});prev.disabled=!historyOffset;next.disabled=!result.more;nav.append(prev,next);body.append(nav);
  }
  function alerts(status){
    const days=node('fieldset'),people=node('fieldset');days.append(node('legend','แจ้งเตือนล่วงหน้า'));people.append(node('legend','ผู้รับแจ้งเตือน'));
    const choices=[90,60,30].map(d=>{const c=checklist(d+' วัน',status.alerts.days.includes(d));days.append(c.label);return [d,c.input];});
    const all=checklist('Admin และ Manager ทุกคน',status.alerts.recipients===null);people.append(all.label);
    const users=GicAccounts.list().filter(u=>['Manager','Admin'].includes(u.role)).map(u=>{const c=checklist(u.username+' · '+u.role,status.alerts.recipients?.includes(u.id));people.append(c.label);c.input.disabled=all.input.checked;return [u.id,c.input];});
    all.input.onchange=()=>users.forEach(([,i])=>{i.disabled=all.input.checked;});
    const save=btn('บันทึกการแจ้งเตือน',()=>run(async()=>{
      await call('alerts',{expected:status.revision,days:choices.filter(([,i])=>i.checked).map(([d])=>d),recipients:all.input.checked?null:users.filter(([,i])=>i.checked).map(([id])=>id)});
      await GicCloud.refresh();await window.refreshNotifications?.();await render();message('บันทึกการแจ้งเตือนแล้ว');
    }));
    save.id='cs-save-alerts';
    save.dataset.gicAction='';
    body.append(days,people,save);
  }
  function sequences(status){
    body.append(node('p','เลขถัดไปแสดงตามทะเบียนปัจจุบัน การเปลี่ยนเลขมีผลกับรายการที่สร้างใหม่'));
    for(const kind of Object.keys(status.numbers)){
      const {label,digits=4}=registerFor(kind),max=10**digits-1;
      const next=status.numbers[kind],form=node('form'),n=node('input'),reason=node('input');form.className='cs-sequence';
      n.type='number';n.min=status.minimum[kind];n.max=max;n.required=true;reason.required=true;reason.maxLength=300;
      const save=node('button','บันทึกเลข');
      save.type='submit';
      save.dataset.gicAction='';
      save.disabled=status.minimum[kind]>max;
      form.append(node('strong',label+' · '+formatted(kind,next)),field('เลขลำดับใหม่',n),field('เหตุผล',reason),save);
      form.onsubmit=e=>{e.preventDefault();run(async()=>{await call('sequence',{kind,next:n.valueAsNumber,expected:next,reason:reason.value});await GicCloud.refresh();await render();message('บันทึกเลขถัดไปแล้ว');});};body.append(form);
    }
  }
  async function render(){
    const token=++generation;body.replaceChildren();message('');
    [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
    try{
      if(selected===1){await history(token);return;}
      const status=await call('status');if(token!==generation)return;
      [renderBackup,null,alerts,sequences][selected](status);
    }catch(e){if(token===generation)message(e.message,true);}
  }
  titles.forEach((text,i)=>tabs.append(btn(text,()=>{selected=i;render();})));
  const observe=new MutationObserver(()=>{if(!host.hidden&&!busy)render();});
  observe.observe(host,{attributes:true,attributeFilter:['hidden']});if(!host.hidden)render();
})().catch(e=>console.error('Company settings',e.message));
