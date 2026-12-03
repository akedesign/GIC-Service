(()=>{
 let turn=0;
 function latest(rows){let found=null;for(const row of rows)for(const value of [...Object.values(row.auditJobs||{}).map(j=>j.number),...(row.deletedAuditJobNumbers||[])]){const m=/^(\d{4})-(\d{4})$/.exec(value||'');if(!m)continue;const year=Number(m[1]),number=Number(m[2]);if(!found||year>found.year||(year===found.year&&number>found.number))found={year,number};}return found?String(found.number).padStart(4,'0'):'0000';}
 function completed(rows){
  const numbers=new Set();
  for(const row of rows)for(const job of Object.values(row.auditJobs||{})){
   if(GicJobLifecycle.delivered(row,job))numbers.add(job.number);
  }
  return String(numbers.size).padStart(4,'0');
 }
 function counter(id,label){
 const host=document.getElementById(id);let played=false,running=false,pending=null,observer=null;
 function paint(value){host.replaceChildren();host.setAttribute('aria-label',label+' '+value);for(const char of value){const wheel=document.createElement('span');wheel.className='audit-counter-wheel';wheel.setAttribute('aria-hidden','true');for(const n of [(Number(char)+9)%10,char,(Number(char)+1)%10]){const digit=document.createElement('span');digit.textContent=n;digit.className='counter-digit'+(String(n)==='0'?' counter-zero':'');wheel.append(digit);}host.append(wheel);}}

 async function spin(){
  if(played||pending===null)return;
  played=true;observer?.disconnect();observer=null;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof host.animate!=='function'){paint(pending);return;}
  running=true;const value=pending;host.replaceChildren();host.setAttribute('aria-busy','true');host.setAttribute('aria-label','กำลังแสดง'+label);
  const animations=[];
  for(const [index,char] of [...value].entries()){
   const steps=20+Number(char),wheel=document.createElement('span');wheel.className='audit-counter-wheel';wheel.setAttribute('aria-hidden','true');
   for(let n=-1;n<=steps+1;n++){const digit=document.createElement('span');digit.className='counter-digit';digit.textContent=(n+10)%10;wheel.append(digit);}
   host.append(wheel);
   const motion=wheel.animate([{transform:'translateY(-46px)'},{transform:'translateY('+(-46-steps*76)+'px)'}],{duration:1400+index*140,delay:250+index*70,easing:'cubic-bezier(.12,.72,.15,1)',fill:'forwards'});animations.push(motion);
  }
  await Promise.allSettled(animations.map(a=>a.finished));animations.forEach(a=>a.cancel());running=false;host.removeAttribute('aria-busy');if(pending!==null)paint(pending);
 }
 function display(value){pending=value;if(running)return;if(played){paint(value);return;}paint('0000');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){played=true;paint(value);return;}
  if(!observer){if(typeof IntersectionObserver==='undefined'){spin();return;}observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))spin();},{threshold:.35});observer.observe(host);}
 }
 function error(){pending=null;observer?.disconnect();observer=null;host.textContent='—';host.setAttribute('aria-label','โหลด'+label+'ไม่สำเร็จ');}
 return {display,error};
 }
 const number=counter('latest-audit-number','เลขงานตรวจล่าสุด');
 const total=counter('completed-audit-count','งานตรวจที่เสร็จสมบูรณ์');
 async function render(){
  if(!window.GicPermissions.canViewDataOverview())return;
  const token=++turn;
  try{
   const rows=await GicSigning.all();if(token!==turn)return;
   number.display(latest(rows));total.display(completed(rows));
  }catch{if(token===turn){number.error();total.error();}}
 }
 window.GicAuditCounter={render,latest,completed};window.addEventListener('gic-sign-change',render);window.addEventListener('focus',render);render();
})();
