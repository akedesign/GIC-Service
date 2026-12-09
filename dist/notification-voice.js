(() => {
  const userId = window.GicAccounts?.current()?.id;
  if (!userId) return;
  const key = 'gic.notification-voice.' + userId;
  const leaveKey = key + '.leave';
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

  function playClip(src) {
    if (audio.getAttribute('src') !== src) audio.src = src;
    return audio.play();
  }

  async function playNext() {
    if (document.hidden || !audio.paused || window.GicAccounts.current()?.id !== userId) return;
    loadHeard(localStorage, key);
    loadHeard(localStorage, leaveKey);
    const unread = (window.GicNotifications?.items() || []).filter(item => !item.read && item.id);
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
    if (busy || (needsGesture && !gesture)) return;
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
