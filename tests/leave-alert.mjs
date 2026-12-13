import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {changeLeave, leaveNotices} from '../dist/leave-rules.mjs';

const user={id:'staff-1',username:'employee'};
const input={operation:'save',type:'sick',start:'2026-12-10',end:'2026-12-11',note:'private'};
const saved=changeLeave([],input);
const [sick]=leaveNotices(saved,user);
assert.equal(sick.id,'leave:'+user.id+':'+saved[0].id);
assert.ok(!('note' in sick));
assert.equal(leaveNotices([{...saved[0],createdAt:undefined}],user).length,0);
assert.throws(()=>changeLeave(saved,input));
assert.equal(leaveNotices(changeLeave(saved,{operation:'cancel',id:saved[0].id}),user).length,0);
const [personal]=leaveNotices(changeLeave([],{...input,type:'personal'}),user);

const store=()=>{const entries=new Map();return {getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};};
const localStorage=store(),played=[];
const source=await readFile(new URL('../dist/notification-voice.js',import.meta.url),'utf8');
let role='Staff';
let unread=[personal,sick];
function launch(id='test'){
  const handlers={};
  const window={GicAccounts:{current:()=>({id,role})},GicNotifications:{items:()=>unread},
    addEventListener:(n,fn)=>{handlers[n]=fn;}};
  const toggle={
    contains:target=>{
      if (target===window) throw new TypeError('Window is not a DOM node');
      return target===toggle;
    },
    addEventListener:(name,fn)=>{handlers[name]=fn;},
    setAttribute:(name,value)=>{handlers[name]=value;},
    querySelector:()=>handlers
  };
  handlers.notify=()=>handlers['gic-notifications-change']({type:'gic-notifications-change',target:window});
  class Audio {
    pause(){this.paused=true;handlers.stopped=true;}
    paused=true;
    getAttribute(){return this.src;}
    addEventListener(event,handler){if(event==='ended')handlers.finish=()=>{this.paused=true;return handler();};}
    async play(){assert.ok(this.paused);this.paused=false;played.push(this.src);}
  }
  vm.runInNewContext(source,{window,document:{getElementById:()=>toggle,addEventListener(){},hidden:false},Audio,navigator:{},
    localStorage,sessionStorage:store(),queueMicrotask});
  return handlers;
}
let handlers=launch();
await new Promise(setImmediate);
assert.equal(played.length,0);
role='Manager';
unread.push({id:'existing-notice'});
await handlers.notify();
await new Promise(setImmediate);
assert.deepEqual(played,['assets/leave-personal-th.mp3?v=lively-1']);
await handlers.finish();
await handlers.finish();
assert.deepEqual(played,['assets/leave-personal-th.mp3?v=lively-1','assets/leave-sick-th.mp3?v=lively-1','assets/notification-th.mp3?v=483']);
unread=[personal,sick];
handlers=launch();
await new Promise(setImmediate);
assert.equal(played.length,3);
console.log('Leave notification types, privacy, queued speech, existing notices and reload passed');

unread=[{id:'message-1',read:false}];
handlers=launch('manager-a');
await new Promise(setImmediate);
assert.equal(handlers['aria-checked'],'true');
assert.equal(played.length,4);
handlers.click();
assert.equal(handlers.stopped,true);
assert.equal(handlers.textContent,'ปิดเสียง');
unread.push(sick,personal,{id:'message-2',read:false});
const unchanged=structuredClone(unread);
await handlers.notify();
handlers=launch('manager-a');
await new Promise(setImmediate);
assert.equal(handlers['aria-checked'],'false');
assert.equal(played.length,4);
handlers.click();
assert.equal(handlers.textContent,'เปิดเสียง');
await handlers.notify();
assert.equal(played.length,4);
assert.deepEqual(unread,unchanged);
unread.push({id:'message-3'});
await handlers.notify();
assert.equal(played.length,5);
const secondTab=launch('manager-a');
await new Promise(setImmediate);
handlers.click();
secondTab.storage({key:'gic-service.notification-sound.v1.manager-a',newValue:'off'});
assert.equal(secondTab['aria-checked'],'false');
assert.equal(secondTab.stopped,true);
unread=[];
for (role of ['Admin','Auditor','Staff','Freelance']) {
  const other=launch('user-'+role);
  assert.equal(other['aria-checked'],'true');
  other.click();
  assert.equal(launch('user-'+role)['aria-checked'],'false');
}
console.log('PASS sound preference, immediate stop, no replay, unread state, reload, tabs and account isolation');
