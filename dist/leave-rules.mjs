export const types = Object.freeze({sick: 'ลาป่วย', personal: 'ลากิจ'});

function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
}

// Both storage adapters call this inside a transaction scoped to the signed-in account.
export function changeLeave(rows, input) {
  if (input.operation === 'cancel') {
    if (!rows.some(row => row.id === input.id)) throw Error('ไม่พบรายการลานี้ในบัญชีของคุณ');
    return rows.filter(row => row.id !== input.id);
  }
  if (input.operation !== 'save' || !Object.hasOwn(types, input.type)) throw Error('กรุณาเลือกประเภทการลา');
  if (!isDate(input.start) || !isDate(input.end) || input.end < input.start) throw Error('กรุณาตรวจสอบวันที่เริ่มและสิ้นสุดการลา');
  if (rows.some(row => row.start <= input.end && input.start <= row.end)) throw Error('วันที่เลือกซ้อนกับรายการลาที่บันทึกไว้แล้ว');
  if (typeof input.note !== 'string' || input.note.length > 500) throw Error('หมายเหตุต้องไม่เกิน 500 ตัวอักษร');
  return [...rows, {id: crypto.randomUUID(), type: input.type, start: input.start, end: input.end, note: input.note.trim()}];
}
