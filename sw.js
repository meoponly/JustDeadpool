// Bump V when you change local images/shell to force a refresh
const V = 'v1', SHELL = 'dp-shell-' + V, IMGS = 'dp-img-' + V, FONTS = 'dp-font-' + V, MAX_IMGS = 80;
const SHELL_FILES = ['/', '/intro.png', '/deadpool.png', '/load.png', '/favicon.png', '/share.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.allSettled(SHELL_FILES.map((f) => c.add(f)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, IMGS, FONTS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function trim(cache) {
  return cache.keys().then((k) => k.length > MAX_IMGS ? Promise.all(k.slice(0, k.length - MAX_IMGS).map((x) => cache.delete(x))) : null);
}

// Cache-first for instant render, refresh in background
function swr(e, name) {
  return caches.open(name).then(async (cache) => {
    const hit = await cache.match(e.request);
    const net = fetch(e.request).then((res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        const cp = res.clone();
        cache.put(e.request, cp).then(() => name === IMGS && trim(cache));
      }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  });
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  if (r.mode === 'navigate') {
    e.respondWith(
      fetch(r).then((res) => {
        if (res.ok && u.origin === location.origin) { const cp = res.clone(); caches.open(SHELL).then((c) => c.put('/', cp)); }
        return res;
      }).catch(() => caches.match('/'))
    );
    return;
  }

  const isFont = u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  const isImg = r.destination === 'image' || /\.(png|jpe?g|gif|webp|svg|ico)$/i.test(u.pathname);
  if (isFont) e.respondWith(swr(e, FONTS));
  else if (isImg) e.respondWith(swr(e, IMGS));
});
