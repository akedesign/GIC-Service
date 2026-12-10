// Request numbering uses January 2027 as its first issue period, including early issuance.
const bangkokMonth = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit'
});

export function requestPeriod(at = new Date()) {
  const parts = bangkokMonth.formatToParts(at);
  const year = parts.find(part => part.type === 'year').value;
  const month = parts.find(part => part.type === 'month').value;
  return year + month < '202701' ? '2701' : year.slice(-2) + month;
}

export function nextRequestSerial(ids, period, floor = 1) {
  let next = floor;
  for (const id of ids) {
    if (typeof id === 'string' && id.startsWith(period) && /^\d{7}$/.test(id)) {
      next = Math.max(next, Number(id.slice(4)) + 1);
    }
  }
  return next;
}

export function requestNumber(period, serial) {
  if (!Number.isInteger(serial) || serial < 1 || serial > 999) {
    throw Error('เลขคำขอเดือนนี้ครบ 999 รายการแล้ว');
  }
  return period + String(serial).padStart(3, '0');
}
