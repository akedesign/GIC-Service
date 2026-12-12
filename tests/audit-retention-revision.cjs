const assert=require('node:assert/strict'),fs=require('fs'),vm=require('node:vm');
const ctx={window:{},Date,GicCloud:{numberFloor:()=>1}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('dist/audit.js','utf8').split('\n(()=>{\nconst $=')[0],ctx);const M=ctx.window.GicAuditModel;
const W=require('../dist/audit-workflow.js');const at='2026-12-01T10:00:00.000Z',time=Date.parse(at);
let r={id:'270001',standards:['ISO','HACCP'],workflowStatus:'submitted',auditJobs:{}};
assert(!M.requestQueueEntry(r,'ISO',time).approved);
r.auditJobs={'1':{number:'2027-0001',status:'confirmed',standards:['ISO'],standardKey:'ISO',confirmedAt:at,revision:4,team:{'Lead Auditor':'A'},auditTypes:[],startDate:'2026-12-10',endDate:'2026-12-10',mode:'all-day'}};r.requestStageCompletedAt=at;
assert.equal(M.requestQueueEntry(r,'ISO',time).approved,true);assert.equal(M.requestQueueEntry(r,'ISO',time+7*864e5-1).slot,'1');assert.equal(M.requestQueueEntry(r,'ISO',time+7*864e5),null);
const before=r.auditJobs[1];assert.equal(M.revision(before,{team:{'Lead Auditor':'B'}}),0);assert.equal(M.revision({...before,inProgressAt:at,revision:0},{team:{'Lead Auditor':'B'}}),1);assert.equal(M.revision({...before,inProgressAt:at,revision:2},{team:{'Lead Auditor':'A'}}),2);
ctx.window.GicAuditConflicts={find:()=>[]};ctx.window.GicAuditEmail={buildBatch:()=>null};const value={...before,team:{'Lead Auditor':'B'}};
const saved=M.updateConfirmed([r],r,{key:'1',standard:'ISO',saved:before},value,'2026-12-03T10:00:00Z',[]);assert.equal(saved.auditJobs[1].confirmedAt,at);assert.equal(saved.auditJobs[1].revision,0);assert.equal(M.requestQueueEntry(saved,'ISO',time+7*864e5),null);
const begun=W.begin({...r,auditJobs:{1:{...before,auditPlanReview:{status:'approved'}}}},{slot:'1',number:before.number},at,'staff');assert.equal(begun.auditJobs[1].revision,0);assert.equal(M.revision(begun.auditJobs[1],{startDate:'2026-12-11'}),1);assert.equal(W.begin(begun,{slot:'1',number:before.number},at,'staff'),begun);
console.log('PASS: seven-day boundary; retained job edit; original approval date stable; pre-schedule revision 0; post-schedule actual changes increment; no-op saves unchanged');

const completed=begun.auditJobs[1],pending={...before,number:'2027-0002',auditPlanReview:{status:'approved'}};
for(const [now,expected] of [[time,2],[time+W.retentionMs-1,2],[time+W.retentionMs,1]]){
 const queues=W.split([completed,pending],now);
 assert.equal(queues.auditJobs.length,expected);
 assert.equal(queues.schedule.length,expected);
 assert.equal(W.pendingScheduleCount(queues.auditJobs),1);
 assert.equal(W.pendingScheduleCount(queues.schedule),1);
 assert.deepEqual(queues.inProgress,[completed]);
}

ctx.URL=URL;
ctx.document={getElementById:()=>null};
ctx.window.addEventListener=()=>{};
vm.runInContext(fs.readFileSync('dist/audit-checklist.js','utf8'),ctx);
const jobLink='https://drive.google.com/drive/folders/qa?usp=sharing';
const multiRequest={id:'270055',standards:['A','B'],workflowStatus:'submitted',auditJobs:{}};
const linkedJobs=M.prepareSave([multiRequest],multiRequest,M.plan(multiRequest),[{...value,jobDriveUrl:jobLink},{...value,jobDriveUrl:''}],[0,1],false,at,[]);
assert.equal(linkedJobs.auditJobs[1].jobDriveUrl,jobLink);
assert.equal(linkedJobs.auditJobs[2].jobDriveUrl,'');
const confirmedLink=M.updateConfirmed([r],r,{key:'1',standard:'ISO',saved:before},{...value,jobDriveUrl:jobLink},at,[]);
assert.equal(confirmedLink.auditJobs[1].jobDriveUrl,jobLink);
for(const url of ['javascript:alert(1)','https://drive.google.com.example.org/','http://drive.google.com/drive/']){
 assert.match(M.validate({...value,jobDriveUrl:url},false),/drive.google.com/);
}
console.log('PASS: optional Google Drive link per job, confirmed edits and URL validation');
