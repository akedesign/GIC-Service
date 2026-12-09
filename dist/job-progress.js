(()=>{
'use strict';
const {derive,stages}=typeof module!=='undefined'?require('./job-lifecycle.js'):window.GicJobLifecycle;
function collect(records,allowed=()=>true){return records.filter(r=>r.kind!=='impartiality-meeting').flatMap(r=>Object.entries(r.auditJobs||{}).filter(([,j])=>j&&j.status!=='cancelled'&&allowed(r,j)).map(([s,j])=>derive(r,j,s))).sort((a,b)=>(Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0));}
function paginate(items,requestedPage=1){
 const pages=Math.max(1,Math.ceil(items.length/10)),page=Math.min(pages,Math.max(1,Math.trunc(Number(requestedPage))||1)),offset=(page-1)*10;
 return {items:items.slice(offset,offset+10),page,pages,total:items.length,start:items.length?offset+1:0,end:Math.min(offset+10,items.length)};
}
const api={derive,collect,stages,paginate};if(typeof module!=='undefined')module.exports=api;if(typeof window==='undefined')return;window.GicJobProgress=api;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
let rows=[],version=0,currentPage=1;
const root=document.getElementById('job-progress-content');
root.innerHTML='<div class="jp-heading"><div><p class="overline">JOB PROGRESS</p><h2>ติดตามความคืบหน้างาน</h2><p>ขั้นตอนปัจจุบัน • หัวหน้าทีมตรวจ • อัปเดตจากข้อมูลที่บันทึกจริง</p></div></div><div class="jp-summary" id="jp-summary"></div><div class="jp-filters"><label>ค้นหางาน<input id="jp-search" type="search" placeholder="เลข Job / บริษัท / เลขคำขอ"></label><div class="jp-select-field"><span>ขั้นตอน</span><select id="jp-stage" aria-label="ขั้นตอน"><option value="">ทุกขั้นตอน</option></select></div><div class="jp-select-field"><span>หัวหน้าทีมตรวจ</span><select id="jp-owner" aria-label="หัวหน้าทีมตรวจ"><option value="">ทุกคน</option></select></div><label class="jp-check"><input id="jp-attention" type="checkbox">เฉพาะงานที่ต้องติดตาม</label></div><div id="jp-stages" class="jp-stages"></div><p id="jp-message" role="status" aria-live="polite"></p><div class="jp-scroll"><table class="jp-table"><thead><tr><th>เลข Job / บริษัท</th><th>ความคืบหน้า</th><th>สถานะปัจจุบัน</th><th><span class="jp-owner-label">หัวหน้าทีมตรวจ</span></th><th>อัปเดตล่าสุด</th><th>รายละเอียด</th></tr></thead><tbody id="jp-rows"></tbody></table></div><div id="jp-pagination" class="jp-pagination"><p id="jp-page-summary" role="status" aria-live="polite"></p><nav id="jp-page-buttons" aria-label="หน้าตารางติดตามความคืบหน้างาน"></nav></div><div class="jp-legend">● ผ่านขั้นตอนแล้ว　 <span>● ขั้นตอนปัจจุบัน</span>　 <b>● ต้องแก้ไข</b>　 ○ ยังไม่ถึงขั้นตอน</div><p class="jp-note">สถานะอ้างอิงการบันทึกและส่งงาน ไม่ใช้วันนัดตรวจแทนการเสร็จงาน • ขั้นออกใบรับรองและจัดส่งจะแสดงเมื่อมีข้อมูลยืนยันในระบบ</p>';
const stageIcons = [
 'edit_note', 'assignment_ind', 'event_available', 'manage_search',
 'gpp_maybe', 'insert_chart', 'workspace_premium', 'local_shipping'
];
function stageIcon(index) {
 const ns = 'http://www.w3.org/2000/svg';
 const svg = document.createElementNS(ns, 'svg');
 svg.setAttribute('viewBox', '0 0 24 24');
 svg.setAttribute('aria-hidden', 'true');
 const use = document.createElementNS(ns, 'use');
 use.setAttribute('href', 'vendor/job-stage-symbols.svg#' + stageIcons[index]);
 svg.append(use);
 return svg;
}
const $=id=>document.getElementById(id);stages.forEach((s,i)=>{$('jp-stage').add(new Option(s,String(i)));const key=el('span');key.append(stageIcon(i),document.createTextNode(s));$('jp-stages').append(key);});
const stamp=v=>v&&Number.isFinite(Date.parse(v))?new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(v)):'—';
function bindJobLink(button,row){
 const p=window.GicPermissions,candidates=[row.entry,'cert:audit-pack','status:in-progress','status:audit-report'];
 const entry=candidates.find(e=>!p||p.can(p.moduleForPage(e),'view',row.record,row.job));
 button.disabled=row.job.status==='confirmed'?!entry:!!p&&!p.can('jobs','view',row.record,row.job);
 button.title=button.disabled?'ไม่มีสิทธิ์เปิดงานนี้':'เปิด Job '+row.number;
 button.onclick=async()=>{if(button.disabled)return;try{
  if(row.job.status!=='confirmed'){await window.openAuditJob(row.record.id,row.slot);return;}
  if(entry==='status:delivery'){showPage(entry);return;}
  window.auditPackEntry=entry;await window.openAuditPack(row.record.id,row.slot,row.tab);
 }catch(error){$('jp-message').textContent='เปิดงานไม่สำเร็จ: '+error.message;}};
}
const summaryIcons=[`<rect x="30" y="30" width="85" height="105" rx="12"/><path d="M48 57h48M48 77h48M48 97h26"/><path d="M44 17h65a12 12 0 0 1 12 12v83"/><circle cx="112" cy="111" r="24" fill="#bf9743" stroke="white"/><path d="M101 111l8 8 14-16" stroke="white"/>`, `<circle cx="79" cy="80" r="48"/><path d="M79 47v34l22 14" stroke="#bf9743"/><path d="M116 27l15 4-3-16M129 30a62 62 0 0 0-87-2" stroke="#bf9743"/><path d="M43 132l-15-4 3 16M29 129a62 62 0 0 0 87 2"/>`, `<rect x="32" y="24" width="83" height="112" rx="12"/><path d="M52 47h43M52 66h31M52 85h20"/><circle cx="113" cy="109" r="27" fill="#ec8175" stroke="white"/><path d="M113 94v18M113 123v1" stroke="white" stroke-width="6"/>`, `<rect x="25" y="26" width="106" height="86" rx="12"/><path d="M45 47h64M45 64h42"/><circle cx="96" cy="96" r="23" fill="#bf9743" stroke="white"/><path d="m83 115-5 28 18-9 18 9-5-28" stroke="#bf9743"/><path d="m86 96 7 7 13-15" stroke="white"/>`];
function summaryCard(label,value,index){const card=el('div',undefined,'jp-summary-card');const count=el('div',undefined,'jp-summary-count');count.append(el('strong',String(value)),el('small','งาน'));const art=document.createElementNS('http://www.w3.org/2000/svg','svg');art.setAttribute('viewBox','0 0 160 150');art.setAttribute('aria-hidden','true');art.setAttribute('class','jp-summary-art');art.innerHTML=summaryIcons[index];card.append(el('span',label),count,art);return card;}
function ownerAvatar(name,contacts){
 const normalize=value=>(window.GicAuditPeople?.fullName(value)||String(value||'')).normalize('NFC').replace(/\s+/g,' ').trim();
 const person=contacts.find(p=>normalize(p.name)===normalize(name));
 const wrap=el('span',undefined,'jp-owner-avatar');wrap.setAttribute('aria-hidden','true');
 const fallback=()=>{const image=el('img');image.src='assets/auditor-default.jpg';image.alt='';image.width=image.height=38;wrap.replaceChildren(image);};
 if(person?.avatar){const image=el('img');image.src=person.avatar;image.alt='';image.width=image.height=38;image.loading='lazy';image.onerror=fallback;wrap.append(image);}else fallback();return wrap;
}
// Presentation only: retain the workflow status, filters and routing.
function statusBadge(row){
 const kind=row.tone==='rejected'?'rejected':row.tone==='attention'?'attention':(row.tone==='completed'||row.label.includes('ไม่พบข้อบกพร่อง'))?'approved':row.label.includes('รอพิจารณา')?'review':row.label.includes('อยู่ระหว่าง')?'active':'pending';
 const shapes={
 pending:'<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 6v6l3 3" stroke="var(--jp-icon-cutout)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
 review:'<path d="M10.2 3.7a2 2 0 0 1 3.6 0l8 14.5a2 2 0 0 1-1.8 3H4a2 2 0 0 1-1.8-3Z" fill="currentColor"/><path d="M12 11v5m0-9v.1" stroke="var(--jp-icon-cutout)" stroke-width="2.2" stroke-linecap="round"/>',
 active:'<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 5a7 7 0 1 1-6 10.5L12 12Z" fill="currentColor"/>',
 attention:'<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 6v7m0 4v.1" stroke="var(--jp-icon-cutout)" stroke-width="2.2" stroke-linecap="round"/>',
 rejected:'<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m8 8 8 8m0-8-8 8" stroke="var(--jp-icon-cutout)" stroke-width="2.2" stroke-linecap="round"/>',
 approved:'<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7 12 3 3 7-7" stroke="var(--jp-icon-cutout)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
 };
 const badge=el('span',undefined,'jp-badge '+row.tone+' jp-status-'+kind),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.innerHTML=shapes[kind];badge.append(svg,el('span',row.label));return badge;
}
function paintPagination(result){
 currentPage=result.page;
 $('jp-page-summary').textContent='หน้า '+result.page+' จาก '+result.pages+' • หน้าละ 10 งาน';
 const nav=$('jp-page-buttons');nav.replaceChildren();
 const add=(label,target,disabled=false,current=false)=>{const button=el('button',String(label));button.type='button';button.disabled=disabled;button.setAttribute('aria-label',typeof label==='number'?'หน้า '+label:label);if(current)button.setAttribute('aria-current','page');button.onclick=()=>{currentPage=target;paint();nav.querySelector('[aria-current="page"]')?.focus();};nav.append(button);};
 add('ก่อนหน้า',result.page-1,result.page===1);
 const first=Math.max(1,Math.min(result.page-2,result.pages-4));for(let page=first;page<=Math.min(result.pages,first+4);page++)add(page,page,false,page===result.page);
 add('ถัดไป',result.page+1,result.page===result.pages);
}
function paint(){const query=$('jp-search').value.trim().toLowerCase(),stage=$('jp-stage').value,owner=$('jp-owner').value,attention=$('jp-attention').checked;const filtered=rows.filter(r=>(!query||[r.number,r.company,r.record.id].join(' ').toLowerCase().includes(query))&&(stage===''||r.stage===Number(stage))&&(!owner||r.owner===owner)&&(!attention||['attention','rejected'].includes(r.tone)));$('jp-summary').replaceChildren();[['งานทั้งหมด',rows.length],['กำลังดำเนินการ',rows.filter(r=>r.tone==='waiting').length],['ต้องติดตาม',rows.filter(r=>['attention','rejected'].includes(r.tone)).length],['รอออกใบรับรอง',rows.filter(r=>r.stage===6).length]].forEach(([label,value],index)=>{$('jp-summary').append(summaryCard(label,value,index));});const contacts=window.GicAccounts?.auditContacts?.()||[];const result=paginate(filtered,currentPage);paintPagination(result);const body=$('jp-rows');body.replaceChildren();for(const row of result.items){const tr=el('tr');tr.dataset.tone=row.tone;const company=el('td'),number=el('button',row.number,'jp-number');number.type='button';bindJobLink(number,row);company.append(number,el('div',row.company),el('small','คำขอ '+row.record.id));const progress=el('td'),line=el('div',undefined,'jp-progress');line.setAttribute('aria-label','ขั้นตอน '+stages[row.stage]);stages.forEach((s,i)=>{const dot=el('span');dot.append(stageIcon(i));dot.className=i<row.stage?'done':i===row.stage?'current '+row.tone:'';dot.title=s+(i<row.stage?' • ผ่านแล้ว':i===row.stage?' • '+row.label:' • ยังไม่ถึงขั้นตอน');dot.setAttribute('role','img');dot.setAttribute('aria-label',dot.title);line.append(dot);});progress.append(line);const state=el('td');state.append(statusBadge(row));const action=el('td'),button=el('button','ดูรายละเอียด','jp-details-button');button.type='button';bindJobLink(button,row);action.append(button);const ownerCell=el('td');const ownerLabel=el('span',undefined,'jp-owner-label jp-owner-person');ownerLabel.append(ownerAvatar(row.owner,contacts),el('span',row.owner));ownerCell.append(ownerLabel);tr.append(company,progress,state,ownerCell,el('td',stamp(row.updatedAt)),action);body.append(tr);}if(!filtered.length){const tr=el('tr'),td=el('td',rows.length?'ไม่พบงานตรงกับตัวกรอง':'ยังไม่มี Audit Job ที่คุณมีสิทธิ์ดู');td.colSpan=6;tr.append(td);body.append(tr);} $('jp-message').textContent='แสดง '+result.start+'–'+result.end+' จาก '+filtered.length+' งาน'+(filtered.length!==rows.length?' (ทั้งหมด '+rows.length+' งาน)':'');}
api.refresh=async()=>{if(root.hidden)return;const turn=++version;$('jp-message').textContent='กำลังโหลดงาน…';try{const all=await GicSigning.all();if(turn!==version||root.hidden)return;rows=collect(all,(r,j)=>!window.GicPermissions||GicPermissions.can('progress','view',r,j));const owner=$('jp-owner').value;$('jp-owner').replaceChildren(new Option('ทุกคน',''));[...new Set(rows.map(r=>r.owner))].sort((a,b)=>a.localeCompare(b,'th')).forEach(n=>$('jp-owner').add(new Option(n,n)));$('jp-owner').value=[...$('jp-owner').options].some(o=>o.value===owner)?owner:'';paint();}catch(error){rows=[];paint();$('jp-message').textContent='โหลดข้อมูลไม่สำเร็จ: '+error.message;}};
['jp-search','jp-stage','jp-owner','jp-attention'].forEach(id=>$(id).addEventListener(id==='jp-search'?'input':'change',()=>{currentPage=1;paint();}));window.addEventListener('storage',e=>{if(e.key==='gic-service.users.v1')api.refresh();});['gic-sign-change','gic-permissions-change','focus'].forEach(e=>window.addEventListener(e,api.refresh));
})();
