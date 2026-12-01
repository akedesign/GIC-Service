const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('dist/requests.js','utf8');
const clients=[{id:'1',company:'New'},{id:'2',company:'Draft'},{id:'3',company:'Sent'},{id:'4',company:'Done'},{id:'5',company:'Rejected'},{id:'6',company:'Removed'}];
const context={readClients:()=>clients,window:{},GicAuditSearch:require('../dist/audit-search.js')};vm.createContext(context);
for(const name of ['isDraftRequest','searchEntries','requestMatches'])vm.runInContext(source.split('\n').find(l=>l.startsWith('function '+name+'(')),context);
const records=[{id:'100',clientId:'2'},{id:'101',clientId:'3',workflowStatus:'submitted'},{id:'102',clientId:'4',requestStageCompletedAt:'today'},{id:'103',clientId:'5',workflowStatus:'rejected'},{id:'104',clientId:'6',workflowStatus:'removed'}];
const entries=context.searchEntries(records);
assert.deepEqual(Array.from(entries,r=>r.id||'client:'+r.clientId),['client:1','100']);
assert.equal(entries[1].company,'Draft');
assert.equal(entries.some(r=>context.requestMatches(r,'101')),false);
assert.equal(context.requestMatches(entries[1],'draft'),true);
assert.equal(context.isDraftRequest({submittedAt:'today'}),false);
assert.equal(context.isDraftRequest({auditJobs:{one:{status:'confirmed'}}}),false);
assert.equal(context.isDraftRequest({workflowStatus:'draft'}),true);
assert.equal(records.length,5); // Filtering must preserve submitted records.
// Check the actual transactional save path refuses a second send, before put().
let writes=0;
context.recordId='101';context.attachments=[];
context.db=async()=>({transaction:()=>{const tx={abort(){}};tx.objectStore=()=>({getAll(){const q={result:records};queueMicrotask(()=>q.onsuccess());return q;},put(){writes++;queueMicrotask(()=>tx.oncomplete());}});return tx;}});
vm.runInContext(source.split('\n').find(l=>l.startsWith('async function persist(')),context);
(async()=>{await assert.rejects(context.persist({workflowStatus:'submitted'}),/ไม่สามารถส่งซ้ำ/);assert.equal(writes,0);console.log('Passed: draft-only search, used clients excluded, historical statuses, search matching, data preservation, duplicate submission guard.');})().catch(e=>{console.error(e);process.exitCode=1;});

vm.runInContext(source.split('\n').find(l=>l.startsWith('function nextId(')),context);assert.equal(context.nextId([{id:'270001'},{id:'impartiality-meeting:test',kind:'impartiality-meeting'}]),'270002');
