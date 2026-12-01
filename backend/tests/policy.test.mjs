import test from 'node:test';
import assert from 'node:assert/strict';
import {context,visible,mergeVisible,validateMutation,refs} from '../policy.mjs';
const staff={id:'staff-a',username:'alice',role:'Staff',auditName:'Alice'};
const manager={id:'owner',username:'akedesign',role:'Manager'};
const record={id:'270001',createdById:'owner',company:'Example',auditJobs:{'1':{number:'2027-0001',team:{'Lead Auditor':'Alice'}},'2':{number:'2027-0002',team:{'Lead Auditor':'Bob'}}},auditEvidence:{'1':{blob:{_gicFile:'a'}},'2':{blob:{_gicFile:'b'}}}};
test('server filters unassigned jobs, files and historical snapshots',()=>{
 const r=visible({...record,legacyAuditJobSnapshots:record.auditJobs},context(staff).GicPermissions);
 assert.deepEqual(Object.keys(r.auditJobs),['1']);assert.deepEqual([...refs(r)],['a']);assert.equal(r.legacyAuditJobSnapshots['2'],undefined);
});
test('editing visible subset preserves another team’s job and evidence',()=>{
 const shown=visible(record,context(staff).GicPermissions),next=structuredClone(shown);next.company='Edited';
 const merged=mergeVisible(record,shown,next);assert.equal(merged.auditJobs['2'].number,'2027-0002');assert.equal(merged.auditEvidence['2'].blob._gicFile,'b');
});
test('staff cannot approve Audit Plan or mutate unassigned documents',()=>{
 const next=structuredClone(record);next.auditJobs['1'].documentReviews={'audit-plan':{status:'approved'}};
 assert.throws(()=>validateMutation(record,next,context(staff),staff));
 const unauthorized=structuredClone(record);unauthorized.auditJobs['2'].auditPlan={values:{x:'changed'}};
 assert.throws(()=>validateMutation(record,unauthorized,context(staff),staff));
});
test('cannot promote request to meeting to bypass permissions',()=>{
 assert.throws(()=>validateMutation(record,{...record,kind:'impartiality-meeting'},context(staff),staff));
});
test('cannot create pre-approved jobs through request creation',()=>{
 assert.throws(()=>validateMutation(null,{id:'new',auditJobs:record.auditJobs},context(manager),manager));
});
test('another user cannot forge an accepted signature',()=>{
 const before={id:'270001',review:{signRequests:{}}};const next=structuredClone(before);next.review.signRequests['ผู้ตรวจสอบคำขอ']={recipient:'น้ำแข็ง',status:'accepted',signature:'forged'};
 assert.throws(()=>validateMutation(before,next,context(manager),manager));
});
test('client history captures server time and actor',()=>{
 const c=context(manager);const now='2026-12-01T05:00:00Z';const original=c.GicClientHistory.initialize({id:'270001',company:'Example',status:'active'},manager,now);
 const updated=c.GicClientHistory.update(original,{status:'cancelled'},manager,'2026-12-02T05:00:00Z');
 assert.equal(updated.history.at(-1).occurredAt,'2026-12-02T05:00:00Z');assert.equal(updated.history.at(-1).actor.id,manager.id);
});
