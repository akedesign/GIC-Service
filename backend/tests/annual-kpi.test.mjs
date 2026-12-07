import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createDb} from '../d1-db.mjs';
import {digest} from '../gic-api.mjs';
import {annualKpi,recordWithWork,savePresenceWithHistory} from '../annual-kpi.mjs';
import worker from '../../src/worker.mjs';
import model from '../../dist/kpi-model.js';
test('authenticated Manager-only API with employee-attributed, transactional retained work records',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(new URL('../d1/001_shared.sql',import.meta.url),'utf8'));
  const raw={prepare(sql){
    const statement=sqlite.prepare(sql);let params=[];
    return {bind(...p){params=p;return this;},run(){return {meta:{changes:statement.run(...params).changes}};},first(){return statement.get(...params);},all(){return {results:statement.all(...params)};}};
  },async batch(statements){sqlite.exec('BEGIN');try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  const db=createDb(raw),manager={id:'m',username:'M',role:'Manager'},staff={id:'p',username:'P',role:'Staff'};
  for(const [id,role] of [['m','Manager'],['p','Staff'],['a','Admin'],['f','Freelance']]){
    sqlite.prepare('INSERT INTO users(id,username,role,password_hash,salt) VALUES(?,?,?,?,?)').run(id,id,role,'unused','unused');
    sqlite.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(digest(id),id,'2099-12-31');
  }
  async function api(id,operation){return worker.fetch(new Request('https://example.test/api/gic?action=annual-kpi',{method:'POST',headers:{Origin:'https://example.test',Cookie:'gic_session='+id,'Content-Type':'application/json'},body:JSON.stringify({operation,year:'2026',role:'Manager'})}),{DB:raw});}
  for(const operation of ['list','attendance','assign']){
    for(const id of ['a','f','p'])assert.equal((await api(id,operation)).status,403);
    assert.equal((await api('no-session',operation)).status,401);
  }
  const at=new Date().toISOString(),r={id:'270001',createdAt:at,auditJobs:{1:{status:'confirmed',number:'JOB-1'}}};
  sqlite.prepare("INSERT INTO records(kind,id,payload) VALUES('request',?,?)").run(r.id,JSON.stringify(r));
  const snapshot=await annualKpi(db,manager,{operation:'list'});
  const request={operation:'assign',employee:'p',job:snapshot.jobs[0].key,phase:'plan',due:model.day(at)};
  await annualKpi(db,manager,request); await assert.rejects(annualKpi(db,manager,request));
  const submitted=structuredClone(r);submitted.auditJobs[1].auditPlanSubmittedAt=at;
  const changeTime=new Date(Date.now()+1000).toISOString();
  const sql="UPDATE records SET payload=?,revision=2 WHERE kind='request' AND id=? AND revision=1";
  assert.equal(await recordWithWork(db,sql,[JSON.stringify(submitted),r.id],r,submitted,staff,changeTime),1);
  assert.equal(await recordWithWork(db,sql,[JSON.stringify(submitted),r.id],r,submitted,staff,changeTime),0);
  const row={id:'p',day:model.day(at),updatedAt:at,updatedBy:'p',status:'field',source:'checkin',point:{latitude:1,longitude:2}};
  await savePresenceWithHistory(db,'INSERT INTO settings(key,payload) VALUES(?,?)',['team-presence:'+row.day+':p',JSON.stringify(row)],row,staff);
  const result=await (await api('m','list')).json();
  assert.equal(result.events.filter(e=>e.kind==='submit').length,1);
  assert.equal(result.events.filter(e=>e.label.includes('เช็กอิน')).length,1);
  assert(!JSON.stringify(result).includes('latitude'));
  assert.equal(model.report(result,row.day.slice(0,4),'p',row.day).totals.done,1);
  const attendance=await annualKpi(db,manager,{operation:'attendance',year:row.day.slice(0,4)});
  assert.deepEqual(attendance.rows.map(e=>({...e})),[{id:'p',day:row.day,status:'field'}]);
  sqlite.exec("DELETE FROM records");
  assert.equal((await annualKpi(db,manager,{operation:'list'})).events.filter(e=>e.kind==='submit').length,1);
  sqlite.close();
});
