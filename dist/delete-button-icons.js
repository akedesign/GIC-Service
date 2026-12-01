/* Keep each action's existing handler, permission checks and confirmation flow. */
(()=>{
 const selector='button, a[role="button"]';
 const icon='<svg class="gic-trash-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="gic-trash-lid"><path d="M4 6h16M9 6V3h6v3"/></g><path d="m6 9 1 12h10l1-12M10 10v7M14 10v7"/></svg>';
 function update(button){
  if(button.closest('.evidence-delete'))return;
  const label=button.textContent.trim();
  const isDelete=/^(delete|ลบ(?:มาตรฐาน|ไฟล์|รายการ|คำขอ|บัญชี|งาน)?)(?:\s|$)/i.test(label)||button.matches('.attachment-remove');
  if(!isDelete)return;
  if(button.classList.contains('gic-trash-action')&&button.querySelector('.gic-trash-icon'))return;
  const accessible=button.getAttribute('aria-label')||label||'ลบไฟล์';
  button.classList.add('gic-trash-action');
  button.setAttribute('aria-label',accessible.replace(/^Delete\b/i,'ลบ'));
  if(!button.title)button.title=button.getAttribute('aria-label');
  const text=document.createElement('span');text.className='gic-trash-label';text.textContent=label;
  button.replaceChildren(text);button.insertAdjacentHTML('afterbegin',icon);
 }
 function scan(root){if(root.nodeType!==1)return;if(root.matches(selector))update(root);root.querySelectorAll(selector).forEach(update);}
 function start(){scan(document.body);new MutationObserver(records=>{for(const record of records){const element=record.target.nodeType===1?record.target:record.target.parentElement;const button=element?.closest(selector);if(button)update(button);for(const node of record.addedNodes)scan(node);}}).observe(document.body,{subtree:true,childList:true,characterData:true});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
