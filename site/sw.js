/* Offline support. Network first, so an edit is live on the next load and nothing here needs a version bump.
   The cached copy is used when the network fails or takes longer than WAIT. app.js fills the cache on the first visit. */
const CACHE = 'myregapp';
const WAIT = 3000;
let slowUntil = 0;  // after one timeout, the other files of the same page load do not wait again

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(n => n.startsWith('mra-v')).map(n => caches.delete(n)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? '/' : request.url;
  const network = fetch(request).then(async response => {
    if (response.ok && !response.redirected && (key !== '/' || new URL(request.url).pathname === '/')) {
      try { await (await caches.open(CACHE)).put(key, response.clone()); } catch { /* storage is full, the page still works */ }
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  // Scripts never fall back on a slow network, or old and new files could mix after a change.
  event.respondWith(answer(network, key, !request.url.endsWith('.js')));
});

async function answer(network, key, mayTimeOut) {
  const wait = Date.now() < slowUntil ? 100 : WAIT;
  const timeout = new Promise(resolve => setTimeout(resolve, wait, 'timeout'));
  const response = await Promise.race([network.catch(() => null), ...(mayTimeOut ? [timeout] : [])]);
  if (response === 'timeout') slowUntil = Date.now() + 10000;
  else if (response?.ok) return response;
  return (await caches.match(key)) || network;
}
