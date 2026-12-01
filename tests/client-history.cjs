const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const c={window:{},crypto:webcrypto};vm.createContext(c);vm.runInContext(fs.readFileSync('dist/client-history.js','utf8'),c);const H=c.window.GicClientHistory;
const user={id:'manager1',username:'akedesign',role:'Manager',passwordHash:'secret'},t='2026-11-30T03:00:00.000Z';
const row={id:'270001',company:'บริษัท ทดสอบ',address:'Bangkok',status:'active',createdAt:t};
let r=H.initialize(row,user,t);assert.equal(r.history[0].eventType,'client.created');assert.equal(r.history[0].status,'active');assert.equal(r.history[0].occurredAt,t);assert.equal(r.history[0].actor.username,'akedesign');assert(!JSON.stringify(r).includes('secret'));
for(const [status,jobCancelled,expected] of [['cancelled',false,'cancelled'],['cancelled',true,'cancel-job'],['active',false,'active']]){const previous=H.status(r),old=JSON.stringify(r);const next=H.update(r,{status,jobCancelled},user,t);assert.equal(JSON.stringify(r),old);assert.equal(next.history.at(-1).previousStatus,previous);assert.equal(next.history.at(-1).status,expected);r=next;}
assert.equal(r.history.length,4);assert.equal(new Set(r.history.map(e=>e.eventId)).size,4);
assert.equal(H.update(r,{status:'active',jobCancelled:false},user,t).history.length,4);
assert.equal(H.update(r,{company:'ชื่อใหม่'},user,t).history.length,4);assert.equal(r.history[0].companyName,row.company);
let legacy=H.migrate({...row,status:'cancelled',jobCancelled:true},t);assert.equal(legacy.history[0].status,null);assert.equal(legacy.history[0].source,'legacy-created-at');assert.equal(legacy.history[1].eventType,'client.status_snapshot');assert.equal(legacy.history[1].status,'cancel-job');assert.equal(H.migrate(legacy,t),legacy);
assert.equal(H.migrate({...row,createdAt:null},t).history.length,1);assert.throws(()=>H.migrate({...row,history:{}},t));
// Customer edits pass the original open-form revision to central storage.
let saved, fail=false;
const dashboard=fs.readFileSync('dist/dashboard.js','utf8');
Object.assign(c,{editingClientId:row.id,editingClientRevision:3,GicCloud:{client:async(id,changes,expected)=>{if(fail)throw Error('conflict');saved={id,changes,expected};return saved;}}});
vm.runInContext(dashboard.slice(dashboard.indexOf('async function updateClient('),dashboard.indexOf("document.getElementById('client-rows').addEventListener")),c);
(async()=>{await c.updateClient(row.id,{status:'cancelled'});assert.equal(saved.expected,3);assert.equal(saved.changes.status,'cancelled');fail=true;await assert.rejects(()=>c.updateClient(row.id,{status:'active'}),/conflict/);console.log('Customer history and original form revision checks passed.');})();
