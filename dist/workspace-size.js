(() => {
  const account = GicAccounts.current();
  const panel = document.getElementById('workspace-size');
  if (!account || !panel) return;
  const key = 'gic-service.workspace-size.v1.' + account.id;
  const shell = document.querySelector('.app-shell');
  const status = panel.querySelector('[role="status"]');
  const options = [...panel.querySelectorAll('input')];
  const valid = value => options.some(option => option.value === value) ? value : 'auto';
  let selected = 'auto', temporary = false;
  try { selected = valid(localStorage.getItem(key)); } catch { temporary = true; }

  function apply() {
    const width = window.innerWidth;
    const desktop = width >= 1024;
    const ratio = selected === 'auto' || !desktop ? 1 : width / Number(selected);
    // Compress the difference on small displays, keeping text at least 88% of normal.
    const scale = ratio < 1 ? .88 + .12 * ratio ** 2
      : Math.min(1.6, 1 + (ratio - 1) / 2, Math.max(1, window.innerHeight / 640));
    const percent = Math.round(scale * 100);
    if (percent === 100) shell.style.removeProperty('--workspace-scale');
    else shell.style.setProperty('--workspace-scale', String(percent / 100));
    for (const option of options) option.checked = option.value === selected;
    const amount = document.createElement('strong');
    amount.textContent = percent + '%';
    status.replaceChildren(...(desktop ? ['ขนาดที่แสดง ', amount] : ['จอเล็กใช้ขนาดอัตโนมัติ']));
    if (temporary) status.append(' · จำค่าได้เฉพาะหน้านี้');
  }

  panel.addEventListener('change', e => {
    if (!options.includes(e.target)) return;
    selected = valid(e.target.value);
    try {
      if (selected === 'auto') localStorage.removeItem(key);
      else localStorage.setItem(key, selected);
      temporary = false;
    } catch { temporary = true; }
    apply();
  });
  window.addEventListener('resize', apply);
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    selected = valid(e.newValue);
    apply();
  });
  apply();
})();
