import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
// JSDOM evaluates the classic script here, so resolve its module from the app directory.
const seriesUrl=new URL('../../dist/request-series.mjs',import.meta.url).href;
const script=readFileSync('dist/requests.js','utf8').replace("'./request-series.mjs'",JSON.stringify(seriesUrl));
function fixture(records=[]){
 const dom=new JSDOM(readFileSync('dist/dashboard.html','utf8'),{url:'https://example.test/dashboard.html',runScripts:'outside-only'}),w=dom.window;
 const client={id:'270001',company:'Example',address:'Bangkok'};
 w.readClients=()=>[client];w.showPage=()=>{};w.confirm=()=>true;w.saving=false;
 w.GicWorkspace={scrollTo(){}};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.GicAccounts={current:()=>({id:'owner',username:'akedesign',role:'Manager'})};
 w.GicJobHistory={capture:(_old,next)=>next};
 w.GicCloud={database:async()=>({transaction(){
  const tx={objectStore:()=>({getAll(){const q={};setTimeout(()=>{q.result=records.map(r=>structuredClone(r));q.onsuccess?.();tx.oncomplete?.();},0);return q;},put(r){r._cloudRevision=(r._cloudRevision||0)+1;const i=records.findIndex(x=>x.id===r.id);if(i>=0)records[i]=r;else records.push(r);}}),abort(){tx.onabort?.();}};return tx;
 }})};
 w.eval(readFileSync('dist/audit-evidence.js','utf8'));
 w.eval(script);return {dom,w,records};
}
async function save(w){w.document.getElementById('request-form').dispatchEvent(new w.SubmitEvent('submit',{bubbles:true,cancelable:true,submitter:w.document.getElementById('save-request')}));for(let i=0;i<100;i++){if(w.document.getElementById('req-message').textContent.includes('เรียบร้อยแล้ว'))return;await new Promise(r=>setTimeout(r,5));}throw Error(w.document.getElementById('req-message').textContent);}
function fillStandards(w){for(const root of w.document.querySelectorAll('.request-standard-card')){const select=root.querySelector('[data-request-field="req-standard"]');select.value=root===w.document.querySelector('.request-standard-card')?'GHPs Rev.2022':'HACCP Rev.2022';root.querySelector('input[type="checkbox"]').checked=true;}}
test('legacy files consolidate without losing distinct files; removing a standard preserves shared documents',async()=>{
 const fileA={_gicFile:'file-a',name:'document.pdf',size:100,type:'application/pdf'},fileB={...fileA,_gicFile:'file-b'};
 const record={id:'270001',clientId:'270001',company:'Example',_cloudRevision:1,attachments:[fileA],standardDetails:[{standard:'GHPs',types:[],attachments:[{...fileA}]},{standard:'HACCP',types:[],attachments:[fileB]}]};
 const {dom,w,records}=fixture([record]);await w.openSubmittedRequest('270001');
 assert.equal(w.document.querySelectorAll('#request-form input[type="file"]').length,1);
 assert.equal(w.document.querySelectorAll('.request-standard-card .upload-panel').length,0);
 assert.equal(w.document.querySelectorAll('#upload-list .attachment-row').length,2);
 w.document.querySelector('.request-standard-remove').click();assert.equal(w.document.querySelectorAll('#upload-list .attachment-row').length,2);
 w.document.getElementById('add-standard').click();fillStandards(w);await save(w);
 assert.deepEqual(Array.from(records[0].attachments,f=>f._gicFile),['file-a','file-b']);
 assert(records[0].standardDetails.every(d=>!Object.hasOwn(d,'attachments')));
 await w.openSubmittedRequest('270001');assert.equal(w.document.querySelectorAll('#upload-list .attachment-row').length,2);
 await w.beginClientRequest('270001');assert.equal(w.document.querySelectorAll('#upload-list .attachment-row').length,0);assert.equal(w.document.getElementById('review-request').disabled,true);
 dom.window.close();
});
test('one upload supports multiple standards and review; explicit removal stays removed after save/reopen',async()=>{
 const {dom,w,records}=fixture();await w.beginClientRequest('270001');w.document.getElementById('add-standard').click();fillStandards(w);
 const input=w.document.getElementById('req-upload'),file=new w.File(['%PDF-1.4'],'customer.pdf',{type:'application/pdf'});
 Object.defineProperty(input,'files',{configurable:true,value:[file]});input.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(w.document.getElementById('review-request').disabled,false);
 assert.equal(w.document.querySelectorAll('#request-form input[type="file"]').length,1);
 await save(w);assert.equal(records[0].attachments.length,1);assert.equal(records[0].standardDetails.length,2);
 w.document.querySelector('.attachment-remove').click();assert.equal(w.document.getElementById('review-request').disabled,true);
 await save(w);assert.equal(records[0].attachments.length,0);
 await w.openSubmittedRequest(records[0].id);assert.equal(w.document.querySelectorAll('#upload-list .attachment-row').length,0);
 dom.window.close();
});
