const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync('dist/accounts.js','utf8');
const key='gic-service.users.v1';
const storage=()=>{const data=new Map();return{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}};
async function start(localStorage){const ctx={localStorage,sessionStorage:storage(),crypto:webcrypto,TextEncoder,navigator:{},location:{pathname:'/'}};ctx.window=ctx;vm.runInNewContext(source,ctx);await ctx.GicAccounts.ready;return ctx.GicAccounts;}
(async()=>{
 const local=storage();let api=await start(local);
 assert.equal((await api.login('akedesign','akedesign')).role,'Manager');
 assert.equal((await api.login('admin','admin')).role,'Admin');
 assert.equal(JSON.parse(local.getItem(key)).length,2);
 await api.login('akedesign','akedesign');await api.changePassword('akedesign','changed-password');
 const before=local.getItem(key);api=await start(local);assert.equal(local.getItem(key),before);
 assert.equal((await api.login('akedesign','changed-password')).role,'Manager');
 await assert.rejects(()=>api.login('akedesign','akedesign'));
 const legacy=storage();legacy.setItem(key,JSON.stringify([{id:'existing',username:'staff',role:'Staff',avatar:'keep-me'}]));
 api=await start(legacy);assert.equal(JSON.parse(legacy.getItem(key))[0].avatar,'keep-me');assert.equal((await api.login('akedesign','akedesign')).role,'Manager');
 const existing=storage();existing.setItem(key,JSON.stringify([{id:'owner',username:'AkeDesign',role:'Manager',passwordHash:'keep-hash',salt:[1],avatar:'keep-avatar'}]));const snapshot=existing.getItem(key);await start(existing);assert.equal(existing.getItem(key),snapshot);
 console.log('Default manager: fresh login, legacy migration, no duplicate, existing data/password preserved, changed password survives reload.');
})().catch(e=>{console.error(e);process.exitCode=1});
