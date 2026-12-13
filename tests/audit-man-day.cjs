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
for (const file of ['audit-shared.js','audit-conflicts.js','audit.js']) w.eval(read(file));
const get = (id, i=0) => w.document.getElementById('audit-' + id + '--job-' + i);
const open = async () => {
  w.resetAuditJob();
  await w.openAuditJob(record.id, '1');
  assert.ok(get('manday-slider'), w.document.getElementById('audit-load-message').textContent);
};
const save = async () => {
  get('save').form.dispatchEvent(new w.Event('submit', {cancelable:true}));
  await new Promise(resolve => setImmediate(resolve));
  assert.match(get('message').textContent, /บันทึกฉบับร่างแล้ว/, w.document.getElementById('audit-batch-message').textContent);
};
(async () => {
  await open();
  const days = ['0','0.25','0.5','1','1.5','2','2.5','3'];
  assert.equal(get('manday-slider').parentElement.querySelector('.md-limit'), null);
  assert.equal(get('manday').value, days[0]);
  assert.equal(get('manday-slider').getAttribute('aria-valuetext'), '0 Man Day');
  await save();
  assert.equal(record.auditJobs['1'].manday, '0');
  await open();
  for (const [index, day] of days.entries()) {
    const slider = get('manday-slider');
    assert.equal(slider.labels[0].textContent, 'Man Day');
    assert.equal(Number(slider.max), days.length - 1);
    slider.value = index;
    slider.dispatchEvent(new w.Event('input', {bubbles:true}));
    assert.equal(get('manday').value, day);
    assert.equal(get('manday',1).value, days[0]);
    await save();
    assert.equal(record.auditJobs['1'].manday, day);
    await open();
    assert.equal(get('manday-slider').getAttribute('aria-valuetext'), day + ' Man Day');
    assert.equal(get('manday-slider').valueAsNumber, index);
  }
  for (const previous of ['', '3.75', '1.00', 'เดิม']) {
    record.auditJobs['1'].manday = previous;
    await open();
    if (previous === '') assert.equal(get('manday-slider').getAttribute('aria-valuetext'), '— Man Day');
    await save();
    assert.equal(record.auditJobs['1'].manday, previous);
  }
  const slider = get('manday-slider');
  const track = slider.parentElement;
  track.setPointerCapture = () => {};
  slider.getBoundingClientRect = () => ({left:100, width:200, height:50});
  function touch(type, clientX) {
    track.dispatchEvent(Object.assign(new w.Event(type), {
      pointerId:1, isPrimary:true, button:0, pointerType:'touch', clientX
    }));
  }
  touch('pointerdown', 300);
  touch('pointermove', 297);
  touch('lostpointercapture', 297);
  assert.equal(get('manday').value, 'เดิม');
  touch('pointerdown', 300);
  touch('pointerup', 300);
  touch('lostpointercapture', 300);
  assert.equal(get('manday').value, '3');
  touch('pointerdown', 300);
  touch('pointermove', 157);
  touch('pointerup', 157);
  touch('lostpointercapture', 157);
  assert.equal(get('manday').value, '0.5');
  await save();
  assert.equal(record.auditJobs['1'].manday, '0.5');
  touch('pointerdown', 157);
  touch('pointermove', 100);
  touch('pointerup', 100);
  touch('lostpointercapture', 100);
  await save();
  await open();
  assert.equal(get('manday').value, '0');
  assert.equal(get('manday-slider').getAttribute('aria-valuetext'), '0 Man Day');
  console.log('PASS: eight Man Day values saved and reopened, independent standards and original values retained');
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => w.close());
