/* PrevIA service worker: shows push alerts and opens the family page when one is tapped. It caches nothing. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/** Only same-origin paths are opened: a push payload can never send a person to another site. */
function safeUrl(value) {
  try {
    const url = new URL(value || '/family', self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : '/family';
  } catch {
    return '/family';
  }
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const critical = data.level === 'critical';
  event.waitUntil(
    self.registration.showNotification(data.title || 'PrevIA', {
      body: data.body || 'Tiene un aviso preventivo. Toque para ver qué hacer.',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-72.png',
      tag: data.tag || 'prevenia',
      lang: 'es-CO',
      // A critical alert stays on screen until the family reacts to it.
      requireInteraction: critical,
      renotify: critical,
      data: { url: safeUrl(data.url) },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/family';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => 'focus' in client);
      if (open) {
        if ('navigate' in open) open.navigate(target).catch(() => undefined);
        return open.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
