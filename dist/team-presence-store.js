(()=>{
 const api=body=>GicCloud.api('team-presence',body);
 let migration;
 function legacyRows(){
  if(!window.indexedDB)return Promise.resolve([]);
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open('gic-preview.team-presence',1);
   // A new device has no history to migrate.
   open.onupgradeneeded=()=>open.result.createObjectStore('days',{keyPath:['day','id']});
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('days','readonly');
    const req=tx.objectStore('days').getAll();
    tx.oncomplete=()=>{db.close();resolve(req.result);};
    tx.onabort=()=>{db.close();reject(tx.error);};
   };
  });
 }
 async function migrate(){
  if(!migration)migration=(async()=>{
   const rows=await legacyRows();
   for(let i=0;i<rows.length;i+=100)await api({operation:'import',rows:rows.slice(i,i+100)});
  })().catch(e=>{migration=null;throw e;});
  await migration;
 }
 async function list(day,month){
  const result=await api({operation:'list',day,month});
  return result.rows;
 }
 const save=(id,day,status,expected)=>api({operation:'save',id,day,status,expected});
 window.GicTeamPresenceStore={migrate,list,listWithReset:(day,month)=>api({operation:'list',day,month}),save,schedule:async()=>(await api({operation:'schedule'})).records};
})();
