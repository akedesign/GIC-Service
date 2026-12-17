const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// Exercise the current FM-24-04 template export, including after a Drive step changed.
async function check(count,fail=false){
 const {PDFDocument}=await import('../dist/vendor/pdf-template-lib.mjs');
 const status={textContent:'',links:[],append(...links){this.links.push(...links)}};
 const controls=[{disabled:false},{disabled:true}],names=[],files=[],ink=[],printed=[],witnesses=[];
 const pages=Array.from({length:count},(_,i)=>{
  const name='Person '+i;
  let ready=false;
  const witness={hasAttribute:key=>key==='data-ci-signature',querySelector:()=>ready?{decode:async()=>{},naturalWidth:240,naturalHeight:100}:null};
  witnesses.push({witness,finish:()=>{ready=true;}});
  return {
   querySelector(s){return {value:s.includes('_name')?name:'DOC-'+i};},
   querySelectorAll(){return [
    {dataset:{slot:'name'},matches:()=>false,firstElementChild:{value:name,hasAttribute:()=>false}},
    {dataset:{slot:'witness1'},firstElementChild:witness},
    {dataset:{slot:'witness1Name'},matches:()=>true,firstElementChild:{textContent:'Witness',hasAttribute:()=>false}}
   ];}
  };
 });
 const host={querySelectorAll:s=>s==='.ci-sheet'?pages:controls};
 const document={
  getElementById:()=>host,fonts:{load:async()=>{}},
  createElement(tag){
   if(tag==='a')return {style:{},click(){this.clicked=true}};
   assert.equal(tag,'canvas');
   return {
    getContext:()=>({scale(){},measureText:()=>({width:100}),fillText(text,x,y){if(text==='Witness')printed.push(y);else names.push(text);},drawImage(image,x,y,width,height){ink.push({y,height});}}),
    toDataURL:()=>'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
   };
  }
 };
 const window={addEventListener(){}};
 const source=fs.readFileSync('dist/audit-impartiality.js','utf8')
  .replace("await import('./vendor/pdf-template-lib.mjs')","lib")
  .replace('new MutationObserver(',"window.loadingInk=loadingInk;window.testFingerprint=fingerprint;window.testExport=button=>{current={number:'2027-0002'};return downloadDocument(button);};\nnew MutationObserver(");
 const fetch=async path=>{
  if(fail)throw Error('test failure');
  return {ok:true,arrayBuffer:async()=>fs.readFileSync('dist/'+path)};
 };
 const env={window,document,GicSigningIdentity:{witnessNames:[]},lib:{PDFDocument},fetch,Blob,MutationObserver:class{observe(){}},
  URL:{createObjectURL(blob){files.push(blob);return 'blob:test-pdf'},revokeObjectURL(){}},Intl,Date};
 // Keep PDF page arrays in the same realm as the template library.
 vm.compileFunction(source,Object.keys(env))(...Object.values(env));
 const job={number:'2027-0002'};
 assert.equal(window.testFingerprint(job),window.testFingerprint({...job,driveSteps:{attendance:{at:'2026-12-17T03:00:00.000Z'}}}));
 for(const {witness,finish} of witnesses)window.loadingInk.set(witness,{then(resolve){finish();resolve();}});
 await window.testExport({closest(){return {querySelector(){return status}}}});
 assert.equal(controls[0].disabled,false);assert.equal(controls[1].disabled,true);
 if(fail){assert.match(status.textContent,/test failure/);assert.equal(files.length,0);return;}
 assert.equal(files.length,1,status.textContent);
 const pdf=await PDFDocument.load(await files[0].arrayBuffer());
 assert.equal(pdf.getPageCount(),count);
 assert.equal(ink.length,count);
 assert.equal(printed.length,count);
 ink.forEach(({y,height},i)=>{
  assert(Math.abs(height-26.4)<.001);
  assert(Math.abs(y+height-747.6)<.001);
  assert(printed[i]>y+height);
 });
 assert.deepEqual(names,pages.map((_,i)=>'Person '+i));
 assert(status.textContent.includes(count+' ฉบับในไฟล์เดียว'));
 assert.equal(status.links.length,2);assert.equal(status.links[0].href,'blob:test-pdf');
 assert(status.links[0].download.endsWith('.pdf'));assert(status.links[0].clicked);
 assert.equal(status.links[1].target,'_blank');assert(!status.textContent.includes('ดาวน์โหลด PDF แล้ว'));
 if(count>1)assert(status.links[0].download.includes('รวม '+count+' คน'));
}
(async()=>{await check(1);await check(2);await check(7);await check(2,true);console.log('PASS declaration PDFs with 1, 2, 7 pages, form revision and error recovery');})().catch(e=>{console.error(e);process.exit(1)});
