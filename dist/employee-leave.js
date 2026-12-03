(()=>{
 const $=id=>document.getElementById(id), form=$('leave-form'), panel=$('leave-page');
 const types={sick:'ลาป่วย',personal:'ลากิจ'};
 const internal=()=>['Staff','Admin','Manager'].includes(GicAccounts.current()?.role);
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const dateLabel=value=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'));
 const api=input=>GicCloud.api('leave',input);
 const list=async scope=>(await api({operation:'list',scope})).rows;
 let turn=0;
 function changed(){
  window.dispatchEvent(new Event('gic-leave-change'));
  try{localStorage.setItem('gic.leave.updated',crypto.randomUUID());}catch{}
 }
 window.addEventListener('storage',e=>{if(e.key==='gic.leave.updated')window.dispatchEvent(new Event('gic-leave-change'));});
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 async function refresh(){
  if(!internal()||panel.hidden)return;
  const revision=++turn,history=$('leave-history');
  try{
   const rows=await list('mine');
   if(revision!==turn)return;
   history.replaceChildren();
   for(const row of rows.sort((a,b)=>b.start.localeCompare(a.start))){
    const li=el('li',''),info=el('div',''),badge=el('strong',types[row.type]);
    badge.className='leave-badge '+row.type;
    info.append(badge,el('span',dateLabel(row.start)+(row.start===row.end?'':' – '+dateLabel(row.end))));
    if(row.note)info.append(el('small',row.note));
    const cancel=el('button','ยกเลิกการลา');cancel.type='button';
    cancel.onclick=async()=>{
     if(!confirm('ยกเลิก'+types[row.type]+' วันที่ '+dateLabel(row.start)+' หรือไม่?'))return;
     cancel.disabled=true;
     try{await api({operation:'cancel',id:row.id});$('leave-message').textContent='ยกเลิกการลาแล้ว';changed();}
     catch(e){$('leave-message').textContent=e.message;cancel.disabled=false;}
    };
    li.append(info,cancel);history.append(li);
   }
   if(!rows.length)history.append(el('li','ยังไม่มีรายการลา'));
  }catch(e){if(revision===turn)history.replaceChildren(el('li',e.message));}
 }
 const start=$('leave-start'),end=$('leave-end');
 start.value=end.value=today();end.min=start.value;
 start.onchange=()=>{end.min=start.value;if(!end.value||end.value<start.value)end.value=start.value;};
 form.onsubmit=async e=>{
  e.preventDefault();const save=$('leave-save');if(save.disabled)return;save.disabled=true;
  try{
   await api({operation:'save',start:start.value,end:end.value,type:$('leave-type').value,note:$('leave-note').value});
   $('leave-message').textContent='บันทึกการลาแล้ว';$('leave-note').value='';changed();
  }catch(err){$('leave-message').textContent=err.message;}
  finally{save.disabled=false;}
 };
 window.addEventListener('gic-leave-change',refresh);window.addEventListener('focus',refresh);
 window.GicLeave={types,internal,refresh,list};
})();
