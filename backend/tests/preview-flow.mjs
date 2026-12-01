import {readFileSync} from 'node:fs';
import {randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {upload} from '@vercel/blob/client';
const root='/workspace/scratch/f67eb98594d1/',s=JSON.parse(readFileSync(root+'gic-test-session.json')),creds=JSON.parse(readFileSync(root+'gic-test-credentials.json'));
const base=s.url,originalFetch=globalThis.fetch;
const cookie=Object.entries(s.cookies).map(([k,v])=>k+'='+v).join('; '),bypass=Object.entries(s.cookies).filter(([k])=>k!=='gic_session').map(([k,v])=>k+'='+v).join('; ');
async function call(action,body,auth=cookie){const r=await originalFetch(base+'/api/gic?action='+action,{method:body===undefined?'GET':'POST',headers:{Origin:base,Cookie:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();console.log(action,r.status);return {r,data};}
async function ok(action,body,auth){const x=await call(action,body,auth);assert.equal(x.r.status,200,JSON.stringify({action,status:x.r.status,error:x.data}));return x.data;}
async function login(username,password){const {r,data}=await call('login',{username,password},bypass);assert.equal(r.status,200,JSON.stringify(data));return bypass+'; '+r.headers.getSetCookie().find(x=>x.startsWith('gic_session=')).split(';')[0];}
const second=await login(creds.username,creds.password),suffix=randomBytes(4).toString('hex'),password=randomBytes(20).toString('base64url');
await ok('user',{operation:'create',username:'lead_'+suffix,password,role:'Staff',auditName:'Test Lead '+suffix});
await ok('user',{operation:'create',username:'outsider_'+suffix,password,role:'Freelance'});
const leadCookie=await login('lead_'+suffix,password),outsider=await login('outsider_'+suffix,password);
const client=(await ok('client',{data:{company:'SYNC FLOW '+suffix,address:'Bangkok',province:'กรุงเทพมหานคร',phone:'0000000000',contact:'Tester',status:'active'}})).saved;
assert((await ok('bootstrap',undefined,second)).cache.clients.some(x=>x.id===client.id));
let record=(await ok('commit',{mutationId:randomUUID(),operations:[{type:'put',id:'270001',expected:null,data:{id:'270001',clientId:client.id,company:client.company,standard:'GHPs',standards:['GHPs'],types:['Intial Cer'],workflowStatus:'submitted',attachments:[]}}]})).saved[0];
async function save(next,auth){return (await ok('commit',{mutationId:randomUUID(),operations:[{type:'put',id:next.id,expected:next._cloudRevision,data:next}]},auth)).saved[0];}
record.auditJobs={'1':{number:'2027-9998',team:{'Lead Auditor':'Test Lead '+suffix},status:'confirmed',startDate:'2027-06-01',endDate:'2027-06-01',mode:'all-day',standards:['GHPs'],company:client.company},'2':{number:'2027-9999',team:{'Lead Auditor':'Private Other '+suffix},status:'confirmed',startDate:'2027-06-02',endDate:'2027-06-02',mode:'all-day',standards:['GHPs'],company:client.company}};record.workflowStatus='audit-job';record=await save(record);
assert(!['2027-9998','2027-9999'].includes(record.auditJobs['1'].number));
const leadView=(await ok('records',undefined,leadCookie)).records.find(x=>x.id===record.id);assert.deepEqual(Object.keys(leadView.auditJobs),['1']);
assert(!(await ok('records',undefined,outsider)).records.some(x=>x.id===record.id));
record.auditJobs['1'].documentReviews={'audit-plan':{status:'rejected',at:new Date().toISOString(),note:'Test rejection',by:'forged'}};record=await save(record);
const notice=record.auditJobs['1'].documentReviews['audit-plan'].notification;assert(notice.recipientId);
assert.equal((await call('read',{id:notice.id},outsider)).r.status,403);
await ok('read',{id:notice.id},leadCookie);assert((await ok('bootstrap',undefined,leadCookie)).cache.reads[notice.recipientId][notice.id]);
const file=new File(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'],'gic-test.pdf',{type:'application/pdf'});
const init=await ok('file-init',{name:file.name,size:file.size,type:file.type});
await upload(init.pathname,file,{access:'private',handleUploadUrl:base+'/api/upload',headers:{Cookie:cookie,Origin:base},contentType:'application/pdf'});
const ref=await ok('file-complete',{id:init.id});record.attachments=[ref];record=await save(record);
const download=await originalFetch(base+'/api/gic?action=file&id='+init.id,{headers:{Cookie:second}});assert.equal(download.status,200);assert.equal(await download.text(),await file.text());
const denied=await originalFetch(base+'/api/gic?action=file&id='+init.id,{headers:{Cookie:outsider}});assert.equal(denied.status,403);
console.log('PASS: independent sessions share data; server job numbers; assigned-only jobs; recipient-only notifications; persisted read state; private PDF upload/download and denied outsider access');
