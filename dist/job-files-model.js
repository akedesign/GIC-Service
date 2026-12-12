(()=>{
'use strict';
const modules={auditPlan:['Audit Plan','before','pack'],auditConfirmation:['ยืนยันการตรวจ','before','pack'],auditChecklist:['Audit Check list','during','pack'],auditAttendance:['ลงชื่อผู้เข้าร่วมประชุม','during','pack'],auditImpartiality:['ส่วนได้ส่วนเสีย','during','pack'],auditPhotoPermission:['ขอถ่ายภาพ','during','pack'],auditMajorNC:['รายงานข้อบกพร่อง','after','pack'],auditDataConfirmation:['ยืนยันข้อมูล','after','pack'],auditReport:['Audit Report','after','reports'],auditMatrix:['Audit Matrix','after','reports']};
const evidence={confirmation:['ยืนยันการตรวจ','before'],'audit-plan':['Audit Plan','before'],checklist:['Audit Check list','during'],attendance:['ลงชื่อผู้เข้าร่วมประชุม','during'],impartiality:['ส่วนได้ส่วนเสีย','during'],'photo-permission':['ขอถ่ายภาพ','during'],'data-confirmation':['ยืนยันข้อมูล','after'],nc:['รายงานข้อบกพร่อง','after']};
const ncTitles={none:'รายงานไม่พบข้อบกพร่อง',opportunity:'เอกสาร OFI'};
function ncDocumentKind(file,doc={}){
 if(['none','opportunity','findings'].includes(file.ncDocumentKind))return file.ncDocumentKind;
 const name=String(file.name||'').normalize('NFC');
 if(/(?:\bOFI\b|โอกาสในการปรับปรุง)/i.test(name))return 'opportunity';
 if(name.includes('ไม่พบข้อบกพร่อง'))return 'none';
 const noFindings=doc.reportMode==='none'||(!doc.reportMode&&doc.fields?.severity==='none');
 if(noFindings&&(name.includes('รายงานข้อบกพร่อง')||!doc.ofi))return 'none';
 return '';
}
function collect(records,{isFile=GicCloud.isFile,can=(module,r,j)=>!window.GicPermissions||GicPermissions.can(module,'view',r,j)}={}){
 const folders=[];
 for(const r of records){if(r.kind==='impartiality-meeting')continue;
 for(const [slot,job] of Object.entries(r.auditJobs||{})){
 if(!job.number||!['pack','jobs','reports','nc'].some(m=>can(m,r,job)))continue;
 const files=[],seen=new Set(),driveLinks=[];
 for(const [module,label,value] of [
  ['jobs','Audit Job',job.jobDriveUrl],
  ['reports','รายงาน',job.driveReport?.url],
  ['pack','Audit Check list',job.auditChecklist?.driveUrl]
 ]){
  if(!value||!can(module,r,job))continue;
  const href=window.GicAuditChecklist?.driveUrl(value);
  if(href&&!driveLinks.some(link=>link.href===href))driveLinks.push({label,href});
 }
 function walk(value,source,phase,path,parent={}){
  if(!value||typeof value!=='object')return;
  if(isFile(value)){
   const identity=value._gicFile||parent.id||value;if(seen.has(identity))return;seen.add(identity);
   const ncTitle=path.startsWith('evidence/nc/')&&ncTitles[ncDocumentKind(parent,job.auditMajorNC)];
   if(ncTitle)source=ncTitle;
   const name=ncTitle?ncTitle+'.pdf':parent.name||value.name||source+'.pdf',size=Number(value.size||parent.size)||0,type=value.type||parent.type||(/\.pdf$/i.test(name)?'application/pdf':'application/octet-stream');
   files.push({id:path,ref:value,name,size,type,source,phase,at:parent.uploadedAt||parent.updatedAt||'',by:parent.by||'',fingerprint:[parent.id||value._gicFile||'',name,size,parent.uploadedAt||''].join('|')});return;
  }
  if(Array.isArray(value)){value.forEach((v,i)=>walk(v,source,phase,path+'/'+i));return;}
  if(value.blob&&isFile(value.blob)){walk(value.blob,source,phase,path+'/blob',value);return;}
  for(const [key,v] of Object.entries(value)){if(['history','signature','image','avatar','fields','values','html'].includes(key))continue;walk(v,source,phase,path+'/'+key,value);}
 }
 for(const [key,[source,phase,module]] of Object.entries(modules))if(can(module,r,job))walk(job[key],source,phase,'job/'+key);
 const e=r.auditEvidence?.[slot];if(e?.number===job.number&&can('pack',r,job))for(const [key,value] of Object.entries(e.documents||{})){const [source,phase]=evidence[key]||[key,'during'];walk(value,source,phase,'evidence/'+key);}
 const closure=r.ncClosures?.[slot];
 if(closure?.number===job.number&&closure.closed&&(can('nc',r,job)||can('reports',r,job))){
  walk(closure.correctedPdf,'เอกสารแก้ไขปิด NC','after','ncClosure/correctedPdf');
 }
 if(can('requests',r)){
 walk(r.attachments,'เอกสารคำขอ (ใช้ร่วมกัน)','before','request');
 for(const [i,d] of (r.standardDetails||[]).entries())if(d.standard===(job.standardKey||job.standards?.[0]))walk(d.attachments,'เอกสารคำขอ','before','standard/'+i);
 }
 const cancelled=!!r.requestCancellation||job.status==='cancelled';
 const done=!!job.completedAt||job.status==='completed';
 const status=cancelled?'cancelled':done?'completed':'active';
 const at=[job.updatedAt,job.confirmedAt,...files.map(f=>f.at)].filter(x=>Number.isFinite(Date.parse(x))).sort().at(-1)||'';
 folders.push({id:JSON.stringify([r.id,slot,job.number]),requestId:r.id,clientId:job.clientId||r.clientId,slot,number:job.number,leadAuditor:job.team?.['Lead Auditor']||'',company:job.company||r.company||'—',standard:job.standardKey||(job.standards||[]).join(' / '),status,at,files,driveLinks,size:files.reduce((n,f)=>n+f.size,0),year:String(job.number).split('-')[0]});
 }}return folders.sort((a,b)=>b.number.localeCompare(a.number,undefined,{numeric:true}));
}
// Portable ZIP (stored entries, UTF-8 names); no remote service receives document contents.
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=data=>{let crc=0xffffffff;for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;};
const safeName=name=>String(name||'document').normalize('NFC').replace(/[\\/\x00-\x1f<>:"|?*]/g,'_').replace(/^\.+/,'_').slice(0,180)||'document';
async function zip(entries,workbook=false){
 const local=[],central=[],names=new Set();let offset=0,centralSize=0;
 for(const {name,blob} of entries){
  let unique=workbook&&/^(?:xl\/workbook.xml|xl\/worksheets\/sheet1.xml|xl\/_rels\/workbook.xml.rels|_rels\/.rels)$/.test(name)?name:safeName(name),n=1;while(names.has(unique.toLowerCase())){const dot=safeName(name).lastIndexOf('.');const base=safeName(name);unique=dot>0?base.slice(0,dot)+' ('+(++n)+')'+base.slice(dot):base+' ('+(++n)+')';}names.add(unique.toLowerCase());
  const filename=new TextEncoder().encode(unique),data=new Uint8Array(await blob.arrayBuffer()),crc=crc32(data);
  const header=new Uint8Array(30+filename.length),v=new DataView(header.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,filename.length,true);header.set(filename,30);local.push(header,data);
  const dir=new Uint8Array(46+filename.length),d=new DataView(dir.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,filename.length,true);d.setUint32(42,offset,true);dir.set(filename,46);central.push(dir);centralSize+=dir.length;offset+=header.length+data.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);return new Blob([...local,...central,end],{type:'application/zip'});
}
window.GicJobFilesModel={collect,zip,safeName,ncTitles,ncDocumentKind};
})();
