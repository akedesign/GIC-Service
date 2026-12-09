import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {annualKey, assignIssuedNumbers} from '../annual-documents.mjs';

test('meetings and audit documents share one annual counter in Bangkok', async () => {
  const sql=new DatabaseSync(':memory:');
  sql.exec('CREATE TABLE sequences(name TEXT PRIMARY KEY, value INTEGER NOT NULL)');
  const db={first:(query,args)=>sql.prepare(query).get(...args)};
  const beforeMidnight='2026-12-31T16:59:59Z', midnight='2026-12-31T17:00:00Z';
  assert.equal(annualKey(beforeMidnight),'impartiality:69');
  const provisional='ส-69-00001';
  const meeting=()=>({kind:'impartiality-meeting',documentNumber:provisional,row:{number:provisional},
    fields:{declarant_documentNumber:provisional},impartialityDocuments:{meeting:{people:{declarant:{number:provisional}}}}});
  const legacy=[{kind:'impartiality-meeting',documentNumber:'ส-69-00018'}];
  const audit={impartialityDocuments:{slot:{people:{lead:{number:provisional,issued:true}}}},
    impartialitySubmissions:{slot:{rows:[{number:provisional,document:{fields:{lead_documentNumber:provisional}}}]}}};
  const first=meeting();
  await Promise.all([assignIssuedNumbers(db,null,first,legacy,beforeMidnight),assignIssuedNumbers(db,null,audit,legacy,beforeMidnight)]);
  assert.equal(first.documentNumber,'ส-69-00019');
  assert.equal(first.row.number,first.fields.declarant_documentNumber);
  assert.equal(audit.impartialitySubmissions.slot.rows[0].document.fields.lead_documentNumber,'ส-69-00020');
  const next=meeting();
  await assignIssuedNumbers(db,null,next,legacy,midnight);
  assert.equal(next.documentNumber,'ส-70-00001');
  await assignIssuedNumbers(db,first,structuredClone(first),legacy,midnight);
  assert.equal(sql.prepare("SELECT value FROM sequences WHERE name='impartiality:70'").get().value,1);
  sql.close();
});
