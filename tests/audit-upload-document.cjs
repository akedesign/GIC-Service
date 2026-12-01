const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={};vm.runInNewContext(fs.readFileSync('dist/audit-upload-document.js','utf8'),{window});
const save=window.GicAuditUploadDocument.saveToRecord;
const record={auditJobs:{1:{number:'2027-1',status:'confirmed',auditReport:{fields:{company:'old'}}},2:{number:'2027-2',status:'confirmed'}}};
const f={id:'pdf-1',name:'report.pdf',uploadedAt:'now',blob:new Blob(['%PDF-'])};
const a=save(record,'1','2027-1','auditReport',null,f);assert.equal(a.auditJobs[1].auditReport.uploadedPdf,f);assert.equal(a.auditJobs[1].auditReport.fields.company,'old');assert.equal(a.auditJobs[2],record.auditJobs[2]);
const b=save(a,'1','2027-1','auditMatrix',null,{...f,id:'matrix'});assert.equal(b.auditJobs[1].auditReport.uploadedPdf.id,'pdf-1');assert.equal(b.auditJobs[1].auditMatrix.uploadedPdf.id,'matrix');
assert.throws(()=>save(a,'1','2027-1','auditReport',null,f));assert.throws(()=>save(a,'1','wrong','auditReport','pdf-1',f));assert.throws(()=>save(a,'1','2027-1','other',null,f));
console.log('PASS: report/matrix persistence isolation, preserved previous fields, stale-upload and job guards');
