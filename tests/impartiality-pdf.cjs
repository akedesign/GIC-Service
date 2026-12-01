const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
async function check(count,fail=false){
 const calls=[],status={textContent:'',links:[],append(...links){this.links.push(...links)}},controls=[{disabled:false},{disabled:true}];let frame;
 const pages=Array.from({length:count},(_,i)=>({querySelector(s){return {value:s.includes('_name')?'Person '+i:'DOC-'+i}},cloneNode(){return {outerHTML:'<article class="ci-sheet">Person '+i+'</article>',querySelectorAll(){return []}}}}));
 const host={querySelectorAll(s){return s==='.ci-sheet'?pages:controls}};
 const document={getElementById(){return host},baseURI:'https://test.invalid/',createElement(tag){if(tag==='a')return {style:{},click(){this.clicked=true}};assert.equal(tag,'iframe');return frame={style:{},setAttribute(){},remove(){this.removed=true},contentDocument:{fonts:{load:async()=>{}},querySelectorAll(){return pages}}}},body:{append(f){f.onload()}}};
 const window={addEventListener(){}};
 let source=fs.readFileSync('dist/audit-impartiality.js','utf8').replace('new MutationObserver(',"window.testExport=button=>{current={number:'2027-0002'};return downloadDocument(button);};\nnew MutationObserver(");
 vm.runInNewContext(source,{window,document,MutationObserver:class{observe(){}},GicDocumentPDF:{download:async(pages,name,options)=>{calls.push({pages,name,options});if(fail)throw Error('test failure');return {output(type){assert.equal(type,'blob');return {size:100}}}}},URL:{createObjectURL(){return 'blob:test-pdf'},revokeObjectURL(){}},Intl,Date});
 await window.testExport({closest(){return {querySelector(){return status}}}});
 assert.equal(calls.length,1);assert.equal(calls[0].pages.length,count);
 for(let i=0;i<count;i++)assert(frame.srcdoc.includes('Person '+i));
 assert.equal((frame.srcdoc.match(/class="ci-sheet"/g)||[]).length,count);
 assert(frame.removed);assert.equal(controls[0].disabled,false);assert.equal(controls[1].disabled,true);
 if(fail)assert(status.textContent.includes('test failure'));else assert(status.textContent.includes(count+' ฉบับในไฟล์เดียว'));
 if(!fail){assert.equal(calls[0].options.save,false);assert.equal(status.links.length,2);assert.equal(status.links[0].href,'blob:test-pdf');assert(status.links[0].download.endsWith('.pdf'));assert(status.links[0].clicked);assert.equal(status.links[1].target,'_blank');assert(!status.textContent.includes('ดาวน์โหลด PDF แล้ว'));}
 if(count>1)assert(calls[0].name.includes('รวม '+count+' คน'));
}
(async()=>{await check(1);await check(2);await check(7);await check(2,true);console.log('PASS: 1, 2, 7 declarations exported in one PDF call, all sheets included, controls restored after success/failure');})().catch(e=>{console.error(e);process.exit(1)});
