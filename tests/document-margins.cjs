const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const dir=path.join(__dirname,'../dist');
for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.css'))){const css=fs.readFileSync(path.join(dir,name),'utf8');if(!css.includes('document-typography.css'))continue;const rules=[...css.matchAll(/@page\{([^}]+)\}/g)];assert(rules.length,name+' must declare page margins');for(const [,r] of rules)assert(r.includes('margin:25mm 20mm 20mm 30mm'),name+' incorrect print margins');}
let added=0,images=[],crops=[],paused=0,resumed=0,paginated=0;const context={drawImage(...a){crops.push(a)},getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4).fill(255)}}};const doc={fonts:{ready:Promise.resolve()},images:[],createElement(){return {width:0,height:0,getContext:()=>context,toDataURL:()=>''}}};const source={width:420,height:1400};const window={GicDocumentLayout:{pause(){paused++},resume(){resumed++},paginateAll(){paginated++}},html2canvas:async()=>source,jspdf:{jsPDF:class{addPage(){added++}addImage(...a){images.push(a)}save(){}}}};
vm.runInNewContext(fs.readFileSync(path.join(dir,'document-pdf.js'),'utf8'),{window,document:{createElement(){return {}},head:{append(n){n.onload()}}},Promise,Error});
(async()=>{await window.GicDocumentPDF.download([{ownerDocument:doc}],'margin-test');assert(added>=1);assert.deepEqual(crops[0].slice(1,5),[60,50,320,1310]);for(const a of images){assert.deepEqual(a.slice(2,5),[30,25,160]);assert(a[5]<=252);}assert(Math.abs(images.reduce((s,a)=>s+a[5],0)-655)<1);assert.equal(paused,1);assert.equal(resumed,1);assert.equal(paginated,1);
added=0;images=[];source.height=594;
const frames=[{ownerDocument:doc},{ownerDocument:doc}];
await window.GicDocumentPDF.download([{ownerDocument:doc,classList:{contains:()=>true},querySelectorAll:()=>frames}],'frames',{save:false});
assert.equal(added,1);assert.equal(images.length,2);assert.equal(resumed,2);
window.html2canvas=async()=>{throw Error('capture failed')};
await assert.rejects(window.GicDocumentPDF.download(frames,'failure'),/capture failed/);assert.equal(paused,resumed,'layout resumes even on PDF failure');
console.log('11 print styles, multi-page PDF margins, physical page flattening and capture recovery passed');})();
