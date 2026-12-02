/// <reference lib="webworker" />
// Service worker de Kléos : fonctionnement hors ligne + rappels.
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: any };

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if ('focus' in c) {
          await (c as WindowClient).navigate(url).catch(() => undefined);
          return (c as WindowClient).focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});

// Rappel quotidien en arrière-plan (Chrome / Edge, app installée)
async function lastActive(): Promise<string | null> {
  const c = await caches.open('kleos-meta');
  const r = await c.match('last-active');
  return r ? r.text() : null;
}
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
self.addEventListener('periodicsync', (event: any) => {
  if (event.tag !== 'kleos-reminder') return;
  event.waitUntil(
    (async () => {
      const c = await caches.open('kleos-meta');
      const cfg = await c.match('reminder');
      if (!cfg) return;
      const { hour } = await cfg.json();
      if (new Date().getHours() < hour) return;
      const last = await lastActive();
      const sent = await c.match('reminder-sent');
      if (last === today() || (sent && (await sent.text()) === today())) return;
      await c.put('reminder-sent', new Response(today()));
      await self.registration.showNotification('Kléos — ta leçon du jour', {
        body: 'Quelques minutes d’allemand pour garder ta série 🔥',
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        tag: 'kleos-reminder',
        data: { url: './#/' },
      });
    })(),
  );
});
