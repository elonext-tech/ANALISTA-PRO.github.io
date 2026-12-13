// O cache desta instalação guarda apenas a página inicial e recursos estáticos.
const CACHE = 'ap-app-v13';
const root = new URL('./', self.location.href);
const index = new URL('index.html', root).href;
const assets = [
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  ...[128, 256, 512].map(size => 'imagens-app/mascote-joinha-redondo-' + size + '.webp')
].map(path => new URL(path, root).href);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll([index, ...assets]))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('ap-app-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function save(e, key, response) {
  if (!response.ok || response.redirected || !['basic', 'cors'].includes(response.type) ||
      /no-store|private/i.test(response.headers.get('cache-control') || '')) return;
  const copy = response.clone();
  e.waitUntil(caches.open(CACHE).then(cache => cache.put(key, copy)).catch(() => {}));
}

async function home(e, url) {
  let res;
  try {
    res = await fetch(e.request);
  } catch (error) {
    const saved = await caches.match(index, {cacheName: CACHE});
    if (saved) return saved;
    throw error;
  }
  // Links de compartilhamento podem incluir tokens ou parâmetros privados.
  if (!url.search && /^text\/html\b/i.test(res.headers.get('content-type') || '')) save(e, index, res);
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    if (url.origin === root.origin && [root.pathname, root.pathname + 'index.html'].includes(url.pathname)) {
      e.respondWith(home(e, url));
    }
    return;
  }
  // Firebase, version.json e outras rotas dinâmicas sempre consultam a rede.
  const cdn = url.protocol === 'https:' &&
    ['script', 'style', 'font'].includes(req.destination) &&
    ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'].includes(url.hostname);
  if (!cdn && !assets.includes(url.href)) return;
  e.respondWith(caches.match(req, {cacheName: CACHE}).catch(() => undefined).then(hit =>
    hit || fetch(req).then(res => { save(e, req, res); return res; })));
});
