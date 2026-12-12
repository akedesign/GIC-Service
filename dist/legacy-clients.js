(() => {
  'use strict';
  const root=document.getElementById('legacy-content');
  const user=()=>GicPermissions.canPage('ลูกค้าเก่า')?GicAccounts.current()?.id:null;
  const canImport=()=>GicPermissions.canRenewals('edit');
  let generation=0;
  function readLocal(id) {
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('gic-service.legacy-clients.v1',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('register');
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        if(user()!==id){db.close();reject(Error('สิทธิ์เปลี่ยนไป'));return;}
        const tx=db.transaction('register','readonly'),table=tx.objectStore('register');
        const req=table.get(id);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
        db.close();
      };
    });
  }
  async function navigate(active) {
    const token=++generation,id=active&&user();
    root.replaceChildren();root.hidden=!id;
    if(!id)return;
    const current=()=>generation===token&&id===user();
    root.innerHTML=`<div class="lc-top">
      <div><div class="lc-cap">FM-09-02　/　ARCHIVE</div><h2>ทะเบียนรายชื่อผู้ได้รับการรับรอง</h2>
      <p>ประวัติการรับรองย้อนหลัง แยกจากทะเบียนลูกค้าและงานตรวจปัจจุบัน</p></div>
      <button type="button" class="lc-load"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg><span>นำเข้า Excel</span></button>
      <input hidden type="file" accept=".xlsx" aria-label="ไฟล์ทะเบียนเก่า">
    </div><div class="lc-note" role="status"></div><div class="lc-local" hidden></div><div class="lc-info"></div><div class="lc-body"></div>
    <p class="lc-storage">ทะเบียนกลางสำหรับ Admin และ Manager ที่มีสิทธิ์ดูข้อมูลลูกค้า · เก็บเฉพาะชีตแรกใน Cloudflare R2</p>`;
    const find=s=>root.querySelector(s),pick=find('input[type=file]'),load=find('.lc-load'),info=find('.lc-info'),body=find('.lc-body'),note=find('.lc-note');
    load.hidden=!canImport();load.disabled=true;load.onclick=()=>pick.click();
    const localBox=find('.lc-local');
    let saved=null,revision;
    const register=body=>GicCloud.api('legacy-register',{account:id,...body});
    async function share(data){
      if(!current()||!canImport()||revision===undefined)return;
      const message=saved
        ? 'แทนที่ทะเบียนกลาง '+saved.rows.length+' แถว ด้วย '+data.rows.length+' แถว สำหรับ Admin และ Manager ทุกคนที่มีสิทธิ์หรือไม่?'
        : 'บันทึกข้อมูลชีตแรก '+data.rows.length+' แถวใน Cloudflare R2 ให้ Admin และ Manager ที่มีสิทธิ์เปิดดูร่วมกันหรือไม่?';
      if(!confirm(message)){note.textContent='';return;}
      note.textContent='กำลังบันทึกทะเบียนกลาง…';
      const result=await register({operation:'replace',revision,data});
      if(!current())return;
      localBox.hidden=true;
      revision=result.revision;
      display(data);
      note.textContent='บันทึกทะเบียนกลางแล้ว';
    }
    function display(data){
      saved=data;
      if(!data){
        body.innerHTML=`<div class="lc-empty"><svg viewBox="0 0 80 76" width="80" height="76" aria-hidden="true"><path fill="#e6b74d" d="M7 22Q7 15 14 15h19l9 8h23q7 0 7 7v28H7Z"/><rect x="20" y="7" rx="5" width="42" height="51" fill="white" stroke="#c9d6e2" stroke-width="2"/><path d="M28 18h25m-25 8h25m-25 8h15" stroke="#7892a4" stroke-width="3"/><path fill="#223e52" d="M5 35q0-4 5-4h22l9 6h30q5 0 5 5l-4 21q-1 4-6 4H14q-5 0-6-5Z"/></svg><h3>เปิดทะเบียนจาก Excel</h3>
          <p>เลือกไฟล์ FM-09-02 (.xlsx) ระบบจะแสดงชีตแรกตามลำดับเดิม รวมทั้งแถวที่มีเลขใบรับรองซ้ำ</p></div>`;
        if(!canImport())find('.lc-empty p').textContent='บัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูล';
        return;
      }
      info.textContent=data.name+'　/　ชีต '+data.sheet+'　/　'+data.rows.length.toLocaleString('en-US')+' แถว　/　'+data.columns.length+' คอลัมน์';
      find('.lc-load span').textContent='เปลี่ยนไฟล์ Excel';
      GicLegacyTable.draw(body,data);
    }
    pick.onchange=async()=>{
      const file=pick.files[0];pick.value='';
      if(!file||!current()||!canImport())return;
      load.disabled=true;localBox.inert=true;note.textContent='กำลังอ่านชีตแรก…';
      try{
        const data=await GicLegacyReader.read(file);
        if(!current())return;
        await share(data);
      }catch(err){
        if(current())note.textContent=err.name==='Error'?err.message:'นำเข้าไม่สำเร็จ กรุณาตรวจสอบไฟล์ Excel';
      }finally{
        load.disabled=false;
        localBox.inert=false;
      }
    };
    note.textContent='กำลังโหลดทะเบียนกลาง…';
    try{
      const shared=await register({operation:'read'});
      if(!current())return;
      revision=shared.revision;
      display(shared.data);
      note.textContent='';
      if(!shared.data){
        const local=await readLocal(id).catch(()=>null);
        if(!current()||!local)return;
        display(local);
        saved=null;
        localBox.hidden=false;
        localBox.textContent='กำลังแสดงสำเนาเดิมในเครื่องนี้เท่านั้น ทะเบียนกลางยังว่างอยู่';
        find('.lc-load span').textContent='นำเข้า Excel';
        if(!canImport())return;
        const migrate=document.createElement('button');
        migrate.className='lc-load';
        migrate.type='button';
        migrate.textContent='แชร์ทะเบียนเดิมจากเครื่องนี้ ('+local.rows.length.toLocaleString('en-US')+' แถว)';
        migrate.onclick=async()=>{
          migrate.disabled=load.disabled=true;
          try{await share(local);}
          catch(err){if(current())note.textContent=err.message;}
          finally{migrate.disabled=load.disabled=false;}
        };
        localBox.append(' ',migrate);
      }
    }catch(err){
      if(current())note.textContent=err.message||'โหลดทะเบียนกลางไม่สำเร็จ กรุณาเปิดเมนูใหม่';
    }finally{load.disabled=revision===undefined;}
  }
  function refresh(){if(!root.hidden)navigate(true);}
  window.addEventListener('gic-account-ready',refresh);
  window.addEventListener('gic-permissions-change',refresh);
  window.addEventListener('storage',e=>{if(!e.key||[GicPermissions.KEY,'gic-service.users.v1'].includes(e.key))refresh();});
  window.GicLegacyClients={navigate};
})();
