(()=>{
'use strict';
const root=document.getElementById('job-files-content');if(!root)return;
const M=GicJobFilesModel,el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const paths={external:'M7 17 18 6M8 6h10v10',folder:'M3 7V4h6l3 3h9v13H3Z',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',list:'M3 5h18M3 12h18M3 19h18',search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]);svg.append(path);return svg;}
function button(text,fn,cls){const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;}
function fileIcon(file) {
  const extension = file.name.split('.').at(-1).trim().toUpperCase();
  const mediaType = (file.type || '').split(';')[0].trim().toLowerCase();
  const formats = {PDF:'PDF', JPG:'JPG', JPEG:'JPG', PNG:'PNG'};
  const mediaFormats = {'application/pdf':'PDF', 'image/jpeg':'JPG', 'image/jpg':'JPG', 'image/png':'PNG'};
  const format = mediaFormats[mediaType] || formats[extension];
  if (!format) return el('span',extension.slice(0,4),'jf-file-icon');
  const image = el('img');
  image.src = 'job-files-' + format.toLowerCase() + '.svg';
  image.alt = format;
  image.width = 34;
  image.height = 40;
  image.style.flexShrink = '0';
  return image;
}
function folderArt(folder) {
  const art = el('div', undefined, 'jf-folder');
  art.setAttribute('aria-hidden', 'true');
  if (folder?.files.length) {
    for (const side of ['left', 'right']) {
      const sheet = el('div', undefined, 'jf-sheet ' + side);
      sheet.append(el('i'), el('i'));
      art.append(sheet);
    }
  }
  art.append(el('div', undefined, 'jf-folder-cover'));
  if (folder?.leadAuditor) {
    const name = folder.leadAuditor;
    const normalize = value => (window.GicAuditPeople?.fullName(value) || value).normalize('NFC').trim().replace(/\s+/g, ' ');
    const contact = (window.GicAccounts?.auditContacts?.() || []).find(person => normalize(person.name) === normalize(name));
    const displayName = normalize(name);
    const tag = el('span', undefined, 'jf-auditor');
    tag.title = 'หัวหน้าทีมตรวจ · ' + displayName;
    const givenName = displayName.replace(/^(นางสาว|นาย|นาง)\s*/, '');
    tag.textContent = givenName.match(/[ก-ฮA-Za-z0-9]/u)?.[0] || Array.from(givenName)[0];
    if (contact?.avatar) {
      const portrait = el('img');
      portrait.alt = '';
      portrait.onerror = () => portrait.remove();
      portrait.src = contact.avatar;
      tag.append(portrait);
    }
    art.append(tag);
  }
  return art;
}
const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.ceil(n/1024)+' KB':n+' B';
const date=s=>s&&Number.isFinite(Date.parse(s))?new Date(s).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Bangkok'}):'—';
const labels={active:'กำลังดำเนินการ',completed:'ปิดงานแล้ว',cancelled:'Cancel job'},phases={all:'ทั้งหมด',before:'ก่อนตรวจ',during:'ระหว่างตรวจ',after:'หลังตรวจ'};
const foldersPerPage = 6;
let folders=[],selected=null,page=1,status='all',phase='all',view='grid',checked=new Set(),busy=false,turn=0,actor=null,downloadUrl=null,previewUrl=null;
const layout=el('div',undefined,'jf-layout'),left=el('div',undefined,'jf-browser'),right=el('aside',undefined,'jf-detail');
const heading=el('h2','เอกสารครบ จบในแฟ้มเดียว'),intro=el('p','รวมเอกสารอัปโหลดตามเลข Job ค้นหาและดาวน์โหลดได้ทันที','jf-intro');
const searchBox=el('label',undefined,'jf-search'),search=el('input');search.type='search';search.placeholder='ค้นหาเลข Job, บริษัท หรือชื่อเอกสาร';search.setAttribute('aria-label',search.placeholder);searchBox.append(icon('search'),search);
const toolbar=el('div',undefined,'jf-toolbar'),filters=el('div',undefined,'jf-filters'),year=el('select'),toggle=el('div',undefined,'jf-view-toggle');year.id='jf-year';year.setAttribute('aria-label','ปีของ Job');
for(const [key,text] of Object.entries({all:'ทั้งหมด',completed:'ปิดงานแล้ว',active:'กำลังดำเนินการ',cancelled:'Cancel job'})){const b=button(text,()=>{status=key;page=1;render();},'jf-chip');b.dataset.filter=key;filters.append(b);}
for(const [key,title] of [['grid','มุมมองโฟลเดอร์'],['list','มุมมองรายการ']]){const b=button('',()=>{view=key;render();});b.append(icon(key));b.title=title;b.setAttribute('aria-label',title);b.dataset.view=key;toggle.append(b);}
const grid=el('div',undefined,'jf-grid'),foot=el('div',undefined,'jf-pagination'),message=el('p',undefined,'jf-message');message.setAttribute('role','status');
const retry=button('โหลดใหม่',()=>refresh(),'jf-retry');retry.hidden=true;toolbar.append(filters,year,toggle);const pageHeading=el('header',undefined,'jf-page-heading');pageHeading.append(heading,intro);left.append(searchBox,toolbar,message,retry,grid,foot);layout.append(left,right);root.append(pageHeading,layout);
search.oninput=()=>{page=1;render();};year.onchange=()=>{page=1;render();};
function matching(){const q=search.value.trim().toLocaleLowerCase();return folders.filter(f=>(status==='all'||f.status===status)&&(!year.value||f.year===year.value)&&(!q||[f.number,f.company,f.standard,f.requestId,f.clientId,...f.files.map(x=>x.name)].some(v=>String(v||'').toLocaleLowerCase().includes(q))));}
function render(){
 const found=matching();
 const pageCount=Math.ceil(found.length/foldersPerPage);
 page=Math.max(1,Math.min(page,pageCount||1));
 const start=(page-1)*foldersPerPage;
 const visible=found.slice(start,start+foldersPerPage);
 if(!visible.some(f=>f.id===selected)){selected=visible[0]?.id||null;checked.clear();phase='all';}
 filters.querySelectorAll('button').forEach(b=>{b.classList.toggle('selected',b.dataset.filter===status);b.setAttribute('aria-pressed',String(b.dataset.filter===status));});toggle.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.view===view));grid.classList.toggle('is-list',view==='list');grid.replaceChildren();
 for(const f of visible){const card=button('',()=>{selected=f.id;checked.clear();phase='all';render();},'jf-card'+(f.id===selected?' selected':''));card.setAttribute('aria-label','เปิดแฟ้ม Job '+f.number+' '+f.company+(f.leadAuditor?' · หัวหน้าทีมตรวจ '+f.leadAuditor:''));card.setAttribute('aria-pressed',String(f.id===selected));const text=el('div',undefined,'jf-card-info');text.append(el('strong',f.number),el('span',f.company),el('small',f.standard,'jf-standard'),el('small',labels[f.status],'jf-status '+f.status));const meta=el('div',undefined,'jf-card-meta');meta.append(el('span',f.files.length+' ไฟล์ · '+size(f.size)),el('span','อัปเดต '+date(f.at)));card.append(folderArt(f),text,meta);grid.append(card);}
 if(!found.length)grid.append(el('p',folders.length?'ไม่พบแฟ้มที่ตรงกับการค้นหา':'ยังไม่มีแฟ้มงานที่เข้าถึงได้ เมื่อมี Job เอกสารอัปโหลดจะแสดงที่นี่','jf-empty'));
 foot.replaceChildren(el('span',found.length?'แสดง '+(start+1)+'–'+(start+visible.length)+' จาก '+found.length+' งาน':'0 งาน'));const controls=el('div');for(const [text,next] of [['ก่อนหน้า',page-1],['ถัดไป',page+1]]){const b=button(text,()=>{page=next;render();});b.disabled=next<1||next>pageCount;controls.append(b);}foot.append(controls);renderDetail();
}
function releaseDownload(){if(downloadUrl){URL.revokeObjectURL(downloadUrl);downloadUrl=null;}}
function renderDetail(){
 releaseDownload();right.replaceChildren();const f=folders.find(f=>f.id===selected);if(!f){right.append(folderArt(),el('h3','เลือกแฟ้มเอกสารงาน'),el('p','เปิดโฟลเดอร์เพื่อดูและดาวน์โหลดเอกสาร','jf-intro'));return;}
 const head=el('div',undefined,'jf-detail-head'),info=el('div');info.append(el('h3','Job '+f.number),el('p',f.company),el('small','คำขอ '+f.requestId+' · Client '+f.clientId));head.append(folderArt(f),info);const badge=el('span',labels[f.status],'jf-status '+f.status);right.append(head);
 if(f.driveLinks.length){
  const actions=el('div',undefined,'jf-folder-actions');
  const links=el('div',undefined,'jf-drive-links');
  actions.append(badge,links);
  for(const {label,href} of f.driveLinks){
   const text=f.driveLinks.length===1?'เปิด Google Drive':'Drive · '+label;
   const link=el('a',text,'jf-drive-link');
   link.href=href;
   link.target='_blank';
   link.rel='noopener noreferrer';
   link.title='เปิด Google Drive ของ Job '+f.number+' ในแท็บใหม่';
   link.append(icon('external'));
   links.append(link);
  }
  right.append(actions);
 }else right.append(badge);
 const all=button('ดาวน์โหลดทั้งหมด (ZIP)',()=>downloadZip(f,f.files),'jf-primary');
 all.dataset.gicAction='';
 all.append(icon('download'));
 all.disabled=!f.files.length||busy;
 const localSearch=el('input');localSearch.type='search';localSearch.placeholder='ค้นหาเอกสารในแฟ้มนี้';localSearch.setAttribute('aria-label',localSearch.placeholder);localSearch.className='jf-file-search';const caption=el('div',undefined,'jf-file-caption');caption.append(el('h4','เอกสารในงาน'),el('span',f.files.length+' ไฟล์'));
 const tabs=el('div',undefined,'jf-tabs'),list=el('div',undefined,'jf-files'),result=el('p',undefined,'jf-download-message');result.setAttribute('role','status');
 const chosen=button('ดาวน์โหลดไฟล์ที่เลือก',()=>downloadZip(f,f.files.filter(x=>checked.has(x.id))),'jf-secondary');chosen.prepend(icon('download'));
 function renderFiles(){list.replaceChildren();const shown=f.files.filter(x=>(phase==='all'||x.phase===phase)&&x.name.toLocaleLowerCase().includes(localSearch.value.trim().toLocaleLowerCase()));
  for(const file of shown){const row=el('div',undefined,'jf-file'),check=el('input');check.type='checkbox';check.checked=checked.has(file.id);check.setAttribute('aria-label','เลือก '+file.name);check.onchange=()=>{check.checked?checked.add(file.id):checked.delete(file.id);row.classList.toggle('selected',check.checked);updateSelection();};row.classList.toggle('selected',check.checked);
   const doc=fileIcon(file),text=el('div',undefined,'jf-file-text');text.append(el('strong',file.name),el('small','จาก '+file.source+' · '+size(file.size)));text.title=file.at?'อัปโหลด '+date(file.at)+(file.by?' โดย '+file.by:''):file.name;
   const preview=button('',()=>openFile(f,file,true),'jf-icon-button');preview.append(icon('eye'));preview.title='เปิดดู '+file.name;preview.setAttribute('aria-label',preview.title);const dl=button('',()=>openFile(f,file,false),'jf-icon-button');dl.append(icon('download'));dl.title='ดาวน์โหลด '+file.name;dl.setAttribute('aria-label',dl.title);row.append(check,doc,text,preview,dl);list.append(row);
  }if(!shown.length)list.append(el('p',f.files.length?'ไม่พบเอกสารในหมวดนี้':'ยังไม่มีไฟล์อัปโหลดในงานนี้','jf-empty'));updateSelection();
 }
 function updateSelection(){chosen.disabled=!checked.size||busy;chosen.lastChild?.nodeType===3&&(chosen.lastChild.textContent='ดาวน์โหลดไฟล์ที่เลือก'+(checked.size?' ('+checked.size+')':''));}
 for(const [key,text] of Object.entries(phases)){const b=button(text,()=>{phase=key;tabs.querySelectorAll('button').forEach(n=>n.classList.toggle('selected',n.dataset.phase===phase));renderFiles();},'jf-chip');b.dataset.phase=key;b.classList.toggle('selected',phase===key);tabs.append(b);}
 localSearch.oninput=renderFiles;right.append(all,localSearch,caption,tabs,list,result,chosen);renderFiles();
}
function report(text){const p=right.querySelector('.jf-download-message');if(p)p.textContent=text;}
async function resolveFiles(folder,files){
 const user=GicAccounts.current()?.id;if(!user||user!==actor)throw Error('บัญชีเปลี่ยนแล้ว กรุณาเปิดแฟ้มใหม่');
 const latest=M.collect(await GicSigning.all()).find(f=>f.id===folder.id);if(GicAccounts.current()?.id!==user||!latest)throw Error('ไม่พบงานนี้ หรือสิทธิ์เข้าถึงเปลี่ยนแล้ว');
 return files.map(file=>{const current=latest.files.find(x=>x.id===file.id&&x.fingerprint===file.fingerprint);if(!current)throw Error('ไฟล์มีการเปลี่ยนแปลง กรุณากดโหลดใหม่');return current;});
}
function download(blob,name){const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=M.safeName(name);a.textContent='ดาวน์โหลด '+name;a.className='jf-ready-link';releaseDownload();downloadUrl=url;const area=right.querySelector('.jf-download-message');area?.replaceChildren(el('span','ไฟล์พร้อมแล้ว หากไม่เริ่มดาวน์โหลดให้กด: '),a);a.click();}
const previewDialog=el('dialog',undefined,'jf-preview-dialog');previewDialog.setAttribute('aria-label','ดูเอกสาร');document.body.append(previewDialog);previewDialog.addEventListener('close',()=>{previewDialog.replaceChildren();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;});
async function openFile(folder,file,preview){if(busy)return;const user=GicAccounts.current()?.id;busy=true;report('กำลังเปิดไฟล์…');try{const [current]=await resolveFiles(folder,[file]),blob=await GicCloud.fileBlob(current.ref);if(!(blob instanceof Blob)||!blob.size)throw Error('ไม่พบเนื้อหาไฟล์');if(user!==GicAccounts.current()?.id||selected!==folder.id)throw Error('กรุณาเปิดไฟล์จากแฟ้มที่เลือกอีกครั้ง');if(preview&&(/pdf/i.test(current.type)||current.type.startsWith('image/'))){previewUrl=URL.createObjectURL(blob);const bar=el('div',undefined,'jf-preview-bar');const close=button('ปิด',()=>previewDialog.close());close.dataset.uiClose='';bar.append(el('strong',current.name),close);const frame=el(current.type.startsWith('image/')?'img':'iframe');frame.src=previewUrl;frame.title=current.name;if(frame.tagName==='IMG')frame.alt=current.name;previewDialog.append(bar,frame);previewDialog.showModal();report('');}else download(blob,current.name);}catch(e){report('เปิดไฟล์ไม่สำเร็จ: '+e.message);}finally{busy=false;}}
async function downloadZip(folder,files){if(busy||!files.length)return;const user=GicAccounts.current()?.id;busy=true;right.querySelectorAll('.jf-primary,.jf-secondary').forEach(b=>b.disabled=true);report('กำลังรวบรวมเอกสาร…');try{const latest=await resolveFiles(folder,files);if(latest.reduce((n,f)=>n+f.size,0)>250*1024*1024)throw Error('ไฟล์รวมเกิน 250 MB กรุณาเลือกดาวน์โหลดเป็นชุดเล็กลง');const entries=[];let total=0;for(const [i,f] of latest.entries()){report('เตรียมไฟล์ '+(i+1)+' / '+latest.length);const blob=await GicCloud.fileBlob(f.ref);if(!(blob instanceof Blob)||!blob.size)throw Error('ไม่พบเนื้อหา '+f.name);total+=blob.size;if(total>250*1024*1024)throw Error('ไฟล์รวมเกิน 250 MB กรุณาเลือกไฟล์น้อยลง');entries.push({name:f.name,blob});}const archive=await M.zip(entries);if(user!==GicAccounts.current()?.id||selected!==folder.id)throw Error('กรุณาดาวน์โหลดจากแฟ้มที่เลือกอีกครั้ง');download(archive,'Job-'+folder.number+'.zip');}catch(e){report('ดาวน์โหลดไม่สำเร็จ: '+e.message);}finally{busy=false;const all=right.querySelector('.jf-primary'),chosen=right.querySelector('.jf-secondary');if(all)all.disabled=!folders.find(f=>f.id===selected)?.files.length;if(chosen)chosen.disabled=!checked.size;}}
async function refresh(){const current=++turn;message.textContent='กำลังโหลดแฟ้มเอกสาร…';retry.hidden=true;const user=GicAccounts.current()?.id;try{const rows=await GicSigning.all();if(current!==turn||user!==GicAccounts.current()?.id)return;actor=user;folders=M.collect(rows);const previous=year.value;year.replaceChildren(new Option('ทุกปี',''),...[...new Set(folders.map(f=>f.year))].sort().reverse().map(y=>new Option('ปี '+y,y)));if([...year.options].some(o=>o.value===previous))year.value=previous;checked.clear();render();message.textContent='';}catch(e){if(current!==turn)return;folders=[];selected=null;render();message.textContent='โหลดเอกสารไม่สำเร็จ: '+e.message;retry.hidden=false;}}
function resetAccess(){
 turn++;
 folders=[];selected=null;checked.clear();releaseDownload();
 grid.replaceChildren();right.replaceChildren();
 if(previewDialog.open)previewDialog.close();
 if(!root.hidden)refresh();
}
window.GicJobFiles={refresh};
window.addEventListener('gic-sign-change',()=>{if(!root.hidden&&!busy)refresh();});
window.addEventListener('gic-account-ready',resetAccess);
window.addEventListener('gic-permissions-change',resetAccess);
})();
