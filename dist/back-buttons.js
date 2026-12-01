/* Style navigation controls without replacing their content or click handlers. */
(()=>{
 const selector='button,a[href],a[role="button"]';
 function update(control){
  const label=control.textContent.trim();
  const isBack=/^(?:[←‹⟵⮜]\s*)?(?:กลับ|back\b)/i.test(label);
  control.classList.toggle('gic-back-action',isBack);
  if(!isBack)return;
  // Use one crisp CSS arrow instead of a duplicate text arrow.
  const walker=document.createTreeWalker(control,NodeFilter.SHOW_TEXT);
  let node;while((node=walker.nextNode())){if(!node.textContent.trim())continue;const clean=node.textContent.replace(/^(\s*)[←‹⟵⮜]\s*/,'$1');if(clean!==node.textContent)node.textContent=clean;break;}
 }
 function scan(root){if(root.nodeType!==1)return;if(root.matches(selector))update(root);root.querySelectorAll(selector).forEach(update);}
 function start(){scan(document.body);new MutationObserver(records=>{for(const record of records){const element=record.target.nodeType===1?record.target:record.target.parentElement;const control=element?.closest(selector);if(control)update(control);for(const node of record.addedNodes)scan(node);}}).observe(document.body,{subtree:true,childList:true,characterData:true});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
