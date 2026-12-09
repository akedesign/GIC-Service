const number=new Intl.NumberFormat('th-TH',{maximumFractionDigits:2});
function size(bytes){
  const units=['B','KB','MB','GB','TB'];
  let i=0;
  while(bytes>=1000 && i<units.length-1){bytes/=1000;i++;}
  return number.format(bytes)+' '+units[i];
}

export async function showStorage(section,load,preview){
  section.innerHTML=`
    <header class="cs-storage-head"><div>
      <h3>พื้นที่จัดเก็บ</h3><strong data-total>—</strong>
    </div><small data-asof aria-live="polite">กำลังอ่านพื้นที่ใช้งาน…</small></header>
    <div class="cs-storage-grid">
      <div class="cs-storage-part"><div class="cs-storage-art" aria-hidden="true"><i class="cs-db-grid"></i><i class="cs-db-grid"></i><i class="cs-db-transfer">⇄</i></div>
        <div><span>ฐานข้อมูล</span><b data-database>—</b></div></div>
      <div class="cs-storage-part"><div class="cs-storage-art" aria-hidden="true"><i class="cs-folder-back"></i><i class="cs-folder-paper"></i><i class="cs-folder-front"></i></div>
        <div><span>ไฟล์แนบที่อัปโหลด</span><b data-files>—</b><small data-count></small></div></div>
    </div>`;
  const set=(key,text)=>{section.querySelector('[data-'+key+']').textContent=text;};
  try{
    const {databaseBytes,fileBytes,fileCount,at}=await load();
    if(![databaseBytes,fileBytes,fileCount].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isFinite(Date.parse(at)))throw Error();
    const time=new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(at));
    set('total',size(databaseBytes+fileBytes));set('database',size(databaseBytes));set('files',size(fileBytes));
    set('count',number.format(fileCount)+' ไฟล์');
    set('asof',(preview?'ข้อมูลพรีวิวโดยประมาณ · ':'')+'อัปเดต '+time+' น.');
  }catch{set('asof','อ่านข้อมูลพื้นที่จัดเก็บไม่สำเร็จ');}
}
