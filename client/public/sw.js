// No API caching. Browser HTTP cache handles hashed assets and photos.
self.addEventListener('push', event => {
  const count = event.data?.json()?.unread || 1;
  event.waitUntil(Promise.allSettled([
    self.registration.showNotification('GIKitchen', {
      body: count === 1 ? 'You have a new notification.' : 'You have ' + count + ' unread notifications.',
      tag: 'gikitchen-inbox', renotify: true, icon: '/icon-192.png',
    }),
    self.navigator.setAppBadge?.(count),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(tabs => {
      for (const tab of tabs) tab.postMessage('inbox-updated');
    }),
  ]));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('/#/me?inbox=1', self.location.origin);
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const tab = tabs.find(t => new URL(t.url).pathname === '/');
    if (!tab) return self.clients.openWindow(url.href);
    await tab.focus();
    tab.postMessage('open-inbox');
  })());
});
