// Macht das Tool offline nutzbar. Bei jeder neuen Version die Nummer erhöhen.
const VERSION = 'rezepte-tool-3-3';
const DATEIEN = ['./', './index.html', './app.js', './naehrwerte.js', './dropbox.js', './zeit.js', './auswertung.js', './hilfe.js', './angaben.js', './auswahl.js', './ordner.js', './teilen.js', './startklar.js', './skill.js', './rezeptkarten-skill.txt', './pon-kurzbefehl.shortcut', './pdfdaten.js', './pdf.js', './pdf.worker.js', './manifest.json', './icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(n => Promise.all(n.filter(x => x.startsWith('rezepte-tool-') && x !== VERSION).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith(new URL('./test/', self.registration.scope).pathname)) return; // die Testversion hat ihren eigenen Speicher
  e.respondWith(caches.open(VERSION).then(async c =>
    await c.match(e.request, { ignoreSearch: true })
    || (e.request.mode === 'navigate' && await c.match('./index.html'))
    || fetch(e.request)));
});
