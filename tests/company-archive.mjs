import assert from 'node:assert/strict';
import {archive,verify} from '../dist/company-archive.mjs';
import {notices} from '../dist/renewal-model.mjs';

const data={at:'2026-12-08T00:00:00.000Z',source:'company',users:[],settings:[],
  records:[{id:'270001',payload:JSON.stringify({document:{_gicFile:'file1'}})}],
  files:[{id:'file1',name:'ทดสอบ.pdf',size:3}]};
const bytes=()=>new Blob(['PDF']);
const tar=await archive(data,bytes);
const result=await verify(tar,async (snapshot,files)=>{
  assert.deepEqual(snapshot,data);assert.equal(await files[0].blob.text(),'PDF');
});
assert.equal(result.files,1);
await assert.rejects(verify(tar.slice(0,-1)));
await assert.rejects(archive(data,()=>new Blob([])));
await assert.rejects(archive({...data,files:[]},bytes));
const damaged=new Uint8Array(await tar.arrayBuffer());
damaged[damaged.findIndex((v,i)=>v===80&&damaged[i+1]===68&&damaged[i+2]===70)]^=1;
await assert.rejects(verify(new Blob([damaged])));
const clients=[{id:'c',company:'Test',certificateCycles:[{id:'x',createdAt:'2026-01-01T00:00:00Z',rounds:[{due:'2027-01-01',enabled:true}]}]}];
const policy={days:[90,60,30],recipients:['m']};
assert.equal(notices(clients,new Date('2026-11-03'),policy,'m')[0].id,'renewal:c:x:0:2027-01-01:60');
assert.equal(notices(clients,new Date('2026-12-03'),policy,'m')[0].id,'renewal:c:x:0:2027-01-01:30');
assert.deepEqual(notices(clients,new Date('2026-12-03'),policy,'another'),[]);
console.log('Passed archive integrity, readback and recipient-specific reminders');
