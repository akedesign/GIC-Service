(()=>{
const controls=new Map();let active=null,sequence=0,search='',searchTimer;
const PERSON_DEFAULT='assets/auditor-default.jpg';let avatarContacts=[],avatarContactsAt=0;
function personAvatar(select,value){
 if(!select.hasAttribute('data-audit-role')||!value)return '';
 const now=Date.now();if(now-avatarContactsAt>1000){avatarContacts=window.GicAccounts?.auditContacts?.()||[];avatarContactsAt=now;}
 const norm=name=>(window.GicAuditPeople?.fullName(name)||String(name||'')).normalize('NFC').replace(/\s+/g,' ').trim();
 return avatarContacts.find(person=>norm(person.name)===norm(value))?.avatar||PERSON_DEFAULT;
}
function syncPersonAvatar(host,source){
 let image=host.querySelector('img.gic-person-avatar');if(!source){image?.remove();return;}
 if(!image){image=document.createElement('img');image.className='gic-person-avatar';image.alt='';image.setAttribute('aria-hidden','true');image.width=32;image.height=32;image.decoding='async';host.prepend(image);}
 if(image.dataset.avatarSource!==source){image.dataset.avatarSource=source;image.onerror=()=>{image.onerror=null;image.src=PERSON_DEFAULT;};image.src=source;}
}
function close(focus=false){if(!active)return;const previous=active,{button,popup}=previous;popup.remove();button.setAttribute('aria-expanded','false');button.removeAttribute('aria-activedescendant');button.closest('.gic-select').classList.remove('is-open');active=null;if(previous.inlineSearch)sync(previous);if(focus){button.focus();if(previous.inlineSearch)button.select();}}
function position(){if(!active)return;const {button,popup}=active,r=button.getBoundingClientRect();if(!button.getClientRects().length){close();return;}const width=Math.min(popup.classList.contains('tp-status-options')?Math.max(128,r.width):r.width,innerWidth-24);popup.style.width=width+'px';popup.style.left=Math.max(12,Math.min(r.left,innerWidth-width-12))+'px';const below=innerHeight-r.bottom-16,above=r.top-16,up=below<180&&above>below;const height=Math.min(300,Math.max(90,up?above:below));popup.style.maxHeight=height+'px';popup.style.top=(up?Math.max(8,r.top-Math.min(popup.scrollHeight,height)-8):r.bottom+8)+'px';}
function sync(c){const {select,button,text}=c;const label=select.selectedOptions[0]?.textContent||'เลือกตัวเลือก';if(c.inlineSearch){const value=select.value?label:'';if(active?.select!==select&&button.value!==value)button.value=value;}else if(text.textContent!==label)text.textContent=label;if(select.hasAttribute('data-audit-role'))syncPersonAvatar(button,personAvatar(select,select.value));button.disabled=select.disabled;button.setAttribute('aria-required',String(select.required));if(active?.select===select&&(select.disabled||!button.getClientRects().length))close();}
function highlight(index){if(!active)return;const {items,button}=active;if(!items[index]||items[index].disabled)return;active.index=index;items.forEach((b,i)=>b.classList.toggle('is-highlighted',i===index));button.setAttribute('aria-activedescendant',items[index].id);items[index].scrollIntoView({block:'nearest'});}
function choose(index){if(!active||index<0||!active.items[index]||active.items[index].hidden)return;const c=active;if(c.select.options[index]?.disabled)return;c.select.selectedIndex=index;close(true);c.select.dispatchEvent(new Event('input',{bubbles:true}));c.select.dispatchEvent(new Event('change',{bubbles:true}));sync(c);}
function open(c){if(c.select.disabled)return;if(active?.select===c.select){close(true);return;}close();sync(c);const popup=document.createElement('div');popup.className='gic-select-popup';if(c.select.closest('#tp-roster'))popup.classList.add('tp-status-options');if(c.select.id==='jf-year')popup.classList.add('jf-year-options');if(c.select.dataset.workflowTone)popup.classList.add('workflow-status-options');popup.id=c.popupId;popup.setAttribute('role','listbox');popup.setAttribute('aria-label',c.button.getAttribute('aria-label'));const items=[...c.select.options].map((option,i)=>{const b=document.createElement('div');b.id=c.popupId+'-'+i;b.className='gic-select-option';
if(c.select.dataset.workflowTone)b.dataset.workflowTone=option.value==='cancelled'?'cancelled':c.select.dataset.workflowTone;
if(c.select.id==='saved-request-select'&&option.value==='__search__'){b.classList.add('gic-select-search-action');popup.classList.add('gic-request-options');}b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===c.select.selectedIndex));b.textContent=option.textContent;if(c.select.hasAttribute('data-audit-role')&&option.value){b.classList.add('gic-person-option');const label=document.createElement('span');label.className='gic-person-name';label.textContent=option.textContent;b.replaceChildren(label);syncPersonAvatar(b,personAvatar(c.select,option.value));}b.disabled=option.disabled||option.parentElement.disabled;b.setAttribute('aria-disabled',String(!!b.disabled));b.onpointerdown=e=>e.preventDefault();b.onclick=()=>{if(!b.disabled)choose(i);};b.onpointermove=()=>{if(active&&!b.disabled)highlight(i);};popup.append(b);return b;});(c.button.closest('dialog[open]')||document.body).append(popup);active={...c,popup,items,index:c.select.selectedIndex};c.button.setAttribute('aria-expanded','true');c.button.closest('.gic-select').classList.add('is-open');position();highlight(c.select.selectedIndex>=0?c.select.selectedIndex:0);if(c.select.id==='saved-request-select')popup.scrollTop=0;if(isSearchable(c.select))addDropdownSearch();}
function isSearchable(select){return ['client-province','edit-province','audit-record-picker'].includes(select.id);}
function addDropdownSearch(){
 const c=active,{popup,items,button}=c;const audit=c.select.id==='audit-record-picker',label=audit?'ค้นหาคำขอ':'ค้นหาจังหวัด';
 popup.classList.add('gic-province-popup');popup.setAttribute('role','group');
 const searchBox=document.createElement('div');searchBox.className='gic-province-search';
 const input=document.createElement('input');input.type='search';input.placeholder=audit?'พิมพ์เลขคำขอ / ชื่อบริษัท / เลข Job':'พิมพ์ค้นหาจังหวัด';input.autocomplete='off';input.setAttribute('aria-label',label);input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','true');
 const list=document.createElement('div');list.id=c.popupId+'-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',audit?'คำขอสำหรับ Audit Job':'จังหวัด');input.setAttribute('aria-controls',list.id);
 items.forEach(item=>list.append(item));
 const empty=document.createElement('div');empty.className='gic-province-empty';empty.setAttribute('role','status');empty.textContent=audit?'ไม่พบคำขอที่ค้นหา':'ไม่พบจังหวัดที่ค้นหา';empty.hidden=true;
 searchBox.append(input);popup.replaceChildren(searchBox,list,empty);c.searchInput=input;
 const visible=()=>items.map((b,i)=>!b.hidden&&!b.disabled?i:-1).filter(i=>i>=0);
 const selectHighlight=i=>{highlight(i);if(items[i])input.setAttribute('aria-activedescendant',items[i].id);else input.removeAttribute('aria-activedescendant');};
 input.oninput=()=>{const value=input.value.normalize('NFC').trim().toLocaleLowerCase();items.forEach((item,i)=>{item.hidden=!c.select.options[i].value||(value&&!item.textContent.normalize('NFC').toLocaleLowerCase().includes(value));item.classList.remove('is-highlighted');});const matches=visible();empty.hidden=matches.length>0;c.index=-1;button.removeAttribute('aria-activedescendant');input.removeAttribute('aria-activedescendant');if(matches.length)selectHighlight(matches[0]);popup.scrollTop=0;position();};
 input.onkeydown=e=>{if(e.isComposing)return;if(e.key==='Escape'){e.preventDefault();close(true);}else if(e.key==='Tab'){close();}else if(e.key==='Enter'){e.preventDefault();choose(c.index);}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const matches=visible();if(!matches.length)return;const index=matches.indexOf(c.index);selectHighlight(matches[Math.max(0,Math.min(matches.length-1,index+(e.key==='ArrowDown'?1:-1)))]);}};
 input.oninput();input.focus({preventScroll:true});
}
function standardSearchKey(value){
 return value.normalize('NFKC').toLowerCase().replace(/[๐-๙]/g,ch=>String(ch.charCodeAt(0)-3664)).replace(/[\s./_–—-]+/g,'');
}
function wireStandardSearch(c){
 const input=c.button;
 function filter(query){
  const list=active,needle=standardSearchKey(query);
  if(!list||list.select!==c.select)return;
  if(!list.empty){
   list.empty=document.createElement('div');
   list.empty.className='gic-province-empty';
   list.empty.setAttribute('role','status');
   list.empty.textContent='ไม่พบมาตรฐานที่ตรงกับคำค้น';
   list.popup.append(list.empty);
  }
  const matches=[];
  list.items.forEach((item,i)=>{
   const option=c.select.options[i];
   item.hidden=!option.value||!standardSearchKey(option.textContent).includes(needle);
   item.classList.remove('is-highlighted');
   if(!item.hidden&&!item.disabled)matches.push(i);
  });
  list.empty.hidden=matches.length>0;
  list.index=-1;
  input.removeAttribute('aria-activedescendant');
  const selected=c.select.selectedIndex;
  highlight(!needle&&matches.includes(selected)?selected:matches[0]);
  position();
 }
 function begin(query){
  if(active?.select!==c.select)open(c);
  input.value=query;
  filter(query);
 }
 input.onclick=()=>{if(active?.select!==c.select)begin('');};
 input.onfocus=()=>input.select();
 input.oninput=e=>{e.stopPropagation();begin(input.value);};
 input.onblur=()=>{if(active?.select===c.select)close();};
 input.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'&&active?.select===c.select){e.preventDefault();close();input.select();return;}
  if(e.key==='Tab'){if(active?.select===c.select)close();return;}
  if(!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
  e.preventDefault();
  if(active?.select!==c.select){begin('');return;}
  if(e.key==='Enter'){choose(active.index);return;}
  const matches=active.items.map((item,i)=>!item.hidden&&!item.disabled?i:-1).filter(i=>i>=0);
  const next=matches.indexOf(active.index)+(e.key==='ArrowDown'?1:-1);
  highlight(matches[Math.max(0,Math.min(matches.length-1,next))]);
 };
}
function enhance(select){if(controls.has(select)||select.hasAttribute('data-native-select')||select.multiple||select.size>1)return;const wrapper=document.createElement('div');wrapper.className='gic-select'+(select.hasAttribute('data-audit-role')?' gic-person-select':'');if(select.dataset.workflowTone)wrapper.dataset.workflowTone=select.dataset.workflowTone;if(select.style.maxWidth)wrapper.style.maxWidth=select.style.maxWidth;const inlineSearch=select.dataset.requestField==='req-standard'||select.id==='req-standard';
const button=document.createElement(inlineSearch?'input':'button');button.type=inlineSearch?'text':'button';button.className='gic-select-button';
if(inlineSearch){wrapper.classList.add('gic-standard-select');button.autocomplete='off';button.spellcheck=false;button.placeholder='พิมพ์ชื่อหรือรหัสมาตรฐาน';button.setAttribute('aria-autocomplete','list');}
button.setAttribute('role','combobox');button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');const popupId='gic-options-'+(++sequence);button.setAttribute('aria-controls',popupId);button.setAttribute('aria-label',select.getAttribute('aria-label')||[...select.labels].map(l=>l.textContent.trim()).join(' ')||'เลือกตัวเลือก');if(select.getAttribute('aria-describedby'))button.setAttribute('aria-describedby',select.getAttribute('aria-describedby'));const text=document.createElement('span');text.className='gic-select-value';const arrow=document.createElement('span');arrow.className='gic-select-chevron';arrow.setAttribute('aria-hidden','true');select.before(wrapper);wrapper.append(select,button);if(inlineSearch){wrapper.append(arrow);button.setAttribute('aria-label','มาตรฐาน');}else button.append(text,arrow);select.classList.add('gic-native-select');select.setAttribute('aria-hidden','true');select.tabIndex=-1;const c={select,button,text,popupId,inlineSearch};controls.set(select,c);
if(select.id==='edit-user-role'||select.dataset.field==='audit-travel'){
 // Keep the original select for saving, but never activate its native picker via the label.
 select.inert=true;
 for(const label of select.labels)label.addEventListener('click',event=>{
  event.preventDefault();
  button.focus();
 });
}
button.onclick=()=>open(c);select.addEventListener('focus',()=>button.focus());select.addEventListener('invalid',e=>{e.preventDefault();button.setAttribute('aria-invalid','true');button.focus();});select.addEventListener('change',()=>{button.removeAttribute('aria-invalid');sync(c);});if(inlineSearch){wireStandardSearch(c);sync(c);return;}button.onkeydown=e=>{if(isSearchable(select)&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&e.key!==' '){e.preventDefault();if(active?.select!==select)open(c);const field=active?.searchInput;if(field){field.value+=e.key;field.dispatchEvent(new Event('input'));}return;}if(['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape','Tab'].includes(e.key)){if(e.key==='Tab'){close();return;}e.preventDefault();if(e.key==='Escape'){close(true);return;}if(!active||active.select!==select){open(c);if(e.key==='Enter'||e.key===' ')return;}else if(e.key==='Enter'||e.key===' '){choose(active.index);return;}const valid=active.items.map((b,i)=>!b.disabled?i:-1).filter(i=>i>=0);let n=valid.indexOf(active.index);if(e.key==='Home')n=0;else if(e.key==='End')n=valid.length-1;else n=Math.max(0,Math.min(valid.length-1,n+(e.key==='ArrowUp'?-1:1)));highlight(valid[n]);}else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){if(active?.select!==select)open(c);clearTimeout(searchTimer);search+=e.key.toLocaleLowerCase();searchTimer=setTimeout(()=>search='',700);const i=[...select.options].findIndex(o=>!o.disabled&&(select.id==='audit-record-picker'?o.textContent.trim().toLocaleLowerCase().includes(search):o.textContent.trim().toLocaleLowerCase().startsWith(search)));if(i>=0)highlight(i);}};sync(c);}
function scan(){document.querySelectorAll('select').forEach(enhance);for(const [select,c] of controls){if(!select.isConnected){if(active?.select===select)close();controls.delete(select);}else sync(c);}}
document.addEventListener('pointerdown',e=>{if(active&&!active.button.contains(e.target)&&!active.popup.contains(e.target))close();});document.addEventListener('scroll',e=>{if(active&&!active.popup.contains(e.target))position();},true);window.addEventListener('resize',()=>{if(active?.inlineSearch)position();else close();});document.addEventListener('reset',()=>setTimeout(scan,0));new MutationObserver(()=>scan()).observe(document.body,{childList:true,subtree:true});setInterval(()=>{if(!document.hidden)for(const c of controls.values())sync(c);},200);scan();
})();
