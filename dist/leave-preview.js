// Browser-only storage for the isolated demo. The hosted company app uses the authenticated API.
(()=>{
 const rules=import('./leave-rules.mjs');
 let connection;
 function open(){
  if(!connection)connection=new Promise((resolve,reject)=>{
   const req=indexedDB.open('gic-preview.leave',2);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('employees'))req.result.createObjectStore('employees',{keyPath:'id'});req.result.createObjectStore('activity',{keyPath:'eventId'});};
   req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null;};resolve(req.result);};
   req.onerror=()=>{connection=null;reject(req.error);};
  });
  return connection;
 }
 window.gicPreviewLeave=async input=>{
  const who=GicAccounts.current();
  if(!['Manager','Admin','Staff'].includes(who?.role))throw Error('สำหรับพนักงานภายในเท่านั้น');
  const [db,{changeLeave}]=await Promise.all([open(),rules]);
  if(input.operation==='workHistory'){
   if(who.role!=='Manager')throw Error('เฉพาะ Manager เท่านั้น');
   return new Promise((resolve,reject)=>{const r=db.transaction('activity').objectStore('activity').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  }
  const read=input.operation==='list',presence=read&&input.scope==='presence',team=presence||(read&&input.scope==='team');
  if(presence)GicPermissions.assert('teamPresence','view');
  if(team&&!presence&&!GicPermissions.can('jobs')&&who.role!=='Manager')throw Error('ไม่มีสิทธิ์ดูปฏิทินทีม');
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(read?'employees':['employees','activity'],read?'readonly':'readwrite'),store=tx.objectStore('employees');
   const req=team?store.getAll():store.get(who.id);
   let result,error;
   req.onsuccess=()=>{
    try{
     if(read){
      const entries=team?req.result:[req.result].filter(Boolean);
      result={rows:entries.flatMap(user=>user.rows.map(({note,...row})=>({...row,userId:user.id,username:user.username,auditName:user.auditName,...(team?{}:{note})})))};
     }else{
      const rows=changeLeave(req.result?.rows||[],input);
      tx.objectStore('activity').add({eventId:crypto.randomUUID(),at:new Date().toISOString(),actor:who.id,name:who.username,label:input.operation==='cancel'?'ยกเลิกวันลา':'บันทึกวันลา',ref:input.start||''});
      store.put({id:who.id,username:who.username,auditName:who.auditName||'',rows});
      result={ok:true};
     }
    }catch(e){error=e;tx.abort();}
   };
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(error||tx.error||Error('บันทึกข้อมูลไม่สำเร็จ'));
  });
 };
})();
