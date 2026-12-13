(()=>{
 const C=GicCloud;
 const ready=C.ready;
 const current=()=>C.data.user;
 const all=()=>C.data.users;
 async function mutation(operation,fields){await C.api('user',{operation,...fields});if(operation==='password'){location.replace('index.html');return;}await C.refresh();window.dispatchEvent(new Event('gic-account-ready'));}
 async function login(username,password){const result=await C.api('login',{username,password});await C.refresh();return result.user;}
 async function logout(){await C.api('logout',{});}
 function list(){if(!['Manager','Admin'].includes(current()?.role))throw Error('ไม่มีสิทธิ์จัดการผู้ใช้');return structuredClone(all());}
 function officeContacts(){return all().filter(u=>['Manager','Admin','Staff'].includes(u.role)&&!['admin','akedesign'].includes(u.username)).map(u=>({id:u.id,name:u.auditName||u.username}));}
 function auditContacts(){return all().filter(u=>u.auditName).map(u=>({id:u.id,name:u.auditName,email:u.email||'',avatar:u.avatar||null}));}
 function presenceRoster(){
  window.GicPermissions.assert('teamPresence','view');
  return all().filter(u=>['Staff','Admin','Auditor'].includes(u.role)).map(({id,username,auditName,avatar})=>({id,username,auditName,avatar}));
 }
 function correctionRecipientId(name){
  const matches=all().filter(u=>name==='pla'?u.username.toLowerCase()==='pla':GicSigningIdentity.name(u)===name);
  return matches.length===1?matches[0].id:null;
 }
 window.GicAccounts={puiReviewerId:()=>all().find(u=>u.username?.toLowerCase()==="pui")?.id||null,presenceRoster,correctionRecipientId,ready,current,login,logout,list,officeContacts,auditContacts,names:()=>all().map(u=>u.username),
  async create(username,password,role,avatar,email,auditName){
   await mutation('create',{username,password,role,avatar,email,auditName});
   return {username,role};
  },
  edit:(id,fields)=>mutation('edit',{id,...fields}),remove:id=>mutation('remove',{id}),setAvatar:(id,avatar)=>mutation('avatar',{id,avatar}),
  changePassword:(oldPassword,password)=>mutation('password',{id:current()?.id,oldPassword,password}),reset:async()=>{throw Error('ไม่สามารถล้างบัญชีกลางจากเมนูนี้');}
 };
})();
