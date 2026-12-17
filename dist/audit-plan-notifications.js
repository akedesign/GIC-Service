(()=>{
'use strict';
const READ_KEY='gic-service.audit-plan-notification-reads.v1';
const norm=value=>String(value||'').normalize('NFC').replace(/\s+/g,' ').trim();
function stamp(job,review){
 if(review.status!=='rejected')return review;
 const name=norm(job.team?.['Lead Auditor']);
 const matches=(window.GicAccounts?.auditContacts()||[]).filter(p=>norm(p.name)===name);
 return {...review,notification:{id:crypto.randomUUID(),recipientId:matches.length===1?matches[0].id:null,recipientName:name}};
}
function isLead(job,actor){return !!actor?.id&&!!norm(job.team?.['Lead Auditor'])&&[actor.auditName,actor.username].some(n=>norm(n)===norm(job.team['Lead Auditor']));}
function reads(){try{return JSON.parse(GicCloud.cacheGet(READ_KEY)||'{}');}catch{return {};}}
function collect(rows,actor=window.GicAccounts?.current()){
 if(!actor?.id)return [];
 const seen=new Set(),read=reads(),items=[];
 for(const record of rows)for(const [slot,job] of Object.entries(record.auditJobs||{})){
  if(!isLead(job,actor))continue;
  const current=job.documentReviews?.['audit-plan']||job.auditPlanReview;
  for(const review of [...(job.auditPlanReviewHistory||[]),current].filter(Boolean)){
   if(review.status!=='rejected'||!review.at)continue;
   const recipient=review.notification;
   if(recipient?.recipientId&&recipient.recipientId!==actor.id)continue;
   if(recipient&&!recipient.recipientId&&norm(recipient.recipientName)!==norm(job.team['Lead Auditor']))continue;
   const id=recipient?.id||`audit-plan:${record.id}:${slot}:${review.at}`;
   if(seen.has(id))continue;seen.add(id);
   items.push({id,type:'audit-plan-rejected',requestId:record.id,slot,number:job.number,company:record.company,createdAt:review.at,note:review.note||'ไม่ได้ระบุเหตุผล',by:review.by||'ผู้พิจารณา',recipientId:actor.id,read:!!read[actor.id]?.[id],status:'rejected'});
  }
 }
 return items;
}
function schedules(rows){
 const actor=window.GicAccounts?.current();
 const items=window.GicAuditWorkflow.scheduleNotices(rows,actor,window.GicPermissions);
 const seen=reads()[actor?.id]||{};
 return items.map(item=>({...item,read:!!seen[item.id]}));
}
async function openSchedule(item){
 const actorId=window.GicAccounts.current()?.id;
 const latest=schedules(await GicSigning.all()).find(n=>n.id===item.id&&n.recipientId===actorId);
 if(!latest||actorId!==window.GicAccounts.current()?.id){
  await window.refreshNotifications?.();
  throw Error('กำหนดการนี้เปลี่ยนแปลงแล้ว หรือไม่มีงานรอส่ง');
 }
 showPage('status:schedule');
 if(window.auditPackEntry!=='status:schedule'||document.getElementById('audit-pack-panel').hidden)return false;
 await markRead(latest);
 await Promise.all([window.refreshSubmittedRequests?.(),window.refreshNotifications?.()]);
 if(window.auditPackEntry!=='status:schedule'||actorId!==window.GicAccounts.current()?.id)return false;
 const link=[...document.querySelectorAll('#audit-pack-rows .submitted-request-link')].find(button=>
  latest.numbers.includes(button.textContent)&&!button.closest('tr').classList.contains('schedule-completed-row'));
 link?.scrollIntoView({block:'center'});
 link?.focus({preventScroll:true});
 return true;
}
async function markRead(item){await GicCloud.api('read',{id:item.id});await GicCloud.refresh();window.GicSigning?.signal();}
window.GicPlanNotifications={stamp,collect,schedules,openSchedule,markRead,isLead,READ_KEY};
window.addEventListener('storage',event=>{if(event.key===READ_KEY)window.refreshNotifications?.();});
})();
