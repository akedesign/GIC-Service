// The ledger is never attached to a request, audit job, or customer document.
(function createReferralModel(identity){
 const clean=(s,n)=>{s=String(s??'').normalize().trim();if(s.length>n)throw Error('กรอกได้ไม่เกิน '+n+' ตัวอักษร');return s};
 const today=(iso=new Date().toISOString())=>new Date(Date.parse(iso)+25200000).toISOString().slice(0,10);
 function amount(input,max=99999999999){
  const s=String(input??'').trim();
  if(!/^\d{1,10}(\.\d{1,2})?$/.test(s))throw Error('กรุณากรอกจำนวนบวก ทศนิยมไม่เกิน 2 ตำแหน่ง');
  const [a,b='']=s.split('.'),v=Number(a)*100+Number(b.padEnd(2,'0'));
  if(v>max)throw Error(max===10000?'อัตราต้องไม่เกิน 100%':'จำนวนเงินสูงเกินกำหนด');
  return v;
 }
 function fee(op){
  if(op.type==='percent'){
   const rate=amount(op.rate,10000),base=amount(op.base);
   if(!rate||!base)throw Error('กรุณาระบุยอดฐานและเปอร์เซ็นต์ให้ครบ');
   const total=Number((BigInt(base)*BigInt(rate)+5000n)/10000n);
   if(!total)throw Error('ค่าคอมมิชชันต่ำกว่า 0.01 บาท');
   return {type:'percent',rate,base,total};
  }
  return {type:'fixed',total:amount(op.total||0)};
 }
 const key=(r,slot,j)=>JSON.stringify([String(r.id),r.createdAt||'',String(slot),j?.createdAt||j?.number||'']);
 function jobs(records,canView){
  const list=[];
  for(const r of records)for(const [slot,j] of Object.entries(r.auditJobs||{})){
   if(!j||!canView(r,j))continue;
   list.push({key:key(r,slot,j),number:j.number||'',request:r.id,company:j.company||r.company||'',standard:j.standardKey||j.standards?.join(', ')||'',status:r.requestCancellation?'cancelled':j.status});
  }
  return list;
 }
 const canChoose=u=>!!u?.id&&['Admin','Manager','Staff'].includes(u.role);
 const locked=e=>!!(e?.paid||e?.total||e?.base||e?.rate||e?.note);
 function names(data){
  // Never forward the financial ledger, audit trail or contact metadata to Audit Job.
  return {
   people:data.people.map(({id,name})=>({id,name})),
   jobs:data.jobs.filter(j=>j.entry).map(({key,request,entry})=>({
    key,request,entry:{person:entry.person,version:entry.version,locked:locked(entry)}
   }))
  };
 }
 // Use the account's assigned audit identity, never a display name or a client-provided role.
 const canPay=u=>!!u?.id&&u.role==='Manager';
 const allowed=u=>canPay(u)||!!(u?.id&&u.role==='Admin'&&identity?.name({auditName:u.auditName})==='หนู');
 function guard(u){if(!allowed(u))throw Error('ไม่มีสิทธิ์เข้าถึงทะเบียนผู้แนะนำงาน')}
 const empty=()=>({id:'ledger',people:[],items:{}});
 function view(state,u,list,namesOnly=false){
  if(namesOnly){
   if(!canChoose(u))throw Error('ไม่มีสิทธิ์เลือกผู้แนะนำงาน');
  }else guard(u);
  const data={people:state.people,jobs:list.map(j=>({...j,entry:state.items[j.key]}))};
  return namesOnly?names(data):data;
 }
 function apply(state,u,list,ops,now=new Date().toISOString(),namesOnly=false){
  if(namesOnly){
   if(!canChoose(u))throw Error('ไม่มีสิทธิ์เลือกผู้แนะนำงาน');
   for(const op of ops){
    const keys=op.action==='add'?['action','name']:['action','key','slot','person','version'];
    if(!['add','assign'].includes(op.action)||Object.keys(op).some(k=>!keys.includes(k)))throw Error('ระบุได้เฉพาะชื่อผู้แนะนำ');
   }
  }else guard(u);
  const people=[...state.people],items={...state.items};
  const stamp={at:now,actor:u.username||u.id};
  for(const op of ops){
   if(op.action==='add'){
    const name=clean(op.name,100).replace(/\s+/g,' ');
    if(!name)throw Error('กรุณากรอกชื่อผู้แนะนำ');
    if(people.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw Error('มีชื่อนี้ในทะเบียนแล้ว');
    people.push({id:'REF-'+String(people.length+1).padStart(3,'0'),name,...stamp});continue;
   }
   const j=list.find(x=>x.key===op.key);
   if(!j||!['confirmed','draft'].includes(j.status))throw Error('ไม่พบงานที่สามารถแก้ไขได้');
   const old=items[j.key],v=old?.version||0;
   if(namesOnly&&locked(old))throw Error('ไม่สามารถเปลี่ยนผู้แนะนำของงานนี้ได้ กรุณาติดต่อผู้ดูแลทะเบียน');
   if(old?.paid)throw Error('บันทึกการจ่ายแล้ว ไม่สามารถแก้ไขหรือจ่ายซ้ำได้');
   if(op.version!==v)throw Error('ข้อมูลเปลี่ยนไปแล้ว กรุณาเปิดงานอีกครั้ง');
   let row;
   if(namesOnly){
    if(op.person!==''&&!people.some(p=>p.id===op.person))throw Error('กรุณาเลือกผู้แนะนำจากทะเบียน');
    if((old?.person||'')===op.person)continue;
    row={person:op.person,total:0,date:today(now)};
   }else if(op.action==='pay'){
    if(!canPay(u))throw Error('เฉพาะ Manager ยืนยันการจ่ายได้');
    if(!old?.total||!old.person||j.status!=='confirmed'||!j.number)throw Error('กรุณายืนยันงานและระบุค่าคอมมิชชันก่อน');
    const date=String(op.date);
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today(now))throw Error('กรุณาระบุวันที่จ่ายจริงที่ไม่เกินวันนี้');
    row={...old,paid:date};
   }else if(op.action==='set'){
    if(op.person&&!people.some(p=>p.id===op.person))throw Error('กรุณาเลือกผู้แนะนำจากทะเบียน');
    row=op.person?{person:op.person,note:clean(op.note,500),...fee(op),date:old?.person?old.date:today(now)}:{person:'',total:0};
   }else throw Error('คำสั่งไม่ถูกต้อง');
   const {history,...event}=row;
   items[j.key]={...row,version:v+1,history:[...(old?.history||[]),{...stamp,...event}]};
  }
  return {id:'ledger',people,items};
 }
 function report(data,{person,year,month,status}={}){
  const rows=data.jobs.filter(j=>{
   const e=j.entry;
   return e?.person&&j.status==='confirmed'&&j.number&&(!person||person===e.person)&&(!year||e.date.startsWith(year))&&(!month||e.date.slice(5,7)===month)&&(!status||(status==='paid')===!!e.paid);
  }).sort((a,b)=>b.entry.date.localeCompare(a.entry.date)||b.number.localeCompare(a.number));
  const sum=rows.reduce((s,j)=>s+j.entry.total,0),paid=rows.reduce((s,j)=>s+(j.entry.paid?j.entry.total:0),0);
  return {rows,sum,paid,due:sum-paid};
 }
 const model={today,key,allowed,guard,canPay,canChoose,names,empty,jobs,fee,apply,view,report};
 if(typeof module!=='undefined')module.exports=createReferralModel;
 if(typeof window!=='undefined')window.GicReferralModel=model;
 return model;
})(globalThis.GicSigningIdentity);
