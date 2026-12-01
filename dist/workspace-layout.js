(()=>{
 // Keep page-opening actions pointed at the workspace's own scroll region.
 window.GicWorkspace={scrollTo(...args){const content=document.getElementById('workspace-content');if(content)content.scrollTo(...args);else window.scrollTo(...args);}};
})();
