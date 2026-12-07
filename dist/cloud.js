/* Isolated Site preview: browser-only records; no production API calls. */
(()=>{
 const keys={permissions:'gic-service.permissions.v1',people:'gic-service.audit-people.v1'};
 const read=k=>JSON.parse(localStorage.getItem(k)||'null');
 const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
 let dbPromise;
 function database(){return dbPromise||=new Promise((resolve,reject)=>{const q=indexedDB.open('gic-preview.requests',2);q.onupgradeneeded=()=>{for(const name of ['requests','workHistory','workPlans'])if(!q.result.objectStoreNames.contains(name))q.result.createObjectStore(name,{keyPath:'id'});};q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();dbPromise=null;};resolve(q.result);};q.onerror=()=>reject(q.error);});}
 async function client(id,changes,expected){const rows=read('gic-service.clients.v1')||[],before=rows.find(x=>x.id===id);if(id&&!before)throw Error('ไม่พบลูกค้า');if(before&&expected!==undefined&&before._cloudRevision!==expected)throw Error('ข้อมูลถูกแก้จากหน้าอื่น กรุณาเปิดใหม่');const who=GicAccounts.current(),now=new Date().toISOString();GicPermissions.assert('clients',before?'edit':'create');let next;if(before){next=GicClientHistory.update(before,changes,who,now);}else{const n=rows.reduce((n,r)=>Math.max(n,Number(r.id.slice(2))),0)+1;next=GicClientHistory.initialize({...changes,id:'27'+String(n).padStart(4,'0'),status:'pending',jobCancelled:false,createdAt:now,createdById:who.id},who,now);}if(before && (before.history?.length||0)===(next.history?.length||0)){
    next.workActivity=[...(before.workActivity||[]),{at:now,actor:who.id,name:who.username,ref:next.id,label:'แก้ไขข้อมูลลูกค้า'}];
  }next._cloudRevision=(before?._cloudRevision||0)+1;write('gic-service.clients.v1',before?rows.map(r=>r.id===id?next:r):[...rows,next]);return next;}
 async function setting(key,value){if(key.startsWith('profile:')){
  const actor=GicAccounts.current(),targetId=key.slice('profile:'.length);
  if(!actor||(!targetId)||(actor.id!==targetId&&actor.role!=='Manager'))throw Error('ไม่มีสิทธิ์แก้ไขลายเซ็นของบัญชีนี้');
  if(actor.id!==targetId&&!GicAccounts.list().some(u=>u.id===targetId))throw Error('ไม่พบบัญชีผู้ใช้งานที่เลือก');
  const profiles=read('gic-service.sign-profiles.v1')||{};
  profiles['account:'+targetId]=value;
  write('gic-service.sign-profiles.v1',profiles);
 }else if(keys[key])write(keys[key],value);else throw Error('ไม่รองรับการตั้งค่านี้ในพรีวิว');return {revision:1};}
 async function api(action,body){if(action==='leave'){await import('./leave-preview.js?v=501');return window.gicPreviewLeave(body);}if(action==='records'){const db=await database();return new Promise((resolve,reject)=>{const q=db.transaction('requests').objectStore('requests').getAll();q.onsuccess=()=>resolve({records:q.result});q.onerror=()=>reject(q.error);});}if(action==='read'){const key='gic-service.audit-plan-notification-reads.v1',reads=read(key)||{},id=GicAccounts.current().id;reads[id]||={};reads[id][body.id]=true;write(key,reads);return {ok:true};}throw Error('การนำเข้าข้อมูลจริงไม่เปิดใน Site พรีวิว');}
 window.GicCloud={ready:Promise.resolve(),refresh:async()=>{},database,client,setting,api,cacheGet:key=>localStorage.getItem(key),encode:async v=>v,fileUrl:f=>URL.createObjectURL(f),isFile:f=>f instanceof Blob,fileBlob:async f=>f,get data(){return {user:GicAccounts.current(),cache:{clients:read('gic-service.clients.v1')||[]}};}};
})();
