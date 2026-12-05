import assert from 'node:assert/strict';
import {capturePosition} from '../dist/checkin-position.mjs';
const coords={latitude:13.75,longitude:100.5,accuracy:7};
let calls=0;
const device={getCurrentPosition(success,fail,options){
  calls++;
  assert.deepEqual(options,{enableHighAccuracy:true,maximumAge:0,timeout:15000});
  if(calls===1)fail({code:1});
  else success({coords:{...coords,altitude:80,speed:12}});
}};
await assert.rejects(capturePosition(device,false),/HTTPS/);
await assert.rejects(capturePosition(undefined,true),/ยังไม่ได้พิกัด/);
assert.equal(calls,0);
await assert.rejects(capturePosition(device,true),/อนุญาต/);
assert.deepEqual(await capturePosition(device,true),coords);
assert.equal(calls,2);
for(const [code,message] of [[2,/หาตำแหน่งไม่ได้/],[3,/หมดเวลา/]]){
  await assert.rejects(capturePosition({getCurrentPosition(_,fail){fail({code});}},true),message);
}
await assert.rejects(capturePosition({getCurrentPosition(ok){ok({coords:{}});}},true),/ยังไม่ได้พิกัด/);
console.log('PASS one-shot position, retry after denial, timeout, unavailable and invalid fixes');
