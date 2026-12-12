/* Central storage adapter. Local browser databases are left untouched for migration. */
(()=>{
 'use strict';
 let data={user:null,users:[],cache:{},settingsRevisions:{}};
 const KEY={'gic-service.clients.v1':'clients','gic-service.permissions.v1':'permissions','gic-service.audit-people.v1':'people','gic-service.sign-profiles.v1':'profiles','gic-service.audit-plan-notification-reads.v1':'reads'};
 let pageGeneration;
 async function api(action,body) {
  if(action==='referrals'||action==='commit'||action==='reset-jobs'||(action==='import'&&body.kind==='request')){
   body={...body,generation:pageGeneration};
  }
  let response;try{response=await fetch('/api/gic?action='+encodeURIComponent(action),{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}catch{throw Error('ติดต่อเซิร์ฟเวอร์ไม่ได้ ข้อมูลยังไม่ได้บันทึก กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่');}
  const result=await response.json().catch(()=>({error:'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง'}));
  if(!response.ok){const e=Error(result.error||'ไม่สามารถบันทึกข้อมูลได้');e.status=response.status;throw e;}return result;
 }
 async function refresh(){
  const next=await api('bootstrap');
  const permissionsChanged=data.user && (data.user.role!==next.user?.role ||
    data.settingsRevisions.permissions!==next.settingsRevisions?.permissions);
  data=next;
  if(permissionsChanged)window.dispatchEvent(new Event('gic-permissions-change'));
  pageGeneration??=data.jobGeneration??0;
  return data;
 }
 const ready=refresh().catch(e=>{if(e.status===401)return data;throw e;});
 function cacheGet(key){const k=KEY[key];if(!k)throw Error('Unknown central storage key: '+key);const value=data.cache[k];return value===undefined?null:JSON.stringify(value);}
 async function setting(key,value){const result=await api('settings',{key,data:value,expected:data.settingsRevisions[key]||0});data.settingsRevisions[key]=result.revision;await refresh();return result;}
 const uploads=new WeakMap();
 async function encode(value) {
  if(value instanceof Blob) {
   if(!uploads.has(value))uploads.set(value,(async()=>{const start=await api('file-init',{name:value.name||'document.pdf',size:value.size,type:value.type});await window.GicBlobUpload(start.pathname,value,{access:'private',handleUploadUrl:'/api/upload',multipart:value.size>4*1024*1024,contentType:value.type||'application/octet-stream'});return api('file-complete',{id:start.id});})().catch(e=>{uploads.delete(value);throw e;}));
   return uploads.get(value);
  }
  if(Array.isArray(value))return Promise.all(value.map(encode));
  if(value&&typeof value==='object'){const result={};for(const [k,v] of Object.entries(value))result[k]=await encode(v);return result;}
  return value;
 }
 // Explicit IDB-shaped adapter for existing form transactions; no native APIs are patched.
 async function database() {
  await ready;if(!data.user)throw Error('กรุณาเข้าสู่ระบบ');
  return {transaction(_store,mode='readonly'){
   let aborted=false,started=false,operations=[],requests=[],snapshot=[],running=false;
   const tx={error:null,abort(){aborted=true;tx.error||=Error('ยกเลิกการบันทึก');queueMicrotask(()=>tx.onabort?.());},objectStore(){return store;}};
   function read(id,all){const q={};requests.push({q,id,all});if(!started){started=true;setTimeout(run,0);}return q;}
   const store={get:id=>read(id,false),getAll:()=>read(null,true),put(value){if(mode!=='readwrite')throw Error('Read-only transaction');operations.push({type:'put',value,id:value.id});return {};},delete(id){operations.push({type:'delete',id});return {};},clear(){operations.push({type:'clear'});if(!started){started=true;setTimeout(run,0);}return {};}};
   async function run(){
    if(running||aborted)return;running=true;
    try {
     snapshot=(await api('records')).records;
     for(const {q,id,all} of requests){q.result=structuredClone(all?snapshot:snapshot.find(r=>String(r.id)===String(id)));q.onsuccess?.({target:q});if(aborted)return;}
     if(operations.length){
      const ops=[];for(const op of operations){const old=snapshot.find(r=>String(r.id)===String(op.id));ops.push({type:op.type,id:op.id,expected:old?old._cloudRevision:null,...(op.type==='put'?{data:await encode(op.value)}:{})});}
      const result=await api('commit',{mutationId:crypto.randomUUID(),operations:ops,referrals:tx.referrals});
      operations.forEach((op,i)=>{if(op.value&&result.saved[i]&&!result.saved[i].deleted){for(const k of Object.keys(op.value))delete op.value[k];Object.assign(op.value,result.saved[i]);}});
     }
     tx.oncomplete?.();
    }catch(e){tx.error=e;for(const {q} of requests){q.error=e;q.onerror?.({target:q});}tx.onabort?.();tx.onerror?.();}
   }
   return tx;
  }};
 }
 function fileUrl(file){return file?._gicFile?'/api/gic?action=file&id='+encodeURIComponent(file._gicFile):URL.createObjectURL(file);}
 function isFile(file){return file instanceof Blob||!!file?._gicFile;}
 async function fileBlob(file){if(file instanceof Blob)return file;const r=await fetch(fileUrl(file),{credentials:'same-origin'});if(!r.ok)throw Error('เปิดไฟล์ไม่สำเร็จ');return r.blob();}
 async function client(id,changes,expected){const old=data.cache.clients?.find(r=>r.id===id);const {saved}=await api('client',{id:id||null,expected:expected??old?._cloudRevision,data:changes});await refresh();return saved;}
 window.GicCloud={api,ready,refresh,database,cacheGet,setting,encode,fileUrl,isFile,fileBlob,client,get data(){return data;}};
})();
