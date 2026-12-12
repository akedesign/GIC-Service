(()=>{
const PROFILE_KEY='gic-service.sign-profiles.v1',USER_KEY='gic-service.demo-user.v1';let promise;
async function db(){return GicCloud.database();}
async function all({withReportNotices=false}={}){
 if(withReportNotices){
  const {records,reportInbox}=await GicCloud.api('records',{inbox:true});
  const rows=records.filter(r=>r.kind!=='impartiality-meeting');
  const notices=GicReportReview.notices([...rows,...reportInbox],GicAccounts.current());
  return {rows,reportNotices:[...new Map(notices.map(n=>[n.id,n])).values()]};
 }
const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),store=tx.objectStore('requests'),q=store.getAll();let rows,failure;q.onsuccess=()=>{try{rows=q.result.filter(r=>r.kind!=='impartiality-meeting').map(record=>{const next=GicJobHistory.capture(record,record,null);if(JSON.stringify(next.jobHistory)!==JSON.stringify(record.jobHistory)&&Object.keys(record.auditJobs||{}).length)store.put(next);return next;});}catch(error){failure=error;tx.abort();}};tx.oncomplete=()=>resolve(window.GicPermissions?GicPermissions.filterRecords(rows):rows);tx.onabort=()=>reject(failure||tx.error||Error('เก็บประวัติ Job ไม่สำเร็จ'));tx.onerror=()=>reject(tx.error);});}
async function inboxRecord(id){
 const {reportInbox}=await GicCloud.api('records',{inbox:true});
 return reportInbox.find(r=>String(r.id)===String(id));
}
async function reportReviewRecord(id,slot,notice){
 const r=await inboxRecord(id);
 return notice?.channel==='drive'?GicDriveReport.noticeDetails(r,slot,notice):GicReportReview.reviewerRecord(r,slot);
}
async function reviewDecision(id,slot,channel,change){
 const record=await inboxRecord(id);
 if(!record)throw Error('ไม่พบรายงานสำหรับบัญชีนี้');
 const job=change(record).auditJobs[slot];
 const review=channel==='drive'?job.driveReport:job.auditReport.review;
 const {status,round,note,attachment,decisionDate}=review;
 const decision=await GicCloud.encode({slot,channel,status,round,note,attachment,decisionDate});
 const result=await GicCloud.api('commit',{mutationId:crypto.randomUUID(),operations:[{type:'review',id,expected:record._cloudRevision,decision}]});
 signal();
 return result.saved[0];
}
async function update(id,change){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),s=tx.objectStore('requests'),q=s.get(id);let result;q.onsuccess=()=>{try{if(!q.result)throw Error('ไม่พบคำขอนี้ อาจถูกล้างข้อมูลแล้ว');const before=structuredClone(q.result);result=change(q.result);window.GicPermissions?.assertMutation(before,result);result=GicJobHistory.capture(before,result,window.GicAccounts?.current());s.put(result);}catch(e){reject(e);tx.abort();}};tx.oncomplete=()=>{signal();resolve(result)};tx.onabort=()=>reject(tx.error||Error('บันทึกไม่สำเร็จ'));tx.onerror=()=>reject(tx.error);});}
async function updateWithAll(id,change){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),store=tx.objectStore('requests'),q=store.getAll();let result,changed=false;q.onsuccess=()=>{try{const record=q.result.find(r=>String(r.id)===String(id));if(!record)throw Error('ไม่พบคำขอ');const before=structuredClone(record);result=change(record,q.result);window.GicPermissions?.assertMutation(before,result);if(result!==record){result=GicJobHistory.capture(before,result,window.GicAccounts?.current());store.put(result);changed=true;}}catch(error){reject(error);tx.abort();}};tx.oncomplete=()=>{if(changed)signal();resolve(result);};tx.onabort=()=>reject(tx.error||Error('บันทึกไม่สำเร็จ'));tx.onerror=()=>reject(tx.error);});}
async function meetings(){const d=await db();return new Promise((resolve,reject)=>{const q=d.transaction('requests').objectStore('requests').getAll();q.onsuccess=()=>resolve(q.result.filter(r=>r.kind==='impartiality-meeting'&&(!window.GicPermissions||GicPermissions.can('impartiality','view',r))));q.onerror=()=>reject(q.error);});}
async function saveMeeting(id,expected,data){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('requests','readwrite'),store=tx.objectStore('requests'),q=store.getAll();let result;q.onsuccess=()=>{try{const old=q.result.find(r=>r.id===id),actor=window.GicAccounts?.current();if(!actor)throw Error('กรุณาเข้าสู่ระบบ');window.GicPermissions?.assert('impartiality','edit',old||{createdById:actor.id});result=GicMeetingImpartiality.build(q.result,id,expected,data,new Date().toISOString(),actor);store.put(result);}catch(error){reject(error);tx.abort();}};tx.oncomplete=()=>{signal();resolve(result);};tx.onabort=()=>reject(tx.error||Error('บันทึกไม่สำเร็จ'));tx.onerror=()=>reject(tx.error);});}
const signers=['เอก','หนู','น้ำแข็ง'];
function people(){return [...signers];}
function profiles(){return JSON.parse(GicCloud.cacheGet(PROFILE_KEY)||'{}');}
function profileFor(account=window.GicAccounts?.current()){
 if(!account)return null;
 const saved=profiles();
 return saved['account:'+account.id]||saved[GicSigningIdentity.name(account)]||null;
}
function user(){return GicSigningIdentity.name(window.GicAccounts?.current());}
function signal(){window.dispatchEvent(new Event('gic-sign-change'));if(typeof BroadcastChannel!=='undefined'){const c=new BroadcastChannel('gic-signatures');c.postMessage('update');c.close();}}
if(typeof BroadcastChannel!=='undefined'){const c=new BroadcastChannel('gic-signatures');c.onmessage=()=>window.dispatchEvent(new Event('gic-sign-change'));}
window.addEventListener('storage',e=>{if([PROFILE_KEY,USER_KEY].includes(e.key))window.dispatchEvent(new Event('gic-sign-change'));});
function version(review){return review?.revision||1;}
function isTestAdmin(){return false;}
function recipientForRole(role){return {'ผู้ตรวจสอบคำขอ':'น้ำแข็ง','ผู้ทวนสอบคำขอ':'หนู'}[role]||null;}
function assertStage(r,role){if(r.requestCancellation)throw Error('คำขอนี้ Cancel job แล้ว');const v=r.review?.values||{};if(r.workflowStatus==='rejected'||v.f141||v.f146)throw Error('คำขอนี้ไม่ผ่าน ไม่สามารถส่ง Check ได้');if(role==='ผู้ทวนสอบคำขอ'&&!v.f140)throw Error('ต้องให้น้ำแข็งยืนยันว่าผู้ยื่นคำขอมีคุณสมบัติก่อน');}
function acceptedValues(review,role){const values={...review?.values};if(role==='ผู้ตรวจสอบคำขอ'){values.f140=true;values.f141=false;}else if(role==='ผู้ทวนสอบคำขอ'){values.f145=true;values.f146=false;}return values;}
function signOwn(record, role, previous=record.review?.signRequests?.[role]) {
 const actor=user();
 if(actor!==recipientForRole(role))throw Error('ลงนามได้เฉพาะช่องของตนเอง');
 assertStage(record,role);
 const profile=profileFor();
 if(!profile?.image)throw Error('กรุณาเพิ่มไฟล์ลายเซ็นของ '+actor+' ใน Settings ก่อน');
 const now=new Date().toISOString();
 const request=previous?.status==='pending'&&previous.recipient===actor
  ? previous : {id:crypto.randomUUID(),sender:actor,createdAt:now};
 const accepted={...request,role,recipient:actor,actedBy:GicAccounts.current().username,testAdmin:false,
  status:'accepted',read:true,revision:version(record.review),decidedAt:now,signature:profile.image,signer:actor};
 return {...record,review:{...record.review,values:acceptedValues(record.review,role),
  signRequests:{...record.review?.signRequests,[role]:accepted}}};
}
async function signSelf(id,role,expected){
 return update(id,r=>{
  if(version(r.review)!==expected)throw Error('เอกสารถูกแก้ไข กรุณาเปิดใหม่');
  return signOwn(r,role);
 });
}
async function send(id,role,recipient,expected){recipient=recipientForRole(role)||recipient;if(!signers.includes(recipient))throw Error('กรุณาเลือกผู้มีอำนาจลงนาม');return update(id,r=>{assertStage(r,role);if(version(r.review)!==expected)throw Error('เอกสารถูกแก้ไข กรุณาเปิดใหม่ก่อนส่ง');const old=r.review?.signRequests?.[role];if(old?.status==='accepted')throw Error('ช่องนี้ลงนามแล้ว');if(old?.status==='pending')throw Error('ส่งคำขอนี้แล้ว กำลังรอ '+old.recipient);return {...r,review:{...r.review,signRequests:{...r.review?.signRequests,[role]:{id:crypto.randomUUID(),role,recipient,sender:user(),status:'pending',read:false,revision:expected,createdAt:new Date().toISOString()}}}};});}
function correctionRecipient(role){
 return {'ผู้ตรวจสอบคำขอ':'pla','ผู้ทวนสอบคำขอ':'น้ำแข็ง'}[role];
}
async function decide(id,role,notificationId,accepted,reason=''){
 const actor=user(),profile=profileFor(),note=reason.trim();
 if(!accepted&&!note)throw Error('กรุณาระบุสิ่งที่ต้องแก้ไขก่อนส่งกลับ');
 if(accepted&&!profile?.image)throw Error('กรุณาเพิ่มไฟล์ลายเซ็นของ '+actor+' ใน Setting ก่อนกดรับ');
 return update(id,r=>{
  assertStage(r,role);
  const item=r.review?.signRequests?.[role];
  if(!item||item.id!==notificationId||item.status!=='pending')throw Error('รายการนี้ดำเนินการแล้วหรือถูกแทนที่');
  if(item.recipient!==actor||user()!==actor)throw Error('รายการนี้ไม่ได้ส่งถึงผู้ใช้ปัจจุบัน');
  if(item.revision!==version(r.review))throw Error('เอกสารถูกแก้ไขแล้ว กรุณาส่ง Check ใหม่');
  const decidedAt=new Date().toISOString(),review={...r.review};
  if(!accepted){
   const recipient=correctionRecipient(role),recipientId=window.GicAccounts.correctionRecipientId(recipient);
   if(!recipientId)throw Error('ไม่พบบัญชีผู้รับแจ้งเตือน '+recipient+' กรุณาตรวจสอบบัญชีผู้ใช้งาน');
   const notice={id:'signature-return:'+item.id,recipientId,role,by:actor,note,createdAt:decidedAt};
   review.correctionNotices=[...(review.correctionNotices||[]),notice];
  }else review.values=acceptedValues(review,role);
  review.signRequests={...review.signRequests,[role]:{...item,actedBy:window.GicAccounts.current()?.username||actor,testAdmin:isTestAdmin(),
   status:accepted?'accepted':'rejected',read:true,decidedAt,signature:accepted?profile.image:null,signer:accepted?actor:null}};
  return {...r,review};
 });
}
window.GicSigning={reportReviewRecord,reviewDecision,meetings,saveMeeting,updateWithAll,isTestAdmin,assertStage,signOwn,signSelf,recipientForRole,correctionRecipient,people,all,update,profiles,profileFor,user,signal,version,send,decide,PROFILE_KEY,USER_KEY};
})();
