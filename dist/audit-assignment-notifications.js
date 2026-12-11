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
function el(tag,cls,value){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(value!=null)node.textContent=value;
 return node;
}
function icon(name){
 const paths={
  clipboard:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="m8 13 3 3 5-6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  person:'<circle cx="12" cy="8" r="3"/><path d="M4 20c0-7 16-7 16 0Z"/>'
 };
 const node=el('span','assignment-ticket-icon');
 node.setAttribute('aria-hidden','true');
 node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
 return node;
}
function fields(rows){
 const list=el('dl','assignment-ticket-fields');
 for(const [label,value] of rows)list.append(el('dt','',label),el('dd','',value||'—'));
 return list;
}
function day(value){
 if(!value)return '—';
 const date=new Date(value+'T12:00:00+07:00');
 return Number.isNaN(+date)?'—':date.toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'});
}
function ticket(job,item){
 const card=el('article','assignment-ticket-card'),head=el('div','assignment-ticket-head');
 const identity=el('div','assignment-ticket-identity');
 identity.append(el('h3','assignment-ticket-number','JOB '+job.number),el('span','assignment-ticket-role',job.assignedRoles.join(', ')));
 head.append(identity,el('p','assignment-ticket-company',job.company||item.company));
 const when=el('div','assignment-ticket-when');
 const range=day(job.startDate)+(job.endDate&&job.endDate!==job.startDate?' – '+day(job.endDate):'');
 for(const [symbol,value] of [['calendar',range],['clock',job.mode==='timed'?(job.startTime||'—')+' – '+(job.endTime||'—'):'เต็มวัน']]){
  const entry=el('span','',value);entry.prepend(icon(symbol));when.append(entry);
 }
 head.append(when);
 const body=el('div','assignment-ticket-body');
 const info=el('section','assignment-ticket-info'),people=el('section','assignment-ticket-team');
 info.append(el('h4','','รายละเอียดงาน'),fields([
  ['ประเภทการตรวจ',GicAuditEmail.auditTypeLabel(job)],['มาตรฐาน',(job.standards||[]).join(' / ')],
  ['ขอบข่าย',job.scope],['Man Day',job.manday!=null&&job.manday!==''?job.manday+' MD':'—']
 ]));
 const extra=el('details','assignment-ticket-extra');
 extra.append(el('summary','','ที่อยู่และเลขอ้างอิง'),fields([
  ['ที่อยู่',job.address],['Client ID',job.clientId],['เลขคำขอ',job.requestId||item.requestId],['ISIC',job.isic],['Accredited',job.accredit]
 ]));
 info.append(extra);
 people.append(el('h4','','ทีมตรวจประเมิน'));
 for(const [role,name] of Object.entries(job.team||{})){
  if(!name)continue;
  const row=el('div','assignment-ticket-person');row.append(icon('person'),el('span','',norm(name)+(job.teamStars?.[role]?' *':'')),el('small','',role));people.append(row);
 }
 const contact=el('div','assignment-ticket-contact');
 contact.append(el('h4','','การเดินทางและผู้ประสานงาน'),fields([['การเดินทาง',job.travel],['ผู้ประสานงาน',job.contact],['โทรศัพท์',job.phone],['อีเมล',job.contactEmail]]));
 body.append(info,people,contact);
 const sent=new Date(item.createdAt);
 if(item.createdAt&&!Number.isNaN(+sent))body.append(el('small','assignment-ticket-sent','แจ้งเมื่อ '+sent.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'})+' น.'));
 card.append(head,body);return card;
}
let dialog;
async function open(item){
 const actor=GicAccounts.current()?.id,rows=await GicSigning.all();
 if(actor!==GicAccounts.current()?.id)throw Error('บัญชีผู้ใช้เปลี่ยนแล้ว กรุณาเปิดใหม่');
 const latest=collect(rows).find(n=>n.id===item.id);
 if(!latest)throw Error('งานนี้เปลี่ยนแปลงแล้ว หรือคุณไม่ได้รับมอบหมายงานนี้');
 if(!dialog){dialog=el('dialog','assignment-ticket');dialog.setAttribute('aria-label','ได้รับมอบหมายงานตรวจประเมิน');document.body.append(dialog);}
 const close=el('button','assignment-ticket-close','×');close.type='button';close.dataset.uiClose='';close.setAttribute('aria-label','ปิด');close.onclick=()=>dialog.close();
 const bar=el('div','assignment-ticket-bar'),heading=el('h2','assignment-ticket-title','ได้รับมอบหมายงานตรวจประเมิน');
 heading.prepend(icon('clipboard'));bar.append(heading,close);
 const list=el('div','assignment-ticket-list');
 list.append(...latest.jobs.map(job=>ticket(job,latest)));
 dialog.replaceChildren(bar,list);dialog.showModal();list.scrollTop=0;
 await GicPlanNotifications.markRead(latest);await window.refreshNotifications?.();return true;
}
window.GicAssignmentNotifications={collect,roles,open};
})();
