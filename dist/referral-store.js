(()=>{
 const M=GicReferralModel;
 const actor=()=>GicAccounts.current();
 const allowed=()=>M.allowed(actor())&&GicPermissions.can('jobs','view');
 const canChoose=()=>M.canChoose(actor())&&GicPermissions.can('jobs','view');
 const canWrite=()=>GicPermissions.can('jobs','create')||GicPermissions.can('jobs','edit');
 const visible=(r,j)=>GicPermissions.can('jobs','view',r,j);
 function stage(tx,records,ops,done,fail,namesOnly=true){
  const store=tx.objectStore('referrals'),q=store.get('ledger');
  q.onsuccess=()=>{
   try{
    const u=actor();
    if(!(namesOnly?canChoose():allowed()))throw Error('ไม่มีสิทธิ์ดูข้อมูลผู้แนะนำ');
    if(namesOnly&&ops.length&&!canWrite())throw Error('ไม่มีสิทธิ์แก้ไขผู้แนะนำ');
    const list=M.jobs(records,visible),state=q.result||M.empty();
    const next=ops.length?M.apply(state,u,list,ops,undefined,namesOnly):state;
    if(ops.length)store.put(next);
    done(M.view(next,u,list,namesOnly));
   }catch(e){fail(e);tx.abort()}
  };
 }
 async function load(ops=[],namesOnly=false){
  if(!(namesOnly?canChoose():allowed()))throw Error('ไม่มีสิทธิ์ดูข้อมูลผู้แนะนำ');
  if(namesOnly&&ops.some(op=>op.action!=='add'))throw Error('กรุณาบันทึกชื่อพร้อมกับงาน');
  if(!GicCloud.preview)return GicCloud.api('referrals',{ops,scope:namesOnly?'names':'registry'});
  const db=await GicCloud.database();
  return new Promise((resolve,reject)=>{
   let error,out;
   const tx=db.transaction(['requests','referrals'],ops.length?'readwrite':'readonly');
   const q=tx.objectStore('requests').getAll();
   q.onsuccess=()=>stage(tx,q.result,ops,data=>out=data,e=>error=e,namesOnly);
   tx.oncomplete=()=>resolve(out);
   tx.onabort=()=>reject(error||tx.error||Error('บันทึกข้อมูลไม่สำเร็จ'));
  });
 }
 window.GicReferralStore={allowed,canChoose,canWrite,stage,load,choices:ops=>load(ops,true)};
})();
