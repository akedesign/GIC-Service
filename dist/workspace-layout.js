(()=>{
  window.GicWorkspace = {
    scrollTo(...args) {
      const content = document.getElementById('workspace-content');
      const target = content && getComputedStyle(content).overflowY === 'visible'
        ? content.closest('.app-shell') : content;
      (target || window).scrollTo(...args);
    }
  };
})();
