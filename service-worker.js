/* Service worker: guarda os arquivos do app para abrir rápido e funcionar com sinal fraco.
   Dados do Firebase NÃO são interceptados (o próprio Firestore guarda cache offline). */
const VERSAO = 'divergencias-v1';
const ARQUIVOS = ['./', 'index.html', 'css/estilo.css', 'manifest.json', 'js/firebase-config.js', 'js/demo-dados.js', 'js/dados.js', 'js/app.js', 'js/auth.js', 'js/divergencias.js', 'js/dashboard.js', 'js/admin.js', 'js/boot.js', 'icons/icone-192.png', 'icons/icone-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const local = u.origin === self.location.origin, lib = u.hostname === 'cdn.jsdelivr.net';
  if (!local && !lib) return; // Firebase, Google etc.: direto na rede
  // Rede primeiro (sempre a versão nova), cache como reserva quando estiver sem sinal.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then(ca => ca.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
