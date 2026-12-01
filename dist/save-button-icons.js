/* Decorate save and PDF upload actions without replacing their labels or event handlers. */
(()=>{
  const selector='button, a[role="button"]';
  function update(button){
    if(button.classList.contains('pdf-motion'))return;
    const label=button.textContent.trim();
    button.classList.toggle('gic-save-action',/บันทึก|\bsave\b/i.test(label));
    button.classList.toggle('gic-upload-pdf-action',/upload\s*pdf|อั[ปพ]โหลด\s*pdf/i.test(label));
  }
  function scan(root){
    if(root.nodeType!==1)return;
    if(root.matches(selector))update(root);
    root.querySelectorAll(selector).forEach(update);
  }
  function start(){
    scan(document.body);
    new MutationObserver(records=>{
      const buttons=new Set();
      for(const record of records){
        const element=record.target.nodeType===1?record.target:record.target.parentElement;
        const button=element?.closest(selector);
        if(button)buttons.add(button);
        for(const node of record.addedNodes)scan(node);
      }
      buttons.forEach(update);
    }).observe(document.body,{subtree:true,childList:true,characterData:true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
