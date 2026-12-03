(()=>{
function auditTypeLabel(job){
 const labels={stage1:'การตรวจประเมินขั้นตอนที่ 1 (Stage 1)',stage2:'การตรวจประเมินขั้นตอนที่ 2 (Stage 2)',surveillance:'การตรวจติดตามผล (Surveillance Audit) ครั้งที่ '+(job.surveillanceVisit||'—'),recertification:'การตรวจประเมินใหม่ (Recertification)','follow-up':'การตรวจติดตามการแก้ไขข้อบกพร่อง (Follow-up audit)',other:'การตรวจประเมินอื่น: '+(job.otherAuditType||'—')};
 return (job.auditTypes||[]).map(k=>labels[k]||k).join(', ');
}
function build(job,contacts=[]){
 const text=value=>String(value??'').trim()||'—';
 const date=value=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '—';const [y,m,d]=value.split('-');return d+'/'+m+'/'+(Number(y)+543);};
 const dates=date(job.startDate)+(job.endDate&&job.endDate!==job.startDate?' – '+date(job.endDate):'');
 const fullName=window.GicAuditPeople?.fullName||((name)=>name);
 const team=Object.entries(job.team||{}).filter(([,name])=>name).map(([role,name])=>[role,fullName(name)]);
 const recipients=[...new Set(team.map(([,name])=>contacts.find(c=>fullName(c.name)===name)?.email?.trim()).filter(Boolean))];
 const missing=[...new Set(team.filter(([,name])=>!contacts.find(c=>fullName(c.name)===name)?.email?.trim()).map(([,name])=>name))];
 const subject='GiC - แจ้งแผนการตรวจประเมิน วันที่ '+dates;
 const body=[ 'Audit date : '+dates,'Time : '+(job.mode==='timed'?text(job.startTime).replace(':','.')+'–'+text(job.endTime).replace(':','.')+' น.':'เต็มวัน (All day)'),'', 'JOB : '+text(job.number),'company name : '+text(job.company),'Address : '+text(job.address),'Type : '+text(auditTypeLabel(job)),'STD : '+text((job.standards||[]).join(' / ')),'Scope : '+text(job.scope),'Auditor Team : '+text(team.map(([role,name])=>name+(job.teamStars?.[role]?'*':'')+' ('+role+')').join(', ')),'Man Day : '+text(job.manday)+' MD','ISIC : '+text(job.isic),'Accredited : '+text(job.accredit),'','การเดินทาง : '+text(job.travel),'','Client List : '+text(job.clientId),'เลขคำขอ : '+text(job.requestId),'','Contact : '+text(job.contact),'E-mail : '+text(job.contactEmail),'Mobile : '+text(job.phone)].join('\n');
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const html='<div style="font-family:Arial,sans-serif;color:#20252a;font-size:16px;line-height:1.7;overflow-wrap:anywhere">'+body.split('\n').map(line=>{if(!line)return '<div style="height:20px"></div>';const split=line.indexOf(' : ');if(split<0)return '<div>'+escape(line)+'</div>';const label=line.slice(0,split),value=line.slice(split+3);const bold=['Audit date','Time','JOB','company name','Address','Type','STD','Scope','Auditor Team','Man Day','ISIC','Accredited','การเดินทาง'].includes(label);return '<div>'+(bold?'<strong>'+escape(label)+' :</strong>':escape(label)+' :')+' '+(label==='Auditor Team'?team.map(([role,name])=>escape(name)+(job.teamStars?.[role]?'<span style="color:#d32f2f;font-weight:700">*</span>':'')+' ('+escape(role)+')').join(', ')||'—':escape(value))+'</div>';}).join('')+'</div>';
 return {subject,body,html,templateVersion:3,recipients,missing,status:'awaiting_sender_setup',revision:job.revision};
}
function buildBatch(jobs,contacts=[]){
 const emails=jobs.map(job=>build(job,contacts));
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const subject='GiC - แจ้งแผนการตรวจประเมิน '+jobs.length+' Jobs • '+(jobs[0]?.company||'');
 const body='แจ้งงานตรวจประเมิน '+jobs.length+' Jobs\n\n'+emails.map((email,i)=>'JOB '+(i+1)+' / '+jobs.length+' — '+jobs[i].number+'\n'+email.body).join('\n\n────────────────────\n\n');
 const html='<div style="font-family:Arial,sans-serif"><h2>แจ้งงานตรวจประเมิน '+jobs.length+' Jobs</h2>'+emails.map((email,i)=>'<section style="margin:24px 0;padding:20px;border:1px solid #dce2e7;border-radius:12px"><h3 style="color:#9a7529">JOB '+(i+1)+' / '+jobs.length+' — '+escape(jobs[i].number)+'</h3>'+email.html+'</section>').join('')+'</div>';
 return {subject,body,html,templateVersion:4,jobNumbers:jobs.map(j=>j.number),recipients:[...new Set(emails.flatMap(e=>e.recipients))],missing:[...new Set(emails.flatMap(e=>e.missing))],status:'awaiting_sender_setup'};
}
window.GicAuditEmail={build,buildBatch,auditTypeLabel};
})();
