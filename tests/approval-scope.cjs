const assert=require('node:assert/strict');
const nodes={};function node(){return {children:[],showModal(){this.open=true},focus(){},remove(){this.removed=true},close(){this.onclose?.()},append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},before(n){nodes[n.id]=n},setAttribute(){}};}
global.window=global;global.document={body:node(),createElement:node,getElementById:id=>nodes[id]};nodes['pack-back']=node();require('../dist/audit-approval.js');const api=GicAuditApproval;
const job={auditPackStatus:'approved',auditPackUpdatedAt:'2026-11-22T00:00:00Z',auditPlanReview:{status:'approved',at:'2026-11-22T00:00:00Z',by:'Admin'}};
assert.equal(api.reviewFor(job,'audit-plan').status,'approved');
for(const key of ['confirmation','checklist','attendance','major-nc','data-confirmation','report','matrix','impartiality','photo-permission'])assert.equal(api.reviewFor(job,key),null);
const separate={...job,documentReviews:{report:{status:'rejected'},'audit-plan':{status:'approved'}}};assert.equal(api.reviewFor(separate,'report').status,'rejected');assert.equal(api.reviewFor(separate,'audit-plan').status,'approved');
window.auditPackEntry='cert:audit-pack';let footer=node();api.mount(job,{footer});assert.equal(footer.children.length,0);assert.equal(nodes['ap-digital-stamp'].hidden,false);
for(let i=1;i<10;i++){api.selectDocument(i);assert.equal(nodes['ap-digital-stamp'].hidden,true);}api.selectDocument(0);assert.equal(nodes['ap-digital-stamp'].hidden,false);
window.auditPackEntry='audit-plan';footer=node();api.mount(job,{footer});assert.equal(footer.children.length,1);
api.mount({number:'another'}, {footer:node()});assert.equal(nodes['ap-digital-stamp'].hidden,true);
console.log('Approval scope: menu visibility, legacy compatibility, separate documents, tab switching and job isolation passed');

const rejected={number:'2027-0004',documentReviews:{'audit-plan':{status:'rejected',note:'แก้ชื่อบริษัท\nแนบเอกสารให้ครบ',by:'admin',at:'2026-11-24T00:00:00Z'}}};
for(const entry of ['cert:audit-pack','audit-plan']){
 window.auditPackEntry=entry;api.mount(rejected,{footer:node()});const mark=nodes['ap-digital-stamp'].children[0];assert.equal(mark.type,'button');mark.onclick();const dialog=document.body.children.at(-1);assert(dialog.open);assert(dialog.children.some(n=>n.textContent==='แก้ชื่อบริษัท\nแนบเอกสารให้ครบ'));assert(dialog.children.some(n=>n.textContent?.includes('2027-0004')));dialog.children.at(-1).onclick();assert(dialog.removed);
}
api.mount({number:'legacy',auditPackStatus:'rejected',auditPackUpdatedAt:'2026-11-24T00:00:00Z'},{footer:node()});nodes['ap-digital-stamp'].children[0].onclick();assert(document.body.children.at(-1).children.some(n=>n.textContent==='รายการนี้ไม่ได้บันทึกเหตุผลที่ไม่อนุมัติไว้'));
console.log('Rejection details: both entry points, correct job/reason, close and missing-note fallback passed');
