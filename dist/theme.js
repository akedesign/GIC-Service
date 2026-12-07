(() => {
  const key = 'gic-service.theme.v1';
  const glassKey = 'gic-service.sidebar-glass.v1';
  const names = {light:'โหมดสว่าง', dark:'โหมดมืด', gold:'ทองแชมเปญ'};
  function read() {
    try {
      const mode = localStorage.getItem(key);
      return {mode: Object.hasOwn(names, mode) ? mode : 'light', glass: localStorage.getItem(glassKey) === '1'};
    } catch { return {mode:'light', glass:false}; }
  }
  let saved = read();
  function apply({mode, glass}) {
    const root = document.documentElement;
    root.dataset.theme = mode;
    root.toggleAttribute('data-glass-sidebar', glass);
    const label = document.getElementById('theme-current');
    if (label) label.textContent = names[mode];
    const header = document.getElementById('header-theme');
    if (header) header.title = 'เลือกธีม · ' + names[mode];
  }
  apply(saved);
  function bind() {
    apply(saved);
    const dialog = document.getElementById('appearance-dialog');
    if (!dialog) return;
    const choices = [...dialog.querySelectorAll('input[type=radio]')];
    const glass = dialog.querySelector('[role=switch]');
    const message = dialog.querySelector('.look-message');
    const selection = () => ({mode: choices.find(input => input.checked).value, glass: glass.checked});
    document.querySelectorAll('[data-appearance-open]').forEach(button => button.addEventListener('click', () => {
      if (dialog.open) return;
      choices.forEach(input => {input.checked = input.value === saved.mode;});
      glass.checked = saved.glass;
      message.hidden = true;
      dialog.showModal();
      choices.find(input => input.checked).focus();
    }));
    dialog.addEventListener('change', () => apply(selection()));
    dialog.addEventListener('close', () => apply(saved));
    for (const button of dialog.querySelectorAll('.look-close,.look-cancel')) button.onclick = () => dialog.close();
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    };
    dialog.querySelector('.look-save').onclick = () => {
      saved = selection();
      try {
        localStorage.setItem(key, saved.mode);
        localStorage.setItem(glassKey, saved.glass ? '1' : '0');
      } catch {
        message.textContent = 'ใช้ธีมนี้ในหน้านี้แล้ว แต่เบราว์เซอร์ไม่อนุญาตให้จำค่าครั้งถัดไป';
        message.hidden = false;
        return;
      }
      dialog.close();
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== glassKey && event.key !== null) return;
    saved = read();
    if (!document.getElementById('appearance-dialog')?.open) apply(saved);
  });
})();
