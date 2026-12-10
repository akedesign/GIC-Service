(()=>{
const kind='impartiality-meeting';
const activities={meeting:'ประชุม',decision:'ตัดสิน',other:'อื่นๆ'};
function thaiDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')||Number.isNaN(Date.parse(value+'T12:00:00Z'))||new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value)throw Error('กรุณาเลือกวันที่ประชุมให้ถูกต้อง');const [y,m,d]=value.split('-');return d+'/'+m+'/'+(Number(y)+543);}
function build(all,id,expected,data,now,actor){
 const old=all.find(r=>r.id===id);if(old&&old.kind!==kind)throw Error('เลขอ้างอิงไม่ถูกต้อง');if((old?.updatedAt||null)!==expected)throw Error('หนังสือถูกแก้ไขจากหน้าอื่น กรุณาเปิดใหม่');
 const activity=data.activity??old?.activity??'meeting';
 if(!Object.hasOwn(activities,activity))throw Error('กรุณาเลือกประเภทกิจกรรม');
 const notes=String(data.notes??'').trim();
 if(activity==='other'&&!notes)throw Error('กรุณากรอกรายละเอียดกิจกรรมอื่นๆ');
 const date=thaiDate(data.date),fields={...data.fields},get=k=>String(fields['declarant_'+k]||'').trim();if(!get('name'))throw Error('กรุณากรอกชื่อผู้แสดงตน');if(!['none','conflict'].includes(get('declaration')))throw Error('กรุณาเลือกการแสดงความสัมพันธ์');if(get('declaration')==='conflict'&&!get('details'))throw Error('กรุณาระบุรายละเอียดส่วนได้ส่วนเสีย');
 let number=old?.documentNumber;
 if(!number){
  const used=GicImpartialityRegister.issuedNumbers(all);
  const yy=GicImpartialityRegister.issueYear(now);
  number=GicImpartialityRegister.numberIssuer(used,yy)();
 }
 fields.declarant_documentNumber=number;for(const key of ['signedDate','witness1Date','witness2Date'])fields['declarant_'+key]=date;
 const row={number,name:get('name'),affiliation:get('affiliation'),role:get('role'),date,audit:false,meeting:activity==='meeting',decision:activity==='decision',other:activity==='other',relationship:get('company'),notes:activity==='meeting'?['วันที่ประชุม '+date,notes].filter(Boolean).join(' · '):activity==='other'?notes:'',meetingId:id};
 return {...old,id,kind,createdById:old?.createdById||actor.id,createdAt:old?.createdAt||now,updatedAt:now,activity,date:data.date,notes:activity==='decision'?'':notes,fields,changes:data.changes||[],documentNumber:number,row,impartialityDocuments:{meeting:{number:'meeting',people:{declarant:{name:get('name'),number}}}}};
}
function viewIssued(record){
 if(!GicAuditImpartiality.canLeave())return;
 window.GicPermissions?.assert('impartiality','view',record);
 const row=record.row||{};
 const key=record.activity||Object.keys(activities).find(k=>row[k])||'meeting';
 const label=activities[key]||key;
 const dialog=document.createElement('dialog');
 dialog.className='meeting-impartiality-dialog';
 dialog.setAttribute('aria-label','หนังสือ '+record.documentNumber);
 dialog.innerHTML='<div class="meeting-controls"><h2></h2><button data-ui-close type="button" data-close>ปิด</button><div class="declaration-activity-controls"><strong data-kind></strong><span data-detail></span></div></div><div data-form></div>';
 dialog.querySelector('h2').textContent='หนังสือ '+record.documentNumber;
 dialog.querySelector('[data-kind]').textContent=label;
 const date=row.date||(record.date?thaiDate(record.date):'');
 const details=[key==='meeting'&&date?'วันที่ประชุม '+date:'',record.notes||(key==='other'?row.notes:'')].filter(Boolean);
 dialog.querySelector('[data-detail]').textContent=details.join(' · ');
 const host=dialog.querySelector('[data-form]');
 document.body.append(dialog);
 GicAuditImpartiality.render(record,{number:label,team:{},auditImpartiality:{fields:record.fields||{}}},'meeting',
  {host,meeting:true,readOnly:true,activityLabel:label,issuedDate:date,documentNumber:record.documentNumber});
 dialog.querySelector('[data-close]').onclick=()=>{if(!GicAuditImpartiality.isBusy())dialog.close();};
 dialog.addEventListener('cancel',event=>{if(GicAuditImpartiality.isBusy())event.preventDefault();});
 dialog.addEventListener('close',()=>{GicAuditImpartiality.restoreHost();dialog.remove();},{once:true});
 dialog.showModal();
}
function open(record){
 if(record)return viewIssued(record);
 if(!window.GicAuditImpartiality.canLeave())return;window.GicPermissions?.assert('impartiality','edit');let saved=null;
 const dialog=document.createElement('dialog');dialog.className='meeting-impartiality-dialog';dialog.setAttribute('aria-label','หนังสือแสดงความไม่มีส่วนได้ส่วนเสีย');
 dialog.innerHTML=`<div class="meeting-controls">
  <h2>หนังสือแสดงความไม่มีส่วนได้ส่วนเสีย</h2><button data-ui-close type="button" data-close>ปิด</button>
  <div class="declaration-activity-controls">
   <div class="declaration-activities" role="group" aria-label="ประเภทกิจกรรม">
    ${Object.entries(activities).map(([key,label])=>`<button type="button" data-activity="${key}">${label}</button>`).join('')}
   </div>
   <div data-meeting-field><label for="declaration-meeting-date">วันที่ประชุม</label> <input id="declaration-meeting-date" type="date" data-date data-calendar-picker aria-label="วันที่ประชุม" required></div>
   <label data-other-field>รายละเอียด <input type="text" data-notes placeholder="ระบุรายละเอียดกิจกรรม"></label>
  </div></div><div data-form></div>`;
 document.body.append(dialog);
 const host=dialog.querySelector('[data-form]'),date=dialog.querySelector('[data-date]'),notes=dialog.querySelector('[data-notes]');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 let activity='meeting';
 date.value=today;
 const signingDate=()=>activity==='meeting'?date.value:today;
 const id='impartiality-meeting:'+crypto.randomUUID();
 function syncControls(){
  for(const button of dialog.querySelectorAll('[data-activity]'))button.setAttribute('aria-pressed',String(button.dataset.activity===activity));
  dialog.querySelector('[data-meeting-field]').hidden=activity!=='meeting';
  dialog.querySelector('[data-other-field]').hidden=activity!=='other';
  const caption=host.querySelector('[data-ci-activity]');if(caption)caption.textContent=activities[activity];
  let text='';if(signingDate())text=thaiDate(signingDate());
  for(const n of host.querySelectorAll('[data-ci-field]')){
   if(/_(signedDate|witness[12]Date)$/.test(n.dataset.ciField))n.value=text;
  }
 }
 for(const button of dialog.querySelectorAll('[data-activity]'))button.onclick=()=>{
  if(activity===button.dataset.activity)return;
  activity=button.dataset.activity;syncControls();
 };
 date.onchange=()=>{syncControls();GicAuditImpartiality.markDirty();};notes.oninput=()=>GicAuditImpartiality.markDirty();
 const fields={declarant_name:'',declarant_affiliation:'',declarant_company:'',declarant_declaration:'none'};
 GicAuditImpartiality.render({id},{number:'กิจกรรม',team:{},confirmedAt:signingDate()+'T12:00:00+07:00',auditImpartiality:{fields}},'meeting',{host,meeting:true,onSaved:()=>{dialog.close();showPage('cert:impartiality');window.GicWorkspace.scrollTo(0,0);},isSaved:()=>!!saved,save:async(data)=>{
 if(activity==='meeting'&&!date.reportValidity())throw Error('กรุณาเลือกวันที่ประชุม');
 if(activity==='other'&&!notes.value.trim()){notes.focus();throw Error('กรุณากรอกรายละเอียดกิจกรรมอื่นๆ');}
 const inputNotes=activity==='other'?notes.value:'';
 const result=await GicSigning.saveMeeting(id,saved?.updatedAt||null,{...data,activity,date:signingDate(),notes:inputNotes});saved=result;
 host.querySelector('[data-ci-field="declarant_documentNumber"]').value=result.documentNumber;host.querySelector('.ci-person-toolbar>span').textContent=result.row.name+' · '+result.documentNumber;await GicImpartialityRegister.refresh();
 }});
 syncControls();
 const closeButton=dialog.querySelector('[data-close]');
 function requestClose(){
  if(GicAuditImpartiality.isBusy())return;
  if(!GicAuditImpartiality.hasUnsaved()){
   dialog.close();
   return;
  }
  const prompt=document.createElement('dialog');
  prompt.className='meeting-discard-dialog';
  prompt.setAttribute('aria-labelledby','meeting-discard-title');
  prompt.innerHTML=`<h3 id="meeting-discard-title">ปิดโดยไม่บันทึกการแก้ไข?</h3>
   <div class="meeting-controls"><button type="button" data-keep autofocus>กลับไปแก้ไข</button>
   <button type="button" data-discard>ปิดโดยไม่บันทึก</button></div>`;
  dialog.append(prompt);
  prompt.querySelector('[data-keep]').onclick=()=>prompt.close();
  prompt.querySelector('[data-discard]').onclick=()=>{prompt.close();dialog.close();};
  prompt.addEventListener('close',()=>prompt.remove(),{once:true});
  prompt.showModal();
 }
 closeButton.onclick=requestClose;
 dialog.addEventListener('cancel',e=>{if(e.target===dialog){e.preventDefault();requestClose();}});
 dialog.addEventListener('close',e=>{
  if(e.target!==dialog)return;
  GicAuditImpartiality.restoreHost();
  dialog.remove();
 });
 dialog.showModal();
}
const api={build,thaiDate,open};if(typeof window!=='undefined')window.GicMeetingImpartiality=api;if(typeof module!=='undefined')module.exports=api;
})();
