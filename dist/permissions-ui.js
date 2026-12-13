(()=>{
'use strict';
const P=GicPermissions,$=id=>document.getElementById(id);
const settings=$('settings-content');if(!settings)return;
const card=document.createElement('section');card.className='client-panel permission-settings';card.hidden=true;
card.innerHTML='<div><p class="overline">MANAGER ONLY</p><h2>สิทธิ์การเข้าถึง</h2><p>กำหนดเมนู ขอบเขตงาน และการทำงานของแต่ละบทบาท</p></div><button type="button" id="open-permissions" data-gic-action>จัดการสิทธิ์การเข้าถึง<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg></button>';
settings.querySelector('.settings-management-tools').prepend(card);
const dialog=document.createElement('dialog');dialog.id='permissions-dialog';dialog.className='permissions-dialog';dialog.setAttribute('aria-labelledby','permissions-title');
dialog.innerHTML='<div class="permission-heading"><div><p class="overline">GIC SERVICE · MANAGER ONLY</p><h2 id="permissions-title">สิทธิ์การเข้าถึง</h2><p>เลือกบทบาท แล้วกำหนดสิทธิ์การใช้งาน</p></div><button data-ui-close type="button" data-permission-close aria-label="ปิดหน้าตั้งค่าสิทธิ์">×</button></div><div class="permission-layout"><nav class="permission-roles" aria-label="บทบาทผู้ใช้งาน"></nav><section class="permission-editor"><h3 id="permission-role-title"></h3><p id="permission-role-note" class="permission-note"></p><div class="permission-scroll"><table><thead><tr><th>เมนู / ฟังก์ชัน</th><th>ขอบเขตข้อมูล</th><th>ดู</th><th>เพิ่ม</th><th>แก้ไข</th><th>อนุมัติ</th></tr></thead><tbody></tbody></table></div><label class="permission-rule"><input type="checkbox" id="permission-self-review"> ห้ามพิจารณา Audit Plan ที่ตนเองเป็นผู้ส่งตรวจ (ยกเว้น Admin ที่มีสิทธิ์อนุมัติ)</label><p class="permission-help">“งานที่ได้รับมอบหมาย” อ้างอิงชื่อผู้ตรวจของบัญชีที่ตรงกับทีมใน Audit Job หรือบัญชีที่สร้างงาน ส่วน Audit Plan ใช้ตรวจสอบและพิจารณาเท่านั้น</p></section></div><div class="permission-footer"><div><p id="permission-message" role="status"></p><small id="permission-updated"></small><small>บัญชีและสิทธิ์เก็บในฐานข้อมูลกลาง ยังไม่ซิงก์ข้ามเครื่อง</small></div><div><button type="button" data-permission-cancel>ยกเลิก</button><button type="button" data-permission-save>บันทึกสิทธิ์</button></div></div>';
document.body.append(dialog);
let draft=null,role='Admin',dirty=false,busy=false;
const labels={Manager:'เข้าถึงทุกส่วนของระบบ',Admin:'ดูแลงานตามสิทธิ์ที่กำหนด',Staff:'เจ้าหน้าที่ภายใน',Auditor:'ผู้ตรวจประเมิน',Freelance:'ผู้ตรวจภายนอก'};
function mark(){dirty=true;$('permission-message').textContent='มีการเปลี่ยนแปลงที่ยังไม่บันทึก';}
function renderRole(){
 P.manager();$('permission-role-title').textContent='ตั้งค่าสิทธิ์ : '+role;
 $('permission-role-note').textContent=role==='Manager'?'Manager เป็นสิทธิ์สูงสุด ปรับลดสิทธิ์ของบทบาทนี้ไม่ได้':role==='Admin'?'เลือก “ดู” ที่สถานะการทำงานของทีม เพื่อให้ Admin ดูสถานะและสถิติรายเดือน หากต้องการให้ดูผลงานรายปี ให้เปิด “ดู KPI รายปี” เพิ่ม':'การเงินและหน้าตั้งค่าสิทธิ์สงวนไว้สำหรับ Manager เท่านั้น';
 for(const b of dialog.querySelectorAll('[data-role]')){b.classList.toggle('selected',b.dataset.role===role);b.setAttribute('aria-pressed',String(b.dataset.role===role));}
 const body=dialog.querySelector('tbody');body.replaceChildren();
 for(const m of P.modules){const rule=draft.roles[role][m.id],tr=document.createElement('tr');const title=document.createElement('th');title.scope='row';title.textContent=m.label;tr.append(title);
 const scope=document.createElement('td');if(m.id==='finance'&&role==='Admin'){const select=document.createElement('select');select.setAttribute('aria-label','การเงินบริษัท Admin');select.add(new Option('ไม่อนุญาต','deny'));select.add(new Option('อนุญาต','allow'));select.value=rule.view?'allow':'deny';select.onchange=()=>{rule.view=rule.create=rule.edit=select.value==='allow';mark();renderRole();};scope.append(select);}else if(m.scoped){const select=document.createElement('select');select.setAttribute('aria-label','ขอบเขต '+m.label);select.add(new Option('ทุกงาน','all'));select.add(new Option('งานที่ได้รับมอบหมาย','assigned'));select.value=rule.scope;select.disabled=role==='Manager'||!rule.view;select.onchange=()=>{rule.scope=select.value;mark();};scope.append(select);}else scope.textContent=m.id==='users'&&role==='Admin'?'เพิ่ม Staff, Auditor, Freelance, Admin / แก้ไข Staff, Auditor, Freelance':m.id==='finance'&&role!=='Manager'?'ไม่อนุญาต':'ทั้งหมด';tr.append(scope);
 for(const action of ['view','create','edit','approve']){const cell=document.createElement('td');if(m.actions.includes(action)){const input=document.createElement('input');input.type='checkbox';input.checked=rule[action];input.disabled=role==='Manager'||m.id==='finance'||['users','teamPresence','annualKpi'].includes(m.id)&&!['Admin','Manager'].includes(role)||m.id==='annualKpi'&&!draft.roles[role].teamPresence.view||action!=='view'&&!rule.view;input.setAttribute('aria-label',m.label+' '+({view:'ดู',create:'เพิ่ม',edit:'แก้ไข',approve:'อนุมัติ'}[action]));input.onchange=()=>{rule[action]=input.checked;if(m.id==='teamPresence'&&action==='view'&&!input.checked)draft.roles[role].annualKpi.view=false;if(action==='view'&&!input.checked)rule.create=rule.edit=rule.approve=false;mark();renderRole();};cell.append(input);}else cell.textContent='—';tr.append(cell);}body.append(tr);}
 $('permission-self-review').checked=draft.noSelfApproval;
}
for(const r of P.roles){
 const b=document.createElement('button');b.type='button';b.dataset.role=r;
 const portrait=document.createElement('img');portrait.className='permission-portrait';
 portrait.src='assets/roles/'+r.toLowerCase()+'.webp';portrait.alt='';
 const copy=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');
 strong.textContent=r;small.textContent=labels[r];copy.append(strong,small);
 const check=document.createElement('span');check.className='permission-role-check';check.setAttribute('aria-hidden','true');
 b.append(portrait,copy,check);
 b.onclick=()=>{try{P.manager();role=r;renderRole();}catch(e){alert(e.message);dialog.close();}};
 dialog.querySelector('nav').append(b);
}
function open(){try{draft=P.settings();dirty=false;role='Admin';$('permission-message').textContent='';$('permission-updated').textContent=draft.updatedAt?'แก้ไขล่าสุด '+new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(draft.updatedAt))+' โดย '+draft.by:'ยังใช้สิทธิ์เริ่มต้น';renderRole();dialog.showModal();}catch(e){alert(e.message);}}
function close(){if(busy)return;if(dirty&&!confirm('มีสิทธิ์ที่ยังไม่บันทึก ต้องการยกเลิกการแก้ไขหรือไม่?'))return;dialog.close();}
card.querySelector('button').onclick=open;
dialog.querySelector('[data-permission-close]').onclick=close;dialog.querySelector('[data-permission-cancel]').onclick=close;
dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
$('permission-self-review').onchange=e=>{draft.noSelfApproval=e.target.checked;mark();};
dialog.querySelector('[data-permission-save]').onclick=async()=>{if(busy)return;busy=true;const b=dialog.querySelector('[data-permission-save]');b.disabled=true;try{draft=await P.save(draft.roles,draft.revision,draft.noSelfApproval);dirty=false;$('permission-message').textContent='บันทึกสิทธิ์เรียบร้อยแล้ว';$('permission-updated').textContent='แก้ไขโดย '+draft.by;sync();}catch(e){$('permission-message').textContent=e.message;}finally{busy=false;b.disabled=false;}};
function sync(){
 const u=GicAccounts.current();card.hidden=u?.role!=='Manager';if(dialog.open&&u?.role!=='Manager'){dirty=false;dialog.close();}
 const packShortcut=$('dashboard-pack-shortcut');
 for(const node of document.querySelectorAll('[data-page]')){
  const denied=!P.canPage(node.dataset.page);
  if(node===packShortcut){
   const visible=['Auditor','Freelance'].includes(u?.role);
   node.hidden=!visible;
   node.disabled=!visible||denied;
   const welcome=node.closest('.welcome');
   welcome.classList.toggle('welcome-pack',visible);
   const greeting=welcome.querySelector('.greeting');
   greeting.dataset.original??=greeting.textContent;
   greeting.textContent=visible?'ยินดีต้อนรับ, '+u.username:greeting.dataset.original;
  }else node.classList.toggle('permission-hidden',denied);
 }
 // Mobile places the submenu outside the group, so guard both elements.
 const hideFinance=!P.can('finance')&&!P.canPage('referrals');
 document.querySelector('.finance-nav-group').classList.toggle('permission-hidden',hideFinance);
 $('finance-submenu').classList.toggle('permission-hidden',hideFinance);
 $('dashboard-data-overview').hidden=!P.canViewDataOverview();
 $('overview-customers')?.classList.toggle('permission-hidden',!P.can('clients'));window.refreshUserList?.();if(u&&!P.canPage(P.currentPage())){document.querySelectorAll('dialog[open]').forEach(d=>d.close());window.showPage?.('Dashboard');}
}
GicAccounts.ready.then(sync);window.addEventListener('gic-permissions-change',sync);window.addEventListener('storage',e=>{if([P.KEY,'gic-service.users.v1'].includes(e.key))sync();});
window.applyPermissionDocumentAccess=(record,job)=>{
 const entry=P.moduleForPage(window.auditPackEntry)||'pack';
 for(const panel of document.querySelectorAll('#audit-pack-detail [role="tabpanel"]')){
  const module=panel.id==='pack-panel-6'?'reports':panel.id==='pack-panel-10'?'nc':'pack';
  const editable=P.can(module,'edit',record,job)&&(entry==='plan'||P.can(entry,'edit',record,job));
  if(!editable){panel.querySelectorAll('input,textarea,select').forEach(n=>n.disabled=true);panel.querySelectorAll('button:not(.ac-proceed)').forEach(b=>{if(/^(บันทึก(?! PDF)|ส่ง|เพิ่ม|ลบ|Upload|ดำเนินการ)/i.test(b.textContent.trim()))b.disabled=true;});}
 }
};
// Enforce configured actions before existing delegated handlers run.
function actionFor(node){
 const id=node.id;
 const exact={'create-user':['users','create'],'save-user-edit':['users','edit'],'confirm-delete-user':['users','edit'],'open-user-list':['users','view'],'profile-add-user':['users','create'],'send-request':['requests','edit'],'save-request':['requests','edit'],'review-request':['requests','edit'],'confirm-delete-audit':['manager'],'confirm-delete-status-request':['manager'],'reset-data':['manager'],'confirm-reset':['manager']};
 if(exact[id])return exact[id];
 if(node.closest('#pack-panel-0')&&node.closest('.ap-decision-actions'))return ['plan','approve'];
 // The schedule transition has its own scoped permission in the control and write path.
 if(node.matches('#pack-panel-1 .ac-proceed'))return null;
 if(node.closest('.nc-closure-cell'))return node.matches('.nc-closure-view')?null:['nc','edit'];
 if(node.closest('#audit-pack-detail')){const label=node.textContent.trim();if(/^(กลับ|View|Download|พิมพ์|บันทึก PDF)/.test(label)||node.getAttribute('role')==='tab')return null;if(node.matches('input,textarea,select')||/^(บันทึก|ส่ง|เพิ่ม|ลบ|Upload|ดำเนินการ|ปิด NC)/i.test(label))return [window.auditPackEntry==='status:schedule'?'schedule':node.closest('#pack-panel-6')?'reports':'pack','edit'];}
 if(node.closest('#client-rows')&&node.closest('[data-client-id]'))return ['clients','edit'];
 return null;
}
function guard(e){const node=e.target.closest('button,input,textarea,select');if(!node)return;const rule=actionFor(node);if(!rule)return;try{if(rule[0]==='manager')P.manager();else P.assert(...rule);}catch(error){e.preventDefault();e.stopImmediatePropagation();alert(error.message);}}
document.addEventListener('click',guard,true);
document.addEventListener('submit',e=>{const module={'client-form':'clients','edit-client-form':'clients','create-user-form':'users','edit-user-form':'users'}[e.target.id];if(!module)return;try{P.assert(module,e.target.id==='client-form'||e.target.id==='create-user-form'?'create':'edit');}catch(error){e.preventDefault();e.stopImmediatePropagation();alert(error.message);}},true);
})();
