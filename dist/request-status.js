(()=>{
 const reviewer='ผู้ตรวจสอบคำขอ',finalReviewer='ผู้ทวนสอบคำขอ';
 function derive(r){
  if(r.requestCancellation||r.workflowStatus==='rejected'&&(r.review?.values?.f141||r.review?.values?.f146))return {key:'cancelled',label:'Cancel job'};
  const review=r.review||{},v=review.values||{},first=review.signRequests?.[reviewer],revision=window.GicSigning?.version(review)||(review.revision||1);
  if(!v.f141&&!v.f146&&first?.status==='accepted'&&first.revision===revision&&v.f140){
   const final=review.signRequests?.[finalReviewer];
   const signed=final?.revision===revision&&final.status==='accepted';
   // A verifier can also approve directly on the form, without a signature request.
   const manual=(!final||final.status==='superseded')&&review.approvedRevision===revision;
   const legacy=!final&&review.approvedRevision==null;
   const approved=r.workflowStatus!=='rejected'&&v.f145&&(signed||manual||legacy);
   return approved?{key:'complete',label:'อนุมัติ'}:{key:'review',label:'รอทบทวนสอบ'};
  }
  if(first?.status==='pending'&&first.revision===revision)return {key:'check',label:'รอตรวจสอบ'};
  return {key:'working',label:'ระหว่างดำเนินการ'};
 }
 // Submission and review can happen in either order. Audit Job confirmation is a later queue.
 function issued(r){
  return !!r.submittedAt||r.workflowStatus==='submitted'||r.workflowStatus==='audit-job'||!!r.requestStageCompletedAt;
 }
 function registerState(r){
  const status=derive(r),sent=issued(r),complete=sent&&status.key==='complete';
  let until=null;
  if(complete){
   const review=r.review,signatures=review.signRequests,final=signatures[finalReviewer];
   const signed=final?.status==='accepted';
   // Manual review uses the saved decision time. Older forms only kept review.updatedAt.
   const approved=Date.parse(signed?final.decidedAt:review.approvedAt||review.updatedAt);
   const checked=Date.parse(signatures[reviewer].decidedAt);
   const done=Math.max(Date.parse(r.submittedAt),approved,Number.isFinite(checked)?checked:0);
   // Keep legacy rows visible if there isn't a reliable date for both events.
   if(Number.isFinite(done))until=done+7*24*60*60*1000;
  }
  return {status,issued:sent,complete,until};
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
 function control(r,onChange,onError,status=derive(r)){
  const select=document.createElement('select');select.dataset.workflowTone=status.key;select.className='request-workflow-status';select.setAttribute('aria-label','ทบทวนคำขอ '+r.id);
  select.add(new Option(status.label,status.key));if(status.key!=='cancelled')select.add(new Option('Cancel job','cancelled'));
  select.disabled=status.key==='cancelled'||!GicPermissions.can('requests','edit',r)||Object.values(r.auditJobs||{}).some(j=>j.status!=='cancelled'&&!GicPermissions.can('jobs','edit',r,j));
  select.onchange=async()=>{if(select.value!=='cancelled')return;select.value=status.key;if(!await confirmCancel('ยืนยัน Cancel job คำขอ '+r.id+' ทุกมาตรฐาน? ข้อมูลและเอกสารจะยังเก็บไว้'))return;select.disabled=true;try{await cancel(r.id);await onChange();}catch(e){select.disabled=false;select.value=status.key;onError(e);}};
  return select;
 }
 function confirmCancel(text){return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='notification-dialog';dialog.style.cssText='width:min(480px,calc(100vw - 32px));padding:24px;border:1px solid #dce2e7;border-radius:20px';
  const title=document.createElement('h2'),detail=document.createElement('p'),actions=document.createElement('div'),back=document.createElement('button'),ok=document.createElement('button');
  title.textContent='ยืนยัน Cancel job';detail.textContent=text;actions.className='edit-buttons';back.type=ok.type='button';back.textContent='กลับ';ok.textContent='ยืนยัน Cancel job';ok.className='continue-btn';let accepted=false;
  back.onclick=()=>dialog.close();ok.onclick=()=>{accepted=true;dialog.close();};dialog.addEventListener('close',()=>{dialog.remove();resolve(accepted);},{once:true});actions.append(back,ok);dialog.append(title,detail,actions);document.body.append(dialog);dialog.showModal();back.focus();
 });}
 function compare(a,b){
  const group=r=>{
   const key=derive(r).key;
   return key==='cancelled'||(key==='complete'&&issued(r))?1:0;
  };
  const created=r=>{const t=Date.parse(r.createdAt||r.submittedAt||'');return Number.isFinite(t)?t:0;};
  return group(a)-group(b)||created(b)-created(a)||String(b.id||'').localeCompare(String(a.id||''),undefined,{numeric:true});
 }
 window.GicRequestStatus={derive,registerState,cancel,cancelledRecord,control,compare,confirmCancel};
})();
