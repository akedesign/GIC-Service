import assert from 'node:assert/strict';
import {requestPeriod, nextRequestSerial, requestNumber} from '../dist/request-series.mjs';
import {formatted, validateNumber} from '../dist/company-options.mjs';
const ids=['270001','270002','2701001','2701002','2702001','invalid','impartiality-meeting:test'];
for (const [instant,period] of [
  ['2026-12-10T12:00:00Z','2701'], ['2027-01-31T16:59:59Z','2701'],
  ['2027-01-31T17:00:00Z','2702'], ['2027-12-31T17:00:00Z','2801']
]) assert.equal(requestPeriod(new Date(instant)),period);
assert.equal(requestNumber('2701',nextRequestSerial(['270001'],'2701')),'2701001');
assert.equal(requestNumber('2701',nextRequestSerial(ids,'2701')),'2701003');
assert.equal(nextRequestSerial(ids,'2702'),2);
assert.equal(nextRequestSerial(ids,'2703'),1);
assert.equal(nextRequestSerial(ids,'2701',55),55);
assert.throws(()=>requestNumber('2701',nextRequestSerial(['2701999'],'2701')));
assert.equal(formatted('request:2702',1),'2702001');
assert.throws(()=>validateNumber({kind:'request:2702',next:1000,reason:'test'}));
console.log('PASS monthly request numbering, advance start, Bangkok rollover, legacy IDs, floor and capacity');
