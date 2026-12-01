const assert=require('node:assert/strict'),api=require('../dist/audit-workflow.js');
const draft={number:'2027-0001',status:'confirmed',startDate:'2026-11-24',endDate:'2026-11-25',auditPlan:{updatedAt:'p',scheduleByDate:{'2026-11-24':[],'2026-11-25':[]}},auditConfirmation:{updatedAt:'c'},documentReviews:{report:{status:'approved'}}};
const target={slot:'0',number:draft.number},record={auditJobs:{0:draft}};assert.equal(api.split([draft]).review.length,0);
const sent=api.submit(record,target,'2026-11-23T00:00:00Z','auditor');assert.equal(api.split([sent.auditJobs[0]]).review.length,1);assert.equal(sent.auditJobs[0].auditPlanSubmittedBy,'auditor');assert.equal(sent.auditJobs[0].documentReviews.report.status,'approved');assert.equal(record.auditJobs[0].auditPlanSubmittedAt,undefined);assert.equal(api.submit(sent,target),sent);
for(const key of ['auditPlan','auditConfirmation']){const j={...draft,[key]:null};assert.throws(()=>api.submit({auditJobs:{0:j}},target));}
const missing={...draft,auditPlan:{updatedAt:'p',scheduleByDate:{'2026-11-24':[]}}};assert.throws(()=>api.submit({auditJobs:{0:missing}},target));
const rejected={...sent.auditJobs[0],documentReviews:{'audit-plan':{status:'rejected',note:'แก้วันที่'}}};const resend=api.submit({auditJobs:{0:rejected}},target);assert.equal(api.review(resend.auditJobs[0]).status,'pending');assert.equal(resend.auditJobs[0].auditPlanReviewHistory[0].note,'แก้วันที่');assert.equal(api.split([resend.auditJobs[0]]).review.length,1);
assert.throws(()=>api.submit({auditJobs:{0:{...draft,auditPlanReview:{status:'approved'}}}},target));
console.log('Submit: explicit queue entry, saved documents/all dates required, idempotence, rejection resubmit/history, approval protection passed');
