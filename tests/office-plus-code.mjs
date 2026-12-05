import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {codeForPoint,resolveOfficeCode} from '../dist/office-plus-code.mjs';
import {officeSettings} from '../dist/checkin-rules.mjs';
const rows=JSON.parse(await readFile(new URL('../dist/vendor/office-location/thai-areas.json',import.meta.url)));
const areas=async()=>rows;
const location={latitude:13.746,longitude:100.534};
const full=codeForPoint(location),short=full.slice(4);
const pin=await resolveOfficeCode(full.toLowerCase(),()=>{throw Error('full codes must work offline');});
assert(Math.abs(pin.latitude-location.latitude)<0.00002);
assert(Math.abs(pin.longitude-location.longitude)<0.00002);
for(const locality of ['กรุงเทพมหานคร','แขวงปทุมวัน เขตปทุมวัน กรุงเทพมหานคร 10330 ประเทศไทย','Pathum Wan, Bangkok, Thailand']){
  assert.deepEqual(await resolveOfficeCode(short+' '+locality,areas),pin);
}
const samrong=codeForPoint({latitude:13.649,longitude:100.617});
assert.equal((await resolveOfficeCode(samrong.slice(4)+' ตำบลสำโรงเหนือ อำเภอเมืองสมุทรปราการ สมุทรปราการ',areas)).plusCode,samrong);
await assert.rejects(resolveOfficeCode(short,areas),/ชื่อพื้นที่/);
await assert.rejects(resolveOfficeCode('BAD+CODE',areas));
await assert.rejects(resolveOfficeCode(short+' Zurich',areas),/ระบุหมุดเดียว/);
await assert.rejects(resolveOfficeCode(full.slice(6)+' Bangkok',areas),/ระบุหมุดเดียว/);
const saved=officeSettings({role:'Manager'},{operation:'setOffice',office:{...pin,radius:100},expected:0},null);
assert.deepEqual(saved.office,{...pin,radius:100});
console.log('PASS full and Thai/English compound Plus Codes, ambiguous and unknown places, canonical pin persistence:',short,full);
