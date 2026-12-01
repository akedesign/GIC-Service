const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context={window:{},document:{getElementById:()=>null},Intl,Date,Set};vm.createContext(context);vm.runInContext(fs.readFileSync('dist/today-overview.js','utf8'),context);
const {jobsToday,dateKey}=context.window.GicTodayOverview;
assert.equal(dateKey(new Date('2026-11-19T18:00:00Z')),'2026-11-20');
const job={status:'confirmed',startDate:'2026-11-19',endDate:'2026-11-21',team:{Lead:'A',Auditor:'A',Observer:'B'},standards:['GHPs']};
const rows=[{id:1,company:'Company',auditJobs:{a:{...job,number:'1'},b:{...job,status:'draft'},c:{...job,startDate:'2026-11-21'},d:{...job,endDate:'2026-11-19'},e:{...job,number:'2',standards:['HACCP']}}}];
const result=jobsToday(rows,'2026-11-20');
assert.equal(result.length,2);assert.equal(result[0].team.length,2);assert.equal(result[0].company,'Company');assert.equal(jobsToday([],'2026-11-20').length,0);
console.log('Passed: Bangkok date, confirmed-only, multi-day boundaries, separate standards, team deduplication and empty state.');

const label=context.window.GicTodayOverview.timeLabel;
assert.equal(label({mode:'all-day'}),'All day');
assert.equal(label({mode:'timed',startTime:'09:00',endTime:'16:30'}),'09:00 – 16:30');
assert.equal(label({mode:'timed'}),'ไม่ระบุเวลา');
console.log('All-day and timed labels passed.');
