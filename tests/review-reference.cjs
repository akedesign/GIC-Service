const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require(process.env.JSDOM_PATH||'jsdom');
const html=fs.readFileSync('dist/review.html','utf8');
const dom=new JSDOM(html,{url:'https://preview.example/review.html?id=270001#review-summary',runScripts:'outside-only'}),w=dom.window,d=w.document;
const originals=JSON.parse(fs.readFileSync('tests/review-fields.json'));
for(const f of originals)assert.equal([...d.querySelectorAll('[data-field]')].filter(e=>e.dataset.field===f.key&&e.type===f.type&&(e.type!=='radio'||e.value===f.value)).length,1,f.key);
assert.equal(d.querySelectorAll('.reference-paper').length,4);
assert.equal(d.querySelector('[data-field=f139]').closest('article').getAttribute('aria-label').includes('3'),true);
assert(!d.querySelector('#gic-page-scripts').textContent.includes('document-layout.js'));
for(const {p,x,y,w:width,h}of JSON.parse(fs.readFileSync('tests/review-layout.json'))){assert(x>=0&&y>=0&&x+width<=595.32&&y+h<=842.04,'field must fit page '+p);}
let record={id:'270001',company:'บริษัท ทดสอบ จำกัด',standards:['ISO 22000:2018','GHPs Codex']};
let scrolled=null;w.HTMLElement.prototype.scrollIntoView=function(){scrolled=this.id;};
w.matchMedia=()=>({matches:false,addEventListener(){}});w.print=()=>{};
Object.defineProperty(d,'fonts',{value:{ready:Promise.resolve()}});
w.GicCloud={database:async()=>({transaction:()=>({objectStore:()=>({get(){const req={};setTimeout(()=>{req.result=structuredClone(record);req.onsuccess();},0);return req;}})})})};
w.GicSigning={user:()=> 'admin',isTestAdmin:()=>true,version:r=>r?.revision||0,update:async(id,fn)=>record=fn(structuredClone(record)),assertStage(){},recipientForRole:()=> 'น้ำแข็ง',signSelf:async(id,role,rev)=>{record.review.values.f140=true;record.review.values.f141=false;record.review.signRequests[role]={status:'accepted',revision:rev,signer:'น้ำแข็ง',signature:'data:image/svg+xml,<svg/>',decidedAt:new Date().toISOString()};return structuredClone(record);}};
w.eval(fs.readFileSync('dist/review.js','utf8'));
(async()=>{
 await new Promise(r=>setTimeout(r,30));assert.equal(d.querySelector('main').hidden,false);assert.equal(scrolled,'review-summary');assert.equal(d.querySelector('[data-field=f109]').value,'ISO 22000:2018');assert.equal(d.querySelector('[data-field=f114]').value,'GHPs Codex');
 const note=d.querySelector('[data-field=f21]');note.value='ตรวจเอกสารครบ';note.dispatchEvent(new w.Event('input'));
 d.querySelector('#r20-yes').checked=true;
 await d.querySelector('#save-review').onclick();assert.equal(record.review.values.f21,'ตรวจเอกสารครบ');assert.equal(record.review.values.r20,'มี');
 record.review.signRequests['ผู้ตรวจสอบคำขอ']={status:'pending',revision:record.review.revision,recipient:'น้ำแข็ง'};w.dispatchEvent(new w.Event('gic-sign-change'));await new Promise(r=>setTimeout(r,20));assert(d.querySelector('.check-sign').hidden,'pending Check must be hidden');
 await d.querySelector('.check-sign').onclick();assert(d.querySelector('[data-field=f140]').checked);assert.equal(d.querySelector('.signature').dataset.accepted,'true');
 await d.querySelector('#save-review').onclick();assert.equal(record.review.signRequests['ผู้ตรวจสอบคำขอ'].status,'accepted','saving accepted form must retain signature');
 record.review.values.f145=true;record.review.signRequests['ผู้ทวนสอบคำขอ']={...record.review.signRequests['ผู้ตรวจสอบคำขอ'],signer:'หนู'};
 w.dispatchEvent(new w.Event('gic-sign-change'));await new Promise(r=>setTimeout(r,20));assert(d.querySelector('[data-field=f145]').checked);assert.equal(d.querySelectorAll('.signature[data-accepted=true]').length,2);
 console.log('PASS: all 191 legacy controls preserved; four pages; Manday autofill; save; accepted signatures synchronize checkboxes and survive resave');w.close();
})().catch(e=>{console.error(e);process.exitCode=1;w.close();});
