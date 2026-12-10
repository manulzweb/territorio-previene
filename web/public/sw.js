self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? { title: 'PrevIA', body: 'Tiene un aviso preventivo.', url: '/family' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      data: { url: data.url },
      requireInteraction: data.level === 'critical',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.url ?? '/family'));
});
