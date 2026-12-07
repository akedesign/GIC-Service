// Isolated Site preview adapter. Use the existing authenticated API for the company deployment.
(() => {
  const manager=()=>{if(GicAccounts.current()?.role!=='Manager') throw Error('เฉพาะ Manager เท่านั้น');};
  const model=window.GicKpiModel;
  function write(tx,before,after) {
    const actor=GicAccounts.current();
    if(!actor) throw Error('กรุณาเข้าสู่ระบบ');
    const store=tx.objectStore('workHistory');
    for(const event of model.historical(before?[before]:[])){
      const id=JSON.stringify([event.job,event.at,event.actor,event.phase,event.kind,event.label]);
      store.put({...event,id,legacy:true});
    }
    const at=new Date().toISOString();
    for(const event of model.journal(before,after,actor,at))store.add({...event,id:crypto.randomUUID()});
  }
  const all=store=>new Promise((resolve,reject)=>{const q=store.getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
  async function load() {
    manager();
    const db=await GicCloud.database(), tx=db.transaction(['workHistory','workPlans','requests']);
    const [archive,plans,records]=await Promise.all(['workHistory','workPlans','requests'].map(k=>all(tx.objectStore(k))));
    manager();
    const current=archive.filter(e=>!e.legacy);
    const events=model.mergeHistory(current,[...archive.filter(e=>e.legacy),...model.historical(records)]);
    const clients=GicCloud.data.cache.clients.flatMap(c=>(c.history||[]).filter(e=>e.actor?.id && e.occurredAt).map(e=>({at:e.occurredAt,actor:e.actor.id,name:e.actor.username,ref:c.id,label:'ทะเบียนลูกค้า · '+(e.statusLabel||'สร้างรายการ')})));
    const [presence,leave]=await Promise.all([GicTeamPresenceStore.workHistory(),GicCloud.api('leave',{operation:'workHistory'})]);
    manager();
    return {source:'preview',people:GicAccounts.list().map(({id,username})=>({id,username})),jobs:model.jobs(records),plans,events:[...events,...clients,...GicCloud.data.cache.clients.flatMap(c=>c.workActivity||[]),...presence,...leave]};
  }
  async function assign(input) {
    manager();
    const db=await GicCloud.database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['workPlans','requests'],'readwrite'),q=tx.objectStore('requests').getAll();let failure;
      q.onsuccess=()=>{try{
        manager();const created=new Date().toISOString(), plan=model.validatePlan(input,GicAccounts.list(),model.jobs(q.result),model.day(created));
        tx.objectStore('workPlans').add({...plan,created,by:GicAccounts.current().id});
      }catch(e){failure=e;tx.abort();}};
      tx.oncomplete=resolve;tx.onabort=()=>reject(failure||Error('ขั้นตอนนี้มีแผนอยู่แล้ว หรือบันทึกไม่สำเร็จ'));
    });
  }
  async function attendance(year){
    manager();
    const leaves=await GicLeave.list('presence');
    const today=model.day(new Date().toISOString());
    const rows=(await Promise.all(Array.from({length:12},(_,i)=>{
      const month=year+'-'+String(i+1).padStart(2,'0');
      return GicTeamPresenceStore.list(month+'-01',month);
    }))).flat().filter(r=>r.day<=today && ['office','field'].includes(r.status)).map(r=>({id:r.id,day:r.day,status:r.status}));
    manager();return {rows,leaves:leaves.map(r=>({id:r.userId,start:r.start,end:r.end}))};
  }
  window.GicKpiPreview={write,load,assign,attendance};
})();
