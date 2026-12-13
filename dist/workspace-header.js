function matchHeaderClients(rows,query){const normalize=value=>String(value||'').normalize('NFKC').trim().toLocaleLowerCase();const q=normalize(query);return q?rows.filter(row=>[row.id,row.company].some(value=>normalize(value).includes(q))):[];}
if(typeof module!=='undefined'&&module.exports)module.exports={matchHeaderClients};
if(typeof document!=='undefined')(()=>{
 const $=id=>document.getElementById(id), input=$('header-search'), results=$('header-search-results');
 function clock(){const now=new Date();$('header-time').textContent=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}).format(now);$('header-time').dateTime=now.toISOString();}clock();setInterval(clock,1000*30);
 const bell=$('header-notifications'), theme=$('header-theme');
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 function playIcon(button){
  if(!reducedMotion.matches)button.classList.add('header-icon-playing');
 }
 for(const button of [theme,bell]){
  button.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')playIcon(button);});
  button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))playIcon(button);});
  button.addEventListener('click',()=>playIcon(button));
  button.addEventListener('animationend',event=>{
   if(event.animationName==='header-bell-clapper'||(event.animationName==='header-palette-dot'&&event.target.matches('circle:last-child'))){
    button.classList.remove('header-icon-playing');
   }
  });
 }
 reducedMotion.addEventListener('change',()=>{for(const button of [theme,bell])button.classList.remove('header-icon-playing');});
 let lastUnread=0;
 const count=$('notification-count');function syncCount(){const n=Number(count?.textContent)||0;if(n>lastUnread)playIcon(bell);lastUnread=n;$('header-notification-dot').hidden=!n;$('header-notification-dot').textContent=n>99?'99+':String(n);$('header-notification-dot').setAttribute('aria-hidden','true');$('header-notifications').setAttribute('aria-label',n?'แจ้งเตือน '+n+' ข้อความยังไม่ได้อ่าน':'แจ้งเตือน');}if(count)new MutationObserver(syncCount).observe(count,{childList:true,characterData:true,subtree:true,attributes:true});syncCount();
 let searchTurn=0;
 function close(){searchTurn++;results.hidden=true;input.setAttribute('aria-expanded','false');}
 async function search(){const turn=++searchTurn;
 results.replaceChildren();const q=input.value.trim().normalize('NFKC').toLocaleLowerCase();if(!q){close();return;}
 let auditJobs=[],auditFailed=false;try{auditJobs=GicAuditSearch.jobs(await GicSigning.all(),q);}catch{auditFailed=true;}if(turn!==searchTurn)return;
 function heading(text){const p=document.createElement('p');p.className='header-search-group';p.textContent=text;results.append(p);}
 let clients=[],failed=false;try{clients=matchHeaderClients(readClients(),q);}catch{failed=true;}
 if(clients.length){heading('ลูกค้า · '+clients.length+' ราย');for(const client of clients){const b=document.createElement('button');b.type='button';b.className='header-client-result';const name=document.createElement('strong'),id=document.createElement('small');name.textContent=client.company;id.textContent='Client ID: '+client.id;b.append(name,id);b.addEventListener('click',()=>{showPage('ทะเบียนลูกค้า');if($('clients-content').hidden)return;const filter=$('client-search');filter.value=client.id;filter.dispatchEvent(new Event('input',{bubbles:true}));close();input.value='';filter.scrollIntoView({block:'center',behavior:'smooth'});filter.focus({preventScroll:true});});results.append(b);}}
 if(auditJobs.length){heading('งานตรวจประเมิน · '+auditJobs.length+' งาน');for(const job of auditJobs){const b=document.createElement('button');b.type='button';b.className='header-client-result';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=job.number;detail.textContent=job.company+' · คำขอ '+job.requestId;b.append(title,detail);b.addEventListener('click',async()=>{if(job.status!=='confirmed'){detail.textContent=job.company+' · งานนี้ยังไม่ยืนยัน จึงยังไม่มี Audit Pack';return;}showPage('cert:audit-pack');if($('audit-pack-panel').hidden)return;close();input.value='';await window.openAuditPack(job.requestId,job.slot);});results.append(b);}}
 if(auditFailed){const p=document.createElement('p');p.textContent='ค้นหางานตรวจไม่สำเร็จ กรุณาลองใหม่';results.append(p);}
 if(failed){const p=document.createElement('p');p.setAttribute('role','status');p.textContent='ไม่สามารถอ่านข้อมูลลูกค้าได้ กรุณาลองใหม่';results.append(p);}
 const seen=new Set();const matches=[...document.querySelectorAll('aside .nav-item[data-page]')].filter(b=>{const key=b.dataset.page;if(seen.has(key)||b.classList.contains('permission-hidden'))return false;seen.add(key);return b.textContent.normalize('NFKC').toLocaleLowerCase().includes(q)||key.toLocaleLowerCase().includes(q);});
 if(matches.length)heading('เมนู');for(const item of matches){const b=document.createElement('button');b.type='button';b.textContent=item.querySelector('span')?.textContent||item.textContent;b.addEventListener('click',()=>{showPage(item.dataset.page);close();input.value='';input.focus();});results.append(b);}
 if(!matches.length&&!clients.length&&!auditJobs.length&&!failed&&!auditFailed){const p=document.createElement('p');p.textContent='ไม่พบลูกค้า งานตรวจ หรือเมนูที่ค้นหา';results.append(p);}results.hidden=false;input.setAttribute('aria-expanded','true');
 }
 input.addEventListener('input',search);input.addEventListener('focus',()=>{if(input.value)search();});input.addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&!results.hidden){e.preventDefault();results.querySelector('button')?.focus();}if(e.key==='Enter'&&!results.hidden){e.preventDefault();results.querySelector('button')?.click();}});
 document.addEventListener('click',e=>{if(!e.target.closest('.header-search'))close();});results.addEventListener('keydown',e=>{const list=[...results.querySelectorAll('button')],i=list.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus();}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!results.hidden){close();input.focus();}});
})();
