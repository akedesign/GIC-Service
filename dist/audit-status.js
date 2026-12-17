(()=>{
  const cards=[...document.querySelectorAll('.audit-status-card')];
  // The workflow integration will supply authoritative counts by status key.
  // No demo counts, inferred totals, or automatic clearing on navigation.
  function setCounts(counts={}){
    for(const card of cards){
      const value=counts[card.dataset.statusKey];
      const count=Number.isSafeInteger(value)&&value>0?value:0;
      const badge=card.querySelector('.audit-status-badge');
      badge.textContent=count>99?'99+':String(count);
      badge.hidden=count===0;
      card.setAttribute('aria-label',card.dataset.statusLabel+(count?' • '+count+' รายการ':''));
    }
  }
  function updateAuditPlanBadge(jobs){
    const badge=document.getElementById('audit-plan-count');if(!badge)return;
    const count=jobs.filter(job=>GicAuditWorkflow.review(job)?.status!=='rejected').length;badge.textContent=String(count);badge.hidden=count===0;
    const button=badge.closest('button'),label='Audit Plan'+(count?' • '+count+' Jobs รอพิจารณา':'');
    button.setAttribute('aria-label',label);button.title=label;
  }
  const decisionPanel=document.getElementById('decision-review-panel');
  function renderDecisionReview(jobs,error){
    if(!decisionPanel||decisionPanel.hidden)return;
    const pages=decisionPanel.querySelector('.decision-pages');
    const message=decisionPanel.querySelector('[role=alert]');
    message.hidden=!error;
    message.textContent=error?'โหลดรายการทบทวนการตัดสินไม่สำเร็จ กรุณาเปิดหน้านี้อีกครั้ง':'';
    if(error){pages.replaceChildren();return;}
    const template=document.getElementById('decision-review-template');
    const fragment=document.createDocumentFragment();
    const perPage=4;
    const pageCount=Math.max(1,Math.ceil(jobs.length/perPage));
    for(let page=0;page<pageCount;page++){
      const start=page*perPage;
      const sheet=template.content.cloneNode(true);
      sheet.querySelector('.decision-page-number').textContent='หน้า '+(page+1)+' / '+pageCount;
      const body=sheet.querySelector('tbody');
      for(let i=start;i<start+perPage;i++){
        const job=jobs[i],row=body.insertRow();
        // The final three fields belong to the certification decision, not report approval.
        const values=job?[
          i+1,job.number,job.company||job._record?.company,
          [...new Set([job.startDate,job.endDate].map(formatAuditDate).filter(Boolean))].join(' – '),
          [...new Set(job.standards||[])].join('\n')||job.standardKey
        ]:[];
        for(let col=0;col<8;col++)row.insertCell().textContent=values[col]??'';
      }
      fragment.append(sheet);
    }
    pages.replaceChildren(fragment);
  }
  function formatAuditDate(value){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return '';
    const [y,m,d]=value.split('-');
    return d+'/'+m+'/'+(Number(y)+543);
  }
  let sequence=0,expiryTimer;
  async function refreshSubmittedRequests(){
    const turn=++sequence,message=document.getElementById('submitted-request-message');
    let decisionsReady=false;
    try{
      const all=await GicSigning.all();if(turn!==sequence)return;
      window.GicPackProgress?.refresh(all);
      const rows=all.filter(r=>!window.GicPermissions||GicPermissions.can('requests','view',r)).filter(r=>r.kind!=='impartiality-meeting'&&!r.removedFromRequestQueueAt).sort(GicRequestStatus.compare);
      const jobs=all.flatMap(r=>Object.entries(r.auditJobs||{}).filter(([,j])=>j.status==='confirmed').map(([slot,j])=>({...j,requestId:r.id,slot,ncRoute:GicNCFlow.read(r,{slot,number:j.number}),_record:r}))).sort((a,b)=>(b.confirmedAt||'').localeCompare(a.confirmedAt||''));const queues=GicAuditWorkflow.split(jobs),ncQueues=GicNCFlow.queues(jobs);if(window.GicPermissions){for(const [key,module] of [['auditJobs','jobs'],['review','plan'],['schedule','schedule'],['inProgress','ongoing']])queues[key]=queues[key].filter(j=>GicPermissions.can(module,'view',j._record,j));for(const [key,module] of [['followup','nc'],['corrections','corrections'],['report','reports'],['decisionReview','reports'],['certificates','certificates']])ncQueues[key]=ncQueues[key].filter(j=>GicPermissions.can(module,'view',j._record,j));}
      const delivered=jobs.filter(j=>GicJobLifecycle.delivered(j._record,j)&&GicPermissions.can('delivery','view',j._record,j));
      const deliveryList=document.getElementById('delivered-jobs');
      deliveryList.replaceChildren();
      for(const job of delivered.sort((a,b)=>b.delivery.at.localeCompare(a.delivery.at))){
        const li=document.createElement('li');li.textContent=job.number+' • '+job.company+' • '+new Date(job.delivery.at).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok'});deliveryList.append(li);
      }
      if(!delivered.length){const li=document.createElement('li');li.textContent='ยังไม่มีงานที่ยืนยันการจัดส่ง';deliveryList.append(li);}
      const active=j=>!j._record.requestCancellation&&!GicJobLifecycle.delivered(j._record,j);
      ncQueues.certificates=ncQueues.certificates.filter(active);
      const reviews=ncQueues.report.filter(j=>!j._record.requestCancellation&&GicNCFlow.reportApprovalKey(j));
      const decisions=ncQueues.decisionReview.filter(active);
      renderDecisionReview(decisions);
      decisionsReady=true;
      message.textContent='';
      const now=Date.now();
      const {pendingCount,deadlines}=renderRequestTables(rows,now,message);
      setCounts({delivery:delivered.length,requests:pendingCount,'audit-job':GicAuditWorkflow.pendingScheduleCount(queues.auditJobs),schedule:GicAuditWorkflow.pendingScheduleCount(queues.schedule),'in-progress':queues.inProgress.length,'nc-followup':ncQueues.followup.length,corrections:ncQueues.corrections.length,'audit-report':ncQueues.report.filter(j=>active(j)&&!GicNCFlow.reportApprovalKey(j)).length,'report-review':reviews.filter(j=>!GicNCFlow.reportCompletion(j)).length,'decision-review':decisions.length,certificates:ncQueues.certificates.length});updateAuditPlanBadge(queues.review);
      clearTimeout(expiryTimer);
      for(const job of jobs){
        const until=GicAuditWorkflow.scheduleUntil(job);
        if(until>now)deadlines.push(until);
      }
      if(deadlines.length)expiryTimer=setTimeout(refreshSubmittedRequests,Math.min(2147483647,Math.max(1,Math.min(...deadlines)-Date.now())));
      renderAuditJobs(queues.auditJobs);const entry=window.auditPackEntry,queueMap={'audit-plan':queues.review,'status:schedule':queues.schedule,'status:in-progress':queues.inProgress,'status:nc-followup':ncQueues.followup,'status:corrections':ncQueues.corrections,'status:audit-report':ncQueues.report,'status:report-review':reviews};const shown=(queueMap[entry]||jobs).filter(j=>!window.GicPermissions||GicPermissions.can(GicPermissions.moduleForPage(entry)||'pack','view',j._record,j));renderAuditJobs(shown,true,entry==='status:nc-followup'?{followup:true,table:packTable,tbody:document.getElementById('audit-pack-rows'),appendClosure:(row,j)=>GicNCFollowup.appendClosure(row,j._record,j,j.slot,document.getElementById('audit-pack-message'))}:{});renderCertificatePicker(ncQueues.certificates);
    }catch(e){if(turn===sequence){if(!decisionsReady)renderDecisionReview([],e);message.textContent='โหลดคำขอไม่สำเร็จ: '+e.message;document.getElementById('audit-pack-message').textContent='โหลดงานไม่สำเร็จ: '+e.message;}}
  }
  function renderRequestTables(records,now,message){
    const tbody=document.getElementById('submitted-request-rows');
    const register=document.createDocumentFragment(),pending=document.createDocumentFragment(),deadlines=[];
    const cell=(row,text)=>{const td=document.createElement('td');td.textContent=text||'—';row.append(td);return td;};
    const dates=new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Bangkok'});
    let visibleCount=0,pendingCount=0,auditCount=0;
    for(const r of records){
      const state=GicRequestStatus.registerState(r);
      const visible=state.until===null||now<state.until;
      if(visible){
        visibleCount++;
        if(!state.complete&&state.status.key!=='cancelled')pendingCount++;
        if(state.until!==null)deadlines.push(state.until);
      }
      const parts=r.standardDetails?.length?r.standardDetails:(r.standards?.length?r.standards:[r.standard||'—']).map(standard=>({standard,types:r.types,note:r.note}));
      let queued=false;
      for(const part of parts){
        const queue=GicAuditModel.requestQueueEntry(r,part.standard,now);
        if(!visible&&!queue)continue;
        const tr=document.createElement('tr');
        const date=new Date(r.submittedAt||r.updatedAt||r.createdAt);
        cell(tr,Number.isNaN(date.getTime())?'—':dates.format(date));
        const number=cell(tr,''),open=document.createElement('button');
        open.type='button';open.className='submitted-request-link';open.textContent=r.id;open.setAttribute('aria-label','เปิดคำขอ '+r.id);
        open.onclick=()=>window.openSubmittedRequest(r.id);number.replaceChildren(open);
        cell(tr,r.clientId);cell(tr,part.standard);cell(tr,r.company);
        for(const aliases of [['Intial Cer','Initial Certification'],['Re-certifiation','Re-certification'],['Extened scope','Extended Scope'],['Other']]){
          const checked=aliases.some(type=>(part.types||[]).includes(type));
          const td=cell(tr,checked?'✓':'—');td.className=checked?'request-type-yes':'request-type-no';td.setAttribute('aria-label',checked?'เลือก':'ไม่เลือก');
        }
        cell(tr,part.note);
        // Only the first ten cells are shared. Audit Job keeps its own queue and expiry.
        if(queue){
          queued=true;
          if(queue.until>now)deadlines.push(queue.until);
          const auditRow=tr.cloneNode(true);
          auditRow.dataset.auditQueue='true';auditRow.dataset.auditApproved=String(queue.approved);
          auditRow.dataset.auditCancelled=String(!!queue.cancelled);auditRow.dataset.auditSlot=queue.slot;
          auditRow.insertCell();pending.append(auditRow);
        }
        if(!visible)continue;
        tr.dataset.pendingRequest=String(!state.complete&&state.status.key!=='cancelled');
        tr.insertCell().append(GicRequestStatus.control(r,refreshSubmittedRequests,error=>{message.textContent=error.message;},state.status));
        const job=document.createElement('span');
        job.className='request-issue-status';
        job.dataset.workflowTone=state.issued?'complete':'working';
        job.textContent=state.issued?'ออก Job':'รอ';
        if(state.complete)job.title='เสร็จสมบูรณ์';
        tr.insertCell().append(job);
        register.append(tr);
      }
      if(queued)auditCount++;
    }
    if(!visibleCount){
      const tr=document.createElement('tr'),td=cell(tr,'ยังไม่มีคำขอในทะเบียน');
      td.colSpan=12;td.className='empty-clients';register.append(tr);
    }
    document.getElementById('submitted-request-count').textContent=visibleCount+' คำขอ';
    tbody.replaceChildren();
    renderPendingAuditRequests(records,auditCount,pending);
    tbody.append(register);
    return {pendingCount,deadlines};
  }
  function renderPendingAuditRequests(records,count,queueRows){
    const target=document.getElementById('audit-pending-table');
    if(!target)return;
    const table=document.querySelector('#submitted-requests-panel table').cloneNode(true);
    if(queueRows)table.tBodies[0].replaceChildren(queueRows);
    table.querySelectorAll('col.request-issue-column,th.request-issue-column,th.request-review-column').forEach(node=>node.remove());
    const statusHead=table.tHead.rows[0].lastElementChild;
    statusHead.colSpan=1;statusHead.rowSpan=2;statusHead.scope='col';
    table.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    // Audit Job keeps its original order: request number, Client ID, received date.
    for(const row of [table.tHead.rows[0],...table.tBodies[0].rows]){
      if(row.cells.length>3)row.insertBefore(row.cells[0],row.cells[3]);
    }
    [8,7,9,12,18,7,7,7,5,10,10].forEach((width,index)=>{table.querySelectorAll('col')[index].style.width=width+'%';});
    for(const row of table.querySelectorAll('tbody tr')){
      const link=row.querySelector('.submitted-request-link');
      if(!link){row.firstElementChild.textContent='ยังไม่มีคำขอรอดำเนินการ';continue;}
      if(row.dataset.auditQueue!=='true'){row.remove();continue;}const requestId=link.textContent;
      const approved=row.dataset.auditApproved==='true';link.setAttribute('aria-label',(approved?'แก้ไข Audit Job สำหรับคำขอ ':'สร้าง Audit Job สำหรับคำขอ ')+requestId);
      link.onclick=()=>window.openAuditJob(requestId,row.dataset.auditSlot||'1',approved);
      const status=row.lastElementChild;status.replaceChildren();
      const cancelled=row.dataset.auditCancelled==='true',record=records.find(r=>String(r.id)===String(requestId)),slot=row.dataset.auditSlot||'1',job=record?.auditJobs?.[slot];
      const select=document.createElement('select');select.dataset.workflowTone=(cancelled?'cancelled':approved?'complete':'working');select.className='request-workflow-status';select.setAttribute('aria-label','สถานะ Audit Job '+requestId+' '+(job?.standardKey||''));const initial=cancelled?'cancelled':approved?'confirmed':'draft';select.add(new Option(cancelled?'Cancel job':approved?'อนุมัติแล้ว':'รอดำเนินการ',initial));if(!cancelled)select.add(new Option('Cancel job','cancelled'));select.disabled=cancelled||!GicPermissions.can(approved?'jobs':'requests','edit',record,job);
      if(cancelled){link.disabled=true;link.title='Cancel job แล้ว • เก็บข้อมูลและเอกสารเดิมไว้';}
      select.onchange=async()=>{if(select.value!=='cancelled')return;select.value=initial;const description=approved?'งาน '+job.number+' ('+(job.standardKey||job.standards?.join(', ')||'')+')':'คำขอ '+requestId+' ทุกมาตรฐาน';if(!await GicRequestStatus.confirmCancel('ยืนยัน Cancel job '+description+'? ข้อมูลและเอกสารเดิมยังเก็บไว้'))return;select.disabled=true;try{if(approved)await GicSigning.update(requestId,r=>{const current=r.auditJobs?.[slot];GicPermissions.assert('jobs','edit',r,current);if(!current||current.number!==job.number||current.updatedAt!==job.updatedAt||current.status!=='confirmed')throw Error('งานนี้เปลี่ยนแปลงแล้ว กรุณาเปิดตารางใหม่');const now=new Date().toISOString(),actor=GicAccounts.current();return {...r,updatedAt:now,auditJobs:{...r.auditJobs,[slot]:{...current,status:'cancelled',updatedAt:now,cancellation:{at:now,byId:actor.id,by:actor.username}}}};});else await GicRequestStatus.cancel(requestId);await refreshSubmittedRequests();}catch(error){select.disabled=false;select.value=initial;document.getElementById('submitted-request-message').textContent=error.message;alert(error.message);}};status.append(select);
    }
    if(!table.querySelector('tbody tr')){const row=table.querySelector('tbody').insertRow();const cell=row.insertCell();cell.colSpan=11;cell.className='empty-clients';cell.textContent='ยังไม่มีคำขอรอดำเนินการ';}target.replaceChildren(table);
    document.getElementById('audit-pending-count').textContent=count+' คำขอ';
  }
  const packTable=document.querySelector('.audit-pack-table');
  let packListJobs=[];
  const packList=GicAuditPackList.create(document.getElementById('audit-pack-panel'),()=>{
    if(window.auditPackEntry==='cert:audit-pack')renderAuditJobs(packListJobs,true);
  });
  const collapsedRegisters=new Set();
  const collapseButton=document.getElementById('audit-pack-collapse');
  function currentRegister(){
    const entry=window.auditPackEntry;
    if(['cert:audit-report','status:audit-report','status:report-review'].includes(entry))return 'audit-report';
    if(entry==='cert:audit-pack'||entry==='audit-plan')return entry;
    return null;
  }
  let registerSizeFrame;
  function scheduleRegisterSizing(){
    cancelAnimationFrame(registerSizeFrame);
    registerSizeFrame=requestAnimationFrame(sizeRegisterColumns);
  }
  function sizeRegisterColumns(){
    const table=packTable;
    table.style.removeProperty('width');
    const columns=[...table.querySelectorAll('colgroup>col')];
    for(const col of columns){
      if(col.dataset.originalWidth===undefined)continue;
      col.style.width=col.dataset.originalWidth;
      delete col.dataset.originalWidth;
    }
    const pack=currentRegister()==='cert:audit-pack'&&!table.classList.contains('audit-pack-compact');
    if((!pack&&!table.classList.contains('audit-report-register'))||!table.offsetWidth)return;
    // Measure the original fixed layout first, including its compact-mode tracks.
    // DOM rectangles include the workspace zoom; column style widths must not.
    const zoom=Number(getComputedStyle(table).getPropertyValue('--workspace-scale'))||1;
    const tableWidth=table.getBoundingClientRect().width/zoom;
    const widths=columns.map(col=>col.getBoundingClientRect().width/zoom);
    const expanded=widths.slice();
    if(pack){
      // Keep space for each full word and the header padding in Audit Pack.
      expanded[12]=Math.max(widths[12],140); // Surveillance Audit 1
      expanded[13]=Math.max(widths[13],140); // Surveillance Audit 2
      expanded[14]=Math.max(widths[14],156); // Recertification
    }else{
      expanded[1]=measureReportTeamWidth(table,widths[1],zoom);
    }
    const extra=expanded.reduce((sum,width,i)=>sum+(width-widths[i]),0);
    if(!extra)return;
    table.style.width=(tableWidth+extra)+'px';
    columns.forEach((col,i)=>{
      if(!widths[i])return;
      col.dataset.originalWidth=col.style.width;
      col.style.width=expanded[i]+'px';
    });
  }
  function measureReportTeamWidth(table,originalWidth,zoom){
    let teamWidth=Math.max(390,originalWidth);
    const range=document.createRange();
    for(const cell of table.querySelectorAll('.audit-team-cell')){
      const style=getComputedStyle(cell);
      const padding=parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+2;
      for(const person of cell.children){
        range.selectNodeContents(person);
        teamWidth=Math.max(teamWidth,Math.ceil(range.getBoundingClientRect().width/zoom+padding));
      }
    }
    return teamWidth;
  }
  let previousRegisterViewport=-1;
  new ResizeObserver(([entry])=>{
    if(entry.contentRect.width===previousRegisterViewport)return;
    previousRegisterViewport=entry.contentRect.width;
    scheduleRegisterSizing();
  }).observe(packTable.parentElement);
  document.fonts.addEventListener('loadingdone',scheduleRegisterSizing);
  function updatePackColumns(){
    const register=currentRegister(),report=register==='audit-report';
    const collapsed=collapsedRegisters.has(register);
    collapseButton.hidden=!register;
    packTable.classList.toggle('audit-report-register',report);
    packTable.classList.toggle('audit-pack-compact',!report&&collapsed);
    packTable.classList.toggle('audit-report-compact',report&&collapsed);
    scheduleRegisterSizing();
    collapseButton.textContent=collapsed?'ขยายส่วน':'ย่อส่วน';
    collapseButton.title=(collapsed?'แสดง':'ซ่อน')+'คอลัมน์ ISIC ถึง '+(report?'หมายเหตุ':'Other');
    collapseButton.setAttribute('aria-expanded',String(!collapsed));
  }
  collapseButton.onclick=()=>{
    const register=currentRegister();
    if(!register)return;
    if(collapsedRegisters.has(register))collapsedRegisters.delete(register);
    else collapsedRegisters.add(register);
    updatePackColumns();
  };
  const originalPackHead=packTable.querySelector('thead').innerHTML,originalPackCols=packTable.querySelector('colgroup').innerHTML;
  function configurePackTable(ongoing,showResult,table){
    const head=table.querySelector('thead'),cols=table.querySelector('colgroup');
    head.innerHTML=originalPackHead;cols.innerHTML=originalPackCols;
    table.classList.toggle('in-progress-table',ongoing);
    table.classList.toggle('audit-result-table',showResult);
    if(table===packTable)updatePackColumns();
    if(!ongoing)return;
    const rows=head.querySelectorAll('tr');rows[0].lastElementChild.remove();cols.lastElementChild.remove();
    if(showResult){
      const result=document.createElement('th');result.rowSpan=2;result.scope='col';
      result.textContent='ไม่พบข้อบกพร่อง';rows[0].append(result);
      const col=document.createElement('col');col.style.width='140px';cols.append(col);
    }
    const defects=document.createElement('th');defects.colSpan=2;defects.scope='colgroup';defects.textContent='ข้อบกพร่อง';rows[0].append(defects);
    const ofi=document.createElement('th');ofi.rowSpan=2;ofi.scope='col';ofi.textContent='OFI';rows[0].append(ofi);
    for(const label of ['Major','Minor']){const th=document.createElement('th');th.scope='col';th.textContent=label;rows[1].append(th);}
    for(let i=0;i<3;i++){const col=document.createElement('col');col.style.width='100px';cols.append(col);}
  }
  function findingCounts(job){
    const nc=job.auditMajorNC;
    const none=GicNCFlow.hasNoFindings(job);
    if(!nc)return {...(job.auditReport?.fields||{}),noFindings:none};
    const reports=Array.isArray(nc.reports)&&nc.reports.length?nc.reports:[{fields:nc.fields||{}}];
    return {
      noFindings:none,
      majorCount:none?0:reports.filter(r=>r.fields?.severity==='major').length,
      minorCount:none?0:reports.filter(r=>r.fields?.severity==='minor').length,
      ofiCount:(nc.ofi?.items||[]).filter(value=>String(value??'').trim()).length
    };
  }
  function renderAuditJobs(jobs,pack=false,options={}){
    if(window.GicPermissions){const module=pack?(GicPermissions.moduleForPage(window.auditPackEntry)||'pack'):'jobs';jobs=jobs.filter(j=>GicPermissions.can(module,'view',j._record||j,j));}
    const reviewPage=pack&&window.auditPackEntry==='status:report-review'&&!options.followup;
    const report=reviewPage||pack&&window.auditPackEntry==='status:audit-report'&&!options.followup;
    const showResult=report||!!options.followup;
    const ongoing=showResult||(pack&&window.auditPackEntry==='status:in-progress');
    const table=options.table||packTable;
    if(pack){
      table.classList.toggle('report-review-register',reviewPage);
      configurePackTable(ongoing,showResult,table);
    }
    const mainPack=pack&&!options.followup&&window.auditPackEntry==='cert:audit-pack';
    if(mainPack){
      table.tHead.rows[0].cells[0].textContent='วันและเวลานัดตรวจ';
      table.querySelector('col').style.width='180px';
    }
    if(showResult){
      const th=document.createElement('th');th.rowSpan=2;th.scope='col';th.textContent='ปิด NC';
      table.querySelector('thead tr').append(th);
      const col=document.createElement('col');col.style.width='200px';table.querySelector('colgroup').append(col);
      if(report){
        const send=th.cloneNode(false);send.textContent='ส่งรายงาน';
        table.querySelector('thead tr').append(send);
        table.querySelector('colgroup').append(col.cloneNode(false));
        if(reviewPage){
          const status=th.cloneNode(false);status.textContent='สถานะ';status.className='report-finish';
          table.querySelector('thead tr').append(status);
          table.querySelector('colgroup').append(col.cloneNode(false));
        }
      }
    }
    const tbody=options.tbody||document.getElementById(pack?'audit-pack-rows':'confirmed-audit-rows');tbody.replaceChildren();if(!options.followup||table===packTable)document.getElementById(pack?'audit-pack-count':'confirmed-audit-count').textContent=jobs.length+' งาน';
    if(pack&&!options.followup){packListJobs=jobs;jobs=packList.select(jobs,mainPack);}else if(pack&&options.table===packTable){packList.select(jobs,false);}
    const cell=(row,value)=>{const td=document.createElement('td');td.textContent=value||'—';row.append(td);return td;};
    for(const j of jobs){const tr=document.createElement('tr');if(pack){
        const start=formatAuditDate(j.startDate),end=formatAuditDate(j.endDate),dateCell=cell(tr,start);if(end&&end!==start){const endLine=document.createElement('div');endLine.textContent='– '+end;dateCell.append(endLine);}
        if(mainPack)packList.decorateDate(dateCell,j);
        const teamCell=cell(tr,'');teamCell.className='audit-team-cell';teamCell.replaceChildren();
        for(const [role,name] of Object.entries(j.team||{})){
          if(!String(name||'').trim())continue;
          const person=document.createElement('div');
          person.textContent=(window.GicAuditPeople?.fullName(name)||name)+' ('+role+')';
          if(role.trim().toLowerCase()==='lead auditor')teamCell.prepend(person);
          else teamCell.append(person);
        }
        if(!teamCell.children.length)teamCell.textContent='—';
      }const td=cell(tr,'');td.replaceChildren();const button=document.createElement('button');button.type='button';button.className='submitted-request-link';button.textContent=j.number;button.onclick=()=>{if(options.onOpenJob){options.onOpenJob(j);return;}if(pack){window.openAuditPack(j.requestId,j.slot,window.auditPackEntry==='status:nc-followup'?4:['status:corrections','status:in-progress'].includes(window.auditPackEntry)?4:['status:audit-report','status:report-review'].includes(window.auditPackEntry)?6:0);return;}document.getElementById('audit-record-picker').value=j.requestId+'|'+j.slot;window.openAuditJob(j.requestId,j.slot,true);};td.append(button);
      for(const value of [j.requestId,[...new Set(j.standards||[])].join(' / '),j.company,j.province,j.isic,j.subcategory,j.travel])cell(tr,value);
      const types=j.auditTypes||[],single=types.length===1,visit=Number(j.surveillanceVisit);
      const selected=[types.includes('stage1'),types.includes('stage2'),types.includes('surveillance')&&visit===1,types.includes('surveillance')&&visit===2,types.includes('recertification'),types.includes('follow-up'),types.includes('other')];
      selected.forEach(on=>{const c=cell(tr,on?(single?j.manday||'✓':'✓'):'—');c.className='audit-md-cell';});
      tr.classList.toggle('schedule-completed-row',pack&&window.auditPackEntry==='status:schedule'&&GicAuditWorkflow.started(j));const review=GicAuditWorkflow.review(j);tr.classList.toggle('audit-pack-rejected-row',pack&&['cert:audit-pack','audit-plan'].includes(window.auditPackEntry)&&review?.status==='rejected');tr.classList.toggle('audit-pack-approved-row',pack&&window.auditPackEntry==='cert:audit-pack'&&review?.status==='approved');const notes=[j.notes,pack&&review?.status==='rejected'&&review.note?'Reject: '+review.note:'',types.includes('other')?j.otherAuditType:'',types.includes('surveillance')&&visit>2?'Surveillance ครั้งที่ '+visit+(j.manday?' • MD '+j.manday:''):'',!single&&j.manday?'MD รวม '+j.manday:''].filter(Boolean);cell(tr,notes.join(' • '));if(!pack){const status=cell(tr,'');status.replaceChildren();const label=document.createElement('span');label.className='audit-badge confirmed';label.textContent='อนุมัติแล้ว';label.style.cssText='background:#e2f4e8;color:#246640;border:1px solid #9acbad';status.append(label);} if(ongoing){const fields=findingCounts(j);
        if(showResult){
          const result=cell(tr,fields.noFindings?'✓':'—');result.className='audit-finding-count';
          result.setAttribute('aria-label',fields.noFindings?'ไม่พบข้อบกพร่อง':'ไม่ได้ระบุว่าไม่พบข้อบกพร่อง');
        }
        for(const key of ['majorCount','minorCount','ofiCount']){const value=fields[key];const count=cell(tr,value===0?'0':value);count.className='audit-finding-count';}}else if(pack)appendPackStatus(tr,j);if(options.followup)options.appendClosure(tr,j);
      else if(report){
        const closure=GicNCFollowup.read(j._record,{slot:j.slot,number:j.number});
        const closureCell=cell(tr,closure?.closed?'✓ ปิด NC':'—');
        closureCell.className='nc-closure-cell';
        if(closure?.closed&&closure.correctedPdf)closureCell.append(GicNCFollowup.fileLink(closure.correctedPdf));
        GicDriveReport.appendCell(tr,j,reviewPage);
        if(reviewPage)GicDriveReport.appendCompletionCell(tr,j);
      }
      tbody.append(tr);
    }
    if(!jobs.length){const tr=document.createElement('tr');const td=cell(tr,reviewPage?'ยังไม่มีรายงานที่ผ่านการอนุมัติ':options.followup?'ไม่มีงานที่ต้องติดตาม NC':pack&&window.auditPackEntry==='cert:audit-pack'&&packList.query.trim()?'ไม่พบงานใน Audit Pack ที่ตรงกับคำค้น':pack&&window.auditPackEntry==='status:schedule'?'ยังไม่มีงานพร้อมส่งกำหนดการ':'ยังไม่มี Audit Job ที่ยืนยันแล้ว');td.colSpan=pack?table.querySelector('colgroup').children.length:17;td.className='empty-clients';tbody.append(tr);}
  }
  function renderCertificatePicker(jobs){
    const picker=document.getElementById('certificate-job-picker'),details=document.getElementById('certificate-job-details'),previous=picker.value;
    picker.replaceChildren(new Option('เลือกออกใบรับรอง',''));
    jobs.forEach(j=>picker.add(new Option(j.number+' • '+j.company+' • '+(j.standards||[]).join(' / '),j.requestId+'|'+j.slot)));
    if([...picker.options].some(o=>o.value===previous))picker.value=previous;
    const paint=()=>{details.replaceChildren();const job=jobs.find(j=>j.requestId+'|'+j.slot===picker.value);if(!job)return;const p=document.createElement('p'),button=document.createElement('button');p.textContent='งานตรวจประเมินเลขที่ '+job.number+' • '+job.company;button.type='button';button.textContent='เปิด Audit Pack';button.onclick=()=>{window.auditPackEntry='status:certificates';window.openAuditPack(job.requestId,job.slot);};details.append(p,button);
      if(GicJobLifecycle.derive(job._record,job,job.slot).stage===6&&GicPermissions.can('delivery','edit',job._record,job)){
        const finish=document.createElement('button');finish.type='button';finish.textContent='ยืนยันจัดส่งและปิดงาน';
        finish.onclick=async()=>{
          if(!window.confirm('ยืนยันว่าจัดส่งเอกสารแล้วและปิดงาน '+job.number+'?'))return;
          finish.disabled=true;
          try{
            await GicSigning.updateWithAll(job.requestId,record=>{
              const current=record.auditJobs?.[job.slot];
              if(!current||current.number!==job.number||record.requestCancellation)throw Error('สถานะงานเปลี่ยนแล้ว กรุณาเลือกงานใหม่');
              GicPermissions.assert('delivery','edit',record,current);
              if(GicJobLifecycle.delivered(record,current))return record;
              if(GicJobLifecycle.derive(record,current,job.slot).stage!==6)throw Error('งานยังไม่ผ่านขั้นตอนก่อนจัดส่ง');
              const at=new Date().toISOString(),delivery={at,number:current.number,byId:GicAccounts.current().id};
              return {...record,auditJobs:{...record.auditJobs,[job.slot]:{...current,updatedAt:at,delivery}}};
            });
            await refreshSubmittedRequests();
            document.getElementById('certificate-job-message').textContent='จัดส่งและปิดงาน '+job.number+' แล้ว';
          }catch(err){finish.disabled=false;document.getElementById('certificate-job-message').textContent=err.message;}
        };
        details.append(finish);
      }
    };picker.onchange=paint;paint();picker.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('certificate-job-message').textContent=jobs.length?'มี '+jobs.length+' งานพร้อมเลือกออกใบรับรอง':'ยังไม่มีงานที่ส่งมา';
  }
  function changePackStatus(record,target,status,now){
    if(!['pending','approved','rejected'].includes(status))throw Error('สถานะไม่ถูกต้อง');
    const current=record.auditJobs?.[target.slot];
    if(!current||current.number!==target.number||current.status!=='confirmed')throw Error('ไม่พบ Audit Job นี้ กรุณาเปิดตารางใหม่');
    if(current.updatedAt!==target.updatedAt)throw Error('งานนี้มีการแก้ไขจากหน้าอื่น กรุณาเลือกสถานะอีกครั้ง');
    return {...record,auditJobs:{...record.auditJobs,[target.slot]:{...current,documentReviews:{...current.documentReviews,'audit-plan':{status,at:now}},auditPlanReview:null,auditPackStatus:status,auditPackUpdatedAt:now,updatedAt:now}}};
  }
  function statusBadge(status){
    const value=['approved','rejected'].includes(status)?status:'pending';
    const badge=document.createElement('span');badge.className='pack-decision-badge pack-decision-'+value;
    const paths={approved:'<path d="m14 5-4-4-9 9 9 9 9-9-3-3M6 10l4 4L20 4"/>',rejected:'<path d="m10 1 9 9-9 9-9-9Z M7 7l6 6m0-6-6 6"/>',pending:'<path d="M4 2h12v16H4z M7 6h6M7 10h6M7 14h3"/>'};
    badge.innerHTML='<svg viewBox="0 0 21 21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="round" aria-hidden="true">'+paths[value]+'</svg>';
    const label=document.createElement('span');label.textContent={approved:'Approved',rejected:'Rejected',pending:'รอพิจารณา'}[value];badge.append(label);return badge;
  }
  function appendPackStatus(row,job){
    const cell=document.createElement('td');cell.className='audit-pack-status-cell';cell.dataset.status=job.auditPackStatus||'pending';row.append(cell);
    if(window.auditPackEntry==='status:schedule'){
      const completed=GicAuditWorkflow.started(job);cell.dataset.status=completed?'schedule-completed':'schedule-pending';
      const badge=document.createElement('span');badge.className='schedule-status-badge '+(completed?'is-completed':'is-pending');badge.textContent=completed?'ดำเนินการเสร็จสิ้น':'รอดำเนินการ';cell.append(badge);
      if(completed){const stamp=document.createElement('div');stamp.className='schedule-completed-at';stamp.textContent='ดำเนินการเมื่อ '+new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'Asia/Bangkok'}).format(new Date(job.inProgressAt))+' น.';cell.append(stamp);if(job.inProgressBy){const by=document.createElement('div');by.className='schedule-completed-by';by.textContent='โดย '+job.inProgressBy;cell.append(by);}}
      return;
    }
    const review=GicAuditWorkflow.review(job);cell.dataset.status=review?.status||'pending';const badge=statusBadge(review?.status);if(!job.auditPlanSubmittedAt&&!['approved','rejected'].includes(review?.status))badge.querySelector('span').textContent='รอส่งตรวจ';cell.append(badge);cell.title=review?.note||'เปิดเอกสารจากเลขงานเพื่อตรวจสอบ';
    if(['approved','rejected'].includes(review?.status)){
      const at=[review.at,job.auditPackUpdatedAt].find(value=>value&&Number.isFinite(Date.parse(value)));
      const stamp=document.createElement('div');stamp.className='pack-review-timestamp';
      stamp.textContent=at?(review.status==='approved'?'อนุมัติเมื่อ ':'ไม่อนุมัติเมื่อ ')+new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'Asia/Bangkok'}).format(new Date(at))+' น.':'ไม่มีวัน–เวลาที่บันทึกไว้';
      cell.append(stamp);
    }

  }

  window.GicAuditPack={changeStatus:changePackStatus,statusBadge};
  const deleteDialog=document.getElementById('delete-audit-dialog'),deleteConfirm=document.getElementById('confirm-delete-audit'),deleteCancel=document.getElementById('cancel-delete-audit');
  let deletingJob=null,deleteBusy=false;
  function openDeleteAudit(job){deletingJob=job;document.getElementById('delete-audit-description').textContent='งานเลขที่ '+job.number+' • '+(job.company||'');document.getElementById('delete-audit-error').textContent='';deleteDialog.showModal();deleteCancel.focus();}
  deleteCancel.onclick=()=>{if(!deleteBusy)deleteDialog.close();};
  deleteDialog.addEventListener('cancel',event=>{if(deleteBusy)event.preventDefault();});
  deleteConfirm.onclick=async()=>{if(deleteBusy||!deletingJob)return;deleteBusy=true;deleteConfirm.disabled=deleteCancel.disabled=true;const target=deletingJob;try{
    await GicSigning.update(target.requestId,record=>{
      const current=record.auditJobs?.[target.slot];
      if(!current||current.number!==target.number)throw Error('ไม่พบงานนี้ กรุณาเปิดตารางใหม่');
      if(current.updatedAt!==target.updatedAt)throw Error('งานนี้มีการแก้ไข กรุณาปิดหน้าต่างแล้วเลือกลบใหม่');
      const auditJobs={...record.auditJobs};delete auditJobs[target.slot];
      // Retain deleted job numbers so new jobs never reuse a deleted identifier.
      return {...record,auditJobs,deletedAuditJobNumbers:[...new Set([...(record.deletedAuditJobNumbers||[]),current.number])]};
    });deleteDialog.close();deletingJob=null;await refreshSubmittedRequests();await window.prepareAuditMenu?.();
  }catch(error){document.getElementById('delete-audit-error').textContent=error.message;}finally{deleteBusy=false;deleteConfirm.disabled=deleteCancel.disabled=false;}};
  const requestDeleteDialog=document.getElementById('delete-status-request-dialog'),requestDeleteConfirm=document.getElementById('confirm-delete-status-request'),requestDeleteCancel=document.getElementById('cancel-delete-status-request');
  let requestDeleteTarget=null,requestDeleteBusy=false;
  function openDeleteStatusRequest(record){requestDeleteTarget=record;document.getElementById('delete-status-request-description').textContent='คำขอ '+record.id+' • '+(record.company||'');document.getElementById('delete-status-request-error').textContent='';requestDeleteDialog.showModal();requestDeleteCancel.focus();}
  requestDeleteCancel.onclick=()=>{if(!requestDeleteBusy)requestDeleteDialog.close();};
  requestDeleteDialog.addEventListener('cancel',event=>{if(requestDeleteBusy)event.preventDefault();});
  requestDeleteConfirm.onclick=async()=>{if(requestDeleteBusy||!requestDeleteTarget)return;requestDeleteBusy=true;requestDeleteConfirm.disabled=requestDeleteCancel.disabled=true;const target=requestDeleteTarget;try{
    await GicSigning.update(target.id,record=>{
      if(record.workflowStatus!=='submitted'||record.requestStageCompletedAt||Object.values(record.auditJobs||{}).some(j=>j.status==='confirmed'))throw Error('คำขอนี้เปลี่ยนสถานะแล้ว กรุณาปิดแล้วเปิดรายการใหม่');
      if(record.updatedAt!==target.updatedAt)throw Error('คำขอนี้มีการแก้ไข กรุณาปิดหน้าต่างแล้วเลือกลบใหม่');
      const now=new Date().toISOString();return {...record,workflowStatus:'removed',removedFromRequestQueueAt:now,updatedAt:now};
    });requestDeleteDialog.close();requestDeleteTarget=null;await refreshSubmittedRequests();
  }catch(error){document.getElementById('delete-status-request-error').textContent=error.message;}finally{requestDeleteBusy=false;requestDeleteConfirm.disabled=requestDeleteCancel.disabled=false;}};
  window.refreshSubmittedRequests=refreshSubmittedRequests;
  window.addEventListener('gic-sign-change',refreshSubmittedRequests);
  window.addEventListener('focus',()=>{
    // Returning from a native file picker can trigger focus before the change event.
    if(document.querySelector('#audit-pack-rows .nc-closure-cell .nc-closure-action:not([hidden]):not(.nc-closure-view)'))return;
    refreshSubmittedRequests();
  });
  refreshSubmittedRequests();
  window.GicAuditStatus=Object.freeze({setCounts,renderFollowup:(jobs,options)=>renderAuditJobs(jobs,true,{...options,followup:true})});
  setCounts();
})();
