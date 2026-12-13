(()=>{
  'use strict';
  const done=(label,at)=>({kind:'done',label,at});
  const pending=(label,at)=>({kind:'pending',label,at});
  const empty={kind:'empty',label:'ยังไม่เริ่ม'};
  const valid=file=>file?.blob && GicCloud.isFile(file.blob);

  function status(record,job,slot,key){
    const target={slot,number:job.number};
    const review=(key==='report' && job.driveReport) || GicAuditApproval.reviewFor(job,key);
    const at=review?.at || review?.approvedAt || review?.updatedAt;
    if(review?.status==='rejected')return {kind:'returned',label:'ส่งกลับแก้ไข',at};
    if(review?.status==='approved')return done('อนุมัติแล้ว',at);
    if(review?.status==='pending')return pending('รออนุมัติ',at);

    const evidence=()=>GicAuditEvidence.files(record,target,key).filter(valid).at(-1);
    switch(key){
      case 'audit-plan':
      case 'confirmation': {
        const plan=key==='audit-plan';
        if(plan && job.auditPlanSubmittedAt)return pending('รออนุมัติ',job.auditPlanSubmittedAt);
        if(!plan && job.inProgressAt)return done('ดำเนินการแล้ว',job.inProgressAt);
        if(!plan && job.auditPlanSubmittedAt)return done('ส่งตรวจแล้ว',job.auditPlanSubmittedAt);
        const field=plan?'auditPlan':'auditConfirmation';
        const pdf=GicAuditWorkflow.preparationFile(record,slot,field);
        if(valid(pdf))return pending('รอส่งตรวจ',pdf.uploadedAt);
        if(job[field]?.updatedAt && !Object.hasOwn(job[field],'uploadedPdf'))return pending('บันทึกแบบแล้ว',job[field].updatedAt);
        return empty;
      }
      case 'checklist': {
        const pdf=evidence();
        if(pdf)return done('แนบ PDF แล้ว',pdf.uploadedAt);
        const checklist=job.auditChecklist;
        return GicAuditChecklist.driveUrl(checklist?.driveUrl)?done('แนบลิงก์แล้ว',checklist.updatedAt):empty;
      }
      case 'attendance':
      case 'data-confirmation': {
        const pdf=evidence();
        if(pdf)return done('แนบ PDF แล้ว',pdf.uploadedAt);
        const form=key==='attendance'?job.auditAttendance:job.auditDataConfirmation;
        return form?.updatedAt?pending('บันทึกแบบแล้ว',form.updatedAt):empty;
      }
      case 'impartiality': {
        const sent=record.impartialitySubmissions?.[slot];
        if(sent?.number===job.number)return done('ส่งเข้าทะเบียนแล้ว',sent.submittedAt);
        const pdf=evidence();
        if(pdf){
          const ready=GicImpartialityRegister.covered(record,target,GicAuditImpartiality.participants(job));
          return pending(ready?'รอส่งเข้าทะเบียน':'เอกสารยังไม่ครบ',pdf.uploadedAt);
        }
        return job.auditImpartiality?.updatedAt?pending('บันทึกแบบแล้ว',job.auditImpartiality.updatedAt):empty;
      }
      case 'photo-permission': {
        const photo=job.auditPhotoPermission;
        if(photo?.photoChoice==='with')return done('มีภาพถ่าย',photo.updatedAt);
        const pdf=evidence();
        if(pdf)return done('แนบ PDF แล้ว',pdf.uploadedAt);
        return photo?.photoChoice==='without'?pending('รอแนบ PDF',photo.updatedAt):empty;
      }
      case 'major-nc': {
        const route=GicNCFlow.read(record,target);
        if(route.submittedAt)return done('ส่งรายงานแล้ว',route.submittedAt);
        return job.auditMajorNC?.updatedAt?pending('รอส่งรายงาน',job.auditMajorNC.updatedAt):empty;
      }
      case 'nc-follow-up': {
        const route=GicNCFlow.read(record,target);
        if(!route.submittedAt)return empty;
        if(GicNCFlow.hasNoFindings({...job,ncRoute:route}))return {kind:'skip',label:'ไม่ต้องติดตาม',at:route.submittedAt};
        if(route.outcome!=='findings')return empty;
        const closure=record.ncClosures?.[slot];
        if(closure?.number===job.number && closure.closed && (closure.correctedPdf?.id || route.correctedAt))
          return done('ปิด NC แล้ว',closure.closedAt || closure.updatedAt);
        return pending(route.correctedAt?'รอปิด NC':'รอแก้ไข',route.correctedAt || route.submittedAt);
      }
      case 'report':
        return valid(job.auditReport?.uploadedPdf)?pending('รอส่งตรวจ',job.auditReport.uploadedPdf.uploadedAt):empty;
      case 'matrix':
        return valid(job.auditMatrix?.uploadedPdf)?done('แนบ PDF แล้ว',job.auditMatrix.uploadedPdf.uploadedAt):empty;
      default:return empty;
    }
  }

  const icons={
    done:'M5.5 12.5 10 17 18.5 7.5',pending:'M12 6v6l4 2',
    returned:'M12 6v7m0 4v.1',skip:'M7 12h10',empty:''
  };
  const time=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  const keys=new Map(Object.entries(GicJobLifecycle.documents).map(([key,[,id]])=>['pack-tab-'+id,key]));
  function render(record,job,slot){
    const list=document.getElementById('pack-progress');
    const tabs=[...document.querySelectorAll('.pack-tabs [role="tab"]')];
    const visible=tabs.filter(t=>!t.hidden);
    list.parentElement.style.setProperty('--pack-columns',visible.length);
    tabs.forEach(tab=>tab.removeAttribute('aria-describedby'));
    list.replaceChildren();
    list.hidden=visible.length<2 || !job;
    if(list.hidden)return;
    for(const tab of visible){
      const {kind,label,at}=status(record,job,slot,keys.get(tab.id));
      const item=document.createElement('li');
      item.dataset.state=kind;
      item.innerHTML='<span class="pack-dot" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="'+icons[kind]+'"/></svg></span><span class="pack-state"></span>';
      item.id=tab.id+'-status';
      item.lastElementChild.textContent=label;
      if(at && Number.isFinite(Date.parse(at))){
        const stamp=document.createElement('time');
        stamp.dateTime=at;
        stamp.textContent=time.format(new Date(at));
        item.append(stamp);
      }
      item.setAttribute('aria-label',[tab.textContent,label,item.querySelector('time')?.textContent].filter(Boolean).join(' '));
      tab.setAttribute('aria-describedby',item.id);
      list.append(item);
    }
  }
  function refresh(records){
    const detail=document.getElementById('audit-pack-detail');
    if(detail.hidden || window.auditPackEntry==='report-inbox')return;
    const {requestId,jobSlot,jobNumber}=detail.dataset;
    const record=records.find(r=>String(r.id)===requestId);
    const job=record?.auditJobs?.[jobSlot];
    const allowed=job?.number===jobNumber && job.status==='confirmed' && !record.requestCancellation &&
      (!window.GicPermissions || GicPermissions.can(GicPermissions.moduleForPage(window.auditPackEntry)||'pack','view',record,job));
    render(record,allowed?job:null,jobSlot);
  }
  window.GicPackProgress={status,render,refresh};
})();
