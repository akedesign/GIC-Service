/* Versioned customer lifecycle records, committed atomically with the customer. */
(()=>{
 'use strict';
 const labels={pending:'รอดำเนินการ',active:'คงสถานะ',suspended:'พักใช้',cancelled:'ยกเลิก',revoked:'เพิกถอน','cancel-job':'Cancel job'};
 const status=r=>r.jobCancelled?'cancel-job':Object.hasOwn(labels,r.status)?r.status:'active';
 function actor(user){return user?{id:user.id||null,username:user.username||null,name:user.auditName||user.username||null,role:user.role||null}:null;}
 function event(row,type,from,to,time,user,source='live',recordedAt=time){
  return {schemaVersion:1,eventId:crypto.randomUUID(),clientId:row.id,companyName:row.company,eventType:type,occurredAt:time,recordedAt,timeZone:'Asia/Bangkok',previousStatus:from,status:to,statusLabel:labels[to]||null,actor:actor(user),source};
 }
 function history(row){if(row.history!==undefined&&!Array.isArray(row.history))throw Error('ประวัติลูกค้าไม่ถูกต้อง กรุณาตรวจสอบข้อมูลก่อนบันทึก');return row.history||[];}
 function initialize(row,user,now=new Date().toISOString()){
  row={...row,status:row.status||'pending'};
  return {...row,historySchemaVersion:1,history:[event(row,'client.created',null,status(row),now,user)]};
 }
 function migrate(row,now=new Date().toISOString()){
  history(row);
  if(row.historySchemaVersion===1)return row;
  const entries=[...history(row)];
  // An old creation date is evidence of creation only, not of the initial status.
  if(row.createdAt&&Number.isFinite(Date.parse(row.createdAt)))entries.push(event(row,'client.created',null,null,new Date(row.createdAt).toISOString(),row.createdById?{id:row.createdById}:null,'legacy-created-at',now));
  entries.push(event(row,'client.status_snapshot',null,status(row),now,null,'migration'));
  return {...row,historySchemaVersion:1,history:entries};
 }
 function update(before,changes,user,now=new Date().toISOString()){
  const base=migrate(before,now),after={...base,...changes,updatedAt:now,history:base.history,historySchemaVersion:1};
  const from=status(base),to=status(after);
  if(from!==to)after.history=[...base.history,event(after,'client.status_changed',from,to,now,user)];
  return after;
 }
 function withJobCancellations(clients,records=[]){const ids=new Set(records.filter(r=>r.requestCancellation||Object.values(r.auditJobs||{}).some(j=>j.status==='cancelled')).map(r=>String(r.clientId)));return clients.map(c=>ids.has(String(c.id))?{...c,jobCancelled:true}:c);}
 window.GicClientHistory={initialize,migrate,update,status,withJobCancellations,labels:Object.freeze(labels)};
})();
