/* © 2026 ANALISTA PRO. Somente arquivos públicos do aplicativo.
   Os dados do Firebase e as URLs de convites ficam fora deste cache. */
const BASE = new URL('./', self.location.href);
const PREFIX = 'ap-app:' + BASE.pathname + ':';
const CACHE = PREFIX + '12.20.1';
const PAGES = ['index.html', 'sensi.html', 'transmitir.html'];
const MODULES = ['live-player.js', 'live-admin.js'];
const ASSETS = [
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  ...[128, 256, 512].map(size => 'imagens-app/mascote-joinha-redondo-' + size + '.webp')
];
const publicURL = path => new URL(path, BASE).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Se um arquivo faltar, mantenha o worker anterior em vez de ativar um cache incompleto.
    await cache.addAll([...PAGES, ...MODULES, ...ASSETS].map(path =>
      new Request(publicURL(path), { cache: 'reload', credentials: 'omit', redirect: 'error' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name =>
      name === 'ap-app-v12' || (name.startsWith(PREFIX) && name !== CACHE)
    ).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

// A rede é prioritária. Consultas com parâmetros podem ler a página estática
// offline, mas nunca gravam a resposta nem os parâmetros na chave canônica.
async function networkFirst(req, key, save) {
  let response;
  try {
    response = await fetch(req);
  } catch (error) {
    const cached = await caches.match(key, { cacheName: CACHE });
    if (!cached) throw error;
    return cached;
  }
  if (save && response.ok && !response.redirected &&
      !/private|no-store/i.test(response.headers.get('Cache-Control') || '')) {
    try {
      const cache = await caches.open(CACHE);
      await cache.put(key, response.clone());
    } catch {
      // Falta de espaço não deve impedir o uso online.
    }
  }
  return response;
}

async function library(req) {
  const cached = await caches.match(req, { cacheName: CACHE });
  return cached || networkFirst(req, req, true);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('Authorization') || req.headers.has('Range')) return;
  const url = new URL(req.url);
  if (url.origin !== BASE.origin) {
    // Limite o cache externo aos scripts com versão fixa e às fontes públicas.
    const pinned = (url.hostname === 'www.gstatic.com' && /^\/firebasejs\/\d+\.\d+\.\d+\/[\w.-]+\.js$/.test(url.pathname)) ||
      (url.hostname === 'cdn.jsdelivr.net' && /^\/npm\/tesseract\.js@\d+\.\d+\.\d+\/dist\/tesseract\.min\.js$/.test(url.pathname));
    const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
    if (url.protocol === 'https:' && req.mode === 'cors' && ((pinned && !url.search) || font)) {
      event.respondWith(library(req));
    }
    return;
  }
  if (!url.pathname.startsWith(BASE.pathname)) return;
  const path = url.pathname.slice(BASE.pathname.length) || 'index.html';
  if (!PAGES.includes(path) && !MODULES.includes(path) && !ASSETS.includes(path)) return;
  event.respondWith(networkFirst(req, publicURL(path), !url.search));
});
