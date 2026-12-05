(()=>{
const KEY='gic-service.users.v1',SESSION='gic-service.session.v1',roles=['Admin','Staff','Manager','Freelance'];const enc=new TextEncoder();
function read(){const rows=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(rows))throw Error('อ่านบัญชีผู้ใช้ไม่สำเร็จ');return rows;}
const normalize=s=>s.trim().toLowerCase();
function current(){const id=sessionStorage.getItem(SESSION);return read().find(u=>u.id===id)||null;}
async function hash(password,salt){const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(salt),iterations:210000},key,256);return Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');}
async function make(username,password,role){const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)));return{id:crypto.randomUUID(),username,role,salt,passwordHash:await hash(password,salt),createdAt:new Date().toISOString()};}
async function locked(action){return navigator.locks?navigator.locks.request('gic-user-accounts',action):action();}
async function seed(){await locked(async()=>{
 const rows=read();let changed=false;
 if(!rows.length){rows.push(await make('admin','admin','Admin'));changed=true;}
 // Add the requested default manager only when absent. Never reset an existing account.
 if(!rows.some(u=>normalize(u.username)==='akedesign')){rows.push(await make('akedesign','akedesign','Manager'));changed=true;}
 if(changed)localStorage.setItem(KEY,JSON.stringify(rows));
});}
const ready=seed();
function assertUserAccess(action,target,newRole){const a=current();if(!a||!['Manager','Admin'].includes(a.role))throw Error('ไม่มีสิทธิ์จัดการผู้ใช้งาน');window.GicPermissions?.assert('users',action);if(a.role==='Admin'&&action!=='create'&&((target&&!['Staff','Freelance'].includes(target.role))||(newRole&&!['Staff','Freelance'].includes(newRole))))throw Error('เฉพาะ Manager เท่านั้นที่จัดการบัญชี Manager / Admin หรือเปลี่ยนเป็นสิทธิ์เหล่านี้ได้');}
async function create(username,password,role,avatar=null,email="",auditName=""){await ready;username=username.trim();assertUserAccess('create',null,role);if(!/^[A-Za-z0-9._-]{2,50}$/.test(username))throw Error('Username ใช้ภาษาอังกฤษ ตัวเลข . _ - จำนวน 2–50 ตัว');if(password.length<6||password.length>128)throw Error('Password ต้องมี 6–128 ตัวอักษร');if(!roles.includes(role))throw Error('กรุณาเลือกสิทธิ์ที่ถูกต้อง');return locked(async()=>{assertUserAccess('create',null,role);const rows=read();if(rows.some(u=>normalize(u.username)===normalize(username)))throw Error('Username นี้มีอยู่แล้ว');const record=await make(username,password,role);record.avatar=validAvatar(avatar);record.email=validEmail(email);record.auditName=String(auditName||"").trim();if(record.auditName&&rows.some(x=>x.auditName===record.auditName))throw Error("ชื่อนี้ผูกกับผู้ใช้อื่นแล้ว");localStorage.setItem(KEY,JSON.stringify([...rows,record]));return{username:record.username,role:record.role};});}
async function login(username,password){await ready;const u=read().find(u=>normalize(u.username)===normalize(username));if(!u||await hash(password,u.salt)!==u.passwordHash)throw Error('Username หรือ Password ไม่ถูกต้อง');sessionStorage.setItem(SESSION,u.id);localStorage.removeItem('gic-service.demo-user.v1');return{username:u.username,role:u.role};}
function logout(){sessionStorage.removeItem(SESSION);localStorage.removeItem('gic-service.demo-user.v1');}
async function reset(){await ready;throw Error('ใช้เมนู Reset งานใน Setting โดย Manager บัญชีผู้ใช้จะไม่ถูกล้าง');}
function list(){assertUserAccess('view');return read().map(({id,username,role,createdAt,avatar,email,auditName})=>({id,username,role,createdAt,avatar,email,auditName}));}
function validEmail(value){const email=String(value||'').trim();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('กรุณากรอก Email ให้ถูกต้อง');if(email.length>254)throw Error('Email ยาวเกินไป');return email;}
function presenceRoster(){
 window.GicPermissions.assert('teamPresence','view');
 return read().filter(p=>['Staff','Admin'].includes(p.role)).map(({id,username,auditName,avatar})=>({id,username,auditName,avatar}));
}
function officeContacts(){if(!current())return [];return read().filter(u=>['Manager','Admin','Staff'].includes(u.role)&&!['admin','akedesign'].includes(normalize(u.username))).map(u=>({id:u.id,name:String(u.auditName||u.username||'').trim()})).filter(u=>u.name);}
function auditContacts(){if(!current())return [];return read().filter(u=>u.auditName).map(u=>({id:u.id,name:u.auditName,email:u.email||'',avatar:u.avatar||null}));}
function validAvatar(value){if(value==null)return null;if(typeof value!=='string'||value.length>700000||!/^data:image\/(png|jpeg|webp);base64,/.test(value))throw Error('รูปโปรไฟล์ไม่ถูกต้อง');return value;}
async function setAvatar(id,avatar){await ready;return locked(async()=>{const actor=current();if(!actor)throw Error('ไม่มีสิทธิ์แก้ไขรูปโปรไฟล์');const rows=read(),u=rows.find(u=>u.id===id);if(!u)throw Error('ไม่พบผู้ใช้งาน');if(actor.id!==id)assertUserAccess('edit',u);u.avatar=validAvatar(avatar);localStorage.setItem(KEY,JSON.stringify(rows));});}
async function edit(id,{username,role,password='',email='',auditName}){await ready;return locked(async()=>{assertUserAccess('edit');const rows=read(),u=rows.find(u=>u.id===id);if(!u)throw Error('ไม่พบผู้ใช้งาน');assertUserAccess('edit',u,role);if(u.role==='Manager'&&role!=='Manager'&&rows.filter(x=>x.role==='Manager').length===1)throw Error('ต้องมี Manager อย่างน้อย 1 คน');username=username.trim();if(!/^[A-Za-z0-9._-]{2,50}$/.test(username))throw Error('Username ใช้ภาษาอังกฤษ ตัวเลข . _ - จำนวน 2–50 ตัว');if(rows.some(x=>x.id!==id&&normalize(x.username)===normalize(username)))throw Error('Username นี้มีอยู่แล้ว');if(!roles.includes(role))throw Error('กรุณาเลือกสิทธิ์ที่ถูกต้อง');if(u.role==='Admin'&&role!=='Admin'&&rows.filter(x=>x.role==='Admin').length===1)throw Error('ต้องมี Admin อย่างน้อย 1 คน');if(password){if(password.length<6||password.length>128)throw Error('Password ต้องมี 6–128 ตัวอักษร');const credentials=await make(username,password,role);u.salt=credentials.salt;u.passwordHash=credentials.passwordHash;}email=validEmail(email);auditName=String(auditName===undefined?(u.auditName||""):(auditName||"")).trim();if(auditName&&rows.some(x=>x.id!==id&&x.auditName===auditName))throw Error("ชื่อนี้ผูกกับผู้ใช้อื่นแล้ว");Object.assign(u,{username,role,email,auditName,updatedAt:new Date().toISOString()});localStorage.setItem(KEY,JSON.stringify(rows));});}
async function remove(id){await ready;return locked(async()=>{const actor=current();assertUserAccess('edit');if(actor.id===id)throw Error('ไม่สามารถลบบัญชีที่กำลังใช้งานได้');const rows=read(),u=rows.find(u=>u.id===id);if(!u)throw Error('ไม่พบผู้ใช้งาน');assertUserAccess('edit',u);if(u.role==='Manager'&&rows.filter(x=>x.role==='Manager').length===1)throw Error('ต้องมี Manager อย่างน้อย 1 คน');if(u.role==='Admin'&&rows.filter(x=>x.role==='Admin').length===1)throw Error('ต้องมี Admin อย่างน้อย 1 คน');localStorage.setItem(KEY,JSON.stringify(rows.filter(x=>x.id!==id)));});}
async function changePassword(oldPassword,newPassword){await ready;const id=current()?.id;if(!id)throw Error('กรุณาเข้าสู่ระบบใหม่');if(newPassword.length<6||newPassword.length>128)throw Error('รหัสผ่านใหม่ต้องมี 6–128 ตัวอักษร');return locked(async()=>{const u=current();if(!u||u.id!==id)throw Error('บัญชีที่เข้าสู่ระบบเปลี่ยนไป กรุณาลองใหม่');if(await hash(oldPassword,u.salt)!==u.passwordHash)throw Error('รหัสผ่านปัจจุบันไม่ถูกต้อง');if(oldPassword===newPassword)throw Error('กรุณาใช้รหัสผ่านใหม่ที่ต่างจากเดิม');const credentials=await make(u.username,newPassword,u.role),rows=read(),index=rows.findIndex(x=>x.id===id);rows[index]={...rows[index],salt:credentials.salt,passwordHash:credentials.passwordHash,updatedAt:new Date().toISOString()};localStorage.setItem(KEY,JSON.stringify(rows));});}
function correctionRecipientId(name){
 if(!current())return null;
 const match=read().filter(u=>name==='pla'?normalize(u.username)==='pla':GicSigningIdentity.name(u)===name);
 return match.length===1?match[0].id:null;
}
function names(){return read().map(u=>u.username==='admin'?'Admin':u.username);}
window.GicAccounts={presenceRoster,correctionRecipientId,officeContacts,auditContacts,ready,current,create,login,logout,reset,list,names,setAvatar,edit,remove,changePassword};
if(!location.pathname.endsWith('index.html')&&location.pathname!=='/'){
 document.documentElement.classList.add('checking-session');ready.then(()=>{if(!current()){location.replace('index.html');return;}document.documentElement.classList.remove('checking-session');window.dispatchEvent(new Event('gic-account-ready'));}).catch(()=>{location.replace('index.html');});
}
})();
