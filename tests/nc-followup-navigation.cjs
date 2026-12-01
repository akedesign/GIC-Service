const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('dist/audit-status.js','utf8');
const handler=source.match(/button\.onclick=\(\)=>\{if\(options\.onOpenJob\)[\s\S]*?\};td\.append\(button\);/)[0].replace('td.append(button);','');
const clicks=[],opens=[],button={};const context={button,options:{followup:true,onOpenJob:()=>clicks.push('pack-tab-4')},pack:true,j:{requestId:'270002',slot:'3'},window:{auditPackEntry:'status:nc-followup',openAuditPack(...args){opens.push(args)}},document:{getElementById(id){return {click(){clicks.push(id)}}}}};
vm.runInNewContext(handler,context);button.onclick();assert.deepEqual(clicks,['pack-tab-4']);assert.equal(opens.length,0);
delete context.options.onOpenJob;button.onclick();assert.deepEqual(opens,[['270002','3',4]]);
context.window.auditPackEntry='status:audit-report';button.onclick();assert.deepEqual(opens[1],['270002','3',6]);
console.log('PASS: nested NC Job opens deficiency tab without reopening; outer NC list opens correct Job deficiency report; report route preserved');
