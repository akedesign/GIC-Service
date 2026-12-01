import {JSDOM,ResourceLoader,VirtualConsole} from 'jsdom';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
const session=JSON.parse(readFileSync('/workspace/scratch/f67eb98594d1/gic-test-session.json','utf8'));
const errors=[];
class LocalResources extends ResourceLoader {fetch(url){const path=new URL(url).pathname;if(/\.(js|css)$/.test(path)){try{return Promise.resolve(readFileSync(new URL('../../dist'+path,import.meta.url)));}catch(e){errors.push(e.message);}}return null;}}
const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/Not implemented|Could not parse CSS/.test(e.message))errors.push(e.message);});
const dom=new JSDOM(readFileSync(new URL('../../dist/dashboard.html',import.meta.url),'utf8'),{url:session.url+'/dashboard.html',runScripts:'dangerously',resources:new LocalResources(),pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.ReadableStream=ReadableStream;w.TransformStream=TransformStream;w.WritableStream=WritableStream;w.setInterval=()=>0;w.Request=Request;w.Response=Response;w.Headers=Headers;w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.crypto.randomUUID=webcrypto.randomUUID.bind(webcrypto);w.ResizeObserver=class{observe(){}disconnect(){}};w.IntersectionObserver=class{observe(){}disconnect(){}};
 w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});w.document.fonts={ready:Promise.resolve(),addEventListener(){}};w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLElement.prototype.scrollTo=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.navigator.locks={request:async(_n,fn)=>fn()};w.fetch=(url,options={})=>fetch(new URL(url,session.url),{...options,headers:{...options.headers,Origin:session.url,Cookie:Object.entries(session.cookies).map(([k,v])=>k+'='+v).join('; ')}});
}});
const started=Date.now();while(!dom.window.document.querySelector('.cloud-storage-status')&&Date.now()-started<60000)await new Promise(r=>setTimeout(r,200));
console.log(JSON.stringify({loaded:!!dom.window.GicSigning,user:dom.window.GicAccounts?.current()?.username,status:dom.window.document.querySelector('.cloud-storage-status')?.textContent,errors}));
if(!dom.window.GicSigning||errors.length)process.exitCode=1;
await new Promise(r=>setTimeout(r,8000));process.exit(process.exitCode||0);
