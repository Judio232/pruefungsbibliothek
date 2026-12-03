/* Кэш картинок и озвучки (02.12): картинка берётся из кэша сразу, а в фоне проверяется свежая версия.
   Код сайта (html, js, json) не кэшируется здесь, чтобы правки приходили сразу. */
const C = 'pb-media-v2';  /* 03.12: новый кэш, чтобы обновлённые картинки Пипа пришли сразу */
const MEDIA = /\.(webp|png|jpe?g|gif|svg|mp3)(\?|$)/i;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin || !MEDIA.test(r.url) || r.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(r);
    const net = fetch(r, { cache: 'no-cache' }).then(res => { if (res.ok && res.status === 200) c.put(r, res.clone()); return res }).catch(() => hit);
    if (hit) { e.waitUntil(net); return hit }
    return net;
  })());
});
