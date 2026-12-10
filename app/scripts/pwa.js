// Transforma o export web (dist/) em PWA instalável: manifesto, service worker
// (funciona offline) e meta tags para Android e iPhone.
// Uso: node scripts/pwa.js <pasta-dist> <caminho-base, ex.: /meu-look ou vazio>
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dist = process.argv[2] || 'dist';
const base = (process.argv[3] || '').replace(/\/$/, '');

const LINHO = '#F6F1EA';

// Manifesto
const manifest = {
  name: 'meu look',
  short_name: 'meu look',
  description: 'Prove roupas no seu corpo, direto no celular.',
  lang: 'pt-BR',
  id: `${base}/`,
  start_url: `${base}/`,
  scope: `${base}/`,
  display: 'standalone',
  orientation: 'portrait',
  background_color: LINHO,
  theme_color: LINHO,
  icons: [
    { src: `${base}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: `${base}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: `${base}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(dist, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Lista de arquivos para guardar offline (tudo do export, menos o 404 e o próprio sw).
function listar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listar(p) : [p];
  });
}
const arquivos = listar(dist)
  .map((p) => path.relative(dist, p).split(path.sep).join('/'))
  .filter((p) => !['404.html', 'sw.js', '.nojekyll', 'metadata.json'].includes(p))
  // modelo de IA e motor wasm (~76 MB) só são baixados quando a pessoa liga o reconhecimento
  .filter((p) => !p.startsWith('modelos/') && !p.startsWith('ort/'))
  .sort();

// O nome do cache muda quando qualquer arquivo muda, assim a versão nova substitui a antiga.
const hash = crypto.createHash('sha256');
for (const a of arquivos) hash.update(a).update(fs.readFileSync(path.join(dist, a)));
const versao = hash.digest('hex').slice(0, 12);

const precache = arquivos.map((a) => (a === 'index.html' ? `${base}/` : `${base}/${a}`));

const sw = `// Gerado por scripts/pwa.js. Guarda o app no aparelho para abrir sem internet.
const CACHE = 'meu-look-${versao}';
const BASE = ${JSON.stringify(base)};
const ARQUIVOS = ${JSON.stringify(precache)};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('meu-look-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE + '/')) return;

  // Telas: tenta a rede (versão mais nova) e, sem internet, usa o app guardado.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(BASE + '/')));
    return;
  }
  // Arquivos do app (js, wasm, fontes, ícones): do cache primeiro.
  e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});
`;
fs.writeFileSync(path.join(dist, 'sw.js'), sw);

// Meta tags e registro do service worker no index.html
const indexPath = path.join(dist, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
const head = `
    <link rel="manifest" href="${base}/manifest.webmanifest" />
    <meta name="theme-color" content="${LINHO}" />
    <meta name="description" content="${manifest.description}" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="meu look" />
    <link rel="apple-touch-icon" href="${base}/apple-touch-icon.png" />
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('${base}/sw.js', { scope: '${base}/' });
        });
      }
    </script>
  `;
if (!html.includes('</head>')) throw new Error('index.html sem </head>');
html = html
  .replace(/<html[^>]*>/, '<html lang="pt-BR">')
  .replace(/<title>[^<]*<\/title>/, '<title>meu look</title>')
  .replace('</head>', `${head}</head>`);
fs.writeFileSync(indexPath, html);

console.log(`PWA pronto: ${arquivos.length} arquivos no cache ${versao}, base "${base || '/'}"`);
