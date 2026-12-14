// Service Worker: zeigt Web-Push-Benachrichtigungen an und öffnet die betroffene Partie.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* ignorieren */ }
  const title = data.title || 'OpenQuiz';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icon.svg',
      tag: data.gameId ? `game-${data.gameId}` : undefined,
      // Gleiche Partie ersetzt sonst lautlos; die letzte Warnung vor dem Verfall, das Ende und die Serien-Warnung sollen sich melden.
      renotify: ['last_call', 'game_finished', 'streak'].includes(data.kind) && Boolean(data.gameId),
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) { client.navigate(url); return client.focus(); }
      }
      return self.clients.openWindow(url);
    }),
  );
});
