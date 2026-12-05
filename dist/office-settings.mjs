import {codeForPoint,resolveOfficeCode} from './office-plus-code.mjs';
import {mapUrl} from './checkin-rules.mjs?v=462';

export function mountOfficeSettings(request,capturePosition) {
  const panel=document.createElement('details');
  panel.className='ci-zone';
  panel.innerHTML=`<summary>ตั้งค่าพิกัดสำนักงาน</summary>
    <form><fieldset disabled>
      <legend>หมุดสำนักงาน</legend>
      <button type="button" class="ci-zone-locate">ใช้ตำแหน่งปัจจุบัน</button>
      <div class="ci-zone-inputs">
        <label class="ci-zone-code">Plus Code จาก Google Maps<input name="plusCode" type="text" required maxlength="240" autocomplete="off" spellcheck="false" placeholder="วางรหัสพร้อมชื่อพื้นที่ หรือรหัสเต็ม"></label>
        <label>รัศมี (เมตร)<input name="radius" type="number" min="1" step="1" required></label>
      </div>
      <a class="ci-zone-map" hidden target="_blank" rel="noopener noreferrer">ตรวจหมุดบนแผนที่</a>
      <button type="submit" class="ci-zone-save">บันทึกเขตสำนักงาน</button>
    </fieldset><p role="status"></p></form>`;
  document.querySelector('#team-presence .tp-daily').before(panel);
  const form=panel.querySelector('form'),field=panel.querySelector('fieldset');
  const message=panel.querySelector('[role=status]'),map=panel.querySelector('a');
  const code=form.elements.plusCode,radius=form.elements.radius;
  const locate=panel.querySelector('.ci-zone-locate'),save=panel.querySelector('.ci-zone-save');
  let revision=0,turn=0,edit=0,point=null;
  function showPoint(value){
    point=value;
    save.disabled=!value;
    const url=value && mapUrl({...value,accuracy:0});
    map.hidden=!url;
    if(url)map.href=url;else map.removeAttribute('href');
  }
  code.oninput=async()=>{
    const seq=++edit;
    showPoint(null);
    const text=code.value.trim();
    message.textContent='';
    if(!text)return;
    try{
      const value=await resolveOfficeCode(text);
      if(seq!==edit)return;
      showPoint(value);
      message.textContent='พบหมุด '+value.plusCode+' · ตรวจหมุดบนแผนที่ก่อนบันทึก';
    }catch(error){if(seq===edit)message.textContent=error.message;}
  };
  panel.ontoggle=async()=>{
    const seq=++turn;
    edit++;
    if(!panel.open)return;
    field.disabled=true;
    message.textContent='กำลังโหลดพิกัดสำนักงาน…';
    try{
      const saved=await request({operation:'getOffice'});
      if(seq!==turn)return;
      revision=saved.revision;
      const savedCode=saved.office?.plusCode || (saved.office ? codeForPoint(saved.office) : '');
      code.value=savedCode;
      showPoint(saved.office ? {...saved.office,plusCode:savedCode} : null);
      radius.value=saved.office?.radius??100;
      message.textContent=saved.office?'':'ยังไม่ได้ตั้งหมุดสำนักงาน';
      field.disabled=false;
    }catch(e){if(seq===turn)message.textContent=e.message;}
  };
  locate.onclick=async()=>{
    const seq=turn;
    edit++;
    field.disabled=true;
    message.textContent='กำลังขอตำแหน่งปัจจุบัน…';
    try{
      const point=await capturePosition(navigator.geolocation,window.isSecureContext);
      if(seq!==turn)return;
      code.value=codeForPoint(point);
      showPoint({...point,plusCode:code.value});
      message.textContent='ความแม่นยำ ±'+Math.ceil(point.accuracy)+' ม. ตรวจหมุดก่อนกดบันทึก';
    }catch(e){if(seq===turn)message.textContent=e.message;}
    finally{if(seq===turn)field.disabled=false;}
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(field.disabled||!point)return;
    const seq=turn;
    field.disabled=true;
    try{
      const saved=await request({operation:'setOffice',office:{latitude:point.latitude,longitude:point.longitude,plusCode:point.plusCode,radius:radius.valueAsNumber},expected:revision});
      if(seq!==turn)return;
      revision=saved.revision;
      message.textContent='บันทึกหมุดสำนักงานแล้ว · รัศมี '+saved.office.radius+' ม.';
    }catch(e){if(seq===turn)message.textContent=e.message;}
    finally{if(seq===turn)field.disabled=false;}
  };
}
