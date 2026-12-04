/* Ringler service worker: offline fallback + cache for immutable build assets and product photos.
   Pages and API responses are never cached here (they carry bags, orders and prices). */
const VERSION = 'v2'
const STATIC = `ringler-static-${VERSION}`
const IMAGES = `ringler-img-${VERSION}`
// Cloudflare serves offline.html at /offline (a redirected response can't answer a navigation).
const OFFLINE = '/offline'

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC).then(c => c.addAll([OFFLINE, '/icon-192.png', '/favicon.svg'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ringler-') && k !== STATIC && k !== IMAGES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) {
    cache.put(request, res.clone())
    if (maxEntries) cache.keys().then(keys => keys.length > maxEntries && cache.delete(keys[0]))
  }
  return res
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)))
    return
  }
  // Content-hashed build output never changes.
  if (url.pathname.startsWith('/_nuxt/')) return event.respondWith(cacheFirst(request, STATIC))
  // Product photos are stored under unique ids.
  if (url.pathname.startsWith('/img/')) return event.respondWith(cacheFirst(request, IMAGES, 120))
})
