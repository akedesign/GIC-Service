(()=>{
  const shell=document.querySelector('.app-shell');
  const toggle=document.getElementById('sidebar-toggle');
  const groups=document.querySelectorAll('aside nav .nav-item[aria-controls][aria-expanded]');
  if(!shell||!toggle)return;
  const desktop=matchMedia('(min-width:651px)');
  let collapsed=false;
  try{collapsed=localStorage.getItem('gic.sidebar.collapsed')==='true';}catch{}
  document.querySelectorAll('aside .nav-item').forEach(button=>{
    const label=button.querySelector('span:not(.notification-count)')?.textContent.trim();
    if(label){button.setAttribute('aria-label',label);button.title=label;}
  });
  function render(){
    const compact=collapsed&&desktop.matches;
    shell.classList.toggle('sidebar-collapsed',compact);
    toggle.setAttribute('aria-expanded',String(!compact));
    toggle.setAttribute('aria-label',compact?'ขยายเมนู':'ย่อเมนู');
    toggle.title=compact?'ขยายเมนู':'ย่อเมนู';
    if(compact)for(const group of groups){
      document.getElementById(group.getAttribute('aria-controls')).hidden=true;
      group.setAttribute('aria-expanded','false');
    }
  }
  function set(value){collapsed=value;try{localStorage.setItem('gic.sidebar.collapsed',String(value));}catch{}render();}
  toggle.addEventListener('click',()=>set(!collapsed));
  // Expand before the existing submenu click handler opens its children.
  for(const group of groups)group.addEventListener('click',()=>{if(collapsed&&desktop.matches)set(false);},true);
  desktop.addEventListener('change',render);
  render();
})();
