import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {context} from '../policy.mjs';
const owner={id:'owner',username:'akedesign',role:'Manager'};
test('six customer states retain legacy meaning and record every transition',()=>{
 const H=context(owner).GicClientHistory;
 assert.equal(H.status({}), 'active');
 assert.equal(H.status({status:'cancelled',jobCancelled:true}), 'cancel-job');
 assert.equal(H.status({status:'cancelled'}), 'cancelled');
 let row=H.initialize({id:'270001',company:'Example'},owner,'2026-12-01T00:00:00Z');
 assert.equal(row.status,'pending');assert.equal(row.history[0].statusLabel,'รอดำเนินการ');
 for(const [i,key] of Object.keys(H.labels).slice(1).entries()){
  const previous=row,now=`2026-12-01T0${i+1}:00:00Z`;
  row=H.update(row,{status:key==='cancel-job'?'cancelled':key,jobCancelled:key==='cancel-job'},owner,now);
  assert.equal(H.status(row),key);assert.equal(row.history.at(-1).statusLabel,H.labels[key]);
  assert.equal(row.history.at(-1).occurredAt,now);assert.equal(row.history.length,previous.history.length+1);
 }
 assert.equal(H.update(row,{company:'Renamed'},owner).history.length,row.history.length);
});
test('registry and overview count six mutually exclusive states across all pages',async()=>{
 const dom=new JSDOM(readFileSync('dist/dashboard.html','utf8'),{runScripts:'outside-only',url:'https://example.test/dashboard.html'}),w=dom.window;
 const rows=['pending','active','suspended','cancelled','revoked','cancel-job','active','active','active','active','active','active'].map((key,i)=>({id:'27'+String(i+1).padStart(4,'0'),company:'Client '+i,address:'Bangkok',status:key==='cancel-job'?'cancelled':key,jobCancelled:key==='cancel-job'}));
 w.GicCloud={cacheGet:()=>JSON.stringify(rows)};
 w.GicPermissions={canViewDataOverview:()=>true};
 w.GicSigning={all:async()=>[]};
 w.eval(readFileSync('dist/client-history.js','utf8'));
 const source=readFileSync('dist/dashboard.js','utf8');w.eval(source.slice(0,source.indexOf('function showPage(')));
 w.eval(readFileSync('dist/data-overview.js','utf8'));await w.renderClients();await w.GicDataOverview.render();
 assert.equal(w.document.querySelectorAll('.client-summary > .client-summary-item').length,6);
 for(const key of Object.keys(w.GicClientHistory.labels)){
  const expected=key==='active'?7:1;
  assert.equal(w.document.getElementById(key+'-client-count').textContent,String(expected));
  assert.equal(w.document.getElementById('overview-'+key).textContent,String(expected));
 }
 const menus=w.document.querySelectorAll('.client-status-menu');assert.equal(menus.length,10);
 for(const menu of menus){assert.equal(menu.querySelectorAll('button').length,6);assert.equal(menu.querySelectorAll('[aria-pressed="true"]').length,1);}
 rows[0].status='suspended';await w.renderClients();await w.GicDataOverview.render();
 assert.equal(w.document.getElementById('pending-client-count').textContent,'0');
 assert.equal(w.document.getElementById('suspended-client-count').textContent,'2');
 assert.equal(w.document.getElementById('overview-total').textContent,'12');
 dom.window.close();
});
