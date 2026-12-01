const fs=require('fs'),assert=require('node:assert/strict');const{JSDOM}=require(process.env.JSDOM_PATH||'jsdom');
const dom=new JSDOM('<body><div id="submitted-requests-panel"></div></body>',{runScripts:'outside-only',url:'https://preview.example'}),w=dom.window,d=w.document;
const observers=[],Observer=w.MutationObserver;w.MutationObserver=class extends Observer{constructor(fn){super(fn);observers.push(this);}};
w.GicPermissions={can:()=>true};w.eval(fs.readFileSync('dist/request-status.js','utf8'));
w.eval(fs.readFileSync('dist/dropdowns.js','utf8'));
(async()=>{
for(const status of ['working','check','review','complete','cancelled']){
 const r={id:'270001',review:{revision:1,values:{},signRequests:{}}};
 if(status==='check')r.review.signRequests['ผู้ตรวจสอบคำขอ']={status:'pending',revision:1};
 if(['review','complete'].includes(status)){r.review.signRequests['ผู้ตรวจสอบคำขอ']={status:'accepted',revision:1};r.review.values.f140=true;r.review.values.f145=status==='complete';}
 if(status==='cancelled')r.requestCancellation={at:'2026-12-01'};
 const c=w.GicRequestStatus.control(r,()=>{},()=>{});d.querySelector('#submitted-requests-panel').replaceChildren(c);await new Promise(r=>setTimeout(r,230));
 assert.equal(c.value,status);assert(c.selectedOptions[0].textContent.length>0);assert(!c.classList.contains('gic-native-select'));assert(!d.querySelector('.gic-select'));assert(!c.hasAttribute('aria-hidden'));
}
console.log('PASS: all five status labels survive dropdown observer, periodic sync, and row replacement');observers.forEach(o=>o.disconnect());w.close();})().catch(e=>{console.error(e);process.exitCode=1;observers.forEach(o=>o.disconnect());w.close();});
