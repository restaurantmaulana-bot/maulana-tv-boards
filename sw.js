/* Maulana TV-Boards – Offline-Speicher
   Bei Internet: immer die neueste Version vom Server (und im Speicher ablegen).
   Ohne Internet / Server-Fehler: gespeicherte Version anzeigen statt Fehlerseite. */
var CACHE = 'maulana-tv-v2';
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

/* Ersatzseite, falls weder Internet noch gespeicherte Kopie da ist:
   dunkler Bildschirm statt weißer Fehlerseite, lädt alle 15 s neu, bis das Board wieder da ist. */
function retryPage() {
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
    '<meta http-equiv="refresh" content="15"><title>Maulana</title></head>' +
    '<body style="margin:0;background:#111;color:#c9a227;font-family:sans-serif;' +
    'display:flex;align-items:center;justify-content:center;height:100vh;font-size:3vw">' +
    'Verbindung wird hergestellt …' +
    '<script>setTimeout(function(){location.reload();},15000);<\/script></body></html>';
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  var isPage = req.mode === 'navigate';
  /* Seiten: neue Anfrage nur aus der URL bauen (ältere TV-Browser lehnen sonst ab) */
  var netReq = isPage ? new Request(req.url, { cache: 'no-store', credentials: 'same-origin' }) : req;
  e.respondWith(
    withTimeout(fetch(netReq), isPage ? 8000 : 20000)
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
          if (hit) return hit;
          /* keine Kopie: normal ohne Zeitlimit nochmal versuchen */
          return fetch(req).catch(function () {
            return isPage ? retryPage() : new Response('', { status: 503 });
          });
        });
      })
  );
});
