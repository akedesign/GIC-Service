export const registers={client:{label:'Client ID',prefix:'27'},request:{label:'เลขคำขอ',prefix:'27'},job:{label:'เลขงานตรวจ',prefix:'2027-'}};
export const defaults={days:[90],recipients:null};
export function preferences(input,users){
  if(!Array.isArray(input?.days)||input.days.some(d=>![30,60,90].includes(d)))throw Error('เลือกระยะเตือน 90, 60 หรือ 30 วัน');
  const allowed=new Set(users.filter(u=>['Manager','Admin'].includes(u.role)&&!u.disabled).map(u=>u.id));
  if(input.recipients!==null&&(!Array.isArray(input.recipients)||input.recipients.some(id=>!allowed.has(id))))throw Error('เลือกผู้รับจากบัญชี Admin หรือ Manager ที่เปิดใช้งาน');
  return {days:[...new Set(input.days)].sort((a,b)=>b-a),recipients:input.recipients===null?null:[...new Set(input.recipients)]};
}
export function validateNumber(input){
  if(!Object.hasOwn(registers,input.kind)||!Number.isSafeInteger(input.next)||input.next<1||input.next>9999||!input.reason?.trim()||input.reason.length>300)throw Error('ระบุเลข 1–9999 และเหตุผลไม่เกิน 300 ตัวอักษร');
}
export function formatted(kind,n){return n>9999?'เลขทะเบียนเต็ม':registers[kind].prefix+String(n).padStart(4,'0');}
export function expiryChanges(before=[],after=[]){
  const changes=[];
  for(const c of after){
    const old=before.find(b=>b.id===c.id);
    if(old?.expiry!==c.expiry)changes.push({field:'วันหมดอายุ '+c.standard,before:old?.expiry||'',after:c.expiry});
    if(!old?.closedAt&&c.closedAt)changes.push({field:'ใบรับรอง '+c.standard,before:'ใช้งาน',after:'ต่ออายุแล้ว'});
  }
  return changes;
}

export function clientChanges(before,after){
  const changes=expiryChanges(before?.certificateCycles,after.certificateCycles);
  if(before)for(const [key,field] of Object.entries({company:'ชื่อบริษัท',address:'ที่อยู่',contact:'ผู้ติดต่อ',phone:'เบอร์โทร',province:'จังหวัด'})){
    if(before[key]!==after[key])changes.push({field,before:before[key]||'',after:after[key]||''});
  }
  return changes;
}
