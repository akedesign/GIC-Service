// Start page scripts only after the authenticated central snapshot is ready.
(async()=>{
 try {
  await GicAccounts.ready;
  const protectedPage=!['/','/index.html','/setup.html'].includes(location.pathname);
  if(protectedPage&&!GicAccounts.current()){location.replace('index.html');return;}
  for(const src of JSON.parse(document.getElementById('gic-page-scripts').textContent))await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.onload=resolve;script.onerror=()=>reject(Error('โหลดหน้าไม่สำเร็จ กรุณารีเฟรช'));document.body.append(script);});
  document.documentElement.classList.remove('checking-session');
  window.dispatchEvent(new Event('gic-account-ready'));
  if(protectedPage){
   const status=document.createElement('div');status.className='cloud-storage-status';status.setAttribute('role','status');status.textContent='● เชื่อมฐานข้อมูลกลาง';status.style.cssText='font:12px sans-serif;color:#21834c;padding:8px 20px;text-align:right';document.body.append(status);
   const refresh=async()=>{if(document.hidden)return;try{await GicCloud.refresh();status.textContent='● เชื่อมฐานข้อมูลกลาง';window.refreshNotifications?.();if(typeof renderClients==='function')renderClients();}catch(e){status.textContent='● '+e.message;}};
   window.addEventListener('focus',refresh);setInterval(refresh,60000);
  }
 }catch(e){document.documentElement.classList.remove('checking-session');const box=document.createElement('div');box.setAttribute('role','alert');box.style.cssText='position:fixed;inset:20%;z-index:99999;background:white;color:#182c39;border:2px solid #d5aa41;border-radius:24px;padding:30px';box.textContent='ไม่สามารถเปิดฐานข้อมูลกลาง: '+e.message;const retry=document.createElement('button');retry.textContent='ลองอีกครั้ง';retry.onclick=()=>location.reload();box.append(document.createElement('br'),retry);document.body.append(box);}
})();
