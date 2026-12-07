(() => {
  const userId = window.GicAccounts?.current()?.id;
  if (!userId) return;
  const key = 'gic.notification-voice.' + userId;
  const audio = new Audio('assets/notification-th.mp3?v=483');
  audio.preload = 'none';
  let announced = new Set();
  let starting = false;
  let needsGesture = false;

  function unreadIds() {
    return (window.GicNotifications?.items() || [])
      .filter(item => !item.read && item.id)
      .map(item => item.id);
  }

  function announce(event) {
    if (document.hidden || starting || !audio.paused || window.GicAccounts.current()?.id !== userId) return;
    const gesture = event?.type === 'click' || event?.type === 'keydown';
    if (needsGesture && !gesture) return;
    const ids = unreadIds();
    if (!ids.length) return;
    try {
      const saved = sessionStorage.getItem(key);
      if (saved) announced = new Set(JSON.parse(saved));
    } catch {}
    if (ids.every(id => announced.has(id))) return;

    starting = true;
    audio.play().then(() => {
      needsGesture = false;
      announced = new Set(ids);
      try { sessionStorage.setItem(key, JSON.stringify(ids)); } catch {}
    }).catch(error => {
      needsGesture = error.name === 'NotAllowedError';
    }).finally(() => { starting = false; });
  }

  window.addEventListener('gic-notifications-change', announce);
  document.addEventListener('visibilitychange', announce);
  audio.addEventListener('ended', announce);
  // Call play directly from a gesture when the browser has blocked autoplay.
  document.addEventListener('click', announce, true);
  document.addEventListener('keydown', announce, true);
  announce();
})();
