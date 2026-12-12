// Private workbook snapshot, separate from individual job attachments and their reset queue.
const key = 'private-registers/fm-09-02-v1.json';
const fail = (message, status) => { throw Object.assign(new Error(message), {status}); };
const isMap = value => value && typeof value === 'object' && !Array.isArray(value);
function validSheet(data) {
  if (!isMap(data) || typeof data.name !== 'string' || typeof data.sheet !== 'string' ||
      !Array.isArray(data.columns) || data.columns.length < 34 || data.columns.length > 100 ||
      !data.columns.every(c => typeof c === 'string' && /^[A-Z]{1,2}$/.test(c))) return false;
  const cells = values => Array.isArray(values) && values.length <= data.columns.length &&
    values.every(v => v === null || typeof v === 'string');
  const rows = list => Array.isArray(list) && list.length <= 50000 &&
    list.every(r => Number.isInteger(r?.i) && r.i >= 6 && r.i <= 50000 && cells(r.values));
  return Array.isArray(data.headers) && data.headers.length === 3 && data.headers.every(cells) &&
    /Company name/i.test(data.headers[0][2]) && /standard/i.test(data.headers[0][9]) &&
    /Certification No/i.test(data.headers[0][13]) && /Audit Status/i.test(data.headers[0][18]) &&
    cells(data.meta) && rows(data.rows) && data.rows.length > 0 && rows(data.notes) &&
    isMap(data.merged) && Object.values(data.merged).every(Number.isInteger) &&
    isMap(data.colors) && Object.values(data.colors).every(color => /^#[0-9a-f]{6}$/i.test(color));
}

export async function legacyRegister(bucket, who, permissions, input) {
  if (!['Manager','Admin'].includes(who.role) || !permissions.canRenewals('view') ||
      input.account !== who.id) fail('ไม่มีสิทธิ์เปิดทะเบียน หรือบัญชีเปลี่ยนไป กรุณาโหลดหน้าใหม่',403);
  if (!bucket) fail('ไม่สามารถเชื่อมต่อที่เก็บทะเบียนกลางได้',503);
  if (input.operation === 'read') {
    const obj = await bucket.get(key);
    return obj ? {revision:obj.etag, data:await obj.json()} : {revision:null,data:null};
  }
  if (input.operation !== 'replace') fail('คำสั่งไม่ถูกต้อง',400);
  if (!permissions.canRenewals('edit')) fail('ไม่มีสิทธิ์เปลี่ยนทะเบียน',403);
  if (input.revision !== null && !/^[0-9a-f]{32}$/.test(input.revision)) fail('กรุณาเปิดทะเบียนใหม่',400);
  if (!validSheet(input.data)) fail('รูปแบบทะเบียน FM-09-02 ไม่ถูกต้อง',400);
  const payload = new TextEncoder().encode(JSON.stringify(input.data));
  if (payload.length > 12*1024*1024) fail('ข้อมูลในชีตแรกเกิน 12 MB',413);
  const onlyIf = input.revision === null ? new Headers({'If-None-Match':'*'}) : {etagMatches:input.revision};
  const saved = await bucket.put(key,payload,{
    onlyIf, httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}
  });
  if (!saved) fail('ทะเบียนกลางมีการเปลี่ยนแปลง กรุณาเปิดทะเบียนใหม่ก่อนเปลี่ยนไฟล์',409);
  return {revision:saved.etag};
}
