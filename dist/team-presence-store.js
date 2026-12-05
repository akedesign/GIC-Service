// Static demo adapter. The company deployment uses the PostgreSQL-backed adapter.
(()=>{
 let connection;
 const dayNow=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 function database(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open('gic-preview.team-presence',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('days',{keyPath:['day','id']});
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>{connection=null;reject(req.error);};
  });
  return connection;
 }
 async function records(from,to){
  GicPermissions.assert('teamPresence','view');
  const db=await database();
  return new Promise((resolve,reject)=>{
   const req=db.transaction('days').objectStore('days').getAll(IDBKeyRange.bound([from],[to,[]]));
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }
 async function save(id,day,status,expected=0){
  GicPermissions.assert('teamPresence','edit');
  if(!GicAccounts.presenceRoster().some(p=>p.id===id))throw Error('สิทธิ์หรือบัญชีพนักงานเปลี่ยนแล้ว');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>dayNow()||!['office','field','unknown'].includes(status))throw Error('กรุณาตรวจสอบวันที่และสถานะ');
  const db=await database();
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('days','readwrite'),store=tx.objectStore('days');
   const read=store.get([day,id]);let failure;
   read.onsuccess=()=>{
    if(!GicPermissions.can('teamPresence','edit')){failure=Error('ไม่มีสิทธิ์แก้ไขสถานะของทีม');tx.abort();return;}
    const revision=read.result?.revision||0;
    if(revision!==expected){failure=Error('สถานะถูกแก้ไขแล้ว กรุณาตรวจสอบอีกครั้ง');tx.abort();return;}
    store.put({day,id,status,revision:revision+1,updatedBy:GicAccounts.current().id,updatedAt:new Date().toISOString()});
   };
   tx.oncomplete=resolve;tx.onabort=()=>reject(failure||tx.error||Error('บันทึกไม่สำเร็จ'));
  });
 }
 async function schedule(){
  GicPermissions.assert('teamPresence','view');
  const {records}=await GicCloud.api('records');
  return records.filter(r=>!r.requestCancellation).map(r=>({
   id:r.id,auditJobs:Object.fromEntries(Object.entries(r.auditJobs||{}).map(([slot,j])=>[slot,{
    number:j.number,status:j.status,startDate:j.startDate,endDate:j.endDate,startTime:j.startTime,team:j.team,teamStars:j.teamStars
   }]))
  }));
 }
 async function list(day,month){
  const rows=await records(month+'-01',month+'-31');
  if(!day.startsWith(month+'-'))rows.push(...await records(day,day));
  return rows;
 }
 async function previewCheckin(input){
  const {eligible,bangkokDay,assignedSites,makeCheckin,officeSettings}=await import('./checkin-rules.mjs?v=463');
  const user=GicAccounts.current();
  const key='gic-preview.office-zone';
  const currentOffice=()=>JSON.parse(localStorage.getItem(key)||'null');
  if(['getOffice','setOffice'].includes(input.operation)){
   const apply=()=>{
    const result=officeSettings(GicAccounts.current(),input,currentOffice());
    if(input.operation==='setOffice')localStorage.setItem(key,JSON.stringify(result));
    return result;
   };
   return navigator.locks ? navigator.locks.request(key,apply) : apply();
  }
  if(!eligible(user))throw Error('สำหรับบัญชีพนักงานสำนักงานเท่านั้น');
  const day=bangkokDay();
  const [db,records,leaves]=await Promise.all([database(),GicCloud.api('records'),GicLeave.list('mine')]);
  const state={day,officeRadius:currentOffice()?.office?.radius||null,sites:assignedSites(records.records,user,day,GicAuditPeople.fullName),
   leave:leaves.find(r=>r.start<=day&&r.end>=day)?.type||'',row:null};
  const write=input.operation==='confirm';
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('days',write?'readwrite':'readonly'),store=tx.objectStore('days');
   const req=store.get([day,user.id]);let error;
   req.onsuccess=()=>{
    try{
     state.row=req.result||null;
     if(write){
      const next=makeCheckin(user,input,{...state,office:currentOffice()?.office});
      if(next!==state.row)store.put(next);
      state.row=next;
     }
    }catch(e){error=e;tx.abort();}
   };
   tx.oncomplete=()=>resolve(state);
   tx.onabort=()=>reject(error||tx.error||Error('บันทึกเช็กอินไม่สำเร็จ'));
  });
 }
 window.gicPreviewCheckin=previewCheckin;
 window.GicTeamPresenceStore={list,save,schedule,migrate:async()=>{}};
 const note=document.createElement('small');
 note.textContent='พรีวิวเก็บสถานะเฉพาะเครื่อง · ';
 const link=document.createElement('a');
 link.href='https://gicservice.vercel.app/dashboard.html';link.textContent='เปิด Dashboard กลางของทีม';
 note.append(link);document.querySelector('#team-presence .tp-title').append(note);
})();
