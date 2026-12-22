// Rezepte – Testversion 1
// Liest PDF-Karten ein, speichert sie nur auf diesem Gerät und zeigt sie an.
import * as pdfjs from './pdf.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.js', import.meta.url).href;

const $ = id => document.getElementById(id);
const melde = (text, fehler = false) => { $('meldung').textContent = text; $('meldung').classList.toggle('fehler', fehler); };

/* ---------- Speicher auf dem Gerät ---------- */
const db = new Promise((ok, nein) => {
  const r = indexedDB.open('rezepte', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('karten', { keyPath: 'datei' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => nein(r.error);
});
async function speicher(art, tu) {
  const d = await db;
  return new Promise((ok, nein) => {
    const t = d.transaction('karten', art), r = tu(t.objectStore('karten'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => nein(t.error);
  });
}
const alle = () => speicher('readonly', s => s.getAll());
const sichern = k => speicher('readwrite', s => s.put(k));
const loeschen = n => speicher('readwrite', s => s.delete(n));

/* ---------- PDF lesen ---------- */
// pdf.js übernimmt den Puffer, deshalb immer eine Kopie übergeben
const oeffnePdf = puffer => pdfjs.getDocument({ data: new Uint8Array(puffer.slice(0)), isEvalSupported: false }).promise;

async function leseDaten(puffer) {
  const pdf = await oeffnePdf(puffer);
  try {
    const anhang = Object.values(await pdf.getAttachments() || {}).find(a => a.filename === 'rezept.json');
    if (anhang) {
      try {
        const d = JSON.parse(new TextDecoder().decode(anhang.content));
        if (d && typeof d === 'object') return d;
      } catch { /* beschädigter Datensatz: Karte trotzdem anzeigen */ }
    }
    return null;
  } finally { pdf.destroy(); }
}

async function einlesen(liste) {
  const pdfs = [...liste].filter(f => /\.pdf$/i.test(f.name) && !f.name.startsWith('.'));
  if (!pdfs.length) return melde(liste.length ? 'In der Auswahl war kein PDF.' : 'Es wurde nichts ausgewählt.', true);
  let gut = 0; const schlecht = [];
  for (const [i, f] of pdfs.entries()) {
    melde(`Lese ${i + 1} von ${pdfs.length} …`);
    try {
      const inhalt = await f.arrayBuffer();
      const daten = await leseDaten(inhalt);
      await sichern({ datei: f.name.normalize('NFC'), inhalt, daten });
      gut++;
    } catch (e) { console.error(f.name, e); schlecht.push(f.name); }
  }
  navigator.storage?.persist?.().catch(() => {});
  await zeichneListe();
  if (schlecht.length) melde(`${gut} eingelesen. Nicht lesbar: ${schlecht.join(', ')}`, true);
  else melde(gut === 1 ? '1 Rezept eingelesen.' : `${gut} Rezepte eingelesen.`);
}
for (const id of ['ordner', 'dateien']) {
  $(id).addEventListener('change', async e => {
    const f = [...e.target.files];
    try { await einlesen(f); } catch (x) { console.error(x); melde('Speichern hat nicht geklappt: ' + (x?.message || x), true); }
    e.target.value = '';
  });
}

/* ---------- Liste ---------- */
const text = (el, t, klasse) => { const n = document.createElement(el); n.textContent = t; if (klasse) n.className = klasse; return n; };
const name = k => String(k.daten?.titel || k.datei.replace(/\.pdf$/i, ''));

async function zeichneListe() {
  const karten = (await alle()).sort((a, b) => name(a).localeCompare(name(b), 'de'));
  $('stAnzahl').textContent = karten.length === 1 ? '1 Rezept' : `${karten.length} Rezepte`;
  $('karten').replaceChildren(...karten.map(k => {
    const li = document.createElement('li'), auf = text('button', '', 'karte'), weg = text('button', 'Entfernen', 'weg');
    auf.append(text('strong', name(k)));
    const d = k.daten;
    if (d) {
      if (d.untertitel) auf.append(text('span', d.untertitel));
      const zeit = [d.arbeitszeit_min && `${d.arbeitszeit_min} min Arbeit`, d.backzeit_min && `${d.backzeit_min} min backen`].filter(Boolean).join(', ');
      if (zeit) auf.append(text('span', zeit));
      if (Array.isArray(d.tags) && d.tags.length) { const t = text('div', '', 'tags'); t.append(...d.tags.map(x => text('i', x))); auf.append(t); }
    } else auf.append(text('span', 'PDF ohne Rezeptdaten'));
    auf.onclick = () => zeige(k);
    weg.setAttribute('aria-label', `${name(k)} von diesem Gerät entfernen`);
    weg.onclick = async () => { await loeschen(k.datei); await zeichneListe(); melde('Entfernt. Das PDF in deinem Ordner bleibt erhalten.'); };
    li.append(auf, weg);
    return li;
  }));
}

/* ---------- Anzeige ---------- */
let gross = false, lauf = 0;
function passeAn(px = .5, py = .5) {
  const b = $('blatt'), st = getComputedStyle(b);
  const w = b.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
  const h = b.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
  for (const c of $('seiten').children) {
    const v = c.width / c.height;
    const ganz = Math.min(w, h * v);
    // groß: Schrift gut lesbar, mindestens doppelt so breit wie die Übersicht
    const breite = gross ? Math.max(ganz * 2, 900) : ganz;
    c.style.width = breite + 'px'; c.style.height = breite / v + 'px';
  }
  $('zoom').textContent = gross ? 'Ganze Karte' : 'Größer';
  b.scrollLeft = b.scrollWidth * px - b.clientWidth / 2;
  b.scrollTop = b.scrollHeight * py - b.clientHeight / 2;
}
async function zeige(k) {
  const nr = ++lauf;
  gross = false;
  $('titel').textContent = name(k);
  $('seiten').replaceChildren();
  $('liste').hidden = true; $('anzeige').hidden = false; $('zurueck').focus();
  let pdf;
  try {
    pdf = await oeffnePdf(k.inhalt);
    for (let i = 1; i <= pdf.numPages; i++) {
      const s = await pdf.getPage(i), roh = s.getViewport({ scale: 1 });
      const sicht = s.getViewport({ scale: 2600 / Math.max(roh.width, roh.height) });
      const c = document.createElement('canvas');
      c.width = Math.round(sicht.width); c.height = Math.round(sicht.height);
      await s.render({ canvasContext: c.getContext('2d'), viewport: sicht }).promise;
      if (nr !== lauf) return;
      $('seiten').append(c); passeAn();
    }
  } catch (e) {
    console.error(e);
    if (nr === lauf) { zurueck(); melde('Die Karte ließ sich nicht anzeigen: ' + (e?.message || e), true); }
  } finally { pdf?.destroy(); }
}
function zurueck() { lauf++; $('anzeige').hidden = true; $('liste').hidden = false; $('seiten').replaceChildren(); }
$('zurueck').onclick = zurueck;
$('zoom').onclick = () => { gross = !gross; passeAn(0, 0); };
$('seiten').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  gross = !gross; passeAn((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
};
addEventListener('resize', () => { if (!$('anzeige').hidden) passeAn(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('anzeige').hidden) zurueck(); });

/* ---------- Symbol passend zum Modus ---------- */
// iOS übernimmt das Symbol einmalig beim Hinzufügen zum Home-Bildschirm
const dunkel = matchMedia('(prefers-color-scheme: dark)');
const waehleSymbol = () => { document.querySelector('link[rel="apple-touch-icon"]').href = dunkel.matches ? 'icon-dunkel.png' : 'icon.png?v=2'; };
waehleSymbol();
dunkel.addEventListener('change', waehleSymbol);

/* ---------- Start ---------- */
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const alsApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
$('installieren').hidden = !iPhone || alsApp;

zeichneListe().catch(e => { console.error(e); $('stAnzahl').textContent = 'Speicher nicht verfügbar'; });

if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => { $('stOffline').textContent = 'bereit'; })
    .catch(e => { console.error(e); $('stOffline').textContent = navigator.onLine ? 'hat nicht geklappt' : 'nicht bereit, einmal mit Internet öffnen'; });
} else $('stOffline').textContent = 'hier nicht möglich';
