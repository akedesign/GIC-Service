(()=>{
const kind='impartiality-meeting';
function thaiDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||'')||Number.isNaN(Date.parse(value+'T12:00:00Z'))||new Date(value+'T12:00:00Z').toISOString().slice(0,10)!==value)throw Error('กรุณาเลือกวันที่ประชุมให้ถูกต้อง');const [y,m,d]=value.split('-');return d+'/'+m+'/'+(Number(y)+543);}
function build(all,id,expected,data,now,actor){
 const old=all.find(r=>r.id===id);if(old&&old.kind!==kind)throw Error('เลขอ้างอิงไม่ถูกต้อง');if((old?.updatedAt||null)!==expected)throw Error('หนังสือถูกแก้ไขจากหน้าอื่น กรุณาเปิดใหม่');
 const date=thaiDate(data.date),fields={...data.fields},get=k=>String(fields['declarant_'+k]||'').trim();if(!get('name'))throw Error('กรุณากรอกชื่อผู้แสดงตน');if(!['none','conflict'].includes(get('declaration')))throw Error('กรุณาเลือกการแสดงความสัมพันธ์');if(get('declaration')==='conflict'&&!get('details'))throw Error('กรุณาระบุรายละเอียดส่วนได้ส่วนเสีย');
 let number=old?.documentNumber;const water={...old?.impartialitySerialHighWater};
 if(!number){let yy=String((Number(data.date.slice(0,4))+543)%100).padStart(2,'0');for(const r of all){for(const y of Object.keys(r.impartialitySerialHighWater||{}))if(Number(y)>Number(yy))yy=y;for(const group of Object.values(r.impartialityDocuments||{}))for(const doc of Object.values(group.people||{})){const m=/^ส-(\d{2})-(\d{5})$/.exec(doc.number||'');if(m&&Number(m[1])>Number(yy))yy=m[1];}}
 const prefix='ส-'+yy+'-';let max=0;for(const r of all){max=Math.max(max,Number(r.impartialitySerialHighWater?.[yy]||0));for(const group of Object.values(r.impartialityDocuments||{}))for(const doc of Object.values(group.people||{}))if(doc.number?.startsWith(prefix))max=Math.max(max,Number(doc.number.slice(prefix.length))||0);}if(max>=99999)throw Error('เลขหนังสือประจำปีเต็มแล้ว');water[yy]=max+1;number=prefix+String(max+1).padStart(5,'0');}
 fields.declarant_documentNumber=number;for(const key of ['signedDate','witness1Date','witness2Date'])fields['declarant_'+key]=date;
 const row={number,name:get('name'),affiliation:get('affiliation'),role:get('role'),date,audit:false,meeting:true,decision:false,other:false,relationship:[get('company'),get('declaration')==='conflict'?get('details'):'ไม่มีส่วนได้ส่วนเสีย'].filter(Boolean).join(' • '),notes:data.notes||'',meetingId:id};
 return {...old,id,kind,createdById:old?.createdById||actor.id,createdAt:old?.createdAt||now,updatedAt:now,date:data.date,notes:data.notes||'',fields,changes:data.changes||[],documentNumber:number,row,impartialitySerialHighWater:water,impartialityDocuments:{meeting:{number:'meeting',people:{declarant:{name:get('name'),number}}}}};
}
function open(record){
 if(!window.GicAuditImpartiality.canLeave())return;window.GicPermissions?.assert('impartiality','edit',record);let saved=record||null;
 const dialog=document.createElement('dialog');dialog.className='meeting-impartiality-dialog';dialog.setAttribute('aria-label','หนังสือแสดงความไม่มีส่วนได้ส่วนเสียสำหรับการประชุม');
 dialog.innerHTML='<div class="meeting-controls"><h2>หนังสือแสดงความไม่มีส่วนได้ส่วนเสีย · ประชุม</h2><button type="button" data-close>ปิด</button><label>วันที่ประชุม <input type="date" data-date required></label><label>หมายเหตุ <input type="text" data-notes></label></div><div data-form></div>';
 document.body.append(dialog);const host=dialog.querySelector('[data-form]'),date=dialog.querySelector('[data-date]'),notes=dialog.querySelector('[data-notes]');date.value=record?.date||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());notes.value=record?.notes||'';const id=record?.id||'impartiality-meeting:'+crypto.randomUUID();
 const syncDate=()=>{let text='';try{text=thaiDate(date.value);}catch{}host.querySelectorAll('[data-ci-field]').forEach(n=>{if(/_(signedDate|witness[12]Date)$/.test(n.dataset.ciField))n.value=text;});GicAuditImpartiality.markDirty();};date.onchange=syncDate;notes.oninput=()=>GicAuditImpartiality.markDirty();
 const fields=record?.fields||{declarant_name:'',declarant_affiliation:'',declarant_company:'',declarant_declaration:'none'};
 GicAuditImpartiality.render({id},{number:'ประชุม',team:{},confirmedAt:date.value+'T12:00:00+07:00',auditImpartiality:{fields}},'meeting',{host,meeting:true,documentNumber:record?.documentNumber,onSaved:()=>{dialog.close();showPage('cert:impartiality');window.GicWorkspace.scrollTo(0,0);},isSaved:()=>!!saved,save:async(data)=>{
 const result=await GicSigning.saveMeeting(id,saved?.updatedAt||null,{...data,date:date.value,notes:notes.value.trim()});saved=result;
 host.querySelector('[data-ci-field="declarant_documentNumber"]').value=result.documentNumber;host.querySelector('.ci-person-toolbar>span').textContent=result.row.name+' · '+result.documentNumber;await GicImpartialityRegister.refresh();
 }});
 const close=()=>{if(!GicAuditImpartiality.canLeave())return;dialog.close();};dialog.querySelector('[data-close]').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',()=>{GicAuditImpartiality.restoreHost();dialog.remove();});dialog.showModal();requestAnimationFrame(()=>host.querySelectorAll('textarea').forEach(n=>{n.style.height='auto';n.style.height=Math.max(20,n.scrollHeight)+'px';}));
}
const api={build,thaiDate,open};if(typeof window!=='undefined')window.GicMeetingImpartiality=api;if(typeof module!=='undefined')module.exports=api;
})();
