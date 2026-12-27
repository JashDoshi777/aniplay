// Makes repeat visits instant and lets the app open offline.
// Posters aren't stored here: AniList's CDN already lets the browser cache them for a month.
const CACHE = 'aniplay-v1'
const BUILD = [] // filled in by the build (see vite.config.ts)

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/theme.js', '/logo-mark.png', ...BUILD])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aniplay-v') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})

async function save(request, response) {
  if (!response.ok) return response
  const cache = await caches.open(CACHE)
  await cache.put(request, response.clone())
  // Old builds leave old files behind; drop the oldest.
  const assets = (await cache.keys()).filter((k) => new URL(k.url).pathname.startsWith('/assets/'))
  await Promise.all(assets.slice(0, Math.max(0, assets.length - 80)).map((k) => cache.delete(k)))
  return response
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__')) return

  if (e.request.mode === 'navigate') {
    // Newest page when online, the stored one when not.
    e.respondWith(fetch(e.request).then((r) => (r.headers.get('content-type')?.includes('text/html') ? save('/', r) : r)).catch(async () => (await caches.match('/')) ?? Response.error()))
    return
  }
  e.respondWith(caches.match(e.request).then((hit) => {
    if (hit && url.pathname.startsWith('/assets/')) return hit
    const fresh = fetch(e.request).then((r) => save(e.request, r))
    if (!hit) return fresh
    e.waitUntil(fresh.catch(() => {}))
    return hit
  }))
})
