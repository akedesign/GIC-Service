const assert=require('node:assert/strict');
global.window=global;
global.document={getElementById:()=>null};
global.addEventListener=()=>{};
global.GicCloud={cacheGet:()=>null};
global.GicPlanNotifications={READ_KEY:'reads'};
let id='auditor';
const contacts=['นางสาวนิชาภา บุตรน้อย','นางสาววินิตา เนตรวิจิตร','นางสาวณภาไร พรมศักดิ์'].map((name,i)=>({name,id:'reviewer'+i}));
let puiId=null;
global.GicAccounts={puiReviewerId:()=>puiId,current:()=>({id,username:id}),auditContacts:()=>contacts};
global.GicPermissions={assert:()=>assert.equal(id,'auditor'),can:()=>id==='auditor'};
for(const file of ['job-lifecycle','nc-routing','report-review','audit-checklist','drive-report'])require('../dist/'+file+'.js');

const at='2026-12-12T03:00:00Z',number='2027-0001';
const job={number,status:'confirmed',auditMajorNC:{reportMode:'none'}};
const record={id:'270001',auditJobs:{1:job},ncRouting:{1:{number,submittedAt:at,outcome:'none'}}};
const submit={status:'pending',number,round:null,id:'first',at,reviewerId:'reviewer1',url:'https://drive.google.com/drive/folders/qa'};
const apply=action=>{
 const next=GicDriveReport.transition(record,1,action);
 GicDriveReport.assertChange(record,1,next);
 job.driveReport=next;
};
const notices=()=>GicReportReview.notices([record],{id}).filter(n=>!n.read);
for(const url of ['javascript:alert(1)','https://drive.google.com.invalid/','http://drive.google.com/','https://name@docs.google.com/'])assert.throws(()=>apply({...submit,url}));
assert.throws(()=>apply({...submit,reviewerId:'unknown'}));
assert.throws(()=>GicDriveReport.transition({...record,requestCancellation:{}},1,submit));
apply(submit);
assert.throws(()=>apply({...submit,id:'duplicate'}));
const decision={number,at,id:'reject',round:'first',status:'rejected',note:'แก้ไขหน้า 2'};
id='reviewer0';
assert.equal(notices().length,0);
assert.throws(()=>apply(decision));
id=submit.reviewerId;
assert.equal(notices().length,1);
const oldNotice=notices()[0];
assert.equal(GicDriveReport.noticeDetails(record,1,oldNotice).canDecide,true);
apply(decision);
id='auditor';
assert.equal(notices()[0].note,decision.note);
assert.throws(()=>GicDriveReport.noticeDetails(record,1,oldNotice));
const revised={...submit,round:'first',id:'second'};
assert.throws(()=>apply({...revised,reviewerId:'reviewer2'}));
apply(revised);
id=submit.reviewerId;
assert.equal(GicDriveReport.noticeDetails(record,1,oldNotice).canDecide,false);
assert.equal(notices().length,1);
const approval={...decision,id:'approve',status:'approved'};
assert.throws(()=>apply(approval));
apply({...approval,round:'second'});
id='auditor';
assert.equal(notices()[0].status,'approved');
assert.throws(()=>apply({...submit,round:'second',id:'third'}));
assert.equal(job.driveReport.url,submit.url);
console.log('PASS: Drive links, recipient isolation, same-link revisions, stale decisions and approval lock');

const labels=()=>GicDriveReport.choices().map(person=>person.label);
const everyone=['หนู','น้ำแข็ง','ปุย'];
const pui=contacts.pop();
puiId=pui.id;
GicPermissions.assert=()=>{};
for(const sender of ['auditor','reviewer0','reviewer1','reviewer2']){
 id=sender;
 assert.deepEqual(labels(),everyone.filter((_,i)=>sender!=='reviewer'+i));
 delete job.driveReport;
 assert.throws(()=>apply({...submit,reviewerId:sender}));
 for(const choice of GicDriveReport.choices()){
  delete job.driveReport;
  assert.ok(choice.id.startsWith('reviewer'));
  apply({...submit,reviewerId:choice.id});
  for(const other of ['auditor','reviewer0','reviewer1','reviewer2']){
   id=other;
   assert.equal(notices().length,Number(other===choice.id));
  }
  id=sender;
 }
}
delete job.driveReport;
id='auditor';
puiId=null;
assert.deepEqual(labels(),everyone);
const inbox=GicDriveReport.choices()[2].id;
apply({...submit,reviewerId:inbox});
id='reviewer0';
assert.equal(notices().length,0);
puiId=pui.id;
id=puiId;
assert.equal(notices().length,1);
assert.ok(GicDriveReport.noticeDetails(record,1,notices()[0]).canDecide);
apply(decision);
id='auditor';
assert.equal(notices().length,1);
assert.equal(job.driveReport.reviewerId,puiId);
apply({...revised,reviewerId:puiId});
id=puiId;
apply({...approval,round:'second'});
assert.equal(job.driveReport.status,'approved');
console.log('PASS: 2/2/2/3 reviewer options, every destination, pui without auditName, delayed assignment and resubmission');

const queue=require('../dist/work-queue-model.js');
const approvedReport=job.driveReport;
assert.equal(approvedReport.approvedAt,at);
const prior={...approvedReport,updatedAt:'2026-12-15T00:00:00Z'};
delete prior.approvedAt;
assert.equal(GicJobLifecycle.driveApprovedAt({driveReport:prior}),at);
for(const outcome of ['none','findings']){
 job.auditMajorNC.reportMode=outcome;
 record.ncRouting[1].outcome=outcome;
 if(outcome==='findings')record.ncClosures={1:{number,closed:true,correctedPdf:{id:'closed'}}};
 const certificates=()=>GicNCFlow.queues([{...job,slot:1,_record:record,ncRoute:record.ncRouting[1]}]).certificates;
 for(const status of ['pending','rejected']){
  job.driveReport={...prior,status};
  assert.equal(GicJobLifecycle.driveApprovedAt(job),'');
  assert.equal(certificates().length,0);
 }
 for(const review of [approvedReport,prior]){
  job.driveReport=review;
  assert.equal(certificates().length,1);
  const [task]=queue.collect([record]);
  assert.equal(task.entry,'status:certificates');
  assert.equal(task.start,at);
 }
 if(outcome==='findings'){
  record.ncClosures[1].closed=false;
  assert.equal(certificates().length,0);
 }
}
console.log('PASS: approval timestamp, existing reports, certificate routing after no findings and NC closure');
