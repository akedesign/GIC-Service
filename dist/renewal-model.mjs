const dayMs = 86400000;
export const rounds = ['ตรวจติดตามครั้งที่ 1', 'ตรวจติดตามครั้งที่ 2', 'ต่ออายุใบรับรอง'];
export const statuses = ['ยังไม่ติดต่อ', 'ติดต่อแล้ว / รอตอบ', 'ส่งใบเสนอราคาแล้ว', 'ยืนยันนัดแล้ว'];
export const today = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Bangkok'}).format(now);
const stamp = date => Date.parse(date + 'T00:00:00Z');
export const daysLeft = (date, day) => Math.round((stamp(date) - stamp(day)) / dayMs);
export function valid(date) {
  return typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(stamp(date)) && new Date(stamp(date)).toISOString().slice(0,10) === date;
}
export function anniversary(date, years) {
  if (!valid(date)) return '';
  const [y,m,d] = date.split('-').map(Number);
  return new Date(Date.UTC(y+years,m-1,Math.min(d,new Date(Date.UTC(y+years,m,0)).getUTCDate()))).toISOString().slice(0,10);
}
const clean = (s,max) => typeof s === 'string' ? s.trim().slice(0,max) : '';
const check = (ok,msg) => { if (!ok) throw Error(msg); };
export function apply(client, action, actor, now = new Date().toISOString()) {
  const cycles = structuredClone(client.certificateCycles || []);
  const cycle = cycles.find(c => c.id === action.id);
  if (action.type === 'add' || action.type === 'renew') {
    const standard = clean(action.standard,160), number = clean(action.number,100);
    check(standard && valid(action.issue) && valid(action.expiry) && action.expiry > action.issue, 'กรุณาระบุมาตรฐาน วันออก และวันหมดอายุให้ถูกต้อง');
    check(action.issue <= today(new Date(now)), 'วันออกใบรับรองต้องไม่อยู่ในอนาคต');
    if (action.type === 'renew') {
      check(cycle && !cycle.closedAt && action.issue > cycle.issue, 'วันออกใบใหม่ต้องอยู่หลังวันออกใบเดิม');
      cycle.closedAt = now;
    }
    check(!cycles.some(c => !c.closedAt && c.standard.toLowerCase() === standard.toLowerCase() && c.number.toLowerCase() === number.toLowerCase()), 'มีใบรับรองมาตรฐานและเลขที่นี้แล้ว');
    const dates = [anniversary(action.issue,1), anniversary(action.issue,2), action.expiry];
    cycles.push({id:crypto.randomUUID(),number,standard,issue:action.issue,expiry:action.expiry,createdAt:now,createdBy:actor.id,
      rounds:dates.map((due,i) => ({due,enabled:i===2 || due<action.expiry,status:0,owner:clean(action.owner,160),next:'',note:''}))});
  } else {
    const r = cycle?.rounds[action.index];
    check(action.type==='update' && !cycle?.closedAt && r?.enabled, 'ไม่พบรอบที่แก้ไขได้');
    check(Number.isInteger(action.status) && statuses[action.status] && (!action.next || valid(action.next)), 'ข้อมูลติดตามไม่ถูกต้อง');
    if (action.index!==2) {
      check(valid(action.due) && action.due>cycle.issue && action.due<cycle.expiry, 'รอบตรวจต้องอยู่ในอายุใบรับรอง');
      const other = cycle.rounds[1-action.index];
      check(!other.enabled || (action.index===0 ? action.due<other.due : action.due>other.due), 'รอบตรวจครั้งแรกต้องมาก่อนครั้งที่สอง');
      r.due=action.due;
      r.doneAt=action.done ? r.doneAt || now : '';
    }
    Object.assign(r,{status:action.status,owner:clean(action.owner,160),next:action.next||'',note:clean(action.note,1200),updatedAt:now,updatedBy:actor.id});
  }
  return cycles;
}
export function entries(clients, day=today(), history=false) {
  const rows=[];
  for (const client of clients) {
    if (!history && ['revoked','cancelled','cancel-job'].includes(client.status)) continue;
    for (const cycle of client.certificateCycles || []) {
      cycle.rounds.forEach((r,index)=>{
        if (!r.enabled || (!history && (cycle.closedAt || r.doneAt))) return;
        rows.push({client,cycle,r,index,left:daysLeft(r.due,day)});
      });
    }
  }
  return rows.sort((a,b)=>a.r.due.localeCompare(b.r.due)||a.client.company.localeCompare(b.client.company,'th'));
}
export const noticeId = row => ['renewal',row.client.id,row.cycle.id,row.index,row.r.due].join(':');
export function notices(clients, now=new Date(), options={days:[90]}, actorId) {
  if(options.recipients && !options.recipients.includes(actorId))return [];
  return entries(clients,today(now),true).flatMap(row=>{
    if (['revoked','cancelled','cancel-job'].includes(row.client.status)) return [];
    // Emit only the most recently reached reminder for each round.
    const days=options.days.filter(d=>stamp(row.r.due)-d*dayMs-7*3600000<=now.getTime()).sort((a,b)=>a-b);
    if(!days.length)return [];
    const threshold = stamp(row.r.due)-days[0]*dayMs-7*3600000;
    const at = Math.max(threshold,Date.parse(row.cycle.createdAt));
    if (at>now.getTime() || [row.r.doneAt,row.cycle.closedAt].some(t=>t && Date.parse(t)<at)) return [];
    return [{id:noticeId(row)+(days[0]===90?'':':'+days[0]),type:'certificate-renewal',clientId:row.client.id,cycleId:row.cycle.id,index:row.index,company:row.client.company,
      title:rounds[row.index]+' · '+row.cycle.standard,due:row.r.due,createdAt:new Date(at).toISOString()}];
  });
}
