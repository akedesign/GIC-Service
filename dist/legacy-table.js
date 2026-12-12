(() => {
  'use strict';
  const element=(tag,text,css)=>{
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(css)el.className=css;
    return el;
  };
  const count=n=>n.toLocaleString('en-US');
  const clean=s=>String(s??'').trim();
  const key=s=>clean(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  // Excel can contain identical Thai vowel/tone marks typed twice in one position.
  // Normalize the filter and search copy only, keeping the original cells intact.
  const cleanStatus=s=>clean(s).normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'')
    .replace(/([\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])\1+/g,'$1').trim();
  function year(s){
    const part=clean(s).match(/(?:^|\D)((?:19|20|25)\d\d|\d\d)$/)?.[1];
    return !part?'':String(+part+(part.length===2?2000:+part>2400?-543:0));
  }
  const widths=[68,158,280,350,350,220,175,195,260,225,330,200,200,178,175,175,180,88,
    ...Array(5).fill([100,168,212]).flat(),170,142,160,110,100,160,100];
  const groups=[[0,'ลูกค้า'],[5,'ผู้ติดต่อ'],[9,'การรับรอง'],[18,'Stage 1'],[21,'Stage 2'],[24,'ติดตาม 1'],[27,'ติดตาม 2'],[30,'ต่ออายุ'],[33,'สถานะ']];
  const pin=j=>j<=2?'lc-pin lc-pin'+j:'';
  function horizontalControls(view,table,anchors) {
    const bar=element('div',null,'lc-pan'),slider=element('input');
    view.id='lc-register-scroll';
    function arrow(direction,label){
      const button=element('button');
      button.type='button';
      button.title=label;
      button.setAttribute('aria-label',label);
      button.setAttribute('aria-controls',view.id);
      button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
      button.onclick=()=>step(direction);
      return button;
    }
    const left=arrow(-1,'เลื่อนตารางไปทางซ้าย'),right=arrow(1,'เลื่อนตารางไปทางขวา');
    slider.type='range';
    slider.min='0';
    slider.step='1';
    slider.setAttribute('aria-label','เลื่อนตารางลูกค้าเก่าซ้ายขวา');
    slider.setAttribute('aria-controls',view.id);
    bar.append(left,slider,right);
    view.before(bar);
    function sync(){
      const max=view.scrollWidth-view.clientWidth;
      const x=Math.max(0,Math.min(max,view.scrollLeft));
      slider.max=max;
      slider.value=Math.round(x);
      left.disabled=x<0.5;
      right.disabled=x>=max-0.5;
      slider.setAttribute('aria-valuetext',Math.round(100*x/(max||1))+'%');
    }
    function visibleWidth(){
      const fixed=anchors.slice(0,3).filter(th=>getComputedStyle(th).position==='sticky').reduce((w,th)=>w+th.offsetWidth,0);
      return view.clientWidth-fixed;
    }
    function measure(){
      bar.hidden=view.scrollWidth<=view.clientWidth;
      if(bar.hidden)return;
      const width=visibleWidth();
      const fraction=width/(width+view.scrollWidth-view.clientWidth);
      slider.style.setProperty('--lc-thumb',Math.max(36,Math.round(slider.clientWidth*fraction))+'px');
      sync();
    }
    function step(direction){
      const delta=Math.max(80,Math.round(visibleWidth()*.8));
      view.scrollBy({left:direction*delta,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
    slider.oninput=()=>{view.scrollLeft=slider.valueAsNumber;sync();};
    slider.onkeydown=e=>{
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();
        step(e.key==='ArrowLeft'?-1:1);
      }
    };
    view.addEventListener('scroll',sync,{passive:true});
    const resize=new ResizeObserver(measure);
    resize.observe(view);
    resize.observe(table);
    resize.observe(slider);
    measure();
  }
  function draw(host,data) {
    host.replaceChildren();
    const [top,middle,bottom]=data.headers, cols=data.columns;
    const toolbar=element('div',null,'lc-tools'),search=element('input');
    search.type='search';search.placeholder='ค้นหาชื่อบริษัท เลขใบรับรอง หรือข้อมูลทุกช่อง';
    search.setAttribute('aria-label','ค้นหาข้อมูลลูกค้าเก่าทุกช่อง');
    toolbar.append(search);
    const indexed=data.rows.map(r=>{
      const statusText=cleanStatus(r.values[33]);
      return {...r,year:year(r.values[14]),std:clean(r.values[9]),
        status:statusText.split(/\s/)[0],text:key(r.values.join('|')+'|'+statusText)};
    });
    function filter(field,title,format=x=>x){
      const select=element('select');select.setAttribute('aria-label',title);
      select.add(new Option(title,''));
      const values=[...new Set(indexed.map(r=>r[field]))].sort((a,b)=>a.localeCompare(b,'th'));
      if(field==='year')values.reverse();
      for(const val of values)select.add(new Option(val?format(val):'ไม่ระบุ',val||'__empty'));
      select.onchange=reset;
      toolbar.append(select);return select;
    }
    const filters={year:filter('year','ทุกปีที่ออก',y=>'พ.ศ. '+(+y+543)),std:filter('std','ทุกมาตรฐาน'),status:filter('status','ทุกสถานะ')};
    const clear=element('button','ล้างตัวกรอง','lc-plain');
    clear.onclick=()=>{search.value='';Object.values(filters).forEach(f=>{f.value='';f.dispatchEvent(new Event('change'));});reset();};
    toolbar.append(clear);
    const nav=element('div',null,'lc-jump'),view=element('div',null,'lc-viewport');
    view.tabIndex=0;view.setAttribute('role','region');view.setAttribute('aria-label','ตารางทะเบียน เลื่อนซ้ายขวาเพื่อดูทุกคอลัมน์');
    const table=element('table'),colgroup=element('colgroup'),thead=element('thead'),body=element('tbody');
    for(const [i] of cols.entries()){
      const col=element('col');col.style.width=(widths[i]||150)+'px';colgroup.append(col);
    }
    table.style.width=cols.reduce((w,_,i)=>w+(widths[i]||150),0)+'px';
    const heads=[element('tr'),element('tr'),element('tr')],anchors=[];
    for(let j=0;j<cols.length;j++){
      function head(level,title,span=1,rows=1){
        const th=element('th',title,pin(j));th.colSpan=span;th.rowSpan=rows;
        th.scope=span>1?'colgroup':'col';heads[level].append(th);
        if(span===1){anchors[j]=th;th.title=cols[j]+' · '+title;}
      }
      if(j>=5&&j<9){
        if(j===5)head(0,top[j]||'Contact',4,2);
        head(2,bottom[j]);
      }else if(j>=18&&j<=32){
        if(j===18)head(0,top[j],15);
        if(j%3===0)head(1,middle[j],3);
        head(2,bottom[j]);
      }else head(0,clean(top[j]||middle[j]||bottom[j])||(j===4?'ที่อยู่ (E)':cols[j]),1,3);
    }
    thead.append(...heads);table.append(colgroup,thead,body);view.append(table);
    for(const [j,label] of groups){
      const jump=element('button',label);
      jump.type='button';
      jump.setAttribute('aria-pressed',String(j===0));
      jump.onclick=()=>{
        for(const button of nav.children)button.setAttribute('aria-pressed',String(button===jump));
        const fixed=anchors.slice(0,3).filter(th=>getComputedStyle(th).position==='sticky').reduce((w,th)=>w+th.offsetWidth,0);
        view.scrollLeft=j ? anchors[j].offsetLeft-fixed : 0;
      };
      nav.append(jump);
    }
    const pager=element('div',null,'lc-pager'),summary=element('span'),prev=element('button','‹ ก่อนหน้า'),next=element('button','ถัดไป ›');
    const num=element('input');num.type='number';num.min=1;num.setAttribute('aria-label','ไปหน้าที่');
    const total=element('span');
    summary.setAttribute('aria-live','polite');
    pager.append(summary,prev,num,total,next);
    let page=1,found=indexed;
    const size=25;
    function render(){
      const pages=Math.max(1,Math.ceil(found.length/size));
      page=Math.max(1,Math.min(pages,page));
      prev.disabled=page===1;next.disabled=page===pages;
      num.max=pages;num.value=page;total.textContent='/ '+pages;
      const start=(page-1)*size;
      summary.textContent=(found.length?count(start+1)+'–'+count(Math.min(start+size,found.length))+' จาก ':'')+count(found.length)+' รายการ';
      body.replaceChildren();
      for (const {i,values,status} of found.slice(start,start+size)){
        const tr=element('tr');
        cols.forEach((col,j)=>{
          const ref=col+i,value=values[j]??'',td=element('td',null,pin(j));
          td.title=ref+(data.merged[ref]?' · รวมเซลล์จาก '+col+data.merged[ref]:'');
          if(data.colors[ref])td.style.setProperty('--mark',data.colors[ref]);
          if(j===33&&value){
            const badge=element('span',value,'lc-state');
            if(/ยกเลิ|เพิ.*ถอน/.test(status))badge.classList.add('closed');
            else if(/คงไว้/.test(status))badge.classList.add('kept');
            else if(/พักใช้/.test(status))badge.classList.add('held');
            td.append(badge);
          }else td.append(document.createTextNode(value));
          tr.append(td);
        });
        body.append(tr);
      }
      if(!found.length){
        const row=element('tr'),cell=element('td','ไม่พบรายการที่ตรงกับตัวกรอง');
        cell.colSpan=cols.length;row.append(cell);body.append(row);
      }
      view.scrollTop=0;
    }
    function reset(){
      const q=key(search.value);
      found=indexed.filter(r=>r.text.includes(q)&&Object.entries(filters).every(([field,f])=>!f.value||(r[field]||'__empty')===f.value));
      page=1;render();
    }
    search.oninput=reset;
    prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};
    num.onchange=()=>{page=Math.trunc(+num.value)||1;render();};
    host.append(toolbar,nav,view,pager);
    const notes=element('details',null,'lc-notes');
    notes.append(element('summary','ข้อมูลต้นฉบับและหมายเหตุท้ายตาราง'));
    const entries=[{i:2,values:data.meta},...data.notes];
    for(const {i,values} of entries){
      const line=element('p');
      values.forEach((value,j)=>{
        if(!value)return;
        const ref=cols[j]+i, text=element('span',ref+'  '+value);
        if(data.colors[ref])text.style.borderLeft='5px solid '+data.colors[ref];
        line.append(text);
      });
      if(line.childElementCount)notes.append(line);
    }
    host.append(notes);render();
    horizontalControls(view,table,anchors);
  }
  window.GicLegacyTable={draw};
})();
