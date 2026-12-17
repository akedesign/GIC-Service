const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require(process.env.JSDOM_PATH||'jsdom');
const read=file=>fs.readFileSync('dist/'+file,'utf8');
const dom=new JSDOM(read('dashboard.html'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://preview.example/dashboard.html'});
const w=dom.window,d=w.document;
const start=Date.parse('2026-12-01T00:00:00Z'),day=86400000;
const iso=n=>new Date(start+day*n).toISOString();
const first='ผู้ตรวจสอบคำขอ',last='ผู้ทวนสอบคำขอ';
const approved=when=>({revision:2,values:{f140:true,f145:true},signRequests:{
  [first]:{revision:2,status:'accepted',decidedAt:iso(0)},
  [last]:{revision:2,status:'accepted',decidedAt:iso(when)}
}});
const record={id:'270001',standards:['ISO','GHPs'],company:'Test',createdAt:iso(0)};
const sent={...record,workflowStatus:'submitted',submittedAt:iso(1)};
const completed={...sent,review:approved(3),updatedAt:iso(9)};
let now=start,records=[],timer,opened;
w.Date.now=()=>now;
w.setTimeout=(fn,ms)=>{timer={fn,ms};return 1;};
w.clearTimeout=()=>{timer=null;};
w.ResizeObserver=class {observe(){}};
d.fonts={addEventListener(){}};
w.GicSigning={all:async()=>records,version:review=>review.revision||1};
w.GicPermissions={can:(_,action,r)=>!r.hidden&&action==='view',moduleForPage:()=>null};
w.GicAuditPackList={create:()=>({select:jobs=>jobs})};
w.GicNCFlow={queues:()=>({followup:[],corrections:[],report:[],decisionReview:[],certificates:[]})};
w.openAuditJob=(...args)=>opened=args;
w.eval(read('audit.js').split('\n(()=>{\nconst $=')[0]);
w.eval(read('audit-workflow.js'));
w.eval(read('request-status.js'));
w.eval(read('audit-status.js'));
const state=w.GicRequestStatus.registerState;
const table=d.querySelector('#submitted-requests-panel table'),body=table.tBodies[0];
const audit=()=>d.querySelector('#audit-pending-table table');
const count=()=>d.getElementById('submitted-request-count').textContent;
function check(){
  assert.equal(d.getElementById('submitted-request-message').textContent,'');
  assert.equal(d.getElementById('audit-pack-message').textContent,'');
}
async function update(list){
  records=list;
  await w.refreshSubmittedRequests();
  check();
}
(async()=>{
  assert.equal(table.tHead.rows[0].lastElementChild.colSpan,2);
  assert.deepEqual([...table.tHead.rows[1].cells].slice(-2).map(c=>c.textContent),['ทบทวนคำขอ','รอออก Job']);
  await update([record,{...sent,id:'hidden',hidden:true},{...record,removedFromRequestQueueAt:iso(1)}]);
  assert.equal(count(),'1 คำขอ');
  assert.equal(body.rows.length,2);
  for(const row of body.rows){
    assert.equal(row.cells.length,12);
    assert.equal(row.cells[10].querySelector('select').value,'working');
    assert.equal(row.cells[11].textContent,'รอ');
    assert.equal(row.cells[11].querySelector('select'),null);
  }
  assert.equal(audit().tBodies[0].rows[0].cells[0].colSpan,11);
  await update([sent]);
  assert.equal(body.rows[0].cells[11].textContent,'ออก Job');
  assert.equal(body.rows[0].cells[10].querySelector('select').value,'working');
  assert.equal(timer,null);
  assert.equal(state({...record,review:approved(3)}).complete,false);
  assert.equal(state({...sent,review:approved(0)}).until,start+8*day);
  assert.equal(state(completed).until,start+10*day);
  assert.equal(state({...completed,submittedAt:null}).until,null);
  assert.equal(state({...completed,requestCancellation:{at:iso(5)}}).until,null);
  assert.equal(state({...completed,review:{...approved(3),revision:3}}).until,null);
  const stale=approved(3);
  stale.signRequests[last].revision=1;
  assert.equal(state({...sent,review:stale}).complete,false);
  stale.signRequests[last].status='superseded';
  assert.equal(state({...sent,review:stale}).complete,false);
  const manual=approved(2);
  delete manual.signRequests[last];
  manual.updatedAt=iso(4);
  assert.equal(state({...sent,review:manual}).until,start+11*day);
  manual.approvedAt=iso(2);
  manual.approvedRevision=1;
  assert.equal(state({...sent,review:manual}).complete,false);
  manual.approvedRevision=2;
  assert.equal(state({...sent,review:manual}).until,start+9*day);
  const before=JSON.stringify(completed);
  now=start+10*day-1;
  await update([completed]);
  assert.equal(count(),'1 คำขอ');
  assert.equal(body.rows[0].cells[10].querySelector('select').selectedOptions[0].textContent,'อนุมัติ');
  assert.equal(timer.ms,1);
  now++;
  await timer.fn();check();
  assert.equal(count(),'0 คำขอ');
  assert.equal(body.rows[0].cells[0].colSpan,12);
  assert.equal(timer,null);
  assert.equal(audit().tBodies[0].rows.length,2);
  assert.equal(audit().tBodies[0].rows[0].cells.length,11);
  assert.equal(audit().tHead.rows[0].lastElementChild.rowSpan,2);
  assert.equal(audit().tHead.rows[1].cells.length,4);
  assert.equal(d.getElementById('audit-pending-count').textContent,'1 คำขอ');
  audit().tBodies[0].rows[1].querySelector('button').click();
  assert.deepEqual(opened,['270001','2',false]);
  assert.equal(JSON.stringify(completed),before);
  await update([sent,{...record,id:'270002',review:approved(0)},completed]);
  assert.equal(count(),'2 คำขอ');
  assert.equal(body.rows.length,4);
  assert.equal(body.rows[0].cells[1].textContent,'270002');
  assert.equal(body.rows[0].cells[11].textContent,'รอ');
  assert.equal(timer,null);
  console.log('PASS: register submission, review, permission filtering, exact 7-day refresh, independent multi-standard Audit Job queue');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w.close());
