import {fail} from './policy.mjs';

// Keep the inbox separate from the normal register. Never expose sibling jobs,
// NC evidence or the client dossier to a reviewer outside the audit team.
export function inboxRecord(record, ctx, who) {
  if (!record || record.requestCancellation || !who?.id) return null;
  const result = {id:record.id,company:record.company,_cloudRevision:record._cloudRevision,
    auditJobs:{}, ncRouting:{}, ncClosures:{}};
  for (const [slot, job] of Object.entries(record.auditJobs || {})) {
    if (job.status !== 'confirmed') continue;
    const drive = job.driveReport;
    const showDrive = drive && (ctx.GicDriveReport.recipient(drive.reviewerId) === who.id || drive.senderId === who.id);
    const showPdf = job.auditReport?.review?.reviewerId === who.id;
    if (!showDrive && !showPdf) continue;
    const row = {number:job.number, status:job.status, company:job.company, standards:job.standards};
    if (showPdf) row.auditReport = job.auditReport;
    if (showDrive) {
      row.driveReport = drive;
      const route = ctx.GicNCFlow.read(record,{slot,number:job.number});
      result.ncRouting[slot] = route;
      if (ctx.GicNCFlow.hasNoFindings({...job,ncRoute:route})) row.auditMajorNC = {reportMode:'none'};
      if (ctx.GicJobLifecycle.delivered(record,job)) row.delivery = {number:job.number,at:job.delivery.at};
      const closed = record.ncClosures?.[slot];
      if (closed) result.ncClosures[slot] = {number:closed.number,closed:closed.closed,correctedPdf:{id:closed.correctedPdf?.id}};
    }
    result.auditJobs[slot] = row;
  }
  return Object.keys(result.auditJobs).length ? result : null;
}

// A reviewer can submit a decision, never a replacement record.
export function applyDecision(before, ctx, input, id, at) {
  const {slot,channel,status,round,note,attachment,decisionDate} = input || {};
  if (!Object.hasOwn(before?.auditJobs || {},slot) || !['approved','rejected'].includes(status)) fail('ไม่พบรอบตรวจ',403);
  const job = before.auditJobs[slot];
  const updated = {...job};
  if (channel === 'drive') {
    updated.driveReport = ctx.GicDriveReport.transition(before,slot,{id,at,status,round,note,number:job.number});
  } else if (channel === 'pdf') {
    const review = ctx.GicReportReview.decide(before,job,round,status,attachment,decisionDate,id,at);
    updated.auditReport = {...job.auditReport,review};
  } else fail('ไม่พบประเภทเอกสาร',400);
  return {...before,auditJobs:{...before.auditJobs,[slot]:updated}};
}
