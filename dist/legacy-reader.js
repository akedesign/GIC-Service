// Read the FM-09-02 register locally. Never execute formulas or follow external links.
(() => {
  'use strict';
  const fail = message => { throw new Error(message || 'อ่านไฟล์ไม่ได้ กรุณาเลือกไฟล์ .xlsx ต้นฉบับ'); };
  const decoder = new TextDecoder();
  const letters = n => (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : '') +
    String.fromCharCode(65 + (n - 1) % 26);
  const number = code => [...code].reduce((n,c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const all = (node,name) => Array.from(node.getElementsByTagNameNS('*', name));
  const first = (node,name) => node.getElementsByTagNameNS('*', name)[0];
  const string = node => all(node,'t').map(e => e.textContent).join('').replace(/_x000D_/gi,'\r');
  const limit = 24 * 1024 * 1024;

  // The central directory also works with Excel's streaming ZIP entries.
  async function archive(file) {
    if (!file.size || file.size > limit) fail('กรุณาเลือกไฟล์ .xlsx ขนาดไม่เกิน 24 MB');
    const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer);
    const u16 = i => view.getUint16(i,true), u32 = i => view.getUint32(i,true);
    let end = bytes.length - 22;
    while (end >= 0 && end >= bytes.length - 65557 && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u32(end) !== 0x06054b50) fail();
    let cursor = u32(end+16), budget = limit * 2;
    const files = new Map();
    for (let i=0; i<u16(end+10); i++) {
      if (u32(cursor)!==0x02014b50) fail();
      const n = u16(cursor+28);
      files.set(decoder.decode(bytes.subarray(cursor+46,cursor+46+n)),cursor);
      cursor += 46+n+u16(cursor+30)+u16(cursor+32);
    }
    return async function xml(path, optional=false) {
      const i = files.get(path);
      if (i===undefined && optional) return null;
      if (i===undefined || u16(i+8)&1) fail();
      const local=u32(i+42), size=u32(i+24), method=u16(i+10);
      if (u32(local)!==0x04034b50 || size>limit || (budget-=size)<0 || ![0,8].includes(method)) fail();
      const start=local+30+u16(local+26)+u16(local+28);
      const part=bytes.subarray(start,start+u32(i+20));
      const data=new Uint8Array(size);
      if (method===8) {
        const stream = new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader=stream.getReader();
        let offset=0;
        while (true) {
          const {done,value}=await reader.read();
          if (done) break;
          if (offset+value.length>size) { await reader.cancel(); fail(); }
          data.set(value,offset); offset+=value.length;
        }
        if (offset!==size) fail();
      } else { if (part.length!==size) fail(); data.set(part); }
      const source=decoder.decode(data);
      if (/<!DOCTYPE/i.test(source)) fail();
      const doc=new DOMParser().parseFromString(source,'application/xml');
      if (first(doc,'parsererror')) fail();
      return doc;
    };
  }

  async function read(file) {
    const xml = await archive(file);
    const book = await xml('xl/workbook.xml'), sheet=first(book,'sheet');
    const id=sheet?.getAttribute('r:id');
    const rel=all(await xml('xl/_rels/workbook.xml.rels'),'Relationship').find(r=>r.getAttribute('Id')===id);
    const target=rel?.getAttribute('Target')?.replace(/^\/?xl\//,'');
    if (!/^worksheets\/[^/]+\.xml$/i.test(target)) fail();
    const use1904=/^(1|true)$/.test(first(book,'workbookPr')?.getAttribute('date1904'));
    const shared=await xml('xl/sharedStrings.xml',true);
    const strings=shared ? all(shared,'si').map(string) : [];
    const styles=await xml('xl/styles.xml');
    const formats=new Map(all(styles,'numFmt').map(f=>[+f.getAttribute('numFmtId'),f.getAttribute('formatCode')]));
    const fills=all(first(styles,'fills'),'fill').map(f=>{
      const rgb=first(f,'fgColor')?.getAttribute('rgb')?.slice(-6);
      return /^[a-f\d]{6}$/i.test(rgb) && rgb!=='FFFFFF' ? '#'+rgb : '';
    });
    const stylesById=all(first(styles,'cellXfs'),'xf').map(x=>{
      const id=+x.getAttribute('numFmtId'), fmt=formats.get(id)||'';
      return {date:(id>=14&&id<=17)||id===22||/d.*y|y.*d/i.test(fmt),color:fills[+x.getAttribute('fillId')]};
    });
    const doc=await xml('xl/'+target), cells=new Map(), colors={}, merged={};
    let lastCol=40;
    for (const row of all(doc,'row')) {
      const index=+row.getAttribute('r'), values=[];
      for (const cell of all(row,'c')) {
        const ref=cell.getAttribute('r'), column=number(ref.match(/^[A-Z]+/)[0])-1;
        const type=cell.getAttribute('t'), style=stylesById[+cell.getAttribute('s')];
        let val=first(cell,'v')?.textContent ?? '';
        if (type==='s') val=strings[Number(val)] ?? fail();
        if (type==='inlineStr') val=string(cell);
        if (first(cell,'f') && !first(cell,'v')) fail('กรุณาเปิดและบันทึกไฟล์ใน Excel เพื่อให้มีผลลัพธ์ของสูตรก่อนนำเข้า');
        if (!val.trim()) continue;
        if (column<0 || column>=100 || index>50000) fail('จำนวนแถวหรือคอลัมน์เกินขนาดที่รองรับ');
        if (!type || type==='n') {
          if (style?.date) {
            const d=new Date((Math.floor(+val)-(use1904?24107:25569))*86400000);
            val=[d.getUTCDate(),d.getUTCMonth()+1,d.getUTCFullYear()].join('/');
          } else val=String(Number(val));
        }
        lastCol=Math.max(lastCol,column+1);
        values[column]=val;
        if (style?.color) colors[ref]=style.color;
      }
      if (values.length) cells.set(index,values);
    }
    for (const item of all(doc,'mergeCell')) {
      const m=/^([A-Z]+)(\d+):\1(\d+)$/.exec(item.getAttribute('ref'));
      if(!m || +m[2]<8) continue;
      const j=number(m[1])-1;
      for(const [i,row] of cells) if(i>+m[2] && i<=+m[3] && !row[j] && cells.get(+m[2])?.[j]) {
        row[j]=cells.get(+m[2])[j]; merged[m[1]+i]=+m[2];
      }
    }
    const headings=cells.get(3)||[];
    if(!/Company name/i.test(headings[2]) || !/standard/i.test(headings[9]) ||
       !/Certification No/i.test(headings[13]) || !/Audit Status/i.test(headings[18]))
      fail('ชีตแรกต้องเป็นทะเบียน FM-09-02 ที่มีหัวตารางแถว 3–5');
    const rows=[], notes=[];
    let footer=false;
    for (const [i,values] of cells) {
      if(i<6) continue;
      if(values[2]?.trim()==='ข้อมูลมีปัญหา' && !values[9] && !values[13]) footer=true;
      (footer?notes:rows).push({i,values});
    }
    if(!rows.length) fail('ไม่พบรายการในชีตแรก');
    return {rows,notes,colors,merged,columns:Array.from({length:lastCol},(_,i)=>letters(i+1)),
      sheet:sheet.getAttribute('name'),name:file.name,headers:[3,4,5].map(n=>cells.get(n)||[]),meta:cells.get(2)||[]};
  }
  window.GicLegacyReader={read};
})();
