(()=>{
 if(GicAccounts.current()?.role!=='Manager')return;
 const host=document.getElementById('settings-content');if(!host)return;
 const card=document.createElement('section');card.className='client-panel';
 card.innerHTML='<h2>ย้ายข้อมูลเดิมเข้าฐานข้อมูลกลาง</h2><p>ข้อมูลเดิมในเครื่องยังอยู่ครบ ระบบจะไม่นำเข้าหรือเขียนทับเอง บัญชีผู้ใช้ให้สร้างใน User Management ก่อนนำเข้า เพื่อจับคู่ผู้รับผิดชอบงาน</p><button type="button" data-export>สำรองข้อมูลเดิมจากเครื่องนี้</button> <button type="button" data-import>นำเข้าไฟล์สำรอง</button><input type="file" accept="application/json,.json" hidden><p role="status"></p>';
 host.prepend(card);const status=card.querySelector('[role=status]'),input=card.querySelector('input');
 async function pack(value){if(value instanceof Blob){const bytes=new Uint8Array(await value.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return {_legacyFile:btoa(binary),name:value.name||'document.pdf',type:value.type,lastModified:value.lastModified};}if(Array.isArray(value))return Promise.all(value.map(pack));if(value&&typeof value==='object'){const out={};for(const [k,v]of Object.entries(value))out[k]=await pack(v);return out;}return value;}
 function unpack(value){if(value?._legacyFile){const bytes=Uint8Array.from(atob(value._legacyFile),c=>c.charCodeAt(0));return new File([bytes],value.name,{type:value.type,lastModified:value.lastModified});}if(Array.isArray(value))return value.map(unpack);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,unpack(v)]));return value;}
 async function legacy(){const databases=await indexedDB.databases();if(!databases.some(d=>d.name==='gic-service.applications'))return [];return new Promise((resolve,reject)=>{const q=indexedDB.open('gic-service.applications',1);q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result;const read=db.transaction('requests').objectStore('requests').getAll();read.onsuccess=()=>{db.close();resolve(read.result);};read.onerror=()=>{db.close();reject(read.error);};};});}
 card.querySelector('[data-export]').onclick=async()=>{try{status.textContent='กำลังสำรองข้อมูลเดิม…';const clients=JSON.parse(localStorage.getItem('gic-service.clients.v1')||'[]'),records=await legacy(),users=JSON.parse(localStorage.getItem('gic-service.users.v1')||'[]').map(({id,username})=>({id,username}));if(!clients.length&&!records.length)throw Error('เครื่องนี้บนเว็บไซต์นี้ไม่มีข้อมูลเดิม ข้อมูลอาจอยู่บนเว็บไซต์ทดสอบเดิมหรืออีกเครื่อง');const backup=await pack({format:'gic-local-export-v1',exportedAt:new Date().toISOString(),clients,records,users});const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='gic-data-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='สำรองลูกค้า '+clients.length+' ราย / คำขอและทะเบียน '+records.length+' รายการแล้ว ข้อมูลเดิมยังอยู่ครบ';}catch(e){status.textContent=e.message;}};
 card.querySelector('[data-import]').onclick=()=>input.click();
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  try{
   const text=await file.text(),backup=JSON.parse(text);
   if(backup.format!=='gic-local-export-v1'||!Array.isArray(backup.clients)||!Array.isArray(backup.records))throw Error('รูปแบบไฟล์สำรองไม่ถูกต้อง');
   const sourceHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
   await GicCloud.refresh();const existing=[...GicCloud.data.cache.clients,...(await GicCloud.api('records')).records];
   const collisions=[...backup.clients,...backup.records].filter(x=>existing.some(e=>e.id===x.id&&e._importSourceHash!==sourceHash&&((!!e.company)===(!!x.company))));
   // Server checks type + number again, under the write lock.
   if(!confirm('นำเข้าลูกค้า '+backup.clients.length+' ราย และคำขอ/ทะเบียน '+backup.records.length+' รายการ? ระบบจะเก็บวันเวลาเดิมและไม่เขียนทับเลขที่มีอยู่แล้ว'))return;
   let count=0;for(const [kind,items] of [['client',backup.clients],['request',backup.records]])for(const item of items){status.textContent='กำลังนำเข้า '+(++count)+' / '+(backup.clients.length+backup.records.length)+' — '+item.id;const data=await GicCloud.encode(unpack(item));await GicCloud.api('import',{kind,data,sourceHash,users:backup.users||[]});}
   await GicCloud.refresh();status.textContent='นำเข้าสำเร็จ '+count+' รายการ ข้อมูลพร้อมเปิดจากเครื่องอื่น';window.GicSigning?.signal();
  }catch(e){status.textContent='นำเข้าหยุด: '+e.message+' รายการที่นำเข้าสำเร็จยังอยู่ สามารถเลือกไฟล์เดิมเพื่อนำเข้าต่อได้';}finally{input.value='';}
 };
})();
