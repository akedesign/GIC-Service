const test=require('node:test'), assert=require('node:assert/strict'), model=require('../dist/kpi-model.js');
const subject={id:'p',username:'P'},reviewer={id:'r',username:'R'};
const year='2026',now='2026-12-31',created='2026-06-01T00:00:00Z',due='2026-06-02';
const base={id:'27',createdAt:created,auditJobs:{one:{number:'J1',status:'confirmed'}}};
const plan={...model.validatePlan({employee:'p',job:model.jobs([base])[0].key,phase:'plan',due},[subject],model.jobs([base]),'2026-06-01'),created};
const submit={...base,auditJobs:{one:{...base.auditJobs.one,auditPlanSubmittedAt:'2026-06-02T18:00:00Z'}}};
const reviewed=status=>({...submit,auditJobs:{one:{...submit.auditJobs.one,documentReviews:{'audit-plan':{status,at:'2026-06-03T12:00:00Z'}}}}});
const events=[...model.journal(base,submit,subject,submit.auditJobs.one.auditPlanSubmittedAt),...model.journal(submit,reviewed('rejected'),reviewer,'2026-06-03T12:00:00Z'),...model.journal(reviewed('rejected'),reviewed('approved'),reviewer,'2026-06-05T12:00:00Z')];
const data={plans:[plan],events,people:[subject,reviewer]};
test('Bangkok deadline, return and resubmission credit the worker, not reviewer',()=>{
  const r=model.report(data,year,'p',now);
  assert.deepEqual(r.totals,{planned:1,timely:0,done:1,reviewed:1,passed:0});
  assert.equal(r.members[0].score,25);
  assert.equal(model.report(data,year,'r',now).members[0].score,null);
});
test('future, cancelled and unknown denominators remain distinct; archives deduplicate only recorded history IDs',()=>{
  assert.equal(model.report(data,year,'p','2026-06-01').totals.planned,0);
  assert.equal(model.report({...data,events:[...events,{kind:'cancel',actor:'p',job:plan.job,at:created}]},year,'p',now).totals.planned,0);
  const sync={...events[0],covered:['hist']};
  assert.equal(model.mergeHistory([sync],[{...events[0],origin:'hist'}]).length,1);
  assert.throws(()=>model.validatePlan({...plan,due:'2026-02-31'},[subject],model.jobs([base]),'2026-01-01'));
});
test('late in the next year never changes previous-year completion, and no evidence yields no score',()=>{
  const future={...events[0],at:'2027-01-01T08:00:00Z'};
  assert.equal(model.report({...data,events:[future]},year,'p','2027-03-01').totals.done,0);
  assert.equal(model.report({...data,events:[]},year,'p',now).members[0].score,null);
});
