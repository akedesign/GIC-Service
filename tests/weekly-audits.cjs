const assert=require('node:assert/strict');
global.window={};
global.document={getElementById:()=>null};
require('../dist/job-calendar.js');
require('../dist/today-overview.js');
const {weekOf,jobsInWeek,dateKey,dateRange}=window.GicTodayOverview;
assert.equal(dateKey(new Date('2026-12-13T16:59:59Z')),'2026-12-13');
assert.equal(dateKey(new Date('2026-12-13T17:00:00Z')),'2026-12-14');
const week=weekOf('2026-12-13');
assert.deepEqual(week,{first:'2026-12-07',last:'2026-12-13'});
assert.deepEqual(weekOf(week.first),week);
assert.deepEqual(weekOf('2026-12-14'),{first:'2026-12-14',last:'2026-12-20'});
assert.deepEqual(weekOf('2027-01-01'),{first:'2026-12-28',last:'2027-01-03'});
assert.deepEqual(weekOf('2024-02-29'),{first:'2024-02-26',last:'2024-03-03'});
assert.equal(dateRange(week.first,week.last,true),'7–13 ธันวาคม 2569');
assert.equal(dateRange('2026-12-28','2027-01-03',true),'28 ธันวาคม 2569 – 3 มกราคม 2570');
function job(startDate,endDate,startTime,status='confirmed'){
 return {status,startDate,endDate,startTime,team:{'Lead Auditor':'first','Technical 2':'first',Auditor1:'second',Auditor2:'second',Auditor3:''},mode:startTime?'timed':'all-day'};
}
const rows=[{id:2,company:'Example',auditJobs:{
 previous:job('2026-11-30','2026-12-06'),next:job('2026-12-14','2026-12-17'),
 whole:job('2026-12-01','2026-12-25'),monday:job('2026-12-06','2026-12-07'),
 sunday:job('2026-12-13','2026-12-14'),later:job('2026-12-08','2026-12-08','13:00'),
 earlier:job('2026-12-08','2026-12-08','08:00'),cancel:job('2026-12-08','2026-12-08','','cancelled'),
 draft:job('2026-12-08','2026-12-08','','draft'),invalid:job('2026-12-09','2026-12-08'),
 missing:job('2026-12-09',null),bad:job('2026-11-31','2026-12-10')
}}];
const jobs=jobsInWeek(rows,week);
assert.deepEqual(jobs.map(j=>j.key),['2|whole','2|monday','2|earlier','2|later','2|sunday']);
assert.deepEqual(jobs[0].team,['first','second']);
assert.deepEqual([...jobs[0].teamRoles],[['first',['LA','TE']],['second',['A']]]);
const assignments={'Trainee Auditor':'Pat','Observer 2':'Jan',Technical:'Joe',Auditor3:'Ann',Observer:'Jan'};
assert.deepEqual([...window.GicJobCalendar.teamRoles(assignments)],[['Pat',['PA']],['Jan',['OBS']],['Joe',['TE']],['Ann',['A']]]);
assert.equal(jobs[0].company,'Example');
assert.deepEqual(jobsInWeek([],week),[]);
console.log('PASS: Thai calendar boundaries, overlap, status, sorting and unique team');
