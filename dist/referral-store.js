(()=>{
 const M=GicReferralModel;
 const actor=()=>GicAccounts.current();
 const allowed=()=>M.allowed(actor())&&GicPermissions.can('jobs','view');
 const visible=(r,j)=>GicPermissions.can('jobs','view',r,j);
 function stage(tx,records,ops,done,fail){
  const store=tx.objectStore('referrals'),q=store.get('ledger');
  q.onsuccess=()=>{
   try{
    const u=actor();M.guard(u);
    if(!allowed())throw Error('ไม่มีสิทธิ์ดูงาน');
    const list=M.jobs(records,visible),state=q.result||M.empty();
    if(!ops.length)return done(M.view(state,u,list));
    const next=M.apply(state,u,list,ops);
    store.put(next);done(M.view(next,u,list));
   }catch(e){fail(e);tx.abort()}
  };
 }
 async function load(ops=[]){
  M.guard(actor());
  if(!allowed())throw Error('ไม่มีสิทธิ์ดูงาน');
  if(!GicCloud.preview)return GicCloud.api('referrals',{ops});
  const db=await GicCloud.database();
  return new Promise((resolve,reject)=>{
   let error,out;
   const tx=db.transaction(['requests','referrals'],ops.length?'readwrite':'readonly');
   const q=tx.objectStore('requests').getAll();
   q.onsuccess=()=>stage(tx,q.result,ops,data=>out=data,e=>error=e);
   tx.oncomplete=()=>resolve(out);
   tx.onabort=()=>reject(error||tx.error||Error('บันทึกข้อมูลไม่สำเร็จ'));
  });
 }
 window.GicReferralStore={allowed,stage,load};
})();
