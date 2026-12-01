(()=>{
 const key='gic-service.theme.v1';
 const normalize=value=>value==='dark'?'dark':'light';
 function read(){try{return normalize(localStorage.getItem(key));}catch{return 'light';}}
 function apply(value){const mode=normalize(value);document.documentElement.dataset.theme=mode;document.querySelectorAll('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===mode)));const label=document.getElementById('theme-current');if(label)label.textContent=mode==='dark'?'ดาร์กโหมด':'โหมดปกติ';}
 apply(read());
 function bind(){apply(read());document.querySelectorAll('[data-theme-choice]').forEach(button=>button.addEventListener('click',()=>{const mode=button.dataset.themeChoice;apply(mode);try{localStorage.setItem(key,mode);document.getElementById('theme-message').textContent='';}catch{document.getElementById('theme-message').textContent='เปลี่ยนโหมดแล้ว แต่เบราว์เซอร์ไม่อนุญาตให้จำค่าครั้งถัดไป';}}));}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null)apply(read());});
})();
