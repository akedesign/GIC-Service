(()=>{
'use strict';
const norm=v=>String(window.GicAuditPeople?.fullName(v)||v||'').normalize('NFC').replace(/\s+/g,' ').trim();
function roles(job,actor){
 if(!actor?.id)return [];
 const contacts=window.GicAccounts.auditContacts();
 return Object.entries(job.team||{}).filter(([,name])=>{
  if(!norm(name))return false;
  const matches=contacts.filter(p=>norm(p.name)===norm(name));
  return matches.length===1&&matches[0].id===actor.id;
 }).map(([role])=>role);
}
function collect(rows,actor=window.GicAccounts.current()){
 if(!actor?.id)return [];
 let reads={};try{reads=JSON.parse(GicCloud.cacheGet(GicPlanNotifications.READ_KEY)||'{}');}catch{}
 return rows.filter(r=>!r.requestCancellation).flatMap(record=>{
  const jobs=Object.entries(record.auditJobs||{}).filter(([,j])=>j.status==='confirmed'&&roles(j,actor).length).sort(([a],[b])=>a.localeCompare(b)).map(([slot,j])=>({...j,slot,assignedRoles:roles(j,actor)}));
  if(!jobs.length)return [];
  const id='audit-assignment:'+JSON.stringify([record.id,actor.id,jobs.map(j=>[j.slot,j.number,j.confirmedAt,j.revision,j.assignedRoles])]);
  return [{id,type:'audit-assignment',requestId:record.id,company:record.company,number:jobs.map(j=>j.number).join(', '),role:[...new Set(jobs.flatMap(j=>j.assignedRoles))].join(', '),jobs,createdAt:jobs.map(j=>j.confirmedAt||j.createdAt||j.updatedAt||'').sort().at(-1),read:!!reads[actor.id]?.[id],recipientId:actor.id}];
 });
}
let dialog;
async function open(item){
 const actor=GicAccounts.current()?.id,rows=await GicSigning.all();
 if(actor!==GicAccounts.current()?.id)throw Error('บัญชีผู้ใช้เปลี่ยนแล้ว กรุณาเปิดใหม่');
 const latest=collect(rows).find(n=>n.id===item.id);
 if(!latest)throw Error('งานนี้เปลี่ยนแปลงแล้ว หรือคุณไม่ได้รับมอบหมายงานนี้');
 if(!dialog){dialog=document.createElement('dialog');dialog.className='notification-dialog assignment-notification-dialog';dialog.setAttribute('aria-labelledby','assignment-notification-title');document.body.append(dialog);}
 const title=document.createElement('h2'),role=document.createElement('p'),body=document.createElement('div'),close=document.createElement('button');
 title.id='assignment-notification-title';title.textContent='ได้รับมอบหมายงานตรวจประเมิน';role.textContent='ตำแหน่งของคุณ: '+latest.role;
 body.innerHTML=GicAuditEmail.buildBatch(latest.jobs,[]).html;
 close.type='button';close.textContent='ปิด';close.className='continue-btn';close.onclick=()=>dialog.close();
 dialog.replaceChildren(title,role,body,close);dialog.showModal();
 await GicPlanNotifications.markRead(latest);await window.refreshNotifications?.();return true;
}
window.GicAssignmentNotifications={collect,roles,open};
})();
