(()=>{
const A=GicAccounts,canManage=()=>['Manager','Admin'].includes(A.current()?.role)&&(!window.GicPermissions||GicPermissions.can('users','view')),$=id=>document.getElementById(id);let submitting=false,pendingAvatar=null,uploading=false;let editing=null,deleting=null,busy=false;
const canCreateUser=()=>canManage()&&(!window.GicPermissions||GicPermissions.can('users','create'));
function photo(node,image,name){node.replaceChildren();const img=document.createElement('img');img.src=image||'assets/profile-presets/default.jpg';img.alt=image?'รูปโปรไฟล์ '+name:'รูปโปรไฟล์เริ่มต้น';node.append(img);}
async function readPhoto(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('กรุณาใช้ PNG / JPG / WebP ไม่เกิน 5 MB');const url=URL.createObjectURL(file);try{const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('อ่านรูปโปรไฟล์ไม่สำเร็จ'));i.src=url;});const canvas=document.createElement('canvas');canvas.width=canvas.height=320;const ctx=canvas.getContext('2d'),side=Math.min(img.width,img.height);ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,320,320);return canvas.toDataURL('image/webp',.85);}finally{URL.revokeObjectURL(url);}}
// Shared picker keeps custom uploads and supplied templates on the same save path.
const picker=document.createElement('dialog');picker.className='avatar-picker';picker.setAttribute('aria-labelledby','avatar-picker-title');
picker.innerHTML='<div class="avatar-picker-heading"><h2 id="avatar-picker-title">เลือกรูปโปรไฟล์</h2><button data-ui-close type="button" class="avatar-picker-close" aria-label="ปิด">×</button></div><p>เลือกรูปสำเร็จ หรืออัปโหลดรูปของคุณเอง</p><div class="avatar-preset-grid"></div><button type="button" class="avatar-custom-upload">อัปโหลดรูปของตัวเอง</button><small>PNG / JPG / WebP ไม่เกิน 5 MB</small><p class="avatar-picker-message" role="status"></p>';
document.body.append(picker);
const pickerFile=document.createElement('input');pickerFile.type='file';pickerFile.accept='image/png,image/jpeg,image/webp';pickerFile.hidden=true;picker.append(pickerFile);
let acceptAvatar=null,pickerBusy=false,pickerTrigger=null;
const pickerMessage=picker.querySelector('.avatar-picker-message');
function openAvatarPicker(callback){if(pickerBusy)return;acceptAvatar=callback;pickerTrigger=document.activeElement;pickerMessage.textContent='';picker.showModal();}
function pickerLock(value){pickerBusy=value;picker.querySelectorAll('button').forEach(b=>b.disabled=value);}
async function chooseAvatar(file){if(pickerBusy)return;pickerLock(true);try{const image=await readPhoto(file);await acceptAvatar(image);picker.close();}catch(e){pickerMessage.textContent=e.message;}finally{pickerLock(false);pickerFile.value='';}}
picker.querySelector('.avatar-picker-close').onclick=()=>picker.close();
picker.addEventListener('cancel',e=>{if(pickerBusy)e.preventDefault();});
picker.addEventListener('close',()=>{if(pickerTrigger?.isConnected)pickerTrigger.focus();});
picker.querySelector('.avatar-custom-upload').onclick=()=>pickerFile.click();
pickerFile.onchange=()=>{if(pickerFile.files[0])chooseAvatar(pickerFile.files[0]);};
for(let n=1;n<=6;n++){const path='assets/profile-presets/p'+String(n).padStart(2,'0')+'.jpg',button=document.createElement('button');button.type='button';button.setAttribute('aria-label','เลือกรูปสำเร็จ '+n);const img=document.createElement('img');img.src=path;img.alt='รูปสำเร็จ '+n;button.append(img);button.onclick=async()=>{if(pickerBusy)return;pickerLock(true);pickerMessage.textContent='กำลังเลือกรูป…';try{const response=await fetch(path);if(!response.ok)throw Error('โหลดรูปไม่สำเร็จ กรุณาลองใหม่');const blob=await response.blob();const image=await readPhoto(new File([blob],'profile.jpg',{type:'image/jpeg'}));await acceptAvatar(image);picker.close();}catch(e){pickerMessage.textContent=e.message;}finally{pickerLock(false);}};picker.querySelector('.avatar-preset-grid').append(button);}
const newPhotoControl=$('new-user-avatar').closest('label');newPhotoControl.setAttribute('role','button');newPhotoControl.tabIndex=0;newPhotoControl.setAttribute('aria-label','เปลี่ยนรูปโปรไฟล์');
function pickNewAvatar(){if(submitting||uploading)return;openAvatarPicker(image=>{pendingAvatar=image;preview();$('user-message').textContent='เลือกรูปแล้ว กดเพิ่ม User เพื่อบันทึก';});}
newPhotoControl.addEventListener('click',e=>{e.preventDefault();pickNewAvatar();});
newPhotoControl.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickNewAvatar();}});
function fillAuditNames(){const list=$('user-audit-names');if(!list)return;list.replaceChildren();for(const name of window.GicAuditPeople?.names||[]){const option=document.createElement('option');option.value=window.GicAuditPeople?.fullName(name)||name;list.append(option);}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fillAuditNames);else fillAuditNames();
function preview(){const name=$('new-username').value.trim()||'ผู้ใช้งานใหม่';photo($('new-avatar-preview'),pendingAvatar,name);$('new-avatar-name').textContent=name;$('new-avatar-role').textContent=$('new-user-role').value;}
const addUserDialog=$('add-user-dialog'),settingsAddUser=$('settings-add-user');
function syncCreateRoles(){
 const select=$('new-user-role');
 const manager=select.querySelector('option[value="Manager"]');
 if(A.current()?.role==='Manager'){
  if(!manager)select.add(new Option('Manager','Manager'),1);
 }else if(manager){
  if(select.value==='Manager')select.value='Staff';
  manager.remove();
  preview();
 }
}
let addUserReturnFocus;
function openAddUser(returnFocus=profileToggle){
 if(!canCreateUser()||addUserDialog.open)return;
 syncCreateRoles();
 addUserReturnFocus=returnFocus;
 addUserDialog.showModal();$('new-username').focus();
}
settingsAddUser.onclick=()=>openAddUser(settingsAddUser);
$('close-add-user').onclick=()=>{if(!submitting&&!uploading)addUserDialog.close();};
addUserDialog.addEventListener('cancel',e=>{if(submitting||uploading)e.preventDefault();});
addUserDialog.addEventListener('close',()=>{addUserReturnFocus?.focus();});
const profileToggle=$('profile-toggle'),profileMenu=$('profile-menu');
function closeProfileMenu(focus=false){profileMenu.hidden=true;profileToggle.setAttribute('aria-expanded','false');if(focus)profileToggle.focus();}
function openProfileMenu(){
 if(!A.current())return;
 $('profile-add-user').hidden=!canCreateUser();
 profileMenu.hidden=false;
 profileToggle.setAttribute('aria-expanded','true');
}
profileToggle.addEventListener('click',()=>profileMenu.hidden?openProfileMenu():closeProfileMenu());
profileToggle.addEventListener('keydown',e=>{
 if(e.key==='ArrowDown'&&A.current()){
  e.preventDefault();
  openProfileMenu();
  $('profile-settings').focus();
 }
});
document.addEventListener('click',e=>{if(!e.target.closest('.profile-menu-wrap'))closeProfileMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!profileMenu.hidden){closeProfileMenu(true);}});
document.querySelector('.profile-menu-wrap').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))closeProfileMenu();});
for(const [id,action] of [['profile-settings',()=>{showPage('Setting');title.tabIndex=-1;title.focus();}],['profile-add-user',openAddUser],['profile-logout',async()=>{await A.logout();window.location.replace('index.html');}]])$(id).addEventListener('click',()=>{closeProfileMenu();if(A.current())action();});
function renderHeader(){
 const account=A.current();
 profileToggle.disabled=!account;
 $('profile-add-user').hidden=!canCreateUser();
 if(!account){closeProfileMenu();return;}
 $('profile-menu-name').textContent=account.username;
 profileMenu.querySelector('.profile-menu-heading small').textContent=account.role;
 photo(profileToggle.querySelector('.avatar'),account.avatar,account.username);
 const small=document.createElement('small');
 small.textContent=account.role+' • บัญชีส่วนกลาง';
 profileToggle.lastElementChild.replaceChildren(document.createTextNode(account.username),small);
}
function selfAvatarAccount(){
 const account=A.current();
 return ['Staff','Auditor','Freelance'].includes(account?.role)?account:null;
}
function renderSelfAvatar(){
 const account=selfAvatarAccount();
 $('self-avatar-settings').hidden=!account;
 if(account)photo($('self-avatar-preview'),account.avatar,account.username);
}
$('change-self-avatar').onclick=()=>{
 const account=selfAvatarAccount();
 if(!account)return;
 $('self-avatar-message').textContent='';
 openAvatarPicker(async image=>{
  if(selfAvatarAccount()?.id!==account.id)throw Error('บัญชีผู้ใช้เปลี่ยนแล้ว กรุณาเปิดใหม่');
  await A.setAvatar(account.id,image);
  renderSelfAvatar();
  renderHeader();
  $('self-avatar-message').textContent='บันทึกรูปโปรไฟล์แล้ว';
 });
};
function render(){renderHeader();renderSelfAvatar();syncCreateRoles();for(const option of $('edit-user-role').options){option.hidden=option.disabled=A.current()?.role!=='Manager'&&!['Staff','Auditor','Freelance'].includes(option.value);}const admin=canManage();settingsAddUser.hidden=!canCreateUser();document.querySelector('.password-settings').hidden=admin;$('user-settings').hidden=!admin;document.querySelector('.reset-panel').hidden=A.current()?.role!=='Manager';if(!admin)return;const users=A.list();$('user-list-count').textContent=String(users.length);$('user-total').textContent='สมาชิกทั้งหมด '+users.length+' คน';$('user-list-rows').replaceChildren();users.forEach((u,i)=>{const tr=document.createElement('tr'),number=document.createElement('td'),cell=document.createElement('td'),label=document.createElement('label'),input=document.createElement('input');number.textContent=String(i+1);label.className='list-profile-photo';label.title='เปลี่ยนรูปโปรไฟล์ '+u.username;input.type='file';input.accept='image/png,image/jpeg,image/webp';input.className='profile-file-input';input.setAttribute('aria-label','เปลี่ยนรูปโปรไฟล์ '+u.username);photo(label,u.avatar,u.username);label.append(input);input.onchange=async()=>{const file=input.files[0];if(!file)return;input.disabled=true;try{await A.setAvatar(u.id,await readPhoto(file));$('user-list-message').textContent='บันทึกรูปโปรไฟล์ '+u.username+' แล้ว';render();}catch(e){$('user-list-message').textContent=e.name==='QuotaExceededError'?'พื้นที่เก็บข้อมูลไม่พอ':e.message;input.disabled=false;}};label.setAttribute('role','button');label.tabIndex=0;const pickExisting=()=>openAvatarPicker(async image=>{await A.setAvatar(u.id,image);$('user-list-message').textContent='บันทึกรูปโปรไฟล์ '+u.username+' แล้ว';render();});label.addEventListener('click',e=>{e.preventDefault();pickExisting();});label.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickExisting();}});cell.append(label);tr.append(number,cell);[u.username,u.role,new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}).format(new Date(u.createdAt))].forEach(value=>{const td=document.createElement('td');td.textContent=value;tr.append(td);});const actions=document.createElement('td');actions.className='user-row-actions';for(const kind of ['Edit','Delete']){const button=document.createElement('button');button.type='button';button.className='user-action '+kind.toLowerCase();button.innerHTML=kind==='Edit'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z"/></svg> Edit':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg> Delete';button.setAttribute('aria-label',kind+' '+u.username);if(kind==='Delete'&&u.id===A.current()?.id){button.disabled=true;button.title='ไม่สามารถลบบัญชีที่กำลังใช้งานได้';}if(A.current()?.role!=='Manager'&&!['Staff','Auditor','Freelance'].includes(u.role)){button.disabled=true;button.title='เฉพาะ Manager เท่านั้น';}button.onclick=()=>kind==='Edit'?openEdit(u):openDelete(u);actions.append(button);}tr.append(actions);tr.children[3].className='role-cell';$('user-list-rows').append(tr);});}
function openEdit(u){fillAuditNames();editing=u.id;$('edit-user-name').value=u.username;$('edit-user-email').value=u.email||'';$('edit-user-audit-name').value=u.auditName||'';$('edit-user-role').value=u.role;$('edit-user-password').value='';$('edit-user-message').textContent='';$('edit-user-dialog').showModal();}
function openDelete(u){deleting=u.id;$('delete-user-description').textContent='ต้องการลบบัญชี '+u.username+' ใช่หรือไม่?';$('delete-user-message').textContent='';$('delete-user-dialog').showModal();}
function closeEdit(){if(!busy){$('edit-user-dialog').close();$('edit-user-password').value='';}}
$('close-edit-user').onclick=closeEdit;$('cancel-edit-user').onclick=closeEdit;$('cancel-delete-user').onclick=()=>{if(!busy)$('delete-user-dialog').close();};
for(const id of ['edit-user-dialog','delete-user-dialog'])$(id).addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('edit-user-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('save-user-edit').disabled=true;try{await A.edit(editing,{username:$('edit-user-name').value,role:$('edit-user-role').value,password:$('edit-user-password').value,email:$('edit-user-email').value,auditName:$('edit-user-audit-name').value.trim()});$('edit-user-dialog').close();$('edit-user-password').value='';$('user-list-message').textContent='บันทึกข้อมูลผู้ใช้งานแล้ว';if(!canManage())$('user-list-dialog').close();render();GicSigning.signal();}catch(e){$('edit-user-message').textContent=e.message;}finally{busy=false;$('save-user-edit').disabled=false;}};
$('confirm-delete-user').onclick=async()=>{if(busy)return;busy=true;$('confirm-delete-user').disabled=true;try{await A.remove(deleting);$('delete-user-dialog').close();$('user-list-message').textContent='ลบบัญชีผู้ใช้งานแล้ว';render();GicSigning.signal();}catch(e){$('delete-user-message').textContent=e.message;}finally{busy=false;$('confirm-delete-user').disabled=false;}};
$('new-user-avatar').onchange=async e=>{const file=e.target.files[0];if(!file)return;uploading=true;$('create-user').disabled=true;try{pendingAvatar=await readPhoto(file);preview();$('user-message').textContent='เลือกรูปแล้ว กดเพิ่ม User เพื่อบันทึก';}catch(e){$('user-message').textContent=e.message;}finally{uploading=false;$('create-user').disabled=false;e.target.value='';}};
$('new-username').addEventListener('input',preview);$('new-user-role').addEventListener('change',preview);
$('create-user-form').onsubmit=async e=>{e.preventDefault();if(submitting||uploading)return;submitting=true;$('create-user').disabled=true;$('user-message').textContent='กำลังเพิ่มผู้ใช้…';try{const u=await A.create($('new-username').value,$('new-password').value,$('new-user-role').value,pendingAvatar,$('new-user-email').value,$('new-user-audit-name').value.trim());$('create-user-form').reset();pendingAvatar=null;preview();$('user-message').textContent='เพิ่ม '+u.username+' ('+u.role+') เรียบร้อยแล้ว';render();GicSigning.signal();}catch(e){$('user-message').textContent=e.message;}finally{submitting=false;$('create-user').disabled=false;}};
let passwordBusy=false;
$('self-password-form').onsubmit=async e=>{e.preventDefault();if(passwordBusy)return;const message=$('self-password-message');if($('self-new-password').value!==$('confirm-new-password').value){message.textContent='รหัสผ่านใหม่และช่องยืนยันไม่ตรงกัน';return;}passwordBusy=true;$('save-self-password').disabled=true;message.textContent='กำลังบันทึก…';try{await A.changePassword($('current-password').value,$('self-new-password').value);$('self-password-form').reset();message.textContent='เปลี่ยนรหัสผ่านเรียบร้อยแล้ว ใช้รหัสผ่านใหม่ในการเข้าสู่ระบบครั้งถัดไป';}catch(e){message.textContent=e.message;}finally{passwordBusy=false;$('save-self-password').disabled=false;}};
$('open-user-list').onclick=()=>{if(!canManage())return;render();$('user-list-dialog').showModal();};$('close-user-list').onclick=()=>$('user-list-dialog').close();window.refreshUserList=()=>{pendingAvatar=null;preview();render();};A.ready.then(()=>{if(A.current())render();});window.addEventListener('storage',e=>{if(e.key==='gic-service.users.v1')render();});preview();
})();
