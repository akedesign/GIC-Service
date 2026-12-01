(()=>{
 const PAGE_SIZE=10;
 const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('th-TH').replace(/[–—−]/g,'-').trim();
 function pageOf(jobs,query='',requestedPage=1){
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  const matches=terms.length?jobs.filter(job=>{const fields=[job.number,job.requestId,job.company].map(normalize);return terms.every(term=>fields.some(field=>field.includes(term)));}):jobs;
  const pages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE));
  const page=Math.min(pages,Math.max(1,Math.trunc(Number(requestedPage))||1)),start=(page-1)*PAGE_SIZE;
  return {items:matches.slice(start,start+PAGE_SIZE),total:matches.length,all:jobs.length,page,pages,start:matches.length?start+1:0,end:Math.min(start+PAGE_SIZE,matches.length)};
 }
 function create(panel,onChange){
  const heading=panel.querySelector('.table-heading'),search=document.createElement('label'),input=document.createElement('input'),pager=document.createElement('div'),summary=document.createElement('p'),nav=document.createElement('nav');
  search.className='pack-list-search';search.hidden=true;search.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';
  input.type='search';input.id='audit-pack-search';input.placeholder='ค้นหาเลข Job / เลขคำขอ / ชื่อบริษัท';input.setAttribute('aria-label','ค้นหางานใน Audit Pack ด้วยเลข Job เลขคำขอ หรือชื่อบริษัท');input.autocomplete='off';search.append(input);heading.querySelector('h2').after(search);
  pager.className='pack-list-pagination';pager.hidden=true;summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');nav.setAttribute('aria-label','หน้าตาราง Audit Pack');pager.append(summary,nav);panel.querySelector('.table-scroll').after(pager);
  let page=1;
  input.oninput=()=>{page=1;onChange();};
  function select(jobs,active){
   search.hidden=pager.hidden=!active;heading.classList.toggle('has-pack-search',active);
   if(!active)return jobs;
   const result=pageOf(jobs,input.value,page);page=result.page;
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
  return {select,get query(){return input.value;}};
 }
 const api={PAGE_SIZE,pageOf,create};if(typeof window!=='undefined')window.GicAuditPackList=api;if(typeof module!=='undefined')module.exports=api;
})();
