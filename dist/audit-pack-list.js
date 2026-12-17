(()=>{
 const PAGE_SIZE=10;
 const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('th-TH').replace(/[–—−]/g,'-').trim();
 const workflow=typeof window!=='undefined'?window.GicAuditWorkflow:require('./audit-workflow.js');
 function compareGroups(a,b){
  return a.rank-b.rank||(a.rank===1?b.end-a.end||b.start-a.start:a.start-b.start||a.end-b.end)
   ||String(a.jobs[0].number).localeCompare(String(b.jobs[0].number));
 }
 function pageOf(jobs,query='',requestedPage=1,now=Date.now()){
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const matches=terms.length?jobs.filter(job=>{const fields=[job.number,job.requestId,job.company].map(normalize);return terms.every(term=>fields.some(field=>field.includes(term)));}):jobs;
  const groups=workflow.visits(matches);
  for(const group of groups)group.rank=group.start===Infinity?2:group.end<=now?1:0;
  // Page whole appointments so a set of standards stays together at a page break.
  const rows=[],offsets=[0],details=new Map();
  let color=0,nextEnd=Infinity;
  for(const group of groups.sort(compareGroups)){
   const count=group.jobs.length;
   if(group.rank===0)nextEnd=Math.min(nextEnd,group.end);
   if(rows.length>offsets.at(-1)&&rows.length-offsets.at(-1)+count>PAGE_SIZE)offsets.push(rows.length);
   const tone=count>1?(color++%2?'violet':'blue'):null;
   group.jobs.forEach((job,index)=>{
    rows.push(job);
    details.set(job,{time:group.label,count,index,tone});
   });
  }
  const pages=offsets.length,page=Math.min(pages,Math.max(1,Math.trunc(Number(requestedPage))||1));
  const start=offsets[page-1],end=offsets[page]??rows.length;
  return {items:rows.slice(start,end),details,nextEnd,total:rows.length,all:jobs.length,page,pages,start:rows.length?start+1:0,end};
 }
 function decorateDate(cell,detail){
  if(!detail?.time)return;
  const {time,count,index,tone}=detail;
  cell.classList.add('pack-appointment');
  if(tone){
   const row=cell.parentElement;
   row.dataset.packGroup=tone;
   row.classList.toggle('pack-group-start',index===0);
   row.classList.toggle('pack-group-end',index===count-1);
   const position=document.createElement('span');
   position.className='pack-group-position';
   position.textContent=(index+1)+'/'+count;
   position.title='นัดตรวจเดียวกัน • งานที่ '+(index+1)+' จาก '+count+' งาน';
   position.setAttribute('aria-label',position.title);
   cell.firstChild.after(position);
  }
  const line=document.createElement('div');
  line.className='pack-time';
  line.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.25"/><path d="M12 6.75V12l3.5 2"/></svg>';
  line.append(time);
  cell.append(line);
 }
 function create(panel,onChange){
  const heading=panel.querySelector('.table-heading'),search=document.createElement('label'),input=document.createElement('input'),pager=document.createElement('div'),summary=document.createElement('p'),nav=document.createElement('nav');
  search.className='pack-list-search';search.hidden=true;search.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
  input.type='search';input.id='audit-pack-search';input.placeholder='ค้นหาเลข Job / เลขคำขอ / ชื่อบริษัท';input.setAttribute('aria-label','ค้นหางานใน Audit Pack ด้วยเลข Job เลขคำขอ หรือชื่อบริษัท');input.autocomplete='off';search.append(input);heading.querySelector('h2').after(search);
  pager.className='pack-list-pagination';pager.hidden=true;summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');nav.setAttribute('aria-label','หน้าตาราง Audit Pack');pager.append(summary,nav);panel.querySelector('.table-scroll').after(pager);
  let page=1,details=new Map(),timer;
  input.oninput=()=>{page=1;onChange();};
  function select(jobs,active){
   search.hidden=pager.hidden=!active;heading.classList.toggle('has-pack-search',active);
   clearTimeout(timer);
   if(!active){details.clear();return jobs;}
   const result=pageOf(jobs,input.value,page);page=result.page;
   details=result.details;
   if(Number.isFinite(result.nextEnd)){
    timer=setTimeout(onChange,Math.max(1,Math.min(2147483647,result.nextEnd-Date.now())));
   }
   summary.textContent=(input.value.trim()?'พบ '+result.total+' จาก '+result.all+' งาน • ':'')+'แสดง '+result.start+'–'+result.end+' จาก '+result.total+' งาน';
   document.getElementById('audit-pack-count').textContent=(input.value.trim()?result.total+' / '+result.all:result.total)+' งาน';
   nav.replaceChildren();
   const button=(text,target,disabled=false,current=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=disabled;if(current)b.setAttribute('aria-current','page');b.setAttribute('aria-label',typeof text==='number'?'หน้า '+text:text);b.onclick=()=>{page=target;onChange();const selected=nav.querySelector('[aria-current="page"]');selected?.focus();};nav.append(b);};
   button('ก่อนหน้า',page-1,page===1);
   const first=Math.max(1,Math.min(page-2,result.pages-4)),last=Math.min(result.pages,first+4);
   for(let n=first;n<=last;n++)button(n,n,false,n===page);
   button('ถัดไป',page+1,page===result.pages);
   return result.items;
  }
  return {select,decorateDate:(cell,job)=>decorateDate(cell,details.get(job)),get query(){return input.value;}};
 }
 const api={PAGE_SIZE,pageOf,create};if(typeof window!=='undefined')window.GicAuditPackList=api;if(typeof module!=='undefined')module.exports=api;
})();
