// Exercise the real Audit Job template and draft save path with an in-memory record.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync('dist/' + file, 'utf8');
const {window:w} = new JSDOM(read('dashboard.html'), {url:'https://example.test', runScripts:'outside-only'});
let record = {id:'test', standards:['A','B'], workflowStatus:'submitted', auditJobs:{}};
const request = result => {
  const q = {result:structuredClone(result)};
  queueMicrotask(() => q.onsuccess());
  return q;
};
const db = {
  transaction() {
    const tx = {
      objectStore:() => ({
        get:() => request(record),
        getAll:() => request([record]),
        put:updated => { record = structuredClone(updated); queueMicrotask(() => tx.oncomplete()); }
      }),
      abort:() => tx.onabort()
    };
    return tx;
  }
};
w.HTMLElement.prototype.scrollIntoView = () => {};
w.showPage = () => {};
w.readClients = () => [];
w.GicCloud = {database:() => db, cacheGet:() => null, numberFloor:() => 1};
w.GicAccounts = {auditContacts:() => [], current:() => ({id:'test'})};
w.GicJobHistory = {capture:(_, updated) => updated};
w.GicKpiPreview = {write:() => {}};
for (const file of ['audit-people.js','audit-shared.js','audit-conflicts.js','audit.js']) w.eval(read(file));
const get = (id, i=0) => w.document.getElementById('audit-' + id + '--job-' + i);
const open = async () => {
  w.resetAuditJob();
  await w.openAuditJob(record.id, '1');
  assert.ok(get('manday'), w.document.getElementById('audit-load-message').textContent);
};
const save = async () => {
  get('save').form.dispatchEvent(new w.Event('submit', {cancelable:true}));
  await new Promise(resolve => setImmediate(resolve));
  assert.match(get('message').textContent, /บันทึกฉบับร่างแล้ว/, w.document.getElementById('audit-batch-message').textContent);
};
(async () => {
  await open();
  assert.equal(get('manday-slider'), null);
  assert.equal(get('manday').labels[0].textContent, 'Man Day');
  assert.equal(get('manday').type, 'number');
  assert.equal(get('manday').inputMode, 'decimal');
  assert.equal(get('manday').value, '0');
  for (const day of ['0', '0.25', '0.75', '1.125', '3.75', '10', '']) {
    const input = get('manday');
    input.value = day;
    input.dispatchEvent(new w.Event('input', {bubbles:true}));
    assert.ok(input.validity.valid);
    assert.equal(get('manday',1).value, '0');
    await save();
    assert.equal(record.auditJobs['1'].manday, day);
    await open();
    assert.equal(get('manday').value, day);
  }
  for (const previous of ['1.00', 'เดิม']) {
    record.auditJobs['1'].manday = previous;
    await open();
    assert.equal(get('manday').value, previous);
    await save();
    assert.equal(record.auditJobs['1'].manday, previous);
  }
  async function reject(value, old) {
    get('manday').value = value;
    get('save').form.dispatchEvent(new w.Event('submit', {cancelable:true}));
    await new Promise(resolve => setImmediate(resolve));
    assert.match(get('message').textContent, /Man Day/);
    assert.equal(record.auditJobs['1'].manday, old);
  }
  await reject('abc', 'เดิม');
  get('manday').value = '4.5';
  await save();
  await open();
  await reject('-1', '4.5');
  console.log('PASS: manual decimal Man Day, independent standards, validation and legacy values');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => w.close());
