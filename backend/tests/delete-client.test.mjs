import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../../src/worker.mjs';
import {digest} from '../gic-api.mjs';

test('only a Manager can delete the current client revision and related requests stay intact', async () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../d1/001_shared.sql', import.meta.url), 'utf8'));
  const DB = {prepare(query) {
    const statement = sqlite.prepare(query);
    let params = [];
    return {
      bind(...args){params=args; return this;},
      first:()=>statement.get(...params),
      all:()=>({results:statement.all(...params)}),
      run:()=>({meta:{changes:statement.run(...params).changes}})
    };
  }};
  const api = async (role, action, body) => {
    const session = randomUUID();
    sqlite.prepare('INSERT OR IGNORE INTO users(id,username,role,password_hash,salt) VALUES(?,?,?,?,?)')
      .run(role,role,role,randomUUID(),randomUUID());
    sqlite.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
      .run(digest(session),role,new Date(Date.now()+60000).toISOString());
    const origin = 'https://example.test';
    return worker.fetch(new Request(origin+'/api/gic?action='+action,{
      method:body?'POST':'GET',headers:{Origin:origin,Cookie:'gic_session='+session,'Content-Type':'application/json'},
      body:body && JSON.stringify(body)
    }),{DB});
  };
  const key = '270001', file = {_gicFile:'original'};
  const insert = sqlite.prepare('INSERT INTO records(kind,id,payload) VALUES(?,?,?)');
  insert.run('client',key,JSON.stringify({id:key,company:'Example'}));
  insert.run('request',key,JSON.stringify({id:key,clientId:key,attachment:file}));
  sqlite.prepare("INSERT INTO sequences(name,value) VALUES('client',1)").run();
  const deletion={id:key,expected:1};
  for(const role of ['Admin','Staff','Freelance']){
    assert.equal((await api(role,'delete-client',deletion)).status,403);
  }
  assert.equal((await api('Manager','delete-client',{...deletion,expected:99})).status,409);
  assert.equal((await api('Manager','delete-client',deletion)).status,200);
  assert.equal((await api('Manager','delete-client',deletion)).status,409);
  const boot=await (await api('Manager','bootstrap')).json();
  assert.deepEqual(boot.cache.clients,[]);
  assert.equal(boot.clientSequence,1);
  const {records}=await (await api('Manager','records')).json();
  assert.equal(records[0].clientId,key);
  assert.deepEqual(records[0].attachment,file);
  sqlite.close();
});
