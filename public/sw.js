/* eslint-disable no-restricted-globals */
// Najah Educational Platform — Background Push Notification Service Worker

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function sanitizeNotificationUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '/';
  const val = raw.trim();
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const parsed = new URL(val, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // fallback below
  }
  return '/';
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'منصة نجاح التعليمية',
    body: 'لديك إشعار جديد في بوابة المدرسة.',
    url: '/',
    tag: 'najah-general',
    icon: '/najah-badge.svg',
    badge: '/najah-badge.svg',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : payload.title,
          body: typeof parsed.body === 'string' && parsed.body.trim() ? parsed.body.trim() : payload.body,
          url: sanitizeNotificationUrl(parsed.url),
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag.trim() : payload.tag,
          icon: typeof parsed.icon === 'string' && parsed.icon.startsWith('/') ? parsed.icon : payload.icon,
          badge: typeof parsed.badge === 'string' && parsed.badge.startsWith('/') ? parsed.badge : payload.badge,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 300);
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon,
    badge: payload.badge,
    vibrate: [200, 100, 200],
    requireInteraction: true,
    silent: false,
    renotify: true,
    tag: payload.tag,
    dir: 'rtl',
    lang: 'ar',
    data: { url: payload.url },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, options),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windowClients) => {
          for (const client of windowClients) {
            if ('postMessage' in client) {
              client.postMessage({ type: 'NAJAH_NOTIFICATION_RECEIVED', payload });
            }
          }
        })
        .catch(() => undefined),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeNotificationUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if (targetUrl && targetUrl !== '/' && 'postMessage' in client) {
            client.postMessage({ type: 'NAJAH_NOTIFICATION_NAVIGATE', url: targetUrl });
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
