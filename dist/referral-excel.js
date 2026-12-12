(()=>{
 // Inline strings preserve Thai text, leading zeroes, and literal formula-like names.
 const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const sheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const link=(type,path)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+path+'"/></Relationships>';
 window.referralWorkbook=async function(data,report){
  const rows=[['เลขงาน','ลูกค้า','มาตรฐาน','ผู้แนะนำ','วันที่แนะนำ','ฐาน (บาท)','อัตรา (%)','ค่าคอมมิชชัน (บาท)','สถานะ','วันที่จ่าย','หมายเหตุภายใน']];
  for(const j of report.rows){
   const e=j.entry;
   rows.push([j.number,j.company,j.standard,data.people.find(p=>p.id===e.person)?.name,e.date,e.base?e.base/100:'',e.rate?e.rate/100:'',e.total/100,e.paid?'จ่ายแล้ว':e.total?'รอจ่าย':'รอระบุยอด',e.paid,e.note]);
  }
  const end=rows.length;
  for(const [title,value] of [['รวม',report.sum],['จ่ายแล้ว',report.paid],['รอจ่าย',report.due]]) rows.push([title,'','','','','','',value/100]);
  const body=rows.map(row=>'<row>'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
  const files={
   '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
   '_rels/.rels':link('officeDocument','xl/workbook.xml'),
   'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="ทะเบียนผู้แนะนำงาน" sheetId="1" r:id="rId1"/></sheets></workbook>',
   'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
   'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><cols><col min="1" max="11" width="26" customWidth="1"/></cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:K'+end+'"/></worksheet>'
  };
  return GicJobFilesModel.zip(Object.entries(files).map(([name,value])=>({name,blob:new Blob([value])})),true);
 };
})();
