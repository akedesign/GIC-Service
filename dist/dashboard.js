const title=document.getElementById('page-title');
const CLIENT_KEY='gic-service.clients.v1';
let saving=false;
function readClients(){const raw=GicCloud.cacheGet(CLIENT_KEY);const rows=raw?JSON.parse(raw):[];if(!Array.isArray(rows)||rows.some(r=>!r||!/^27\d{4}$/.test(r.id)||typeof r.company!=='string'||typeof r.address!=='string'))throw Error('ไม่สามารถอ่านข้อมูลลูกค้าเดิมได้ กรุณาตรวจสอบข้อมูลก่อนบันทึก');return rows;}
function nextClientId(rows){const n=rows.reduce((max,r)=>Math.max(max,Number(r.id.slice(2))),GicCloud.data.clientSequence||0)+1;if(n>9999)throw Error('เลขลูกค้าชุดปี 2027 ครบ 9999 รายการแล้ว');return '27'+String(n).padStart(4,'0');}
function newestClientsFirst(rows){return rows.slice().sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||Number(b.id)-Number(a.id));}
let clientPage=1,clientPageQuery='';
const CLIENT_PAGE_SIZE=10;
function renderClientPagination(total){
 const nav=document.getElementById('client-pagination'),pages=Math.max(1,Math.ceil(total/CLIENT_PAGE_SIZE));nav.replaceChildren();nav.hidden=pages<=1;
 if(pages<=1)return;
 const add=(text,page,label,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=disabled;b.setAttribute('aria-label',label);if(page===clientPage&&/^\d+$/.test(text))b.setAttribute('aria-current','page');b.onclick=()=>{clientPage=page;renderClients();document.querySelector('.registry .table-heading').scrollIntoView({block:'start'});const current=nav.querySelector('[aria-current="page"]');current?.focus({preventScroll:true});};nav.append(b);};
 add('‹',clientPage-1,'หน้าก่อนหน้า',clientPage===1);
 const visible=new Set([1,pages]);for(let p=Math.max(1,clientPage-2);p<=Math.min(pages,clientPage+2);p++)visible.add(p);
 if(clientPage<=3)for(let p=1;p<=Math.min(5,pages);p++)visible.add(p);
 if(clientPage>=pages-2)for(let p=Math.max(1,pages-4);p<=pages;p++)visible.add(p);
 let previous=0;for(const page of [...visible].sort((a,b)=>a-b)){if(previous&&page-previous>1){const dots=document.createElement('span');dots.textContent='…';nav.append(dots);}add(String(page),page,'หน้า '+page);previous=page;}
 add('›',clientPage+1,'หน้าถัดไป',clientPage===pages);
}
let clientSearchTurn=0;
async function renderClients(){const turn=++clientSearchTurn;const searchValue=document.getElementById("client-search").value;let linkedRecords=[];try{linkedRecords=await GicSigning.all();}catch{}if(turn!==clientSearchTurn)return;window.GicDataOverview?.render();try{const rows=newestClientsFirst(GicClientHistory.withJobCancellations(readClients(),linkedRecords));for(const key of Object.keys(GicClientHistory.labels))document.getElementById(key+'-client-count').textContent=rows.filter(r=>GicClientHistory.status(r)===key).length.toLocaleString('th-TH');const tbody=document.getElementById('client-rows');tbody.replaceChildren();const query=document.getElementById('client-search').value.trim().normalize('NFKC').toLocaleLowerCase();const filtered=rows.filter(r=>([r.id,r.company,r.address,r.province].some(v=>String(v||'').normalize('NFKC').toLocaleLowerCase().includes(query))||linkedRecords.some(record=>String(record.clientId)===String(r.id)&&GicAuditSearch.matches(record,query))));if(query!==clientPageQuery){clientPage=1;clientPageQuery=query;}clientPage=Math.max(1,Math.min(clientPage,Math.ceil(filtered.length/CLIENT_PAGE_SIZE)||1));const pageOffset=(clientPage-1)*CLIENT_PAGE_SIZE;renderClientPagination(filtered.length);filtered.slice(pageOffset,pageOffset+CLIENT_PAGE_SIZE).forEach((r,i)=>{const tr=document.createElement('tr');[pageOffset+i+1,r.id,r.company,r.address,r.phone||'—',r.contact||'—'].forEach((value,column)=>{const td=document.createElement('td');if(column===4){td.className='client-phone-cell';String(value).split(/[,;\/\n\r]+/).map(part=>part.trim()).filter(Boolean).forEach(phone=>{const line=document.createElement('div');line.textContent=phone;td.append(line);});if(!td.children.length)td.textContent='—';}else td.textContent=value;tr.append(td)});tr.className=r.jobCancelled?'client-job-cancelled':r.status==='cancelled'?'client-cancelled':'';const actions=document.createElement('td');actions.className='client-actions';[['แก้ไข','edit'],...Object.entries(GicClientHistory.labels).map(([key,label])=>[label,key])].forEach(([label,action])=>{const b=document.createElement('button');b.type='button';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.8');icon.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',action==='edit'?'m15 5 4 4M4 16l-1 5 5-1L20 8a2.8 2.8 0 0 0-4-4Z':({"pending": "M12 7v5l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "active": "m7 12 3 3 7-7 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "suspended": "M9 8v8m6-8v8 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "cancelled": "m8 8 8 8m0-8-8 8 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0", "revoked": "M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6L12 2Z m-4 6 8 8m0-8-8 8", "cancel-job": "M8 6V4h8v2 M3 6h18v15H3Z m5 5 8 6m0-6-8 6"})[action]);icon.append(path);const text=document.createElement('span');text.textContent=label;b.append(icon,text);b.className='row-action action-'+action;b.dataset.clientId=r.id;b.dataset.action=action;if(action!=='edit'){const selected=GicClientHistory.status(r)===action;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));}b.setAttribute('aria-label',label+' '+r.company);actions.append(b)});
const statusOptions=[...actions.querySelectorAll('button')].filter(b=>b.dataset.action!=='edit');
const selected=statusOptions.find(b=>b.classList.contains('selected'))||statusOptions[0];
const trigger=document.createElement('button');trigger.type='button';trigger.className='client-status-trigger '+selected.className.replace('row-action','');trigger.append(...[...selected.childNodes].map(n=>n.cloneNode(true)));const chevron=document.createElementNS('http://www.w3.org/2000/svg','svg');chevron.setAttribute('class','client-status-chevron');chevron.setAttribute('viewBox','0 0 24 24');chevron.setAttribute('fill','none');chevron.setAttribute('stroke','currentColor');chevron.setAttribute('stroke-width','2');chevron.setAttribute('stroke-linecap','round');chevron.setAttribute('stroke-linejoin','round');chevron.setAttribute('aria-hidden','true');const arrowPath=document.createElementNS('http://www.w3.org/2000/svg','path');arrowPath.setAttribute('d','m6 9 6 6 6-6');chevron.append(arrowPath);trigger.append(chevron);trigger.setAttribute('aria-label','สถานะลูกค้า '+r.company);trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-haspopup','true');
const menu=document.createElement('div');menu.className='client-status-menu';menu.id='client-status-'+r.id;menu.setAttribute('popover','auto');menu.setAttribute('aria-label','เลือกสถานะลูกค้า');trigger.setAttribute('popovertarget',menu.id);statusOptions.forEach(b=>{menu.append(b);b.addEventListener('click',()=>menu.hidePopover());});
menu.addEventListener('toggle',e=>{trigger.setAttribute('aria-expanded',String(e.newState==='open'));});
function positionMenu(){const rect=trigger.getBoundingClientRect(),height=Math.min(338,innerHeight-16);menu.style.maxHeight=height+'px';menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-216))+'px';menu.style.top=Math.max(8,Math.min(rect.bottom+8,innerHeight-height-8))+'px';}
trigger.addEventListener('click',positionMenu);
actions.append(trigger,menu);tr.append(actions);tbody.append(tr)});if(!filtered.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.className='empty-clients';td.textContent=query?'ไม่พบลูกค้าที่ตรงกับคำค้นหา':'ยังไม่มีข้อมูลลูกค้า — เพิ่มลูกค้าจากเมนูการรับรองระบบงาน';tr.append(td);tbody.append(tr)}document.getElementById('client-count').textContent=query?filtered.length+' จาก '+rows.length+' รายการ':rows.length+' รายการ';document.getElementById('client-id').value=nextClientId(rows);document.getElementById('client-error').textContent='';}catch(e){document.getElementById('client-id').value='';document.getElementById('client-error').textContent=e.message;}}
function showPage(name,options={}){if(window.GicPermissions&&!GicPermissions.beforePage(name))return;if(['cert:audit-report','status:audit-report-notice'].includes(name))name='status:audit-report';if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditMajorNC&&!GicAuditMajorNC.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditPhotoPermission&&!GicAuditPhotoPermission.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditImpartiality&&!GicAuditImpartiality.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditMatrix&&!GicAuditMatrix.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditReport&&!GicAuditReport.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditDataConfirmation&&!GicAuditDataConfirmation.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditAttendance&&!GicAuditAttendance.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditChecklist&&!GicAuditChecklist.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditConfirmation&&!GicAuditConfirmation.canLeave())return;if(name!=='cert:audit-pack-detail'&&!document.getElementById('audit-pack-detail').hidden&&window.GicAuditPlan&&!GicAuditPlan.canLeave())return;const leave=name==='ลางาน';document.getElementById('leave-page').hidden=!leave;if(leave)window.GicLeave?.refresh();const referrals=name==='referrals';
const legacy=name==='ลูกค้าเก่า';window.GicLegacyClients?.navigate(legacy);
const resumeAudit=window.GicReferrals?.navigate(name,options);
const archive=name==='job-files';document.getElementById('job-files-content').hidden=!archive;if(archive)window.GicJobFiles?.refresh();const renewals=name==='renewals';document.getElementById('renewals-content').hidden=!renewals;if(renewals)window.GicRenewals?.render();const tracking=name==='job-progress';document.getElementById('job-progress-content').hidden=!tracking;if(tracking)window.GicJobProgress?.refresh();const statusCard=[...document.querySelectorAll('.audit-status-card, .nav-item[data-status-label]')].find(b=>b.dataset.page===name||(name==='status:audit-report'&&b.dataset.page==='cert:audit-report')),packDetail=name==='cert:audit-pack-detail',status=!!statusCard||packDetail||name==='status:corrections';document.getElementById('audit-pack-detail').hidden=!packDetail;document.getElementById('audit-status-content').hidden=!status;const statusBack=document.querySelector('#audit-status-content > .status-back');statusBack.dataset.page=packDetail?(window.auditPackEntry==='report-inbox'?'แจ้งเตือน':GicNCFlow.labels[window.auditPackEntry]?window.auditPackEntry:window.auditPackEntry==='status:in-progress'?'status:in-progress':window.auditPackEntry==='status:schedule'?'status:schedule':window.auditPackEntry==='audit-plan'?'audit-plan':'cert:audit-pack'):'Dashboard';statusBack.toggleAttribute('data-gic-action',!packDetail);
statusBack.querySelector('svg').style.display=packDetail?'none':'';
statusBack.querySelector('span').textContent=packDetail?(window.auditPackEntry==='report-inbox'?'กลับแจ้งเตือน':GicNCFlow.labels[window.auditPackEntry]?'กลับ'+GicNCFlow.labels[window.auditPackEntry]:window.auditPackEntry==='status:in-progress'?'กลับอยู่ระหว่างดำเนินการ':window.auditPackEntry==='status:schedule'?'กลับส่งกำหนดการ':window.auditPackEntry==='audit-plan'?'กลับ Audit Plan':'กลับ Audit Pack'):'กลับ Dashboard';const submitted=name==='status:requests'||name==='cert:request-number';document.getElementById('submitted-requests-panel').hidden=!submitted;const confirmed=name==='status:audit-job';document.getElementById('confirmed-audits-panel').hidden=!confirmed;const ncPage=window.GicNCFlow?.labels[name],auditPack=name==='cert:audit-pack'||name==='audit-plan'||name==='status:schedule'||name==='status:in-progress'||['status:nc-followup','status:corrections','status:audit-report'].includes(name);const deliveryPage=name==='status:delivery';document.getElementById('delivery-job-panel').hidden=!deliveryPage;if(deliveryPage)window.refreshSubmittedRequests?.();const certificatePage=name==='status:certificates';document.getElementById('certificate-job-panel').hidden=!certificatePage;if(certificatePage){window.auditPackEntry=name;window.refreshSubmittedRequests?.();}if(auditPack){window.auditPackEntry=name;document.querySelector('#audit-pack-panel h2').textContent='ทะเบียนแผนงานการตรวจรับรอง — '+(ncPage|| (name==='status:in-progress'?'อยู่ระหว่างดำเนินการ':name==='status:schedule'?'ส่งกำหนดการ':name==='audit-plan'?'Audit Plan':'Audit Pack'));}if(packDetail)document.getElementById('pack-back').textContent=window.auditPackEntry==='report-inbox'?'กลับแจ้งเตือน':GicNCFlow.labels[window.auditPackEntry]?'กลับตาราง'+GicNCFlow.labels[window.auditPackEntry]:window.auditPackEntry==='status:in-progress'?'กลับตารางอยู่ระหว่างดำเนินการ':window.auditPackEntry==='status:schedule'?'กลับตารางส่งกำหนดการ':window.auditPackEntry==='audit-plan'?'กลับตาราง Audit Plan':'กลับตาราง Audit Pack';document.getElementById('audit-pack-panel').hidden=!auditPack;if(auditPack)window.refreshSubmittedRequests?.();const impartialityRegister=name==='cert:impartiality';document.getElementById('impartiality-register-panel').hidden=!impartialityRegister;if(impartialityRegister)window.GicImpartialityRegister?.refresh();const auditLog=name==='cert:audit-log';document.getElementById('audit-log-panel').hidden=!auditLog;const decisionReview=name==='status:decision-review';
document.getElementById('decision-review-panel').hidden=!decisionReview;
if(decisionReview)window.refreshSubmittedRequests?.();
const emptyStatus=document.querySelector('.audit-status-empty');emptyStatus.textContent=name==='status:report-review'?'ตัวอย่างเมนู '+statusCard.dataset.statusLabel:'';emptyStatus.hidden=decisionReview||submitted||confirmed||auditLog||auditPack||packDetail||impartialityRegister||certificatePage||deliveryPage;if(confirmed)window.refreshSubmittedRequests?.();if(submitted)window.refreshSubmittedRequests?.();const calendar=name==='job-calendar';document.getElementById('job-calendar-content').hidden=!calendar;if(calendar)window.refreshJobCalendar?.();const clients=['การรับรองระบบงาน','ทะเบียนลูกค้า'].includes(name),requests=name==='ทะเบียนคำขอ',home=name==='Dashboard',audit=name==='Audit Job',settings=name==='Setting',notifications=name==='แจ้งเตือน';document.getElementById('notifications-content').hidden=!notifications;if(notifications&&window.refreshNotifications)window.refreshNotifications();window.GicWorkspace.scrollTo(0,0);title.textContent=referrals?'ทะเบียนผู้แนะนำงาน':renewals?'รอบตรวจ / ต่ออายุ':archive?'แฟ้มเอกสารงาน':tracking?'ติดตามความคืบหน้างาน':calendar?'Job Calendar':packDetail?(GicNCFlow.labels[window.auditPackEntry]|| (window.auditPackEntry==='status:in-progress'?'อยู่ระหว่างดำเนินการ':window.auditPackEntry==='status:schedule'?'ส่งกำหนดการ':window.auditPackEntry==='audit-plan'?'Audit Plan':'Audit Pack')):status?(statusCard?.dataset.statusLabel||GicNCFlow.labels[name]):clients?'ทะเบียนลูกค้า':name;document.getElementById('dashboard-content').hidden=!home;if(home){window.GicDataOverview?.render();window.GicAuditCounter?.render();}document.getElementById('clients-content').hidden=!clients;document.getElementById('requests-content').hidden=!requests;document.getElementById('module-content').hidden=legacy||referrals||renewals||leave||archive||tracking||home||clients||requests||audit||settings||notifications||status||calendar;document.getElementById('settings-content').hidden=!settings;document.getElementById('audit-content').hidden=!audit;if(audit&&!resumeAudit&&window.prepareAuditPage)window.prepareAuditPage();document.getElementById('open-request').hidden=name!=='การรับรองระบบงาน';if(requests&&window.prepareRequest)window.prepareRequest();document.getElementById('module-title').textContent=name;document.querySelectorAll('.nav-item[data-page]').forEach(b=>{const active=b.dataset.page===name||(b.dataset.page==='cert:audit-report'&&(name==='status:audit-report'||(packDetail&&window.auditPackEntry==='status:audit-report')))||(packDetail&&b.dataset.page===(window.auditPackEntry||'cert:audit-pack'))||(requests&&b.dataset.page==='การรับรองระบบงาน')||(name==='ใบกำกับภาษี/ใบเสร็จรับเงิน'&&b.dataset.page==='ใบกำกับภาษี');b.classList.toggle('active',active);if(active){b.setAttribute('aria-current','page');document.getElementById('module-icon').innerHTML=b.querySelector('svg').outerHTML}else b.removeAttribute('aria-current')});const inCertification=name==='status:audit-report'||name.startsWith('cert:')||legacy||clients||requests||audit;certificationNav.setActive(inCertification);
financeNav.setActive(!!financeNav.menu.querySelector('[aria-current="page"]'));
if(clients){const formView=name==='การรับรองระบบงาน';document.getElementById('client-form').hidden=!formView;document.querySelector('.registry').hidden=formView;document.querySelector('.client-intro').hidden=!formView;renderClients();}}
const mobileNavigation=matchMedia('(max-width:650px)');
function sidebarGroup(id,remember=false){
 const toggle=document.getElementById(id+'-toggle');
 const menu=document.getElementById(id+'-submenu');
 const group=toggle.parentElement;
 const key='gic.sidebar.'+id+'.'+window.GicAccounts?.current()?.id;
 function expand(open){
  if(open&&mobileNavigation.matches){
   for(const other of sidebarGroups)if(other.menu!==menu)other.expand(false);
  }
  menu.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
 }
 function choose(open){
  expand(open);
  if(remember)try{localStorage.setItem(key,String(open));}catch{}
 }
 toggle.addEventListener('click',()=>choose(menu.hidden));
 menu.addEventListener('keydown',e=>{
  if(e.key==='Escape'){choose(false);toggle.focus();}
 });
 return {menu,expand,
  setActive(active){
   toggle.classList.toggle('active',active);
   if(active&&!group.closest('.sidebar-collapsed'))expand(true);
  },
  position(){
   if(mobileNavigation.matches)document.querySelector('aside nav').after(menu);
   else group.append(menu);
  },
  restore(){
   if(remember&&!mobileNavigation.matches)try{expand(localStorage.getItem(key)==='true');}catch{}
  }
 };
}
const certificationNav=sidebarGroup('certification');
const financeNav=sidebarGroup('finance',true);
const sidebarGroups=[certificationNav,financeNav];
function positionSidebarGroups(){
 for(const group of sidebarGroups)group.position();
 if(mobileNavigation.matches&&!certificationNav.menu.hidden&&!financeNav.menu.hidden){
  (financeNav.menu.querySelector('[aria-current]')?certificationNav:financeNav).expand(false);
 }
}
mobileNavigation.addEventListener('change',positionSidebarGroups);
positionSidebarGroups();
financeNav.restore();
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
document.getElementById('back-dashboard').addEventListener('click',()=>showPage('Dashboard'));

function showClientCreated(client){
 const dialog=document.createElement('dialog');dialog.className='audit-success-dialog';dialog.setAttribute('aria-labelledby','client-success-title');
 dialog.innerHTML='<div class="audit-success-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg></div><h2 id="client-success-title">เพิ่มลูกค้าใหม่เรียบร้อยแล้ว</h2><p><strong data-client-company></strong><br><span data-client-number></span><br>ข้อมูลลูกค้าได้รับการบันทึกแล้ว<br>กด “ตกลง” เพื่อกรอกข้อมูลคำขอต่อ</p><button type="button" id="client-success-ok" autofocus>ตกลง</button>';
 dialog.querySelector('[data-client-company]').textContent=client.company;
 dialog.querySelector('[data-client-number]').textContent='Client ID: '+client.id;
 document.body.append(dialog);
 return new Promise(resolve=>{dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();resolve();},{once:true});dialog.showModal();});
}
document.getElementById('client-form').addEventListener('submit',async event=>{event.preventDefault();if(saving)return;const company=document.getElementById('company-name').value.trim(),address=document.getElementById('company-address').value.trim(),error=document.getElementById('client-error');if(!company||!address){error.textContent='กรุณากรอกชื่อบริษัทและที่อยู่ให้ครบถ้วน';return}for(const [id,label] of [['client-phone','เบอร์ติดต่อ'],['client-contact','ชื่อผู้ติดต่อ'],['client-province','จังหวัด']]){const field=document.getElementById(id);if(!field.value.trim()){error.textContent='กรุณากรอก'+label;field.focus();return;}}if(!navigator.locks){error.textContent='เบราว์เซอร์นี้ไม่รองรับการบันทึกอย่างปลอดภัย กรุณาใช้ Chrome, Edge หรือ Safari รุ่นปัจจุบัน';return}saving=true;const btn=event.submitter||document.querySelector('.continue-btn');btn.disabled=true;try{const client=await navigator.locks.request('gic-client-register',async()=>{const rows=readClients();window.GicPermissions?.assert('clients','create');const record={createdById:GicAccounts.current()?.id,id:nextClientId(rows),company,address,province:document.getElementById('client-province').value,phone:document.getElementById('client-phone').value.trim(),contact:document.getElementById('client-contact').value.trim(),status:'pending',createdAt:new Date().toISOString()};const saved=GicClientHistory.initialize(record,GicAccounts.current(),record.createdAt);return await GicCloud.client(null,saved)});document.getElementById('client-form').reset();error.textContent='';await showClientCreated(client);if(window.beginClientRequest)await window.beginClientRequest(client.id);showPage('ทะเบียนคำขอ');title.tabIndex=-1;title.focus();window.GicWorkspace.scrollTo(0,0);}catch(e){error.textContent='บันทึกไม่สำเร็จ: '+e.message;}finally{saving=false;btn.disabled=false}});
window.addEventListener('storage',event=>{if(event.key===CLIENT_KEY&&!document.getElementById('clients-content').hidden)renderClients()});

let editingClientId=null,editingClientRevision=null;
const editDialog=document.getElementById('edit-client-dialog');
function closeEdit(){editDialog.close();editingClientId=null;}
document.getElementById('close-edit').addEventListener('click',closeEdit);
document.getElementById('cancel-edit').addEventListener('click',closeEdit);
async function updateClient(id,changes){return GicCloud.client(id,changes,id===editingClientId?editingClientRevision:undefined);}
const deleteClientButton=document.getElementById('delete-client');
const deleteClientDialog=document.getElementById('delete-client-dialog');
const confirmDeleteClient=document.getElementById('confirm-delete-client');
const cancelDeleteClient=document.getElementById('cancel-delete-client');
deleteClientButton.onclick=()=>{
 if(GicAccounts.current()?.role!=='Manager'||!editDialog.open||document.getElementById('save-edit').disabled)return;
 const row=readClients().find(client=>client.id===editingClientId);
 if(!row){document.getElementById('edit-error').textContent='ไม่พบข้อมูลลูกค้า กรุณาเปิดทะเบียนใหม่';return;}
 document.getElementById('delete-client-description').textContent=row.company+' · Client ID '+row.id;
 document.getElementById('delete-client-error').textContent='';
 deleteClientDialog.showModal();
 cancelDeleteClient.focus();
};
cancelDeleteClient.onclick=()=>deleteClientDialog.close();
deleteClientDialog.addEventListener('cancel',event=>{if(confirmDeleteClient.disabled)event.preventDefault();});
confirmDeleteClient.onclick=async()=>{
 if(!deleteClientDialog.open||!editingClientId||confirmDeleteClient.disabled||GicAccounts.current()?.role!=='Manager')return;
 const id=editingClientId;
 confirmDeleteClient.disabled=cancelDeleteClient.disabled=true;
 try{
  await GicCloud.api('delete-client',{id,expected:editingClientRevision});
  deleteClientDialog.close();closeEdit();
  document.getElementById('registry-message').textContent='ลบลูกค้า '+id+' ออกจากทะเบียนแล้ว';
  await GicCloud.refresh();
  await renderClients();
 }catch(e){
  document.getElementById(deleteClientDialog.open?'delete-client-error':'registry-message').textContent=e.message;
 }finally{confirmDeleteClient.disabled=cancelDeleteClient.disabled=false;}
};
document.getElementById('client-rows').addEventListener('click',async event=>{const button=event.target.closest('button[data-client-id]');if(!button)return;const id=button.dataset.clientId,action=button.dataset.action;const message=document.getElementById('registry-message');try{if(action==='edit'){const row=readClients().find(r=>r.id===id);if(!row)throw Error('ไม่พบข้อมูลลูกค้า');editingClientId=id;editingClientRevision=row._cloudRevision;document.getElementById('edit-client-id').textContent='Client ID: '+id;document.getElementById('edit-company').value=row.company;document.getElementById('edit-address').value=row.address;document.getElementById('edit-province').value=row.province||'';document.getElementById('edit-province').dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('edit-phone').value=row.phone||'';document.getElementById('edit-contact').value=row.contact||'';document.getElementById('edit-error').textContent='';deleteClientButton.hidden=GicAccounts.current()?.role!=='Manager';editDialog.showModal();return;}button.disabled=true;await updateClient(id,{status:action==='cancel-job'?'cancelled':action,jobCancelled:action==='cancel-job'});renderClients();message.textContent='เปลี่ยนสถานะเป็น '+GicClientHistory.labels[action]+' แล้ว';}catch(e){message.textContent='บันทึกไม่สำเร็จ: '+e.message;}finally{button.disabled=false;}});
document.getElementById('edit-client-form').addEventListener('submit',async event=>{event.preventDefault();const company=document.getElementById('edit-company').value.trim(),address=document.getElementById('edit-address').value.trim(),error=document.getElementById('edit-error');if(!company||!address){error.textContent='กรุณากรอกชื่อบริษัทและที่อยู่ให้ครบถ้วน';return;}const button=document.getElementById('save-edit');if(button.disabled)return;button.disabled=true;try{await updateClient(editingClientId,{company,address,province:document.getElementById('edit-province').value,phone:document.getElementById('edit-phone').value.trim(),contact:document.getElementById('edit-contact').value.trim()});renderClients();closeEdit();document.getElementById('registry-message').textContent='บันทึกการแก้ไขเรียบร้อยแล้ว';}catch(e){error.textContent='บันทึกไม่สำเร็จ: '+e.message;}finally{button.disabled=false;}});

if(location.hash==='#requests')showPage('ทะเบียนคำขอ');

document.getElementById('client-search').addEventListener('input',renderClients);

document.getElementById("add-new-client").addEventListener("click",()=>{showPage("การรับรองระบบงาน");document.getElementById("client-form").scrollIntoView({block:"start"});document.getElementById("company-name").focus({preventScroll:true});});

window.addEventListener("gic-sign-change",()=>{renderClients();});
