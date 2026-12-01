const assert=require('node:assert/strict');
const api=require('../dist/audit-workflow.js');
const job=(number,review)=>({number,status:'confirmed',documentReviews:{'audit-plan':review}});
const pending=job('2027-0001',null), rejected=job('2027-0002',{status:'rejected',note:'แก้วันที่ตรวจ'}), approved=job('2027-0003',{status:'approved'});
pending.auditPlanSubmittedAt='2026-11-22T00:00:00Z';
const rows=[pending,rejected,approved,{number:'draft',status:'draft',auditPackStatus:'approved'}];
const before=JSON.stringify(rows);
assert.deepEqual(api.split(rows).review,[pending,rejected]);
assert.deepEqual(api.split(rows).schedule,[approved]);
assert.equal(api.review(rejected).note,'แก้วันที่ตรวจ');
assert.equal(JSON.stringify(rows),before);
const reapproved={...rejected,documentReviews:{'audit-plan':{status:'approved'}}};
assert.equal(api.split([pending,reapproved,approved]).review.length,1);
assert.equal(api.split([pending,reapproved,approved]).schedule.length,2);
assert.equal(api.approved({auditPackStatus:'approved'}),true);
assert.equal(api.approved({auditPackStatus:'approved',documentReviews:{'audit-plan':{status:'rejected'}}}),false);
assert.equal(api.approved({documentReviews:{report:{status:'approved'}}}),false);
assert.equal(api.approved({auditPackStatus:'approved',documentReviews:{'audit-plan':null}}),false);
console.log('Workflow: pending/rejected queue, approval transfer, counts, rejection reason, document isolation and legacy data passed');
const time='2026-11-23T11:00:00.000Z',target={slot:'0',number:approved.number};
const record={id:'r1',auditJobs:{0:approved,1:pending}};
const moved=api.begin(record,target,time,'admin');
assert.equal(record.auditJobs[0].inProgressAt,undefined);
assert.equal(moved.auditJobs[0].inProgressAt,time);
assert.equal(moved.auditJobs[0].inProgressBy,'admin');
assert.equal(moved.auditJobs[1],pending);
assert.equal(api.begin(moved,target,'2026-11-24T11:00:00Z'),moved,'repeat clicks must not restart seven days');
const persisted=JSON.parse(JSON.stringify(moved));
const start=Date.parse(time),expiry=start+7*24*60*60*1000;
for(const now of [start,expiry-1]){const q=api.split(Object.values(persisted.auditJobs),now);assert.equal(q.schedule.length,1);assert.equal(q.inProgress.length,1);}
for(const now of [expiry,expiry+1,expiry+30*86400000]){const q=api.split(Object.values(persisted.auditJobs),now);assert.equal(q.schedule.length,0);assert.equal(q.inProgress.length,1);}
assert.equal(api.split([approved],expiry+30*86400000).schedule.length,1,'unstarted jobs stay in schedule');
assert.throws(()=>api.begin(record,{slot:'1',number:pending.number},time));
assert.throws(()=>api.begin(record,{slot:'0',number:'wrong'},time));
console.log('Continue workflow: persisted timestamp, exact seven-day expiry, ongoing retention, duplicate-click safety and approval guard passed');

assert.equal(api.pendingScheduleCount(api.split([approved,persisted.auditJobs[0]],start).schedule),1,'completed schedule rows do not contribute to notification badges');assert.equal(api.pendingScheduleCount(api.split([persisted.auditJobs[0]],start).schedule),0);console.log('Schedule notifications: count only pending work while completed rows retain their timestamp');
