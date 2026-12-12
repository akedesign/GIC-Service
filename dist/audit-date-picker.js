(()=>{
 const sel='input[type="date"],input[type="month"][data-calendar-picker],.audit-schedule input[type="time"],.ap-schedule input[type="time"]:not([readonly])',bound=new Map();
 const months=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
 const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
 const today=()=>new Date(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())+'T12:00:00');
 const icon=type=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${type!=='time'?'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'}</svg>`;
 const dialog=document.createElement('dialog');dialog.className='gic-date-popover';dialog.setAttribute('aria-label','เลือกวันและเวลาตรวจประเมิน');document.body.append(dialog);
 let active,trigger,month,view='days';
 function sync(){for(const [input,button] of bound){if(!input.isConnected){bound.delete(input);continue;}const value=input.value;const label=input.type==='month'?(value?months[Number(value.slice(-2))-1]+' '+(Number(value.slice(0,-3))+543):'เลือกเดือน'):button.classList.contains('ap-time-trigger')?value:value?(input.type==='date'?new Date(value+'T12:00:00').toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'}):value+' น.'):(input.type==='date'?'เลือกวันที่':'เลือกเวลา');const span=button.querySelector('span');if(span.textContent!==label)span.textContent=label;if(input.hasAttribute('data-calendar-picker'))button.setAttribute('aria-label',(input.getAttribute('aria-label')||(input.type==='month'?'เลือกเดือน':'เลือกวันที่'))+' '+label);button.disabled=input.disabled;}}
 function close(){dialog.close();trigger?.setAttribute('aria-expanded','false');trigger?.focus();}
 function outsideRange(value){return Boolean(value&&((active.min&&value<active.min)||(active.max&&value>active.max)));}
 function choose(value){if(outsideRange(value))return;active.value=value;active.dispatchEvent(new Event('input',{bubbles:true}));active.dispatchEvent(new Event('change',{bubbles:true}));sync();close();}
 function btn(text,fn,cls=''){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls;b.onclick=fn;return b;}
 function render(){dialog.replaceChildren();const head=document.createElement('div');head.className='gdp-head';const day=active.closest('[data-ap-date]')?.dataset.apDate;const timeTitle=day?new Date(day+'T12:00:00').toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'long'}):'เลือกเวลา';const title=active.type==='month'?document.createElement('strong'):btn(active.type==='time'?timeTitle:`${months[month.getMonth()]} ${month.getFullYear()+543}`,()=>{if(active.type==='date'){view=view==='months'?'days':'months';render();}}, 'gdp-title');if(active.type==='month'){title.className='gdp-title';title.textContent='พ.ศ. '+(month.getFullYear()+543);}head.append(title,btn('×',close,'gdp-close'));head.lastChild.dataset.uiClose='';head.lastChild.setAttribute('aria-label','ปิด');dialog.append(head);
 if(active.type==='time'){
 const grid=document.createElement('div');grid.className='gdp-times';for(let m=0;m<1440;m+=30){const value=pad(Math.floor(m/60))+':'+pad(m%60);grid.append(btn(value,()=>choose(value),active.value===value?'selected':''));}dialog.append(grid);
 const custom=document.createElement('div');custom.className='gdp-custom';const label=document.createElement('label');label.textContent='ระบุเวลาเอง';const input=document.createElement('input');input.type='time';input.value=active.value;input.setAttribute('aria-label','ระบุเวลาเอง');label.append(input);custom.append(label,btn('ใช้เวลานี้',()=>{if(input.value)choose(input.value);}));dialog.append(custom);
 }else{
 const nav=document.createElement('div');nav.className='gdp-nav';const prev=btn('‹',()=>{month.setMonth(month.getMonth()-(view==='months'?12:1));render();});prev.setAttribute('aria-label','ก่อนหน้า');const next=btn('›',()=>{month.setMonth(month.getMonth()+(view==='months'?12:1));render();});next.setAttribute('aria-label','ถัดไป');if(active.type==='month'){
 prev.setAttribute('aria-label','ปีก่อนหน้า');next.setAttribute('aria-label','ปีถัดไป');
 nav.append(prev,btn('เดือนนี้',()=>choose(iso(today()).slice(0,7))),next);
 }else nav.append(prev,btn('วันนี้',()=>{if(active.hasAttribute('data-calendar-picker')){choose(iso(today()));return;}month=today();month.setDate(1);view='days';render();}),next);dialog.append(nav);
 const grid=document.createElement('div');grid.className=view==='months'?'gdp-months':'gdp-days';
 if(active.type==='month'){
 months.forEach((name,index)=>{
  const value=month.getFullYear()+'-'+pad(index+1),selected=value===active.value;
  const option=btn(name,()=>choose(value),selected?'selected':'');
  option.setAttribute('aria-pressed',String(selected));grid.append(option);
 });
 }else if(view==='months')months.forEach((m,i)=>grid.append(btn(m,()=>{month.setMonth(i);view='days';render();},i===month.getMonth()?'selected':'')));
 else{['จ','อ','พ','พฤ','ศ','ส','อา'].forEach(d=>{const e=document.createElement('small');e.textContent=d;grid.append(e);});const first=new Date(month.getFullYear(),month.getMonth(),1),offset=(first.getDay()+6)%7;for(let i=0;i<42;i++){const d=new Date(month.getFullYear(),month.getMonth(),i-offset+1),value=iso(d),b=btn(String(d.getDate()),()=>choose(value),[d.getMonth()!==month.getMonth()?'muted':'',value===active.value?'selected':'',value===iso(today())?'today':''].join(' '));b.disabled=outsideRange(value);b.setAttribute('aria-label',d.toLocaleDateString('th-TH',{dateStyle:'full'}));b.setAttribute('aria-pressed',String(value===active.value));grid.append(b);}}
 dialog.append(grid);}
 const foot=document.createElement('div');foot.className='gdp-foot';foot.append(btn('ล้างค่า',()=>choose('')),document.createTextNode('เวลาไทย · UTC+7'));dialog.append(foot);
 }
 function open(input,button){if(input.disabled||input.readOnly)return;active=input;trigger=button;dialog.dataset.pickerType=input.type;dialog.classList.toggle('team-date-picker',input.type==='date'&&input.hasAttribute('data-calendar-picker'));
 dialog.setAttribute('aria-label',input.type==='month'?'เลือกเดือนสถิติรายเดือน':input.getAttribute('aria-label')||'เลือกวันและเวลาตรวจประเมิน');
 month=input.type==='month'&&input.value?new Date(input.value+'-01T12:00:00'):input.type==='date'&&input.value?new Date(input.value+'T12:00:00'):today();month.setDate(1);view=input.type==='month'?'months':'days';render();button.setAttribute('aria-expanded','true');dialog.showModal();const grid=dialog.querySelector('.gdp-times');if(grid){const value=active.value||'08:00';const index=Math.floor((+value.slice(0,2)*60+(+value.slice(3)))/30);grid.scrollTop=Math.floor(index/3)*44;}const r=button.getBoundingClientRect(),w=dialog.offsetWidth,h=dialog.offsetHeight;dialog.style.left=Math.max(12,Math.min(r.left,innerWidth-w-12))+'px';dialog.style.top=Math.max(12,Math.min(r.bottom+8,innerHeight-h-12))+'px';}
 function enhance(){document.querySelectorAll(sel).forEach(input=>{if(bound.has(input))return;
 // Date fields default to the shared Thai calendar, including forms added after page load.
 const formDate=input.type==='date'&&!input.closest('.audit-schedule,.tp-period');
 if(formDate)input.dataset.calendarPicker='';
 const button=document.createElement('button');button.type='button';button.className='gic-date-trigger'+(input.matches('[data-ap-cell]')?' ap-time-trigger':'');if(formDate)button.classList.add('gic-form-date');button.innerHTML=button.classList.contains('ap-time-trigger')?'<span></span>':icon(input.type)+'<span></span><b aria-hidden="true">⌄</b>';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');const label=document.querySelector(`label[for="${input.id}"]`);button.setAttribute('aria-label',label?.textContent||input.getAttribute('aria-label')||'เลือกวันเวลา');input.classList.add('gic-date-native');input.tabIndex=-1;input.after(button);button.onclick=()=>open(input,button);input.addEventListener('invalid',()=>button.focus());bound.set(input,button);});sync();}
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});dialog.addEventListener('cancel',()=>trigger?.setAttribute('aria-expanded','false'));
 new MutationObserver(enhance).observe(document.body,{childList:true,subtree:true});document.addEventListener('input',sync);document.addEventListener('change',()=>queueMicrotask(sync));enhance();
})();
