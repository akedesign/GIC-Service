(()=>{
 const reviewer='ผู้ตรวจสอบคำขอ',finalReviewer='ผู้ทวนสอบคำขอ';
 function derive(r){
  if(r.requestCancellation)return {key:'cancelled',label:'Cancel job'};
  const review=r.review||{},v=review.values||{},first=review.signRequests?.[reviewer],revision=window.GicSigning?.version(review)||(review.revision||1);
  if(!v.f141&&!v.f146&&first?.status==='accepted'&&first.revision===revision&&v.f140)return v.f145?{key:'complete',label:'สมบูรณ์'}:{key:'review',label:'รอทบทวนสอบ'};
  if(first?.status==='pending'&&first.revision===revision)return {key:'check',label:'รอตรวจสอบ'};
  return {key:'working',label:'ระหว่างดำเนินการ'};
 }
 async function cancel(id){return GicSigning.update(id,r=>{
  GicPermissions.assert('requests','edit',r);
  if(r.requestCancellation)return r;
  if(r.requestStageCompletedAt||Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed'))throw Error('คำขอนี้มี Audit Job ที่ยืนยันแล้ว ไม่สามารถยกเลิกจากทะเบียนคำขอได้');
  const now=new Date().toISOString(),actor=GicAccounts.current();
  return {...r,requestCancellation:{at:now,byId:actor.id,by:actor.username},requestStatusHistory:[...(r.requestStatusHistory||[]),{status:'cancelled',previous:derive(r).key,at:now,byId:actor.id,by:actor.username}],updatedAt:now};
 });}
 function control(r,onChange,onError){
  const status=derive(r),select=document.createElement('select');select.setAttribute('data-native-select','');select.className='request-workflow-status status-'+status.key;select.setAttribute('aria-label','สถานะคำขอ '+r.id);
  select.add(new Option(status.label,status.key));if(status.key!=='cancelled')select.add(new Option('Cancel job','cancelled'));
  select.disabled=status.key==='cancelled'||!GicPermissions.can('requests','edit',r)||!!r.requestStageCompletedAt||Object.values(r.auditJobs||{}).some(j=>j.status==='confirmed');
  select.onchange=async()=>{if(select.value!=='cancelled')return;if(!confirm('ยืนยัน Cancel job คำขอ '+r.id+' ทุกมาตรฐาน? ข้อมูลและเอกสารจะยังเก็บไว้')){select.value=status.key;return;}select.disabled=true;try{await cancel(r.id);await onChange();}catch(e){select.disabled=false;select.value=status.key;onError(e);}};
  return select;
 }
 function compare(a,b){
  const group=r=>['complete','cancelled'].includes(derive(r).key)?1:0;
  const created=r=>{const t=Date.parse(r.createdAt||r.submittedAt||'');return Number.isFinite(t)?t:0;};
  return group(a)-group(b)||created(b)-created(a)||String(b.id||'').localeCompare(String(a.id||''),undefined,{numeric:true});
 }
 window.GicRequestStatus={derive,cancel,control,compare};
})();
