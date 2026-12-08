// Restore into a fresh disposable database and read every table back.
export async function trialRestore(data,files){
  const name='gic-restore-test-'+crypto.randomUUID();
  const rows={...Object.fromEntries(Object.entries(data).filter(([,v])=>Array.isArray(v))),documents:files};
  const db=await new Promise((resolve,reject)=>{
    const q=indexedDB.open(name,1);
    q.onupgradeneeded=()=>{for(const table of Object.keys(rows))q.result.createObjectStore(table,{autoIncrement:true});};
    q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  });
  try{
    const tables=Object.keys(rows);
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(tables,'readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      for(const [table,items] of Object.entries(rows))for(const item of items)tx.objectStore(table).add(item);
    });
    await new Promise((resolve,reject)=>{
      const tx=db.transaction(tables);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('จำนวนรายการที่กู้คืนไม่ตรง'));
      for(const t of tables){const q=tx.objectStore(t).count();q.onsuccess=()=>{if(q.result!==rows[t].length)tx.abort();};}
    });
  }finally{
    db.close();
    await new Promise((resolve,reject)=>{const q=indexedDB.deleteDatabase(name);q.onsuccess=resolve;q.onerror=()=>reject(q.error);});
  }
}
