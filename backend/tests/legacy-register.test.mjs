import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {legacyRegister} from '../legacy-register.mjs';
import {context} from '../policy.mjs';

const sheet = {
  name:'test.xlsx',sheet:'1',columns:Array.from({length:40},(_,i)=>i<26?String.fromCharCode(65+i):'A'+String.fromCharCode(39+i)),
  headers:[Object.assign(Array(19).fill(null),{2:'Company name',9:'standard',13:'Certification No',18:'Audit Status'}),[],[]],
  meta:[],colors:{},merged:{},notes:[],rows:[{i:8,values:['1',null,'Test Company']}]
};
function setup(){
  let object=null;
  const bucket={
    get: async()=>object,
    put:async(key,bytes,{onlyIf})=>{
      if(onlyIf instanceof Headers){
        assert.equal(onlyIf.get('If-None-Match'),'*');
        if(object)return null;
      }else if(object?.etag!==onlyIf.etagMatches)return null;
      object={etag:createHash('md5').update(bytes).digest('hex'),json:()=>JSON.parse(new TextDecoder().decode(bytes))};
      return object;
    }
  };
  return (role,input={})=>{
    const who={id:'id-'+role,role,username:role};
    return legacyRegister(bucket,who,context(who,{},[]).GicPermissions,{operation:'read',account:who.id,...input});
  };
}
test('Manager import is available to Admin and retains the whole first sheet',async()=>{
  const api=setup();
  assert.equal((await api('Admin')).data,null);
  const first={operation:'replace',data:sheet,revision:null};
  const {revision}=await api('Manager',first);
  assert.deepEqual(await api('Admin'),{data:sheet,revision});
  await assert.rejects(api('Admin',first),{status:409});
  const updated={...sheet,name:'second.xlsx'};
  await api('Manager',{...first,revision,data:updated});
  await assert.rejects(api('Manager',{...first,revision}),{status:409});
  await assert.rejects(api('Manager',{...first,revision,data:{}}),{status:400});
  assert.deepEqual((await api('Admin')).data,updated);
});
test('blocked roles and stale sessions cannot retrieve or replace the register',async()=>{
  const api=setup();
  for(const role of ['Staff','Freelance','Auditor']){
    await assert.rejects(api(role),{status:403});
    await assert.rejects(api(role,{operation:'replace',data:sheet,revision:null}),{status:403});
  }
  await assert.rejects(api('Admin',{account:'id-Manager'}),{status:403});
  await assert.rejects(legacyRegister(null,{id:'1',role:'Admin'},{canRenewals:()=>false},{account:'1',operation:'read'}),{status:403});
});
