const {JSDOM} = require('jsdom');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = file => fs.readFileSync('dist/' + file, 'utf8');
const {window} = new JSDOM(read('dashboard.html'), {runScripts:'outside-only', url:'https://example.test/dashboard.html'});
const {document} = window;
let user = {id:'qa-1', username:'test-auditor', role:'Auditor'};
let permissions = {};
window.matchMedia = () => ({matches:false,addEventListener(){}});
window.GicWorkspace = {scrollTo(){}};
window.GicNCFlow = {labels:{}};
window.GicAccounts = {ready:Promise.resolve(), current:()=>user};
window.GicCloud = {cacheGet:()=>JSON.stringify({roles:permissions})};
for (const file of ['permissions.js','dashboard.js','permissions-ui.js']) window.eval(read(file));
const card = document.getElementById('dashboard-pack-shortcut');
const sync = () => window.dispatchEvent(new window.Event('gic-permissions-change'));
(async()=>{
  await window.GicAccounts.ready;
  assert.equal(card.hidden,false);
  assert.equal(card.disabled,true);
  assert.equal(document.querySelector('.greeting').textContent,'ยินดีต้อนรับ, test-auditor');
  for(const role of ['Manager','Admin','Staff']){
    user.role=role;
    sync();
    assert.ok(card.hidden && card.disabled);
  }
  permissions.Auditor={pack:{view:true,scope:'assigned'}};
  for(const role of ['Auditor','Freelance']){
    user.role=role;
    sync();
    assert.ok(!card.hidden && !card.disabled && !card.classList.contains('permission-hidden'));
    card.click();
    assert.equal(window.auditPackEntry,'cert:audit-pack');
    assert.equal(document.getElementById('audit-pack-panel').hidden,false);
    assert.equal(document.getElementById('dashboard-content').hidden,true);
    assert.equal(window.GicPermissions.can('pack','view',{}, {assignedUserIds:['qa-1']}),true);
    assert.equal(window.GicPermissions.can('pack','view',{}, {assignedUserIds:['qa-2']}),false);
    document.getElementById('back-dashboard').click();
    assert.equal(document.getElementById('dashboard-content').hidden,false);
    permissions[role]={pack:{view:false}};
    sync();
    assert.equal(card.disabled,true);
    card.click();
    assert.equal(document.getElementById('dashboard-content').hidden,false);
  }
  window.close();
  console.log('PASS dashboard Audit Pack visibility, permission changes, navigation, job scope and return');
})().catch(e=>{console.error(e);process.exitCode=1;});
