const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={addEventListener(){}},ctx={window,document:{getElementById(){return {}}},MutationObserver:class{observe(){}},GicAuditPlan:{automatic(){return {company:'ลูกค้า',start:'01/12/2569'}}},Intl,Date};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/audit-impartiality.js','utf8'),ctx);
const api=window.GicAuditImpartiality,job={team:{'Lead Auditor':'ผู้ตรวจ ก',Auditor1:'ผู้ตรวจ ข'},confirmedAt:'2026-11-24T18:30:00Z',startDate:'2026-12-01'};
const fields=api.defaults({},job);
for(const p of api.participants(job))for(const suffix of ['signedDate','witness1Date','witness2Date'])assert.equal(fields[p.key+'_'+suffix],'25/11/2569');
assert.equal(api.defaults({},{...job,confirmedAt:null})['Lead Auditor_signedDate'],'');
const expected={job:api.fingerprint({...job,status:'confirmed',number:'1'}),document:'{}'},record={auditJobs:{1:{...job,status:'confirmed',number:'1'}}};
const saved=api.saveToRecord(record,1,'1',expected,{fields:{...fields,'Lead Auditor_witness1Name':'พนักงาน ก','Lead Auditor_witness2Name':'พนักงาน ข'}},'now');
assert.equal(saved.auditJobs[1].auditImpartiality.fields['Lead Auditor_witness2Name'],'พนักงาน ข');
console.log('PASS: confirmation date in Bangkok for all signatures; missing date stays blank; witness names persist');

assert.equal(api.witnessNames.length,9);assert(Object.isFrozen(api.witnessNames));assert(api.witnessNames.includes('นางสาวนุชจรี เสนาะจำนงค์'));assert(!api.witnessNames.includes('admin'));assert(!api.witnessNames.includes('akedesign'));const otherWindow={addEventListener(){}};const other={...ctx,window:otherWindow};vm.createContext(other);vm.runInContext(fs.readFileSync('dist/audit-impartiality.js','utf8'),other);assert.equal(JSON.stringify(otherWindow.GicAuditImpartiality.witnessNames),JSON.stringify(api.witnessNames));console.log('PASS: fixed nine-person roster available on fresh device without local accounts');

const top={dataset:{ciField:'declarant_name'},value:'เดิม'},signature={dataset:{ciField:'declarant_name'},value:'ชื่อ นามสกุล'},otherPerson={dataset:{ciField:'Auditor1_name'},value:'อีกคน'};const root={querySelectorAll:()=>[top,signature,otherPerson]};api.syncName(root,signature);assert.equal(top.value,'ชื่อ นามสกุล');assert.equal(otherPerson.value,'อีกคน');top.value='แก้จากด้านบน';api.syncName(root,top);assert.equal(signature.value,'แก้จากด้านบน');console.log('PASS: declarant name syncs in both directions and keeps otherPerson people unchanged');
