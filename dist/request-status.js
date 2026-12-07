(()=>{
 const reviewer='ผู้ตรวจสอบคำขอ',finalReviewer='ผู้ทวนสอบคำขอ';
 function derive(r){
  if(r.requestCancellation||r.workflowStatus==='rejected'&&(r.review?.values?.f141||r.review?.values?.f146))return {key:'cancelled',label:'Cancel job'};
  const review=r.review||{},v=review.values||{},first=review.signRequests?.[reviewer],revision=window.GicSigning?.version(review)||(review.revision||1);
  if(!v.f141&&!v.f146&&first?.status==='accepted'&&first.revision===revision&&v.f140)return v.f145?{key:'complete',label:'สมบูรณ์'}:{key:'review',label:'รอทบทวนสอบ'};
  if(first?.status==='pending'&&first.revision===revision)return {key:'check',label:'รอตรวจสอบ'};
  return {key:'working',label:'ระหว่างดำเนินการ'};
 }
 function cancelledRecord(r,actor,now){
  if(r.requestCancellation)return r;
  const cancellation={at:now,byId:actor.id,by:actor.username};
  const auditJobs=Object.fromEntries(Object.entries(r.auditJobs||{}).map(([slot,job])=>[
   slot,job.status==='cancelled'?job:{...job,status:'cancelled',updatedAt:now,cancellation}
  ]));
  return {...r,auditJobs,requestCancellation:cancellation,
   requestStatusHistory:[...(r.requestStatusHistory||[]),{...cancellation,status:'cancelled',previous:derive(r).key}],updatedAt:now};
 }
 async function cancel(id){return GicSigning.update(id,r=>{
  GicPermissions.assert('requests','edit',r);
  for(const job of Object.values(r.auditJobs||{}))if(job.status!=='cancelled')GicPermissions.assert('jobs','edit',r,job);
  return cancelledRecord(r,GicAccounts.current(),new Date().toISOString());
 });}
 function control(r,onChange,onError){
  const status=derive(r),select=document.createElement('select');select.setAttribute('data-native-select','');select.className='request-workflow-status status-'+status.key;select.setAttribute('aria-label','สถานะคำขอ '+r.id);
  select.add(new Option(status.label,status.key));if(status.key!=='cancelled')select.add(new Option('Cancel job','cancelled'));
  select.disabled=status.key==='cancelled'||!GicPermissions.can('requests','edit',r)||Object.values(r.auditJobs||{}).some(j=>j.status!=='cancelled'&&!GicPermissions.can('jobs','edit',r,j));
  select.onchange=async()=>{if(select.value!=='cancelled')return;if(!await confirmCancel('ยืนยัน Cancel job คำขอ '+r.id+' ทุกมาตรฐาน? ข้อมูลและเอกสารจะยังเก็บไว้')){select.value=status.key;return;}select.disabled=true;try{await cancel(r.id);await onChange();}catch(e){select.disabled=false;select.value=status.key;onError(e);}};
  return select;
 }
 function confirmCancel(text){return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='notification-dialog';dialog.style.cssText='width:min(480px,calc(100vw - 32px));padding:24px;border:1px solid #dce2e7;border-radius:20px';
  const title=document.createElement('h2'),detail=document.createElement('p'),actions=document.createElement('div'),back=document.createElement('button'),ok=document.createElement('button');
  title.textContent='ยืนยัน Cancel job';detail.textContent=text;actions.className='edit-buttons';back.type=ok.type='button';back.textContent='กลับ';ok.textContent='ยืนยัน Cancel job';ok.className='continue-btn';let accepted=false;
  back.onclick=()=>dialog.close();ok.onclick=()=>{accepted=true;dialog.close();};dialog.addEventListener('close',()=>{dialog.remove();resolve(accepted);},{once:true});actions.append(back,ok);dialog.append(title,detail,actions);document.body.append(dialog);dialog.showModal();back.focus();
 });}
 function compare(a,b){
  const group=r=>['complete','cancelled'].includes(derive(r).key)?1:0;
  const created=r=>{const t=Date.parse(r.createdAt||r.submittedAt||'');return Number.isFinite(t)?t:0;};
  return group(a)-group(b)||created(b)-created(a)||String(b.id||'').localeCompare(String(a.id||''),undefined,{numeric:true});
 }
 window.GicRequestStatus={derive,cancel,cancelledRecord,control,compare,confirmCancel};
})();
