// O servidor troca a marca pela "version" do package.json: subir essa versão a cada publicação faz aparecer o aviso de nova versão.
const VERSAO = '__VERSAO__';
const CACHE = 'presenca-' + VERSAO;
// Só arquivos públicos. Nunca /api nem páginas que exigem login.
const PUBLICOS = ['/erro.html', '/estilo.css', '/tema.js', '/img/logo.png', '/img/marca.png', '/img/favicon.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(PUBLICOS))));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('presenca-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener('message', e => {
  if (e.data === 'atualizar') self.skipWaiting();
  if (e.data === 'versao' && e.ports[0]) e.ports[0].postMessage(VERSAO);
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Rede primeiro; sem conexão, a navegação mostra a página offline e os arquivos públicos saem do cache.
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match('/erro.html')));
  const url = new URL(e.request.url);
  if (url.origin === location.origin && PUBLICOS.includes(url.pathname)) e.respondWith(fetch(e.request).catch(() => caches.match(url.pathname)));
});
