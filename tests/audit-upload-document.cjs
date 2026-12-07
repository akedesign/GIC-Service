const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const GicAuditEvidence=require("../dist/audit-evidence.js");
const window={};vm.runInNewContext(fs.readFileSync('dist/audit-upload-document.js','utf8'),{window,GicAuditEvidence});
const save=window.GicAuditUploadDocument.saveToRecord;
const record={auditJobs:{1:{number:'2027-1',status:'confirmed',auditReport:{fields:{company:'old'}}},2:{number:'2027-2',status:'confirmed'}}};
const f={id:'pdf-1',name:'report.pdf',uploadedAt:'now',blob:new Blob(['%PDF-'])};
const a=save(record,'1','2027-1','auditReport',null,f);assert.equal(a.auditJobs[1].auditReport.uploadedPdf,f);assert.equal(a.auditJobs[1].auditReport.fields.company,'old');assert.equal(a.auditJobs[2],record.auditJobs[2]);
const b=save(a,'1','2027-1','auditMatrix',null,{...f,id:'matrix'});assert.equal(b.auditJobs[1].auditReport.uploadedPdf.id,'pdf-1');assert.equal(b.auditJobs[1].auditMatrix.uploadedPdf.id,'matrix');
assert.throws(()=>save(a,'1','2027-1','auditReport',null,f));assert.throws(()=>save(a,'1','wrong','auditReport','pdf-1',f));assert.throws(()=>save(a,'1','2027-1','other',null,f));
console.log('PASS: report/matrix persistence isolation, preserved previous fields, stale-upload and job guards');

const workflow=require('../dist/audit-workflow.js');
const context={window:{},GicAuditWorkflow:workflow,GicAuditEvidence};
vm.runInNewContext(fs.readFileSync('dist/audit-upload-document.js','utf8'),context);
const upload=context.window.GicAuditUploadDocument.saveToRecord;
const target={slot:'1',number:'2027-1'};
const plan=upload(record,'1',target.number,'auditPlan',null,f);
assert.throws(()=>workflow.submit(plan,target),/ยืนยันการตรวจ/);
const confirmation={...f,id:'confirm',name:'confirmation.pdf'};
const both=upload(plan,'1',target.number,'auditConfirmation',null,confirmation);
const pending=workflow.submit(both,target,'2026-12-03T08:00:00Z','test');
assert.equal(workflow.review(pending.auditJobs[1]).status,'pending');
assert.equal(workflow.submit(pending,target),pending);
assert.throws(()=>upload(pending,'1',target.number,'auditPlan',f.id,f),/ส่งตรวจแล้ว/);
const legacy={...plan,auditEvidence:{1:{number:target.number,documents:{confirmation:[confirmation]}}}};
assert.equal(workflow.preparationFile(legacy,'1','auditConfirmation'),confirmation);
assert.equal(workflow.preparationFile(legacy,'2','auditConfirmation'),null);
assert.equal(workflow.review(workflow.submit(legacy,target).auditJobs[1]).status,'pending');
console.log('PASS: PDF pair required, atomic submission, pending documents protected and existing confirmation PDF recognized');
const atLimit={...f,size:100_000_000};
for(const key of ['auditPlan','auditConfirmation','auditReport','auditMatrix']){
 assert.equal(upload(record,'1',target.number,key,null,atLimit).auditJobs[1][key].uploadedPdf.size,100_000_000);
 assert.throws(()=>upload(record,'1',target.number,key,null,{...atLimit,size:100_000_001}),/100 MB/);
}
const remove=context.window.GicAuditUploadDocument.deleteFromRecord;
for(const [key,file,other] of [['auditPlan',f,'auditConfirmation'],['auditConfirmation',confirmation,'auditPlan']]){
 const deleted=remove(both,'1',target.number,key,file.id,'staff','now');
 assert.equal(workflow.preparationFile(deleted,'1',key),null);
 assert.equal(deleted.auditJobs[1][other],both.auditJobs[1][other]);
 assert.throws(()=>workflow.submit(deleted,target),/กรุณาอัปโหลด/);
 assert.throws(()=>remove(pending,'1',target.number,key,file.id,'staff','now'),/ส่งตรวจแล้ว/);
 assert.throws(()=>remove(both,'1',target.number,key,'stale','staff','now'),/ไฟล์ถูกเปลี่ยน/);
 assert.equal(workflow.review(workflow.submit(upload(deleted,'1',target.number,key,null,file),target).auditJobs[1]).status,'pending');
}
const previous={...confirmation,id:'older'};
legacy.auditEvidence[1].documents.confirmation.unshift(previous);
const cleared=remove(legacy,'1',target.number,'auditConfirmation',confirmation.id,'staff','now');
assert.equal(workflow.preparationFile(cleared,'1','auditConfirmation'),null);
assert.deepEqual(cleared.auditEvidence[1].documents.confirmation,[previous]);
console.log('PASS: deletion in both tabs, re-upload, legacy evidence isolation, stale changes and submission locks');

for(const [key,other] of [['auditReport','auditMatrix'],['auditMatrix','auditReport']]){
 const reviewed={...b,auditEvidence:legacy.auditEvidence,auditJobs:{...b.auditJobs,1:{...b.auditJobs[1],auditPackStatus:'approved'}}};
 const original=reviewed.auditJobs[1][key].uploadedPdf;
 const deleted=remove(reviewed,'1',target.number,key,original.id,'staff','now');
 assert.equal(deleted.auditJobs[1][key].uploadedPdf,null);
 assert.equal(deleted.auditJobs[1][other],reviewed.auditJobs[1][other]);
 assert.equal(deleted.auditEvidence,reviewed.auditEvidence);
 assert.equal(deleted.auditJobs[2],reviewed.auditJobs[2]);
 assert.throws(()=>remove(reviewed,'1',target.number,key,'stale','staff','now'),/ไฟล์ถูกเปลี่ยน/);
 const replacement={...original,id:'replacement'};
 assert.equal(upload(deleted,'1',target.number,key,null,replacement).auditJobs[1][key].uploadedPdf,replacement);
}
console.log('PASS: delete and replace report and matrix independently after preparation approval');
