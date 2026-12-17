(()=>{
 function render(record,job,slot){
  const host=document.getElementById('pack-panel-7');
  host.replaceChildren();
  GicDriveSteps.mount(host,record,job,slot,'matrix','Audit Matrix');
 }
 window.GicAuditMatrix={render,canLeave:GicDriveSteps.canLeave};
})();
