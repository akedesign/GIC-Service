import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assignmentNotificationIds} from '../assignment-notifications.mjs';
test('assignment read receipts authorize assigned accounts only',()=>{
 const contacts=[{id:'a',name:'Ann'},{id:'b',name:'Bee'}];
 const rows=[{id:'r',auditJobs:{1:{number:'1',status:'confirmed',confirmedAt:'2026-12-02',team:{Observer:'Ann'}},2:{number:'2',status:'draft',team:{Technical:'Bee'}}}}];
 const ids=assignmentNotificationIds(rows,{id:'a'},contacts);
 assert.equal(ids.size,1);assert.equal(assignmentNotificationIds(rows,{id:'b'},contacts).size,0);
 assert.equal(assignmentNotificationIds(rows,{id:'x'},contacts).size,0);
 assert.equal(assignmentNotificationIds([{...rows[0],requestCancellation:true}],{id:'a'},contacts).size,0);
 assert.equal(assignmentNotificationIds(rows,{id:'a'},[...contacts,{id:'c',name:'Ann'}]).size,0);
});
