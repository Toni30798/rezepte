// Rezepte – Version 3.3
// Liest PDF-Karten ein, speichert sie auf diesem Gerät und auf Wunsch in der eigenen Dropbox, sucht, filtert und schlägt vor.
import * as pdfjs from './pdf.js';
import { anteile, proPortion } from './naehrwerte.js';
import { dropbox } from './dropbox.js';
import { uhren } from './zeit.js';
import { angaben } from './angaben.js';
import { schreibeDaten } from './pdfdaten.js';
import { auswertung } from './auswertung.js';
import { hilfe } from './hilfe.js';
import { auswahl as waehlen } from './auswahl.js';
import { ordner as sammeln } from './ordner.js';
import { startklar } from './startklar.js';
import { skill } from './skill.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.js', import.meta.url).href;

const $ = id => document.getElementById(id);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const NS = 'http://www.w3.org/2000/svg';
const GAENGE = ['Frühstück', 'Hauptgang', 'Dessert', 'Backen', 'Snack'];
const ERN = ['Vegan', 'Vegetarisch', 'Fleisch', 'Fisch'];
const ZUB = ['Ofen', 'Herd', 'Airfryer', 'Küchenmaschine', 'Nutriblender', 'Ohne Kochen'];
const ZUB_BILD = { Ofen: 'ofen', Herd: 'herd', Airfryer: 'airfryer', Küchenmaschine: 'maschine', Nutriblender: 'blender', 'Ohne Kochen': 'kalt' };
const kurz = e => e === 'Vegetarisch' ? 'Veggie' : e; // Name im Filter

function el(tag, eig = {}, ...kinder) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (k === 'klick') n.addEventListener('click', v);
    else if (k === 'text') n.textContent = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kinder.filter(k => k != null && k !== false));
  return n;
}
function ikon(name) {
  const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + name); s.append(u);
  return s;
}

/* ---------- Speicher auf dem Gerät ---------- */
// Die Testversion im Ordner „test“ hat eigene Namen, damit sie die richtige App nie berührt
const TEST = /\/test\/(index\.html)?$/.test(location.pathname), NAME = TEST ? 'rezepte-test' : 'rezepte', CACHE = TEST ? 'rezeptetest-tool-' : 'rezepte-tool-';
const db = new Promise((ok, nein) => {
  const r = indexedDB.open(NAME, 1);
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
const merke = (k, v, zeit) => { try { localStorage.setItem(`${NAME}.${k}`, JSON.stringify(v)); DB.liste(k, v, zeit); } catch { /* nur Komfort */ } };
const erinnere = (k, sonst) => { try { return JSON.parse(localStorage.getItem(`${NAME}.${k}`)) ?? sonst; } catch { return sonst; } };
const KARTEN = { alle, sichern, loeschen, namen: () => speicher('readonly', s => s.getAllKeys()), eine: n => speicher('readonly', s => s.get(n)), weglegen: (...x) => WAHL.weglegen(...x) };
const DB = dropbox({
  name: NAME, ordner: TEST ? '/Test' : '/Rezepte', karten: KARTEN,
  freigaben: () => ORDNER.freigaben(), lies: inhalt => lesePdf(inhalt), geaendert: (listen, karten) => uebernimm(listen, karten), zeige: () => zeichneDropbox(), heim: () => starteDropbox(),
});

/* ---------- PDF lesen ---------- */
// pdf.js übernimmt den Puffer, deshalb immer eine Kopie übergeben
const oeffnePdf = puffer => pdfjs.getDocument({ data: new Uint8Array(puffer.slice(0)), isEvalSupported: false }).promise;

async function maleSeite(seite, breite) {
  const roh = seite.getViewport({ scale: 1 }), sicht = seite.getViewport({ scale: breite / Math.max(roh.width, roh.height) });
  const c = document.createElement('canvas');
  c.width = Math.round(sicht.width); c.height = Math.round(sicht.height);
  await seite.render({ canvasContext: c.getContext('2d'), viewport: sicht }).promise;
  return c;
}
async function lesePdf(puffer) {
  const pdf = await oeffnePdf(puffer);
  try {
    let daten = null, bild = null;
    const anhang = Object.values(await pdf.getAttachments() || {}).find(a => a.filename === 'rezept.json');
    if (anhang) {
      try {
        const d = JSON.parse(new TextDecoder().decode(anhang.content));
        if (d && typeof d === 'object' && !Array.isArray(d)) daten = d;
      } catch { /* beschädigter Datensatz: Karte trotzdem anzeigen */ }
    }
    // ohne auswertbare Zutaten in den Daten: automatisch ein kleines Bild der echten Karte
    if (!anteile(daten)) bild = (await maleSeite(await pdf.getPage(1), 640)).toDataURL('image/jpeg', .82);
    return { daten, bild };
  } finally { pdf.destroy(); }
}

/* ---------- Rezeptdaten vereinheitlichen ---------- */
const txt = v => typeof v === 'string' ? v.trim() : '';
const zahl = v => Number.isFinite(v) && v > 0 ? v : null;
const listeVon = v => (Array.isArray(v) ? v : v ? [v] : []).map(txt).filter(Boolean);
const gross = s => s.charAt(0).toUpperCase() + s.slice(1);

// Zweite Fassung unter gleichem Namen: Die Nummer aus dem Dateinamen steht auch in der App dabei
function nameVon(k, titel) { const nr = /( \((?:[2-9]|[1-9]\d)\))\.pdf$/i.exec(k.datei)?.[1]; return !titel ? k.datei.replace(/\.pdf$/i, '') : nr && !titel.endsWith(nr) ? titel + nr : titel; }
function modell(k) {
  const d = k.daten || {}, tags = listeVon(d.tags).map(t => t.toLowerCase());
  const ern = ERN.find(e => e.toLowerCase() === txt(d.ernaehrung).toLowerCase()) || ERN.find(e => tags.includes(e.toLowerCase())) || '';
  const summe = (zahl(d.arbeitszeit_min) || 0) + (zahl(d.backzeit_min) || 0);
  return {
    k, anteile: anteile(d), ern, teil: erkenneTeil(d, txt(d.titel) || k.datei.replace(/\.pdf$/i, '')), protein: proteinStufe(d), bild: k.bild, name: nameVon(k, txt(d.titel)), unter: txt(d.untertitel),
    zeit: zahl(d.gesamtzeit_min) || summe || null, arbeit: zahl(d.arbeitszeit_min), gang: listeVon(d.gang), zub: listeVon(d.zubereitung),
    zutaten: [...new Set((Array.isArray(d.zutaten) ? d.zutaten : []).map(z => txt(z?.name)).filter(Boolean))],
  };
}
const zeitText = m => m >= 120 && m % 60 === 0 ? `${m / 60} Std.` : m > 120 ? `${Math.floor(m / 60)} Std. ${m % 60} min` : `${m} min`;
// Vorbereitung (gesamt), z. B. "45 min (75)"
function zeitPaar({ arbeit, zeit }) {
  if (!arbeit) return zeit && zeitText(zeit) + ' gesamt';
  return arbeit >= zeit ? zeitText(arbeit) : `${zeitText(arbeit)} (${zeitText(zeit).replace(/^(\d+) min$/, '$1')})`;
}
// Anteil der Kalorien aus Eiweiß (1 g hat 4 kcal): über 40 % High Protein, über 30 % Protein. Ohne beide Werte kein Symbol
const PROTEIN = [{ wert: 'High Protein', ab: 40, bild: 'highprotein' }, { wert: 'Protein', ab: 30, bild: 'protein' }];
const proteinArt = ab => PROTEIN.find(p => p.ab === ab);
function proteinStufe(d) {
  const eiweiss = zahl(d.eiweiss_portion), kcal = zahl(d.kcal_portion) || zahl(d.kcal_berechnet);
  return eiweiss && kcal ? PROTEIN.find(p => eiweiss * 400 > p.ab * kcal)?.ab || 0 : 0;
}
const proteinName = ab => proteinArt(ab)?.wert || '';
const proteinIkon = r => r.protein ? ernIkon(proteinName(r.protein), proteinArt(r.protein).bild) : null;
// Ernährung als Symbol: grünes Blatt, gelbes Blatt, Keule, Fisch
function ernIkon(e, art = e.toLowerCase()) {
  if (!e) return null;
  const s = ikon(art === 'vegetarisch' ? 'vegan' : art);
  s.setAttribute('class', 'ern ' + art); s.removeAttribute('aria-hidden'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', e);
  return s;
}
const ohneAngaben = r => !r.zeit && !r.ern && (r.unter || 'PDF');

/* ---------- 3 in 1: Baustein eines Rezepts erkennen ---------- */
const TEILE = ['Kohlenhydrate', 'Beilage', 'Proteinquelle'];
const TEIL_WORTE = [
  ['reis', 'nudel', 'pasta', 'spaghetti', 'penne', 'tagliatelle', 'spatzle', 'gnocchi', 'tortellini', 'ravioli', 'kartoffel', 'pommes', 'puree', 'couscous', 'bulgur', 'quinoa', 'polenta', 'hirse', 'knodel', 'klosse', 'schupfnudel', 'fladenbrot', 'naan', 'wedges'],
  ['brokkoli', 'broccoli', 'blumenkohl', 'karotte', 'mohre', 'mohren', 'bohne', 'erbse', 'spinat', 'gemuse', 'salat', 'gurke', 'spargel', 'zucchini', 'paprika', 'kohl', 'kohlrabi', 'rotkohl', 'sauerkraut', 'lauch', 'kurbis', 'aubergine', 'tomate', 'pilz', 'champignon', 'fenchel', 'mais', 'rosenkohl', 'pak', 'coleslaw', 'bete'],
  ['hahnchen', 'huhn', 'chicken', 'pute', 'fleisch', 'rind', 'schwein', 'steak', 'schnitzel', 'hack', 'frikadelle', 'kotelett', 'lamm', 'gulasch', 'wurst', 'fisch', 'lachs', 'thunfisch', 'kabeljau', 'forelle', 'garnele', 'shrimps', 'tofu', 'tempeh', 'seitan', 'halloumi', 'linse', 'kichererbse', 'falafel', 'omelett', 'ruhrei', 'spiegelei', 'eier'],
];
// Fertige Gerichte sind kein Baustein
const GERICHT = ['suppe', 'eintopf', 'quiche', 'auflauf', 'pizza', 'lasagne', 'risotto', 'pfanne', 'bowl', 'burger', 'wrap', 'curry', 'kuchen', 'brot', 'chili', 'paella', 'shakshuka'];
const NEBENBEI = /(sauce|sosse|dip|pesto|mehl|starke|essig|wein)$/; // sagt nichts über den Baustein
// Das längste passende Wort entscheidet: "Kichererbsen" ist Proteinquelle, nicht "Erbse"
function teilImWort(w) {
  if (NEBENBEI.test(w)) return -1;
  let best = '', teil = -1;
  TEIL_WORTE.forEach((l, i) => l.forEach(t => { if (t.length > best.length && (w.startsWith(t) || w.replace(/(en|n|e|s)$/, '').endsWith(t) || w.endsWith(t) || (t.length > 5 && w.includes(t)))) { best = t; teil = i; } }));
  return teil;
}
function erkenneTeil(d, name) {
  const fest = TEILE.find(t => glatt(t) === glatt(txt(d.baustein)));
  if (fest) return fest;
  const gang = listeVon(d.gang), 
    // bei Bindestrich zählt der letzte Teil: "Paprika-Hähnchen"
    w = name.split(/[\s,]+/).map(x => worte(x).at(-1)).filter(Boolean);
  if (gang.length && !gang.some(g => ['Hauptgang', 'Beilage', 'Snack'].includes(g))) return '';
  if (w.some(x => GERICHT.some(g => x.endsWith(g) && x !== 'fladenbrot'))) return '';
  const treffer = new Set(w.map(teilImWort).filter(i => i >= 0));
  if (treffer.size !== 1) return ''; // nichts erkannt oder schon mehrere Bausteine in einem Gericht
  const teil = [...treffer][0];
  // Fleisch, das schon mit Reis oder Nudeln gekocht wird, ist ein ganzes Gericht
  const satt = teil !== 0 && (Array.isArray(d.zutaten) ? d.zutaten : []).some(z => worte(txt(z?.name)).some(x => teilImWort(x) === 0));
  return satt ? '' : TEILE[teil];
}
// Eigene Zuordnung geht vor, '' heißt: kein Baustein
const eigeneTeile = Object.assign({}, erinnere('bausteine', {}));
const teilVon = r => eigeneTeile[r.k.datei] ?? r.teil;

/* ---------- Zutaten vergleichen ---------- */
const glatt = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const stamm = w => {
  if (w === 'eier' || w === 'ei') return 'ei';
  for (let vor = ''; vor !== w;) { vor = w; for (const e of ['en', 'er', 'n', 'e', 's']) if (w.endsWith(e) && w.length - e.length >= 3) { w = w.slice(0, -e.length); break; } }
  return w;
};
const worte = s => glatt(s).split(/[^a-z0-9]+/).filter(Boolean);
const GRUPPE = { pilz: ['champignon', 'pfifferling', 'steinpilz', 'austernpilz', 'shiitake'], nuss: ['mandel', 'haselnuss', 'walnuss', 'cashew', 'pistazie', 'erdnuss', 'pekannuss'] };
const gruppe = t => GRUPPE[{ pilze: 'pilz', pilz: 'pilz', nusse: 'nuss', nuss: 'nuss', nussen: 'nuss' }[t]] || [];
const BASIS = new Set(['salz', 'pfeffer', 'ol', 'olivenol', 'rapsol', 'sonnenblumenol', 'pflanzenol', 'wasser']);
const istBasis = z => { const w = worte(z); return w.length > 0 && w.every(x => BASIS.has(x) || ['oder', 'und', 'zum', 'braten', 'etwas'].includes(x)); };

// genau: für den Vorrat ("Käse" ist nicht automatisch "Schafskäse")
function passt(vorrat, zutat) {
  const v = worte(vorrat).map(stamm), z = worte(zutat).map(stamm);
  if (!v.length) return false;
  if (v.every(a => z.some(b => a === b || (a.length >= 5 && b.startsWith(a))))) return true;
  return gruppe(glatt(vorrat)).some(g => z.includes(stamm(g)));
}
// weit: für Suche und "ohne" ("Käse" findet auch "Schafskäse")
function enthaelt(begriff, zutat) {
  const z = glatt(zutat), b = glatt(begriff).trim();
  if (!b) return true;
  if (passt(begriff, zutat) || (b.length >= 3 && z.includes(b))) return true;
  const s = worte(begriff).map(stamm);
  return s.length > 0 && s.every(x => x.length >= 4 && z.includes(x));
}

/* ---------- Zustand ---------- */
let R = [];
// protein: gewählte Stufen, beide zusammen zeigen alles über 30 %
const F = { ern: new Set(), protein: new Set(), von: null, zeit: null, zub: new Set(), mit: [], ohne: [], art: 'mit' };
const Z = { tab: 'rezepte', gang: new Set(), sort: 'name', balken: erinnere('balken', false) === true };
// "Was koche ich?" hat dieselbe Auswahl wie der Filter. Beim Start sind alle Filter leer, gemerkt werden nur die Art und der Vorrat
const alt = erinnere('kochen', {});
// Der Gang gilt je Art für sich: bei 3 in 1 ist Hauptgang vorgewählt, bei einem Gericht nichts
const K = { drei: alt.drei === true, gaenge: { eins: new Set(), drei: new Set(['Hauptgang']) }, get gang() { return this.gaenge[this.drei ? 'drei' : 'eins']; }, ern: new Set(), protein: new Set(), von: null, zeit: null, zub: new Set(), vorrat: listeVon(alt.vorrat), ohne: [] };

// Links im Filter gilt entweder „Mit“ (alle Zutaten müssen vorkommen) oder „Hab ich“ (nur die Reihenfolge, derselbe Vorrat wie bei „Was koche ich?“).
// F.art sagt, was gerade gilt; beide Listen bleiben beim Umschalten erhalten
Object.defineProperty(F, 'vorrat', { get: () => K.vorrat, set: l => { if (l.length && !K.vorrat.length) Z.sort = 'vorrat'; K.vorrat = l; merkeKochen(); } });
const merkeKochen = () => merke('kochen', { drei: K.drei, vorrat: K.vorrat });
const mitGilt = () => F.art === 'mit' ? F.mit : [];
function setzeArtMit(art) {
  F.art = art; geleert.fMit = null;
  if (art === 'hab') { if (K.vorrat.length) Z.sort = 'vorrat'; }
  else { if (Z.sort === 'vorrat') Z.sort = 'name'; F.mit = F.mit.filter(m => !gesperrt(F, 'mit', m)); }
  zeichne();
}
const ernPasst = (r, w) => w === r.ern || (w === 'Vegetarisch' && r.ern === 'Vegan');
// W: Auswahl im Filter (F) oder bei "Was koche ich?" (K). Mit "teil" wird ein Baustein für 3 in 1 geprüft:
// Fleisch, Fisch und High Protein meinen dort die Proteinquelle, Reis und Gemüse dazu dürfen vegetarisch oder vegan sein
function wahlPasst(r, W, teil = '') {
  const dazu = teil && teil !== 'Proteinquelle', ohneTier = ['Vegan', 'Vegetarisch'].includes(r.ern);
  if (W.ern.size && ![...W.ern].some(w => ernPasst(r, w) || (dazu && ohneTier && ['Fleisch', 'Fisch'].includes(w)))) return false;
  if (W.protein.size && !dazu && !W.protein.has(proteinName(r.protein))) return false;
  if (zeitSpanne(W) && !(r.zeit && r.zeit >= (W.von || 0) && r.zeit <= (W.zeit || Infinity))) return false;
  if (W.zub.size && ![...W.zub].some(z => r.zub.includes(z))) return false;
  // ohne bekannte Zutaten lässt sich "ohne …" nicht zusagen
  if (W.ohne.length && !r.zutaten.length) return false;
  return !W.ohne.some(o => r.zutaten.some(z => enthaelt(o, z)));
}
const filterPasst = r => wahlPasst(r, F) && mitGilt().every(m => istZutat(m) ? r.zutaten.some(z => enthaelt(m, z)) : wortPasst(r, m));
// Der Gang steht als Leiste über den Rezepten und ist derselbe wie im Filterfenster und in der Suche. Leer heißt "Alle"
const gangPasst = (r, wahl) => !wahl.size || r.gang.some(g => wahl.has(g));
// Gewählte Zeitspanne als Text, leer ohne Grenze
const zeitSpanne = ({ von, zeit }) => von && zeit ? `${von} bis ${zeit} min` : von ? `ab ${von} min` : zeit ? `bis ${zeit} min` : '';
// Ohne den Gang: der ist in der Leiste oben immer zu sehen
const filterZahl = () => Z.gang.size + F.ern.size + F.protein.size + (zeitSpanne(F) ? 1 : 0) + F.zub.size + mitGilt().length + F.ohne.length;
// In "Mit" stehen Zutaten und freie Suchwörter. Ein Wort, das keine bekannte Zutat ist (Quiche, Suppe), sucht auch im Namen
const zutatSchluessel = z => worte(z).map(stamm).join(' ');
let zutatenVon = null, zutatenSatz = null;
function istZutat(m) {
  if (zutatenVon !== R) { zutatenVon = R; zutatenSatz = new Set(R.flatMap(r => r.zutaten).map(zutatSchluessel)); }
  return zutatenSatz.has(zutatSchluessel(m));
}
const wortPasst = (r, text) => worte(text).every(w => glatt([r.name, r.unter, r.ern, proteinName(r.protein), ...r.gang].join(' ')).includes(w) || r.zutaten.some(z => enthaelt(w, z)));
const SORT = { name: (a, b) => a.name.localeCompare(b.name, 'de'), zurueck: (a, b) => SORT.name(b, a), zeit: (a, b) => (a.zeit ?? 1e9) - (b.zeit ?? 1e9) || a.name.localeCompare(b.name, 'de') };
// "Hab ich" ist kein Filter, sondern eine Reihenfolge: am wenigsten fehlt zuerst, wie bei den Vorschlägen
const nachVorrat = (a, b) => a.fehlt.length - b.fehlt.length || b.da.length - a.da.length;
// Am häufigsten: bei gleich oft das zuletzt gekochte zuerst. Am seltensten: nie gekocht zuerst, dann das am längsten zurückliegende
function nachKochen(l, oft) {
  const wie = gekocht(), von = r => wie.get(r.k.datei) || { zahl: 0, zuletzt: '' }, vor = (a, b) => von(a).zahl - von(b).zahl || von(a).zuletzt.localeCompare(von(b).zuletzt);
  return l.sort((a, b) => (oft ? vor(b, a) : vor(a, b)) || SORT.name(a, b));
}
// Neu: zuletzt hinzugefügt zuerst. Zusammen eingelesene Karten stehen darin nach dem Alphabet
function nachNeu(l) { const d = erinnere('dazu', {}), von = r => d[r.k.datei] || 0; return l.sort((a, b) => von(b) - von(a) || SORT.name(a, b)); }
const sortiert = l => Z.sort === 'neu' ? nachNeu(l) : Z.sort === 'vorrat' ? l.map(vergleiche).sort((a, b) => nachVorrat(a, b) || SORT.name(a.r, b.r)).map(v => v.r) : ['oft', 'selten'].includes(Z.sort) ? nachKochen(l, Z.sort === 'oft') : l.sort(SORT[Z.sort]);
const SORTNAME = { name: 'A bis Z', zurueck: 'Z bis A', neu: 'Neu', zeit: 'Schnellste zuerst', oft: 'Am häufigsten gekocht', selten: 'Am seltensten gekocht', vorrat: 'Vorhandenes zuerst' };
const auswahl = () => sortiert(R.filter(r => filterPasst(r) && gangPasst(r, Z.gang)));
// Beim Füllen eines Ordners stehen alle Rezepte zur Wahl, auch wenn noch Filter gesetzt sind
const inListe = () => WAHL.fuellt() ? sortiert(R.filter(r => WAHL.sucht(r))) : auswahl();
const anzahl = (n, e = 'Rezept', m = 'Rezepte') => `${n} ${n === 1 ? e : m}`;

/* ---------- Kochkalender ---------- */
// Gemerkt wird je Tag, welche Rezepte gekocht wurden: { '2026-12-26': { Dateiname: Rezeptname } }. Der Name bleibt lesbar, auch wenn es die Karte nicht mehr gibt
const tagName = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
const tagPlus = plus => { const d = new Date(); d.setDate(d.getDate() + plus); return d; };
const istTafel = x => !!x && typeof x === 'object' && !Array.isArray(x);
const kalender = () => { const k = erinnere('kalender', {}); return istTafel(k) ? k : {}; };
const gerichteAm = (tag, k = kalender()) => istTafel(k[tag]) ? k[tag] : {};
function trageEin(tag, rezepte, an) {
  const k = kalender(), t = { ...gerichteAm(tag, k) };
  for (const [datei, name] of rezepte) if (an) t[datei] = name; else delete t[datei];
  if (Object.keys(t).length) k[tag] = t; else delete k[tag];
  merke('kalender', k); if (an) AUSWERTUNG.ergaenze(rezepte.map(r => r[0]));
}
const eintrag = r => [r.k.datei, r.name];
// Wie oft und wann zuletzt. Geplantes zählt erst, wenn der Tag da ist
function gekocht() {
  const m = new Map(), heute = tagName(new Date()), k = kalender();
  for (const tag of Object.keys(k).sort()) if (tag <= heute) for (const datei of Object.keys(gerichteAm(tag, k))) m.set(datei, { zahl: (m.get(datei)?.zahl || 0) + 1, zuletzt: tag });
  return m;
}

/* ---------- Bilder ---------- */
// Links das Essen: oben Eiweiß, Kohlenhydrate, Fett, unten Pflanzliches, Beilage, Milch und Ei, Fleisch und Fisch. Rechts das Gerät
const FARBEN = {
  oben: ['#74bdf5', '#f3dcb8', '#ffe04a'],
  unten: ['#6fd088', '#f3dcb8', '#fcfaf4', '#bd5f49'],
  geraet: { Ofen: '#ff6f4d', Airfryer: '#4a4b52', Herd: '#d0d4d9', Küchenmaschine: '#ffffff', Nutriblender: '#cbb084' },
};
// Gemischt wird in OKLab, dort entstehen zwischen zwei Farben keine grauen, matschigen Töne
function zuLab(hex) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function ausLab([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return 'rgb(' + [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]
    .map(v => { v = begrenzt(v); return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)); }).join() + ')';
}
// Farben laufen unscharf ineinander: ein CSS-Verlauf mit vorab gemischten Stufen, bleibt in jeder Größe glatt und das Scrollen flüssig
const VERLAUF = { stufen: 24, weich: .08 };
function verlauf(richtung, farben, teile) {
  let summe = 0;
  const kanten = teile.map((t, i) => t && [summe += t, zuLab(farben[i])]).filter(Boolean);
  if (kanten.length === 1) return `linear-gradient(${ausLab(kanten[0][1])} 0 0)`;
  return `linear-gradient(${richtung},` + Array.from({ length: VERLAUF.stufen + 1 }, (_, n) => {
    const c = [0, 0, 0]; let davor = 0;
    kanten.forEach(([bis, lab], i) => {
      // Anteil links einer Kante, weich gezeichnet (Näherung der Glockenkurve)
      const jetzt = i === kanten.length - 1 ? 1 : 1 / (1 + Math.exp(1.702 * (n / VERLAUF.stufen - bis) / VERLAUF.weich));
      for (let k = 0; k < 3; k++) c[k] += (jetzt - davor) * lab[k];
      davor = jetzt;
    });
    return ausLab(c);
  }).join() + ')';
}
// quer: die Geräte laufen nebeneinander, wie im flachen Streifen der Kacheln. Sonst übereinander
function mischung(r, quer) {
  const { oben, unten } = r.anteile, geraete = Object.keys(FARBEN.geraet).filter(z => r.zub.includes(z)), flaeche = hintergrund => { const f = el('i'); f.style.background = hintergrund; return f; };
  return el('div', { class: 'mix' },
    el('div', {}, flaeche(verlauf('90deg', FARBEN.oben, oben)), unten && flaeche(verlauf('90deg', FARBEN.unten, unten))),
    geraete.length ? flaeche(verlauf(quer ? '90deg' : '180deg', geraete.map(z => FARBEN.geraet[z]), geraete.map(() => 1 / geraete.length))) : null);
}
function bildVon(r, quer = false) {
  if (r.anteile) return el('div', { class: 'bild gemischt' }, mischung(r, quer));
  if (r.bild) return el('div', { class: 'bild foto' }, el('img', { src: r.bild, alt: '' }));
  return el('div', { class: 'bild ohne' }, ikon('buch'));
}

const AUSWERTUNG = auswertung({ rezepte: () => R, kalender, tagName, merke, erinnere, bild: r => bildVon(r), verlauf, FARBEN, trageEin, zeige: r => zeige(r), oeffne: d => oeffneFenster(d), segment, zuRezepten: () => geheZu('rezepte') });

/* ---------- Auswählen, Teilen, Löschen, Papierkorb (auswahl.js) ---------- */
const sageKurz = t => { $$('span', $('dbToast'))[0].textContent = t; $('dbToast').classList.add('tief'); $('dbToast').hidden = false; clearTimeout(sageKurz.uhr); sageKurz.uhr = setTimeout(() => { $('dbToast').hidden = true; $('dbToast').classList.remove('tief'); }, 4500); };
const WAHL = waehlen({ $, $$, el, ikon, NAME, DB, KARTEN, rezepte: () => R, sichtbar: () => Z.tab === 'rezepte' ? inListe() : [], glatt, neu: () => zeichne(), bild: r => bildVon(r), modell, lies: lesePdf, merke, erinnere, anzahl: (...x) => anzahl(...x), kachelListe: $('l-rezepte'),
  oeffneFenster: d => { menueOffen(null); $('dbToast').hidden = true; oeffneFenster(d); }, offenesRezept: () => $('anzeige').hidden ? null : offen, schliesseRezept: () => { if (!$('anzeige').hidden) { zurueck(false); schliesse?.(); } }, wartePdf: () => schreibt, lade: () => lade(), sage: sageKurz, zuEinstellungen: () => geheZu('einst'), stupse: () => stupse(), inOrdner: (...x) => ORDNER.inOrdner(...x) });

/* ---------- Ordner und Mitlesen (ordner.js) ---------- */
const ORDNER = sammeln({ glatt, $, $$, el, ikon, NAME, DB, WAHL, KARTEN, rezepte: () => R, sortiert: l => sortiert(l), kacheln: (...x) => zeigeKacheln(...x), bild: (...x) => bildVon(...x), modell, lies: lesePdf, merke, erinnere, anzahl: (...x) => anzahl(...x),
  oeffneFenster: d => { menueOffen(null); $('dbToast').hidden = true; oeffneFenster(d); }, sage: sageKurz, zeichneAlles: () => { if (Z.tab === 'ordner') zeichne(); }, geheZu: (...x) => geheZu(...x), zuEinstellungen: () => geheZu('einst'), menueZu: () => menueOffen(null), offenesRezept: () => $('anzeige').hidden ? null : offen });

/* ---------- Angaben eines Rezepts ändern (angaben.js) ---------- */
const ANGABEN = angaben({ $, chip: (...x) => chip(...x), symbolChip: (...x) => symbolChip(...x), zeigeAn: zeigeDaten, sichere: sichereDaten, fertig: nachAngaben, oeffneFenster: d => oeffneFenster(d), GAENGE, ERN, ZUB, ZUB_BILD });
// Das Rezept bleibt dasselbe Objekt, so stimmen auch offene Karte, Einkaufswagen und Vorschlag
function zeigeDaten(r, daten) { Object.assign(r, modell({ ...r.k, daten }), { k: r.k }); }
let schreibt = Promise.resolve(); // Änderungen nacheinander in die PDFs schreiben
function sichereDaten(r, neueDaten) {
  schreibt = schreibt.then(async () => {
    try {
      const k = await speicher('readonly', s => s.get(r.k.datei));
      if (!k) throw new Error('Karte nicht mehr da');
      // Nur diese Felder: Kam inzwischen eine neuere Karte aus der Dropbox, bleibt deren Rest erhalten
      const daten = { ...k.daten };
      for (const f of ['ernaehrung', 'gang', 'zubereitung', 'original']) if (f in neueDaten) daten[f] = neueDaten[f]; else delete daten[f];
      const inhalt = await schreibeDaten(k.inhalt, k.daten, daten);
      // Erst prüfen, ob die neue PDF heil ist und die Daten stimmen, dann die alte ersetzen
      const seiten = async p => { const d = await oeffnePdf(p), n = d.numPages; d.destroy(); return n; };
      const neu = await lesePdf(inhalt);
      if (JSON.stringify(neu.daten) !== JSON.stringify(daten) || await seiten(inhalt) !== await seiten(k.inhalt)) throw new Error('Prüfung der neuen PDF fehlgeschlagen');
      delete k.summe; await sichern({ ...k, inhalt, ...neu });
      delete r.k.summe; Object.assign(r.k, { inhalt, ...neu });
      DB.karten([]);
    } catch (e) {
      console.error(r.k.datei, e);
      zeigeDaten(r, r.k.daten); nachAngaben();
      $$('span', $('dbToast'))[0].textContent = 'Die PDF ließ sich nicht ändern. Sie ist so geblieben, wie sie war.'; $('dbToast').hidden = false; setTimeout(() => { $('dbToast').hidden = true; }, 4500);
    }
  });
}
function nachAngaben() {
  AUSWERTUNG.ergaenze();
  if (Z.tab === 'kochen' && !$('vorschlag').hidden) {
    const v = $('vorschlag'), kopf = $$('.vk', v)[0];
    if (kopf && reihe[stelle]) kopf.replaceWith(vorKopf(reihe[stelle].r));
    $$('.teile>.teil', v).forEach((t, i) => { if (!kombi[i]) return; const n = kombiKachel(kombi[i], i, !!t.querySelector('.tausch')); t.replaceWith(n); if (quelle === t) quelle = n; });
  } else { const y = scrollY; zeichne(); if (Z.tab !== 'kochen') scrollTo(0, y); }
  // Die Kachel, in die das offene Rezept zurückfliegt, ist jetzt eine andere. Passt es nicht mehr zum Filter, wird ausgeblendet
  if (quelle && !quelle.isConnected) quelle = $$('.kachel').find(k => k.rezept === offen && k.offsetHeight) || null;
}
$('stift').addEventListener('click', () => { if (offen) ANGABEN.oeffne(offen); });

/* ---------- Bausteine ---------- */
const chip = (t, an, klick) => el('button', { class: 'chip' + (an ? ' an' : ''), 'aria-pressed': String(!!an), text: t, klick });
const symbolChip = (t, an, klick, art) => { const c = chip(kurz(t), an, klick), s = ernIkon(t, art); s.setAttribute('aria-hidden', 'true'); c.prepend(s); return c; };
const chipWeg = (t, klick) => el('button', { class: 'chip an', 'aria-label': `${t} entfernen`, klick }, el('span', { text: t }));
function segment(ziel, werte, wert, klick) {
  const fokus = ziel.contains(document.activeElement) ? $$('button', ziel).indexOf(document.activeElement) : -1;
  ziel.replaceChildren(...werte.map(([t, w]) => el('button', { 'aria-pressed': String(wert instanceof Set ? wert.has(w) : w === wert), text: t, klick: () => klick(w) })));
  if (fokus >= 0) ziel.children[fokus]?.focus({ preventScroll: true });
}
// Favoriten: gemerkt wird der Dateiname, so bleiben sie auch nach dem neuen Einlesen
const favoriten = new Set(listeVon(erinnere('favoriten', [])));
const istFavorit = r => favoriten.has(r.k.datei);
function setzeFavorit(r, an) { an ? favoriten.add(r.k.datei) : favoriten.delete(r.k.datei); merke('favoriten', [...favoriten]); }
function zeigeHerz(k) {
  const an = istFavorit(k.rezept); k.classList.toggle('herzan', an);
  const h = $$('.fav', k)[0]; if (!h) return;
  if (an) { h.setAttribute('role', 'img'); h.setAttribute('aria-label', 'Favorit'); h.removeAttribute('aria-hidden'); } else { h.removeAttribute('role'); h.removeAttribute('aria-label'); h.setAttribute('aria-hidden', 'true'); }
}
// Einkaufswagen rechts im Balken: zu sehen, wenn das Rezept im Wagen ist
function zeigeKorb(k) {
  const s = $$('.kw', k)[0]; if (!s) return;
  const an = imWagenIst(k.rezept); k.classList.toggle('korban', an);
  if (an) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Im Einkaufswagen'); s.removeAttribute('aria-hidden'); } else { s.removeAttribute('role'); s.removeAttribute('aria-label'); s.setAttribute('aria-hidden', 'true'); }
}
const kachel = r => {
  if (!Z.balken) return hochkachel(r);
  const k = el('button', { class: 'kachel', klick: e => zeige(r, e.currentTarget) }, bildVon(r), el('b', { text: r.name }), el('span', { class: 'zt' }, ernIkon(r.ern), proteinIkon(r), ohneAngaben(r) || zeitPaar(r)));
  k.rezept = r; auge.observe(k); return r.fremd ? el('div', { class: 'wz' }, k) : wischbalken(k);
};
// Kachel: oben das Vorschaubild als flacher Streifen, darunter Ernährung und Gesamtzeit, ganz unten der Name und rechts daneben Einkaufswagen und Herz zum Antippen
const zeitKurz = m => m <= 120 ? zeitText(m) : `${String(Math.round(m / 30) / 2).replace('.', ',')} Std.`;
function hochkachel(r) {
  const k = el('button', { class: 'kachel', klick: e => zeige(r, e.currentTarget) }, bildVon(r, true),
    el('span', { class: 'zt' }, ernIkon(r.ern), proteinIkon(r), el('small', { text: ohneAngaben(r) || (r.zeit ? zeitKurz(r.zeit) : '') })), el('b', {}, el('em', { text: r.name })));
  k.rezept = r; auge.observe(k);
  const huelle = el('div', { class: 'kz' }, k);
  huelle.rezept = r; if (r.fremd) return huelle; // von Freunden: erst nach dem Übernehmen in Einkaufswagen und Favoriten
  // ohne Zutaten gibt es nichts einzukaufen
  if (r.zutaten.length) huelle.append(el('button', { class: 'tipp wg', klick: () => imWagenIst(r) ? setzeWagen(wagen().filter(x => x !== r)) : zeigeEinkauf([r], false) }, ikon('korb')));
  huelle.append(el('button', { class: 'tipp hz', klick: () => {
    const an = !istFavorit(r); setzeFavorit(r, an); zeigeTipps(huelle);
    if (an) $$('.hz .ic', huelle)[0].animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    else if (Z.tab === 'favoriten') {
      huelle.inert = true;
      huelle.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {}).then(() => { if (Z.tab === 'favoriten' && huelle.isConnected) zeichne(); });
    }
  } }, ikon('herz')));
  zeigeTipps(huelle); return huelle;
}
// Namen in den Kacheln brauchen höchstens zwei Zeilen: Lange werden Stufe für Stufe kleiner, bis sie ohne Trennung passen.
// Reicht auch die kleinste Stufe nicht, wird getrennt und notfalls mit … gekürzt
const NAMEN = [1, .96, .92, .88, .84, .8, .76];
function passeNamen() {
  let l = $$('.kz b').filter(b => b.offsetWidth); const alle = l;
  for (const b of alle) b.classList.remove('eng');
  for (const n of NAMEN) {
    for (const b of l) b.style.setProperty('--n', n);
    // erst alles lesen, dann wieder schreiben, sonst rechnet der Browser für jede Kachel neu
    l = l.filter(b => b.scrollWidth > b.clientWidth || b.offsetHeight > parseFloat(getComputedStyle(b).lineHeight) * 2.5);
  }
  for (const b of l) b.classList.add('eng');
}
addEventListener('resize', passeNamen);
// Herz und Einkaufswagen einer Kachel: blass, oder farbig, wenn das Rezept Favorit ist oder im Wagen liegt
function zeigeTipps(huelle) {
  const r = huelle.rezept, stelle = (art, an, text) => { const b = $$(art, huelle)[0]; if (b) { b.setAttribute('aria-pressed', String(an)); b.setAttribute('aria-label', `${r.name}: ${text}`); } };
  stelle('.hz', istFavorit(r), 'Favorit'); stelle('.wg', imWagenIst(r), 'Im Einkaufswagen');
}
function keineFavoriten() {
  if (!R.length) return leer();
  return el('div', { class: 'leer' }, el('b', { text: 'Noch keine Favoriten' }), Z.balken ? 'Wische ein Rezept nach links, bis rechts das Herz sitzt.' : 'Tippe bei einem Rezept unten rechts auf das Herz.',
    el('button', { class: 'gross', text: 'Zu den Rezepten', klick: () => geheZu('rezepte') }));
}
function leer() {
  if (!R.length) return el('div', { class: 'leer' }, el('b', { text: 'Noch keine Rezepte' }), 'Verbinde deine Dropbox oder lies Rezeptkarten ein, dann erscheinen sie hier.', el('button', { class: 'gross', text: 'Zu den Einstellungen', klick: () => geheZu('einst') }));
  if (filterZahl()) return el('div', { class: 'leer' }, el('b', { text: 'Nichts gefunden' }), 'Mit diesen Filtern passt kein Rezept.', el('button', { class: 'gross hell', text: 'Filter zurücksetzen', klick: allesWeg }));
  return el('div', { class: 'leer' }, el('b', { text: 'Nichts gefunden' }), Z.gang.size ? `Für „${[...Z.gang].join(' oder ')}“ gibt es noch kein Rezept.` : 'Versuche einen anderen Namen oder eine Zutat.');
}

/* ---------- Ansichten zeichnen ---------- */
function zeigeKacheln(id, l, sonst = leer) { auge.disconnect(); $(id).className = l.length ? 'raster' + (Z.balken ? ' balken' : '') : ''; $(id).replaceChildren(...(l.length ? l.map(kachel) : [sonst()])); if (!Z.balken) passeNamen(); }
// Gewählte Filter: Antippen wählt ab
function filterMarken() {
  const marke = (t, weg) => el('button', { class: 'marke', 'aria-label': `${t} entfernen`, klick: () => { weg(); zeichne(); } }, el('span', { text: t }));
  return [
    ...[...Z.gang].map(g => marke(g, () => Z.gang.delete(g))),
    ...[...F.ern].map(e => marke(kurz(e), () => F.ern.delete(e))),
    ...PROTEIN.filter(p => F.protein.has(p.wert)).map(p => marke(p.wert, () => F.protein.delete(p.wert))),
    ...(zeitSpanne(F) ? [marke(zeitSpanne(F), () => { F.von = F.zeit = null; })] : []),
    ...[...F.zub].map(e => marke(e, () => F.zub.delete(e))),
    ...mitGilt().map(m => marke(istZutat(m) ? 'mit ' + m : `„${m}“`, () => { F.mit = F.mit.filter(x => x !== m); })),
    ...F.ohne.map(o => marke('ohne ' + o, () => { F.ohne = F.ohne.filter(x => x !== o); })),
  ];
}
function zeichne() {
  for (const t of ['rezepte', 'favoriten', 'ordner', 'kochen', 'kalender', 'auswertung']) $('s-' + t).hidden = Z.tab !== t;
  for (const b of $$('[data-tab]')) b.dataset.tab === Z.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  const n = filterZahl();
  for (const b of [$('mFilter')]) {
    b.setAttribute('aria-label', n ? `Filter, ${n} aktiv` : 'Filter');
    b.replaceChildren(ikon('filter'));
  }
  zeichneWagenKnopf(); zeichneFrei(); if (Z.tab !== 'ordner') $('oSuchleiste').hidden = true;
  // Ohne Filter bleiben die letzten Tags stehen, bis sie hinter dem Filterknopf verschwunden sind
  if (n) { const rolle = $('gMarken').scrollLeft; $('gMarken').replaceChildren(...filterMarken()); $('gMarken').scrollLeft = rolle; }
  stupse();
  if (Z.sort === 'vorrat' && !K.vorrat.length) Z.sort = 'name';
  for (const b of $$('[data-sort]')) { b.replaceChildren(SORTNAME[Z.sort], ikon('ab')); b.setAttribute('aria-label', `Sortierung: ${SORTNAME[Z.sort]}`); }
  for (const b of $$('[data-ansicht]')) { b.replaceChildren(ikon(Z.balken ? 'kacheln' : 'balken')); b.setAttribute('aria-label', Z.balken ? 'Als Kacheln zeigen' : 'Als Balken zeigen'); }
  if (Z.tab === 'rezepte') {
    const l = inListe();
    $('z-rezepte').textContent = anzahl(l.length); zeigeKacheln('l-rezepte', l); WAHL.zeichne();
  } else if (Z.tab === 'favoriten') {
    const l = sortiert(R.filter(istFavorit));
    $('z-favoriten').textContent = l.length ? anzahl(l.length) : ''; zeigeKacheln('l-favoriten', l, keineFavoriten);
    for (const b of $$('#s-favoriten [data-sort],#s-favoriten [data-ansicht]')) b.hidden = !l.length;
  } else if (Z.tab === 'ordner') ORDNER.zeichne(); else if (Z.tab === 'kochen') { zeichneFragen(); vorschlagHoehe(); } else if (Z.tab === 'kalender') zeichneKalender(); else if (Z.tab === 'auswertung') AUSWERTUNG.zeichne();
  if ($('dFilter').open) zeichneFilter();
  messeKopf(); if (Z.tab !== 'kochen') haltStill(['kalender', 'auswertung'].includes(Z.tab) && innerHeight >= 500);
}
// Wie hoch der feste Kopf reicht, bestimmt, wo die Rezepte darunter verschwinden
function messeKopf() {
  const k = $$('.fest').find(x => x.offsetHeight); $('festGrund').hidden = !k;
  if (k) document.documentElement.style.setProperty('--fest', parseFloat(getComputedStyle(k).top) + k.offsetHeight - 4 + 'px');
}
addEventListener('resize', messeKopf);
const filterWeg = () => { F.ern.clear(); F.protein.clear(); F.zub.clear(); F.von = F.zeit = null; F.mit = []; F.ohne = []; F.art = 'mit'; if (Z.sort === 'vorrat') Z.sort = 'name'; geleert = {}; zeichne(); };
const allesWeg = () => { Z.gang.clear(); filterWeg(); };
const ZEIT_OFFEN = 100; // letzte Stufe des Reglers: ohne Grenze, auch über 1,5 Stunden

// Fenster nur rollen lassen, wenn der Inhalt wirklich nicht passt (sehr kleiner Bildschirm)
// Verteilt Menü und Filter auf den vorhandenen Bildschirm: sucht die größte Dichte --d, bei der alles ohne Scrollen passt
function verteile(wo, passt, hoechstens) {
  const setze = d => wo.style.setProperty('--d', d.toFixed(3));
  setze(hoechstens); if (passt()) return true;
  let eng = 0, weit = hoechstens;
  for (let i = 0; i < 10; i++) { const d = (eng + weit) / 2; setze(d); if (passt()) eng = d; else weit = d; }
  setze(eng); return eng > 0 || passt();
}
function filterHoehe() {
  const d = $('dFilter'); if (!d.open) return;
  d.classList.remove('lang'); d.classList.toggle('lang', !verteile(d, () => d.firstElementChild.offsetHeight <= d.clientHeight, innerWidth >= 700 ? 2.4 : 1.6));
}
function fragenHoehe() {
  const f = $('fragen'); if (!f.offsetHeight) return;
  const platz = $('kFrei').getBoundingClientRect().top - 12 - f.getBoundingClientRect().top - scrollY;
  f.style.height = '';
  const passt = verteile(f, () => f.offsetHeight <= platz, innerWidth >= 700 ? 2.4 : 1.6); if (passt) f.style.height = platz + 'px';
  haltStill(passt || f.offsetHeight < platz + 6);
}
// Der Vorschlag reicht bis über die Knöpfe: Bild und Abstände nehmen sich den Platz, den der Text übrig lässt
function vorschlagHoehe() {
  const v = $('vorschlag'); if (!v.offsetHeight) return;
  const platz = ($('kFrei').hidden ? $('unten') : $('kFrei')).getBoundingClientRect().top - 12 - v.getBoundingClientRect().top - scrollY;
  v.style.setProperty('--breit', v.offsetWidth + 'px');
  haltStill(verteile(v, () => v.offsetHeight <= platz, 1));
}
// Kalender, Auswertung und „Was koche ich?“ passen auf eine Seite und rollen nicht. Reicht der Bildschirm nicht (iPhone quer), rollt sie wie gewohnt
function haltStill(passt) {
  const h = document.documentElement; if (passt && !h.classList.contains('still')) scrollTo(0, 0);
  h.classList.toggle('still', passt);
}
addEventListener('resize', () => { beendeRollen(); filterHoehe(); fragenHoehe(); vorschlagHoehe(); if (['kalender', 'auswertung'].includes(Z.tab)) haltStill(innerHeight >= 500); });
// "Mit" und "Ohne" dürfen sich im Filter nicht widersprechen: mit Basmatireis geht nicht zusammen mit ohne Reis.
// Bei "Was koche ich?" gilt das nicht, dort darf man ausschließen, was man zu Hause hat
const gesperrt = (W, art, z) => W === F && (art === 'mit' ? F.ohne.some(o => enthaelt(o, z)) : art === 'ohne' && mitGilt().some(m => enthaelt(z, m)));
// Mit der Bombe geleerte Listen, bis zum Verlassen des Menüs zurückholbar
let geleert = {};
// „Rückgängig“ steht 6 Sekunden da und blendet dann aus
const RUECKUHR = {};
function stelleRueckuhr(id) {
  const was = geleert[id];
  if (RUECKUHR[id]?.was === was) return;
  clearTimeout(RUECKUHR[id]?.uhr);
  RUECKUHR[id] = { was, uhr: setTimeout(() => {
    if (geleert[id] !== was) return;
    geleert[id] = RUECKUHR[id] = null;
    const k = $$('.zurueck', $(id))[0]; if (!k) return;
    k.inert = true; k.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).finished.then(() => k.remove(), () => {});
  }, 6000) };
}
// Gemeinsame Auswahl für das Filterfenster (v = 'f') und "Was koche ich?" (v = 'k'); neu: speichern und neu zeichnen
function zeichneWahl(v, W, gang, mit, neu) {
  const kippe = (m, w) => { m.has(w) ? m.delete(w) : m.add(w); neu(); };
  $(v + 'Gang').replaceChildren(...GAENGE.map(g => chip(g, gang.has(g), () => kippe(gang, g))));
  // Protein gilt zusätzlich zur gewählten Ernährung
  $(v + 'Ern').replaceChildren(...ERN.map(e => symbolChip(e, W.ern.has(e), () => kippe(W.ern, e))), el('div', { class: 'geteilt' }, ...PROTEIN.map(p => symbolChip(p.wert, W.protein.has(p.wert), () => kippe(W.protein, p.wert), p.bild))));
  $(v + 'Zub').replaceChildren(...ZUB.map(e => symbolChip(e, W.zub.has(e), () => kippe(W.zub, e), ZUB_BILD[e])));
  const von = W.von || 0, bis = W.zeit || ZEIT_OFFEN, regler = $(v + 'Regler').style;
  $(v + 'Von').value = von; $(v + 'Bis').value = bis;
  regler.setProperty('--v', von / ZEIT_OFFEN * 100 + '%'); regler.setProperty('--b', bis / ZEIT_OFFEN * 100 + '%');
  $(v + 'Skala').replaceChildren(...Array.from({ length: ZEIT_OFFEN / 10 + 1 }, (_, i) => el('span', { class: (i * 10 === von || i * 10 === bis) && 'an', style: `left:${i * 1000 / ZEIT_OFFEN}%`, text: i * 10 === ZEIT_OFFEN ? '>' : i * 10 })));
  $(v + 'ZeitWert').textContent = zeitSpanne(W) || 'Alle';
  $(v + 'Von').setAttribute('aria-valuetext', `${von} Minuten`); $(v + 'Bis').setAttribute('aria-valuetext', W.zeit ? `${bis} Minuten` : 'über 1,5 Stunden');
  // Auf dem iPad quer stehen alle bekannten Zutaten direkt daneben
  const bekannt = bekannteZutaten();
  for (const [id, art] of [[v + 'Mit', mit], [v + 'Ohne', 'ohne']]) {
    $(id).replaceChildren(...W[art].map(z => el('button', { 'aria-label': `${z} entfernen`, klick: () => { W[art] = W[art].filter(x => x !== z); neu(); } }, el('span', { text: z }))));
    if (W[art].length) { clearTimeout(RUECKUHR[id]?.uhr); geleert[id] = RUECKUHR[id] = null; }
    else if (geleert[id]) stelleRueckuhr(id), $(id).append(el('button', { class: 'zurueck', text: 'Rückgängig', klick: () => { W[art] = geleert[id]; neu(); } }));
    $(id + 'Leer').disabled = !W[art].length;
    $(id + 'Leer').onclick = () => { const vorher = W[art]; W[art] = []; geleert[id] = vorher; neu(); };
    $(id + 'Vor').replaceChildren(...bekannt.filter(z => !W[art].some(x => glatt(x) === glatt(z))).map(z => el('button', { 'aria-label': `${art === 'vorrat' ? 'Hab ich' : art} ${z}`, disabled: gesperrt(W, art, z), klick: () => { W[art] = [...W[art], z]; neu(); } }, ikon('plus'), z)));
  }
}
// Was gerade gewählt ist, als Zeile unter der Überschrift
function filterText() {
  const l = [...filterMarken().map(m => m.textContent)];
  return l.length ? l.join(' · ') : 'Alle Rezepte';
}
function zeichneFilter() {
  const hab = F.art === 'hab';
  zeichneWahl('f', F, Z.gang, hab ? 'vorrat' : 'mit', zeichne);
  $('fMit').setAttribute('aria-label', hab ? 'Diese Zutaten hast du da' : 'Mit diesen Zutaten');
  for (const [id, was] of [['fMitPlus', 'Zutat hinzufügen'], ['fMitLeer', 'alle Zutaten löschen'], ['fMitVor', 'Zutat auswählen']]) $(id).setAttribute('aria-label', `${hab ? 'Hab ich' : 'Mit'}: ${was}`);
  const n = auswahl().length;
  $('fStand').firstChild.textContent = filterText();
  $('fWeg').disabled = !filterZahl() && !hab;
  $('fLos').textContent = n ? `${anzahl(n)} anzeigen` : 'Kein Rezept passt';
  filterHoehe(); stelleWalze();
}

/* ---------- Zutat auswählen ---------- */
/* Walze „Mit / Hab ich“: das gewählte Wort liegt vorn, das andere ist darunter um die Rundung gewickelt.
   Gezeichnet wird Zeile für Zeile: was auf der Walze u vom gewählten Wort entfernt liegt, erscheint bei R·sin(u/R). Antippen oder hoch und runter wischen dreht */
const WALZE = { stand: 0, ziel: 0, lauf: 0, R: 21.5, abstand: 20, dauer: 520, breit: 84, hoch: 44, wort: ['Mit', 'Hab ich'], art: ['mit', 'hab'] };
// Beide Wörter einmal als Deckkraft je Bildpunkt, dazu die Farben. Gilt, bis sich Schriftgröße, Bildschirm oder Hell und Dunkel ändern
function walzenWoerter(S) {
  const { breit, hoch, wort } = WALZE, st = getComputedStyle($('fWechsel')), name = [S, st.fontSize, st.fontFamily, st.getPropertyValue('--tx'), st.getPropertyValue('--le')].join();
  if (WALZE.fertig?.name === name) return WALZE.fertig;
  const c = document.createElement('canvas'); c.width = breit * S; c.height = hoch * S;
  const x = c.getContext('2d', { willReadFrequently: true });
  const rgb = n => { x.clearRect(0, 0, 1, 1); x.fillStyle = st.getPropertyValue(n).trim(); x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const vorn = rgb('--tx'), hinten = rgb('--le');
  x.scale(S, S); x.fillStyle = '#000'; x.font = `600 ${st.fontSize} ${st.fontFamily}`;
  if ('letterSpacing' in x) x.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
  const bilder = wort.map(text => { x.clearRect(0, 0, breit, hoch); x.fillText(text, 0, hoch / 2 + parseFloat(st.fontSize) * .36); return x.getImageData(0, 0, c.width, c.height).data; });
  return WALZE.fertig = { name, bilder, vorn, hinten };
}
function drehe(stand) {
  WALZE.stand = stand;
  const { R, breit, hoch, abstand } = WALZE, c = $$('canvas', $('fWechsel'))[0], S = Math.max(2, Math.ceil(devicePixelRatio || 1)), B = breit * S, H = hoch * S;
  if (c.width !== B) { c.width = B; c.height = H; }
  const { bilder, vorn, hinten } = walzenWoerter(S), x = c.getContext('2d'), aus = x.createImageData(B, H), D = aus.data;
  bilder.forEach((wort, i) => {
    let p = (((i - stand) % 2) + 2) % 2; // 0 = gewählt, 1 = darunter
    if (p > 1.4) p -= 2;                 // oben hinaus, kommt unten wieder herein
    const weg = Math.min(1, Math.abs(p)), sicht = p < 0 ? Math.max(0, 1 + p / .6) : p > 1 ? Math.max(0, 1 - (p - 1) / .4) : 1;
    if (!sicht) return;
    const farbe = [0, 1, 2].map(k => vorn[k] + (hinten[k] - vorn[k]) * weg);
    for (let z = 0; z < H; z++) {
      const v = (z + .5) / S - hoch / 2; if (Math.abs(v) >= R) continue;
      // vorn flach und scharf, je weiter weg, desto runder
      const winkel = Math.asin(v / R), u = v + (R * winkel - v) * weg - p * abstand; if (Math.abs(u) > 11) continue;
      const q = (u + hoch / 2) * S - .5, oben = Math.floor(q), teil = q - oben, kraft = sicht * (1 - .2 * weg) * Math.cos(winkel) ** (.3 * weg);
      for (let s = 0, von = oben * B * 4 + 3, o = z * B * 4; s < B; s++, von += 4, o += 4) {
        const deck = (wort[von] * (1 - teil) + wort[von + B * 4] * teil) * kraft;
        if (deck <= D[o + 3]) continue;
        D[o] = farbe[0]; D[o + 1] = farbe[1]; D[o + 2] = farbe[2]; D[o + 3] = deck;
      }
    }
  });
  x.putImageData(aus, 0, 0);
}
// Erst dreht sich die Walze zu Ende, dann werden die Rezepte neu gezeichnet: das dauert auf dem iPhone so lange, dass die Drehung sonst übersprungen wird
function rolleWalze(ziel) {
  cancelAnimationFrame(WALZE.lauf);
  const von = WALZE.stand, art = WALZE.art[((ziel % 2) + 2) % 2], liste = $('fMit');
  let start = null;
  WALZE.ziel = ziel;
  WALZE.blende?.cancel(); WALZE.blende = art === F.art ? null : liste.animate([{ opacity: 1 }, { opacity: 0 }], { duration: WALZE.dauer * .6, easing: 'ease-out', fill: 'forwards' });
  const bild = t => {
    start ??= t; // gezählt wird ab dem ersten Bild
    const x = Math.min(1, (t - start) / WALZE.dauer);
    drehe(von + (ziel - von) * (x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2));
    if (x < 1) WALZE.lauf = requestAnimationFrame(bild); else walzeFertig();
  };
  WALZE.lauf = requestAnimationFrame(bild);
}
function walzeFertig() {
  if (!WALZE.lauf) return;
  cancelAnimationFrame(WALZE.lauf); WALZE.lauf = 0; drehe(WALZE.ziel);
  const art = WALZE.art[((WALZE.ziel % 2) + 2) % 2], neu = art !== F.art;
  if (neu) setzeArtMit(art);
  WALZE.blende?.cancel(); WALZE.blende = null;
  if (neu) $('fMit').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
}
// Nach jeder Änderung von außen (Zurücksetzen, Suche, „Alle anzeigen“) steht die Walze auf dem richtigen Wort
function stelleWalze() {
  const b = $('fWechsel'), n = WALZE.art.indexOf(F.art);
  b.setAttribute('aria-label', `${WALZE.wort[n]}, umschalten auf ${WALZE.wort[1 - n]}`);
  if (!WALZE.lauf && !WALZE.zug?.zieht) { if (Math.abs(WALZE.ziel % 2) !== n) WALZE.ziel = n; drehe(WALZE.ziel); }
}
{
  const b = $('fWechsel');
  let klickWeg = 0;
  // Wer schon weitertippt, bevor die Drehung fertig ist, bekommt sofort die neue Auswahl
  $('dFilter').addEventListener('click', e => { if (!b.contains(e.target)) walzeFertig(); }, true);
  $('dFilter').addEventListener('close', walzeFertig);
  b.addEventListener('pointerdown', e => { if (e.isPrimary) WALZE.zug = { y: e.clientY, von: 0, zieht: false, letzt: e.clientY, zeit: e.timeStamp, tempo: 0 }; });
  b.addEventListener('pointermove', e => {
    const z = WALZE.zug; if (!z || !e.isPrimary) return;
    if (!z.zieht) {
      if (Math.abs(e.clientY - z.y) < 5) return;
      z.zieht = true; cancelAnimationFrame(WALZE.lauf); WALZE.lauf = 0; z.von = WALZE.stand; z.y = e.clientY;
      try { b.setPointerCapture(e.pointerId); } catch { /* Finger schon weg */ }
      return;
    }
    z.tempo = (e.clientY - z.letzt) / Math.max(1, e.timeStamp - z.zeit); z.letzt = e.clientY; z.zeit = e.timeStamp;
    drehe(z.von - Math.max(-1, Math.min(1, (e.clientY - z.y) / 30))); // höchstens ein Wort je Wisch
  });
  const los = () => {
    const z = WALZE.zug; WALZE.zug = null;
    if (!z?.zieht) return;
    klickWeg = performance.now() + 350;
    const { stand } = WALZE;
    rolleWalze(Math.abs(z.tempo) > .25 && Math.abs(stand - z.von) > .1 ? (z.tempo < 0 ? Math.floor(z.von + 1.001) : Math.ceil(z.von - 1.001)) : Math.round(stand));
  };
  b.addEventListener('pointerup', los); b.addEventListener('pointercancel', los);
  b.addEventListener('click', () => { if (performance.now() > klickWeg) rolleWalze(WALZE.ziel + 1); });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { if ($('dFilter').open) drehe(WALZE.stand); });
}
let zutatZiel = null;
function waehleZutat(titel, lies, setze, zu) {
  zutatZiel = { lies, setze, zu }; $('tZutat').textContent = titel; $('zEin').value = ''; oeffneFenster($('dZutat')); zeichneZutaten();
}
function nimmZutat(name) {
  const n = gross(name.trim().replace(/\s+/g, ' ')); if (!n || zutatZiel.zu(n)) return;
  const l = zutatZiel.lies();
  if (!l.some(x => glatt(x) === glatt(n))) zutatZiel.setze([...l, n]);
  $('zEin').value = ''; zeichneZutaten();
}
function bekannteZutaten() {
  return [...new Map(R.flatMap(r => r.zutaten).filter(z => !istBasis(z)).map(z => [zutatSchluessel(z), z])).values()].sort((a, b) => a.localeCompare(b, 'de'));
}
function zeichneZutaten() {
  const da = zutatZiel.lies(), ein = glatt($('zEin').value.trim());
  const bekannt = bekannteZutaten();
  // Es stehen nur so viele Zutaten da, wie auf die Seite passen: ohne Eingabe die häufigsten, sonst zuerst, was so anfängt
  const rang = new Map(bekannt.map(z => [z, ein ? (glatt(z).startsWith(ein) ? 1 : 0) : R.filter(r => r.zutaten.some(x => zutatSchluessel(x) === zutatSchluessel(z))).length]));
  const frei = bekannt.filter(z => !da.some(d => glatt(d) === glatt(z)) && glatt(z).includes(ein)).sort((x, y) => rang.get(y) - rang.get(x)).slice(0, 120);
  const wahl = $('zWahl'), knopf = z => { const c = chip(z, false, () => nimmZutat(z)); c.disabled = zutatZiel.zu(z); return c; };
  const vorn = [
    ...(ein ? [] : da.map(d => chipWeg(d, () => { zutatZiel.setze(zutatZiel.lies().filter(x => x !== d)); zeichneZutaten(); }))),
    ...(ein && !bekannt.some(z => glatt(z) === ein) ? [el('button', { class: 'chip pl', disabled: zutatZiel.zu($('zEin').value), klick: () => nimmZutat($('zEin').value) }, ikon('plus'), `„${$('zEin').value.trim()}“ hinzufügen`)] : [])];
  const zeige = l => {
    wahl.replaceChildren(...vorn, ...l.map(knopf));
    const unten = wahl.getBoundingClientRect().bottom + 1, k = [...wahl.children], n = k.findIndex(c => c.getBoundingClientRect().bottom > unten);
    if (n >= 0) for (const c of k.slice(n)) c.remove();
    return l.slice(0, Math.max(0, wahl.children.length - vorn.length));
  };
  const passend = zeige(frei);
  if (!ein) zeige(passend.sort((x, y) => x.localeCompare(y, 'de')));
}
addEventListener('resize', () => { if ($('dZutat').open) zeichneZutaten(); });
$('zEin').addEventListener('input', zeichneZutaten);
// Eine Zutat antippen lässt die Tastatur offen, wie bei der Suche: gleich weitertippen
$('zWahl').addEventListener('mousedown', e => e.preventDefault());
$('zEin').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); nimmZutat(e.target.value); } });
// Angefangene Buchstaben verfallen beim Schließen, eine fertig getippte bekannte Zutat zählt noch
$('dZutat').addEventListener('close', () => { const n = bekannteZutaten().find(z => glatt(z) === glatt($('zEin').value.trim())); if (n) nimmZutat(n); });

/* ---------- Was koche ich? ---------- */
let reihe = [], stelle = 0;
const kPasst = () => R.filter(r => gangPasst(r, K.gang) && wahlPasst(r, K));
const kNeu = () => { merkeKochen(); zeichneFragen(); };
// Der Vorrat bleibt beim Zurücksetzen stehen, er ist kein Filter
const kWeg = () => { K.gang.clear(); if (K.drei) K.gang.add('Hauptgang'); K.ern.clear(); K.zub.clear(); K.protein.clear(); K.von = K.zeit = null; K.ohne = []; geleert = K.vorrat.length ? { kMit: K.vorrat } : {}; K.vorrat = []; kNeu(); };
function zeichneFragen() {
  segment($('kArt'), [['Ein Gericht', false], ['3 in 1', true]], K.drei, d => { K.drei = d; kNeu(); });
  zeichneWahl('k', K, K.gang, 'vorrat', kNeu);
  $('kWeg').disabled = !([...K.gang].join() !== (K.drei ? 'Hauptgang' : '') || K.ern.size || K.zub.size || K.protein.size || zeitSpanne(K) || K.vorrat.length || K.ohne.length);
  fragenHoehe();
  if (K.drei) return zeichneDreiKnopf();
  const n = kPasst().length;
  $('kLos').disabled = !n; $('kLos').textContent = n ? `${anzahl(n)} ${n === 1 ? 'passt' : 'passen'}` : R.length ? 'Kein Rezept passt' : 'Noch keine Rezepte';
}
function vergleiche(r) {
  const z = r.zutaten.filter(x => !istBasis(x)), da = z.filter(x => K.vorrat.some(v => passt(v, x)));
  return { r, da, fehlt: z.filter(x => !da.includes(x)) };
}
// Würfeln mit Gewicht: lange nicht Gekochtes zählt am meisten (nie gekocht wie nach LANGE Tagen), Favoriten bekommen einen kleinen Bonus.
// Gerade Gekochtes pausiert und kommt mit jedem Tag wieder öfter, ganz ausgeschlossen ist nichts. Kleinster Wert zuerst
const LANGE = 60, WENIG = .06, BONUS = 1.5;
function gewichte() {
  const wie = gekocht(), heute = new Date(tagName(new Date()));
  return r => {
    const zuletzt = wie.get(r.k.datei)?.zuletzt, tage = zuletzt ? (heute - new Date(zuletzt)) / 864e5 : LANGE;
    return (tage < LANGE ? Math.max(WENIG, tage / LANGE) : 1) * (istFavorit(r) ? BONUS : 1);
  };
}
function lose() { const g = gewichte(); return r => -Math.log(1 - Math.random()) / g(r); }
function losGehts() {
  if (K.drei) { kombi = TEILE.map(t => zieheTeil(t)); zeichneKombi(); return rolleKombi(); }
  const los = lose();
  reihe = kPasst().map(r => ({ ...vergleiche(r), zufall: los(r) }));
  // mit Vorrat: am wenigsten fehlt zuerst, sonst nach Los
  reihe.sort((a, b) => (K.vorrat.length ? nachVorrat(a, b) : 0) || a.zufall - b.zufall);
  stelle = 0; zeichneVorschlag(); rolleVorschlag();
}
/* Würfel-Moment: wie bei einer Walze laufen andere passende Rezepte durch und werden langsamer, bis der Vorschlag stehen bleibt */
const ROLLE = { erst: { ms: 3000, zahl: 14 }, weiter: { ms: 1500, zahl: 7 } }; // weiter: „Anderer Vorschlag“, soll nicht aufhalten
let rollen = [];
const beendeRollen = () => { for (const f of rollen) f(); };
// ziel ist schon fertig gezeichnet, darüber laufen für einen Moment die anderen Seiten durch
function rolle(ziel, seiten, ms) {
  const hoch = ziel.offsetHeight, schritt = hoch + 14, band = el('div', { class: 'band' }), walze = el('div', { class: 'walze', 'aria-hidden': 'true' }, band);
  [ziel.cloneNode(true), ...seiten].forEach((s, i) => { s.inert = true; const seite = el('div', { class: 'rollbild' + (i ? ' fremd' : '') }, s); seite.style.top = -i * schritt + 'px'; band.append(seite); });
  for (const [k, v] of [['left', ziel.offsetLeft], ['top', ziel.offsetTop], ['width', ziel.offsetWidth], ['height', hoch]]) walze.style[k] = v + 'px';
  ziel.after(walze); ziel.style.visibility = 'hidden';
  // Braucht ein durchlaufendes Rezept mehr Höhe als das Ergebnis, steht sein Name in einer Zeile
  const zuHoch = [...band.children].filter(n => $$('.auf>div:last-child', n)[0]?.offsetHeight > hoch - 8); for (const n of zuHoch) n.classList.add('knapp');
  const lauf = band.animate([{ transform: `translateY(${seiten.length * schritt}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.22,.61,.2,1)', fill: 'both' });
  const ende = () => { rollen = rollen.filter(f => f !== ende); ziel.style.visibility = ''; walze.remove(); lauf.cancel(); };
  rollen.push(ende); lauf.finished.then(ende, () => {});
  walze.addEventListener('click', beendeRollen); // Antippen überspringt
}
// Die Rezepte vor dem Ergebnis, das nächste zuerst; ganz hinten steht das bisherige, damit es nahtlos losläuft
function rollFolge(pool, ergebnis, vorher, zahl) {
  const i = pool.indexOf(ergebnis), n = pool.length;
  if (n < 2) return [];
  const l = Array.from({ length: zahl }, (_, j) => pool[(((i - 1 - j) % n) + n) % n]);
  if (vorher && vorher !== ergebnis) { while (l.at(-1) === vorher) l.pop(); l.push(vorher); }
  return l;
}
function rolleRest(ms) {
  for (const n of $$('.hab,.dazu', $('vorschlag'))) {
    const ein = n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: ms - 120, fill: 'backwards' });
    const ende = () => { rollen = rollen.filter(f => f !== ende); ein.finish(); }; // Überspringen zeigt auch den Rest sofort
    rollen.push(ende); ein.finished.then(ende, () => {});
  }
  $$('.ic', $('kWurf'))[0]?.animate([{ transform: 'rotate(-360deg)' }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.22,.61,.2,1)' });
}
function rolleVorschlag(vorher = null) {
  const { ms, zahl } = vorher ? ROLLE.weiter : ROLLE.erst, folge = rollFolge(reihe.map(v => v.r), reihe[stelle]?.r, vorher, zahl);
  if (!folge.length) return;
  rolle($$('.vk', $('vorschlag'))[0], folge.map(vorKopf), ms); rolleRest(ms);
}
// 3 in 1: drei Walzen, die nacheinander stehen bleiben
function rolleKombi(vorher = []) {
  const { ms, zahl } = vorher.length ? ROLLE.weiter : ROLLE.erst;
  let ende = 0;
  $$('.teile>.teil', $('vorschlag')).forEach((t, i) => {
    const folge = kombi[i] ? rollFolge(teilPasst(TEILE[i]).sort(SORT.name), kombi[i], vorher[i], zahl + i) : [];
    if (folge.length) rolle(t.firstChild, folge.map(r => kombiKachel(r, i, false).firstChild), ende = ms * (.6 + i * .2));
  });
  if (ende) rolleRest(ende);
}
const vorKopf = r => el('div', { class: 'vk' }, bildVon(r), el('h2', { text: r.name }), el('p', {}, ernIkon(r.ern), proteinIkon(r), ohneAngaben(r) || [zeitPaar(r), r.ern, proteinName(r.protein)].filter(Boolean).join(' · ')));
function zeichneVorschlag() {
  const v = reihe[stelle]; if (!v) return;
  merkeVor(v.r, true);
  const { r, da, fehlt } = v, mit = K.vorrat.length > 0;
  const punkt = (ja, t, u) => el('div', { class: 'hab' + (ja ? ' ja' : '') }, ikon(ja ? 'ok' : 'plus'), el('div', {}, t, el('span', { text: u })));
  $('vorschlag').replaceChildren(
    el('div', { class: 'kopf' }, el('button', { class: 'rund', 'aria-label': 'Zurück zu den Fragen', klick: zuFragen }, ikon('zurueck')), el('b', { text: `Vorschlag ${stelle + 1} von ${reihe.length}`, role: 'status' }), birne('vorschlag')),
    el('div', { class: 'vor' }, vorKopf(r),
      mit && da.length ? punkt(true, da.join(', '), 'hast du da') : null,
      mit && fehlt.length ? punkt(false, fehlt.join(', '), 'fehlt noch') : null,
      mit && !fehlt.length && r.zutaten.length ? punkt(true, 'Alles da', 'du kannst sofort loslegen') : null,
      !mit && fehlt.length ? punkt(false, fehlt.join(', '), 'brauchst du') : null));
  zeigeVorschlag(zuFragen, {
    text: 'Rezept öffnen', tu: () => zeige(r, $$('.vor', $('vorschlag'))[0]), alle: reihe.length,
    wurf: reihe.length > 1 && (() => { stelle = (stelle + 1) % reihe.length; zeichneVorschlag(); rolleVorschlag(r); }), wurfText: 'Anderer Vorschlag',
  });
}
let vorschlagZurueck = null; // wohin Pfeil und Wischen führen
// Die Knöpfe unten: im Filter Anzeigen und Zurücksetzen, bei den Fragen Los und Zurücksetzen, beim Vorschlag Alle anzeigen (bei 3 in 1 Einkaufen), Öffnen und Würfeln
let knoepfe = null;
function zeichneFrei() {
  const filter = $('dFilter').open, fragen = !filter && $('vorschlag').hidden, k = filter || fragen ? null : knoepfe;
  $('kFrei').hidden = !filter && (Z.tab !== 'kochen' || !fragen && !k);
  $('fLos').hidden = $('fWeg').hidden = !filter; $('kLos').hidden = $('kWeg').hidden = !fragen; $('kAuf').hidden = $('kWurf').hidden = !k; $('kAlle').hidden = !k?.alle && !k?.kauf;
  if (!k) return;
  $('kAuf').textContent = k.text; $('kAuf').disabled = !k.tu;
  $('kWurf').disabled = !k.wurf; $('kWurf').setAttribute('aria-label', k.wurfText);
  if (k.kauf) { $('kAlle').replaceChildren(ikon('korb')); $('kAlle').setAttribute('aria-label', 'Zutaten einkaufen'); }
  if (k.alle) { $('kAlle').replaceChildren(ikon(Z.balken ? 'balken' : 'kacheln')); $('kAlle').setAttribute('aria-label', k.alle === 1 ? 'Bei Rezepte anzeigen' : `Alle ${k.alle} passenden Rezepte anzeigen`); }
}
$('kAuf').addEventListener('click', () => knoepfe?.tu());
$('kWurf').addEventListener('click', () => knoepfe?.wurf());
function zeigeVorschlag(zurueckNach, unten = null, breit = false) {
  vorschlagZurueck = zurueckNach; knoepfe = unten; $('s-kochen').classList.toggle('breit', breit);
  $('fragen').hidden = true; $('vorschlag').hidden = false; zeichneFrei(); scrollTo(0, 0); vorschlagHoehe();
}
function zuFragen() {
  $('s-kochen').classList.remove('breit'); $('vorschlag').hidden = true; $('fragen').hidden = false; zeichneFrei(); scrollTo(0, 0); fragenHoehe();
}
$('kLos').addEventListener('click', losGehts);
// Alle Vorschläge auf einmal: die Auswahl ersetzt den Filter bei „Rezepte“, dort lässt sie sich weiter ändern
function zeigeAlle() {
  beendeRollen();
  Object.assign(F, { ern: new Set(K.ern), protein: new Set(K.protein), von: K.von, zeit: K.zeit, zub: new Set(K.zub), mit: [], ohne: [...K.ohne], art: K.vorrat.length ? 'hab' : 'mit' });
  Z.gang = new Set(K.gang); Z.sort = K.vorrat.length ? 'vorrat' : Z.sort; STAND.rezepte = 0;
  geheZu('rezepte');
}
$('kAlle').addEventListener('click', () => knoepfe?.kauf ? knoepfe.kauf() : zeigeAlle());

/* ---------- 3 in 1 ---------- */
let kombi = [];
// Beilagen ohne eigenen Gang in der App und von Hand zugeordnete Rezepte gehören zum Hauptgang
const teilGang = r => gangPasst(r, K.gang) || (K.gang.has('Hauptgang') && (r.k.datei in eigeneTeile || !r.gang.some(g => GAENGE.includes(g))));
const teilPasst = t => R.filter(r => teilVon(r) === t && teilGang(r) && wahlPasst(r, K, t));
const teilDa = t => R.some(r => teilVon(r) === t);
// Nach Los, mit Vorrat zuerst das, wofür am wenigsten fehlt; "nicht" möglichst vermeiden
function zieheTeil(t, nicht = null) {
  const los = lose(), l = teilPasst(t), andere = l.filter(r => r !== nicht), wahl = (andere.length ? andere : l).map(r => ({ r, f: K.vorrat.length && !nicht ? vergleiche(r).fehlt.length : 0, z: los(r) }));
  return wahl.sort((a, b) => a.f - b.f || a.z - b.z)[0]?.r ?? null;
}
// Fehlt ein Baustein, führt der Knopf trotzdem weiter: dort lässt sich ein Rezept zuordnen
function zeichneDreiKnopf() {
  const fehlt = TEILE.filter(t => !teilPasst(t).length);
  $('kLos').disabled = !R.length;
  $('kLos').textContent = !R.length ? 'Noch keine Rezepte' : !fehlt.length ? 'Kombi vorschlagen' : !TEILE.some(teilDa) ? 'Bausteine festlegen' : fehlt.length === 3 ? 'Keine Kombi passt' : `Es fehlt: ${fehlt.join(' und ')}`;
}
function fehltKachel(i) {
  const t = TEILE[i];
  return el('div', { class: 'teil fehlt' }, el('button', { class: 'auf', klick: () => ordneZu(t) }, el('div', { class: 'bild ohne' }, ernIkon(t)), el('div', {}, el('small', { text: t }), el('b', { text: teilDa(t) ? 'Keins passt zu den Filtern' : 'Noch kein Rezept' }), el('span', { class: 'zt', text: 'Rezept zuordnen' }))));
}
const kombiKachel = (r, i, tausch) => !r ? fehltKachel(i) : el('div', { class: 'teil' },
  el('button', { class: 'auf', klick: e => zeige(r, e.currentTarget.closest('.teil')) }, bildVon(r), el('div', {}, el('small', { text: TEILE[i] }), el('b', { text: r.name }), el('span', { class: 'zt' }, ernIkon(r.ern), proteinIkon(r), ohneAngaben(r) || zeitPaar(r)))),
  tausch ? el('button', { class: 'tausch', 'aria-label': `${TEILE[i]} tauschen`, klick: () => tausche(i) }, ikon('tausch'), el('span', { text: 'Tauschen' })) : null);
const birne = seite => el('button', { class: 'rund birne', 'data-birne': seite, 'aria-label': 'Diese Seite erklären' }, ikon('birne'));
const kombiKopf = (titel, nach) => el('div', { class: 'kopf' }, el('button', { class: 'rund', 'aria-label': 'Zurück', klick: nach }, ikon('zurueck')), el('b', { text: titel, role: 'status' }), birne('vorschlag'));
// Alle drei zusammen, von jedem eine Portion: ein gemeinsames Bild und die Summe der Nährwerte
function zusammen() {
  const teile = kombi.map(r => ({ r, w: proPortion(r.k.daten) })), da = teile.filter(t => t.w).map(t => t.w), ohne = teile.filter(t => !t.w).map(t => t.r.name);
  if (!da.length) return '';
  const summe = f => da.reduce((s, w) => s + f(w), 0), [p, k, f] = [0, 1, 2].map(i => summe(w => w.makro[i])), [pflanzlich, beilage, milch, fleisch] = [0, 1, 2, 3].map(i => summe(w => w.herkunft[i]));
  const ca = art => da.some(w => w[art]) ? 'ca. ' : '';
  const wert = (farbe, name, g) => { const i = el('i'); i.style.background = farbe; return el('span', {}, i, name, el('em', { text: `${ca('makroCa')}${Math.round(g)} g` })); };
  const bild = { zub: [...new Set(kombi.flatMap(r => r.zub))], anteile: anteile({ eiweiss_portion: p, kohlenhydrate_portion: k, fett_portion: f, herkunft: { pflanzlich, beilage, milch, fleisch } }) };
  return el('div', { class: 'teil summe dazu' }, el('div', { class: 'auf' }, bildVon(bild), el('div', {},
    el('small', { text: ohne.length ? `Zusammen, ohne ${ohne.join(' und ')}` : 'Zusammen, 1 Portion' }), el('b', { text: `${ca('kcalCa')}${Math.round(summe(w => w.kcal))} kcal` }),
    el('div', { class: 'werte' }, wert(FARBEN.oben[0], 'Protein', p), wert(FARBEN.oben[1], 'Kohlenhydrate', k), wert(FARBEN.oben[2], 'Fett', f)))));
}
function zeichneKombi() {
  for (const r of kombi) if (r) merkeVor(r, true);
  const ganz = kombi.every(Boolean), kaufbar = ganz ? kombi.filter(r => r.zutaten.length) : [];
  $('vorschlag').replaceChildren(kombiKopf('Vorschlag 3 in 1', zuFragen),
    el('div', { class: 'teile' }, ...kombi.map((r, i) => kombiKachel(r, i, true))),
    ganz ? zusammen() : '');
  zeigeVorschlag(zuFragen, {
    text: 'Das koche ich', tu: ganz && (() => { const l = kombi; zeichneFertig(); koche(new Date(), 'heute', l); }), kauf: kaufbar.length > 0 && (() => zeigeEinkauf(kaufbar, false)), wurfText: 'Andere Kombi',
    wurf: TEILE.some(t => teilPasst(t).length > 1) && (() => { const vorher = kombi; kombi = TEILE.map((t, i) => zieheTeil(t, kombi[i])); zeichneKombi(); rolleKombi(vorher); }),
  }, true);
}
function zeichneFertig() {
  $('vorschlag').replaceChildren(kombiKopf('Deine 3 in 1', zeichneKombi), el('div', { class: 'teile fertig' }, ...kombi.map((r, i) => kombiKachel(r, i, false))));
  zeigeVorschlag(zeichneKombi, null, true);
}
function teilListe(titel, hinweis, liste, zeichen, klick) {
  $('tTeil').textContent = titel; $('teilHinweis').textContent = hinweis; $('teilHinweis').hidden = !hinweis;
  $('teilListe').replaceChildren(...liste.map(r => el('button', { class: 'zeile', 'aria-pressed': String(zeichen(r)), klick: () => klick(r) },
    el('b', { text: r.name }), el('span', { text: zeitPaar(r) || '' }), ikon(zeichen(r) ? 'ok' : 'leer'))));
}
function tausche(i) {
  teilListe(`${TEILE[i]} tauschen`, '', teilPasst(TEILE[i]).sort(SORT.name), r => r === kombi[i], r => { kombi[i] = r; $('dTeil').close(); });
  $('teilMehr').hidden = false; $('teilMehr').onclick = () => ordneZu(TEILE[i]);
  $('dTeil').showModal();
}
// Zuordnung von Hand berichtigen
function ordneZu(t) {
  const male = () => teilListe(t, 'Antippen ändert die Zuordnung.', R.filter(r => !r.gang.length || r.gang.some(g => !['Dessert', 'Backen'].includes(g)) || teilVon(r)).sort((a, b) => (teilVon(b) === t) - (teilVon(a) === t) || SORT.name(a, b)), r => teilVon(r) === t, r => {
    eigeneTeile[r.k.datei] = teilVon(r) === t ? '' : t; merke('bausteine', eigeneTeile); male();
  });
  male(); $('teilMehr').hidden = true; if (!$('dTeil').open) $('dTeil').showModal();
}
// Danach die Kombi auffrischen: was noch passt, bleibt stehen
$('dTeil').addEventListener('close', () => {
  kombi = TEILE.map((t, i) => kombi[i] && teilPasst(t).includes(kombi[i]) ? kombi[i] : zieheTeil(t));
  zeichneFragen(); zeichneKombi();
});

/* ---------- Bedienung ---------- */
// Blauen Rahmen nur bei Bedienung mit einer Tastatur zeigen, nicht beim Antippen
addEventListener('keydown', e => { if (e.key === 'Tab') document.documentElement.classList.add('tasten'); }, true);
addEventListener('pointerdown', () => document.documentElement.classList.remove('tasten'), true);
// Vier Raupen: ein Knopf der Leiste wächst nach oben zu zwei bis fünf verbundenen Kreisen.
// Beide öffnen sich durch langes Drücken oder nochmaliges Antippen, wenn der Bereich schon offen ist
// filter: „Rezepte“ zeigt Filter, Favoriten, Ordner und Suche. Ist etwas gefiltert, geht ihre Pille am Filterknopf zur Seite über und schließt die Tags ein
// kalender: der Kalender zeigt die Auswertung
// wagen: der Einkaufswagen zeigt Leeren und An Pon senden
// einst: die Einstellungen zeigen die Hilfe
// kopf: Höhe des obersten Kreises über dem Knopf, tempo ist die Geschwindigkeit
// ROHR: Länge der Leiste mit den Tags ab ihrem Anfang (bei offener Raupe die Mitte des Filterknopfs), WEG: Abstand des Knopfs „Zurücksetzen“ davon
const RAUPEN = { filter: { huelle: $('rFilter'), perlen: ['mFilter', 'mFav', 'mOrdn'], kopf: 0, tempo: 0 }, kalender: { huelle: $('rKalender'), perlen: ['mAus'], kopf: 0, tempo: 0 }, wagen: { huelle: $('rWagen'), perlen: ['mLeer', 'mPon'], kopf: 0, tempo: 0 }, einst: { huelle: $('rEinst'), perlen: ['mHilfe'], kopf: 0, tempo: 0 } };
// Höhe jedes Kreises über dem Knopf. Ist die Leiste mit den Tags da, steht der Filterknopf von Anfang an auf ihrer Höhe und die übrigen Kreise steigen aus ihm auf
const hoehen = n => { const { kopf } = RAUPEN[n], zahl = stufen(n), fest = n === 'filter' && BAND.fest; return Array.from({ length: zahl + 1 }, (_, i) => fest && i ? hoch() / 2 + (i - 1) * kopf / zahl : i * kopf / zahl); };
// BAND: Ist die Raupe zu (wert 100), liegen die Tags als eigene Leiste über der ganzen unteren Leiste. Geht sie auf (0), rutschen sie nach rechts an den Filterknopf
const BAND = { wert: 100, tempo: 0, fest: false }, bandAnfang = H => H / 2 * BAND.wert / 100; // so weit beginnt die Leiste links von der Mitte des Filterknopfs
const bandDa = () => inRezepten() && (!menue || menue === 'filter') && filterZahl() > 0;
const raupeSteht = H => (hoehen('filter')[1] - H / 2 - 16) / (H / 2 - 18) > .02; // dann hängt der Ausläufer am Filterknopf, vorher schwebt er für sich
// Wie weit das linke Ende der Leiste schon zum Filterknopf geworden ist, 0 bis 1
const knospe = () => { const p = Math.min(1, RAUPEN.filter.kopf / (1.2 * hoch())); return p * p * (3 - 2 * p); };
const ROHR = { lang: 0, tempo: 0 }, WEG = { lang: 0, tempo: 0 }, LAUF = { an: false, zeit: 0 };
let menue = null; // welche Raupe gerade zur Auswahl offen ist
let ort = ''; // wo man bei „Rezepte“ zuletzt war: 'favoriten', 'ordner', 'filter' (das Fenster) oder '' für die Liste. Bleibt beim Wechsel in andere Bereiche
const NEBEN = { kalender: 'auswertung', einst: 'hilfe' }; // zweite Ansicht eines Bereichs, erreichbar über seine Raupe
const LIEGT = {}; // offen gelassenes Rezept je Bereich, siehe legeRezeptWeg
const rezeptOffen = tab => Z.tab === tab ? !$('anzeige').hidden && !$('anzeige').classList.contains('schliesst') : !!LIEGT[tab] && R.some(r => r.k.datei === LIEGT[tab].datei);
const zuletzt = { kalender: 'kalender', einst: 'einst' }; // welche der beiden zuletzt offen war. Bleibt wie ort beim Wechsel in andere Bereiche
const KEHLE = 14;
const hoch = () => 2 * ($('unten').clientHeight - 2); // Höhe des zweiten Kreises über dem Knopf, wenn offen
// Fenster, die über der Leiste enden: die Leiste bleibt sichtbar und bedienbar. fenster() ist das vorderste
const FENSTER = ['dZutat', 'dFilter', 'dEinkauf', 'dAus', 'dAngaben', 'dTeilen', 'dPapier', 'dOrdner', 'dMit', 'dDropbox', 'dStart', 'dSkill'];
const fenster = () => FENSTER.map($).find(d => d.open && !d.classList.contains('seite'));
function oeffneFenster(d) { if (!d.open) d.show(); zeichneFrei(); sperreSeite(); stupse(); }
for (const id of FENSTER) $(id).addEventListener('close', () => { zeichneFrei(); sperreSeite(); stupse(); });
$('fensterGrund').addEventListener('click', () => { if (performance.now() > klickAus) fenster()?.close(); });
const stufen = n => ({ filter: 4, kalender: 1, wagen: 2, einst: 1 })[n], hochVon = n => hoch() / 2 * stufen(n); // Kreise über dem Knopf
const inRezepten = () => Z.tab === 'rezepte' && !fenster() && ($('anzeige').hidden || $('anzeige').classList.contains('schliesst')) && !document.body.classList.contains('suchend') && !TAGE.rezept;
const raupeAuf = n => menue === n;
// Rechts endet die geschlossene Leiste bündig mit der unteren: 26 ist der Halbmesser des Kreises „Zurücksetzen“, 30 sein Abstand vom Ende der Tags
const rohrZiel = () => {
  if (!bandDa()) return 0;
  return menue ? $('gewaehlt').offsetWidth : $('unten').clientWidth - 56;
};
const wegZiel = () => rohrZiel() ? rohrZiel() + 30 : 0;
// Übergang vom runden Ende des Arms (Halbmesser a) zum Kreis „Zurücksetzen“ (Halbmesser g, wächst beim Ausfahren) mit einer Kehle q.
// Liefert die Berührpunkte, gemessen von der Mitte des runden Endes. Nichts, solange der Kreis noch dahinter steckt
function letztes(a, q, voll) {
  const p = Math.min(1, Math.max(0, (WEG.lang - ROHR.lang) / 30)), g = voll * p, D = WEG.lang - ROHR.lang + 16;
  const px = ((a + q) ** 2 - (g + q) ** 2 + D * D) / (2 * D), hh = (a + q) ** 2 - px * px; if (g < 4 || hh <= q * q) return null;
  const v = Math.sqrt(hh), t = a / (a + q), tg = g / (g + q);
  return { g, ax: px * t, ay: v * t, bx: D + (px - D) * tg, by: v * tg };
}
// So kräftig sind die Kreise, die aus dem Filterknopf aufsteigen
const steigt = auf => Math.min(1, Math.max(0, (auf - .2) / .6));
// Umriss der Raupe „Rezepte“, solange die Leiste mit den Tags da ist, im Uhrzeigersinn und für das innere wie das äußere Glas.
// Die Leiste bleibt dabei auf ihrer Höhe: ihr linkes Ende wächst an Ort und Stelle zum Filterknopf, verbindet sich nach unten, und die übrigen Kreise steigen daraus auf.
// x, u: Mitte des Knopfs „Rezepte“, R0: sein Halbmesser, a: halbe Höhe der Leiste, voll: Halbmesser des Filterknopfs am Ende, eng: halbe Breite der Verengung am Ende,
// q: Kehle über der Leiste, rand: so weit liegt der Umriss außerhalb des inneren, letzt: Maße für den Kreis „Zurücksetzen“, o: Oberkante der unteren Leiste (nur außen).
// fest sagt, ob beides schon verbunden ist
function umrissMitLeiste({ x, u, R0, a: A0, voll, eng: schmal, q, rand, letzt, o }) {
  const H = $('unten').clientHeight || 68, R = H / 2, S0 = hoch() / 2, m = knospe(), z = v => v.toFixed(2), mix = (v, n, t) => v + (n - v) * t;
  const K = (rad, dreh, px, py) => `A${z(rad)} ${z(rad)} 0 0 ${dreh} ${z(px)} ${z(py)}`, W = px => 'H' + z(px), S = py => 'V' + z(py);
  const an = bandAnfang(H), ende = x - an + ROHR.lang + rand, klein = Math.min(A0, Math.max(1, (ROHR.lang + 4) / 2 - 4 + rand));
  // Mitte und Halbmesser des Filterknopfs: die linke Kante bleibt stehen
  const mitte = t => x - R + mix(Math.min(20, (ROHR.lang + 4) / 2), R, t), g = mix(klein, voll, m), cx = mitte(m), y = u - S0, hh = hoehen('filter'), zahl = hh.length - 1, oben = u - hh[zahl], auf = y - oben;
  // Verbindung nach unten: j wächst von 0 (berührt sich gerade) bis 1 (fertige Verengung)
  const AB = .55, j = Math.max(0, (m - AB) / (1 - AB)), fest = m > AB, spalt = Math.max(0, S0 - R0 - mix(klein, voll, AB)) / 2, naht = mitte(AB) - (o ? spalt : 0);
  const hals = (s, b) => { // Kehle links (s = -1) oder rechts (s = 1), deren engste Stelle b neben der Mitte liegt
    const F = f => [x + s * (b + f), u - Math.sqrt(Math.max(0, (R0 + f) ** 2 - (b + f) ** 2))], frei = f => { const [px, py] = F(f); return Math.hypot(px - cx, py - y) - g - f; };
    let lo = 0, hi = 1; while (frei(hi) > 0 && hi < 4000) { lo = hi; hi *= 2; }
    for (let i = 0; i < 30; i++) { const f = (lo + hi) / 2; if (frei(f) > 0) lo = f; else hi = f; }
    const [px, py] = F(hi), t = g / (g + hi), n = R0 / (R0 + hi); return { f: hi, hx: cx + (px - cx) * t, hy: y + (py - y) * t, tx: x + (px - x) * n, ty: u + (py - u) * n };
  };
  // Verengung zwischen den aufsteigenden Kreisen, f = 0 heißt noch glatt
  const h = auf / (zahl - 1) / 2, eng = Math.min(1, Math.max(0, (2 * h - R - 16) / (S0 - R - 16))), b = mix(g, schmal, eng), f = eng > .02 ? (b * b + h * h - g * g) / (2 * (g - b)) : 0, tf = g / (g + f), bx = (b + f) * tf, by = h * tf;
  // links hinauf, über den obersten Kreis und rechts hinunter bis zum Filterknopf
  let d = '';
  if (f) for (let i = 1; i < zahl; i++) d += K(g, 1, cx - bx, u - hh[i] - by) + K(f, 0, cx - bx, u - hh[i + 1] + by); else d += K(g, 1, cx - g, y) + S(oben);
  d += K(g, 1, cx, oben - g);
  if (f) for (let i = zahl; i > 2; i--) d += K(g, 1, cx + bx, u - hh[i] + by) + K(f, 0, cx + bx, u - hh[i - 1] - by);
  // die Leiste nach rechts, oben weich angesetzt
  const a = mix(klein, A0 * Math.min(1, Math.max(0, (ende - cx - g) / 10)), m), t = g / (g + q), dy = a + q;
  let dx = Math.sqrt(Math.max(0, (g + q) ** 2 - dy * dy)), arm = '';
  if (!f && auf < dy) { const w = dy - auf; dx = Math.sqrt(Math.max(0, (g + q) ** 2 - w * w)); arm = K(g, 1, cx + dx * t, oben - w * t); }
  else if (!f) { dx = g + q; arm = K(g, 1, cx + g, oben) + S(y - dy); }
  else if (dy * t <= by) arm = K(g, 1, cx + bx, u - hh[2] + by) + K(f, 0, cx + bx, y - by) + K(g, 1, cx + dx * t, y - dy * t);
  else { // die Kehle über der Leiste liegt noch in der Verengung
    const fx = cx + b + f, fy = y - h, n = f / Math.max(.1, f - q), qx = fx - Math.sqrt(Math.max(0, (f - q) ** 2 - (y - dy - fy) ** 2));
    dx = qx - cx; arm = K(g, 1, cx + bx, u - hh[2] + by) + K(f, 0, fx + (qx - fx) * n, fy + (y - dy - fy) * n);
  }
  const rx = Math.min(a, ende - cx - dx), da = a > .5 && rx > .3, luft = o - y - a;
  const k = o ? mix(spalt, Math.max(1, Math.min(9, da ? luft / 2 : 9)), j) : mix(Math.min(spalt, q), q, j), ux = Math.sqrt(Math.max(0, (g + k) ** 2 - (a + k) ** 2)), tk = g / (g + k);
  const rund = !!o && fest && da && luft <= 2 * k + .5; // unter der Leiste ist nur Platz für einen Halbkreis
  if (da) {
    const e = ende - rx, L = rx === a && a === A0 && letztes(a, ...letzt), gx = x - an + WEG.lang;
    d += arm + K(q, 0, cx + dx, y - a) + W(e);
    d += L ? K(a, 1, e + L.ax, y - L.ay) + K(letzt[0], 0, e + L.bx, y - L.by) + K(L.g, 1, gx, y - L.g) + K(L.g, 1, gx + L.g, y) + K(L.g, 1, gx, y + L.g) + K(L.g, 1, e + L.bx, y + L.by) + K(letzt[0], 0, e + L.ax, y + L.ay) + K(a, 1, e, y + a)
      : `A${z(rx)} ${z(a)} 0 0 1 ${z(ende)} ${z(y)}A${z(rx)} ${z(a)} 0 0 1 ${z(e)} ${z(y + a)}`;
    d += W(cx + ux) + (rund ? K(k, 0, cx + ux - k, y + a + k) + K(k, 0, cx + ux, o) : K(k, 0, cx + ux * tk, y + (a + k) * tk));
  } else d += (f ? K(g, 1, cx + bx, u - hh[2] + by) + K(f, 0, cx + bx, y - by) : K(g, 1, cx + g, oben) + S(y)) + K(g, 1, cx + g, y);
  const links = K(R0, 1, x, u - R0), rechts = K(R0, 1, x + R0, u) + K(R0, 1, x, u + R0) + K(R0, 1, x - R0, u) + 'Z', start = `M${z(x - R0)} ${z(u)}`;
  if (!fest) return { fest, pfad: (o ? '' : start + links + rechts) + `M${z(cx - g)} ${z(y)}` + d + K(g, 1, cx, y + g) + K(g, 1, cx - g, y) + 'Z' };
  const V = hals(-1, mix(x - naht, schmal, j)), hin = K(R0, 1, V.tx, V.ty) + K(V.f, 0, V.hx, V.hy) + d;
  if (!o) { const N = hals(1, mix(naht - x, schmal, j)); return { fest, pfad: start + hin + K(g, 1, N.hx, N.hy) + K(N.f, 0, N.tx, N.ty) + rechts }; }
  const w = o - k - y, vx = Math.sqrt(Math.max(0, (g + k) ** 2 - w * w));
  return { fest, pfad: hin + (rund ? '' : K(g, 1, cx + vx * tk, y + w * tk) + K(k, 0, cx + vx, o)) };
}
function stelleRaupen() {
  const H = $('unten').clientHeight || 68, klein = H / 2 - 6;
  for (const n in RAUPEN) {
    const { huelle, perlen, kopf } = RAUPEN[n], zahl = stufen(n), auf = Math.min(1, kopf / hochVon(n)), r = klein + 4 * auf, x = 71, s = kopf / zahl, k = r + KEHLE, hh = hoehen(n);
    // Zwischen zwei Kreisen liegt links und rechts je ein Bogen, der beide berührt: so entsteht die Verengung
    const bogen = i => { const h = Math.min((hh[i + 1] - hh[i]) / 2, k - 9); return [r / k * Math.sqrt(k * k - h * h), r / k * h]; }, u = 299, m = u - s, o = u - hh[zahl];
    const pille = () => {
      const B = (rad, dreh, px, py, ry = rad) => `A${rad.toFixed(2)} ${ry.toFixed(2)} 0 0 ${dreh} ${px.toFixed(2)} ${py.toFixed(2)}`;
      // Ausläufer am Filterknopf: weich angesetzt, halb so hoch wie der Kreis, rund am Ende
      const a = 16, q = 10, ab = Math.sqrt((r + q) ** 2 - (a + q) ** 2), t = r / (r + q), an = bandAnfang(H), ende = ROHR.lang - an, rx = Math.min(a, ende - ab);
      // Daran hängt der Kreis zum Zurücksetzen (Halbmesser 22) als letztes Glied
      const e = x + ende - rx, gx = x + WEG.lang - an, L = rx === a && letztes(a, 12, 22), X = (px, py) => [e + px, m + py];
      const spitze = L ? B(a, 0, ...X(L.ax, L.ay)) + B(12, 1, ...X(L.bx, L.by)) + B(L.g, 0, gx, m + L.g) + B(L.g, 0, gx + L.g, m) + B(L.g, 0, gx, m - L.g) + B(L.g, 0, ...X(L.bx, -L.by)) + B(12, 1, ...X(L.ax, -L.ay)) + B(a, 0, e, m - a) : B(rx, 0, x + ende, m, a) + B(rx, 0, e, m - a, a);
      const arm = n === 'filter' && rx > .5 && raupeSteht(H)
        ? B(r, 0, x + ab * t, m + (a + q) * t) + B(q, 1, x + ab, m + a) + `H${(x + ende - rx).toFixed(2)}` + spitze + `H${(x + ab).toFixed(2)}` + B(q, 1, x + ab * t, m - (a + q) * t) : '';
      let d = `M${x} ${u + r}`;
      for (let i = 0; i < zahl; i++) { const [b, v] = bogen(i); d += B(r, 0, x + b, u - hh[i] - v) + B(KEHLE, 1, x + b, u - hh[i + 1] + v) + (i ? '' : arm); }
      d += B(r, 0, x + r, o) + B(r, 0, x, o - r) + B(r, 0, x - r, o);
      for (let i = zahl; i > 0; i--) { const [b, v] = bogen(i - 1); d += B(r, 0, x - b, u - hh[i] + v) + B(KEHLE, 1, x - b, u - hh[i - 1] - v); }
      d += B(r, 0, x, u + r) + 'Z';
      // Raupe zu: dieselbe Pille für sich, links rund
      const c = Math.min(20, (ROHR.lang + 4) / 2) - 4;
      if (n === 'filter' && !raupeSteht(H) && ROHR.lang > 6) {
        const my = u - H + 2, l = x - an + 4, e = x + ende - c, L = c === a && letztes(a, 12, 22), P = (px, py) => [e + px, my + py];
        d += `M${(l + c).toFixed(2)} ${(my + c).toFixed(2)}H${e.toFixed(2)}` + (L ? B(a, 0, ...P(L.ax, L.ay)) + B(12, 1, ...P(L.bx, L.by)) + B(L.g, 0, gx, my + L.g) + B(L.g, 0, gx + L.g, my) + B(L.g, 0, gx, my - L.g) + B(L.g, 0, ...P(L.bx, -L.by)) + B(12, 1, ...P(L.ax, -L.ay)) + B(a, 0, e, my - a) : B(c, 0, e + c, my) + B(c, 0, e, my - c)) + `H${(l + c).toFixed(2)}` + B(c, 0, l, my) + B(c, 0, l + c, my + c) + 'Z';
      }
      return d;
    };
    const mitLeiste = n === 'filter' && BAND.fest, eng = Math.sqrt((klein + 4 + KEHLE) ** 2 - (hoch() / 4) ** 2) - KEHLE;
    const [glas, rand] = $$('.haut>*', huelle), d = mitLeiste ? umrissMitLeiste({ x, u, R0: r, a: 16, voll: klein + 4, eng, q: 10, rand: 0, letzt: [12, 22] }).pfad : pille();
    rand.firstChild.setAttribute('d', d); glas.style.clipPath = $$('.menue', huelle)[0].style.clipPath = `path("${d}")`;
    // Die Symbole wandern mit ihren Kreisen nach oben und werden dabei von blass zu kräftig
    perlen.forEach((id, i) => {
      const w = mitLeiste && !i ? knospe() : 1; // der Filterknopf wächst aus dem linken Ende der Leiste
      $(id).style.transform = w < 1 ? `translate(${((H / 2 - 20) * (w - 1)).toFixed(2)}px,${(-hh[1]).toFixed(2)}px) scale(${((16 + (H / 2 - 18) * w) / (H / 2 - 2)).toFixed(3)})` : `translateY(${(-hh[i + 1]).toFixed(2)}px)`;
      $(id).style.opacity = (mitLeiste ? i ? steigt(auf) : w * w : auf ** 1.5).toFixed(3);
    });
  }
  // Die Lupe ist der oberste Kreis
  const { kopf } = RAUPEN.filter, l = $('suchleiste'), beimFilter = 2 - H, an = bandAnfang(H), zu = BAND.fest ? (1 - knospe()) ** 2 : BAND.wert / 100;
  l.style.setProperty('--y', (H + 2 - hoehen('filter').at(-1)).toFixed(2) + 'px'); l.style.setProperty('--sicht', (BAND.fest ? steigt(kopf / hochVon('filter')) : Math.min(1, kopf / hochVon('filter')) ** 1.5).toFixed(3));
  // In der Leiste liegen die Tags. Beim Einfahren rutschen sie nach links weg, bei offener Raupe hinter den Filterknopf
  const g = $('gewaehlt'), knapp = ROHR.lang > H / 2, s = an + zu * (14 - H), rest = Math.max(0, g.offsetWidth + s - ROHR.lang); // s: ohne Filterknopf daneben beginnen sie weiter links
  const links = BAND.fest ? 8 - H / 2 + (H - 10) * Math.min(1, knospe() / .6) : (8 - H / 2) * zu; // ab hier sind sie zu sehen, nie über dem Filterknopf
  g.style.visibility = knapp ? 'visible' : 'hidden'; g.style.transform = `translate(${(s - an).toFixed(2)}px,${beimFilter}px)`; g.style.clipPath = `inset(0 ${rest.toFixed(2)}px 0 ${(an + links - s).toFixed(2)}px)`;
  g.firstElementChild.style.transform = `translateX(${(-rest).toFixed(2)}px)`;
  $('mFilter').classList.toggle('an', ort === 'filter' || filterZahl() > 0 || knapp);
  $('gWeg').style.transform = `translate(${(WEG.lang - an).toFixed(2)}px,${beimFilter}px)`;
  // Kommt er dem Ausläufer oder dem Filterknopf ganz nah, blendet er aus statt darüber zu liegen
  const sicht = Math.min(1, Math.max(0, (WEG.lang - Math.max(ROHR.lang, H / 2) - 12) / 16)); $('gWeg').style.opacity = sicht.toFixed(3); $('gWeg').style.visibility = sicht ? 'visible' : 'hidden';
  stelleSockel(H);
}
// Die Pille dahinter wächst mit: Türme hinter den Raupen, zwischen den Kreisen verjüngt wie die Raupen selbst.
// Am Filterknopf ein Arm hinter den Tags und als letztes Glied der Kreis zum Zurücksetzen, alles weich verbunden
const TAILLE = .38; // wie tief die Verengung reicht, als Anteil des Halbmessers
function stelleSockel(H) {
  const R = H / 2, l = 40, w = l + $('unten').clientWidth, u = $('sockel').clientHeight - 40, o = u - H; // u: Unterkante der Leiste, die Fläche ragt überall 40 px hinaus
  const z = x => x.toFixed(2), A = (rx, ry, dreh, x, y) => `A${z(rx)} ${z(ry)} 0 0 ${dreh} ${z(x)} ${z(y)}`, K = (rad, dreh, x, y) => A(rad, rad, dreh, x, y), W = x => 'H' + z(x), S = y => 'V' + z(y);
  // Ein Turm über der Mitte c. auf und ab zeichnen seine linke und rechte Seite (s = -1 oder 1) vom Kreis unten bis zum obersten.
  // Solange er wächst, ist er glatt. Erst wenn die Kreise fast frei stehen, zieht er sich dazwischen zusammen
  const turm = (c, n) => {
    const hh = hoehen(n), zahl = hh.length - 1, kopf = hh[zahl], m = i => o + R - hh[i];
    // Taille zwischen Kreis i und i + 1: f ist der Halbmesser ihrer Kehle, 0 heißt glatt
    const taille = i => {
      const schritt = hh[i + 1] - hh[i], eng = Math.min(1, Math.max(0, (schritt - R - 16) / (H - 2 - R - 16))), h = schritt / 2, b = R * (1 - TAILLE * eng);
      const f = eng > .02 ? (b * b + h * h - R * R) / (2 * (R - b)) : 0, t = R / (R + f); return { eng, f, bx: (b + f) * t, by: h * t };
    };
    const { f, eng } = taille(0);
    // Übergang zur Leiste: Kehle mit Halbmesser k, die den untersten Kreis und die Oberkante der Leiste berührt
    const kehle = k => { const glatt = !f, my = glatt ? m(zahl) : m(1), dy = glatt ? Math.min(0, kopf - R - k) : o - k - my, dx = Math.sqrt(Math.max(0, (R + k) ** 2 - dy * dy)), q = R / (R + k); return { k, dx, tx: dx * q, ty: my + dy * q, gerade: glatt && kopf > R + k }; };
    const glied = (s, i, hoch) => { // vom Kreis i zum Kreis i + 1 oder zurück
      const T = taille(i), von = hoch ? m(i) : m(i + 1), nach = hoch ? m(i + 1) : m(i), v = hoch ? -T.by : T.by;
      return T.f ? K(R, 1, c + s * T.bx, von + v) + K(T.f, 0, c + s * T.bx, nach - v) : K(R, 1, c + s * R, von) + S(nach);
    };
    const reihe = (s, von, hoch) => { const l = [...Array(zahl - von).keys()].map(i => i + von); return (hoch ? l : l.reverse()).map(i => glied(s, i, hoch)).join(''); };
    return { m, f, eng, kehle, reihe };
  };
  const unten = V => 16 - 7 * V.eng;
  let d = `M${l + R} ${u}` + K(R, 1, l, u - R);
  // links: Turm über „Rezepte“, bei gewählten Filtern mit Arm
  const kf = RAUPEN.filter.kopf, x = l + R, T = turm(x, 'filter'), y = T.m(1), an = bandAnfang(H), ende = x - an + ROHR.lang + 4, arm = T.f && ROHR.lang > 1 && ende > x + R + 1;
  const top = T.m(stufen('filter'));
  // Ende der Leiste mit dem Kreis zum Zurücksetzen als letztem Glied. e, y: Mitte des runden Endes
  const spitze = (e, y) => {
    const L = letztes(20, 8, 26), gx = x - an + WEG.lang; if (!L) return '';
    return K(20, 1, e + L.ax, y - L.ay) + K(8, 0, e + L.bx, y - L.by) + K(L.g, 1, gx, y - L.g) + K(L.g, 1, gx + L.g, y) + K(L.g, 1, gx, y + L.g) + K(L.g, 1, e + L.bx, y + L.by) + K(8, 0, e + L.ax, y + L.ay) + K(20, 1, e, y + 20);
  };
  // Ist die Leiste mit den Tags da, wächst alles aus ihr heraus
  const M = BAND.fest && umrissMitLeiste({ x, u: o + R, R0: R, a: 20, voll: R, eng: R * (1 - TAILLE), q: 4, rand: 4, letzt: [8, 26], o });
  if (M) d += S(o + R) + (M.fest ? M.pfad : K(R, 1, x, o));
  else if (kf <= .1) d += S(o + R) + K(R, 1, x, o);
  else d += T.f ? T.reihe(-1, 0, true) + K(R, 1, x, top - R) : S(top) + K(R, 1, x, top - R);
  if (kf > .1 && !M) {
    if (T.f) d += T.reihe(1, 1, false);
    let k = unten(T);
    if (arm) {
      const a = 20 * Math.min(1, (ende - x - R) / 10), luft = o - y - a; k = Math.max(1, Math.min(k, luft / 2));
      const an = q => ({ q, dx: Math.sqrt((R + q) ** 2 - (a + q) ** 2), t: R / (R + q) }), O = an(4), U = an(k), rx = Math.min(a, ende - x - O.dx), e = ende - rx;
      d += K(R, 1, x + O.dx * O.t, y - (a + 4) * O.t) + K(4, 0, x + O.dx, y - a);
      d += W(e) + (rx === a && a === 20 && spitze(e, y) || A(rx, a, 1, ende, y) + A(rx, a, 1, e, y + a));
      d += W(x + U.dx);
      // Passt unter dem Arm nur noch eine Kehle, ist sie ein Halbkreis bis zur Leiste
      if (luft > 2 * k + .5) { const V = T.kehle(k); d += K(k, 0, x + U.dx * U.t, y + (a + k) * U.t) + K(R, 1, x + V.tx, V.ty) + K(k, 0, x + V.dx, o); }
      else d += K(k, 0, x + U.dx - k, y + a + k) + K(k, 0, x + U.dx, o);
    } else { const V = T.kehle(k); d += (V.gerade ? K(R, 1, x + R, top) + S(o - k) : K(R, 1, x + V.tx, V.ty)) + K(k, 0, x + V.dx, o); }
  }
  // Türme über dem Kalender, dem Einkaufswagen und, ganz am rechten Rand, über den Einstellungen
  const ke = RAUPEN.einst.kopf;
  const links = (c, V, k) => { const G = V.kehle(k); return W(c - G.dx) + K(k, 0, c - G.tx, G.gerade ? o - k : G.ty); };
  for (const [n, { kopf: kw, huelle }] of Object.entries(RAUPEN)) if (['kalender', 'wagen'].includes(n) && kw > .1) {
    const c = l + huelle.offsetLeft + huelle.offsetWidth / 2, zahl = stufen(n), V = turm(c, n), k = unten(V), G = V.kehle(k), t = V.m(zahl);
    d += links(c, V, k) + (V.f ? V.reihe(-1, 1, true) : G.gerade ? S(t) : '') + K(R, 1, c, t - R);
    d += V.f ? V.reihe(1, 1, false) + K(R, 1, c + G.tx, G.ty) : G.gerade ? K(R, 1, c + R, t) + S(o - k) : K(R, 1, c + G.tx, G.ty);
    d += K(k, 0, c + G.dx, o);
  }
  if (ke > .1) {
    const c = w - R, zahl = stufen('einst'), V = turm(c, 'einst'), k = unten(V), t = V.m(zahl);
    d += links(c, V, k) + (V.f ? V.reihe(-1, 1, true) : V.kehle(k).gerade ? S(t) : '') + K(R, 1, c, t - R) + (V.f ? V.reihe(1, 0, false) + K(R, 1, w, o + R) : K(R, 1, w, t) + S(o + R));
  } else d += W(w - R) + K(R, 1, w, o + R);
  d += K(R, 1, w - R, u) + 'Z';
  // Raupe zu: die Leiste mit den Tags schwebt für sich über der unteren
  if (M) d += M.fest ? '' : M.pfad;
  else if (!T.f && ROHR.lang > 6) {
    const a = Math.min(20, (ROHR.lang + 4) / 2), y = o + R - H + 2, e = ende - a, n = x - an;
    d += `M${z(n + a)} ${z(y + a)}` + K(a, 1, n, y) + K(a, 1, n + a, y - a) + W(e) + (a === 20 && spitze(e, y) || K(a, 1, ende, y) + K(a, 1, e, y + a)) + 'Z';
  }
  const [schatten, glas, rand] = $$('#sockel>*');
  for (const s of [schatten.firstChild, rand]) s.firstChild.setAttribute('d', d);
  schatten.style.clipPath = `path(nonzero, "M-60 -60V${u + 140}H${w + 160}V-60Z${d}")`;
  glas.style.clipPath = `path("${d}")`;
}
function bewegeRaupen(jetzt) {
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, dauer = Math.min(40, Math.max(1, jetzt - LAUF.zeit));
  // Feder: fährt weich an, schwingt beim Öffnen leicht nach (nicht bei „Bewegung reduzieren“) und läuft beim Schließen sanft aus
  const feder = (t, wert, ziel, w, daempfung) => {
    for (let rest = dauer; rest > 0; rest -= 4) { const dt = Math.min(4, rest) / 1000; t.tempo += ((ziel - t[wert]) * w * w - 2 * daempfung * w * t.tempo) * dt; t[wert] = Math.max(0, t[wert] + t.tempo * dt); }
    if (Math.abs(ziel - t[wert]) >= .3 || Math.abs(t.tempo) >= 5) return true;
    t[wert] = ziel; t.tempo = 0; return false;
  };
  let weiter = false;
  // Nur wechseln, wenn die Raupe steht, nie mitten in der Bewegung
  if (RAUPEN.filter.kopf < .1 || RAUPEN.filter.kopf === hochVon('filter')) BAND.fest = ROHR.lang > 6 || RAUPEN.filter.kopf > 0 && bandDa();
  // „Rezepte“ und „Kalender“ liegen nebeneinander: der eine Turm wächst erst, wenn der andere unten ist. Die Leiste mit den Tags macht jeder anderen Raupe Platz
  const frei = n => n === 'filter' ? RAUPEN.kalender.kopf < 6 : ROHR.lang < 60 && (n !== 'kalender' || RAUPEN.filter.kopf < 6), flott = menue && menue !== 'filter' ? 24 : 15;
  for (const n in RAUPEN) { const auf = raupeAuf(n) && frei(n); weiter = feder(RAUPEN[n], 'kopf', auf ? hochVon(n) : 0, auf ? 16 : 19, auf && !still ? .74 : 1) || weiter; }
  weiter = feder(ROHR, 'lang', rohrZiel(), flott, 1) || weiter; weiter = feder(WEG, 'lang', wegZiel(), flott, 1) || weiter; weiter = feder(BAND, 'wert', menue === 'filter' ? 0 : 100, flott, 1) || weiter;
  LAUF.zeit = jetzt; LAUF.an = weiter; if (weiter) requestAnimationFrame(bewegeRaupen);
  stelleRaupen();
}
// Nach jeder Änderung: prüfen, was offen sein soll, und die Bewegung anstoßen
function stupse() {
  for (const n in RAUPEN) { const { huelle } = RAUPEN[n], auf = raupeAuf(n); huelle.classList.toggle('auf', auf); huelle.classList.toggle('aktiv', menue === n); $$('.menue', huelle)[0].inert = !auf; $$('.kreis', huelle)[0].setAttribute('aria-expanded', String(auf)); }
  // Kleines Herz oder Filterzeichen am Knopf „Rezepte“
  const zeichen = ort || (filterZahl() ? 'filter' : '');
  $('rFilter').dataset.ort = zeichen; $('rezepteKnopf').setAttribute('aria-label', { favoriten: 'Rezepte, Favoriten', ordner: 'Rezepte, Ordner', filter: 'Rezepte, Filter' }[zeichen] || 'Rezepte');
  for (const [b, huelle, knopf, name, zusatz] of [['kalender', 'rKalender', 'kalenderKnopf', 'Kalender', 'Auswertung'], ['einst', 'rEinst', 'einstKnopf', 'Einstellungen', 'Hilfe']]) {
    const da = zuletzt[b] !== b; $(huelle).dataset.ort = da ? NEBEN[b] : ''; $(knopf).setAttribute('aria-label', da ? `${name}, ${zusatz}` : name);
  }
  // Kleine Karte am Knopf: In diesem Bereich ist noch ein Rezept offen. Sie geht vor Herz und Filterzeichen
  for (const [id, tab] of [['rezepteKnopf', ['favoriten', 'ordner'].includes(ort) ? ort : 'rezepte'], ['kalenderKnopf', zuletzt.kalender], ['kochenKnopf', 'kochen'], ['wagenKnopf', 'wagen']]) {
    const da = rezeptOffen(tab), k = $(id); k.classList.toggle('mitkarte', da);
    k.setAttribute('aria-label', (k.getAttribute('aria-label') || '').replace(', Rezept offen', '') + (da ? ', Rezept offen' : ''));
  }
  $('gewaehlt').classList.toggle('breit', menue !== 'filter');
  $('suchleiste').inert = !raupeAuf('filter') && !document.body.classList.contains('suchend');
  if (!LAUF.an) { LAUF.an = true; LAUF.zeit = performance.now(); requestAnimationFrame(bewegeRaupen); }
}
const sperreSeite = () => { $('main').inert = !!menue || !$('anzeige').hidden && !$('anzeige').classList.contains('schliesst') || suchtGerade() || !!fenster() || !!TAGE.rezept && !TAGE.druck; $('dFilter').inert = $('dZutat').open; };
function menueOffen(welche) {
  if (welche === menue) return;
  const vorher = menue; menue = welche; ROLL.finger = false; ROLL.y = scrollY;
  if (welche === 'wagen') for (const id of ['mPon', 'mLeer']) $(id).disabled = !wagen().length;
  $('unten').classList.toggle('offen', !!welche); sperreSeite();
  stupse();
  // Den Fokus nur bei Bedienung mit Tasten mitnehmen: in Safari kann er sonst die Seite verschieben
  if (document.documentElement.classList.contains('tasten')) { const { huelle, perlen } = RAUPEN[welche || vorher], p = welche && perlen.map($).find(x => !x.disabled); (p || $$('.kreis', huelle)[0]).focus({ preventScroll: true }); }
}
// Eine offene Raupe geht zu, sobald man daneben den Bildschirm berührt oder rollt. Die Leiste mit den gewählten Filtern bleibt.
// Der Finger zählt schon beim Aufsetzen: so klappt es auch, wo es nichts zu rollen gibt. Das Rollen selbst zählt für Maus und Trackpad
const ROLL = { y: 0, finger: false }; // y: Stelle beim Öffnen, finger: seitdem berührt (Nachlaufen zählt nicht)
for (const art of ['touchstart', 'wheel']) addEventListener(art, () => { ROLL.finger = true; }, { passive: true, capture: true });
addEventListener('scroll', () => { if (menue && ROLL.finger && !druck && Math.abs(scrollY - ROLL.y) > 8) menueOffen(null); }, { passive: true });
addEventListener('wheel', e => { if (menue && !druck && !RUNDGANG.laeuft() && Math.abs(e.deltaY) > 3) menueOffen(null); }, { passive: true });
let daneben = false; // diese Berührung hat gerade eine Raupe geschlossen
addEventListener('pointerdown', e => {
  if (!e.isPrimary) return;
  daneben = !!menue && !druck && !e.target.closest?.('.raupe.aktiv,#gWeg,#suchleiste,#rundgang'); if (daneben) menueOffen(null);
}, true);
addEventListener('pointercancel', () => { daneben = false; }, true); // wurde ein Rollen, kein Tippen
// Rezept auf oder zu: die Raupe zieht sich zurück oder kommt wieder
new MutationObserver(stupse).observe($('anzeige'), { attributes: true, attributeFilter: ['hidden', 'class'] });
// Kurz antippen öffnet den Bereich, lange drücken zeigt erst nur die Raupe, der Bereich darunter bleibt.
// Über einem Symbol loslassen wählt es, auf dem Knopf loslassen lässt die Raupe offen, überall sonst bricht es ab
const LANG = 380;
let druck = null, klickAus = 0, nachTouch = null;
const unterFinger = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('.perle:not([disabled]),#haupt');
const markiere = p => { for (const x of [...$$('.perle'), $('haupt')]) x.classList.toggle('drauf', x === p); };
// Filter und Suche gehören zu „Rezepte“: erst die Auswahl führt dorthin
function zuRezepten() {
  if (inRezepten()) return;
  geheZu('rezepte'); schliesse?.(); $('suchleiste').inert = false; // sonst nimmt das Suchfeld keine Eingabe an
}
// Filter und Favoriten gehören zu „Rezepte“ (ort merkt sich, wo man dort war). Der Knopf führt aus den anderen Bereichen dorthin zurück.
// Ist man schon da, öffnet er die Raupe. Nochmal antippen führt zur Liste der Rezepte
function tippRezepte() {
  const da = ['rezepte', 'favoriten', 'ordner'].includes(Z.tab) && $('anzeige').hidden && !suchtGerade() && (!fenster() || $('dFilter').open);
  if (menue === 'filter') return zurListe();
  if (da) return oeffneRaupe('filter');
  const war = ort; geheZu(['favoriten', 'ordner'].includes(war) ? war : 'rezepte', true); if (war === 'filter') oeffneFilter(true);
}
// Genauso Kalender und Einstellungen: Der Knopf führt zur zuletzt offenen Ansicht zurück. Ist man schon da, öffnet er die Raupe. Nochmal antippen führt zur ersten Ansicht
function tippBereich(welche) {
  if (menue === welche) return Z.tab === welche && $('anzeige').hidden ? menueOffen(null) : geheZu(welche);
  Z.tab === zuletzt[welche] && $('anzeige').hidden && !fenster() && !suchtGerade() ? oeffneRaupe(welche) : geheZu(zuletzt[welche], true);
}
// Gewählte Filter bleiben dabei stehen. Wer schon bei der Liste ist, klappt nur die Raupe ein
function zurListe() {
  if (inRezepten()) return menueOffen(null);
  geheZu('rezepte'); schliesse?.();
}
// sofort: beim Wechsel aus einem anderen Bereich ohne Einblenden, sonst blitzt die Liste auf
function oeffneFilter(sofort = false) { document.body.classList.toggle('sofort', sofort); ort = 'filter'; oeffneFenster($('dFilter')); zeichneFilter(); }
function oeffneRaupe(welche) {
  if (suchtGerade()) sucheZu();
  menueOffen(welche);
}
for (const [id, welche] of [['rezepteKnopf', 'filter'], ['kalenderKnopf', 'kalender'], ['wagenKnopf', 'wagen'], ['einstKnopf', 'einst']]) {
  const knopf = $(id);
  knopf.addEventListener('pointerdown', e => {
    nachTouch = null;
    if (!e.isPrimary || e.button || menue) return;
    knopf.setPointerCapture(e.pointerId);
    const d = druck = { x: e.clientX, y: e.clientY, lang: false };
    d.uhr = setTimeout(() => { d.lang = true; oeffneRaupe(welche); }, LANG);
  });
  knopf.addEventListener('pointermove', e => {
    if (!druck) return;
    if (!druck.lang) { if (Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 12) { clearTimeout(druck.uhr); druck = null; } return; }
    markiere(unterFinger(e));
  });
  for (const art of ['pointerup', 'pointercancel']) knopf.addEventListener(art, e => {
    if (!druck) return;
    clearTimeout(druck.uhr); const { lang } = druck; druck = null; markiere(null);
    if (!lang) return;
    klickAus = performance.now() + 500; // das Loslassen ist kein Antippen
    const p = art === 'pointerup' && unterFinger(e);
    if (!p) { if (art !== 'pointerup' || !knopf.contains(document.elementFromPoint(e.clientX, e.clientY))) menueOffen(null); return; }
    const tu = p.id === 'haupt' ? oeffneSuche : () => p.click();
    e.pointerType === 'touch' ? nachTouch = tu : tu();
  });
  // Safari öffnet Tastatur und Dateien nur direkt beim Abheben des Fingers
  knopf.addEventListener('touchend', e => { const tu = nachTouch; if (tu) { nachTouch = null; e.preventDefault(); tu(); } }, { passive: false });
  knopf.addEventListener('click', () => { if (performance.now() > klickAus) welche === 'filter' ? tippRezepte() : welche in NEBEN ? tippBereich(welche) : geheZu(knopf.dataset.tab, true); });
  knopf.addEventListener('keydown', e => { if (e.key === 'ArrowUp') { e.preventDefault(); oeffneRaupe(welche); } });
}
for (const x of $$('.raupe')) x.addEventListener('contextmenu', e => e.preventDefault());
// Ein Tippen neben die Raupe schließt sie nur, ein Rezept darunter öffnet sich nicht. Die Knöpfe im Kopf der Seite und in der Leiste wirken gleich mit, etwa Kacheln oder Balken
addEventListener('click', e => {
  if (!daneben || !e.isTrusted) return;
  daneben = false;
  const wirkt = x => x.closest('main .kopf button,main .fest button,.seite .bk button,#unten .kreis'); if (wirkt(e.target)) return;
  e.preventDefault(); e.stopPropagation(); document.elementsFromPoint(e.clientX, e.clientY).map(wirkt).find(Boolean)?.click();
}, true);
$('schleier').addEventListener('click', () => { if (performance.now() > klickAus) menueOffen(null); });
addEventListener('resize', () => { stelleRaupen(); stupse(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && $('unten').classList.contains('offen')) menueOffen(null); });
// Lange auf ein Rezept drücken (Kacheln und Balken): Es hebt sich ab, daneben steht die Auswahl Gestern, Heute, Morgen und ein Kalender für andere Tage.
// Loslassen lässt sie offen, auf einen Tag gleiten und loslassen wählt ihn. Der Tag kommt in den Kalender, nochmal gewählt wieder heraus
const TAGE = { rezept: null, huelle: null, druck: null, uhr: 0, gerollt: 0, klickAus: 0 };
const tagUnter = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('#tageMenue button');
const markiereTag = b => { for (const x of $$('#tageMenue button')) x.classList.toggle('drauf', x === b); };
function raeumeTage() { clearTimeout(TAGE.uhr); TAGE.huelle?.classList.remove('gehoben'); TAGE.huelle = null; $('tage').hidden = true; $('tage').classList.remove('fenster'); $('tageBild').replaceChildren(); }
function schliesseTage() {
  if (!TAGE.rezept) return;
  TAGE.rezept = TAGE.druck = null; $('tage').classList.remove('da'); $('tageBild').style.transform = '';
  sperreSeite(); stupse(); TAGE.uhr = setTimeout(raeumeTage, 300);
}
function koche(tag, wann, rezepte) {
  const t = tagName(tag), neu = rezepte.filter(r => !(r.k.datei in gerichteAm(t))).map(eintrag);
  if (neu.length) trageEin(t, neu, true);
  zeigeRueckgaengig(neu.length ? `Für ${wann} eingetragen.` : `Steht schon für ${wann} im Kalender.`, neu.length ? () => { trageEin(t, neu, false); nachKalender(); } : null);
  nachKalender();
}
function nehmeHeraus(tag, datei) {
  const alt = gerichteAm(tag)[datei];
  trageEin(tag, [[datei]], false); nachKalender();
  zeigeRueckgaengig('Aus dem Kalender genommen.', () => { trageEin(tag, [[datei, alt]], true); nachKalender(); });
}
// Nur neu zeichnen, was vom Kalender abhängt. Hinter einem offenen Rezept bleibt die Liste stehen, sonst fände es nicht zu seiner Kachel zurück
function nachKalender() {
  if ($('anzeige').hidden) { if (Z.tab === 'kalender') zeichneKalender(); else if (Z.tab === 'auswertung') AUSWERTUNG.zeichne(); else if (['oft', 'selten'].includes(Z.sort) && ['rezepte', 'favoriten', 'ordner'].includes(Z.tab)) setTimeout(() => { frisch ||= 'listen'; frische(); }, 320); }
  else { frisch ||= 'listen'; frische(); }
}
function fuelleTage(r) {
  $('geleertToast').hidden = true;
  const taten = l => l.filter(Boolean).map(([text, bild, tu, lang], i) => el('button', { class: 'tun' + (i ? '' : ' erst') + (bild === 'muell' ? ' weg' : ''), 'aria-label': lang || text, klick: () => { if (performance.now() > TAGE.klickAus) { schliesseTage(); tu(); } } }, ikon(bild), el('span', { text })));
  $('tageMenue').classList.toggle('nurtun', !!r.fremd);
  if (r.fremd) { $('tage').setAttribute('aria-label', r.name); return $('tageMenue').replaceChildren(...taten([['Übernehmen', 'nimm', () => ORDNER.nimm([r])], ['Teilen', 'teilen', () => WAHL.teile(r)]])); }
  $('tage').setAttribute('aria-label', `${r.name}: Tag wählen`);
  $('tageMenue').replaceChildren(...[-1, 0, 1].map(plus => {
    const d = tagPlus(plus), an = r.k.datei in gerichteAm(tagName(d));
    return el('button', { 'aria-pressed': String(an), klick: () => { if (performance.now() > TAGE.klickAus) waehleTag(d, r); } }, el('span', {}, gross(tagWort(d)), an && ikon('ok')), el('small', { text: d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) }));
  }), el('button', { class: 'mehr', 'aria-label': 'Anderen Tag wählen', klick: () => { if (performance.now() > TAGE.klickAus) oeffneTagFenster(r); } }, ikon('kalender')),
    // beim langen Drücken auf eine Kachel, im offenen Rezept gibt es dafür die Knöpfe oben
    ...(TAGE.huelle ? [el('i', { class: 'bruch' }), ...taten([ANGABEN.geht(r) && ['Ändern', 'stift', () => ANGABEN.oeffne(r), 'Angaben ändern'], ['Teilen', 'teilen', () => WAHL.teile(r)], ['Ordner', 'ordnerplus', () => ORDNER.inOrdner([r]), 'In Ordner legen'], ['Löschen', 'muell', () => WAHL.loesche(r)]])] : []));
}
const tagWort = d => ['gestern', 'heute', 'morgen'][[-1, 0, 1].findIndex(p => tagName(tagPlus(p)) === tagName(d))] || d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
function waehleTag(d, r) {
  if (!TAGE.rezept) return;
  schliesseTage();
  r.k.datei in gerichteAm(tagName(d)) ? nehmeHeraus(tagName(d), r.k.datei) : koche(d, tagWort(d), [r]);
}
// Schwebendes Fenster in der Mitte: der aktuelle Monat, davor und danach mindestens eine Woche, auf ganze Wochen aufgefüllt
function oeffneTagFenster(r) {
  const h = new Date(), k = kalender(), heute = tagName(h), jahr = h.getFullYear(), monat = h.getMonth(), letzter = new Date(jahr, monat + 1, 0).getDate();
  const von = new Date(jahr, monat, -6), bis = new Date(jahr, monat, letzter + 7), tage = [];
  von.setDate(von.getDate() - (von.getDay() + 6) % 7); bis.setDate(bis.getDate() + (7 - bis.getDay()) % 7);
  for (const d = von; d <= bis; d.setDate(d.getDate() + 1)) {
    const tag = new Date(d), n = tagName(tag), da = gerichteAm(n, k), an = r.k.datei in da, fremd = tag.getMonth() !== monat, andere = Object.keys(da).length > (an ? 1 : 0);
    tage.push(el('button', { class: (fremd ? 'fremd' : '') + (n === heute ? ' heute' : '') + (andere ? ' belegt' : ''), 'aria-pressed': String(an), 'aria-label': tag.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + (andere ? ', schon etwas eingetragen' : ''),
      klick: () => { if (performance.now() > TAGE.klickAus) waehleTag(tag, r); } }, el('i', { text: tag.getDate() }), fremd && (tag.getDate() === 1 || !tage.length) && el('small', { text: tag.toLocaleDateString('de-DE', { month: 'short' }) })));
  }
  $('tfMonat').textContent = h.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }); $('tfName').textContent = r.name; $('tfTage').replaceChildren(...tage);
  const oben = $('oben').offsetHeight + 8, unten = $('unten').getBoundingClientRect().top - 10, f = $('tagFenster');
  f.style.top = (oben + unten) / 2 + 'px'; f.style.maxHeight = unten - oben + 'px';
  f.style.setProperty('--zeile', Math.max(34, Math.min(innerWidth > 700 ? 50 : 44, (unten - oben - 112) / (tage.length / 7))) + 'px');
  f.offsetWidth; $('tage').classList.add('fenster');
  const jetzt = $$('.heute', $('tfTage'))[0]; $('tfTage').scrollTop = jetzt.offsetTop - $('tfTage').clientHeight / 2;
  if (document.documentElement.classList.contains('tasten')) jetzt.focus({ preventScroll: true });
}
$('tfZu').addEventListener('click', () => { if (performance.now() > TAGE.klickAus) schliesseTage(); });
// Im offenen Rezept steht das Menü unter dem Kalender-Knopf
function tageImRezept() {
  const r = offen, p = $('koche').getBoundingClientRect(), menu = $('tageMenue'); if (!r) return;
  raeumeTage(); TAGE.rezept = r; fuelleTage(r); $('tage').hidden = false;
  Object.assign(menu.style, { left: Math.max(10, Math.min(innerWidth - menu.offsetWidth - 10, p.left + p.width / 2 - menu.offsetWidth / 2)) + 'px', top: p.bottom + 8 + 'px', transformOrigin: '50% 0' });
  $('tage').offsetWidth; $('tage').classList.add('da'); sperreSeite(); stupse();
  if (document.documentElement.classList.contains('tasten')) menu.firstChild.focus({ preventScroll: true });
}
$('koche').addEventListener('click', tageImRezept);
function oeffneTage(huelle, x) {
  raeumeTage(); TAGE.huelle = huelle; TAGE.rezept = huelle.querySelector('.kachel').rezept;
  const tage = $('tage'), bild = $('tageBild'), menu = $('tageMenue'), p = huelle.getBoundingClientRect();
  fuelleTage(TAGE.rezept);
  // Kopie über dem verschwommenen Hintergrund. Sie kennt ihr Rezept, damit Herz und Einkaufswagen auch an ihr stimmen
  const kopie = huelle.cloneNode(true); kopie.rezept = kopie.querySelector('.kachel').rezept = TAGE.rezept;
  bild.className = huelle.parentElement.className; bild.replaceChildren(kopie);
  Object.assign(bild.style, { left: p.left + 'px', top: p.top + 'px', width: p.width + 'px', height: p.height + 'px', transform: '' });
  tage.hidden = false; huelle.classList.add('gehoben');
  // Platz zwischen oberem Rand und Leiste: am liebsten steht das Menü unter dem Rezept, sonst darüber. Passt beides nicht, rückt das Rezept hoch, im Querformat steht es daneben
  const oben = $('oben').offsetHeight + 8, unten = $('unten').getBoundingClientRect().top - 12, h = menu.offsetHeight, w = menu.offsetWidth, luft = 12;
  let y = Math.max(oben, Math.min(p.top, unten - p.height)), m = y + p.height + luft;
  const neben = oben + p.height + luft + h > unten;
  if (neben) m = Math.max(oben, Math.min(y, unten - h));
  else if (m + h > unten) { if (y - luft - h >= oben) m = y - luft - h; else { y = unten - h - luft - p.height; m = unten - h; } }
  const l = neben ? (p.right + luft + w < innerWidth ? p.right + luft : p.left - luft - w) : p.width >= w ? Math.max(p.left, Math.min(x - w / 2, p.right - w)) : p.left + p.width / 2 < innerWidth / 2 ? p.left : p.right - w;
  const links = Math.max(10, Math.min(innerWidth - w - 10, l));
  Object.assign(menu.style, { left: links + 'px', top: m + 'px', transformOrigin: `${Math.max(20, Math.min(w - 20, x - links))}px ${m >= y ? 0 : h}px` });
  tage.offsetWidth; // erst so zeichnen, dann bewegen
  tage.classList.add('da'); bild.style.transform = `translateY(${y - p.top}px) scale(${p.width > 300 ? 1.02 : 1.04})`;
  sperreSeite(); stupse();
  if (document.documentElement.classList.contains('tasten')) menu.firstChild.focus({ preventScroll: true });
}
for (const id of ['l-rezepte', 'l-favoriten', 'l-ordner']) {
  const liste = $(id), huelleVon = e => e.target.closest('.kachel')?.parentElement;
  liste.addEventListener('pointerdown', e => {
    clearTimeout(TAGE.druck?.uhr); TAGE.druck = null;
    const huelle = huelleVon(e); // nicht, wenn der Finger nur das Rollen anhält
    if (!huelle || !e.isPrimary || e.button || TAGE.rezept || performance.now() - TAGE.gerollt < 120) return;
    TAGE.druck = { x: e.clientX, y: e.clientY, id: e.pointerId, uhr: setTimeout(() => { if (huelle.isConnected) oeffneTage(huelle, e.clientX); }, 450) };
  });
  // Solange der Finger nach dem langen Drücken noch liegt, rollt die Seite nicht mit
  liste.addEventListener('touchmove', e => { if (TAGE.rezept && e.cancelable) e.preventDefault(); }, { passive: false });
  liste.addEventListener('click', e => { if (performance.now() < TAGE.klickAus) { e.stopPropagation(); e.preventDefault(); } }, true);
  // Rechtsklick mit Maus oder Trackpad
  liste.addEventListener('contextmenu', e => { const huelle = huelleVon(e); if (!huelle) return; e.preventDefault(); if (!TAGE.rezept && !TAGE.druck) oeffneTage(huelle, e.clientX); });
}
addEventListener('scroll', () => { TAGE.gerollt = performance.now(); }, { passive: true });
document.addEventListener('pointermove', e => {
  const d = TAGE.druck; if (!d || d.id !== e.pointerId) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.bewegt = true;
  if (!d.bewegt) return; // ein ruhiger Finger wählt nichts, auch wenn das Menü unter ihm liegt
  if (TAGE.rezept) markiereTag(tagUnter(e)); else { clearTimeout(d.uhr); TAGE.druck = null; }
});
for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, e => {
  const d = TAGE.druck; if (!d || d.id !== e.pointerId) return;
  clearTimeout(d.uhr); TAGE.druck = null; if (!TAGE.rezept) return;
  TAGE.klickAus = performance.now() + 300; markiereTag(null); // das Loslassen ist kein Antippen
  const tag = art === 'pointerup' && d.bewegt && tagUnter(e);
  if (tag) { TAGE.klickAus = 0; tag.click(); TAGE.klickAus = performance.now() + 300; } else sperreSeite();
});
$('tageGrund').addEventListener('click', () => { if (performance.now() > TAGE.klickAus) schliesseTage(); });
$('unten').addEventListener('pointerdown', schliesseTage, true);
addEventListener('resize', schliesseTage);
addEventListener('keydown', e => { if (e.key === 'Escape') schliesseTage(); });
// Suche: Die Seite bleibt stehen, nur die Suchleiste gleitet über die Bildschirmtastatur.
// Safari meldet die Tastatur erst spät, deshalb fährt die Leiste sofort zur zuletzt gemessenen Höhe (beim ersten Mal geschätzt)
const TAST = { bis: 0, start: 0, hoehen: erinnere('tastatur', {}) };
const SUCHFELDER = { suche: 'suchleiste', wahlSuche: 'wahlLeiste', oSuche: 'oSuchleiste' }; // jedes Suchfeld mit seiner Leiste
const tastSchluessel = () => innerWidth + 'x' + innerHeight;
const tastErwartet = () => TAST.hoehen[tastSchluessel()] || Math.round(innerHeight * (innerWidth > innerHeight ? .52 : innerWidth > 700 ? .34 : .4));
function setzeSuche() {
  const v = window.visualViewport, feld = document.activeElement?.id, aktiv = feld in SUCHFELDER, jetzt = performance.now();
  const h = !v || v.scale > 1.01 ? 0 : Math.round(innerHeight - v.height - v.offsetTop);
  let hoehe = 0;
  if (aktiv && h > 80) { hoehe = h; if (v.offsetTop < 1) { TAST.hoehen[tastSchluessel()] = h; merke('tastatur', TAST.hoehen); } }
  else if (aktiv && jetzt < TAST.bis) hoehe = tastErwartet();
  for (const id in SUCHFELDER) { const l = $(SUCHFELDER[id]), h = id === feld ? hoehe : 0; l.classList.toggle('tastatur', h > 0); l.style.setProperty('--tast', h + 'px'); }
  if (feld === 'suche') kuerzeVorschlaege();
}
// Safari schiebt beim Antippen gern die ganze Seite hoch: solange die Tastatur aufgeht, zurück an die alte Stelle
function halteSeite() {
  if (performance.now() < TAST.bis && document.activeElement?.id in SUCHFELDER && (Math.abs(scrollY - TAST.start) > 1 || window.visualViewport?.offsetTop > 1)) scrollTo(0, TAST.start);
}
if (window.visualViewport) for (const e of ['resize', 'scroll']) visualViewport.addEventListener(e, () => { halteSeite(); setzeSuche(); });
addEventListener('scroll', halteSeite, { passive: true });
for (const id in SUCHFELDER) for (const e of ['focus', 'blur']) $(id).addEventListener(e, setzeSuche);
$('suche').addEventListener('focus', sucheAuf);
// Beim Antippen steht das Feld für einen Moment unsichtbar oben, wo keine Tastatur hinkommt: dann hat Safari keinen Grund, die Seite zu verschieben
for (const id in SUCHFELDER) {
  const ein = $(id), feld = ein.closest('.such'); let tipp = null;
  feld.addEventListener('touchstart', e => { const t = e.touches[0]; tipp = e.touches.length === 1 ? [t.clientX, t.clientY] : null; }, { passive: true });
  feld.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    if (!tipp || Math.hypot(t.clientX - tipp[0], t.clientY - tipp[1]) > 12 || document.activeElement === ein || e.target.closest('button')) return;
    e.preventDefault(); if (id === 'suche') zuRezepten(); oeffneTastatur(ein);
  }, { passive: false });
}
function oeffneTastatur(ein) {
  TAST.start = scrollY; TAST.bis = performance.now() + 900;
  ein.style.opacity = 0; ein.style.transform = `translateY(${Math.round(90 - ein.getBoundingClientRect().top)}px)`;
  ein.focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => { ein.style.opacity = ein.style.transform = ''; }));
  setTimeout(setzeSuche, 950);
}
const oeffneSuche = () => { zuRezepten(); oeffneTastatur($('suche')); };
// Einfache Suche nach Namen: x leert das Feld, die Eingabetaste schließt nur die Tastatur, neue Treffer beginnen oben
for (const id of ['wahlSuche', 'oSuche']) {
  const ein = $(id), weg = ein.nextElementSibling;
  ein.addEventListener('input', () => { weg.hidden = !ein.value; TAST.start = 0; scrollTo(0, 0); });
  weg.addEventListener('click', () => { ein.value = ''; ein.dispatchEvent(new Event('input')); });
  ein.addEventListener('keydown', e => { if (e.key === 'Enter') ein.blur(); });
}
const STAND = {}; // so weit war jeder Bereich gerollt
// Die Leiste ist immer da: sie führt aus dem Rezept, der Suche und jeder Seite direkt in den gewählten Bereich
// Ein offenes Rezept bleibt für seinen Bereich offen: Wer mit dem Knopf des Bereichs zurückkommt, sieht es wieder. Nochmal antippen schließt es.
// Andere Wege (Filter, Favoriten, Suche, Alle Rezepte) führen immer zur Liste
function legeRezeptWeg() {
  LIEGT[Z.tab] = { datei: offen.k.datei, r: offen, quelle, weit, seiten: gemalt === lauf ? [...$('seiten').children] : null, x: $('blatt').scrollLeft, y: $('blatt').scrollTop };
}
function holeRezept(w) {
  const r = R.find(x => x === w.r) || R.find(x => x.k.datei === w.datei); if (!r) return; // inzwischen gelöscht
  const von = w.quelle?.isConnected ? w.quelle : w.quelle && $$('.kachel').find(k => k.rezept === r && k.offsetHeight) || null;
  zeige(r, von, { ...w, seiten: r === w.r ? w.seiten : null }); // aus der Dropbox kam eine neue Fassung: neu zeichnen
}
// wieder: ein dort offen gelassenes Rezept wieder zeigen
function geheZu(neu, wieder = false) {
  schliesseTage(); if (neu !== 'rezepte') WAHL.aus();
  if (['favoriten', 'ordner'].includes(neu)) ort = neu; else if (neu === 'rezepte') ort = '';
  for (const b in NEBEN) if (neu === b || neu === NEBEN[b]) zuletzt[b] = neu;
  // Offene Fenster zuerst schließen
  for (let d; (d = fenster());) d.close();
  // Nochmal auf den Einkaufswagen (für die anderen siehe tippRezepte und tippBereich): die Raupe zeigen oder wieder einklappen
  if (neu === 'wagen' && (menue === neu || Z.tab === neu && $('anzeige').hidden)) return menueOffen(menue ? null : neu);
  menueOffen(null); sucheZu(); $('dbToast').hidden = true;
  if (!$('anzeige').hidden) {
    schliesse?.();
    if (!$('anzeige').hidden) { if (Z.tab !== neu) legeRezeptWeg(); zurueck(Z.tab === neu); }
    if (Z.tab === neu) return;
  }
  if (neu === 'ordner' && !wieder) ORDNER.zu(Z.tab === neu); // aus dem Menü immer zur Übersicht
  // Bleibt der Bereich derselbe, rührt sich im Hintergrund nichts
  if (Z.tab === neu) { if (neu === 'kochen' && !$('vorschlag').hidden) { zuFragen(); zeichne(); scrollTo(0, 0); } return; }
  STAND[Z.tab] = scrollY; Z.tab = neu; geleert = {};
  for (const id of ['dEinkauf', 'dEinlesen', 'dHilfe']) if ($(id).open) $(id).close();
  zeichne();
  if (neu === 'wagen') zeigeEinkauf(wagen(), true);
  if (neu === 'einst') { melde(''); zaehle(0, 0); teilePille(false); WAHL.linkZu(); WAHL.raeume(); zeichneDropbox(); $('dEinlesen').show(); }
  if (neu === 'hilfe') $('dHilfe').show();
  scrollTo(0, STAND[neu] || 0);
  const liegt = LIEGT[neu]; LIEGT[neu] = null;
  if (liegt && wieder) holeRezept(liegt);
  stupse();
}
for (const b of $$('[data-tab]:not(#rezepteKnopf,#kalenderKnopf,#wagenKnopf,#einstKnopf)')) b.addEventListener('click', () => geheZu(b.dataset.tab, b.classList.contains('kreis')));
stelleRaupen();
for (const b of $$('[data-tu=filter]')) b.addEventListener('click', () => {
  if ($('dFilter').open) { if ($('dZutat').open) $('dZutat').close(); return menueOffen(null); } // steht schon darunter
  zuRezepten(); menueOffen(null); oeffneFilter();
});
for (const b of $$('[data-ansicht]')) b.addEventListener('click', () => { Z.balken = !Z.balken; merke('balken', Z.balken); zeichne(); });
// Sortierung: Auswahlmenü unter dem Knopf, gewählt wird durch Antippen
function schliesseSort() {
  if (!$('sort').classList.contains('da')) return;
  $('sort').classList.remove('da'); setTimeout(() => { if (!$('sort').classList.contains('da')) $('sort').hidden = true; }, 200);
}
function oeffneSort(knopf) {
  const menu = $('sortMenue'); $('geleertToast').hidden = true;
  menu.replaceChildren(...Object.keys(SORTNAME).map(art => {
    // „Vorhandenes zuerst“ geht nur, solange bei „Hab ich“ etwas steht
    const geht = art !== 'vorrat' || K.vorrat.length > 0;
    return el('button', { role: 'menuitemradio', 'aria-checked': String(Z.sort === art), disabled: !geht, klick: () => { schliesseSort(); if (Z.sort !== art) { Z.sort = art; zeichne(); scrollTo(0, 0); } } },
      el('span', { text: SORTNAME[art] }), geht ? Z.sort === art && ikon('ok') : el('small', { text: '„Hab ich“ leer' }));
  }));
  $('sort').hidden = false;
  const p = knopf.getBoundingClientRect(), oben = $('oben').offsetHeight + 6, unten = $('unten').getBoundingClientRect().top - 10;
  menu.style.maxHeight = unten - oben + 'px';
  const y = Math.max(oben, Math.min(p.bottom + 4, unten - menu.offsetHeight));
  Object.assign(menu.style, { right: innerWidth - p.right - 8 + 'px', top: y + 'px', transformOrigin: `calc(100% - 40px) ${Math.max(0, p.top - y)}px` });
  menu.offsetWidth; $('sort').classList.add('da');
  if (document.documentElement.classList.contains('tasten')) menu.querySelector('[aria-checked=true]').focus({ preventScroll: true });
}
for (const b of $$('[data-sort]')) b.addEventListener('click', () => oeffneSort(b));
$('sortGrund').addEventListener('click', schliesseSort);
$('unten').addEventListener('pointerdown', schliesseSort, true);
addEventListener('resize', schliesseSort);
addEventListener('keydown', e => { if (e.key === 'Escape') schliesseSort(); });
for (const b of $$('[data-zu]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const d of $$('dialog')) d.addEventListener('click', e => { if (e.target === d && d.matches(':modal')) d.close(); });
for (const [id, W, art, titel, neu] of [['fOhnePlus', F, 'ohne', 'Ohne diese Zutat', zeichne], ['kMitPlus', K, 'vorrat', 'Was hast du da?', kNeu], ['kOhnePlus', K, 'ohne', 'Ohne diese Zutat', kNeu]])
  $(id).addEventListener('click', () => waehleZutat(titel, () => W[art], l => { W[art] = l; neu(); }, z => gesperrt(W, art, z)));
$('fMitPlus').addEventListener('click', () => { const art = F.art === 'hab' ? 'vorrat' : 'mit'; waehleZutat(art === 'mit' ? 'Mit dieser Zutat' : 'Was hast du da?', () => F[art], l => { F[art] = l; zeichne(); }, z => gesperrt(F, art, z)); });
// Zeitregler: überall auf der Leiste antippen oder ziehen
function zeitRegler(v, W, neu) {
  // Es zählt der nähere Griff; beide bleiben mindestens eine Stufe auseinander
  const setze = (griff, z) => {
    if (griff === 'von') { z = Math.min(z, (W.zeit || ZEIT_OFFEN) - 10) || null; if (z === W.von) return; W.von = z; }
    else { z = Math.max(z, (W.von || 0) + 10); z = z >= ZEIT_OFFEN ? null : z; if (z === W.zeit) return; W.zeit = z; }
    neu();
  };
  // auch ohne Änderung neu zeichnen, damit der unsichtbare Regler nicht über die Grenze wandert
  for (const [id, griff] of [['Von', 'von'], ['Bis', 'bis']]) $(v + id).addEventListener('input', e => { setze(griff, Number(e.target.value)); neu(); });
  let griff = 'bis';
  const r = $(v + 'Regler'), wert = e => {
    const b = r.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - b.left - 14) / (b.width - 28))) * ZEIT_OFFEN;
  }, zieh = e => setze(griff, Math.round(wert(e) / 10) * 10);
  // sonst wertet der Browser schnelles Ziehen als Rollen und schluckt das nächste Antippen
  r.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  r.addEventListener('pointerdown', e => {
    const w = wert(e); griff = Math.abs(w - (W.von || 0)) < Math.abs(w - (W.zeit || ZEIT_OFFEN)) ? 'von' : 'bis';
    r.setPointerCapture(e.pointerId); zieh(e);
  });
  r.addEventListener('pointermove', e => { if (r.hasPointerCapture(e.pointerId)) zieh(e); });
}
zeitRegler('f', F, zeichne); zeitRegler('k', K, kNeu);
$('kWeg').addEventListener('click', kWeg);
$('gWeg').addEventListener('click', allesWeg);
// Jedes Fenster lässt sich nach unten wegwischen. In einer Liste erst, wenn sie ganz oben steht
for (const d of $$('dialog')) {
  let z = null;
  const setze = y => { d.style.transform = y ? `translateY(${y}px)` : ''; const da = y ? Math.max(0, 1 - y / d.offsetHeight).toFixed(3) : 1; d.style.setProperty('--da', da); for (const x of d.id === 'dFilter' ? [$('filterGrund'), $('kFrei')] : [$('fensterGrund')]) x.style.setProperty('--da', da); };
  d.addEventListener('touchstart', e => {
    if (z?.endet || d.classList.contains('seite')) return;
    if (z?.zieht) setze(0);
    z = null;
    if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01 || e.target.closest('input,select,.regler,.wechsel')) return;
    for (let n = e.target; n && n !== d.parentNode; n = n.parentElement) if (n.scrollTop > 0) return;
    const t = e.touches[0]; z = { x: t.clientX, y: t.clientY, dy: 0, tempo: 0, zeit: e.timeStamp, zieht: false };
  }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (!z || z.endet) return;
    const t = e.touches[0], dy = t.clientY - z.y, dx = t.clientX - z.x;
    if (!z.zieht) {
      // nach oben oder zur Seite gehört der Finger der Liste oder der Zeile
      if (dy < 0 || Math.abs(dx) > Math.max(6, dy)) { z = null; return; }
      if (e.cancelable) e.preventDefault();
      if (dy < 8) return;
      z.zieht = true; z.y += 8; document.activeElement?.blur?.();
    }
    if (e.cancelable) e.preventDefault();
    const neu = Math.max(0, t.clientY - z.y);
    z.tempo = (neu - z.dy) / Math.max(1, e.timeStamp - z.zeit); z.zeit = e.timeStamp; z.dy = neu; setze(neu);
  }, { passive: false });
  const ende = async e => {
    if (!z?.zieht || z.endet) { if (!z?.endet) z = null; return; }
    const zu = e.type === 'touchend' && z.dy > 20 && (z.dy > Math.min(140, d.offsetHeight / 3) || (z.tempo > .5 && e.timeStamp - z.zeit < 80));
    z.endet = true;
    const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches, ziel = zu ? d.offsetHeight + 20 : 0;
    try { await d.animate([{ transform: `translateY(${z.dy}px)` }, { transform: `translateY(${ziel}px)` }], { duration: ruhig ? 0 : 200, easing: 'ease-out' }).finished; } catch { /* abgebrochen: trotzdem aufräumen */ }
    if (zu && d.open) d.close();
    setze(0); z = null;
  };
  d.addEventListener('touchend', ende); d.addEventListener('touchcancel', ende);
}
$('dFilter').addEventListener('close', () => {
  geleert = {};
  // von Hand geschlossen: die Liste ist jetzt der Ort. Beim Wechsel in einen anderen Bereich bleibt der Filter gemerkt
  if (ort === 'filter' && Z.tab === 'rezepte' && !$('dFilter').open) { ort = ''; stupse(); }
});
$('fWeg').addEventListener('click', allesWeg);
$('fLos').addEventListener('click', () => $('dFilter').close());
// Suche: Zutaten antippen oder Wörter mit der Eingabetaste sammeln, die Lupe übernimmt alles in den Filter (F.mit)
// Ernährung und Gang werden mit erkannt und landen dort im Filter. Rechts andere Schreibweisen, die dasselbe meinen
const SUCHARTEN = [
  ...[['Vegan', 'vegane veganes veganer'], ['Vegetarisch', 'veggie vegetarier vegetarische vegetarisches'], ['Fleisch', 'fleischgericht'], ['Fisch', 'fischgericht'], ['High Protein', 'proteinreich eiweiß eiweißreich'], ['Protein', 'proteinreich eiweiß eiweißreich']].map(([wert, auch]) => ({ art: 'Ernährung', wert, auch })),
  ...[['Frühstück', ''], ['Hauptgang', 'hauptgericht hauptspeise mittagessen abendessen'], ['Dessert', 'nachtisch nachspeise desserts'], ['Backen', 'gebäck'], ['Snack', 'snacks']].map(([wert, auch]) => ({ art: 'Gang', wert, auch })),
].map(s => ({ ...s, namen: [s.wert, ...s.auch.split(/[ |]/).filter(Boolean)].map(n => worte(n).join(' ')), bild: () => s.art === 'Gang' ? ikon('gang') : ernIkon(s.wert, PROTEIN.find(p => p.wert === s.wert)?.bild) }));
const artMenge = s => s.art === 'Gang' ? Z.gang : PROTEIN.some(p => p.wert === s.wert) ? F.protein : F.ern;
const artAn = s => artMenge(s).has(s.wert);
const setzeArt = (s, an) => { an ? artMenge(s).add(s.wert) : artMenge(s).delete(s.wert); };
// Alles, was als Pille oben steht
const suchPillen = () => [
  ...SUCHARTEN.filter(artAn).map(s => ({ id: s.art + ':' + s.wert, text: kurz(s.wert), bild: s.bild(), weg: () => setzeArt(s, false) })),
  ...mitGilt().map(m => ({ id: 'Mit:' + m, text: m, weg: () => { F.mit = F.mit.filter(x => x !== m); } })),
];
const suchStand = () => suchPillen().map(p => p.id).join('|');
let sucheVorher = '';
const suchtGerade = () => document.body.classList.contains('suchend');
function sucheAuf() {
  if (suchtGerade()) return;
  zuRezepten(); sucheVorher = suchStand(); document.body.classList.add('suchend'); menueOffen(null); stupse();
  $('suchblatt').removeAttribute('aria-hidden'); $('main').inert = true; $('suche').placeholder = 'Zutat, Gang, vegan …'; zeichneSuche();
}
function sucheZu() {
  if (!suchtGerade()) return;
  $('suche').value = ''; $('suche').blur(); document.body.classList.remove('suchend');
  $('suchblatt').setAttribute('aria-hidden', 'true'); $('main').inert = false; $('suche').placeholder = 'Suchen'; zeichneSuche(); zeichne();
  if (suchStand() !== sucheVorher) { TAST.start = 0; scrollTo(0, 0); }
}
function nimmSuchwort(wort) {
  // eine bekannte Zutat in ihrer Schreibweise übernehmen, auch bei Einzahl oder Kleinschreibung
  const n = bekannteZutaten().find(z => zutatSchluessel(z) === zutatSchluessel(wort)) || gross(wort), gleich = x => zutatSchluessel(x) === zutatSchluessel(n);
  if (F.art === 'hab') { F.art = 'mit'; F.mit = []; }
  if (!F.mit.some(gleich)) F.mit = [...F.mit, n];
  F.ohne = F.ohne.filter(x => !enthaelt(x, n));
}
// Eingabetaste oder Lupe: "veganes Frühstück" wird zu zwei Pillen, der Rest bleibt ein Suchwort
function nimmEingabe() {
  let rest = $('suche').value.trim().replace(/\s+/g, ' ').split(' ').filter(w => worte(w).length);
  if (!rest.length) return;
  if (!/^(ohne|kein)/i.test(rest[0])) for (const s of SUCHARTEN) for (const name of s.namen) {
    // Eiweiß kann auch eine Zutat sein: dann gilt die Zutat
    if (name !== s.namen[0] && istZutat(name)) continue;
    const l = name.split(' ').length, i = rest.findIndex((_, i) => rest.slice(i, i + l).map(w => worte(w).join(' ')).join(' ') === name);
    if (i >= 0) { rest.splice(i, l); for (const x of SUCHARTEN) if (x === s || x.namen.slice(1).includes(name)) setzeArt(x, true); } // „eiweißreich“ meint beide Stufen
  }
  if (rest.length) nimmSuchwort(rest.join(' '));
  nachWahl();
}
function nachWahl() { $('suche').value = ''; zeichne(); zeichneSuche(); $('sPillen').scrollTop = 1e5; }
function zeichneSuche() {
  const text = $('suche').value.trim(), ein = glatt(text), pillen = suchPillen(), da = new Set([...$('sPillen').children].map(c => c.dataset.wort));
  $('sucheWeg').hidden = !text;
  // nur neue Pillen einblenden, die anderen stehen lassen
  for (const c of [...$('sPillen').children]) if (!pillen.some(p => p.id === c.dataset.wort)) c.remove();
  for (const p of pillen) if (!da.has(p.id)) { p.bild?.setAttribute('aria-hidden', 'true'); $('sPillen').append(el('button', { class: 'chip an', 'data-wort': p.id, 'aria-label': `${p.text} entfernen`, klick: () => { p.weg(); zeichne(); zeichneSuche(); } }, p.bild, p.text)); }
  const n = auswahl().length;
  $('sZahl').textContent = pillen.length ? (n ? `${anzahl(n)} ${n === 1 ? 'passt' : 'passen'}` : 'Kein Rezept passt') : '';
  const rang = z => { const g = glatt(z); return g.startsWith(ein) ? 0 : worte(z).some(w => w.startsWith(ein)) ? 1 : 2; };
  // Ernährung und Gang zuerst, dann die Zutaten
  const arten = ein ? SUCHARTEN.filter(s => !artAn(s) && s.namen.some(x => x.startsWith(worte(ein).join(' ')))) : [];
  const zutaten = ein ? bekannteZutaten().filter(z => glatt(z).includes(ein) && !mitGilt().some(m => zutatSchluessel(m) === zutatSchluessel(z))).sort((x, y) => rang(x) - rang(y)) : [];
  const zeile = (bild, name, info, klick) => { bild.setAttribute('aria-hidden', 'true'); return el('button', { 'aria-label': `${name} hinzufügen`, klick: () => { klick(); nachWahl(); } }, bild, el('span', { text: name }), el('small', { text: info })); };
  const zeilen = [
    ...arten.map(s => zeile(s.bild(), kurz(s.wert), s.art, () => setzeArt(s, true))),
    ...zutaten.slice(0, 5).map(z => zeile(ikon('plus'), z, anzahl(R.filter(r => r.zutaten.some(x => enthaelt(z, x))).length), () => nimmSuchwort(z))),
  ].slice(0, 5);
  $('sVor').hidden = !zeilen.length; $('sVor').replaceChildren(...zeilen);
  kuerzeVorschlaege();
}
// Auf kleinen Bildschirmen nur so viele Vorschläge zeigen, wie ganz zwischen Pillen und Leiste passen
function kuerzeVorschlaege() {
  const v = $('sVor'), l = [...v.children]; for (const b of l) b.hidden = false;
  while (l.length > 1 && v.scrollHeight > v.clientHeight + 1) l.pop().hidden = true;
}
$('suche').addEventListener('input', zeichneSuche);
$('suche').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.stopPropagation(); sucheZu(); }
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault(); e.target.value.trim() ? nimmEingabe() : sucheZu();
});
$('sLos').addEventListener('click', () => { nimmEingabe(); sucheZu(); });
$('suchblatt').addEventListener('click', e => { if (!e.target.closest('button')) sucheZu(); });
// Tastatur offen lassen, wenn Vorschläge, Pillen oder Knöpfe angetippt werden
for (const id of ['sucheWeg', 'sVor', 'sPillen', 'sLos']) $(id).addEventListener('mousedown', e => e.preventDefault());
$('sucheWeg').addEventListener('click', e => { e.preventDefault(); $('suche').value = ''; zeichneSuche(); });

/* ---------- Einlesen ---------- */
const melde = (t, fehler = false) => { $('meldung').textContent = t; $('meldung').classList.toggle('fehler', fehler); };
const zaehle = (neu, akt) => { $('zNeu').textContent = neu; $('zAkt').textContent = akt; };
const gleicherInhalt = (a, b) => { if (a?.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); return x.every((w, i) => w === y[i]); };
let liest = false; // solange wartet der Hinweis auf eine neue Version
async function einlesen(dateien, ordner) {
  const pdfs = dateien.filter(f => /\.pdf$/i.test(f.name) && !f.name.startsWith('.'));
  if (!pdfs.length) return melde(dateien.length ? 'In der Auswahl war kein PDF.' : 'Es wurde nichts ausgewählt.', true);
  // Mit Dropbox fügt Einlesen nur hinzu. Entfernt wird dann im Dropbox-Ordner
  if (DB.verbunden()) ordner = false;
  const vorher = new Map((await alle()).map(k => [k.datei, k])), gesehen = new Set(), schlecht = [], dazu = {}, jetzt = Date.now();
  let gut = 0, neu = 0, akt = 0; const fort = [];
  zaehle(0, 0);
  for (const [i, f] of pdfs.entries()) {
    melde(`Lese ${i + 1} von ${pdfs.length} …`);
    const datei = f.name.normalize('NFC'); gesehen.add(datei);
    try {
      const inhalt = await f.arrayBuffer(), alt = vorher.get(datei), anders = alt && !gleicherInhalt(alt.inhalt, inhalt);
      const { daten, bild } = await lesePdf(inhalt);
      await sichern({ datei, inhalt, daten, bild, ordner });
      gut++; if (!alt) { neu++; dazu[datei] = jetzt; } else if (anders) akt++;
      zaehle(neu, akt);
    } catch (e) { console.error(f.name, e); schlecht.push(f.name); }
  }
  // Ohne Dropbox gleicht der Ordner ab: Was dort nicht mehr liegt, verschwindet auch hier
  if (ordner && gut) for (const k of vorher.values()) if (!gesehen.has(k.datei) && k.ordner !== false) { await loeschen(k.datei); fort.push(k.datei); }
  if (neu) merke('dazu', { ...erinnere('dazu', {}), ...dazu });
  navigator.storage?.persist?.().catch(() => {});
  await lade();
  if (gut) DB.karten(fort);
  const t = (gut ? 'Fertig.' : 'Nichts eingelesen.') + (fort.length ? ` ${anzahl(fort.length)} entfernt.` : '');
  schlecht.length ? melde(`${t} Nicht lesbar: ${schlecht.join(', ')}`, true) : melde(t);
}
// Eine Pille für beides: Antippen teilt sie in „PDFs“ und „Ordner“, denn das iPhone kann nicht beides im selben Fenster auswählen
function teilePille(auf) { $('einPille').classList.toggle('auf', auf); $('einAuf').inert = auf; for (const id of ['ordner', 'dateien']) $(id).tabIndex = auf ? 0 : -1; }
teilePille(false); $('einAuf').addEventListener('click', () => { teilePille(true); $('dateien').focus({ preventScroll: true }); });
for (const id of ['ordner', 'dateien']) $(id).addEventListener('change', async e => {
  teilePille(false);
  const f = [...e.target.files]; if (f.length && Z.tab !== 'einst') geheZu('einst');
  liest = true;
  try { await einlesen(f, id === 'ordner'); } catch (x) { console.error(x); melde('Speichern hat nicht geklappt: ' + (x?.message || x), true); }
  liest = false; e.target.value = '';
});
async function lade() {
  R = (await alle()).map(modell); AUSWERTUNG.ergaenze();
  for (const k of [...VORSCHAU.bilder.keys()]) vergissVorschau(k);
  $('zahlen').hidden = !R.length; $('zAlle').textContent = R.length;
  zuFragen(); zeichne(); ergaenzeDazu().catch(e => console.error(e));
}
// Wann kam ein Rezept dazu? Ohne eigenen Eintrag gilt der Zeitpunkt in der Dropbox, sonst der Tag, an dem die PDF entstand.
// Das ist nur geschätzt und zählt im Abgleich deshalb als sehr alt: Ein echter Eintrag von einem anderen Gerät geht immer vor
async function ergaenzeDazu() {
  const da = erinnere('dazu', {}), fund = {};
  for (const { k } of R) if (!(k.datei in da)) fund[k.datei] = k.dazu || await pdfDatum(k.inhalt);
  if (!Object.keys(fund).length) return;
  merke('dazu', { ...fund, ...erinnere('dazu', {}) }, 1);
  if (Z.sort === 'neu') { frisch ||= 'listen'; frische(); }
}
async function pdfDatum(inhalt) {
  let pdf; try {
    pdf = await oeffnePdf(inhalt);
    const zeit = pdfjs.PDFDateString.toDateObject((await pdf.getMetadata()).info?.CreationDate)?.getTime();
    return zeit > 0 ? Math.min(zeit, Date.now()) : 0;
  } catch { return 0; } finally { pdf?.destroy(); }
}
// Rezepte aus älteren Versionen bekommen ihr Bild nachträglich
async function ergaenze() {
  let geaendert = false;
  for (const k of await alle()) if (!k.bild && !anteile(k.daten)) {
    try { const { bild } = await lesePdf(k.inhalt); await sichern({ ...k, bild }); geaendert = true; } catch (e) { console.error(k.datei, e); }
  }
  if (geaendert) { const v = $('vorschlag').hidden; if (v) await lade(); }
}

/* ---------- Bildschirm anlassen, solange ein Rezept offen ist ---------- */
const WACH_MAX = 2 * 60 * 60 * 1000; // so lange ohne Berührung, dann darf er wieder ausgehen
let sperre = null, holt = false, wachBis = 0, wachUhr = 0;
const sollWach = () => !document.hidden && (UHREN.timer() || !$('anzeige').hidden && Date.now() < wachBis); // ein laufender Timer klingelt nur bei offener App
async function pruefeWach() {
  if (!sollWach()) { const s = sperre; sperre = null; s?.release().catch(() => {}); return; }
  if (sperre || holt || !navigator.wakeLock) return;
  holt = true;
  try {
    const s = sperre = await navigator.wakeLock.request('screen');
    s.addEventListener('release', () => { if (sperre === s) sperre = null; });
  } catch { /* z. B. Stromsparmodus: dann gilt die normale Einstellung */ }
  holt = false;
  if (!sollWach()) pruefeWach(); // inzwischen geschlossen
}
function wach() {
  clearTimeout(wachUhr);
  if (!$('anzeige').hidden) { wachBis = Date.now() + WACH_MAX; wachUhr = setTimeout(pruefeWach, WACH_MAX + 50); }
  pruefeWach();
}
document.addEventListener('visibilitychange', pruefeWach);
// Grüner Haken der Stoppuhr: das Rezept ist gekocht und kommt für heute in den Kalender. Zurück kommt, wie sich das rückgängig machen lässt
function fertigGekocht(datei) {
  const r = R.find(x => x.k.datei === datei), heute = tagName(new Date()); if (!r || datei in gerichteAm(heute)) return null;
  // Der Hinweis steht oben beim Kalender-Knopf, unten läge er über den Zeiten. Zurück geht es zusammen mit der Zeit in „Zuvor“
  const setze = (an, text) => { trageEin(heute, [eintrag(r)], an); nachKalender(); zeigeRueckgaengig(text, null, 3500); $('geleertToast').classList.add('hoch'); };
  setze(true, 'Für heute im Kalender eingetragen.');
  return () => setze(false, 'Wieder aus dem Kalender genommen.');
}
const UHREN = uhren({ merke, erinnere, wach: () => pruefeWach(), gekocht: fertigGekocht });
pruefeWach();
$('anzeige').addEventListener('pointerdown', wach);

/* ---------- Einkaufen: Zutaten an die App Pon senden ---------- */
// Der Kurzbefehl „Rezept an Pon“ bekommt je Artikel eine Zeile (JSON) und trägt sie nacheinander in Pon ein.
// Pon rechnet „Menge × Packungsgröße Packungsart“: Menge bleibt leer, die Zahl geht in die Packungsgröße
const KURZBEFEHL = 'Rezept an Pon';
const BRUCH = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3 };
// Packungsarten genau wie in Pon, dahinter die Mehrzahl für die Anzeige
const ARTEN = { Stück: 'Stück', Packung: 'Packungen', Flasche: 'Flaschen', Dose: 'Dosen', Becher: 'Becher', Beutel: 'Beutel', Glas: 'Gläser', Karton: 'Kartons', Kiste: 'Kisten', Kasten: 'Kästen', Netz: 'Netze', Paar: 'Paar', Sack: 'Säcke', Tube: 'Tuben', Tafel: 'Tafeln', Scheibe: 'Scheiben', Bund: 'Bund', Tüte: 'Tüten', Artikel: 'Artikel', g: 'g', kg: 'kg', ml: 'ml', l: 'l' };
const ART_AUCH = { pck: 'Packung', pkg: 'Packung', packchen: 'Packung', pack: 'Packung', paket: 'Packung', gramm: 'g', liter: 'l', stk: 'Stück' };
const KLEIN = { kg: ['g', 1000], l: ['ml', 1000] };
let korb = [], korbRezept = null, korbFuer = [], imWagen = false; // korbFuer: Rezepte in der offenen Liste, imWagen: es ist der Einkaufswagen
const WAGEN = '*'; // unter diesem Namen merkt sich korb die Änderungen im Einkaufswagen
function artVon(einheit) {
  const w = worte(einheit)[0] || '';
  return ART_AUCH[w] || Object.keys(ARTEN).find(a => glatt(a) === w || glatt(ARTEN[a]) === w) || 'Stück';
}
// "100 g" → Zahl und Packungsart. Küchenmaße (EL, Prise, n. B.) taugen nicht zum Einkaufen
function leseMenge(text) {
  const m = txt(text).match(/^(?:ca\.\s*)?(\d+(?:[.,]\d+)?)?(?:\s*[-–]\s*(\d+(?:[.,]\d+)?))?\s*([½¼¾⅓⅔])?\s*(.*)$/), z = x => parseFloat(x.replace(',', '.'));
  const wert = m && (m[1] || m[3]) ? z(m[2] || m[1] || '0') + (BRUCH[m[3]] || 0) : null;
  return !wert || /^(el|tl|essl|teel|pris|msp|messersp|schuss|spritzer|tropfen|handvoll|tasse)/i.test(m[4]) ? null : { wert, art: artVon(m[4]) };
}
// Gleiche Zutaten zusammenzählen. Passen die Einheiten nicht zusammen, gilt die erste, das Original steht daneben
function summe(l) {
  if (new Set(l.map(x => x.art)).size > 1) {
    const klein = l.map(x => KLEIN[x.art] ? { wert: x.wert * KLEIN[x.art][1], art: KLEIN[x.art][0] } : x);
    if (new Set(klein.map(x => x.art)).size > 1) return { ...l[0], gemischt: true };
    l = klein;
  }
  const { art } = l[0], wert = l.reduce((s, x) => s + x.wert, 0);
  // halbe Zwiebeln und Bunde gibt es nicht zu kaufen
  return { art, wert: /^(g|kg|ml|l)$/.test(art) ? Math.round(wert * 100) / 100 : Math.ceil(wert - .01) };
}
const zahlText = n => n ? String(n).replace('.', ',') : '';
// So wird üblicherweise gekauft: Packungsart und Inhalt je Packung (g oder ml, st = Stück). Fehlt ein Inhalt, reicht eine Packung
const KAUF = [
  ['Sack', {}, 'Kartoffel'],
  ['Glas', {}, 'Gemüsebrühe Brühe Fond Honig Senf Marmelade Konfitüre Tahini Tahin Erdnussbutter Erdnussmus Mandelmus Pesto Kapern'],
  ['Flasche', { ml: 500 }, 'Öl Essig Sojasauce Ahornsirup'], ['Flasche', { ml: 1000 }, 'Apfelsaft Orangensaft'],
  ['Tube', {}, 'Tomatenmark'],
  ['Dose', { ml: 400, g: 400 }, 'Kokosmilch'],
  ['Becher', { g: 250, ml: 250 }, 'Quark'], ['Becher', { g: 200, ml: 200 }, 'Sahne Schmand'], ['Becher', { g: 500, ml: 500 }, 'Joghurt Skyr Buttermilch'], ['Becher', { g: 150, ml: 150 }, 'Crème-fraîche'],
  ['Packung', { ml: 1000 }, 'Milch'], ['Packung', { ml: 250, g: 250 }, 'Kochsahne Butter Margarine Champignon'],
  ['Packung', { g: 200, st: 1 }, 'Käse Feta Tofu Parmesan Halloumi'],
  ['Packung', { g: 1000 }, 'Mehl Zucker'], ['Packung', { g: 500 }, 'Reis Nudel Spaghetti Penne Haferflocke Linse Couscous Bulgur Grieß Polenta'],
  ['Packung', { st: 10 }, 'Eier'],
  ['Packung', {}, 'Brot Toast Backpulver Vanillezucker Puderzucker Natron Speisestärke Hefe Kakao Salz Pfeffer Zimt Paniermehl Semmelbrösel'],
  ['', {}, 'Süßkartoffel'],
].flatMap(([art, inhalt, namen]) => namen.split(' ').map(n => ({ art, inhalt, wort: glatt(n).replace('-', ' ') }))).sort((x, y) => y.wort.length - x.wort.length);
const LOSE = new Set(['', 'Stück', 'Scheibe', 'Artikel', 'g', 'kg', 'ml', 'l']);
// Auch Zusammensetzungen und Mehrzahl: „Vollkornbrot“ wie Brot, „Basmatireis“ wie Reis
function kaufVon(name) {
  const w = worte(name), ende = w.flatMap(x => [x, x.replace(/n$/, ''), x.replace(/s$/, '')]);
  return KAUF.find(({ wort }) => {
    if (wort === 'eier') return w.includes('ei') || w.includes('eier');
    if (wort === 'ol') return w.some(x => /^(oliven|raps|sonnenblumen|kern|nuss|walnuss|kokos|sesam|pflanzen|brat)?ol$/.test(x));
    return wort.includes(' ') ? w.join(' ').includes(wort) : ende.some(x => x.endsWith(wort));
  });
}
// Wie viele Packungen für die Rezeptmenge
function packungen(m, inhalt) {
  if (!m) return 1;
  const [art, mal] = KLEIN[m.art] || [m.art, 1], je = inhalt[art === 'Stück' ? 'st' : art];
  return je ? Math.max(1, Math.ceil(m.wert * mal / je - .01)) : 1;
}
// 500 g sind 0,5 kg. Sonst gibt es keine passende Zahl
function umrechnen({ wert, art }, ziel) {
  if (KLEIN[ziel]?.[0] === art) return wert / KLEIN[ziel][1];
  if (KLEIN[art]?.[0] === ziel) return wert * KLEIN[art][1];
  return art === ziel ? wert : /^(g|kg|ml|l)$/.test(ziel) ? null : 1;
}
// Größe und Packungsart aus der Rezeptmenge (laut) und der gewünschten Packungsart
function berechne(z, art) {
  const k = kaufVon(z.name), m = z.laut;
  z.art = art ?? (m && !LOSE.has(m.art) ? m.art : k?.art || m?.art || '');
  if (!z.art) z.wert = null;
  else if (LOSE.has(z.art)) z.wert = m && umrechnen(m, z.art);
  else z.wert = m && !LOSE.has(m.art) ? m.wert : packungen(m, k?.art === z.art ? k.inhalt : {});
  return z;
}
const mengeText = (wert, art) => wert ? `${zahlText(wert)} ${wert === 1 ? art : ARTEN[art] || ''}`.trim() : '';
// Gemerkt wird die Packungsart für alle Rezepte (packung), Größe und Eigenschaften nur für dieses (korb).
// Im Wagen gilt zuerst, was dort geändert wurde, sonst das Rezept, wenn die Zutat nur aus einem stammt
function korbVon(rezepte) {
  const liste = new Map(), arten = erinnere('packung', {}), haus = erinnere('haus', {}), gemerkt = erinnere('korb', {}), frueher = erinnere('einkauf', {}); // frueher: bis Version 2.32
  for (const r of rezepte) for (const z of Array.isArray(r.k.daten?.zutaten) ? r.k.daten.zutaten : []) {
    const name = txt(z?.name), id = zutatSchluessel(name);
    if (!name) continue;
    if (!liste.has(id)) liste.set(id, { id, name, mengen: [], aus: new Set() });
    liste.get(id).mengen.push(txt(z.menge)); liste.get(id).aus.add(r.k.datei);
  }
  return [...liste.values()].map(({ id, name, mengen, aus }) => {
    const l = mengen.map(leseMenge).filter(Boolean), laut = l.length ? summe(l) : null;
    // die Karten nennen bei Knoblauch Zehen, gekauft wird eine Knolle
    if (id === zutatSchluessel('Knoblauch') && laut?.art === 'Stück') laut.wert = 1;
    const teil = K.vorrat.some(v => passt(v, name)) ? 'da' : haus[id] ?? (!laut || istBasis(name)) ? 'haus' : 'kauf'; // haus: von Hand eingeordnet
    const text = laut && !laut.gemischt ? mengeText(laut.wert, laut.art) : mengen.filter(Boolean).join(' + ');
    const z = berechne({ id, name, laut, text }, arten[id]), w = imWagen && gemerkt[WAGEN]?.[id] || {};
    const e = w.art !== undefined && w.fuer === text ? w : aus.size === 1 ? gemerkt[[...aus][0]]?.[id] || {} : {};
    const eig = w.eig ?? [...new Set([...aus].map(d => gemerkt[d]?.[id]?.eig ?? frueher[d]?.[id]?.eig).filter(Boolean))].join(', ');
    // die eigene Größe gilt nur, solange die Packungsart dieselbe ist
    if (e.art === z.art) z.wert = e.wert;
    return { ...z, eig, teil, an: teil === 'kauf' || (teil === 'haus' && !!w.an), offen: false };
  });
}
function merkeKorb(z, neu) {
  // Mehrere Rezepte ohne Wagen (3 in 1): gemerkt wird beim Rezept der Zutat. Braucht sie mehr als eins, gilt die Größe nur für die Summe
  const von = imWagen ? [] : korbFuer.filter(r => r.zutaten.some(x => zutatSchluessel(x) === z.id));
  if (von.length > 1) {
    if ('art' in neu) { z.summe = neu; return; }
    const e = erinnere('korb', {}); for (const r of von) { const da = (e[r.k.datei] ||= {}); da[z.id] = { ...da[z.id], ...neu }; }
    return merke('korb', e);
  }
  const e = erinnere('korb', {}), da = (e[imWagen ? WAGEN : (von[0] || korbFuer[0]).k.datei] ||= {});
  da[z.id] = { ...da[z.id], ...neu, ...(imWagen && 'art' in neu ? { fuer: z.text } : {}) }; merke('korb', e);
}
// Von Hand einordnen, gilt für alle Rezepte. „Hab ich“ ist derselbe Vorrat wie bei „Was koche ich?“
function ordneEin(z, teil, mitgehen = false) {
  if (teil === z.teil) return;
  if (teil === 'da') K.vorrat = [...K.vorrat, z.name];
  else {
    K.vorrat = K.vorrat.filter(v => !passt(v, z.name));
    merke('haus', { ...erinnere('haus', {}), [z.id]: teil === 'haus' });
  }
  kNeu();
  z.teil = teil; z.an = teil === 'kauf';
  wandere(z, mitgehen);
}
// Alle Zeilen gleiten an ihren neuen Platz. mitgehen: das Fenster folgt der Zutat in die andere Gruppe
function wandere(z, mitgehen) {
  const liste = $('einkaufListe'), rolle = $('einkaufRolle'), vorher = zeilenPlatz(), hoehe = rolle.scrollTop, amHaken = document.activeElement?.classList.contains('hak');
  zeichneKorb(); rolle.scrollTop = hoehe;
  const neu = $$('.art', liste).find(n => n.dataset.id === z.id);
  if (mitgehen) { neu.scrollIntoView({ block: 'center' }); return; }
  if (amHaken) $$('.hak', neu)[0].focus({ preventScroll: true });
  neu.classList.add('mit'); liste.classList.add('wandert');
  gleiteZeilen(vorher).then(() => { if (neu.isConnected) { neu.classList.remove('mit'); liste.classList.remove('wandert'); } });
}
const zeilen = () => $$('.art,h3', $('einkaufListe')), zeilenId = n => n.dataset.id || n.textContent;
const zeilenPlatz = () => new Map(zeilen().map(n => [zeilenId(n), n.getBoundingClientRect().top]));
// Zeilen, die es vorher schon gab, gleiten von dort herüber, neue blenden ein, wenn neueEin gesetzt ist
function gleiteZeilen(vorher, neueEin = false) {
  return Promise.allSettled(zeilen().map(n => {
    if (!vorher.has(zeilenId(n))) return neueEin && n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-in-out' }).finished;
    const weg = vorher.get(zeilenId(n)) - n.getBoundingClientRect().top;
    return Math.abs(weg) > 1 && n.animate([{ transform: `translateY(${weg}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,.75,.2,1)' }).finished;
  }));
}
// Nach links wischen: Die Zeile bleibt stehen, von rechts kommt ein kleines Haus herein, wie das Herz in der Balkenansicht.
// Ist es schon da, geht es nach links hinaus. Danach wandert die Zutat in die andere Gruppe
const HAUS = { herein: 62, hinaus: -84 }; // Abstand des Hauses von seinem Platz: ganz rechts draußen und links verschwunden
let gewischt = false; // solange der Finger wischt, wird nichts neu gezeichnet
function hauswischen(zug, bild, da, tu) {
  let start = null, x = 0, weg = da ? 0 : HAUS.herein, zieht = false, klickWeg = 0, lauf = 0;
  const setze = n => { weg = n; bild.style.translate = n + 'px'; };
  const gleite = ziel => new Promise(ok => {
    const nr = ++lauf, von = weg, t0 = performance.now();
    const schritt = jetzt => {
      if (nr !== lauf) return ok(false);
      const t = Math.min(1, Math.max(0, (jetzt - t0) / 260)); setze(von + (ziel - von) * (1 - (1 - t) ** 3));
      t < 1 ? requestAnimationFrame(schritt) : ok(true);
    };
    requestAnimationFrame(schritt);
  });
  setze(weg);
  zug.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) { start = { x: e.clientX, y: e.clientY }; zieht = false; } });
  zug.addEventListener('pointermove', e => {
    if (!start) return;
    const dx = e.clientX - start.x;
    if (!zieht) {
      if (Math.abs(e.clientY - start.y) > 10) { start = null; return; }
      if (dx > 10) { start = null; return; } // nach rechts gibt es nichts
      if (dx > -10) return;
      lauf++; zieht = gewischt = true; start.x -= 10; zug.setPointerCapture(e.pointerId); zug.classList.add('zieht');
    }
    x = Math.min(0, e.clientX - start.x);
    const p = Math.min(1, -x / WISCHWEG); setze(da ? HAUS.hinaus * p : HAUS.herein * (1 - p)); bild.classList.toggle('bereit', p === 1 && !da);
  });
  const ende = async e => {
    if (!start) return;
    start = null; if (!zieht) return;
    zieht = false; klickWeg = performance.now() + 400;
    const los = e.type === 'pointerup' && x <= -WISCHWEG; x = 0; bild.classList.remove('bereit');
    const fertig = await gleite(los === da ? (los ? HAUS.hinaus : HAUS.herein) : 0);
    gewischt = false; zug.classList.remove('zieht');
    if (los && fertig && zug.isConnected) tu();
  };
  zug.addEventListener('pointerup', ende); zug.addEventListener('pointercancel', ende);
  // Verschwindet die Zeile mitten im Wischen, kommt kein Loslassen mehr an. Vom Knopf darin kommt das Ereignis auch, wenn die Zeile den Finger übernimmt
  zug.addEventListener('lostpointercapture', e => { if (e.target === zug) ende(e); });
  // der Finger hat gewischt, nicht getippt
  zug.addEventListener('click', e => { if (performance.now() < klickWeg) { e.stopPropagation(); e.preventDefault(); } }, true);
}
// Balken in Rezepte und Favoriten. Der Balken bleibt beim Wischen stehen, nur das Symbol wandert:
// nach links kommt das Herz von rechts, nach rechts der Einkaufswagen von links. Beide sitzen rechts im Balken nebeneinander.
// Ist es schon da, geht es in Wischrichtung hinaus. Zu sehen ist es nur in seinem Feld, dessen Rand ist die Grenze.
const WISCHWEG = 120; // ab hier löst das Loslassen aus
// Hinaus geht es in Wischrichtung: unter das andere Symbol, oder ganz weg, wenn dort keins ist.
// Plätze vom rechten Rand: Herz PLATZ, Einkaufswagen PLATZ + ABSTAND (Mitte des Symbols, passend zu .fav und .kw). Links endet das Feld weich
const FELD = 96, PLATZ = 26, ABSTAND = 26;
// Umriss der Symbole als Maske: überall sichtbar, nur nicht innerhalb der Außenform. Der Einkaufswagen gilt dabei als ausgefüllt, auch zwischen den Rädern.
// Gleiche Formen wie i-korb und i-herz, 24 Einheiten = 20 Bildpunkte. Das Bild ist breit genug für den ganzen Weg
const UMRISS = Object.fromEntries(Object.entries({
  '.kw': 'M3 4.5h2.3l2.3 10.700h10l2.100-7.700H6M6 7.500 7.600 15.200 9 19h7.500l1.100-3.800 2.100-7.700ZM7.700 19a1.300 1.300 0 1 0 2.600 0a1.300 1.300 0 1 0-2.600 0M15.200 19a1.300 1.300 0 1 0 2.600 0a1.300 1.300 0 1 0-2.600 0',
  '.fav': 'M12 19.800C6.500 16 3.500 12.800 3.500 9.100A4.600 4.600 0 0 1 8.100 4.500c1.600 0 3 .8 3.900 2.100.9-1.300 2.300-2.100 3.900-2.100a4.600 4.600 0 0 1 4.600 4.600c0 3.700-3 6.900-8.500 10.700Z',
}).map(([symbol, d]) => [symbol, `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="220" height="20" viewBox="-120 0 264 24"><mask id="m" maskUnits="userSpaceOnUse" x="-120" y="0" width="264" height="24"><path fill="#fff" d="M-120 0h264v24h-264z"/><path d="${d}" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></mask><path mask="url(#m)" d="M-120 0h264v24h-264z"/></svg>`)}")`]));
const WISCHT = {
  1: { symbol: '.kw', zieht: 'korbt', ist: r => imWagenIst(r), setze: r => setzeWagen(wagen().filter(x => x !== r)), zeige: zeigeKorb, klein: .5, herein: PLATZ + ABSTAND - FELD - 10, weg: PLATZ + ABSTAND + 12 },
  [-1]: { symbol: '.fav', zieht: 'herzt', ist: istFavorit, setze: setzeFavorit, zeige: zeigeHerz, klein: .58, herein: PLATZ + 12, weg: PLATZ - FELD - 10 },
};
function wischbalken(k) {
  const r = k.rezept, huelle = el('div', { class: 'wz' }, k), wagenBild = ikon('korb'), herz = ikon('herz');
  wagenBild.classList.add('kw'); herz.classList.add('fav'); k.append(el('span', { class: 'korbfeld' }, wagenBild, herz)); zeigeKorb(k); zeigeHerz(k);
  let start = null, x = 0, zieht = false, klickWeg = 0, mass = null, lauf = 0;
  const messe = seite => {
    const w = WISCHT[seite], g = WISCHT[-seite], anderes = g.ist(r) ? $$(g.symbol, k)[0] : null;
    // Nur beim Hinausgehen liegt es unter dem anderen
    const drunter = w.ist(r) && anderes;
    mass = { seite, w, an: w.ist(r), symbol: $$(w.symbol, k)[0], anderes, umriss: drunter ? UMRISS[g.symbol] : '', herein: w.herein, hinaus: anderes ? seite * ABSTAND : w.weg };
  };
  // weg: Abstand des Symbols von seinem Platz. Unter dem anderen ist nur zu sehen, was über dessen Außenform hinausragt.
  // Dabei wird es etwas kleiner, damit am Ende nichts mehr hervorschaut
  const setzeWeg = weg => {
    const { w, symbol, umriss, seite } = mass, s = symbol.style;
    k.classList.add(w.zieht); mass.weg = weg; s.translate = weg + 'px';
    if (!umriss) return;
    const g = 1 - (1 - w.klein) * Math.min(1, Math.abs(weg) / ABSTAND) ** 2;
    s.transition = 'none'; s.scale = g; s.webkitMaskImage = s.maskImage = umriss; s.webkitMaskRepeat = s.maskRepeat = 'no-repeat';
    s.webkitMaskSize = s.maskSize = `${220 / g}px ${20 / g}px`; s.webkitMaskPosition = s.maskPosition = `${10 + (seite * ABSTAND - weg - 110) / g}px ${10 - 10 / g}px`;
  };
  const fertig = () => {
    lauf++; if (!mass) return;
    const { w, symbol } = mass; mass = null;
    symbol.removeAttribute('style'); symbol.classList.remove('bereit'); k.classList.remove(w.zieht); w.zeige(k);
  };
  const gleite = (ziel, ms) => new Promise(ok => {
    const nr = ++lauf, von = mass.weg, t0 = performance.now();
    const schritt = jetzt => {
      if (nr !== lauf) return ok(false);
      const t = Math.min(1, Math.max(0, (jetzt - t0) / ms)); setzeWeg(von + (ziel - von) * (1 - (1 - t) ** 3));
      if (t < 1) return requestAnimationFrame(schritt);
      fertig(); ok(true);
    };
    requestAnimationFrame(schritt);
  });
  const setze = n => {
    x = n;
    if (!n) { if (mass) setzeWeg(mass.an ? 0 : mass.herein); return; }
    if (mass?.seite !== Math.sign(n)) { fertig(); messe(Math.sign(n)); }
    const p = Math.min(1, Math.abs(n) / WISCHWEG);
    setzeWeg(mass.an ? mass.hinaus * p : mass.herein * (1 - p)); mass.symbol.classList.toggle('bereit', p === 1 && !mass.an);
  };
  k.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button) return;
    start = { x: e.clientX, y: e.clientY }; zieht = false;
  });
  k.addEventListener('pointermove', e => {
    if (TAGE.rezept) start = null; // lange gedrückt statt gewischt
    if (!start) return;
    const dx = e.clientX - start.x;
    if (!zieht) {
      if (Math.abs(e.clientY - start.y) > 10) { start = null; return; }
      if (Math.abs(dx) < 10) return;
      fertig(); x = 0;
      zieht = true; start.x += Math.sign(dx) * 10; k.setPointerCapture(e.pointerId);
    }
    // ohne Zutaten gibt es nichts einzukaufen
    setze(Math.min(r.zutaten.length ? Infinity : 0, e.clientX - start.x));
  });
  const ende = async e => {
    if (!start) return;
    start = null; if (!zieht) return;
    zieht = false; klickWeg = performance.now() + 400;
    const tu = e.type === 'pointerup' && Math.abs(x) >= WISCHWEG;
    x = 0; if (!mass) return;
    const { an, seite, w, symbol, anderes, herein, hinaus } = mass; symbol.classList.remove('bereit');
    // Einkaufen: Erst der Knopf im Fenster legt das Rezept in den Wagen. Bis dahin gleitet das Symbol wieder hinaus
    const fragt = tu && !an && seite > 0;
    if (fragt) zeigeEinkauf([r], false); else if (tu) w.setze(r, !an);
    // weiter hinaus, zurück an den Rand oder an seinen Platz
    const ziel = fragt ? herein : tu === an ? (tu ? hinaus : herein) : 0;
    if (Math.abs(ziel - mass.weg) < 1) fertig(); else await gleite(ziel, 260);
    // Das andere Symbol federt kurz, wenn eins darunter verschwunden ist
    if (tu && an) anderes?.animate([{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    if (tu && an && seite < 0 && Z.tab === 'favoriten' && !istFavorit(r)) raus();
  };
  k.addEventListener('pointerup', ende); k.addEventListener('pointercancel', ende);
  // In „Favoriten“ schließt sich die Lücke, danach stimmt auch die Anzahl
  const raus = () => {
    const h = huelle.offsetHeight, ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches; huelle.inert = true;
    huelle.animate([{ height: h + 'px', marginBottom: 0, opacity: 1 }, { height: h + 'px', marginBottom: 0, opacity: 0, offset: .5 }, { height: 0, marginBottom: '-8px', opacity: 0 }], { duration: ruhig ? 0 : 420, easing: 'ease-in-out', fill: 'forwards' })
      .finished.catch(() => {}).then(() => { if (Z.tab === 'favoriten' && huelle.isConnected) zeichne(); });
  };
  // der Finger hat gewischt, nicht getippt
  huelle.addEventListener('click', e => { if (performance.now() < klickWeg) { e.stopPropagation(); e.preventDefault(); } }, true);
  huelle.addEventListener('dragstart', e => e.preventDefault());
  return huelle;
}
// Was meist im Haus ist und diesmal mitkommt, gilt für den Einkaufswagen. Auch im Fenster eines Rezepts, das schon im Wagen ist
function merkeHaus(z) {
  if (!imWagen && !korbFuer.every(imWagenIst)) return;
  const vorher = imWagen; imWagen = true; merkeKorb(z, { an: z.an }); imWagen = vorher;
}
function korbZeile(z) {
  const unter = el('small'), felder = el('div', { class: 'felder', hidden: !z.offen });
  const male = () => { const kauf = mengeText(z.wert, z.art); unter.textContent = [kauf, z.text && z.text !== kauf && `${korbFuer.length > 1 ? 'in den Rezepten' : 'im Rezept'} ${z.text}`, z.eig, erinnere('ponname', {})[z.id] && `in Pon: ${ponName(z)}`].filter(Boolean).join(' · ') || 'ohne Menge'; };
  const merkeArt = () => merke('packung', { ...erinnere('packung', {}), [z.id]: z.art });
  const feld = (name, wert, platz, tu, mehr = {}) => {
    const i = el('input', { type: 'text', value: wert, placeholder: platz, autocomplete: 'off', enterkeyhint: 'done', maxlength: 60, ...mehr });
    i.addEventListener('input', () => { tu(i.value.trim()); male(); });
    i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
    return el('label', {}, name, i);
  };
  const art = el('select', {}, ...['', ...Object.keys(ARTEN)].map(a => el('option', { value: a, text: a || 'keine', selected: a === z.art })));
  art.addEventListener('change', () => {
    // andere Packungsart: Größe neu ausrechnen, z. B. aus 2 Stück wird 1 Sack
    berechne(z, art.value); merkeArt(); merkeKorb(z, { wert: z.wert, art: z.art });
    $$('input', felder)[0].value = zahlText(z.wert); male();
  });
  const hak = el('button', { class: 'hak', role: 'checkbox', 'aria-checked': String(z.an), 'aria-label': z.name, klick: () => {
    // abgehakt heißt „hab ich schon“, wieder angehakt „fehlt noch“. Was meist im Haus ist, bleibt dort und kommt nur diesmal mit
    if (z.teil !== 'haus') return ordneEin(z, z.teil === 'kauf' ? 'da' : 'kauf');
    z.an = !z.an; hak.setAttribute('aria-checked', String(z.an)); merkeHaus(z); zaehleKorb();
  } }, el('i', {}, ikon('ok')));
  const was = el('button', { class: 'was', 'aria-expanded': String(z.offen), klick: () => { z.offen = !z.offen; felder.hidden = !z.offen; was.setAttribute('aria-expanded', String(z.offen)); } }, el('span', {}, el('b', { text: z.name }), unter), ikon('vor'));
  const wohin = el('div', { class: 'seg', role: 'group', 'aria-label': 'Einordnen' });
  segment(wohin, [['Fehlt noch', 'kauf'], ['Hab ich', 'da'], ['Meist im Haus', 'haus']], z.teil, t => ordneEin(z, t, true));
  const ponFeld = feld('Name in Pon', ponName(z), ponVorschlag(z.name), v => merkePonName(z, v));
  // leer gemacht: wieder der Vorschlag der App
  $$('input', ponFeld)[0].addEventListener('blur', e => { e.target.value = ponName(z); });
  felder.append(wohin,
    feld('Größe', zahlText(z.wert), 'z. B. 200', v => {
      const n = parseFloat(v.replace(',', '.')); z.wert = n > 0 ? n : null;
      if (z.wert && !z.art) { z.art = art.value = 'Stück'; merkeArt(); }
      merkeKorb(z, { wert: z.wert, art: z.art });
    }, { inputmode: 'decimal', maxlength: 7 }),
    el('label', {}, 'Packungsart', art),
    feld('Eigenschaften', z.eig, 'z. B. in Scheiben, light', v => { z.eig = v; merkeKorb(z, { eig: v }); }),
    ponFeld,
    el('p', { text: `Größe und Eigenschaften gelten nur für ${imWagen ? 'diesen Einkauf' : korbFuer.length > 1 ? 'diese Rezepte' : 'dieses Rezept'}, der Rest für alle.` }));
  male();
  const imHaus = z.teil === 'haus';
  const haus = ikon('haus'), zug = el('div', { class: 'zug' }, hak, was, el('span', { class: 'hausfeld' }, haus));
  hauswischen(zug, haus, imHaus, () => ordneEin(z, imHaus ? 'kauf' : 'haus'));
  return el('div', { class: 'art', 'data-id': z.id }, zug, felder);
}
function zaehleKorb() {
  const n = korb.filter(z => z.an).length;
  $('anPon').textContent = n ? `${n} an Pon senden` : 'Nichts ausgewählt'; $('anPon').disabled = !n;
}
function zeichneKorb() {
  gewischt = false; $('einkaufListe').classList.remove('wandert');
  const teil = (titel, l) => l.length ? [el('h3', { text: titel }), el('div', { class: 'box' }, ...l.map(korbZeile))] : [];
  $('einkaufListe').replaceChildren(...teil('Fehlt noch', korb.filter(z => z.teil === 'kauf')), ...teil('Hast du schon', korb.filter(z => z.teil === 'da')), ...teil('Meist im Haus', korb.filter(z => z.teil === 'haus')));
  zaehleKorb();
}
// Einkaufswagen: gesammelte Rezepte, bleibt gespeichert, bis man ihn leert
const wagen = () => { const w = erinnere('wagen', []); return R.filter(r => w.includes(r.k.datei) && r.zutaten.length).sort(SORT.name); };
const imWagenIst = r => r.zutaten.length > 0 && erinnere('wagen', []).includes(r.k.datei);
// Nach Leeren oder Rückgängig die offene Seite oder das offene Fenster nachziehen
const frischeEinkauf = () => { if ($('dEinkauf').open) imWagen ? zeigeEinkauf(wagen(), true) : zeigeEinkauf(korbFuer, false); };
function setzeWagen(rezepte) {
  merke('wagen', rezepte.map(r => r.k.datei));
  if (!rezepte.length) { const e = erinnere('korb', {}); delete e[WAGEN]; merke('korb', e); }
  zeichneWagenKnopf();
}
function zeichneWagenKnopf() {
  for (const k of $$('.wz>.kachel')) zeigeKorb(k);
  for (const k of $$('.kz')) zeigeTipps(k);
  const n = wagen().length, b = $('wagenKnopf');
  b.replaceChildren(ikon('korb'), $$('.eck', b)[0], ...(n ? [el('u', { text: n })] : [])); b.setAttribute('aria-label', n ? `Einkaufswagen, ${anzahl(n)}` : 'Einkaufswagen, leer');
}
function zeigeEinkauf(rezepte, alsWagen) {
  // Bleibt der Wagen offen, gleitet alles an seinen neuen Platz
  const weich = alsWagen && imWagen && $('dEinkauf').open && G.da.size > 0 && rezepte.length > 0, vorher = weich && zeilenPlatz(), hoehe = $('einkaufRolle').scrollTop;
  korbFuer = rezepte; imWagen = alsWagen; korb = korbVon(rezepte); zeichneKorb(); $('einkaufRolle').scrollTop = hoehe;
  const leer = !rezepte.length, drin = !alsWagen && !leer && rezepte.every(imWagenIst);
  $('dEinkauf').classList.toggle('seite', alsWagen);
  // Als Wagen stehen die Knöpfe an derselben Stelle wie bei „Was koche ich?“, sonst unten im Fenster
  if (alsWagen !== ($('kWagen').parentNode === $('unten'))) alsWagen ? $('kFrei').after($('kWagen')) : $$('.innen', $('dEinkauf'))[0].append($('kWagen'));
  $('tEinkauf').textContent = alsWagen ? 'Einkaufswagen' : 'Einkaufen';
  $('wagenLeer').hidden = !alsWagen || leer; $('inWagen').hidden = alsWagen; $('anPon').hidden = leer;
  $('inWagen').setAttribute('aria-pressed', String(drin)); $('inWagen').setAttribute('aria-label', drin ? 'Aus dem Einkaufswagen nehmen' : 'In den Einkaufswagen'); $('inWagen').replaceChildren(ikon(drin ? 'korbok' : 'korbplus'));
  if (leer) $('einkaufListe').replaceChildren(el('div', { class: 'leer' }, el('p', { text: 'Noch keine Rezepte ausgewählt. Einkaufswagen leer' }),
    el('button', { class: 'gross', klick: () => geheZu('kochen') }, ikon('stern'), 'Was koche ich?')));
  if (!$('dEinkauf').open) $('einkaufRolle').scrollTop = 0;
  oeffneFenster($('dEinkauf'));
  $('wagenRezepte').hidden = !alsWagen || leer; ordnePillen(alsWagen ? rezepte : [], !weich);
  if (weich) gleiteZeilen(vorher, true);
}
$('korb').addEventListener('click', () => { if (korbRezept) zeigeEinkauf([korbRezept], false); });
// Raupe am Einkaufswagen. Leeren lässt sich ein paar Sekunden lang zurücknehmen
let geleerteWagen = null, geleertUhr = 0;
function leereWagen() {
  geleerteWagen = { wagen: erinnere('wagen', []), korb: erinnere('korb', {})[WAGEN] };
  setzeWagen([]); menueOffen(null); frischeEinkauf();
  zeigeRueckgaengig('Einkaufswagen geleert.');
}
// tu macht es rückgängig, ohne tu steht nur der Text da
let ruecktu = null;
function zeigeRueckgaengig(text, tu = holeWagen, dauer = 6000) {
  const t = $('geleertToast'); $$('span', t)[0].textContent = text; ruecktu = tu; $('wagenZurueck').hidden = !tu;
  // Steht unten nichts im Weg, sitzt der Hinweis direkt über der Leiste
  t.classList.toggle('tief', tu !== holeWagen && !menue && !bandDa() && $('kFrei').hidden); t.classList.remove('hoch');
  t.hidden = false; clearTimeout(geleertUhr);
  geleertUhr = setTimeout(() => { t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).finished.then(a => { a.cancel(); t.hidden = true; }, () => {}); }, dauer);
}
for (const id of ['mLeer', 'wagenLeer']) $(id).addEventListener('click', leereWagen);
$('wagenZurueck').addEventListener('click', () => { $('geleertToast').hidden = true; ruecktu?.(); });
function holeWagen() {
  // Was inzwischen dazukam oder geändert wurde, bleibt
  merke('wagen', [...new Set([...erinnere('wagen', []), ...geleerteWagen.wagen])]); if (geleerteWagen.korb && !erinnere('korb', {})[WAGEN]) merke('korb', { ...erinnere('korb', {}), [WAGEN]: geleerteWagen.korb });
  zeichneWagenKnopf(); frischeEinkauf();
}
$('mPon').addEventListener('click', () => {
  menueOffen(null);
  const vorher = imWagen; imWagen = true; const l = korbVon(wagen()); imWagen = vorher;
  // Ist alles schon da, gibt es nichts zu senden: dann den Wagen zeigen
  l.some(z => z.an) ? sendeAnPon(l) : geheZu('wagen');
});
$('inWagen').addEventListener('click', () => {
  const alle = korbFuer, drin = alle.every(imWagenIst), offen = korb;
  setzeWagen(drin ? wagen().filter(x => !alle.includes(x)) : [...new Set([...wagen(), ...alle])]);
  // was hier extra angehakt ist, kommt mit in den Wagen
  if (!drin) { imWagen = true; for (const z of korb) { if (z.teil === 'haus' && z.an) merkeKorb(z, { an: true }); if (z.summe) merkeKorb(z, z.summe); } }
  const hoehe = $('einkaufRolle').scrollTop; zeigeEinkauf(alle, false); korb = offen; zeichneKorb(); $('einkaufRolle').scrollTop = hoehe;
  // Hinzugefügt: kurz das grüne Symbol zeigen, dann ist man fertig. Beim Herausnehmen bleibt das Fenster offen
  if (!drin) setTimeout(() => legeWeg(alle[0]), 350);
});
async function legeWeg(r) {
  const d = $('dEinkauf'), da = () => d.open && !d.classList.contains('seite') && korbFuer[0] === r && wagen().includes(r);
  if (!da()) return;
  const lauf = d.animate([{ transform: 'none' }, { transform: `translateY(${d.offsetHeight + 20}px)` }], { duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 220, easing: 'ease-in', fill: 'forwards' });
  try { await lauf.finished; } catch { /* abgebrochen */ }
  if (da()) d.close();
  lauf.cancel();
}
// Pon führt viele Zutaten in der Mehrzahl. Gilt für das letzte Wort, auch zusammengesetzt (Rote Zwiebel, Kirschtomate)
const MEHRZAHL = [[/^ei$/i, 'Eier'], [/apfel$/, 'äpfel'], [/^Apfel$/, 'Äpfel'], [/(avocado|kiwi|mango|tortilla)$/i, '$1s'],
  [/(zwiebel|kartoffel|nudel|dattel|feige|schalotte|tomate|karotte|möhre|banane|zitrone|limette|orange|mandarine|birne|traube|gurke|aubergine|olive|erbse|bohne|linse|mandel|beere|kirsche|pflaume|zwetschge|aprikose|chilischote|zuckerschote|garnele)$/i, '$1n']];
const ponVorschlag = name => name.replace(/\S+$/, w => { const m = MEHRZAHL.find(([r]) => r.test(w)); return m ? w.replace(...m) : w; });
// Von Hand eingetragene Namen (z. B. Quark als Magerquark) gelten für alle Rezepte
const ponName = z => erinnere('ponname', {})[z.id] || ponVorschlag(z.name);
function merkePonName(z, name) {
  const e = { ...erinnere('ponname', {}) };
  if (name && name !== ponVorschlag(z.name)) e[z.id] = name; else delete e[z.id];
  merke('ponname', e);
}
// Ohne Eigenschaften setzt Pon die zuletzt benutzten ein, auch bei einem Leerzeichen. Ein unsichtbares Zeichen ohne Breite, das nicht als Leerraum gilt, hält das Feld leer.
// Auch ein „-“, das jemand als Platzhalter eingetippt hat, zählt als leer
const PON_LEER = '\u2060';
const ponEigenschaften = eig => /^[\s\-–—]*$/.test(eig || '') ? PON_LEER : eig;
function sendeAnPon(liste) {
  // ohne Größe bleiben Packungsgröße und Packungsart weg, dann nimmt Pon die zuletzt benutzten
  const zeilen = liste.filter(z => z.an).map(z => JSON.stringify({ produkt: ponName(z), ...(z.wert ? { groesse: z.wert, art: z.art || 'Stück' } : {}), eigenschaften: ponEigenschaften(z.eig) }));
  if (!$('dEinkauf').classList.contains('seite')) $('dEinkauf').close();
  location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(KURZBEFEHL)}&input=text&text=${encodeURIComponent(zeilen.join('\n'))}`;
}
$('anPon').addEventListener('click', () => sendeAnPon(korb));

/* ---------- Karte anzeigen ---------- */
let weit = false, lauf = 0, zurueckZu = null;
function passeAn(px = .5, py = .5) {
  // Vergrößert bekommt die Karte den ganzen Platz. Hochkant-Karten lassen keinen für die Uhr
  const erste = $$('canvas', $('seiten'))[0]; $('anzeige').classList.toggle('weit', weit); $('anzeige').classList.toggle('ohneuhr', !!erste && erste.width < erste.height * 1.2);
  const b = $('blatt'), st = getComputedStyle(b);
  const w = b.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
  const h = b.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
  for (const c of $('seiten').children) {
    const v = c.width / c.height, ganz = Math.min(w, h * v), breite = weit ? Math.max(ganz * 2, 900) : ganz;
    c.style.width = breite + 'px'; c.style.height = breite / v + 'px';
  }
  $('zoom').setAttribute('aria-label', weit ? 'Ganze Karte' : 'Größer'); $('zoom').classList.toggle('klein', weit);
  // ganze Karte: ein Finger zieht die Karte weg, statt zu rollen
  b.classList.toggle('ganz', !weit && b.scrollHeight <= b.clientHeight + 1);
  b.scrollLeft = b.scrollWidth * px - b.clientWidth / 2;
  b.scrollTop = b.scrollHeight * py - b.clientHeight / 2;
}
// Vorschau der echten Karten: wird in ruhigen Momenten für die sichtbaren Kacheln gemalt, damit die Karte schon im Übergang da ist
const VORSCHAU = { bilder: new Map(), warten: [], malt: false, breite: 1400, hoechstens: 60 };
const auge = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) merkeVor(e.target.rezept); });
function vergissVorschau(k) { URL.revokeObjectURL(VORSCHAU.bilder.get(k).src); VORSCHAU.bilder.delete(k); }
function merkeVor(r, eilig = false) {
  if (VORSCHAU.bilder.has(r.k)) return;
  const w = VORSCHAU.warten = VORSCHAU.warten.filter(x => x !== r);
  eilig ? w.unshift(r) : w.push(r);
  maleVor();
}
async function maleVor() {
  if (VORSCHAU.malt) return;
  VORSCHAU.malt = true;
  while (VORSCHAU.warten.length) {
    await new Promise(ok => setTimeout(ok, 60));
    if (!$('anzeige').hidden || LAUF.an || document.hidden) { await new Promise(ok => setTimeout(ok, 250)); continue; }
    const r = VORSCHAU.warten.shift(); let pdf;
    if (!r || !R.includes(r) || VORSCHAU.bilder.has(r.k)) continue;
    try {
      pdf = await oeffnePdf(r.k.inhalt);
      const c = await maleSeite(await pdf.getPage(1), VORSCHAU.breite), blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88));
      const bild = new Image(); bild.src = URL.createObjectURL(blob); await bild.decode();
      if (!R.includes(r)) { URL.revokeObjectURL(bild.src); continue; }
      VORSCHAU.bilder.set(r.k, bild);
      if (VORSCHAU.bilder.size > VORSCHAU.hoechstens) vergissVorschau(VORSCHAU.bilder.keys().next().value);
    } catch (e) { console.error(r.k.datei, e); } finally { pdf?.destroy(); }
  }
  VORSCHAU.malt = false;
}

// Weicher Übergang: die angetippte Kachel (quelle) wächst zum Rezept auf. Dabei blendet ihr schematisches Bild in die echte Karte über.
// Beim Schließen läuft alles rückwärts. Bewegt sich wie das Raupen-Menü auch bei „Bewegung reduzieren“
const FLUG = { auf: 480, zu: 420, kurve: 'cubic-bezier(.35,.1,.15,1)', nachher: 350 };
let gemalt = 0; // welches Öffnen (lauf) fertig gezeichnet ist
let quelle = null, offen = null, flug = null, schliesse = null; // schliesse: beendet das laufende Schließen sofort
function raeumeFlug() {
  if (!flug) return;
  for (const t of flug.teile) t.cancel();
  for (const n of flug.stuecke) n.remove(); flug = null;
}
// Platz der Karte auf dem Bildschirm, solange sie noch nicht geladen ist
function kartenPlatz(v) {
  const b = $('blatt'), r = b.getBoundingClientRect(), st = getComputedStyle(b), l = parseFloat(st.paddingLeft), o = parseFloat(st.paddingTop);
  const w = r.width - l - parseFloat(st.paddingRight), h = r.height - o - parseFloat(st.paddingBottom), breite = Math.min(w, h * v);
  return { left: r.left + l + (w - breite) / 2, top: r.top + o + (h - breite / v) / 2, width: breite, height: breite / v };
}
// Kopie des Bildes in der Größe der Karte. Der Strich wächst mit, damit er in der Kachel genauso breit ankommt
// malHoch: in den Kacheln ist der Streifen viel flacher als die Karte, waagerechte Striche wachsen darum stärker
function fuerFlug(original, mal, malHoch) {
  const bild = original.cloneNode(true);
  const strich = parseFloat(getComputedStyle(original).getPropertyValue('--strich'));
  bild.style.setProperty('--strich', strich * mal + 'px'); bild.style.setProperty('--hoch', strich * malHoch + 'px');
  return bild;
}
function fliege(auf) {
  raeumeFlug();
  const vorn = $('anzeige'), original = $$('.bild', quelle)[0], q = quelle.getBoundingClientRect(), b = original.getBoundingClientRect();
  // karte: beim Schließen die gezeichnete Seite, sonst die Vorschau. Fehlt sie noch, blendet zeige() die Karte nach
  const seite = !auf && $$('canvas', $('seiten'))[0], vorschau = !seite && VORSCHAU.bilder.get(offen.k);
  const z = seite ? seite.getBoundingClientRect() : kartenPlatz(vorschau ? vorschau.naturalWidth / vorschau.naturalHeight : b.width / b.height);
  const bild = fuerFlug(original, z.width / b.width, z.height / b.height), dunkel = el('div', { class: 'dunkel' }), stuecke = [bild, ...(vorschau ? [vorschau.cloneNode()] : [])];
  for (const s of stuecke) {
    s.classList.add('flug'); s.setAttribute('aria-hidden', 'true');
    for (const k of ['left', 'top', 'width', 'height']) s.style[k] = z[k] + 'px';
  }
  vorn.before(dunkel); vorn.prepend(...stuecke);
  const klein = `inset(${q.top}px ${vorn.clientWidth - q.right}px ${vorn.clientHeight - q.bottom}px ${q.left}px round ${getComputedStyle(quelle).borderTopLeftRadius})`;
  const hin = `translate(${b.left - z.left}px,${b.top - z.top}px) scale(${b.width / z.width},${b.height / z.height})`;
  const lauf = (easing, was, ...bilder) => was.animate(auf ? bilder : bilder.reverse().map(k => 'offset' in k ? { ...k, offset: 1 - k.offset } : k), { duration: auf ? FLUG.auf : FLUG.zu, easing, fill: 'both' });
  const wachse = (...x) => lauf(FLUG.kurve, ...x), blende = (...x) => lauf('linear', ...x);
  const teile = [
    wachse(vorn, { clipPath: klein }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }),
    blende(vorn, { opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1 }),
    blende(dunkel, { opacity: 0 }, { opacity: 1 }),
    ...[$$('.leiste', vorn)[0], ...(vorn.matches('.weit,.ohneuhr') ? [] : [$('uhr')])].map(n => blende(n, { opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 })),
    ...stuecke.map(s => wachse(s, { transform: hin }, { transform: 'none' })),
  ];
  // Die Karte liegt über dem Bild und wird deckend, so entsteht unterwegs keine helle Lücke
  const karte = seite ? $('seiten') : stuecke[1];
  if (seite) teile.push(wachse(karte, { transform: hin }, { transform: 'none' }));
  if (karte) teile.push(blende(karte, { opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .88 }, { opacity: 1 }));
  flug = { stuecke: [...stuecke, dunkel], teile, mitKarte: !!vorschau };
  return Promise.allSettled(teile.map(t => t.finished));
}
// Ohne Kachel, aus der die Karte wachsen könnte (z. B. aus dem Einkaufswagen): weich ein- und ausblenden
function blende(auf) {
  raeumeFlug();
  const t = $('anzeige').animate([{ opacity: auf ? 0 : 1 }, { opacity: auf ? 1 : 0 }], { duration: 260, easing: 'ease-in-out', fill: 'both' });
  flug = { stuecke: [], teile: [t], mitKarte: false };
  return Promise.allSettled([t.finished]);
}
// wieder: Es lag schon offen (legeRezeptWeg) und steht sofort wieder da, ohne Bewegung
async function zeige(r, von = null, wieder = null) {
  schliesse?.(); raeumeFlug(); beendeRollen(); quelle = von; offen = r;
  const nr = ++lauf; weit = false; zurueckZu = document.activeElement;
  $('anzeige').classList.toggle('fremd', !!r.fremd);
  korbRezept = r; $('korb').hidden = !r.zutaten.length; $('stift').hidden = !ANGABEN.geht(r);
  $('titel').textContent = r.name; $('seiten').replaceChildren(); $('anzeige').classList.remove('weit', 'ohneuhr'); $('anzeige').hidden = false; wach(); UHREN.oeffne(r.k.datei, r.name, r.zeit); $('main').inert = true; $('zurueck').focus({ preventScroll: true });
  if (wieder) weit = wieder.weit;
  if (wieder?.seiten) { $('seiten').append(...wieder.seiten); gemalt = nr; passeAn(); $('blatt').scrollTo(wieder.x, wieder.y); return; }
  const gelandet = wieder ? null : von ? fliege(true) : blende(true);
  let pdf;
  try {
    pdf = await oeffnePdf(r.k.inhalt);
    await gelandet; // erst danach zeichnen, sonst ruckelt der Übergang
    for (let i = 1; i <= pdf.numPages && nr === lauf; i++) {
      const c = await maleSeite(await pdf.getPage(i), 2600);
      if (nr !== lauf) return;
      $('seiten').append(c); passeAn();
      if (i === 1 && flug) {
        // Die Vorschau steht schon an dieser Stelle: die scharfe Seite ersetzt sie unbemerkt. Sonst weich nachblenden
        const f = flug, fertig = f.mitKarte ? new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))
          : c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FLUG.nachher, easing: 'ease-in-out' }).finished;
        fertig.then(() => { if (flug === f && !schliesse) raeumeFlug(); }, () => {});
      }
    }
    if (nr === lauf) gemalt = nr;
  } catch (e) {
    console.error(e);
    if (nr === lauf) raeumeFlug();
    if (nr === lauf) $('seiten').replaceChildren(el('p', { class: 'leer', text: 'Diese Karte lässt sich nicht anzeigen. Lies den Ordner neu ein.' }));
  } finally { pdf?.destroy(); }
}
// Räumt nach dem Schließen auf; solange es läuft, beendet schliesse() es sofort
function abschluss() {
  const ende = () => {
    schliesse = null; $('anzeige').hidden = true; $('anzeige').classList.remove('schliesst', 'weit'); raeumeFlug(); raeumeZug(); wach();
    $('seiten').replaceChildren(); zurueckZu?.focus?.({ preventScroll: true });
  };
  return ende;
}
function zurueck(weich = true) {
  if (schliesse || zug) return;
  lauf++; $('main').inert = false;
  const ende = abschluss();
  const q = quelle?.isConnected && quelle.getBoundingClientRect();
  // ohne sichtbare Kachel (z. B. nach dem Drehen) oder nach dem Wischen direkt schließen
  if (!weich || quelle && (!q || !q.height || q.bottom < 0 || q.top > innerHeight)) return ende();
  schliesse = ende; $('anzeige').classList.add('schliesst');
  let fertig;
  if (flug?.teile.some(t => t.playState === 'running') && !$('seiten').firstChild) {
    // noch im Aufgehen: denselben Weg zurück
    for (const t of flug.teile) t.reverse();
    fertig = Promise.allSettled(flug.teile.map(t => t.finished));
  } else fertig = quelle ? fliege(false) : blende(false);
  fertig.then(() => { if (schliesse === ende) ende(); });
}
$('zurueck').addEventListener('click', () => zurueck());
$('zoom').addEventListener('click', () => { weit = !weit; passeAn(0, 0); });
$('seiten').addEventListener('click', e => {
  if (!(e.target instanceof HTMLCanvasElement)) return;
  const r = e.currentTarget.getBoundingClientRect();
  weit = !weit; passeAn((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
});
addEventListener('resize', () => { if ($('anzeige').hidden) return; if (schliesse) return schliesse(); raeumeFlug(); raeumeZug(); passeAn(); });
addEventListener('keydown', e => { if (e.key !== 'Escape' || !$('tage').hidden) return; if (fenster()) fenster().close(); else if (!$('anzeige').hidden) zurueck(); });

/* ---------- Karte mit dem Finger wegwischen ---------- */
// Die Karte hängt am Finger. Je weiter sie gezogen wird (weg: 0 bis 1), desto mehr schrumpft sie zur Kachel, wird zum schematischen Bild
// und gibt die Übersicht frei. Zurück zur Mitte gestrichen kommt alles genauso zurück
const ZUG = { hoechstens: .85, ab: .42, zu: 340, halt: 300 };
let zug = null;
const mische = (a, b, t) => a + (b - a) * t, begrenzt = x => Math.min(1, Math.max(0, x));
const zugGeht = () => !weit && !zug && !flug && !schliesse && !!$$('canvas', $('seiten'))[0] && !!quelle?.isConnected && quelle.offsetHeight > 0;
function beginneZug(x, y) {
  if (quelle.getBoundingClientRect().bottom < 0 || quelle.getBoundingClientRect().top > innerHeight) quelle.scrollIntoView({ block: 'center' });
  const vorn = $('anzeige'), original = $$('.bild', quelle)[0], z = $$('canvas', $('seiten'))[0].getBoundingClientRect();
  const m = original.getBoundingClientRect(), bild = fuerFlug(original, z.width / m.width, z.height / m.height), dunkel = el('div', { class: 'dunkel' });
  bild.classList.add('flug'); bild.setAttribute('aria-hidden', 'true');
  for (const k of ['left', 'top', 'width', 'height']) bild.style[k] = z[k] + 'px';
  vorn.before(dunkel); vorn.prepend(bild); vorn.classList.add('zieht');
  zug = { z, q: quelle.getBoundingClientRect(), b: original.getBoundingClientRect(), radius: parseFloat(getComputedStyle(quelle).borderTopLeftRadius) || 0, bild, dunkel, quelle,
    u: begrenzt((x - z.left) / z.width), v: begrenzt((y - z.top) / z.height), weg: 0, links: z.left, oben: z.top };
}
// Mit Herz und Einkaufswagen, die neben der Kachel in derselben Hülle liegen
const ganzeKachel = k => k.closest('.kz') || k;
function raeumeZug() {
  if (!zug) return;
  const { bild, dunkel, quelle: q } = zug; zug = null;
  bild.remove(); dunkel.remove(); ganzeKachel(q).style.opacity = '';
  $('anzeige').classList.remove('zieht');
  for (const n of [$('anzeige'), $('seiten'), $('uhr'), $$('.leiste', $('anzeige'))[0]]) n.style.clipPath = n.style.opacity = n.style.transform = '';
}
function stelleZug(weg, links, oben) {
  const { z, q, b, radius, bild, dunkel, quelle } = zug, vorn = $('anzeige');
  Object.assign(zug, { weg, links, oben });
  const breite = mische(z.width, b.width, weg), hoehe = mische(z.height, b.height, weg), k = breite / b.width, form = 1 - (1 - weg) ** 2;
  bild.style.transform = $('seiten').style.transform = `translate(${links - z.left}px,${oben - z.top}px) scale(${breite / z.width},${hoehe / z.height})`;
  // Die Fläche zieht sich vom ganzen Bildschirm zu einer Kachel um die Karte zusammen
  const l = mische(0, links - (b.left - q.left) * k, form), o = mische(0, oben - (b.top - q.top) * k, form);
  const re = mische(vorn.clientWidth, links - (b.left - q.left) * k + q.width * k, form), u = mische(vorn.clientHeight, oben + hoehe + (q.bottom - b.bottom) * k, form);
  vorn.style.clipPath = `inset(${o}px ${vorn.clientWidth - re}px ${vorn.clientHeight - u}px ${l}px round ${radius * k * Math.min(1, weg * 6)}px)`;
  $('seiten').style.opacity = 1 - begrenzt((weg - .06) / .7);
  $$('.leiste', vorn)[0].style.opacity = 1 - begrenzt(weg * 2.5); if (!vorn.matches('.ohneuhr')) $('uhr').style.opacity = 1 - begrenzt(weg * 2.5);
  dunkel.style.opacity = 1 - weg;
  // Ganz am Ende übernimmt wieder die echte Kachel
  const da = begrenzt((weg - .86) / .14);
  vorn.style.opacity = 1 - da; ganzeKachel(quelle).style.opacity = da;
}
function zieheZug(dx, dy) {
  const { z, b, u, v } = zug, weg = Math.min(ZUG.hoechstens, Math.hypot(dx, dy) / (Math.min(innerWidth, innerHeight) * .75));
  stelleZug(weg, z.left + dx + (z.width - mische(z.width, b.width, weg)) * u, z.top + dy + (z.height - mische(z.height, b.height, weg)) * v);
}
function beendeZug(fertig) {
  const lauft = zug, { weg, links, oben } = zug, ziel = fertig ? [1, zug.b.left, zug.b.top] : [0, zug.z.left, zug.z.top], start = performance.now();
  let ende = raeumeZug;
  if (fertig) { lauf++; $('main').inert = false; schliesse = ende = abschluss(); $('anzeige').classList.add('schliesst'); }
  const schritt = jetzt => {
    if (zug !== lauft) return;
    const t = begrenzt((jetzt - start) / (fertig ? ZUG.zu : ZUG.halt)), sanft = 1 - (1 - t) ** 3;
    if (t === 1) return ende();
    stelleZug(mische(weg, ziel[0], sanft), mische(links, ziel[1], sanft), mische(oben, ziel[2], sanft));
    requestAnimationFrame(schritt);
  };
  requestAnimationFrame(schritt);
}

/* ---------- Vom linken Rand wischen = zurück ---------- */
const RAND = 28; // so nah am Rand muss der Finger starten (px)
let wisch = null;
function wischZiel() {
  if (document.querySelector('dialog[open]:not(.seite), .offen, #tage.da')) return null;
  if (schliesse || zug) return null;
  if (!$('anzeige').hidden && zugGeht()) return { frei: true };
  if (!$('anzeige').hidden) return { was: $('anzeige'), tu: () => zurueck(false) };
  if (Z.tab === 'kochen' && !$('vorschlag').hidden) return { was: $('vorschlag'), tu: vorschlagZurueck };
  if (Z.tab === 'ordner' && ORDNER.tief() && !WAHL.an()) return { was: $('o-auf'), tu: () => ORDNER.zu() };
  return null;
}
async function wischEnde(fertig) {
  const w = wisch;
  if (!w || w.endet) return;
  if (!w.zieht) { wisch = null; return; }
  if (w.frei) { wisch = null; if (zug) beendeZug(fertig); return; }
  w.endet = true;
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    await w.was.animate([{ transform: `translateX(${w.dx}px)` }, { transform: `translateX(${fertig ? innerWidth : 0}px)` }],
      { duration: ruhig ? 0 : 200, easing: 'ease-out', fill: 'none' }).finished;
  } catch { /* Animation abgebrochen: trotzdem aufräumen */ }
  if (fertig && !w.was.hidden) w.tu();
  w.was.style.transform = ''; w.was.classList.remove('wischt'); wisch = null;
}
document.addEventListener('touchstart', e => {
  if (wisch) { if (e.touches.length > 1) wischEnde(false); return; }
  const t = e.touches[0];
  if (e.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01 || e.target.closest?.('#u-rad')) return; // der Drehring reicht bis an den Rand
  const ziel = wischZiel();
  if (ziel && (t.clientX <= RAND || (ziel.frei && e.target.closest?.('#blatt')))) wisch = { ...ziel, x: t.clientX, y: t.clientY, dx: 0, tempo: 0, zeit: e.timeStamp, zieht: false };
}, { passive: true });
document.addEventListener('touchmove', e => {
  const w = wisch;
  if (!w) return;
  if (w.endet) { if (e.cancelable) e.preventDefault(); return; }
  const t = e.touches[0], dx = t.clientX - w.x, dy = t.clientY - w.y;
  if (w.frei) {
    if (!w.zieht) {
      if (Math.hypot(dx, dy) < 8) return;
      // mehrere Seiten untereinander: senkrecht wird gerollt
      if (!e.cancelable || !zugGeht() || (!$('blatt').classList.contains('ganz') && Math.abs(dy) >= Math.abs(dx))) { wisch = null; return; }
      w.zieht = true; w.x = t.clientX; w.y = t.clientY; beginneZug(w.x, w.y);
    }
    e.preventDefault();
    if (!zug) { wisch = null; return; } // z. B. gedreht
    const x = t.clientX - w.x, y = t.clientY - w.y, dt = e.timeStamp - w.zeit, weit = Math.hypot(x, y);
    if (dt > 0) w.tempo = (weit - w.dx) / dt;
    w.dx = weit; w.zeit = e.timeStamp; zieheZug(x, y);
    return;
  }
  if (!w.zieht) {
    if (Math.hypot(dx, dy) < 5) return;
    // senkrecht, nach links oder schon am Scrollen: kein Zurück
    if (dx <= Math.abs(dy) || !e.cancelable) { wisch = null; return; }
    w.zieht = true; w.was.classList.add('wischt');
  }
  if (e.cancelable) e.preventDefault();
  const neu = Math.max(0, dx), dt = e.timeStamp - w.zeit;
  if (dt > 0) w.tempo = (neu - w.dx) / dt;
  w.dx = neu; w.zeit = e.timeStamp;
  w.was.style.transform = `translateX(${neu}px)`;
}, { passive: false });
document.addEventListener('touchend', e => {
  if (!wisch) return;
  // weit genug gezogen oder kurz und schnell gewischt; wer anhält oder zurückzieht, bleibt
  const { dx } = wisch, tempo = e.timeStamp - wisch.zeit > 80 ? 0 : wisch.tempo;
  if (wisch.frei) return wischEnde(tempo > -.2 && !!zug && (zug.weg > ZUG.ab || (dx > 30 && tempo > .4)));
  wischEnde(tempo > -.2 && (dx > innerWidth * .35 || (dx > 30 && tempo > .4)));
});
document.addEventListener('touchcancel', () => wischEnde(false));

/* ---------- Gerichte oben im Einkaufswagen ---------- */
// Die Pillen brechen in mehrere Zeilen um. Antippen lässt darunter zwei verbundene Kreise herauswachsen: entfernen und Rezeptkarte zeigen.
// h: halbe Höhe der Pille, r: Radius der Kreise, glied: Abstand ihrer Mitten, luft: Lücke unter dem Namen, hals: halbe Breite der Verbindung, tempo: der Federn
const GP = { h: 18, r: 19, glied: 44, luft: 8, hals: 6, tempo: 13 }, GRAUM = GP.luft + 2 * GP.r + 4; // GRAUM: so weit rückt alles darunter nach unten
const zahl2 = z => z.toFixed(2), sanft = t => (t = begrenzt(t), t * t * (3 - 2 * t));
// Erst sinkt ein Kreis nach unten, dann teilt er sich zu beiden Seiten
const teilung = p => sanft((p - .4) / .6);
function raupenGlieder(g, p) {
  const m = g.b / 2, y = mische(GP.h, 2 * GP.h + GP.luft + GP.r, p), q = teilung(p), x = mische(m, g.cx, q);
  return [[x - GP.glied / 2 * q, y], [x + GP.glied / 2 * q, y]];
}
/* Umriss der Raupe: die Pille mit dem Namen und die zwei Kreise, an den Berührungsstellen weich verschmolzen wie bei den Raupen unten.
   Gerechnet wird der Abstand jedes Rasterpunkts zur Form, die Linie läuft dort, wo er null ist. */
function raupenUmriss(g, p) {
  const { b } = g;
  if (p < .002) return `M${GP.h} 0H${zahl2(b - GP.h)}A${GP.h} ${GP.h} 0 0 1 ${zahl2(b - GP.h)} ${2 * GP.h}H${GP.h}A${GP.h} ${GP.h} 0 0 1 ${GP.h} 0Z`;
  const [[x1, y1], [x2, y2]] = raupenGlieder(g, p), r = mische(GP.h - 2, GP.r, sanft(p * 2)), q = teilung(p), aus = sanft((y1 - GP.h) / (GP.h + GP.r));
  const k1 = 26 * aus * (1 - q) + .001, k2 = 20 * q + .001, kh = 13 * aus + .001, xm = (x1 + x2) / 2;
  const kreis = (x, y, mx, my) => Math.sqrt((x - mx) ** 2 + (y - my) ** 2) - r;
  const eins = (a, c, k) => { const h = Math.max(k - Math.abs(a - c), 0) / k; return Math.min(a, c) - h * h * k / 4; };
  const s = 2, x0 = Math.floor((Math.min(0, x1 - GP.r) - 10) / s) * s, y0 = -4, nx = Math.ceil((Math.max(b, x2 + GP.r) + 10 - x0) / s) + 1, ny = Math.ceil((y2 + GP.r + 12 - y0) / s) + 1, D = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * s, y = y0 + j * s, pille = kreis(x, y, Math.min(b - GP.h, Math.max(GP.h, x)), GP.h) + r - GP.h;
    const paar = eins(kreis(x, y, x1, y1), kreis(x, y, x2, y2), k2), hals = kreis(x, y, xm, Math.min(y1, Math.max(GP.h, y))) + r - GP.hals;
    D[j * nx + i] = Math.min(eins(pille, paar, k1), eins(eins(pille, hals, kh), paar, kh));
  }
  // Linie durch die Rasterfelder verfolgen, innen liegt immer auf derselben Seite
  const weiter = new Map(), punkt = new Map();
  const quer = (i, j) => { const n = 2 * (j * nx + i), a = D[j * nx + i], c = D[j * nx + i + 1]; punkt.set(n, [x0 + (i + a / (a - c)) * s, y0 + j * s]); return n; };
  const hoch = (i, j) => { const n = 2 * (j * nx + i) + 1, a = D[j * nx + i], c = D[(j + 1) * nx + i]; punkt.set(n, [x0 + i * s, y0 + (j + a / (a - c)) * s]); return n; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = j * nx + i, art = (D[o] < 0) | (D[o + 1] < 0) << 1 | (D[o + nx + 1] < 0) << 2 | (D[o + nx] < 0) << 3;
    if (!art || art === 15) continue;
    const N = () => quer(i, j), S = () => quer(i, j + 1), W = () => hoch(i, j), O = () => hoch(i + 1, j), von = (a, c) => weiter.set(a, c);
    switch (art) {
      case 1: von(W(), N()); break; case 2: von(N(), O()); break; case 3: von(W(), O()); break; case 4: von(O(), S()); break;
      case 5: von(W(), N()); von(O(), S()); break; case 6: von(N(), S()); break; case 7: von(W(), S()); break; case 8: von(S(), W()); break;
      case 9: von(S(), N()); break; case 10: von(N(), O()); von(S(), W()); break; case 11: von(S(), O()); break; case 12: von(O(), W()); break;
      case 13: von(O(), N()); break; case 14: von(N(), W()); break;
    }
  }
  // Nur äußere Linien zeichnen: ein Loch in der Mitte wird so gefüllt
  let d = '';
  while (weiter.size) {
    let [n] = weiter.keys(), flaeche = 0, vor = null; const weg = [];
    while (weiter.has(n)) { const q = punkt.get(n), z = weiter.get(n); weiter.delete(n); if (vor) flaeche += vor[0] * q[1] - q[0] * vor[1]; weg.push(q); vor = q; n = z; }
    flaeche += vor[0] * weg[0][1] - weg[0][0] * vor[1];
    if (flaeche < 0) d += 'M' + weg.map(q => zahl2(q[0]) + ' ' + zahl2(q[1])).join('L') + 'Z';
  }
  return d;
}
// Alles, was sich bewegt, hängt an derselben Art Feder: fährt weich an, läuft weich aus, schwingt nicht nach
const feder = (wert, fein, tempo = GP.tempo) => ({ wert, ziel: wert, tempo: 0, fein, w: tempo });
function federSchritt(f, ms) {
  for (let t = ms; t > 0; t -= 4) { const dt = Math.min(4, t) / 1000; f.tempo += ((f.ziel - f.wert) * f.w * f.w - 2 * f.w * f.tempo) * dt; f.wert += f.tempo * dt; }
  if (Math.abs(f.ziel - f.wert) >= f.fein || Math.abs(f.tempo) >= f.fein * 10) return true;
  f.wert = f.ziel; f.tempo = 0; return false;
}
// da: Pillen im Wagen nach Dateiname, geht: verblassende, liste: Versatz der Zutaten darunter, offen: angetippte Pille
const G = { da: new Map(), geht: new Set(), liste: feder(0, .05), hoehe: 0, offen: null, an: false, zeit: 0 };
function bauePille(r) {
  const knopf = (zeichen, name, klick) => el('button', { class: 'gtu', tabindex: -1, 'aria-label': name, klick }, ikon(zeichen));
  const g = { r, auf: feder(0, .001), x: feder(0, .05), y: feder(0, .05), sicht: feder(0, .004, 22), warte: 0 };
  g.name = el('button', { class: 'gname', text: r.name, 'aria-expanded': 'false', klick: () => waehlePille(G.offen === g ? null : g) });
  g.tu = [knopf('x', `${r.name} aus dem Einkaufswagen nehmen`, () => entfernePille(g)), knopf('karte', `Rezeptkarte ${r.name} zeigen`, () => zeige(r))];
  g.e = el('div', { class: 'gericht' }, document.createElementNS('http://www.w3.org/2000/svg', 'svg'), g.name, ...g.tu);
  g.form = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.e.firstChild.append(g.form); g.e.firstChild.setAttribute('aria-hidden', 'true');
  return g;
}
// Neue Plätze ausrechnen und alles weich dorthin gleiten lassen. sofort: ohne Bewegung, z. B. beim Öffnen der Seite
function ordnePillen(rezepte, sofort) {
  const box = $('wagenRezepte'), namen = rezepte.map(r => r.k.datei);
  if (sofort) { G.offen = null; G.da.clear(); G.geht.clear(); box.replaceChildren(); }
  for (const [n, g] of G.da) if (!namen.includes(n)) { if (G.offen === g) waehlePille(null); G.da.delete(n); G.geht.add(g); g.sicht.ziel = 0; g.auf.ziel = g.auf.wert; g.ox = g.oy = 0; g.e.classList.add('geht'); g.e.style.width = g.b + 'px'; }
  for (const r of rezepte) {
    const n = r.k.datei; if (G.da.has(n)) continue;
    const g = [...G.geht].find(a => a.r.k.datei === n) || bauePille(r);
    if (G.geht.delete(g)) { g.e.classList.remove('geht'); g.e.style.width = ''; g.auf.ziel = 0; } else { g.neu = true; g.warte = G.da.size ? 200 : 0; }
    G.da.set(n, g);
  }
  const da = namen.map(n => G.da.get(n));
  da.forEach((g, i) => { if (box.children[i] !== g.e) box.insertBefore(g.e, box.children[i] || null); });
  for (const g of da) { g.ox = g.e.offsetLeft; g.oy = g.e.offsetTop; g.b = g.e.getBoundingClientRect().width; g.sicht.ziel = 1; g.e.style.pointerEvents = ''; }
  const h = da.length ? Math.max(...da.map(g => g.oy)) + 2 * GP.h : 0;
  G.liste.wert -= h - G.hoehe; G.hoehe = h; // die Zutaten bleiben sichtbar stehen und gleiten dann nach
  pillenZiele();
  for (const g of da) if (g.neu || sofort) { g.x.wert = g.x.ziel; g.y.wert = g.y.ziel; g.neu = false; if (sofort) { g.sicht.wert = 1; g.warte = 0; } }
  if (sofort) { G.liste.wert = G.liste.ziel; G.liste.tempo = 0; }
  pillenBild(0); pillenLos();
}
function pillenZiele() {
  for (const g of G.da.values()) { g.x.ziel = g.ox; g.y.ziel = g.oy + (G.offen && g.oy > G.offen.oy ? GRAUM : 0); }
  G.liste.ziel = G.offen ? GRAUM : 0;
}
function waehlePille(g) {
  for (const [k, an] of [[G.offen, false], [g, true]]) if (k) {
    k.auf.ziel = an ? 1 : 0; k.e.classList.toggle('zeigt', an); k.name.setAttribute('aria-expanded', String(an)); for (const t of k.tu) t.tabIndex = an ? 0 : -1;
  }
  G.offen = g; pillenZiele(); pillenLos();
}
function malePille(g) {
  const p = Math.max(0, g.auf.wert), halb = GP.glied / 2 + GP.r - 15;
  if (!G.geht.has(g)) g.cx = Math.min($('wagenRezepte').clientWidth - halb, Math.max(halb, g.ox + g.b / 2)) - g.ox;
  g.e.style.transform = `translate(${zahl2(g.x.wert - g.ox)}px,${zahl2(g.y.wert - g.oy)}px)`; g.e.style.opacity = zahl2(g.sicht.wert);
  if (g.p !== p || g.pb !== g.b) { g.form.setAttribute('d', raupenUmriss(g, p)); g.p = p; g.pb = g.b; }
  const m = raupenGlieder(g, p), s = sanft((teilung(p) - .25) / .75).toFixed(3);
  g.tu.forEach((t, i) => { t.style.transform = `translate(${zahl2(m[i][0])}px,${zahl2(m[i][1])}px)`; t.firstChild.style.opacity = s; });
}
function pillenBild(ms) {
  let weiter = false;
  for (const g of [...G.da.values(), ...G.geht]) {
    if (g.warte > 0) { g.warte -= ms; weiter = true; }
    for (const f of [g.auf, g.x, g.y, ...g.warte > 0 ? [] : [g.sicht]]) weiter = federSchritt(f, ms) || weiter;
    malePille(g); if (G.geht.has(g) && g.sicht.wert < .01) { G.geht.delete(g); g.e.remove(); }
  }
  weiter = federSchritt(G.liste, ms) || weiter;
  $('einkaufListe').style.transform = G.liste.wert ? `translateY(${zahl2(G.liste.wert)}px)` : '';
  return weiter;
}
function pillenLos() {
  if (G.an) return;
  G.an = true; G.zeit = performance.now();
  const lauf = jetzt => { G.an = pillenBild(Math.min(34, Math.max(1, jetzt - G.zeit))); G.zeit = jetzt; if (G.an) requestAnimationFrame(lauf); };
  requestAnimationFrame(lauf);
}
// Erst verblassen das Gericht und die Zutaten, die nur es braucht, dann rückt alles nach. Ein paar Sekunden lang rücknehmbar
function entfernePille(g) {
  const { r } = g, rest = wagen().filter(x => x !== r), bleibt = new Set(korbVon(rest).map(z => z.id));
  geleerteWagen = { wagen: [r.k.datei], korb: erinnere('korb', {})[WAGEN] };
  setzeWagen(rest); zeigeRueckgaengig(`„${r.name}“ entfernt.`);
  g.sicht.ziel = 0; g.e.style.pointerEvents = 'none'; pillenLos();
  for (const n of $$('.art', $('einkaufListe'))) if (!bleibt.has(n.dataset.id)) n.classList.add('blass');
  setTimeout(() => { if ($('dEinkauf').open && imWagen) zeigeEinkauf(wagen(), true); }, 170);
}
document.addEventListener('click', e => { if (G.offen && $('anzeige').hidden && e.target.isConnected && !e.target.closest('.gericht,.toast')) waehlePille(null); });
addEventListener('resize', () => { if ($('dEinkauf').open && imWagen) ordnePillen(korbFuer, true); });
// Zurück aus „Einkaufen“ in einem Rezept, das aus dem Wagen geöffnet wurde: der Wagen liegt wieder darunter
$('dEinkauf').addEventListener('close', () => { if (Z.tab === 'wagen' && !$('dEinkauf').open) zeigeEinkauf(wagen(), true); });

/* ---------- Kalender: Monatsansicht ---------- */
// An Tagen mit Gerichten steht deren Vorschaubild, bei mehreren übereinander, sonst nur die Zahl. Darunter die Gerichte des gewählten Tages
const KAL = { jahr: 0, monat: 0, tag: '' };
function kalenderHeute() { const d = new Date(); KAL.jahr = d.getFullYear(); KAL.monat = d.getMonth(); KAL.tag = tagName(d); }
function blaettere(um) {
  const d = new Date(KAL.jahr, KAL.monat + um, 1), h = new Date(); KAL.jahr = d.getFullYear(); KAL.monat = d.getMonth();
  KAL.tag = tagName(d).slice(0, 7) === tagName(h).slice(0, 7) ? tagName(h) : ''; zeichneKalender();
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) $('kalTage').animate([{ opacity: 0, transform: `translateX(${um * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
}
function zeichneKalender() {
  if (!KAL.jahr) kalenderHeute();
  const k = kalender(), heute = tagName(new Date()), erster = new Date(KAL.jahr, KAL.monat, 1), von = new Map(R.map(r => [r.k.datei, r]));
  const name = (datei, n) => von.get(datei)?.name || (typeof n === 'string' && n) || datei.replace(/\.pdf$/i, ''), bild = datei => von.has(datei) ? bildVon(von.get(datei)) : el('div', { class: 'bild ohne' }, ikon('buch'));
  $('kalMonat').textContent = erster.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  $('kalHeute').hidden = heute.startsWith(tagName(erster).slice(0, 7)) && KAL.tag === heute;
  const fokus = $('kalTage').contains(document.activeElement) && document.activeElement.dataset.tag, tage = [];
  for (let n = 1; n <= new Date(KAL.jahr, KAL.monat + 1, 0).getDate(); n++) {
    const d = new Date(KAL.jahr, KAL.monat, n), tag = tagName(d), l = Object.entries(gerichteAm(tag, k)), b = el('button', {
      class: 'kt' + (l.length ? ' voll' : '') + (tag === heute ? ' heute' : '') + (tag > heute ? ' plan' : ''), 'data-tag': tag, 'aria-pressed': String(tag === KAL.tag),
      'aria-label': [d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), ...l.map(([x, y]) => name(x, y))].join(', '), klick: () => { KAL.tag = tag; zeichneKalender(); $('kalTag').scrollTop = 0; },
    }, l.length > 0 && el('div', { class: 'kb' }, ...l.slice(0, 3).map(([x]) => bild(x))), el('i', { text: n }));
    if (n === 1) b.style.gridColumnStart = (d.getDay() + 6) % 7 + 1;
    tage.push(b);
  }
  $('kalTage').replaceChildren(...tage);
  if (fokus) $$('.kt', $('kalTage')).find(b => b.dataset.tag === fokus)?.focus({ preventScroll: true });
  if (!KAL.tag) return $('kalTag').replaceChildren();
  const [j, m, t] = KAL.tag.split('-').map(Number), d = new Date(j, m - 1, t), tag = KAL.tag, l = Object.entries(gerichteAm(tag, k));
  $('kalTag').replaceChildren(el('div', { class: 'unter' }, el('b', { text: d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) })),
    ...(l.length ? l.map(([datei, n]) => {
      const r = von.get(datei); if (r) merkeVor(r, true);
      return el('div', { class: 'teil' }, el('button', { class: 'auf', disabled: !r, klick: e => zeige(r, e.currentTarget.closest('.teil')) }, bild(datei), el('div', {}, el('b', { text: name(datei, n) }), el('span', { class: 'zt' }, ...(r ? [ernIkon(r.ern), proteinIkon(r), ohneAngaben(r) || zeitPaar(r)].filter(Boolean) : ['Karte nicht mehr da'])))),
        el('button', { class: 'tausch', 'aria-label': `${name(datei, n)} aus dem Kalender nehmen`, klick: () => nehmeHeraus(tag, datei) }, ikon('x')));
    }) : [el('p', { class: 'kalLeer', text: Object.keys(k).length ? 'Nichts eingetragen.' : 'Drücke lange auf ein Rezept oder tippe im offenen Rezept auf den Kalender. Dann erscheint es hier.' })]));
}
$('kalVor').addEventListener('click', () => blaettere(-1)); $('kalNach').addEventListener('click', () => blaettere(1));
$('kalHeute').addEventListener('click', () => { kalenderHeute(); zeichneKalender(); });
// Seitlich wischen blättert
{
  let start = null;
  $('kalBox').addEventListener('touchstart', e => { start = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  $('kalBox').addEventListener('touchend', e => {
    if (!start) return; const x = e.changedTouches[0].clientX - start[0], y = e.changedTouches[0].clientY - start[1]; start = null;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) { if (e.cancelable) e.preventDefault(); blaettere(x < 0 ? 1 : -1); }
  }, { passive: false });
}
// Am nächsten Tag zurück in der App: „heute“ stimmt wieder
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('anzeige').hidden && !fenster()) { if (Z.tab === 'kalender') zeichneKalender(); if (Z.tab === 'auswertung') AUSWERTUNG.zeichne(); } });

/* ---------- Dropbox: Anzeige, Neues übernehmen, Herunterziehen ---------- */
// Listen gelten sofort. Neu gezeichnet wird erst, wenn gerade kein Rezept, Fenster oder Vorschlag offen ist. Filter und Darstellung bleiben
let frisch = '', frischUhr = 0;
function uebernimm(listen, karten) {
  if (listen.has('favoriten')) { favoriten.clear(); for (const n of listeVon(erinnere('favoriten', []))) favoriten.add(n); }
  if (listen.has('bausteine')) { for (const n of Object.keys(eigeneTeile)) delete eigeneTeile[n]; Object.assign(eigeneTeile, erinnere('bausteine', {})); }
  if (listen.has('kochen') && Z.tab !== 'kochen') { const n = erinnere('kochen', {}); K.drei = n.drei === true; K.vorrat = listeVon(n.vorrat); }
  if (listen.has('zeiten')) UHREN.neu();
  if (listen.has('papierkorb')) WAHL.raeume();
  ORDNER.neu(listen);
  if (listen.has('kalender')) AUSWERTUNG.ergaenze();
  if (karten) frisch = 'karten'; else frisch ||= 'listen';
  frische();
}
async function frische() {
  clearTimeout(frischUhr); if (!frisch) return;
  if (liest || !$('anzeige').hidden || suchtGerade() || (fenster() && !['dStart', 'dDropbox'].includes(fenster().id)) || TAGE.rezept || ziehe || gewischt || RUNDGANG.laeuft() || (Z.tab === 'kochen' && !$('vorschlag').hidden)) { frischUhr = setTimeout(frische, 800); return; }
  const was = frisch, y = scrollY; frisch = '';
  if (was === 'karten') await lade(); else zeichne();
  if (Z.tab === 'wagen' && $('dEinkauf').open) zeigeEinkauf(wagen(), true);
  if (Z.tab !== 'kochen') scrollTo(0, y);
}
const uhrzeit = z => { const d = new Date(z), heute = new Date().toDateString() === d.toDateString(), t = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); return heute ? `Heute um ${t}` : `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} um ${t}`; };
let codeZeigen = '', trennt = false, START = null;
const oeffneDropbox = () => { trennt = false; zeichneDropbox(); oeffneFenster($('dDropbox')); };
$('dbZeile').addEventListener('click', oeffneDropbox);
const verbindeDropbox = () => DB.verbinde().catch(e => { console.error(e); melde('Dropbox lässt sich hier nicht öffnen.', true); fenster()?.close(); });
function zeichneDropbox() {
  zeichneDbZeile(); START?.zeichne(); zeichneDbFenster();
}
// Die Zeile in den Einstellungen sagt in wenigen Worten, wie es steht
function zeichneDbZeile() {
  const s = DB.stand(), k = $('dbKurz'), nichtLesbar = s.unlesbar?.length || 0;
  k.textContent = codeZeigen ? 'Fast fertig: Code kopieren' : s.text || (!s.verbunden ? (s.wartet ? 'Code von Dropbox eingeben' : 'Nicht angemeldet') : s.frage ? 'Wartet auf deine Antwort' : nichtLesbar ? `${nichtLesbar} ${nichtLesbar === 1 ? 'Datei' : 'Dateien'} nicht lesbar` : s.zuletzt ? `Abgeglichen ${uhrzeit(s.zuletzt).replace('Heute', 'heute')}` : 'Angemeldet');
  k.classList.toggle('fehler', s.art === 'fehler' || !!s.frage);
}
function zeichneDbFenster() {
  const s = DB.stand(), k = $('dbInhalt'), feld = $('dbCode')?.value || '', knopf = (text, klick, art = 'gross hell') => el('button', { class: art, klick }, text);
  const meldung = s.text ? el('p', { class: 'meldung' + (s.art === 'fehler' ? ' fehler' : ''), role: 'status', text: s.text }) : null;
  if (codeZeigen) return k.replaceChildren(el('div', { class: 'hinweis' }, el('b', { text: 'Fast fertig' }), 'Kopiere den Code und füge ihn in der App auf dem Home-Bildschirm in den Einstellungen bei „Dropbox“ ein.'),
    knopf('Code kopieren', async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(codeZeigen); b.textContent = 'Kopiert'; } catch { b.replaceWith(el('p', { class: 'dbcode', text: codeZeigen })); } }, 'gross'));
  const ein = s.wartet && s.art !== 'laeuft' ? el('form', { class: 'such dbein' }, el('input', { id: 'dbCode', type: 'text', placeholder: 'Code von Dropbox', 'aria-label': 'Code von Dropbox', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }), el('button', { 'aria-label': 'Code einlösen' }, ikon('ok'))) : null;
    ein?.addEventListener('submit', e => { e.preventDefault(); DB.loeseEin($('dbCode').value); });
  if (!s.verbunden) {
    k.replaceChildren(...[el('div', { class: 'box dbtext' }, 'Sichert Rezepte, Favoriten, Kalender und Einkaufswagen in deiner eigenen Dropbox und hält alle deine Geräte auf demselben Stand.'),
      knopf('Mit Dropbox verbinden', verbindeDropbox, 'gross'),
      ein && el('p', { class: 'meldung', text: 'Zeigt Dropbox dir einen Code? Dann füge ihn hier ein.' }), ein, meldung].filter(Boolean));
    if (feld && $('dbCode')) $('dbCode').value = feld;
    return;
  }
  const frage = s.frage ? el('div', { class: 'hinweis' }, el('b', { text: `In deiner Dropbox fehlen ${anzahl(s.frage)}` }), 'Auf diesem Gerät sind sie noch da. Was soll passieren?',
    knopf('Wieder in die Dropbox legen', () => DB.antworte('hoch'), 'gross'), knopf('Auch hier entfernen', () => DB.antworte('weg'))) : null;
  k.replaceChildren(...[frage, el('div', { class: 'box dbstand' }, el('span', { class: 'dbpunkt' + (s.art === 'fehler' ? ' schlecht' : s.art || s.frage ? ' wartet' : '') }), el('div', { role: 'status' }, el('b', { text: s.text || (s.frage ? 'Wartet auf deine Antwort' : 'Alles abgeglichen') }), s.zuletzt ? el('small', { text: `Zuletzt: ${uhrzeit(s.zuletzt)}` }) : null)),
    s.unlesbar.length ? el('p', { class: 'meldung', text: `Keine Rezeptkarte: ${s.unlesbar.join(', ')}` }) : null,
    ein && el('p', { class: 'meldung', text: 'Zeigt Dropbox dir einen Code? Dann füge ihn hier ein.' }), ein,
    knopf('Jetzt abgleichen', () => DB.gleicheAb()), 
    trennt ? el('div', { class: 'dbpaar' }, knopf('Behalten', () => { trennt = false; zeichneDropbox(); }), knopf('Trennen', () => { trennt = false; DB.trenne(); }, 'gross')) : el('button', { class: 'dbtrennen', klick: () => { trennt = true; zeichneDropbox(); } }, 'Verbindung trennen'),
    trennt ? el('p', { class: 'meldung', text: 'Deine Rezepte bleiben auf diesem Gerät und in der Dropbox.' }) : null].filter(Boolean));
  if (feld && $('dbCode')) $('dbCode').value = feld;
}
async function starteDropbox() {
  zeichneDropbox();
  const weg = await DB.rueckweg().catch(e => { console.error(e); return ''; });
  if (weg) { if (!['da', 'nein'].includes(weg)) codeZeigen = weg; geheZu('einst'); zeichneDropbox(); if (codeZeigen) oeffneDropbox(); else if (!START.fertig()) START.oeffne(); }
  if (weg !== 'da') DB.starte();
}
// Ganz oben nach unten ziehen: jetzt abgleichen
const ZUG_WEIT = 64;
let ziehe = null;
function zeigeZug(weit, art = '') {
  const z = $('dbZug'); z.hidden = false; z.className = 'dbzug ' + art; z.style.setProperty('--weit', Math.min(1.25, weit / ZUG_WEIT));
}
const zugWeg = () => { const z = $('dbZug'); z.classList.add('geht'); z.style.setProperty('--weit', 0); setTimeout(() => { if (!ziehe) z.hidden = true; }, 260); };
document.addEventListener('touchstart', e => {
  if (ziehe?.laeuft) return;
  ziehe = null;
  if (e.touches.length !== 1 || !DB.verbunden() || scrollY > 0 || !['rezepte', 'favoriten', 'ordner', 'kochen', 'kalender', 'auswertung'].includes(Z.tab) || !$('anzeige').hidden || fenster() || suchtGerade() || TAGE.rezept || !$('neu').hidden || !e.target.closest?.('main')) return;
  for (let n = e.target; n && n.id !== 'main'; n = n.parentElement) if (n.scrollTop > 0) return; // eigene Rollfläche
  ziehe = { x: e.touches[0].clientX, y: e.touches[0].clientY, weit: 0, zieht: false };
}, { passive: true });
document.addEventListener('touchmove', e => {
  const z = ziehe; if (!z || z.laeuft) return;
  const dx = e.touches[0].clientX - z.x, dy = e.touches[0].clientY - z.y;
  if (e.touches.length > 1 || TAGE.rezept || scrollY > 0) { ziehe = null; if (z.zieht) zugWeg(); return; }
  if (!z.zieht) { if (Math.hypot(dx, dy) < 10) return; if (dy < Math.abs(dx) * 1.5) { ziehe = null; return; } z.zieht = true; }
  z.weit = Math.max(0, dy - 10) * .5; zeigeZug(z.weit, z.weit >= ZUG_WEIT ? 'bereit' : '');
}, { passive: true });
for (const art of ['touchend', 'touchcancel']) document.addEventListener(art, async () => {
  const z = ziehe; if (!z || z.laeuft) return;
  if (!z.zieht || art === 'touchcancel' || z.weit < ZUG_WEIT) { ziehe = null; if (z.zieht) zugWeg(); return; }
  z.laeuft = true; zeigeZug(ZUG_WEIT, 'dreht');
  ORDNER.pruefe(true);
  const [gut] = await Promise.all([DB.gleicheAb(), new Promise(ok => setTimeout(ok, 600))]);
  const s = DB.stand(); zeigeZug(ZUG_WEIT, gut ? 'fertig' : 'schlecht');
  if (!gut || s.frage) { $$('span', $('dbToast'))[0].textContent = s.frage ? `In deiner Dropbox fehlen ${anzahl(s.frage)}. Sieh in den Einstellungen nach.` : s.text; $('dbToast').hidden = false; setTimeout(() => { $('dbToast').hidden = true; }, 4500); }
  setTimeout(() => { ziehe = null; zugWeg(); }, 700);
}, { passive: true });

/* ---------- Einrichtung (startklar.js) ---------- */
const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent);
const alsApp = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// In Safari auf dem iPhone kommt erst der Home-Bildschirm, eingerichtet wird danach in der App
START = startklar({ $, el, ikon, DB, merke, erinnere, oeffneFenster, zeigeDropbox: () => oeffneDropbox(), verbinde: verbindeDropbox, versteckt: () => iPhone && !alsApp });
skill({ $, el, oeffneFenster });
$('hilfeZeile').addEventListener('click', () => geheZu('hilfe'));

/* ---------- Rundgang und Hilfe ---------- */
const RUNDGANG = hilfe({ einrichten: () => !START.fertig() && !(iPhone && !alsApp), zeigeEinrichtung: () => { geheZu('einst'); START.oeffne(); }, el, ikon, FARBEN, bildVon, geheZu, menueOffen, merke, erinnere, balken: () => Z.balken, filter: () => filterZahl() > 0, zeige: r => zeige(r), schliesseRezept: () => { schliesse?.(); if (!$('anzeige').hidden) zurueck(false); },
  // am liebsten das erste, das gerade in der Liste steht
  rezept: () => auswahl()[0] || R[0] });

/* ---------- Start ---------- */
for (const h of $$('[data-installieren]')) h.hidden = !iPhone || alsApp;

lade().then(ergaenze).then(() => { WAHL.raeume(); return starteDropbox(); }).then(() => { if (!iPhone || alsApp) RUNDGANG.erstesMal(); }).catch(e => { console.error(e); zeichne(); melde('Der Speicher auf diesem Gerät ist nicht verfügbar.', true); });

if ('serviceWorker' in navigator && isSecureContext) {
  const hatteAlte = !!navigator.serviceWorker.controller;
  // Die neue Version meldet sich über die ganze Seite. Nicht beim Kochen, Suchen, Filtern oder Einlesen: dann wartet sie, bis das vorbei ist
  const stoert = () => liest || WAHL.an() || DB.laeuft() || RUNDGANG.laeuft() || UHREN.timer() || !$('anzeige').hidden || suchtGerade() || !!menue || !!TAGE.rezept || !!$$('dialog[open]:not(.seite)').length;
  let uhr = 0;
  const zeigeNeu = async () => {
    if (document.hidden || stoert() || !$('neu').hidden) return;
    clearInterval(uhr);
    const teile = n => n.replace(CACHE, '').split('-').map(Number);
    const [nr] = (await caches.keys()).filter(n => n.startsWith(CACHE)).map(teile).sort((x, y) => y[0] - x[0] || y[1] - x[1] || (y[2] || 0) - (x[2] || 0));
    $('neuNr').textContent = nr ? 'Version ' + nr.join('.') : '';
    $('neu').hidden = false; document.activeElement?.blur();
    for (const x of document.body.children) if (x !== $('neu')) x.inert = true;
    $('neuLos').focus({ preventScroll: true });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hatteAlte) return; clearInterval(uhr); uhr = setInterval(zeigeNeu, 1000); zeigeNeu(); });
  $('neuLos').addEventListener('click', () => location.reload());
  // Nach einer neuen Version sehen: beim Zurückholen der App und alle 30 Minuten, solange sie offen ist. Neu geladen wird erst beim Antippen
  let geprueft = Date.now();
  const pruefeVersion = () => {
    if (document.hidden || !navigator.onLine || Date.now() - geprueft < 60e3) return;
    geprueft = Date.now();
    navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); // ohne Netz beim nächsten Mal
  };
  document.addEventListener('visibilitychange', pruefeVersion);
  addEventListener('pageshow', pruefeVersion);
  setInterval(pruefeVersion, 30 * 60e3);
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready)
    .then(() => { $('stOffline').textContent = 'bereit'; })
    .catch(e => { console.error(e); $('stOffline').textContent = navigator.onLine ? 'hat nicht geklappt' : 'nicht bereit, einmal mit Internet öffnen'; });
} else $('stOffline').textContent = 'hier nicht möglich';
