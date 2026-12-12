(() => {
  'use strict';
  const root=document.getElementById('legacy-content');
  const user=()=>GicPermissions.canPage('ลูกค้าเก่า')?GicAccounts.current()?.id:null;
  const canImport=()=>GicPermissions.canRenewals('edit');
  let generation=0;
  function store(id,data) {
    return new Promise((resolve,reject)=>{
      const open=indexedDB.open('gic-service.legacy-clients.v1',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('register');
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        if(user()!==id || data&&!canImport()){db.close();reject(Error('สิทธิ์เปลี่ยนไป'));return;}
        const tx=db.transaction('register',data?'readwrite':'readonly'),table=tx.objectStore('register');
        const req=data?table.put(data,id):table.get(id);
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
    </div><div class="lc-note" role="status"></div><div class="lc-info"></div><div class="lc-body"></div>
    <p class="lc-storage">ข้อมูลอยู่ในเบราว์เซอร์นี้สำหรับบัญชีที่นำเข้าเท่านั้น เก็บไฟล์ Excel ต้นฉบับไว้สำหรับใช้บนเครื่องอื่น</p>`;
    const find=s=>root.querySelector(s),pick=find('input[type=file]'),load=find('.lc-load'),info=find('.lc-info'),body=find('.lc-body'),note=find('.lc-note');
    load.hidden=!canImport();load.disabled=true;load.onclick=()=>pick.click();
    let saved=null;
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
      load.disabled=true;note.textContent='กำลังอ่านชีตแรก…';
      try{
        const data=await GicLegacyReader.read(file);
        if(!current())return;
        if(saved&&!confirm('แทนที่ทะเบียนเก่า '+saved.rows.length+' แถว ด้วย '+data.rows.length+' แถวในเบราว์เซอร์นี้หรือไม่?')){note.textContent='';return;}
        await store(id,data);
        if(current()){display(data);note.textContent='';}
      }catch(err){
        if(current())note.textContent=err.name==='Error'?err.message:'นำเข้าไม่สำเร็จ ตรวจสอบไฟล์ Excel และพื้นที่จัดเก็บในเบราว์เซอร์';
      }finally{load.disabled=false;}
    };
    try{const data=await store(id);if(current())display(data);}
    catch{if(current())note.textContent='เปิดทะเบียนไม่ได้ กรุณาตรวจสอบสิทธิ์จัดเก็บข้อมูลในเบราว์เซอร์';}
    finally{load.disabled=false;}
  }
  function refresh(){if(!root.hidden)navigate(true);}
  window.addEventListener('gic-account-ready',refresh);
  window.addEventListener('gic-permissions-change',refresh);
  window.addEventListener('storage',e=>{if(!e.key||[GicPermissions.KEY,'gic-service.users.v1'].includes(e.key))refresh();});
  window.GicLegacyClients={navigate};
})();
