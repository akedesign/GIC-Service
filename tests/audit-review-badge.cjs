const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),workflow=require('../dist/audit-workflow.js');
const source=fs.readFileSync('dist/audit-status.js','utf8'),fn=source.slice(source.indexOf('  function updateAuditPlanBadge('),source.indexOf('  let sequence='));
const button={setAttribute(k,v){this[k]=v;}},badge={closest(){return button;}};
const context={document:{getElementById(){return badge;}},GicAuditWorkflow:workflow};vm.createContext(context);vm.runInContext(fn,context);
const job={number:'2027-0001',status:'confirmed',startDate:'2026-11-24',endDate:'2026-11-24',auditPlan:{updatedAt:'p',scheduleByDate:{'2026-11-24':[]}},auditConfirmation:{updatedAt:'c'}};
const target={slot:'1',number:job.number};const sent=workflow.submit({auditJobs:{1:job}},target).auditJobs[1];
function count(jobs){context.updateAuditPlanBadge(workflow.split(jobs).review);return badge.textContent;}
assert.equal(count([job]),'0');assert.equal(badge.hidden,true);assert.equal(count([sent]),'1');
const rejected={...sent,documentReviews:{'audit-plan':{status:'rejected',note:'แก้เอกสาร'}}};assert.equal(workflow.split([rejected]).review.length,1);assert.equal(count([rejected]),'0');assert.equal(badge.hidden,true);
assert.equal(count([rejected,sent]),'1');
const resent=workflow.submit({auditJobs:{1:rejected}},target).auditJobs[1];assert.equal(count([resent]),'1');assert.equal(badge.hidden,false);assert.equal(resent.auditPlanReviewHistory[0].note,'แก้เอกสาร');
assert.equal(count([{...resent,documentReviews:{'audit-plan':{status:'approved'}}}]),'0');
console.log('Badge: draft hidden, submitted counted, Reject retained in table but not badge, resubmit counted, approval removed.');
