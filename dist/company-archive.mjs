// POSIX ustar, uncompressed so large attachments remain Blob slices.
const enc=new TextEncoder(),dec=new TextDecoder(),block=512;
const padding=n=>(block-n%block)%block;
const fail=msg=>{throw Error(msg)};
const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
function header(name,size){
  const h=new Uint8Array(block);
  const put=(i,text)=>h.set(enc.encode(text),i);
  const oct=(i,width,value)=>put(i,value.toString(8).padStart(width-1,'0')+'\0');
  put(0,name);oct(100,8,384);oct(108,8,0);oct(116,8,0);oct(124,12,size);oct(136,12,Math.floor(Date.now()/1000));
  put(148,'        ');put(156,'0');put(257,'ustar\0');put(263,'00');
  put(148,h.reduce((a,b)=>a+b,0).toString(8).padStart(6,'0')+'\0 ');
  return h;
}
const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
function checkData(data){
  if(!data||!Array.isArray(data.records)||!Array.isArray(data.files)||!Array.isArray(data.users)||!Array.isArray(data.settings))fail('โครงสร้างข้อมูลสำรองไม่ครบ');
  const ids=new Set();
  for(const f of data.files){
    if(!safeId(f.id)||ids.has(f.id)||!Number.isSafeInteger(f.size)||f.size<0)fail('ทะเบียนเอกสารไม่ถูกต้อง');
    ids.add(f.id);
  }
  function walk(o){
    if(!o||typeof o!=='object')return;
    if(o._gicFile&&!ids.has(o._gicFile))fail('ขาดไฟล์แนบที่มีการอ้างอิงในทะเบียน');
    Object.values(o).forEach(walk);
  }
  for(const row of [...data.records,...data.settings])walk(typeof row.payload==='string'?JSON.parse(row.payload):row.payload);
}
const attachmentPath=f=>'documents/'+f.id+((/\.[a-z0-9]{1,8}$/i.exec(f.name||'')||[''])[0].toLowerCase());
export async function archive(data,getFile,progress=()=>{}){
  checkData(data);
  const parts=[],entries=[];
  const add=(path,b)=>parts.push(header(path,b.size),b,new Uint8Array(padding(b.size)));
  async function append(path,b){entries.push({path,size:b.size,sha256:await hash(b)});add(path,b);}
  await append('company.json',new Blob([JSON.stringify(data)]));
  for(const [i,f] of data.files.entries()){
    progress(i+1,data.files.length);
    const b=await getFile(f);
    if(!(b instanceof Blob)||b.size!==f.size)fail('ขนาดเอกสารไม่ตรงกับทะเบียน: '+f.name);
    await append(attachmentPath(f),b);
  }
  add('manifest.json',new Blob([JSON.stringify({format:'gic-company-v1',source:data.source,at:data.at,entries})]));
  parts.push(new Uint8Array(2*block));return new Blob(parts,{type:'application/x-tar'});
}
export async function verify(file,restore){
  const found=new Map();let offset=0;
  while(offset+block<=file.size){
    const h=new Uint8Array(await file.slice(offset,offset+block).arrayBuffer());
    if(!h.some(Boolean))break;
    const field=(a,b)=>dec.decode(h.subarray(a,b)).split('\0')[0];
    const name=field(0,100),size=parseInt(field(124,136),8),sum=parseInt(field(148,156),8);
    if(h[156]!==48||!Number.isSafeInteger(size)||size<0||found.has(name)||sum!==h.reduce((n,v,i)=>n+(i>=148&&i<156?32:v),0))fail('ส่วนหัวไฟล์สำรองเสียหาย');
    offset+=block;if(offset+size>file.size)fail('ไฟล์ดาวน์โหลดไม่ครบ');
    found.set(name,file.slice(offset,offset+size));offset+=size+padding(size);
  }
  if(file.size-offset!==1024||new Uint8Array(await file.slice(offset).arrayBuffer()).some(Boolean))fail('ไฟล์สำรองไม่สมบูรณ์');
  const manifest=JSON.parse(await found.get('manifest.json')?.text());
  if(manifest.format!=='gic-company-v1'||!Array.isArray(manifest.entries))fail('รูปแบบไฟล์สำรองไม่ถูกต้อง');
  const data=JSON.parse(await found.get('company.json')?.text());checkData(data);
  const expected=new Set(['company.json',...data.files.map(attachmentPath)]);
  if(found.size!==expected.size+1||data.source!==manifest.source||data.at!==manifest.at)fail('รายการไฟล์ไม่ตรงกับทะเบียน');
  for(const item of manifest.entries){
    const b=found.get(item.path);
    if(!expected.delete(item.path)||!b||b.size!==item.size||await hash(b)!==item.sha256)fail('ตรวจสอบไฟล์ไม่ผ่าน: '+item.path);
  }
  if(expected.size)fail('เอกสารในสำเนาไม่ครบ');
  if(restore)await restore(data,data.files.map(f=>({id:f.id,blob:found.get(attachmentPath(f))})));
  return {at:data.at,source:data.source,records:data.records.length,files:data.files.length};
}
