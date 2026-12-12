(()=>{
 function name(user){
  const full=String(user?.auditName||'').normalize('NFC').replace(/\s+/g,' ').trim();
  if(full==='นางสาววินิตา เนตรวิจิตร')return 'น้ำแข็ง';
  if(full==='นางสาวนิชาภา บุตรน้อย')return 'หนู';
  if(user?.username==='akedesign')return 'เอก';
  return user?.username||'';
 }
function signatureLookup(){
 const profiles=window.GicSigning?.profiles()||{};
 const normalize=name=>String(window.GicAuditPeople?.fullName(name)||name||'').normalize('NFC').trim().replace(/\s+/g,' ');
 const contacts=new Map();
 for(const person of window.GicAccounts?.auditContacts()||[]){
  const name=normalize(person.name);
  contacts.set(name,contacts.has(name)?null:person);
 }
 return name=>{
  name=normalize(name);
  if(!name||(contacts.has(name)&&!contacts.get(name)))return '';
  const person=contacts.get(name);
  const legacy=window.GicSigningIdentity?.name({auditName:name});
  const profile=(person&&profiles['account:'+person.id])||(legacy&&profiles[legacy]);
  return profile?.image||'';
 };
}
 window.GicSigningIdentity={name,signatureLookup};
})();
