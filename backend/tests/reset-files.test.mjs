import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createDb} from '../d1-db.mjs';
import {resetJobs} from '../reset-jobs.mjs';
import {drainCleanup} from '../reset-files.mjs';

const manager={id:'mgr',role:'Manager'};
const now=new Date('2026-12-12T04:00:00Z');
function setup(t){
  const sql=new DatabaseSync(':memory:');
  t.after(()=>sql.close());
  sql.exec(readFileSync(new URL('../d1/001_shared.sql',import.meta.url),'utf8'));
  const raw={
    prepare(query){
      const stmt=sql.prepare(query);
      let args=[];
      return {
        bind(...values){args=values;return this;},
        run(){return {meta:stmt.run(...args)};},
        all(){return {results:stmt.all(...args)};},
        first(){return stmt.get(...args);}
      };
    },
    batch(items){
      sql.exec('BEGIN');
      try{const results=items.map(item=>item.run());sql.exec('COMMIT');return results;}
      catch(e){sql.exec('ROLLBACK');throw e;}
    }
  };
  sql.exec(`INSERT INTO users(id,username,role,password_hash,salt,profile)
    VALUES('mgr','test','Manager','test','test','{"avatar":"keep-avatar"}');
    INSERT INTO records(kind,id,payload) VALUES
    ('request','job','{"_gicFile":"job-pdf"}'),('client','client','{"_gicFile":"keep-client"}');
    INSERT INTO settings(key,payload) VALUES ('profile:mgr','{"signature":"keep-signature"}');`);
  const bucket={objects:new Set(),calls:[],async delete(keys){
    assert.ok(keys.length<=500);
    this.calls.push(keys);
    for (const key of keys)this.objects.delete(key);
  }};
  function add(id,path='gic/mgr/'+id+'/file.pdf',verified=1){
    sql.prepare('INSERT INTO files(id,owner_id,pathname,name,mime,size,verified) VALUES(?,?,?,?,?,?,?)')
      .run(id,'mgr',path,'file.pdf','application/pdf',123,verified);
    bucket.objects.add(path);
  }
  const db=createDb(raw);
  const reset=(generation=0,user=manager)=>resetJobs(db,user,generation,true,now,bucket);
  return {sql,db,add,bucket,reset};
}
test('reset removes current and legacy job objects, retains unrelated files, clients, people and signatures',async t=>{
 const {sql,add,bucket,reset}=setup(t);
 for(const id of ['job-pdf','keep-avatar','keep-client','keep-signature'])add(id);
 add('outside','other/data/file.pdf');
 for(let i=0;i<18;i++)add('old-'+i);
 add('interrupted',undefined,0);
 const result=await reset();
 assert.deepEqual(result.cleanup,{pending:false,removed:20});
 assert.equal(bucket.objects.size,4);
 assert.deepEqual(sql.prepare('SELECT id FROM files ORDER BY id').all().map(v=>v.id),['keep-avatar','keep-client','keep-signature','outside']);
 assert.deepEqual(sql.prepare('SELECT kind FROM records').all().map(v=>v.kind),['client']);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM users').get().n,1);
 assert.equal(sql.prepare("SELECT payload FROM settings WHERE key='profile:mgr'").get().payload,'{"signature":"keep-signature"}');
 add('new');
 await assert.rejects(reset(0),{status:409});
 assert.equal(bucket.calls.length,1);
 assert.equal(bucket.objects.size,5);
});
test('no R2 delete without Manager permissions, binding or a committed transaction',async t=>{
 const {sql,add,bucket,reset,db}=setup(t);
 add('job-pdf');
 await assert.rejects(reset(0,{role:'Staff'}),{status:403});
 await assert.rejects(resetJobs(db,manager,0,true,now),{status:503});
 sql.exec("CREATE TRIGGER fail_reset BEFORE INSERT ON settings WHEN NEW.key='job-reset' BEGIN SELECT RAISE(ABORT,'rollback'); END;");
 await assert.rejects(reset(),/rollback/);
 assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM records WHERE kind='request'").get().n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM files').get().n,1);
 assert.equal(bucket.calls.length,0);
});
test('partial R2 failure is retryable and cannot delete files from the next job',async t=>{
 const {sql,db,add,bucket,reset}=setup(t);
 for(let i=0;i<503;i++)add('test-'+i);
 const del=bucket.delete.bind(bucket);
 bucket.delete=async keys=>{if(keys.length<500)throw Error('offline');await del(keys);};
 const result=await reset();
 assert.deepEqual(result.cleanup,{pending:true,removed:500});
 assert.equal(JSON.parse(sql.prepare("SELECT payload FROM settings WHERE key='job-reset'").get().payload).pending,true);
 add('new-job');
 bucket.delete=del;
 assert.deepEqual(await drainCleanup(db,bucket,1),{pending:false,removed:3});
 assert.deepEqual([...bucket.objects],['gic/mgr/new-job/file.pdf']);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM job_file_cleanup').get().n,0);
 assert.equal(sql.prepare("SELECT payload FROM settings WHERE key='job-reset'").get().payload,'{}');
 assert.deepEqual((await reset(1)).cleanup,{pending:false,removed:1});
});
