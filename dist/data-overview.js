(()=>{
 const keys=Object.keys(GicClientHistory.labels),colors=["#c4932f", "#259865", "#da8536", "#dc686b", "#9a6ac1", "#7d8fa6"];
 function summarize(rows){const counts=keys.map(()=>0);for(const row of rows)counts[keys.indexOf(GicClientHistory.status(row))]++;return {counts,total:rows.length};}
 function gradient(counts){const total=counts.reduce((a,b)=>a+b,0);if(!total)return '#e9edf1';let at=0;return 'conic-gradient('+counts.map((count,i)=>{const start=at;at+=count/total*100;return colors[i]+' '+start+'% '+at+'%';}).join(',')+')';}
 function ring(counts) {
   const host = document.getElementById('overview-ring');
   const ns = 'http://www.w3.org/2000/svg';
   const svg = document.createElementNS(ns, 'svg');
   svg.setAttribute('viewBox', '0 0 220 220');
   svg.setAttribute('aria-hidden', 'true');
   svg.classList.add('overview-segment-chart');
   const outer = 108, inner = 69, rim = 4;
   function add(tag, attrs) {
     const element = document.createElementNS(ns, tag);
     for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
     svg.append(element);
   }
   function circle(radius, width, color, opacity = 1) {
     add('circle', {cx:110, cy:110, r:radius, fill:'none', stroke:color, 'stroke-width':width, opacity});
   }
   function point(radius, angle) {
     return [110 + radius * Math.sin(angle), 110 - radius * Math.cos(angle)].join(' ');
   }
   function sector(radius, start, end) {
     const corner = Math.min(2.1, (end - start) * radius / 4);
     const offset = corner / radius;
     const arc = (r, sweep) => ' A ' + r + ' ' + r + ' 0 ' + Number(end - start - 2 * corner / r > Math.PI) + ' ' + sweep + ' ';
     return 'M ' + point(outer,start + corner/outer) + arc(outer,1) + point(outer,end - corner/outer)
       + ' Q ' + point(outer,end) + ' ' + point(outer-corner,end) + ' L ' + point(radius+corner,end)
       + ' Q ' + point(radius,end) + ' ' + point(radius,end-offset) + arc(radius,0) + point(radius,start+offset)
       + ' Q ' + point(radius,start) + ' ' + point(radius+corner,start) + ' L ' + point(outer-corner,start)
       + ' Q ' + point(outer,start) + ' ' + point(outer,start+corner/outer) + ' Z';
   }
   const total = counts.reduce((sum, n) => sum + n, 0);
   const single = counts.filter(n => n > 0).length === 1;
   if (!total) circle((outer+inner)/2, outer-inner, 'var(--overview-track, #e9f0f2)');
   let angle = 0;
   counts.forEach((count, i) => {
     if (!count) return;
     const color = colors[i];
     if (single) {
       circle((outer+inner)/2, outer-inner, color, .28);
       circle(outer-rim/2, rim, color);
       return;
     }
     const sweep = count / total * 2 * Math.PI;
     const halfGap = Math.min(.011, sweep * .10);
     const start = angle + halfGap, end = angle + sweep - halfGap;
     add('path', {d:sector(inner,start,end), fill:color, opacity:.28});
     add('path', {d:sector(outer-rim,start,end), fill:color});
     angle += sweep;
   });
   host.querySelector('svg')?.remove();
   host.prepend(svg);
 }
 async function render(){if(!window.GicPermissions.canViewDataOverview())return;const host=document.getElementById('overview-customers');if(!host)return;const message=document.getElementById('overview-message');try{const {counts,total}=summarize(GicClientHistory.withJobCancellations(readClients(),await GicSigning.all()));const format=n=>n.toLocaleString('th-TH');document.getElementById('overview-total').textContent=format(total);keys.forEach((key,i)=>{document.getElementById('overview-'+key).textContent=format(counts[i]);});ring(counts);message.textContent=total?'':'ยังไม่มีข้อมูลลูกค้า';host.setAttribute('aria-label','ลูกค้าทั้งหมด '+total+' ราย '+keys.map((key,i)=>GicClientHistory.labels[key]+' '+counts[i]+' ราย').join(' '));}catch(error){['total',...keys].forEach(key=>document.getElementById('overview-'+key).textContent='—');ring(keys.map(()=>0));host.setAttribute('aria-label','อ่านข้อมูลลูกค้าไม่สำเร็จ');message.textContent='โหลดข้อมูลลูกค้าไม่สำเร็จ: '+error.message;}}
 window.GicDataOverview={render,summarize,gradient};window.addEventListener('storage',e=>{if(!e.key||e.key==='gic-service.clients.v1')render();});window.addEventListener('focus',render);render();
})();
