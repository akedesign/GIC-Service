(()=>{
 const selector='.paper,.ap-sheet,.ac-sheet,.cl-page,.at-sheet,.dc-sheet:not(.dc-original),.ar-sheet,.mx-sheet,.ci-sheet:not(.ci-original),.ph-sheet,.nc-sheet';
 const states=new WeakMap();let timer,busy=false,paused=0;
 const observer=new MutationObserver(records=>{if(records.some(r=>r.target.closest?.(selector)||(r.type==='attributes'&&r.target.querySelector?.(selector))||[...r.addedNodes].some(n=>n.matches?.(selector)||n.querySelector?.(selector))))schedule();});
 function watch(){if(paused)return;observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']});}
 function restore(root){const state=states.get(root);if(!state)return;
  for(const [node,zoom] of state.zooms)node.style.zoom=zoom;
  // Retain the original nodes, event handlers, values and order; only remove page furniture.
  for(const [parent,children] of state.tree)parent.replaceChildren(...children);
  root.classList.remove('gic-paged-document');states.delete(root);
 }
 function restoreAll(container=document){observer.disconnect();container.querySelectorAll(selector).forEach(restore);watch();}
 function paginate(root){
  if(!root.isConnected||!root.getClientRects().length||root.closest('[hidden]'))return;
  if(root.classList.contains('gic-paged-document')&&!states.has(root))return;
  restore(root);
  const doc=root.ownerDocument,tree=new Map(),zooms=[];
  function remember(n){if(!tree.has(n))tree.set(n,[...n.childNodes]);}
  remember(root);const items=[...root.childNodes],tables=new Map();
  // Each numbered NC report is a complete A4 form, including its deadlines and footer.
  if(root.matches('.nc-sheet:not(.nc-ofi-sheet)')){
   const page=doc.createElement('div'),content=doc.createElement('div');
   page.className='gic-a4-page nc-balanced-page';content.className='gic-a4-content';
   page.setAttribute('aria-label','A4 หน้า 1 / 1');
   root.classList.add('gic-paged-document');page.append(content);root.replaceChildren(page);
   content.append(...items);
   const height=content.offsetHeight,available=277*96/25.4;
   if(height>Math.ceil(available)){
    content.style.transformOrigin='top center';
    content.style.transform='scale('+((available-1)/height)+')';
   }
   states.set(root,{tree,zooms});return;
  }
  for(const table of root.querySelectorAll('table')){
   const cols=doc.createElement('colgroup'),row=[...table.rows].filter(r=>[...r.cells].every(c=>c.colSpan===1)).sort((a,b)=>b.cells.length-a.cells.length)[0];
   if(row){const width=table.getBoundingClientRect().width;for(const cell of row.cells){const col=doc.createElement('col');col.style.width=(cell.getBoundingClientRect().width/width*100)+'%';cols.append(col);}}
   else for(const col of table.querySelectorAll(':scope > colgroup > col'))cols.append(col.cloneNode(true));
   const heading=table.tHead?.cloneNode(true);
   if(heading){heading.querySelectorAll('input,textarea,select').forEach(n=>{const value=doc.createElement('span');value.textContent=n.matches('input[type=checkbox],input[type=radio]')?(n.checked?'☑':'☐'):(n.value||' ');n.replaceWith(value);});heading.querySelectorAll('*').forEach(n=>{for(const a of [...n.attributes])if(a.name==='id'||a.name==='name'||a.name.startsWith('data-'))n.removeAttribute(a.name);});}
   tables.set(table,{cols,heading,copies:0});
  }
  let page,content,chains;const pages=[],capacity=(root.matches('.nc-sheet,.dc-sheet,.ap-sheet,.ac-sheet')?277:252)*96/25.4-2;
  const footer=items.find(n=>n.nodeType===1&&n.matches('footer,[class$=footer]'));
  // Reserve the last footer's space so it never becomes a page by itself.
  const footerHeight=footer?Math.max(35,footer.getBoundingClientRect().height+25):0;let limit=capacity-footerHeight;
  function newPage(){page=doc.createElement('div');page.className='gic-a4-page';content=doc.createElement('div');content.className='gic-a4-content';page.append(content);root.append(page);pages.push(page);chains=new Map();}
  function parentFor(path){let parent=content;for(const source of path){let clone=chains.get(source);if(!clone){clone=source.cloneNode(false);clone.removeAttribute('id');clone.removeAttribute('hidden');clone.style.height='auto';clone.style.minHeight='0';parent.append(clone);chains.set(source,clone);const table=tables.get(source);if(table){clone.append(table.cols.cloneNode(true));if(table.copies++&&table.heading)clone.append(table.heading.cloneNode(true));}}parent=clone;}return parent;}
  function overflowing(){return content.getBoundingClientRect().height>limit;}
  function hasContent(){return content.textContent.trim()||content.querySelector('input,textarea,select,img');}
  function put(n,path=[]){
   if(n.nodeType===3&&!n.textContent.trim())return;
   if(n.nodeType===1&&n.matches('colgroup')&&path.some(p=>tables.has(p)))return;
   let parent=parentFor(path);parent.append(n);if(!overflowing())return;
   const children=[...n.childNodes],atomic=n.nodeType!==1||n.matches('tr,textarea,input,select,img,svg,label,p,li,h1,h2,h3,footer');
   const oversized=n.nodeType===1&&(n.getBoundingClientRect().height>limit||n.matches('table,tbody,thead,ol,ul,.paper-body,.table-scroll,.nc-report-body'));
   n.remove();
   if(oversized&&!atomic&&children.length){remember(n);for(const child of children)put(child,[...path,n]);return;}
   const occupied=hasContent();
   if(occupied){newPage();parent=parentFor(path);parent.append(n);if(!overflowing())return;n.remove();}
   // Split oversized structural blocks at their child boundaries (tables at rows).
   if(!atomic&&children.length){
    remember(n);for(const child of children)put(child,[...path,n]);
   }else{
    parentFor(path).append(n);
    // An unusually long indivisible row still retains every field and all its text.
    if(overflowing()&&n.nodeType===1){const h=content.getBoundingClientRect().height;zooms.push([n,n.style.zoom]);n.style.zoom=String(Math.min(1,limit/h));}
   }
  }
  root.replaceChildren();root.classList.add('gic-paged-document');
  newPage();for(const n of items){if(n===footer)limit=capacity;put(n);}
  for(const [i,p] of pages.entries()){p.setAttribute('aria-label','A4 หน้า '+(i+1)+' / '+pages.length);}
  if(pages.length===1&&root.matches('.nc-sheet,.dc-sheet'))pages[0].classList.add(root.matches('.dc-sheet')?'dc-balanced-page':'nc-balanced-page');
  states.set(root,{tree,zooms});
 }
 function paginateAll(doc=document){
  if(busy||doc.defaultView?.matchMedia('print').matches)return;
  clearTimeout(timer);busy=true;observer.disconnect();try{doc.querySelectorAll(selector).forEach(paginate);}finally{busy=false;watch();}
 }
 function schedule(){clearTimeout(timer);if(paused)return;timer=setTimeout(()=>{const active=document.activeElement;if(active?.matches('textarea,input,select')&&active.closest(selector))return;paginateAll();},120);}
 const ready=async()=>{await document.fonts.ready;paginateAll();};
 window.GicDocumentLayout={paginateAll,restoreAll,ready,pause(){paused++;clearTimeout(timer);observer.disconnect();},resume(){paused=Math.max(0,paused-1);watch();schedule();}};
 // Keep legacy form operations working on their original structure before actions.
 document.addEventListener('click',e=>{if(e.target.closest('button')){restoreAll();schedule();}},true);
 document.addEventListener('submit',()=>{restoreAll();schedule();},true);
 document.addEventListener('focusout',schedule);document.addEventListener('input',schedule);
 window.addEventListener('resize',schedule);window.addEventListener('afterprint',schedule);
 document.addEventListener('load',e=>{if(e.target.tagName==='IMG')schedule();},true);
 if(document.body){watch();ready();}else document.addEventListener('DOMContentLoaded',()=>{watch();ready();});
})();
