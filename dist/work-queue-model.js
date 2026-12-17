(() => {
  'use strict';
  const lifecycle = typeof module === 'object' ? require('./job-lifecycle.js') : window.GicJobLifecycle;
  const dayMs = 86400000;
  const dayNumber = time => Math.floor((time + 7 * 3600000) / dayMs);

  function deadlineDay(value) {
    const input = String(value || '').trim().replace(/[๐-๙]/g, c => c.charCodeAt(0) - 0x0e50);
    let parts = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(input);
    if (!parts) {
      const local = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(input);
      if (!local) return null;
      parts = [input, local[3], local[2], local[1]];
    }
    let year = Number(parts[1]);
    if (year >= 2400) year -= 543;
    const month = Number(parts[2]), day = Number(parts[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.getTime() / dayMs : null;
  }

  function jobTasks(record, job, slot) {
    if (!job || record.requestCancellation || job.status === 'cancelled' || lifecycle.delivered(record, job)) return [];
    const state = lifecycle.derive(record, job, slot);
    const lead = job.team?.['Lead Auditor'] || '';
    const base = {record, job, slot, number:state.number, company:state.company, owner:lead,
      group:'งานที่รับผิดชอบ', entry:state.entry, tab:state.tab, title:state.label};
    const reviews = {...job.documentReviews};
    if (!Object.hasOwn(reviews, 'audit-plan')) reviews['audit-plan'] = job.auditPlanReview || {status:job.auditPackStatus, at:job.auditPackUpdatedAt};
    const plan = reviews['audit-plan'];
    const rejected = Object.entries(reviews).filter(([key, review]) => lifecycle.documents[key] && review?.status === 'rejected');
    if (job.status === 'confirmed' && rejected.length) return rejected.map(([key, review]) => ({
      ...base, key, group:'ส่งกลับให้แก้ไข', title:'แก้ไข ' + lifecycle.documents[key][2],
      note:review.note, start:review.at, tab:lifecycle.documents[key][1], entry:'cert:audit-pack'
    }));
    const task = {...base, key:'stage-' + state.stage};
    const route = record.ncRouting?.[slot]?.number === job.number ? record.ncRouting[slot] : {};
    const closure = record.ncClosures?.[slot]?.number === job.number ? record.ncClosures[slot] : {};
    switch (state.stage) {
      case 1: Object.assign(task, {owner:'', accountId:job.createdById, start:job.createdAt, entry:'Audit Job'}); break;
      case 2:
        if (plan?.status === 'approved') {
          if (state.entry !== 'status:schedule') return [];
          Object.assign(task, {owner:'', pool:'ผู้ดำเนินการส่งกำหนดการ', start:state.scheduleAt || plan.at || job.auditPackUpdatedAt});
        }
        else if (job.auditPlanSubmittedAt) Object.assign(task, {owner:'', pool:'ผู้มีสิทธิ์ทวนสอบ', group:'รอทวนสอบ', title:'ทวนสอบ Audit Plan', start:job.auditPlanSubmittedAt, entry:'audit-plan'});
        else Object.assign(task, {title:'จัดทำ Audit Plan และยืนยันการตรวจ', start:job.confirmedAt});
        break;
      case 3: task.start = job.inProgressAt; break;
      case 4: {
        task.start = route.correctedAt || route.submittedAt;
        if (route.correctedAt) task.title = 'รอปิด NC';
        else {
          const nc = job.auditMajorNC;
          const due = (nc?.reports?.length ? nc.reports : [nc]).map(r => deadlineDay(r?.fields?.dueDate)).filter(Number.isFinite);
          if (due.length) task.deadline = Math.min(...due);
        }
        break;
      }
      case 5: task.start = (route.correctedAt || closure.correctedPdf?.id) && closure.closed
        ? [closure.updatedAt, route.correctedAt].filter(Boolean).sort().at(-1) : route.submittedAt;
        if (job.auditReport?.uploadedPdf) Object.assign(task, {title:'รอตรวจรายงาน', owner:'', pool:'ผู้ตรวจรายงาน', start:job.auditReport.uploadedPdf.uploadedAt || job.auditReport.updatedAt});
        break;
      case 6: Object.assign(task, {owner:'', pool:'ผู้ดำเนินการออกใบรับรอง', start:lifecycle.driveApprovedAt(job)||reviews.report?.at}); break;
    }
    return [task];
  }

  function collect(records) {
    const tasks = [];
    for (const record of records) {
      if (record.requestCancellation || record.kind === 'impartiality-meeting') continue;
      for (const [slot, job] of Object.entries(record.auditJobs || {})) tasks.push(...jobTasks(record, job, slot));
      if (record.workflowStatus === 'rejected' || record.requestStageCompletedAt) continue;
      for (const sign of Object.values(record.review?.signRequests || {})) {
        if (!sign || sign.revision !== (record.review.revision || 1)) continue;
        const base = {record, number:'คำขอ ' + record.id, company:record.company, entry:'status:requests', tab:0};
        if (sign.status === 'pending') tasks.push({...base, key:sign.id, sign, owner:sign.recipient, group:'รอทวนสอบ', title:sign.role, start:sign.createdAt});
        if (sign.status !== 'rejected') continue;
        const notice = record.review.correctionNotices?.find(n => n.id === 'signature-return:' + sign.id);
        if (notice) tasks.push({...base, key:notice.id, correction:true, accountId:notice.recipientId, group:'ส่งกลับให้แก้ไข', title:'แก้ไขเอกสารคำขอ', note:notice.note, start:notice.createdAt});
      }
    }
    return tasks;
  }
  function oldest(a,b) {
    const time = t => Number.isFinite(Date.parse(t.start)) ? Date.parse(t.start) : Infinity;
    return time(a) - time(b) || String(a.number).localeCompare(String(b.number), 'th', {numeric:true});
  }
  function waitDays(task, now = Date.now()) {
    const start = Date.parse(task.start);
    return Number.isFinite(start) ? Math.max(0, dayNumber(now) - dayNumber(start)) : null;
  }
  const api = {collect, oldest, waitDays, dayNumber, deadlineDay};
  if (typeof module === 'object') module.exports = api;
  if (typeof window !== 'undefined') window.GicWorkQueueModel = api;
})();
