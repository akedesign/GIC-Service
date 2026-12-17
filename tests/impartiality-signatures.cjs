const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require(process.env.JSDOM_PATH||'jsdom');
const w=new JSDOM('<div id="pack-panel-8"></div>',{runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,$=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
for(const name of ['audit-people','signing-identity','audit-impartiality'])w.eval(fs.readFileSync('dist/'+name+'.js','utf8'));
const form=w.GicAuditImpartiality,roster=form.witnessNames;
const team={'Lead Auditor':'Test One',Auditor1:'Test Two'};
const job={number:'qa-001',status:'confirmed',team,auditImpartiality:{fields:{'Lead Auditor_declaration':'none',Auditor1_declaration:'none'}}};
const record={id:'qa',auditJobs:{1:job}};
const contacts=[{id:'qa',name:team['Lead Auditor']},...roster.map((name,i)=>({id:'person'+i,name}))];
contacts[1].name=roster[0].replace('นางสาว','น.ส. ').replace(' ','  ');
contacts[2].name=roster[1].replace('นางสาว','').replace(/ [เแโใไ]?(.)[^ ]+$/,' $1.');
contacts[3].name=roster[2].replace('ฉ','จ');
const profiles={'account:qa':{image:'declarant.png'},'account:person0':{image:'witness-a.png'},'account:person1':{image:'witness-b.png'}};
w.GicSigning={profiles:()=>profiles};w.GicAccounts={auditContacts:()=>contacts};
w.GicAuditPlan={teamRoleKeys:(t,k)=>t[k]?[k]:[],automatic:()=>({number:job.number,company:'QA'})};
w.GicImpartialityRegister={issuedFor:()=>'',issueDate:()=>'17/12/2569',mount(){}};
w.GicCloud={preview:true};
const render=(options={})=>form.render(record,job,1,options);
const pick=(i,name)=>{
 const select=$('select[data-ci-witness$="_witness'+i+'Name"]');
 select.value=name;select.dispatchEvent(new w.Event('change',{bubbles:true}));
};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const identity=w.GicSigningIdentity;
 assert.equal(identity.witnessAccount('Test One'),null);
 assert.equal(identity.witnessAccount(roster[0].split(' ')[0]),null);
 roster.forEach((name,i)=>assert.equal(identity.witnessAccount(name),'person'+i));
 contacts.push({id:'ambiguous',name:roster[0]});
 assert.equal(identity.witnessAccount(roster[0]),null);
 contacts.pop();
 render();
 assert.equal(all('.ci-sheet').length,2);
 assert.equal($('[data-slot=signature] img').getAttribute('src'),'declarant.png');
 assert.equal($('[data-slot=printedName] input').value,'Test One');
 for(const slot of ['signature','witness1','witness2']){
  const box=$('[data-slot='+slot+']');
  assert(Math.abs(parseFloat(box.style.height)*842.04/100-26.4)<.001);
  const below=$('[data-slot='+(slot==='signature'?'printedName':slot+'Name')+']');
  assert(parseFloat(box.style.top)+parseFloat(box.style.height)<=parseFloat(below.style.top));
 }
 pick(1,roster[0]);pick(2,roster[1]);await tick();
 for(const sheet of all('.ci-sheet')){
  for(const [i,image] of [[1,'witness-a.png'],[2,'witness-b.png']]){
   const row=sheet.querySelector('[data-slot=witness'+i+']');
   assert.equal(row.querySelector('img').getAttribute('src'),image);
   assert.equal(row.querySelector('select').value,roster[i-1]);
   assert.equal(sheet.querySelector('[data-slot=witness'+i+'Name]').textContent,roster[i-1]);
  }
 }
 let draft;
 w.GicSigning.update=async(_,fn)=>draft=fn(record);
 await $('.ci-form').onsubmit({preventDefault(){}});
 const saved=draft.auditJobs[1];
 assert.equal(saved.auditImpartiality.fields.Auditor1_witness2Name,roster[1]);
 assert(!JSON.stringify(saved).includes('witness-a.png'));
 form.render(draft,saved,1,{readOnly:true});await tick();
 assert.equal(all('[data-ci-witness]:disabled').length,4);
 assert.equal(all('[data-slot=witness1] img').length,2);
 render();
 pick(1,roster[2]);await tick();
 assert.match($('[data-slot=witness1]').firstElementChild.textContent,/ยังไม่มีลายเซ็น/);
 pick(1,'');assert.equal($('[data-slot=witness1Name]').textContent,'');
 const calls=[];
 w.GicCloud={api:(action,data)=>new Promise(resolve=>calls.push({action,data,resolve}))};
 render();
 pick(1,roster[0]);pick(1,roster[1]);
 assert.equal(calls.length,2);
 assert.equal(calls[0].action,'impartiality-witness');
 assert.equal(calls[0].data.requestId,record.id);
 calls[1].resolve({image:'later.png'});await tick();calls[0].resolve({image:'earlier.png'});await tick();
 assert.equal($('[data-slot=witness1] img').getAttribute('src'),'later.png');
 pick(1,'');assert(!$('.ci-picked'));assert.equal(all('[data-slot=witness1] img').length,0);
 w.close();
 console.log('PASS two-page signatures, native witness selection, unique identities, clearing, missing image, stale response, stored form and read-only copy');
})().catch(e=>{console.error(e);process.exitCode=1;});
