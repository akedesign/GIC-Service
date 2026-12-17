// Metadata only: attachments, form contents, signature images and GPS never enter the KPI ledger.
(() => {
  'use strict';
  const phases = {plan:'ส่ง Audit Plan', report:'ส่ง Audit Report', delivery:'จัดส่งและปิดงาน'};
  const day = at => new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0,10);
  const validDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
  function jobKey(record, slot) {
    const job = record.auditJobs?.[slot];
    return JSON.stringify([String(record.id),record.createdAt || '',String(slot),job?.createdAt || job?.number || '']);
  }
  function jobs(records) {
    return records.flatMap(r => Object.entries(r.auditJobs || {}).filter(([,j]) => j.number && j.status === 'confirmed' && !r.requestCancellation && !j.delivery?.at)
      .map(([slot,j]) => ({key:jobKey(r,slot), number:j.number, company:j.company || r.company || '', submitted:{plan:!!j.auditPlanSubmittedAt,report:!!(j.auditReport?.uploadedPdf||j.driveSteps?.report?.at),delivery:!!j.delivery?.at}})));
  }
  function changes(before, after, user, at) {
    const output=[];
    const emit=(label, extras={}) => output.push({at, actor:user.id, name:user.username, ref:String(after?.id || before?.id || ''), label, ...extras});
    if (!after) { emit('ลบคำขอ'); for(const [slot,j] of Object.entries(before?.auditJobs||{}))emit('นำงานตรวจออก',{kind:'cancel',job:jobKey(before,slot),number:j.number}); return output; }
    if (after.kind === 'impartiality-meeting') { emit('บันทึกหนังสือแสดงความไม่มีส่วนได้ส่วนเสีย'); return output; }
    for (const [slot,j] of Object.entries(after.auditJobs || {})) {
      const old=before?.auditJobs?.[slot] || {};
      const facts={job:jobKey(after,slot),number:j.number || '',ref:String(after.id)};
      const add=(label,extra={})=>emit(label,{...facts,...extra});
      if (!before?.auditJobs?.[slot] || old.status!==j.status) add(j.status==='cancelled'?'ยกเลิกงานตรวจ':'บันทึกสถานะงานตรวจ',{kind:j.status==='cancelled'?'cancel':'activity'});
      if (j.auditPlanSubmittedAt && j.auditPlanSubmittedAt!==old.auditPlanSubmittedAt) add(phases.plan,{kind:'submit',phase:'plan'});
      const file=j.auditReport?.uploadedPdf;
      if (file?.id && file.id!==old.auditReport?.uploadedPdf?.id) add(phases.report,{kind:'submit',phase:'report'});
      for (const [key,label] of Object.entries({checklist:'Audit Check list',attendance:'ลงชื่อผู้เข้าร่วมประชุม','photo-permission':'ขอถ่ายภาพ',report:'Audit Report',matrix:'Audit Matrix'})) {
        if (!j.driveSteps?.[key]?.at || old.driveSteps?.[key]) continue;
        add('ดำเนินการแล้ว · '+label,key==='report' && !file ? {kind:'submit',phase:'report'} : {kind:'activity'});
      }
      if (old.auditReport?.uploadedPdf && !file && !j.driveSteps?.report) add('ถอน Audit Report',{kind:'withdraw',phase:'report'});
      if (j.delivery?.at && j.delivery.at!==old.delivery?.at) add(phases.delivery,{kind:'submit',phase:'delivery'});
      for (const [key,r] of Object.entries({...((j.auditPlanReview && {'audit-plan':j.auditPlanReview}) || {}),...j.documentReviews})) {
        const prior=old.documentReviews?.[key] || (key==='audit-plan'?old.auditPlanReview:null);
        if (!['approved','rejected'].includes(r?.status) || (r.status===prior?.status && r.at===prior?.at)) continue;
        add((r.status==='approved'?'ทวนผ่าน':'ส่งกลับแก้ไข')+' · '+key,{kind:'review',phase:({'audit-plan':'plan',report:'report'})[key] || key,result:r.status});
      }
      for (const [key,label] of Object.entries({auditPlan:'Audit Plan',auditConfirmation:'ยืนยันการตรวจ',auditChecklist:'Checklist',auditAttendance:'การประชุม',auditMatrix:'Audit Matrix',auditMajorNC:'รายงานข้อบกพร่อง',auditImpartiality:'ความไม่มีส่วนได้ส่วนเสีย',auditPhotoPermission:'ขอถ่ายภาพ',auditDataConfirmation:'ยืนยันข้อมูล'})) {
        if (j[key]?.updatedAt && j[key].updatedAt!==old[key]?.updatedAt) add('บันทึก '+label);
      }
      if (j.inProgressAt && j.inProgressAt!==old.inProgressAt) add('เริ่มตรวจประเมิน');
      if (after.requestCancellation && !before?.requestCancellation) add('ยกเลิกคำขอ',{kind:'cancel'});
    }
    for (const [slot,j] of Object.entries(before?.auditJobs || {})) {
      if (!after.auditJobs?.[slot]) emit('นำงานตรวจออก',{kind:'cancel',job:jobKey(before,slot),number:j.number});
    }
    for(const [role,item] of Object.entries(after.review?.signRequests||{})){
      const old=before?.review?.signRequests?.[role];
      if(item.status!==old?.status || item.id!==old?.id)emit((({accepted:'ลงนาม',rejected:'ส่งกลับแก้ไข',pending:'ส่งขอลงนาม'})[item.status]||'ปรับปรุงการลงนาม')+' · '+role);
    }
    for(const [slot,route] of Object.entries(after.ncRouting||{})){
      for(const [key,label] of Object.entries({submittedAt:'ส่งผลข้อบกพร่อง',correctedAt:'ส่งงานแก้ไขข้อบกพร่อง'}))
        if(route[key] && route[key]!==before?.ncRouting?.[slot]?.[key])emit(label,{number:route.number});
    }
    if (!output.length) emit(!before?'สร้างคำขอ':after.workflowStatus!==before.workflowStatus?'เปลี่ยนสถานะคำขอ':after.review?.revision!==before.review?.revision?'บันทึกการทวนคำขอ':'บันทึกงานในคำขอ');
    return output;
  }
  // A historical snapshot establishes state, never the identity of an employee who performed work.
  function historical(records) {
    const events=[];
    for (const record of records) for (const e of record.jobHistory || []) {
      if (!Number.isFinite(Date.parse(e.occurredAt))) continue;
      if(e.source==='legacy-snapshot'){
        for(const [phase,key] of [['plan','audit-plan'],['report','report']]){
          const previous=e.current?.reviews?.[key] || (phase==='plan'?e.current?.planReview:null);
          if(['approved','rejected'].includes(previous?.status))events.push({origin:e.eventId,at:e.occurredAt,job:JSON.stringify([String(record.id),record.createdAt||'',String(e.jobSlot),e.current?.createdAt||e.jobNumber||'']),phase,kind:'prior-review'});
        }
        continue;
      }
      if(!e.actor?.id)continue;
      const base={origin:e.eventId,at:e.occurredAt,actor:e.actor.id,name:e.actor.username,job:JSON.stringify([String(record.id),record.createdAt || '',String(e.jobSlot),e.current?.createdAt || e.previous?.createdAt || e.jobNumber || '']),ref:String(record.id),number:e.jobNumber || '',label:e.current?.label || 'เปลี่ยนแปลงงานตรวจ'};
      const before=e.previous || {}, after=e.current || {};
      if (after.submittedAt && after.submittedAt!==before.submittedAt) events.push({...base,kind:'submit',phase:'plan',label:phases.plan});
      else if (after.tone==='completed' && before.tone!=='completed') events.push({...base,kind:'submit',phase:'delivery',label:phases.delivery});
      else events.push(base);
      for (const [phase,key] of [['plan','audit-plan'],['report','report']]) {
        const review=s=>s.reviews?.[key] || (phase==='plan'?s.planReview:null);
        const r=review(after), prior=review(before);
        if (['approved','rejected'].includes(r?.status) && (r.status!==prior?.status || r.at!==prior?.at)) events.push({...base,kind:'review',phase,result:r.status,label:'ทวนเอกสาร · '+phases[phase]});
      }
    }
    return events;
  }
  function validatePlan(input, people, choices, today) {
    const person=people.find(p=>p.id===input.employee && !p.disabled),job=choices.find(j=>j.key===input.job);
    if (!person || !job || !Object.hasOwn(phases,input.phase) || job.submitted[input.phase]) throw Error('เลือกพนักงานและขั้นตอนที่ยังไม่ได้ส่งงาน');
    if (!validDay(input.due) || input.due<today) throw Error('กำหนดส่งต้องเป็นวันนี้หรือวันถัดไป');
    return {id:JSON.stringify([job.key,input.phase]),job:job.key,number:job.number,employee:person.id,name:person.username,phase:input.phase,due:input.due};
  }
  function report(data, year, person, today) {
    const start=year+'-01-01', end=[year+'-12-31',today].sort()[0];
    const history=data.events.filter(e=>e.at && day(e.at)<=end).sort((a,b)=>a.at.localeCompare(b.at));
    const byTask=new Map(), cancelled=new Set();
    for (const e of history) {
      if (e.kind==='cancel') cancelled.add(e.job);
      if (!e.phase) continue;
      const key=JSON.stringify([e.job,e.phase]);
      if (!byTask.has(key)) byTask.set(key,[]);
      byTask.get(key).push(e);
    }
    const matches=id=>!person || person===id;
    const members=new Map();
    const row=(id,name)=>{
      if (!members.has(id)) members.set(id,{id,name:name || id,planned:0,timely:0,done:0,reviewed:0,passed:0});
      return members.get(id);
    };
    for (const p of data.people) if(matches(p.id)) row(p.id,p.username);
    const months=Array.from({length:12},()=>({planned:0,timely:0}));
    const evidence=[];
    for (const plan of data.plans) {
      if (!matches(plan.employee) || plan.due<start || plan.due>end || cancelled.has(plan.job)) continue;
      const r=row(plan.employee,plan.name), month=months[Number(plan.due.slice(5,7))-1];
      const chain=byTask.get(plan.id)||[];
      const withdrawal=chain.filter(e=>e.kind==='withdraw').at(-1);
      const submission=chain.find(e=>e.kind==='submit' && e.actor===plan.employee && e.at>=plan.created && (!withdrawal || e.at>withdrawal.at));
      r.planned++; month.planned++;
      if (submission) {r.done++; if(day(submission.at)<=plan.due){r.timely++; month.timely++;}}
      evidence.push({...plan,completed:submission?.at});
    }
    const quality=[];
    for (const chain of byTask.values()) {
      const first=chain.find(e=>e.kind==='review'||e.kind==='prior-review');
      if (!first || first.kind==='prior-review' || day(first.at)<start || cancelled.has(first.job)) continue;
      const submitted=chain.slice(0,chain.indexOf(first)).filter(e=>['submit','withdraw'].includes(e.kind)).at(-1);
      if (submitted?.kind!=='submit' || !matches(submitted.actor)) continue;
      const r=row(submitted.actor,submitted.name);r.reviewed++;
      if(first.result==='approved')r.passed++;
      quality.push({...first,employee:submitted.actor,name:submitted.name});
    }
    const totals={planned:0,timely:0,done:0,reviewed:0,passed:0};
    for (const r of members.values()){
      for (const k in totals) totals[k]+=r[k];
      r.score=r.planned && r.reviewed ? Math.round(40*r.timely/r.planned+35*r.passed/r.reviewed+25*r.done/r.planned) : null;
    }
    const events=history.filter(e=>e.actor && matches(e.actor) && day(e.at)>=start).reverse();
    for (const e of events) row(e.actor,e.name);
    return {totals,members:[...members.values()],months,evidence,quality,events};
  }
  function journal(before,after,user,at) {
    const covered=(after?.jobHistory || []).slice(before?.jobHistory?.length || 0).map(e=>e.eventId);
    const events=changes(before,after,user,at);
    if(events.length && covered.length)events[0].covered=covered;
    return events;
  }
  function mergeHistory(archive,old) {
    const covered=new Set(archive.flatMap(e=>e.covered||[]));
    const unique=new Map();
    for(const e of old)if(!covered.has(e.origin))unique.set(JSON.stringify([e.origin,e.job,e.at,e.actor,e.kind,e.phase]),e);
    return [...archive,...unique.values()];
  }
  const model={day,phases,jobs,changes,journal,mergeHistory,historical,validatePlan,report};
  if(typeof module!=='undefined') module.exports=model;
  if(typeof window!=='undefined') window.GicKpiModel=model;
})();
