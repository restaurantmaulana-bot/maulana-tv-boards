/* Maulana TV-Boards – Offline-Speicher
   Bei Internet: immer die neueste Version vom Server (und im Speicher ablegen).
   Ohne Internet / Server-Fehler: gespeicherte Version anzeigen statt Fehlerseite. */
var CACHE = 'maulana-tv-v1';
var BOARDS = [
  'tv-board-1-getraenke-dessert.html',
  'tv-board-2-grill.html',
  'tv-board-3-doener-sandwich.html',
  'tv-board-4-hauptgerichte.html'
];
var ASSET_RE = /(?:images|fotos_aa|fotos_hq|fonts)\/[^"'()\s]+\.(?:png|webp|jpe?g|svg|woff2?|ttf)/g;

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(BOARDS.map(function (b) {
      return fetch(b, { cache: 'no-store' }).then(function (res) {
        if (!res.ok) return;
        return res.clone().text().then(function (html) {
          var assets = {};
          (html.match(ASSET_RE) || []).forEach(function (a) { assets[a] = 1; });
          return cache.put(b, res).then(function () {
            return Promise.all(Object.keys(assets).map(function (a) {
              return cache.add(a).catch(function () {});
            }));
          });
        });
      }).catch(function () {});
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function withTimeout(p, ms) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error('timeout')); }, ms);
    p.then(function (r) { clearTimeout(t); resolve(r); }, function (err) { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  var isPage = req.mode === 'navigate';
  e.respondWith(
    withTimeout(fetch(req, isPage ? { cache: 'no-store' } : undefined), isPage ? 8000 : 20000)
      .then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
          return res;
        }
        return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || res; });
      })
      .catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || new Response('', { status: 503 });
        });
      })
  );
});
