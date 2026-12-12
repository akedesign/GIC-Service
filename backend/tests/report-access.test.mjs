import test from 'node:test';
import assert from 'node:assert/strict';
import {context, validateMutation, visible} from '../policy.mjs';
import {inboxRecord, applyDecision} from '../report-access.mjs';

const sender={id:'1',username:'sender',role:'Manager'};
const reviewer={id:'2',username:'pui',role:'Auditor'};
const outsider={id:'3',username:'other',role:'Auditor'};
const policy=user=>context(user,{},[sender,reviewer,outsider]);
const owner=policy(sender), recipient=policy(reviewer);
const at='2026-12-12T05:00:00Z';
const record={id:'sample',_cloudRevision:4,company:'Test',auditJobs:{
  a:{number:'job1',status:'confirmed',auditReport:{uploadedPdf:{id:'pdf',blob:{_gicFile:'1'}}}},
  b:{number:'job2',status:'confirmed'}
}, ncRouting:{a:{number:'job1',submittedAt:at,outcome:'none'}}};
for (const channel of ['drive','pdf']) {
 test(channel+' reviews outside the audit team are scoped, validated and locked',()=>{
  const next=structuredClone(record),job=next.auditJobs.a;
  if(channel==='drive')job.driveReport=owner.GicDriveReport.transition(record,'a',{number:job.number,at,id:'round',round:null,url:'https://drive.google.com/file/d/abc',status:'pending',reviewerId:reviewer.id});
  else job.auditReport.review=owner.GicReportReview.submit(record,job,'pdf',reviewer.id,'round',at);
  validateMutation(record,next,owner,sender);
  assert.equal(visible(next,recipient.GicPermissions),null);
  assert.equal(inboxRecord(next,policy(outsider),outsider),null);
  const inbox=inboxRecord(next,recipient,reviewer);
  assert.deepEqual(Object.keys(inbox.auditJobs),['a']);
  if(channel==='drive')assert.equal(inbox.auditJobs.a.auditReport,undefined);
  const input={channel,slot:'a',status:'approved',round:'round',decisionDate:'2026-12-12'};
  assert.throws(()=>applyDecision(next,policy(outsider),input,'wrong',at));
  const approved=applyDecision(next,recipient,input,'ok',at);
  validateMutation(next,approved,recipient,reviewer);
  assert.throws(()=>applyDecision(approved,recipient,input,'duplicate',at));
  assert.deepEqual(approved.auditJobs.b,record.auditJobs.b);
  if(channel==='pdf')assert.throws(()=>applyDecision(next,recipient,{...input,status:'rejected'},'reject',at));
 });
}
