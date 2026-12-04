/* Dead Metro service worker: offline shell + runtime caching of models. Bump VER when you update files. */
const VER = 'deadmetro-v1.5.0';
const CORE = ['./', './index.html', './style.css', './app.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './assets/cars/bluecar.glb', './assets/cars/car2.glb', './assets/guns/pistol.glb', './assets/guns/revolver.glb', './assets/guns/smg.glb', './assets/guns/ar1.glb', './assets/guns/ar2.glb', './assets/guns/bullpup.glb', './assets/guns/shotgun.glb', './assets/guns/sniper.glb',
  './assets/ships/ship1.glb', './assets/ships/ship2.glb', './assets/ships/ship3.glb', './assets/ships/ship4.glb', './assets/ships/ship5.glb'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return; const u = new URL(r.url);
  const own = u.origin === location.origin, cdn = /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(u.host);
  if (!own && !cdn) return;
  const code = own && /\.(js|css|html)$|\/$/.test(u.pathname);
  if (code) { e.respondWith(fetch(r).then((res) => { const cp = res.clone(); caches.open(VER).then((c) => c.put(r, cp)); return res; }).catch(() => caches.match(r).then((m) => m || caches.match('./index.html')))); return; }
  e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(VER).then((c) => c.put(r, cp)); } return res; })));
});
