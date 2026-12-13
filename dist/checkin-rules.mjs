export const bangkokDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);

export function eligible(user) {
  return Boolean(user?.id && ['Staff', 'Admin', 'Auditor'].includes(user.role) &&
    user.username?.trim() && [user.username, user.auditName || ''].every(n => n.trim().toLowerCase() !== 'admin'));
}

export function assignedSites(records, user, day, fullName) {
  const name = value => fullName(value || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const employee = name(user.auditName || user.username);
  const sites = [];
  for (const record of records) {
    if (record.requestCancellation) continue;
    for (const [slot, job] of Object.entries(record.auditJobs || {})) {
      if (job.status !== 'confirmed' || !job.startDate || !job.endDate || job.startDate > day || job.endDate < day) continue;
      if (!Object.entries(job.team || {}).some(([role, member]) => name(member) === employee && !job.teamStars?.[role])) continue;
      sites.push({key: JSON.stringify([String(record.id), slot]), number: job.number || '', location: job.company || record.company || job.address || job.number});
    }
  }
  return sites.sort((a,b) => a.number.localeCompare(b.number));
}

export function validPoint(point) {
  return Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180 &&
    Number.isFinite(point.accuracy) && point.accuracy >= 0;
}

export function mapUrl(point) {
  if (!validPoint(point)) return null;
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', point.latitude + ',' + point.longitude);
  return url.href;
}

export function officeSettings(user, input, current) {
  if (user?.role !== 'Manager') throw Object.assign(Error('เฉพาะ Manager เท่านั้นที่ตั้งค่าพิกัดสำนักงานได้'), {status:403});
  const revision=current?.revision || 0;
  if (input.operation === 'getOffice') return current || {office:null,revision};
  if (input.operation !== 'setOffice') throw Object.assign(Error('คำสั่งไม่ถูกต้อง'),{status:400});
  if (input.expected !== revision) throw Object.assign(Error('มีการแก้ไขพิกัดจากอีกเครื่อง กรุณาปิดแล้วเปิดการตั้งค่าอีกครั้ง'), {status:409});
  const {latitude,longitude,radius} = input.office || {};
  if (!validPoint({latitude,longitude,accuracy:0}) || !Number.isSafeInteger(radius) || radius <= 0) {
    throw Object.assign(Error('กรุณาระบุพิกัดและรัศมีเป็นเมตรเต็มจำนวนมากกว่าศูนย์'), {status:400});
  }
  const plusCode=input.office?.plusCode;
  if(plusCode!==undefined && !/^[23456789CFGHJMPQRVWX]{8}\+[23456789CFGHJMPQRVWX]{2,7}$/.test(plusCode))
    throw Object.assign(Error('รูปแบบ Plus Code ไม่ถูกต้อง'),{status:400});
  return {office:{latitude,longitude,radius,...(plusCode ? {plusCode} : {})},revision:revision+1};
}

function verifyOffice(point, office) {
  if (!office || !validPoint({...office,accuracy:0}) || !Number.isSafeInteger(office.radius) || office.radius<=0)
    throw Error('กรุณาให้ Manager ตั้งค่าพิกัดสำนักงานก่อนเช็กอิน');
  const radians=Math.PI/180;
  const a=Math.sin((point.latitude-office.latitude)*radians/2)**2 +
    Math.cos(point.latitude*radians)*Math.cos(office.latitude*radians)*
    Math.sin((point.longitude-office.longitude)*radians/2)**2;
  const distance=6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
  if (distance-point.accuracy > office.radius)
    throw Error('คุณอยู่ห่างสำนักงาน '+Math.round(distance).toLocaleString('th-TH')+' ม. เช็กอินได้ภายใน '+office.radius+' ม.');
  if (distance+point.accuracy > office.radius)
    throw Error('พิกัดคลาดเคลื่อน ±'+Math.ceil(point.accuracy)+' ม. ยังยืนยันไม่ได้ว่าอยู่ในเขตสำนักงาน กรุณาลองรับพิกัดอีกครั้ง');
  return {distance:Math.round(distance),accuracy:point.accuracy,radius:office.radius};
}

export function makeCheckin(user, input, {day, sites, leave, row, office}, now = new Date()) {
  if (!eligible(user)) throw Error('สำหรับบัญชีพนักงานสำนักงานเท่านั้น');
  if (day !== bangkokDay(now) || input.day !== day) throw Error('เปลี่ยนวันแล้ว กรุณาเปิดเช็กอินวันนี้อีกครั้ง');
  if (leave) throw Error('วันนี้บันทึกลางานไว้แล้ว');
  if (!['office','field'].includes(input.status)) throw Error('กรุณาเลือกสถานะการทำงาน');
  let location = '', jobKey = '', jobNumber = '';
  if (input.status === 'field') {
    if (input.jobKey) {
      const job = sites.find(site => site.key === input.jobKey);
      if (!job) throw Error('งานนี้ไม่อยู่ในตารางของคุณวันนี้แล้ว');
      location = job.location; jobKey = job.key; jobNumber = job.number;
    } else {
      location = typeof input.location === 'string' ? input.location.trim() : '';
      if (!location || location.length > 180) throw Error('กรุณาระบุสถานที่ไม่เกิน 180 ตัวอักษร');
    }
  }
  if (row?.source === 'checkin') return row;
  if ((row?.revision || 0) !== input.expected) throw Error('สถานะมีการเปลี่ยนแปลง กรุณาเปิดเช็กอินอีกครั้ง');
  if (!validPoint(input.point)) throw Error('ยังไม่ได้พิกัด กรุณาลองรับพิกัดอีกครั้ง');
  const officeCheck=input.status==='office' ? verifyOffice(input.point,office) : null;
  let point;
  if (input.status === 'field') {
    const {latitude, longitude, accuracy} = input.point;
    point = {latitude, longitude, accuracy};
  }
  return {...(point ? {point} : {officeCheck}), id:user.id, day, status:input.status, source:'checkin', location, jobKey, jobNumber,
    updatedBy:user.id, updatedAt:now.toISOString(), revision:(row?.revision || 0) + 1};
}
