const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
global.window=global;global.crypto=webcrypto;global.addEventListener=()=>{};
const store={};global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v};
let actor={id:'lead-1',username:'lead',auditName:'หัวหน้าทีม',role:'Staff'};
global.GicAccounts={current:()=>actor,auditContacts:()=>[{id:'lead-1',name:'หัวหน้าทีม'}]};
require('../dist/audit-plan-notifications.js');const N=GicPlanNotifications;
const job={number:'2027-0002',team:{'Lead Auditor':'หัวหน้าทีม','Auditor1':'ผู้ตรวจ'}};
const review=N.stamp(job,{status:'rejected',note:'แก้ไขวันที่',by:'admin',at:'2026-11-27T03:00:00Z'});
job.auditPlanReview=review;job.documentReviews={'audit-plan':review};const rows=[{id:'270003',company:'บริษัททดสอบ',auditJobs:{'2':job}}];
assert.equal(review.notification.recipientId,'lead-1');assert.equal(N.collect(rows).length,1);assert.equal(N.collect(rows)[0].slot,'2');assert.equal(N.collect(rows)[0].note,'แก้ไขวันที่');assert.equal(N.collect(rows)[0].read,false);
N.markRead(N.collect(rows)[0]);assert.equal(N.collect(rows)[0].read,true);
const original=actor;
for(const other of [{id:'admin',role:'Admin',username:'admin'},{id:'staff',role:'Staff',auditName:'ผู้ตรวจ'},{id:'duplicate',auditName:'หัวหน้าทีม'},null]){actor=other;assert.equal(N.collect(rows).length,0);}
actor=original;job.auditPlanReviewHistory=[review];job.documentReviews['audit-plan']={status:'pending',at:'2026-11-27T04:00:00Z'};assert.equal(N.collect(rows).length,1);assert.equal(N.collect(rows)[0].read,true);
job.documentReviews['audit-plan']=N.stamp(job,{status:'rejected',note:'แก้ใหม่',at:'2026-11-27T05:00:00Z'});assert.equal(N.collect(rows).length,2);assert.equal(N.collect(rows).filter(n=>!n.read).length,1);
job.team['Lead Auditor']='หัวหน้าใหม่';assert.equal(N.collect(rows).length,0);actor={id:'new',auditName:'หัวหน้าใหม่'};assert.equal(N.collect(rows).length,0);assert.throws(()=>N.markRead({recipientId:'lead-1',id:'x'}));
assert.equal(N.stamp(job,{status:'approved'}).notification,undefined);
console.log('PASS: lead-only recipient, admin/other auditor exclusion, repeat rejection, preserved history, account-specific reads, reassignment and approval');
