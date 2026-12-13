(async()=>{
  const {eligible}=await import('./checkin-rules.mjs?v=release303');
  const {capturePosition}=await import('./checkin-position.mjs?v=462');
  const user=GicAccounts.current();
  if(user?.role==='Manager'){
    const {mountOfficeSettings}=await import('./office-settings.mjs?v=463');
    mountOfficeSettings(request,capturePosition);
    return;
  }
  if(!eligible(user))return;
  const $=id=>document.getElementById(id);
  const launch=$('ci-launch'),open=$('ci-open');
  launch.hidden=false;
  const dialog=document.createElement('dialog');
  dialog.id='ci-dialog';
  dialog.setAttribute('aria-labelledby','ci-title');
  dialog.innerHTML=`<form id="ci-form">
    <header><div><h2 id="ci-title">เช็กอินวันนี้</h2><span id="ci-date"></span></div><button data-ui-close type="button" id="ci-close" aria-label="ปิด">×</button></header>
    <img class="ci-panorama" src="assets/checkin-office.webp" width="489" height="158" alt="">
    <p id="ci-message" role="status"></p>
    <fieldset hidden id="ci-fields"><legend>วันนี้ทำงานที่ไหน</legend>
      <div class="ci-segments">
      <label class="ci-option"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V3h12v18M16 10h5v11M2 21h20M8 7h1m3 0h1M8 11h1m3 0h1M8 15h1m3 0h1m-5 5v-2h4v2"/></svg><input type="radio" name="mode" value="office" required><span>อยู่สำนักงาน</span></label>
      <label class="ci-option"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="14" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12q9 5 18 0m-9 0v3"/></svg><input type="radio" name="mode" value="field"><span>ออกปฏิบัติงาน</span></label>
      </div>
      <p id="ci-office-note" class="ci-position-note" hidden></p>
      <div id="ci-field" hidden>
        <p class="ci-position-note">ระบบจะเก็บพิกัดครั้งเดียวเมื่อกดยืนยัน เพื่อให้ผู้มีสิทธิ์ดูสถานะทีมตรวจสอบจุดเช็กอินได้</p>
        <div id="ci-job-label"><label for="ci-job">งานจาก Job Calendar</label><select id="ci-job"></select></div>
        <label id="ci-location-label">สถานที่ปฏิบัติงาน<input id="ci-location" maxlength="180" placeholder="ชื่อบริษัทหรือไซต์งาน"></label>
      </div>
    </fieldset>
    <button type="submit" id="ci-submit" data-gic-action hidden>ยืนยันเช็กอิน</button>
    <button type="button" id="ci-retry" hidden>โหลดอีกครั้ง</button>
    </form>`;
  document.body.append(dialog);
  const form=$('ci-form'),fields=$('ci-fields'),submit=$('ci-submit'),job=$('ci-job'),locationInput=$('ci-location');
  const message=$('ci-message');
  let state,sequence=0,busy=false;
  function showMessage(text, blocked=false){
    message.classList.toggle('ci-blocked',blocked);
    message.textContent=text;
  }
  async function request(input){
    return GicCloud.api('checkin',input);
  }
  function showFields(){
    const field=form.elements.mode.value==='field';
    $('ci-field').hidden=!field;
    const office=form.elements.mode.value==='office';
    const note=$('ci-office-note');
    note.hidden=!office;
    note.textContent=state?.officeRadius ? 'ยืนยันได้เมื่ออยู่ภายใน '+state.officeRadius+' ม. จากหมุดสำนักงาน ระบบขอพิกัดครั้งเดียวเมื่อกดยืนยัน' : 'รอ Manager ตั้งค่าพิกัดสำนักงานก่อนเช็กอิน';
    note.classList.toggle('ci-blocked',office&&!state?.officeRadius);
    submit.disabled=office&&!state?.officeRadius;
    submit.textContent='ยืนยันเช็กอินพร้อมพิกัด';
    const custom=field&&!job.value;
    $('ci-location-label').hidden=!custom;
    locationInput.required=custom;
    locationInput.disabled=!custom;
  }
  function render(data){
    state=data;
    const checked=data.row?.source==='checkin';
    $('ci-date').textContent=user.username+' · '+new Intl.DateTimeFormat('th-TH',{dateStyle:'long',timeZone:'UTC'}).format(new Date(data.day+'T00:00:00Z'));
    fields.hidden=fields.disabled=submit.hidden=Boolean(data.leave||checked);
    if(data.leave){showMessage('วันนี้คุณ'+(GicLeave.types[data.leave]||'ลางาน')+' จึงเช็กอินไม่ได้',true);return;}
    if(checked){
      const row=data.row;
      const time=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',hour:'2-digit',minute:'2-digit'}).format(new Date(row.updatedAt));
      showMessage('เช็กอินแล้ว '+time+' น. · '+(row.status==='field'?'ออกปฏิบัติงาน · '+row.location:'อยู่สำนักงาน'));
      if(row.officeCheck)message.textContent+=' · ยืนยันภายในเขตสำนักงาน';
      if(row.point)message.textContent+=' · บันทึกพิกัดแล้ว (±'+Math.ceil(row.point.accuracy)+' ม.)';
      return;
    }
    showMessage('');
    form.reset();
    job.replaceChildren(...data.sites.map(site=>new Option([site.location,site.number].filter(Boolean).join(' · '),site.key)),new Option('ระบุสถานที่อื่น',''));
    $('ci-job-label').hidden=!data.sites.length;
    form.elements.mode.value=data.row?.status==='office'?'office':data.row?.status==='field'||data.sites.length?'field':'';
    showFields();
  }
  async function load(){
    const turn=++sequence;
    fields.hidden=submit.hidden=$('ci-retry').hidden=true;
    showMessage('กำลังโหลดข้อมูลวันนี้…');
    try{const data=await request({operation:'today'});if(turn===sequence)render(data);}
    catch(e){if(turn===sequence){showMessage(e.message,true);$('ci-retry').hidden=false;}}
  }
  open.onclick=()=>{dialog.showModal();load();};
  $('ci-close').onclick=()=>dialog.close();
  $('ci-retry').onclick=load;
  dialog.addEventListener('close',()=>{sequence++;busy=false;submit.disabled=false;open.focus();});
  form.addEventListener('invalid',event=>{
    if(event.target.name==='mode')showMessage('กรุณาเลือกว่าวันนี้ทำงานที่ไหน',true);
    if(event.target===locationInput)showMessage('กรุณาระบุสถานที่ปฏิบัติงาน',true);
  },true);
  form.onchange=()=>{showMessage('');showFields();};
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||submit.disabled||fields.hidden||!state)return;
    const input={operation:'confirm',day:state.day,expected:state.row?.revision||0,status:form.elements.mode.value,jobKey:job.value,location:locationInput.value};
    if(input.status==='field'&&!input.jobKey&&!input.location.trim()){locationInput.focus();showMessage('กรุณาระบุสถานที่ปฏิบัติงาน',true);return;}
    const turn=sequence;
    busy=true;fields.disabled=submit.disabled=true;$('ci-retry').hidden=true;
    try{
      showMessage('กำลังขอพิกัดจากมือถือ…');
      try{input.point=await capturePosition(navigator.geolocation,window.isSecureContext);}
      catch(error){
        if(turn===sequence){
          showMessage(error.message,true);
          submit.textContent='ลองรับพิกัดและเช็กอินอีกครั้ง';
        }
        return;
      }
      if(turn!==sequence||!dialog.open)return;
      showMessage('กำลังบันทึก…');
      const data=await request(input);
      if(turn===sequence)render(data);
      window.dispatchEvent(new Event('gic-checkin-change'));
      try{localStorage.setItem('gic.checkin.changed',crypto.randomUUID());}catch{}
    }catch(e){if(turn===sequence){showMessage(e.message,true);submit.textContent='ลองรับพิกัดและเช็กอินอีกครั้ง';$('ci-retry').hidden=false;}}
    finally{if(turn===sequence){busy=false;submit.disabled=false;fields.disabled=fields.hidden;}}
  };
})();
