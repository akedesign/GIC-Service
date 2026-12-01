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
function reads(){try{return JSON.parse(localStorage.getItem(READ_KEY)||'{}');}catch{return {};}}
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
function markRead(item){const actor=window.GicAccounts?.current();if(!actor||actor.id!==item.recipientId)throw Error('แจ้งเตือนนี้ไม่ได้ส่งถึงบัญชีปัจจุบัน');const data=reads();data[actor.id]={...data[actor.id],[item.id]:true};localStorage.setItem(READ_KEY,JSON.stringify(data));window.GicSigning?.signal();}
window.GicPlanNotifications={stamp,collect,markRead,isLead,READ_KEY};
window.addEventListener('storage',event=>{if(event.key===READ_KEY)window.refreshNotifications?.();});
})();
