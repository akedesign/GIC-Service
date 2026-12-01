(()=>{
 function name(user){
  const full=String(user?.auditName||'').normalize('NFC').replace(/\s+/g,' ').trim();
  if(full==='นางสาววินิตา เนตรวิจิตร')return 'น้ำแข็ง';
  if(full==='นางสาวนิชาภา บุตรน้อย')return 'หนู';
  if(user?.username==='akedesign')return 'เอก';
  return user?.username||'';
 }
 window.GicSigningIdentity={name};
})();
