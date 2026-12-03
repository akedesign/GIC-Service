/* Schedule conflicts: same person, overlapping local dates/times. */
(()=>{
 const name=v=>(window.GicAuditPeople?.fullName(v)||String(v||'')).normalize('NFC').replace(/\s+/g,' ').trim();
 function range(j){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(j.startDate||''))return null;
  const end=j.endDate||j.startDate;if(end<j.startDate)return null;
  const timed=j.mode==='timed'&&/^\d{2}:\d{2}$/.test(j.startTime||'')&&/^\d{2}:\d{2}$/.test(j.endTime||'');
  const start=Date.parse(j.startDate+'T'+(timed?j.startTime:'00:00')+':00Z');
  const finish=Date.parse(end+'T'+(timed?j.endTime:'00:00')+':00Z')+(timed?0:86400000);
  return Number.isFinite(start)&&Number.isFinite(finish)&&finish>start?[start,finish]:null;
 }
 function find(rows,requestId,entries,values){
  const jobs=[];
  for(const r of rows)for(const [key,j] of Object.entries(r.auditJobs||{})){
   if(String(r.id)===String(requestId)&&entries.some(e=>String(e.key)===key))continue;
   if(['cancelled','canceled','deleted'].includes(j.status))continue;
   jobs.push({...j,requestId:r.id,slot:key,company:j.company||r.company});
  }
  entries.forEach((e,i)=>jobs.push({...e.saved,...values[i],requestId,slot:String(e.key),standardKey:e.standard}));
  const dayRange=j=>range({...j,mode:'all-day'});
  return entries.map((e,i)=>{
   const value=values[i],own=dayRange(value);if(!own)return [];
   const team=new Set(Object.values(value.team||{}).map(name).filter(Boolean)),result=[];
   for(const person of team){
    const matches=jobs.filter(j=>!(String(j.requestId)===String(requestId)&&String(j.slot)===String(e.key))&&Object.values(j.team||{}).some(n=>name(n)===person)).map(j=>({job:j,range:dayRange(j)})).filter(x=>x.range&&own[0]<x.range[1]&&x.range[0]<own[1]);
    if(!matches.length)continue;
    const events=new Map();for(const x of matches){const start=Math.max(own[0],x.range[0]),end=Math.min(own[1],x.range[1]);events.set(start,(events.get(start)||0)+1);events.set(end,(events.get(end)||0)-1);}
    let count=1,max=1,at=own[0];for(const [date,delta] of [...events].sort((a,b)=>a[0]-b[0])){count+=delta;if(count>max){max=count;at=date;}}
    const allowed=Object.entries(value.team||{}).some(([role,n])=>name(n)===person&&value.teamMultiJob?.[role]===true);
    if(max>4||!allowed)result.push({person,count:max,limit:max>4,date:new Date(at).toISOString().slice(0,10),numbers:matches.map(x=>x.job.number||'งานที่กำลังกรอก')});
   }
   return result;
  });
 }
 function describe(c){return c.person+' • '+c.date.split('-').reverse().join('/')+' • รวม '+c.count+' Jobs ต่อวัน'+(c.limit?' เกินสูงสุด 4 Jobs ไม่สามารถยืนยันได้':' กรุณาติ๊ก “มากกว่า 1 Job” สำหรับผู้ตรวจคนนี้ก่อนยืนยัน')+' • '+c.numbers.join(', ');}

 function findLeave(job,leaves,contacts=[]){
  const start=job.startDate,end=job.endDate||start;
  if(!start||end<start)return [];
  const key=value=>name(value).toLowerCase();
  const currentNames=new Map(contacts.map(contact=>[contact.id,contact.name]));
  const matches=[];
  for(const [role,selected] of Object.entries(job.team||{})){
   if(!selected)continue;
   const person=key(selected);
   for(const leave of leaves){
    if(leave.start>end||leave.end<start)continue;
    const fullName=currentNames.get(leave.userId)||leave.auditName;
    if(person!==key(fullName)&&person!==key(leave.username))continue;
    matches.push({role,person:selected,type:leave.type,start:leave.start>start?leave.start:start,end:leave.end<end?leave.end:end});
   }
  }
  return matches.sort((a,b)=>a.start.localeCompare(b.start));
 }
 window.GicAuditConflicts={find,describe,range,findLeave};
})();
