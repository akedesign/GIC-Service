const assert=require('node:assert/strict');
class Node {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.style={};this.classList={add(){}};}
 append(...nodes){for(const n of nodes){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.push(n)}}
 insertBefore(n,b){const i=this.children.indexOf(b);this.children.splice(i,0,n);n.parent=this}
 prepend(...nodes){this.children.unshift(...nodes)}
 replaceChildren(...nodes){this.children=[];this.append(...nodes)}
 setAttribute(){}
 addEventListener(){}
 querySelector(s){return this.querySelectorAll(s)[0]}
 querySelectorAll(s){const sels=s.split(',');const all=this.children.flatMap(n=>[n,...n.querySelectorAll('*')]);return all.filter(n=>sels.some(t=>t==='*'||n.tagName===t.toUpperCase()||(t==='[data-ap-objective]'&&'apObjective'in n.dataset)))}
}
const host=new Node();global.window=global;global.document={getElementById:()=>host,createElement:tag=>new Node(tag),fonts:{ready:Promise.resolve()}};
global.addEventListener=()=>{};global.requestAnimationFrame=()=>{};let mounts;
global.GicAuditApproval={mount:(job,opts)=>mounts=opts};global.GicSigning={update:()=>{throw Error('Read-only form attempted write')}};
require('../dist/audit-plan.js');
const job={number:'2027-0001',status:'confirmed',team:{'Lead Auditor':'A',Auditor1:'B',Auditor2:'B',Observer:''},updatedAt:'v1',auditPlan:{objectives:[true],schedule:[{time:'09:00',auditor:'A',activity:'Review',contact:'B'}]}};
for(const entry of ['audit-plan','status:schedule','cert:audit-pack']){
 global.auditPackEntry=entry;GicAuditPlan.render({id:'270001'},job,'0');const form=host.children[0],locked=entry!=='cert:audit-pack';assert.deepEqual(form.querySelectorAll('select')[0].children.map(n=>n.value),['','A','B']);assert.equal(form.querySelectorAll('input').filter(n=>n.type==='time').length,20);
 assert.ok(form.querySelectorAll('textarea').every(n=>n.readOnly===locked));assert.ok(form.querySelectorAll('select').every(n=>n.disabled===locked));assert.ok(form.querySelectorAll('input').filter(n=>n.type==='time').every(n=>n.readOnly===locked));
 assert.ok(form.querySelectorAll('[data-ap-objective]').every(n=>n.disabled===locked));
 assert.equal(form.querySelectorAll('button').some(n=>n.type==='submit'),!locked);if(entry==='status:schedule')assert.deepEqual(form.querySelectorAll('button').map(n=>n.textContent),['Download PDF','พิมพ์เอกสาร']);
 if(locked){form.oninput({target:{tagName:'TEXTAREA'}});assert.equal(mounts.isDirty(),false);form.onsubmit({preventDefault(){}});}
}
console.log('Audit Plan: review/schedule fields locked, submit blocked, Audit Pack remains editable');
