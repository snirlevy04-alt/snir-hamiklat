/* Snir HaMiklat — service worker
   App shell + question bank are cached so the app works offline. */

const VERSION = 'v1.7.2';
const CACHE = `snir-hamiklat-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/main.js',
  './js/util.js',
  './js/store.js',
  './js/engine.js',
  './js/bank.js',
  './js/snir.js',
  './js/views/home.js',
  './js/views/practice.js',
  './js/views/run.js',
  './js/views/simulation.js',
  './js/views/vocab.js',
  './js/views/mistakes.js',
  './js/views/stats.js',
  './js/views/plan.js',
  './js/views/tips.js',
  './js/views/settings.js',
  './data/sentence.json',
  './data/restatement.json',
  './data/reading.json',
  './data/vocab.json',
  './data/tips.json',
  './icons/favicon-64.png',
  './img/snir/campfire.webp',
  './img/snir/lisbon.webp',
  './img/snir/coffee.webp',
  './img/snir/tank.webp',
  './img/snir/lounger.webp',
  './img/snir/night.webp',
  './img/snir/cave.webp',
  './img/snir/ferry.webp',
  './img/snir/pool.webp',
  './img/snir/tongue.webp',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Add individually so one missing file cannot fail the whole install.
    await Promise.all(SHELL.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

const FRESH_FIRST = /\/(js|css|data)\/|\.webmanifest$/;

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: serve the shell so deep hash links work offline.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const net = await fetch(req);
        if (net.ok) {
          const cache = await caches.open(CACHE);
          cache.put('./index.html', net.clone());
        }
        return net;
      } catch {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  // App code and data: network first so returning devices get updates; cache is the offline fallback.
  if (FRESH_FIRST.test(url.pathname)) {
    e.respondWith((async () => {
      let res = null;
      try {
        res = await fetch(req, { cache: 'no-cache' });
      } catch { /* offline */ }
      if (res && res.ok) {
        if (res.type === 'basic') {
          // Clone before returning: the body is read once it is handed to the browser.
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }
      return (await caches.match(req)) || res || new Response('offline', { status: 503 });
    })());
    return;
  }

  // Images and icons: cache first, refresh in the background.
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: false });
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => null);

    return cached || (await network) || new Response('offline', { status: 503 });
  })());
});
