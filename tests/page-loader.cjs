const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('dist/cloud-loader.js','utf8');
async function run({user=true,fail=false}={}){
 const preloads=[],scripts=[],events=[],alerts=[];let redirected=false;
 const document={head:{append(n){preloads.push(n)}},body:{append(n){if(n.tag==='script')scripts.push(n);else if(n.role==='alert')alerts.push(n)}},documentElement:{classList:{remove(){}}},getElementById(){return {textContent:'["first.js","second.js","third.js"]'}},createElement(tag){return {tag,remove(){this.removed=true},setAttribute(k,v){this[k]=v},style:{},append(){}}}};
 const task=vm.runInNewContext(source,{document,GicAccounts:{ready:Promise.resolve(),current:()=>user},location:{pathname:'/dashboard.html',replace(){redirected=true}},window:{dispatchEvent(e){events.push(e.type)},addEventListener(){}},Event:class{constructor(type){this.type=type}},setInterval(){}});
 await new Promise(setImmediate);
 if(!user){await task;assert(redirected);assert.equal(preloads.length,0);assert.equal(scripts.length,0);return;}
 assert.deepEqual(preloads.map(n=>n.href),['first.js','second.js','third.js']);
 assert(preloads.every(n=>n.rel==='preload'&&n.as==='script'));
 assert.equal(scripts.length,1);assert.equal(scripts[0].src,'first.js');
 if(fail){scripts[0].onerror();await task;assert.equal(scripts.length,1);assert.equal(alerts.length,1);assert(preloads.every(n=>n.removed));return;}
 for(let i=0;i<3;i++){assert.equal(scripts.length,i+1);scripts[i].onload();await new Promise(setImmediate);}
 await task;assert.deepEqual(scripts.map(n=>n.src),preloads.map(n=>n.href));assert(events.includes('gic-account-ready'));assert(preloads.every(n=>n.removed));
}
(async()=>{await run();await run({user:false});await run({fail:true});console.log('PASS: concurrent preload, ordered execution, auth gate, failure stops dependencies, cleanup');})().catch(e=>{console.error(e);process.exit(1)});
