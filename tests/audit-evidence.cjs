const assert=require('node:assert/strict'),api=require('../dist/audit-evidence.js');
(async()=>{const pdf=new File(['%PDF-1.7\n%%EOF'],'signed.pdf',{type:'application/pdf'});await api.validate(pdf);await assert.rejects(api.validate(new File(['abc'],'fake.pdf')));await assert.rejects(api.validate(new File(['%PDF-1.7'],'wrong.exe')));await assert.rejects(api.validate({name:'huge.pdf',size:21*1024*1024}));
const a={slot:'0',number:'2027-0001'},b={slot:'1',number:'2027-0002'},item={id:'f1',name:pdf.name,size:pdf.size,blob:pdf,uploadedAt:'2026-11-23T00:00:00Z',by:'auditor'};const original={id:'req',auditJobs:{0:{number:a.number,status:'confirmed',auditPlan:{objectives:[true]}},1:{number:b.number,status:'confirmed'}}};let r=api.append(original,a,'confirmation',item);assert.equal(r.auditJobs,original.auditJobs);assert.equal(original.auditEvidence,undefined);assert.equal(api.files(r,a,'confirmation').length,1);assert.equal(api.files(r,a,'checklist').length,0);assert.equal(api.files(r,b,'confirmation').length,0);assert.equal(api.append(r,a,'confirmation',item),r);r=api.append(r,a,'confirmation',{...item,id:'f2'});r=api.append(r,a,'attendance',{...item,id:'f3'});const persisted=structuredClone(r);assert.equal(api.files(persisted,a,'confirmation').length,2);assert.equal(await api.files(persisted,a,'attendance')[0].blob.text(),await pdf.text());assert.throws(()=>api.append(r,{...a,number:'wrong'},'confirmation',item));assert.throws(()=>api.append(r,a,'other',item));console.log('PDF evidence: validation, multiple files, job/document isolation, preserved form data, persistence and duplicate protection passed');})();
// Removal is scoped to one file, document and confirmed job, retaining all other data.
{
 const target={slot:'0',number:'2027-0001'},other={slot:'1',number:'2027-0002'};
 let r={auditJobs:{0:{number:target.number,status:'confirmed'},1:{number:other.number,status:'confirmed'}},auditEvidence:{},extra:{keep:true}};
 for(const key of ['confirmation','checklist','attendance','photo-permission']){
  r=api.append(r,target,key,{id:'same',name:'same.pdf'});r=api.append(r,target,key,{id:'keep',name:'same.pdf'});
 }
 r=api.append(r,other,'confirmation',{id:'same'});
 for(const key of ['confirmation','checklist','attendance','photo-permission']){
  const next=api.removeFile(r,target,key,'same');assert.deepEqual(api.files(next,target,key).map(f=>f.id),['keep']);
  assert.equal(api.files(r,target,key).length,2);assert.equal(next.auditJobs,r.auditJobs);assert.equal(next.extra,r.extra);
  assert.equal(next.auditEvidence[1],r.auditEvidence[1]);
  for(const otherKey of Object.keys(r.auditEvidence[0].documents))if(otherKey!==key)assert.equal(next.auditEvidence[0].documents[otherKey],r.auditEvidence[0].documents[otherKey]);
  assert.equal(api.removeFile(next,target,key,'same'),next);
 }
 assert.throws(()=>api.removeFile(r,{...target,number:'stale'},'confirmation','same'));
 assert.throws(()=>api.removeFile(r,target,'impartiality','same'));
 assert.throws(()=>api.removeFile({...r,auditJobs:{0:{...r.auditJobs[0],status:'draft'}}},target,'confirmation','same'));
 console.log('PDF removal: ID isolation, stale job guard, immutable updates and idempotence passed');
}
