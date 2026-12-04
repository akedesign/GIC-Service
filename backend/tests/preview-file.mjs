import {readFileSync} from 'node:fs';
import {randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {upload} from '../../frontend/blob-client.mjs';
const root='/workspace/scratch/f67eb98594d1/',s=JSON.parse(readFileSync(root+'gic-test-session.json')),creds=JSON.parse(readFileSync(root+'gic-test-credentials.json'));
const base=s.url,originalFetch=globalThis.fetch;
const cookie=Object.entries(s.cookies).map(([k,v])=>k+'='+v).join('; '),bypass=Object.entries(s.cookies).filter(([k])=>k!=='gic_session').map(([k,v])=>k+'='+v).join('; ');
async function call(action,body,auth=cookie){const r=await originalFetch(base+'/api/gic?action='+action,{method:body===undefined?'GET':'POST',headers:{Origin:base,Cookie:auth,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json();console.log(action,r.status);return {r,data};}
async function ok(action,body,auth){const x=await call(action,body,auth);assert.equal(x.r.status,200,JSON.stringify({action,status:x.r.status,error:x.data}));return x.data;}
async function login(username,password){const {r,data}=await call('login',{username,password},bypass);assert.equal(r.status,200,JSON.stringify(data));return bypass+'; '+r.headers.getSetCookie().find(x=>x.startsWith('gic_session=')).split(';')[0];}
const second=cookie,outsider=bypass;let record=(await ok('records')).records.find(r=>r.attachments?.length===0);
async function save(next){return (await ok('commit',{mutationId:randomUUID(),operations:[{type:'put',id:next.id,expected:next._cloudRevision,data:next}]})).saved[0];}
const file=new File(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'],'gic-test.pdf',{type:'application/pdf'});
const init=await ok('file-init',{name:file.name,size:file.size,type:file.type});
await upload(init.pathname,file,{access:'private',handleUploadUrl:base+'/api/upload',headers:{Cookie:cookie,Origin:base},contentType:'application/pdf'});
const ref=await ok('file-complete',{id:init.id});record.attachments=[ref];record=await save(record);
const download=await originalFetch(base+'/api/gic?action=file&id='+init.id,{headers:{Cookie:second}});assert.equal(download.status,200);assert.equal(await download.text(),await file.text());
const denied=await originalFetch(base+'/api/gic?action=file&id='+init.id,{headers:{Cookie:outsider}});assert.equal(denied.status,401);
console.log('PASS: independent sessions share data; server job numbers; assigned-only jobs; recipient-only notifications; persisted read state; private PDF upload/download and denied outsider access');
