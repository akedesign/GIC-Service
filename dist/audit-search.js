(()=>{
const normalize=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/[‐‑‒–—−]/g,'-').trim();
const numbers=record=>Object.values(record.auditJobs||{}).map(job=>job.number).filter(Boolean);
function matches(record,query){const q=normalize(query);return !!q&&numbers(record).some(n=>normalize(n).includes(q));}
function jobs(records,query){const q=normalize(query);if(!q)return [];return records.flatMap(record=>Object.entries(record.auditJobs||{}).filter(([,job])=>job.number&&normalize(job.number).includes(q)).map(([slot,job])=>({...job,slot,requestId:record.id,clientId:record.clientId,company:job.company||record.company||''})));}
const api={normalize,numbers,matches,jobs};
if(typeof window!=='undefined')window.GicAuditSearch=api;
if(typeof module!=='undefined')module.exports=api;
})();
