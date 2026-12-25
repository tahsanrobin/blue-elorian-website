// Shows a small offline page when there is no internet. Nothing else is stored, so updates always arrive.
self.addEventListener('install', e => { e.waitUntil(caches.open('offline-1').then(c => c.add('/offline'))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/offline'))); });
