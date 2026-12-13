import assert from 'node:assert/strict';
import {assignedSites,bangkokDay,eligible,makeCheckin,mapUrl,officeSettings} from '../dist/checkin-rules.mjs';
const now=new Date('2026-12-03T18:00:00Z'),day=bangkokDay(now);
assert.equal(day,'2026-12-04');
const user={id:'staff1',username:'qa',auditName:'Tester',role:'Staff'};
assert(eligible(user));assert(eligible({...user,role:'Admin'}));
for(const role of ['Manager','Freelance'])assert(!eligible({...user,role}));
assert(!eligible({...user,username:'Admin'}));
const job={number:'J1',status:'confirmed',startDate:'2026-12-03',endDate:day,team:{Auditor1:'Tester'}};
const record={id:'R',company:'Site One',auditJobs:{0:job,1:{...job,teamStars:{Auditor1:true}},2:{...job,endDate:'2026-12-03'},3:{...job,status:'draft'},4:{...job,team:{Auditor1:'Other'}}}};
const sites=assignedSites([record,{...record,requestCancellation:true}],user,day,n=>n);
assert.equal(sites.length,1);
const point={latitude:13.7563,longitude:100.5018,accuracy:18.4};
const office={latitude:point.latitude,longitude:point.longitude,radius:100};
const state={day,sites,row:null,office},input={day,expected:0,status:'field',jobKey:sites[0].key,point};
const auditor={...user,id:'auditor1',username:'qa-auditor',role:'Auditor'};
assert(eligible(auditor));
const auditRow=makeCheckin(auditor,{...input,id:user.id},state,now);
assert.equal(auditRow.id,auditor.id);
assert.equal(auditRow.updatedBy,auditor.id);
assert.equal(auditRow.jobNumber,'J1');
assert.equal(makeCheckin(auditor,input,{...state,row:auditRow},now),auditRow);
assert.equal(makeCheckin(auditor,{...input,status:'office'},state,now).officeCheck.distance,0);
assert.throws(()=>makeCheckin(auditor,input,{...state,leave:'sick'},now),/ลางาน/);
const row=makeCheckin(user,{...input,id:'other-user'},state,now);
assert.equal(row.id,user.id);assert.equal(row.location,'Site One');assert.equal(row.jobNumber,'J1');
assert.equal(row.updatedAt,now.toISOString());
assert.equal(makeCheckin(user,input,{...state,row},now),row);
assert.equal(makeCheckin(user,{...input,jobKey:'',location:' Another site '},state,now).location,'Another site');
assert.equal(makeCheckin(user,{...input,status:'office'},state,now).location,'');
for(const patch of [{jobKey:'missing'},{jobKey:'',location:' '},{day:'2026-12-03'},{status:'leave'},{expected:1}]){
  assert.throws(()=>makeCheckin(user,{...input,...patch},state,now));
}
assert.throws(()=>makeCheckin(user,input,{...state,leave:'sick'},now));
assert.deepEqual(row.point,point);
assert.equal(new URL(mapUrl(row.point)).searchParams.get('query'),'13.7563,100.5018');
assert.equal(makeCheckin(user,{...input,status:'office'},state,now).point,undefined);
for(const invalid of [undefined,null,{}, {...point,latitude:91},{...point,longitude:-181},{...point,latitude:'0'},{...point,accuracy:Infinity},{...point,accuracy:-1}]){
  assert.throws(()=>makeCheckin(user,{...input,point:invalid},state,now),/ยังไม่ได้พิกัด/);
  assert.equal(mapUrl(invalid),null);
}
const legacy={...row};delete legacy.point;
assert.equal(makeCheckin(user,input,{...state,row:legacy},now),legacy);
assert.ok(mapUrl({latitude:0,longitude:0,accuracy:0}));
console.log('PASS check-in permissions, Bangkok date, calendar eligibility, leave, identity, retry, conflict and site validation');

const request={...input,status:'office'};
const manager={id:'mgr',role:'Manager'};
const config={operation:'setOffice',office,expected:0};
assert.deepEqual(officeSettings(manager,{operation:'getOffice'},null),{office:null,revision:0});
const saved=officeSettings(manager,config,null);
assert.deepEqual(saved,{office,revision:1});
assert.throws(()=>officeSettings(manager,config,saved),error=>error.status===409);
for(const role of ['Staff','Admin','Auditor','Freelance']){
  assert.throws(()=>officeSettings({role},config,null),error=>error.status===403);
}
for(const invalid of [{radius:0},{radius:-1},{latitude:100},{longitude:NaN},{radius:1.5}]){
  assert.throws(()=>officeSettings(manager,{...config,office:{...office,...invalid}},null));
}
const officeRow=makeCheckin(user,request,state,now);
assert.deepEqual(officeRow.officeCheck,{distance:0,accuracy:18.4,radius:100});
assert.throws(()=>makeCheckin(user,{...request,office}, {...state,office:null},now),/ตั้งค่าพิกัด/);
assert.throws(()=>makeCheckin(user,{...request,point:null},state,now),/ยังไม่ได้พิกัด/);
assert.throws(()=>makeCheckin(user,{...request,point:{...point,latitude:point.latitude+0.02}},state,now),/คุณอยู่ห่างสำนักงาน/);
assert.throws(()=>makeCheckin(user,{...request,point:{...point,accuracy:101}},state,now),/คลาดเคลื่อน/);
assert.throws(()=>makeCheckin(user,{...request,point:{...point,latitude:point.latitude+0.00085,accuracy:10}},state,now),/คลาดเคลื่อน/);
assert.equal(makeCheckin(user,request,{...state,row:officeRow},now),officeRow);
assert.equal(makeCheckin(user,input,{...state,office:null},now).status,'field');
console.log('PASS manager pin, permissions, configuration conflicts, office radius, poor accuracy, legacy records and field independence');
