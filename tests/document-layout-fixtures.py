from pathlib import Path
import os,re
os.chdir(Path(__file__).resolve().parents[1])
mods=['plan','confirmation','checklist','attendance','major-nc','data-confirmation','report','matrix','impartiality','photo-permission']
apis=['Plan','Confirmation','Checklist','Attendance','MajorNC','DataConfirmation','Report','Matrix','Impartiality','PhotoPermission']
s='<!doctype html><html lang="th"><meta charset="utf-8"><link rel="stylesheet" href="fonts.css">'
s+=''.join('<link rel="stylesheet" href="audit-'+m+'.css?v=313">' for m in mods)
s+='<style>body{background:#e7edf1;margin:20px}.qa-title{font:24px Arial;margin:30px 0}#qa-results{white-space:pre-wrap;background:white;padding:16px}</style><pre id="qa-results"></pre>'
s+=''.join(f'<h2 class="qa-title">{m}</h2><div id="pack-panel-{i}"></div>' for i,m in enumerate(mods))
s+='<script>window.GicImpartialityRegister={documents:()=>({}),mount:()=>{}};window.auditPackEntry="cert:audit-pack";window.qarecord={id:"270001",company:"บริษัท ตัวอย่าง จำกัด",standard:"ISO 22000-2018",address:"123 แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพมหานคร",contactName:"คุณตัวอย่าง ผู้ประสานงาน",auditJobs:{}};window.qajob={number:"2027-0001",status:"confirmed",startDate:"2026-11-26",endDate:"2026-11-26",standards:["ISO 22000-2018"],team:{"Lead Auditor":"นางสาวตัวอย่าง ผู้ตรวจประเมิน"},auditTypes:["stage2"],auditMethods:["On site"],confirmedAt:"2026-11-26T00:00:00Z"};qarecord.auditJobs[0]=qajob;window.GicSigning={update:async(id,fn)=>{qarecord=fn(qarecord);return qarecord;}};</script>'
s+='<script src="audit-workflow.js"></script><script src="audit-checklist-template.js"></script><script src="audit-report-template.js"></script>'
s+=''.join('<script src="audit-'+m+'.js?v=313"></script>' for m in mods)
s+='<script>window.qaErrors=[];'+''.join('try{GicAudit'+a+'.render(qarecord,qajob,0);}catch(e){qaErrors.push("'+a+': "+e.stack);}' for a in apis)
s+='window.qaInitial=[...document.querySelectorAll("textarea,input,select")];window.qaValues=qaInitial.map(n=>n.value);document.getElementById("qa-results").textContent=JSON.stringify({errors:qaErrors,fields:qaInitial.length});</script><script src="document-layout.js?v=313"></script>'
s+='''<button id="qa-check">QA verify retention</button><script>document.getElementById('qa-check').onclick=()=>{const current=[...document.querySelectorAll('textarea,input,select')];document.getElementById('qa-results').textContent=JSON.stringify({errors:qaErrors,initial:qaInitial.length,current:current.length,sameNodes:current.every((n,i)=>n===qaInitial[i]),sameValues:current.every((n,i)=>n.value===qaValues[i])});};</script></html>'''
Path('dist/qa-a4.html').write_text(s)

# Render the request review template too, without connecting to user storage.
r=Path('dist/review.html').read_text()
r=re.sub(r'<script[\s\S]*?</script>','',r)
r=r.replace('id="review-pages" hidden','id="review-pages"')
r=r.replace('</body>','<script>document.querySelectorAll("[hidden]").forEach(e=>e.hidden=false);document.fonts.ready.then(()=>document.querySelectorAll("textarea").forEach(e=>{e.style.height="auto";e.style.height=e.scrollHeight+"px";}));</script><script src="document-layout.js"></script></body>')
Path('dist/qa-review.html').write_text(r)
print('Local QA fixtures created. Remove dist/qa-a4.html and dist/qa-review.html before packaging.')
