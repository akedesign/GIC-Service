const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('dist/audit.js','utf8').split('\n(()=>{\nconst $=')[0],ctx);const M=ctx.window.GicAuditModel;
const workflow=require('../dist/audit-workflow.js');
for(const revision of [0,3]){
 const job={revision,number:'2027-0001',status:'confirmed',startDate:'2026-11-24',endDate:'2026-11-24',team:{'Lead Auditor':'ผู้ตรวจ ก'},auditPlan:{updatedAt:'saved',scheduleByDate:{'2026-11-24':[]}},auditConfirmation:{updatedAt:'saved'}};
 let current=job;
 for(let i=0;i<3;i++){
  const rejected={...current,updatedAt:'reject'+i,auditPackStatus:'rejected',documentReviews:{'audit-plan':{status:'rejected',at:'reject'+i}}};
  assert.equal(M.revision(current,rejected),revision);
  const corrected={...rejected,auditPlan:{...rejected.auditPlan,objectives:[true],updatedAt:'correct'+i}};
  assert.equal(M.revision(rejected,corrected),revision);
  current=workflow.submit({auditJobs:{0:corrected}},{slot:'0',number:job.number},'send'+i).auditJobs[0];
  assert.equal(current.revision,revision);assert.equal(M.revision(corrected,current),revision);
 }
 assert.equal(M.revision(current,{...current,auditPackStatus:'approved'}),revision);
 assert.equal(M.revision(current,{...current,endDate:'2026-11-25'}),revision+1);
 assert.equal(M.revision(current,{...current,team:{'Lead Auditor':'ผู้ตรวจ ข'}}),revision+1);
 assert.equal(M.revision(current,{...current}),revision);
}
assert.equal(M.revision(null,{company:'ลูกค้า'}),0);
console.log('PASS: Reject, document correction, resubmit and approval preserve revision 0/3; direct Job changes increment once; unchanged save does not increment');
