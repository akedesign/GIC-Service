(() => {
  const userId = window.GicAccounts?.current()?.id;
  if (!userId) return;
  const key = 'gic.notification-voice.' + userId;
  const leaveKey = key + '.leave';
  const preferenceKey = 'gic-service.notification-sound.v1.' + userId;
  const toggle = document.getElementById?.('notification-sound');
  let enabled = true;
  try { enabled = localStorage.getItem(preferenceKey) !== 'off'; } catch {}
  const genericClip = 'assets/notification-th.mp3?v=483';
  const leaveClips = {
    sick: 'assets/leave-sick-th.mp3?v=lively-1',
    personal: 'assets/leave-personal-th.mp3?v=lively-1'
  };
  const audio = new Audio();
  audio.preload = 'none';
  let busy = false;
  let needsGesture = false;
  const heard = new Set();

  function loadHeard(storage, name) {
    try {
      for (const id of JSON.parse(storage.getItem(name) || '[]')) heard.add(id);
    } catch {}
  }

  function renderPreference() {
    if (!toggle) return;
    toggle.setAttribute('aria-checked', String(enabled));
    toggle.querySelector('.sound-state').textContent = enabled ? 'เปิดเสียง' : 'ปิดเสียง';
  }

  function unreadItems() {
    return (window.GicNotifications?.items() || []).filter(item => !item.read && item.id);
  }

  function setEnabled(next) {
    if (window.GicAccounts.current()?.id !== userId || enabled === next) return;
    enabled = next;
    needsGesture = false;
    if (!enabled) {
      audio.pause();
      audio.currentTime = 0;
    }
    // Skip the muted backlog without changing read state or the bell count.
    const unread = unreadItems();
    unread.forEach(item => heard.add(item.id));
    try {
      localStorage.setItem(key, JSON.stringify(unread.filter(n => n.type !== 'employee-leave').map(n => n.id)));
      localStorage.setItem(leaveKey, JSON.stringify(unread.filter(n => n.type === 'employee-leave').map(n => n.id)));
    } catch {}
    renderPreference();
  }

  toggle?.addEventListener('click', () => {
    setEnabled(!enabled);
    try { localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); }
    catch { document.getElementById('sound-message').textContent = 'จำค่าได้เฉพาะหน้านี้'; }
  });
  window.addEventListener('storage', event => {
    if (event.key === preferenceKey) setEnabled(event.newValue !== 'off');
  });
  renderPreference();

  function playClip(src) {
    if (audio.getAttribute('src') !== src) audio.src = src;
    return audio.play();
  }

  async function playNext() {
    if (!enabled || document.hidden || !audio.paused || window.GicAccounts.current()?.id !== userId) return;
    loadHeard(localStorage, key);
    loadHeard(localStorage, leaveKey);
    const unread = unreadItems();
    const fresh = unread.filter(item => !heard.has(item.id));
    if (!fresh.length) return;
    const leave = fresh.find(item => item.type === 'employee-leave');
    if (leave) {
      if (window.GicAccounts.current()?.role !== 'Manager') return;
      await playClip(leaveClips[leave.leaveType]);
      heard.add(leave.id);
      try {
        localStorage.setItem(leaveKey, JSON.stringify(unread.filter(n => n.type === 'employee-leave' && heard.has(n.id)).map(n => n.id)));
      } catch {}
    } else {
      await playClip(genericClip);
      fresh.forEach(item => heard.add(item.id));
      try { localStorage.setItem(key, JSON.stringify(unread.filter(n => n.type !== 'employee-leave').map(n => n.id))); } catch {}
    }
    return true;
  }

  async function announce(event) {
    const gesture = event?.type === 'click' || event?.type === 'keydown';
    if (!enabled || busy || (needsGesture && !gesture)) return;
    if (gesture && toggle?.contains(event.target)) return;
    busy = true;
    let played = false;
    try {
      played = navigator.locks
        ? await navigator.locks.request(key, playNext)
        : await playNext();
      if (played) needsGesture = false;
    } catch (error) {
      needsGesture = error.name === 'NotAllowedError';
    } finally { busy = false; }
    if (played && audio.paused) queueMicrotask(announce);
  }

  window.addEventListener('gic-notifications-change', announce);
  document.addEventListener('visibilitychange', announce);
  audio.addEventListener('ended', announce);
  document.addEventListener('click', announce, true);
  document.addEventListener('keydown', announce, true);
  announce();
})();
