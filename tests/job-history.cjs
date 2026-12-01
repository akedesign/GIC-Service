const assert=require('node:assert/strict'),H=require('../dist/job-history.js');
const user={id:'u1',username:'test',role:'Manager',passwordHash:'never-store'},t=n=>`2026-11-${String(n).padStart(2,'0')}T00:00:00.000Z`;
let r={id:'r1',clientId:'c1',company:'Test',auditJobs:{1:{number:'2027-0001',status:'draft',team:{'Lead Auditor':'A'}}}};
r=H.capture(null,r,user,t(1));assert.equal(r.jobHistory[0].eventType,'job.created');assert(!JSON.stringify(r.jobHistory).includes('never-store'));
function change(fn,day){const before=structuredClone(r),next=structuredClone(r);fn(next);r=H.capture(before,next,user,t(day));}
change(x=>{x.auditJobs[1].status='confirmed';x.auditJobs[1].confirmedAt=t(2)},2);
change(x=>{x.auditJobs[1].auditPlanSubmittedAt=t(3)},3);
change(x=>{x.auditJobs[1].documentReviews={'audit-plan':{status:'rejected',at:t(4),note:'fix'}}},4);
change(x=>{x.auditJobs[1].auditPlanSubmittedAt=t(5);x.auditJobs[1].documentReviews={'audit-plan':{status:'pending',at:t(5)}}},5);
change(x=>{x.auditJobs[1].documentReviews={'audit-plan':{status:'approved',at:t(6)}};x.auditJobs[1].inProgressAt=t(6)},6);
change(x=>{x.ncRouting={1:{number:'2027-0001',outcome:'none',submittedAt:t(7)}}},7);
change(x=>{x.auditJobs[1].documentReviews.report={status:'approved',at:t(8)}},8);
assert.equal(r.jobHistory.length,8);assert.equal(r.jobHistory.at(-1).current.stage,6);
let summary=H.summarize(r.jobHistory,t(10));assert.equal(summary.elapsedCalendarDays,9);assert.equal(summary.completedAt,null);assert.equal(summary.totalCompletedDays,null);assert(summary.spans.some(s=>s.tone==='rejected'));
const count=r.jobHistory.length;change(x=>{x.auditJobs[1].updatedAt=t(10)},10);assert.equal(r.jobHistory.length,count);
const legacy={...r,jobHistory:undefined};let m=H.capture(legacy,legacy,null,t(10));assert.equal(m.jobHistory.length,1);assert.equal(m.jobHistory[0].source,'legacy-snapshot');assert.equal(H.capture(m,m,null,t(11)).jobHistory.length,1);
change(x=>{delete x.auditJobs[1]},11);assert.equal(r.jobHistory.at(-1).eventType,'job.removed');assert.equal(r.jobHistory[0].eventType,'job.created');
assert.throws(()=>H.capture({...r,jobHistory:{}},r,user,t(12)));
console.log('Job history: creation, confirmation, rejection/resubmission, NC/report, no premature completion, repeat saves, legacy migration, deletion retention passed.');
