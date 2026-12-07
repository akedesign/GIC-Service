import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {archiveDeparting, notificationHistory} from '../notification-history.mjs';

test('a replaced notice stays in the recipient history once, with its send time and without a signature image', async () => {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../d1/001_shared.sql', import.meta.url), 'utf8'));
  const db = {all: (q, args=[])=>sql.prepare(q).all(...args), run:(q,args)=>sql.prepare(q).run(...args)};
  const add = sql.prepare("INSERT INTO users(id,username,role,password_hash,salt,profile) VALUES(?,?,'Admin','unused','unused',?)");
  add.run('one','tester',JSON.stringify({auditName:'นางสาวนิชาภา บุตรน้อย'}));
  add.run('two','another','{}');
  const role='ผู้ทวนสอบคำขอ', createdAt='2026-12-07T01:15:00Z';
  const n={role,id:'notice',sender:'น้ำแข็ง',recipient:'หนู',status:'pending',createdAt};
  const before={id:'270001',company:'Example',_cloudRevision:1,review:{signRequests:{[role]:n}}};
  const after={...before,_cloudRevision:2,review:{signRequests:{[role]:{...n,status:'accepted',signature:'image bytes'}}}};
  await archiveDeparting(db,before,after);
  await archiveDeparting(db,after,null);
  await archiveDeparting(db,before,after);
  const [item,...duplicates]=await notificationHistory(db,'one');
  assert.deepEqual(duplicates,[]);
  assert.equal(item.status,'accepted');
  assert.equal(item.createdAt,createdAt);
  assert.equal(item.id,n.id);
  assert.equal(item.signature,undefined);
  assert.deepEqual(await notificationHistory(db,'two'),[]);
  sql.close();
});
