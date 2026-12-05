const V = 'snapcloud-shell-v3';
const MODS = ['app', 'router', 'ui', 'store', 'drive', 'camera', 'editor', 'saving', 'setup', 'settings', 'studio'];
const SHELL = ['', 'index.html', 'offline.html', 'manifest.webmanifest', 'icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-maskable-512.png', 'css/app.css', 'css/setup.css', 'css/camera.css', 'css/studio.css',
  ...MODS.map(n => `js/${n}.js`), 'vendor/react.js', 'vendor/react-dom-client.js', 'vendor/htm.js', 'vendor/files.json'];
const abs = p => new URL(p, self.registration.scope).href;
const inShell = u => {
  const x = new URL(u);
  if (x.origin !== location.origin) return false;
  const p = x.pathname.slice(new URL(self.registration.scope).pathname.length);
  return SHELL.includes(p) || p.startsWith('vendor/');
};
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    const list = [...SHELL];
    try { list.push(...(await (await fetch(abs('vendor/files.json'), { cache: 'no-store' })).json()).map(f => 'vendor/' + f)); } catch (_) {}
    await Promise.all(list.map(p => c.add(abs(p)).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !inShell(r.url)) return; // Drive, Google, blob: etc. bypass the SW
  e.respondWith((async () => {
    const c = await caches.open(V);
    try {
      const n = await fetch(r);
      if (n.ok) c.put(r, n.clone());
      return n;
    } catch (_) {
      const m = await c.match(r, { ignoreSearch: true });
      if (m) return m;
      if (r.mode === 'navigate') return (await c.match(abs('offline.html'))) || Response.error();
      return Response.error();
    }
  })());
});
