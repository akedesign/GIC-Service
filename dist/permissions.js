(()=>{
'use strict';
const KEY='gic-service.permissions.v1',roles=['Manager','Admin','Staff','Auditor','Freelance'];
const modules=[
 ['teamPresence','สถานะการทำงานของทีม',['view','edit'],false],
 ['annualKpi','ดู KPI รายปี',['view'],false],
 ['progress','ติดตามความคืบหน้างาน',['view'],true],
 ['clients','ทะเบียนลูกค้า',['view','create','edit'],false],['requests','ข้อมูลคำขอ',['view','create','edit'],false],
 ['jobs','Audit Job / จัดทีมตรวจ',['view','create','edit'],true],['pack','Audit Pack / เอกสาร',['view','edit'],true],
 ['plan','Audit Plan — พิจารณาเอกสาร',['view','approve'],true],['schedule','ส่งกำหนดการ',['view','edit'],true],
 ['ongoing','อยู่ระหว่างดำเนินการ',['view','edit'],true],['nc','ติดตาม NC',['view','edit'],true],
 ['corrections','แก้ไขข้อบกพร่อง',['view','edit'],true],['reports','รายงานการตรวจประเมิน',['view','edit'],true],
 ['certificates','ออกใบรับรอง / หนังสือ',['view','edit'],true],['delivery','สถานะการจัดส่ง',['view','edit'],true],
 ['impartiality','ทะเบียนไม่มีส่วนได้ส่วนเสีย',['view','edit'],true],['finance','การเงินบริษัท',['view','create','edit'],false],
 ['users','จัดการผู้ใช้งาน',['view','create','edit'],false]
].map(([id,label,actions,scoped])=>({id,label,actions,scoped}));
const pages={'ลูกค้าเก่า':'clients',renewals:'clients','job-progress':'progress','การรับรองระบบงาน':'clients','ทะเบียนลูกค้า':'clients','ทะเบียนคำขอ':'requests','cert:request-number':'requests','status:requests':'requests','Audit Job':'jobs','status:audit-job':'jobs','cert:audit-log':'jobs','job-calendar':'jobs','cert:audit-pack':'pack','audit-plan':'plan','status:schedule':'schedule','status:in-progress':'ongoing','status:nc-followup':'nc','status:corrections':'corrections','status:audit-report':'reports','status:audit-report-notice':'reports','status:report-review':'reports','status:decision-review':'reports','cert:audit-report':'reports','status:certificates':'certificates','cert:certificate':'certificates','status:delivery':'delivery','cert:impartiality':'impartiality','ใบเสนอราคา':'finance','ใบแจ้งหนี้':'finance','ใบกำกับภาษี':'finance','ใบกำกับภาษี/ใบเสร็จรับเงิน':'finance'};
const actor=()=>window.GicAccounts?.current();
function defaults(){const result={};for(const role of roles){result[role]={};for(const m of modules){const internal=['Manager','Admin'].includes(role);const staff=['clients','requests','jobs','pack','ongoing','nc','corrections','reports','impartiality'].includes(m.id);const free=['pack','ongoing','nc','reports','impartiality'].includes(m.id);const allowed=internal||(role==='Staff'&&staff)||(role==='Freelance'&&free);const row={scope:m.scoped&&!internal?'assigned':'all',view:false,create:false,edit:false,approve:false};for(const a of m.actions)row[a]=allowed||(role==='Staff'&&m.id==='schedule'&&a==='view');if(['finance','teamPresence','annualKpi'].includes(m.id)&&role!=='Manager')for(const a of m.actions)row[a]=false;result[role][m.id]=row;}}return result;}
function read(){const base=defaults();let saved;try{saved=JSON.parse(GicCloud.cacheGet(KEY)||'null');}catch{throw Error('อ่านการตั้งค่าสิทธิ์ไม่สำเร็จ');}if(saved?.roles)for(const role of roles)for(const m of modules){const row=saved.roles[role]?.[m.id];if(row)base[role][m.id]={...base[role][m.id],...row};}base.Manager=defaults().Manager;for(const role of ['Staff','Auditor','Freelance'])base[role].finance={scope:'all',view:false,create:false,edit:false,approve:false};return {revision:saved?.revision||0,roles:base,updatedAt:saved?.updatedAt||null,by:saved?.by||'',noSelfApproval:saved?.noSelfApproval!==false};}
function manager(){if(actor()?.role!=='Manager')throw Error('เฉพาะ Manager เท่านั้นที่จัดการสิทธิ์การเข้าถึงได้');}
function settings(){manager();return structuredClone(read());}
async function save(rolesInput,expected,noSelfApproval){manager();const run=async()=>{manager();const old=read();if(old.revision!==expected)throw Error('สิทธิ์ถูกแก้ไขจากหน้าอื่น กรุณาปิดและเปิดใหม่');const next=defaults();for(const role of roles.filter(r=>r!=='Manager'))for(const m of modules){const value=rolesInput?.[role]?.[m.id];if(!value||!['all','assigned'].includes(value.scope)||(!m.scoped&&value.scope!=='all'))throw Error('ขอบเขตสิทธิ์ไม่ถูกต้อง');const row={scope:value.scope,view:false,create:false,edit:false,approve:false};for(const a of m.actions){if(typeof value[a]!=='boolean')throw Error('ค่าสิทธิ์ไม่ถูกต้อง');row[a]=value[a];}if(!row.view)row.create=row.edit=row.approve=false;if((m.id==='finance'&&role!=='Admin')||(['users','teamPresence','annualKpi'].includes(m.id)&&!['Admin','Manager'].includes(role)))row.view=row.create=row.edit=row.approve=false;next[role][m.id]=row;}const result={revision:old.revision+1,roles:next,noSelfApproval:!!noSelfApproval,updatedAt:new Date().toISOString(),by:actor().username};await GicCloud.setting('permissions',result);window.dispatchEvent(new Event('gic-permissions-change'));return result;};return navigator.locks?navigator.locks.request(KEY,run):run();}
const norm=v=>String(v||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase();
function assigned(record,job){const u=actor();if(!u)return false;const item=job||record;if(item?.createdById===u.id||(item?.assignedUserIds||[]).includes(u.id))return true;const names=new Set([u.auditName,u.username].filter(Boolean).map(norm));const match=j=>Object.values(j?.team||{}).some(n=>names.has(norm(n)))||(j?.assignedUserIds||[]).includes(u.id)||j?.createdById===u.id;return job?match(job):match(record)||Object.values(record?.auditJobs||{}).some(match);}
function can(id,action='view',record,job){const u=actor();if(!u||!modules.some(m=>m.id===id))return false;if(['users','teamPresence','annualKpi'].includes(id)&&!['Manager','Admin'].includes(u.role))return false;const permissions=read().roles[u.role];if(id==='annualKpi'&&!permissions?.teamPresence?.view)return false;const rule=permissions?.[id];return !!rule?.view&&!!rule[action]&&(!record&&!job||rule.scope==='all'||assigned(record,job));}
// Staff may start an approved job within their schedule scope without editing its documents.
function selfApprovalBlocked(job,u){
 return u.role!=='Admin'&&read().noSelfApproval&&[job.auditPlanSubmittedBy,job.auditPlan?.savedBy,job.auditConfirmation?.savedBy].filter(Boolean).some(n=>norm(n)===norm(u.username));
}
function canReviewPlan(record,job){return can('plan','approve',record,job)&&!selfApprovalBlocked(job,actor());}
function canBeginSchedule(record,job){
 return can('schedule',actor()?.role==='Staff'?'view':'edit',record,job)&&window.GicAuditWorkflow.scheduleState(record,job).ready;
}
function assert(id,action='view',record,job){if(!can(id,action,record,job))throw Error('ไม่มีสิทธิ์'+({view:'เข้าถึง',create:'เพิ่ม',edit:'แก้ไข',approve:'อนุมัติ'}[action]||'ดำเนินการ')+'ข้อมูลส่วนนี้ หรือไม่ได้รับมอบหมายงาน');}
function moduleForPage(page){return page==='cert:audit-pack-detail'?(pages[window.auditPackEntry]||'pack'):pages[page];}
function canRenewals(action='view'){return ['Admin','Manager'].includes(actor()?.role)&&can('clients',action);}
function canPage(page){if(page==='referrals')return !!window.GicReferralModel?.allowed(actor())&&can('jobs','view');if(page==='cert:audit-pack-detail'&&window.auditPackEntry==='report-inbox')return !!actor();if(page==='renewals'||page==='ลูกค้าเก่า')return canRenewals();if(page==='ลางาน')return ['Manager','Admin','Staff'].includes(actor()?.role);const m=moduleForPage(page);return !m?!!actor():can(m);}
let currentPage='Dashboard';
function beforePage(page){if(!canPage(page)){alert('คุณไม่มีสิทธิ์เข้าถึงเมนูนี้');return false;}currentPage=page;return true;}
function filterRecords(rows,module){
 const assignedOnly=module&&read().roles[actor()?.role]?.[module]?.scope==='assigned';
 return rows.flatMap(r=>{
  if(module&&!can(module,'view',r))return [];
  if(module&&!assignedOnly)return [r];
  const jobs=Object.fromEntries(Object.entries(r.auditJobs||{}).filter(([,j])=>
   module?can(module,'view',r,j):modules.some(m=>m.scoped&&can(m.id,'view',r,j))
  ));
  if(!module&&!can('requests','view',r)&&!Object.keys(jobs).length)return [];
  const safe={...r,auditJobs:jobs};
  // Preserve a pending sibling's hold without exposing any of its fields.
  if(Object.keys(jobs).length<Object.keys(r.auditJobs||{}).length&&window.GicAuditWorkflow){
   const held=Object.values(jobs).filter(j=>j.status==='confirmed'&&window.GicAuditWorkflow.approved(j)&&!window.GicAuditWorkflow.scheduleState(r,j).ready);
   if(held.length)safe._scheduleHolds=held.map(j=>j.number);
  }
  if(r.jobHistory)safe.jobHistory=r.jobHistory.filter(e=>jobs[e.jobSlot]||actor()?.role==='Manager');
  for(const key of ['auditEvidence','ncRouting','ncClosures','impartialityDocuments','impartialitySubmissions'])if(r[key])safe[key]=Object.fromEntries(Object.entries(r[key]).filter(([slot])=>jobs[slot]));
  return [safe];
 });
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function canFinishReport(record,job){
 return ['Admin','Manager'].includes(actor()?.role)&&can('reports','edit',record,job)&&can('certificates','edit',record,job);
}
function assertMutation(before,after){
 const u=actor();if(!u)throw Error('กรุณาเข้าสู่ระบบใหม่');
 const entry=moduleForPage(window.auditPackEntry);
 for(const slot of new Set([...Object.keys(before.auditJobs||{}),...Object.keys(after.auditJobs||{})])){
  const a=before.auditJobs?.[slot],b=after.auditJobs?.[slot];if(same(a,b))continue;
  if(!b){manager();continue;}if(!a){assert('jobs','create',before);if(b.driveSteps||b.reportCompletion)throw Error('กรุณายืนยันงานก่อนบันทึกเอกสาร');continue;}
  if(!same(a.reportCompletion,b.reportCompletion)){
   const expected=window.GicNCFlow.finishReport(before,slot,b.reportCompletion,b.reportCompletion?.at);
   if(!same(expected.auditJobs[slot],b)||!same(before.ncRouting?.[slot],after.ncRouting?.[slot])||
      !same(before.ncClosures?.[slot],after.ncClosures?.[slot])||after.requestCancellation)
    throw Error('ข้อมูลการทบทวนรายงานเปลี่ยนแล้ว กรุณาเปิดใหม่');
   continue;
  }
  if(!same(a.driveSteps,b.driveSteps)){
   const changed=Object.keys(b.driveSteps||{}).filter(k=>!same(a.driveSteps?.[k],b.driveSteps[k]));
   const key=changed[0];
   if(changed.length!==1||a.driveSteps?.[key])throw Error('ไม่สามารถเปลี่ยนเวลาที่บันทึกไว้แล้ว');
   assert(key==='report'?'reports':'pack','edit',before,a);
   if(entry&&entry!=='plan'&&entry!=='pack')assert(entry,'edit',before,a);
   const expected=window.GicAuditWorkflow.completeDriveStep(before,slot,a.number,key,u,b.driveSteps[key]?.at);
   if(!same(expected.auditJobs[slot],b))throw Error('ข้อมูลของงานเปลี่ยนแล้ว กรุณาเปิดใหม่');
   continue;
  }
  if(!same(a.driveReport,b.driveReport)){
   GicDriveReport.assertChange(before,slot,b.driveReport);
   if(!same({...a,driveReport:b.driveReport},b))throw Error('ข้อมูลของงานเปลี่ยนแล้ว กรุณาเปิดใหม่');
   continue;
  }
  if(!same(a.auditReport?.review,b.auditReport?.review)){
   const next=b.auditReport?.review,event=next?.events?.at(-1);
   if(!event?.id||!Number.isFinite(Date.parse(event.at)))throw Error('ข้อมูลการพิจารณาไม่ครบ');
   const expected=next.status==='pending'
    ?GicReportReview.submit(before,a,next.fileId,next.reviewerId,event.id,event.at)
    :GicReportReview.decide(before,a,next.round,next.status,next.attachment,next.decisionDate,event.id,event.at);
   if(!same({...a,auditReport:{...a.auditReport,review:expected}},b))throw Error('ข้อมูลรายงานเปลี่ยนแล้ว กรุณาเปิดใหม่');
   continue;
  }
  if(a.auditReport?.review&&GicReportReview.locked(a.auditReport)&&!same(a.auditReport,b.auditReport))throw Error('รายงานฉบับนี้ถูกส่งพิจารณาแล้ว');
  if(!a.inProgressAt && b.inProgressAt){
   if(!canBeginSchedule(before,a))throw Error('ไม่มีสิทธิ์ส่งกำหนดการ หรือยังอนุมัติไม่ครบกลุ่ม');
   const target={slot,number:a.number};
   const expected=window.GicAuditWorkflow.begin(before,target,b.inProgressAt,u.username);
   if(same(expected.auditJobs[slot],b))continue;
  }
  const decision=b.documentReviews?.['audit-plan']||b.auditPlanReview;
  if(!same(a.documentReviews,b.documentReviews)||!same(a.auditPlanReview,b.auditPlanReview)||a.auditPackStatus!==b.auditPackStatus){if(['approved','rejected'].includes(decision?.status||b.auditPackStatus)){assert('plan','approve',before,a);if(selfApprovalBlocked(a,u))throw Error('ไม่สามารถพิจารณาเอกสารที่ตนเองจัดทำหรือส่งตรวจได้');}else assert('pack','edit',before,a);}
  if(a.inProgressAt!==b.inProgressAt)assert('schedule','edit',before,a);
  for(const key of ['auditPlan','auditConfirmation','auditChecklist','auditAttendance','auditDataConfirmation','auditReport','auditMatrix','auditImpartiality','auditPhotoPermission','auditMajorNC'])if(!same(a[key],b[key])){const m=key==='auditReport'?'reports':'pack';assert(m,'edit',before,a);if(entry&&entry!=='plan'&&entry!=='pack')assert(entry,'edit',before,a);if(['audit-plan','status:schedule'].includes(window.auditPackEntry)&&['auditPlan','auditConfirmation'].includes(key))throw Error('หน้านี้ใช้ตรวจสอบเอกสารเท่านั้น');}
  if(a.auditPlanSubmittedAt!==b.auditPlanSubmittedAt)assert('pack','edit',before,a);
  if(!same(a.delivery,b.delivery))assert('delivery','edit',before,a);
  const ignored=new Set(['delivery','updatedAt','auditPlan','auditConfirmation','auditChecklist','auditAttendance','auditDataConfirmation','auditReport','auditMatrix','auditImpartiality','auditPhotoPermission','auditMajorNC','documentReviews','auditPlanReview','auditPlanReviewHistory','auditPackStatus','auditPackUpdatedAt','auditPlanSubmittedAt','auditPlanSubmittedBy','inProgressAt','inProgressBy']);
  if(Object.keys({...a,...b}).some(k=>!ignored.has(k)&&!same(a[k],b[k])))assert('jobs','edit',before,a);
 }
 for(const [key,m] of [['auditEvidence','pack'],['ncRouting','pack'],['ncClosures','nc'],['impartialitySubmissions','impartiality']])if(!same(before[key],after[key]))for(const slot of new Set([...Object.keys(before[key]||{}),...Object.keys(after[key]||{})]))if(!same(before[key]?.[slot],after[key]?.[slot]))assert(m,'edit',before,before.auditJobs?.[slot]);
 if(!same(before.requestCancellation,after.requestCancellation))assert('requests','edit',before);
 if(!same(before.review,after.review))assert('requests','edit',before);
 if(before.removedFromRequestQueueAt!==after.removedFromRequestQueueAt)manager();
}
function canViewDataOverview(){return ['Manager','Admin','Staff'].includes(window.GicAccounts.current()?.role);}
window.GicPermissions=Object.freeze({canRenewals,canViewDataOverview,KEY,roles,modules,pages,settings,save,currentPage:()=>currentPage,can,canReviewPlan,canBeginSchedule,assert,assigned,canPage,beforePage,moduleForPage,filterRecords,canFinishReport,assertMutation,manager});
})();
