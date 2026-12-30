// Abgleich mit der eigenen Dropbox. Die App sieht dort nur ihren eigenen Ordner und nutzt darin „Rezepte“, die Testversion „Test“:
//   *.pdf                       die Rezeptkarten, auch in Unterordnern
//   Sicherung/stand.json        Favoriten, Einkaufswagen, Zutaten, Kochkalender und wann ein Rezept dazukam, jeder Eintrag mit Zeitpunkt der letzten Änderung
//   Sicherung/Ältere Stände     ein Stand je Tag
//   Sicherung/Gelöscht          entfernte Karten, auch die aus dem Papierkorb der App
//   Sicherung/Geteilt           Kopien, zu denen es einen Link gibt
//   Sicherung/Mitlesen          je freigegebenem Ordner eine ZIP-Datei mit festem Link, sie wird bei jeder Änderung ersetzt
//   Sicherung/Doppelt           Karten, die auf zwei Geräten verschieden geändert wurden
const APP = 'sejwc4kq1y33qao'; // öffentliche Kennung der App, kein Passwort
const API = 'https://api.dropboxapi.com', DATEN = 'https://content.dropboxapi.com';
const TAG = 864e5, STAENDE = 30, VERGESSEN = 180 * TAG;
// So sind die Listen aufgebaut: reine Menge, Name zu Wert oder Name zu Name zu Wert
const ARTEN = { favoriten: 0, wagen: 0, haus: 1, packung: 1, ponname: 1, bausteine: 1, kochen: 1, korb: 2, kalender: 2, zeiten: 2, steckbriefe: 1, papierkorb: 1, ordner: 2, mitlesen: 1, dazu: 1 };

const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zufall = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const istObjekt = x => !!x && typeof x === 'object' && !Array.isArray(x);
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class Fehler extends Error { constructor(art, text) { super(text || art); this.art = art; } }

// Prüfsumme wie bei Dropbox: So lässt sich ohne Herunterladen vergleichen
export async function pruefsumme(inhalt) {
  const teile = [];
  for (let i = 0; i < inhalt.byteLength; i += 4194304) teile.push(new Uint8Array(await crypto.subtle.digest('SHA-256', inhalt.slice(i, i + 4194304))));
  const alle = new Uint8Array(teile.length * 32); teile.forEach((t, i) => alle.set(t, i * 32));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', alle))].map(x => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- Listen in einzelne Einträge zerlegen und wieder zusammensetzen ---------- */
function flach(liste, wert) {
  const m = new Map(), tiefe = ARTEN[liste], k = (...n) => JSON.stringify([liste, ...n]);
  if (tiefe === 0) { if (Array.isArray(wert)) for (const n of wert) m.set(k(n), true); }
  else if (istObjekt(wert)) for (const [n, w] of Object.entries(wert)) {
    if (tiefe === 1) m.set(k(n), w); else if (istObjekt(w)) for (const [i, x] of Object.entries(w)) m.set(k(n, i), x);
  }
  return m;
}
function baue(liste, log) {
  const tiefe = ARTEN[liste], menge = [], objekt = {};
  for (const [k, [w]] of Object.entries(log)) {
    const n = JSON.parse(k); if (n[0] !== liste || w === null) continue;
    if (tiefe === 0) menge.push(n[1]); else if (tiefe === 1) objekt[n[1]] = w; else (objekt[n[1]] ||= {})[n[2]] = w;
  }
  return tiefe === 0 ? menge : objekt;
}
const gueltig = (k, e) => {
  if (!Array.isArray(e) || e.length !== 2 || !Number.isFinite(e[1]) || e[0] === undefined) return false;
  try { const n = JSON.parse(k); return Array.isArray(n) && n.every(x => typeof x === 'string' && x !== '__proto__') && (!(n[0] in ARTEN) || n.length === Math.max(2, ARTEN[n[0]] + 1)); } catch { return false; }
};

// name: Vorsilbe im Speicher. ordner: Platz in der Dropbox. karten: { alle, namen, sichern, loeschen }. lies: PDF auswerten.
// geaendert(listen, karten): Neues von einem anderen Gerät. zeige(stand): Anzeige in den Einstellungen
// freigaben(): Ordner zum Mitlesen als [{ id, datei, marke, packe }], marke ändert sich mit dem Inhalt
// heim: Die App ist nach dem Umweg über Dropbox wieder da, ohne neu geladen zu werden
export function dropbox({ name, ordner: BASIS, karten, lies, geaendert, zeige, heim, freigaben = async () => [] }) {
  const SICHERUNG = BASIS + '/Sicherung', STAND = SICHERUNG + '/stand.json';
  const hole = (k, sonst) => { try { return JSON.parse(localStorage.getItem(`${name}.${k}`)) ?? sonst; } catch { return sonst; } };
  const lege = (k, v) => localStorage.setItem(`${name}.${k}`, JSON.stringify(v));
  const weg = k => localStorage.removeItem(`${name}.${k}`);
  // V: Verbindung und was zuletzt abgeglichen war. karten: Datei zu { rev, summe }
  let V = hole('dropbox', null), laeuft = false, nochmal = false, uhr = 0, offen = false, anzeige = { art: '', text: '' };
  if (V && V.ordner !== BASIS) V = { ...V, ordner: BASIS, karten: {}, weg: {}, standRev: null, frage: 0 }; // anderer Platz: alles neu vergleichen
  const verbunden = () => !!V?.dauer;
  const merkeV = () => { if (V) lege('dropbox', V); };
  const sage = (art, text) => { anzeige = { art, text }; zeige(stand()); };
  const stand = () => ({ verbunden: verbunden(), wartet: !!hole('dropboxStart', null), laeuft, art: anzeige.art, text: anzeige.text, zuletzt: V?.zuletzt || 0, frage: V?.frage || 0, unlesbar: Object.entries(V?.karten || {}).filter(([, k]) => k.unlesbar).map(([n]) => n) });

  /* ---------- Änderungen auf diesem Gerät ---------- */
  function stempel(liste, wert, zeit = Date.now()) {
    const log = hole('abgleich', {}), neu = flach(liste, wert); let anders = false;
    const setze = (k, w) => { log[k] = [w, Math.max(zeit, (log[k]?.[1] || 0) + 1)]; anders = true; };
    for (const [k, w] of neu) if (!log[k] || !gleich(log[k][0], w)) setze(k, w);
    for (const k of Object.keys(log)) if (log[k][0] !== null && !neu.has(k) && JSON.parse(k)[0] === liste) setze(k, null);
    if (anders) lege('abgleich', log);
    return anders;
  }
  // Was schon da war, bevor es den Abgleich gab, gilt als sehr alt: Neueres aus der Dropbox geht vor
  { const erst = localStorage.getItem(`${name}.abgleich`) === null; for (const l of Object.keys(ARTEN)) {
    const w = hole(l, null); if (w !== null) { stempel(l, w, erst ? 1 : Date.now()); continue; }
    // Kam die Liste schon von einem anderen Gerät, als diese App sie noch nicht kannte, liegt sie nur im Abgleich. Ohne das gälte sie als gelöscht
    const da = baue(l, hole('abgleich', {})); if (Object.keys(da).length) lege(l, da);
  }
  if (erst) lege('abgleich', hole('abgleich', {})); }

  /* ---------- Anfragen ---------- */
  async function anfrage(url, wahl) {
    let a; try { a = await fetch(url, { ...wahl, cache: 'no-store', credentials: 'omit' }); } catch { throw new Fehler('netz'); }
    return a;
  }
  async function schluessel(felder) {
    const a = await anfrage(API + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ ...felder, client_id: APP }) });
    const d = await a.json().catch(() => ({}));
    if (a.ok && d.access_token) return d;
    if (a.status === 429 || a.status >= 500) throw new Fehler('besetzt');
    throw new Fehler('abgemeldet', d.error_description || d.error);
  }
  async function zugang() {
    if (!V.zugang || Date.now() > V.bis) { const v = V, d = await schluessel({ grant_type: 'refresh_token', refresh_token: v.dauer }); if (V !== v) throw new Fehler('getrennt'); V.zugang = d.access_token; V.bis = Date.now() + (d.expires_in - 120) * 1000; merkeV(); }
    return V.zugang;
  }
  // JSON im Kopf einer Anfrage darf nur einfache Zeichen enthalten
  const kopf = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  async function ruf(weg, was, inhalt, versuch = 0) {
    if (!V) throw new Fehler('getrennt');
    const v = V, laden = weg === 'files/download' || weg === 'sharing/get_shared_link_file', daten = laden || inhalt !== undefined, h = { Authorization: 'Bearer ' + await zugang() };
    if (daten) h['Dropbox-API-Arg'] = kopf(was);
    if (!laden) h['Content-Type'] = daten ? 'application/octet-stream' : 'application/json';
    const a = await anfrage(`${daten ? DATEN : API}/2/${weg}`, { method: 'POST', headers: h, body: laden ? undefined : daten ? inhalt : JSON.stringify(was) });
    if (a.ok) { let d; try { d = laden ? await a.arrayBuffer() : await a.json(); } catch { throw new Fehler('netz'); } if (V !== v) throw new Fehler('getrennt'); return d; }
    if (V !== v) throw new Fehler('getrennt');
    // Die Erlaubnis dafür fehlt: Neu anmelden allein hilft nicht
    if (a.status === 401 && /missing_scope/.test(await a.clone().text().catch(() => ''))) throw new Fehler('rechte');
    if (a.status === 401 && versuch < 1) { V.zugang = ''; return ruf(weg, was, inhalt, versuch + 1); }
    if (a.status === 401) throw new Fehler('abgemeldet');
    if ((a.status === 429 || a.status >= 500) && versuch < 4) { await new Promise(ok => setTimeout(ok, Math.min(30, Number(a.headers.get('Retry-After')) || 2 ** versuch) * 1000)); if (V !== v) throw new Fehler('getrennt'); return ruf(weg, was, inhalt, versuch + 1); }
    if (a.status === 429 || a.status >= 500) throw new Fehler('besetzt');
    const text = (await a.json().catch(() => null))?.error_summary || `Fehler ${a.status}`;
    throw new Fehler(/conflict/.test(text) ? 'zugleich' : /not_found/.test(text) ? 'fehlt' : /insufficient_space/.test(text) ? 'voll' : a.status === 403 || /missing_scope/.test(text) ? 'rechte' : 'sonst', text);
  }

  /* ---------- Was liegt in der Dropbox? ---------- */
  async function liste() {
    const da = new Map(); let stand = null, a;
    try { a = await ruf('files/list_folder', { path: BASIS, recursive: true, limit: 2000 }); } catch (e) { if (e.art !== 'fehlt') throw e; return { da, stand }; } // noch leer
    for (;;) {
      for (const e of a.entries) {
        if (e['.tag'] !== 'file') continue;
        const pfad = e.path_display || e.path_lower;
        if (e.path_lower === STAND.toLowerCase()) stand = e.rev;
        if (e.path_lower.startsWith(SICHERUNG.toLowerCase() + '/') || !/\.pdf$/i.test(e.name) || e.name.startsWith('.')) continue;
        const datei = e.name.normalize('NFC'), alt = da.get(datei);
        // Gleicher Name in zwei Ordnern: der kürzere Weg gilt, auf allen Geräten gleich
        if (!alt || pfad.length < alt.pfad.length || (pfad.length === alt.pfad.length && pfad < alt.pfad)) da.set(datei, { rev: e.rev, summe: e.content_hash, pfad, zeit: Date.parse(e.server_modified) || 0 });
      }
      if (!a.has_more) return { da, stand };
      a = await ruf('files/list_folder/continue', { cursor: a.cursor });
    }
  }

  /* ---------- Favoriten, Einkaufswagen und Zutaten ---------- */
  async function gleicheStand(rev) {
    for (let versuch = 0; ; versuch++) {
      let fern = null;
      if (rev && (rev !== V.standRev || offen)) {
        try { fern = JSON.parse(new TextDecoder().decode(await ruf('files/download', { path: STAND }))); } catch (e) { if (e instanceof Fehler && e.art !== 'fehlt') throw e; if (!(e instanceof Fehler)) throw new Fehler('sonst', 'stand.json ist beschädigt'); }
        if (fern && (fern.v !== 1 || !istObjekt(fern.stand))) throw new Fehler('neuer');
      }
      if (rev && rev === V.standRev && !offen) return;
      offen = false; // was ab hier geändert wird, kommt beim nächsten Mal dran
      const log = hole('abgleich', {}), listen = new Set(), alt = fern?.stand || {};
      for (const [k, e] of Object.entries(alt)) {
        const m = log[k]; if (!gueltig(k, e)) continue;
        if (!m || e[1] > m[1] || (e[1] === m[1] && JSON.stringify(e[0]) > JSON.stringify(m[0]))) { if (!gleich(m?.[0] ?? null, e[0])) listen.add(JSON.parse(k)[0]); log[k] = e; }
      }
      for (const [k, e] of Object.entries(log)) if (e[0] === null && e[1] < Date.now() - VERGESSEN) delete log[k];
      lege('abgleich', log);
      for (const l of listen) if (l in ARTEN) lege(l, baue(l, log));
      if (listen.size) geaendert(listen, false);
      const ordne = o => JSON.stringify(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
      if (rev && fern && ordne(log) === ordne(alt)) { V.standRev = rev; merkeV(); return; }
      try {
        if (rev) await hebeAuf();
        const neu = await ruf('files/upload', { path: STAND, mode: rev ? { '.tag': 'update', update: rev } : 'add', autorename: false, mute: true }, new TextEncoder().encode(JSON.stringify({ v: 1, stand: log })));
        V.standRev = neu.rev; merkeV(); return;
      } catch (e) {
        offen = true;
        if (e.art !== 'zugleich' || versuch > 3) throw e;
        // Ein anderes Gerät war schneller: dessen Stand holen und nochmal
        try { rev = (await ruf('files/get_metadata', { path: STAND })).rev; } catch (x) { if (x.art !== 'fehlt') throw x; rev = null; }
      }
    }
  }
  // Einmal am Tag den bisherigen Stand aufheben, die letzten 30 bleiben
  async function hebeAuf() {
    const d = new Date(), tag = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'), ordner = SICHERUNG + '/Ältere Stände';
    if (V.aufgehoben === tag) return;
    try { await ruf('files/copy_v2', { from_path: STAND, to_path: `${ordner}/${tag}.json`, autorename: false }); } catch (e) { if (e.art !== 'zugleich') throw e; }
    V.aufgehoben = tag; merkeV();
    try {
      const a = await ruf('files/list_folder', { path: ordner }), alte = a.entries.filter(e => /^\d{4}-\d\d-\d\d\.json$/.test(e.name)).sort((x, y) => x.name < y.name ? 1 : -1).slice(STAENDE);
      for (const e of alte) await ruf('files/delete_v2', { path: e.path_lower });
    } catch (e) { if (['netz', 'abgemeldet', 'getrennt'].includes(e.art)) throw e; }
  }

  /* ---------- Rezeptkarten ---------- */
  async function gleicheKarten(da) {
    const K = V.karten ||= {}, W = V.weg ||= {}, hier = new Set((await karten.namen()).map(String));
    const v = V, weiter = () => { if (V !== v) throw new Fehler('getrennt'); };
    // Nichts Neues auf beiden Seiten: fertig
    const ruhig = !V.kartenOffen && !V.frage && !Object.keys(W).length && !Object.keys(V.leere || {}).length && da.size === Object.keys(K).length && [...da].every(([n, f]) => K[n]?.summe === f.summe && (hier.has(n) || K[n].unlesbar)) && [...hier].every(n => K[n]);
    if (ruhig) return;
    V.kartenOffen = false;
    const lokal = new Map();
    for (const k of await karten.alle()) { lokal.set(k.datei, k.summe || await pruefsumme(k.inhalt)); }
    weiter();
    const hoch = [], runter = [], fort = [];
    // Auf diesem Gerät entfernt (Ordner neu eingelesen): in der Dropbox beiseitelegen
    for (const n of Object.keys(W)) {
      const f = da.get(n);
      if (!lokal.has(n) && f && f.summe === K[n]?.summe) { await lege_beiseite(f.pfad, 'Gelöscht', n); da.delete(n); delete K[n]; }
      delete W[n]; weiter(); merkeV();
    }
    for (const n of new Set([...lokal.keys(), ...da.keys()])) {
      const l = lokal.get(n), f = da.get(n), s = K[n];
      if (l && f) {
        if (l === f.summe) K[n] = { rev: f.rev, summe: f.summe };
        else if (s?.unlesbar === undefined && s?.summe === l) runter.push(n);
        else if (s?.unlesbar && s.summe === f.summe) continue;
        else if (s && s.summe === f.summe) hoch.push(n);
        else runter.push(n), f.doppelt = true;
      } else if (f) { if (!(s?.unlesbar && s.summe === f.summe)) runter.push(n); }
      else if (s && s.summe === l) fort.push(n);
      else hoch.push(n);
    }
    for (const n of Object.keys(K)) if (!lokal.has(n) && !da.has(n)) delete K[n];
    // In der App gelöscht, auf diesem oder einem anderen Gerät: ohne Frage in den Papierkorb
    const korb = hole('papierkorb', {}), imKorb = fort.filter(n => korb[lokal.get(n)] || Object.values(korb).some(e => e?.d === n));
    for (const n of imKorb) fort.splice(fort.indexOf(n), 1);
    // Fehlen auf einmal viele Karten in der Dropbox, erst fragen
    if (fort.length && (fort.length > 3 && fort.length > lokal.size / 5 || fort.length > 1 && fort.length === lokal.size)) {
      if (V.antwort === 'hoch') hoch.push(...fort.splice(0));
      else if (V.antwort !== 'weg') { V.frage = fort.length; fort.length = 0; }
    } else V.frage = 0;
    if (V.antwort) { V.frage = 0; delete V.antwort; }
    merkeV();
    let neues = false, fehler = null; const anzahl = hoch.length + runter.length; let i = 0;
    const zaehle = () => { i++; if (anzahl > 1) sage('laeuft', `Gleiche ${i} von ${anzahl} ab …`); };
    try {
      for (const n of imKorb) { await karten.weglegen(n, lokal.get(n)); delete K[n]; neues = true; }
      for (const n of fort) { await karten.loeschen(n); delete K[n]; neues = true; }
      // Herunterladen in kleinen Gruppen, auswerten nacheinander
      for (let a = 0; a < runter.length; a += 4) {
        const teil = runter.slice(a, a + 4), inhalte = await Promise.all(teil.map(n => ruf('files/download', { path: da.get(n).pfad }).catch(e => { if (e.art === 'fehlt') return null; throw e; })));
        for (const [j, n] of teil.entries()) {
          zaehle(); const inhalt = inhalte[j], f = da.get(n); if (!inhalt) { V.kartenOffen = true; continue; }
          const alt = await karten.eine(n);
          // Inzwischen hier neu eingelesen: beim nächsten Mal vergleichen
          if (alt && lokal.get(n) !== (alt.summe || await pruefsumme(alt.inhalt))) { nochmal = V.kartenOffen = true; continue; }
          if (alt && f.doppelt) await ruf('files/upload', { path: `${SICHERUNG}/Doppelt/${n}`, mode: 'add', autorename: true, mute: true }, alt.inhalt);
          const summe = await pruefsumme(inhalt); let gelesen;
          try { gelesen = await lies(inhalt); } catch (e) { console.error(n, e); K[n] = { rev: f.rev, summe, unlesbar: true }; merkeV(); continue; }
          weiter();
          await karten.sichern({ datei: n, inhalt, ...gelesen, ordner: alt?.ordner ?? false, summe, dazu: alt ? alt.dazu : f.zeit });
          K[n] = { rev: f.rev, summe }; merkeV(); neues = true;
        }
      }
      for (const n of hoch) {
        zaehle(); const k = await karten.eine(n), f = da.get(n); if (!k) continue;
        try {
          const a = await ruf('files/upload', { path: f?.pfad || `${BASIS}/${n}`, mode: f ? { '.tag': 'update', update: f.rev } : 'add', autorename: false, mute: true }, k.inhalt);
          weiter(); K[n] = { rev: a.rev, summe: a.content_hash }; merkeV();
        } catch (e) { if (['netz', 'abgemeldet', 'getrennt', 'voll', 'besetzt', 'rechte'].includes(e.art)) throw e; if (e.art === 'zugleich') nochmal = true; else fehler = new Fehler('sonst', `„${n}“ ließ sich nicht sichern`); V.kartenOffen = true; }
      }
    } catch (e) { if (V === v) V.kartenOffen = true; throw e; } finally { if (V === v) merkeV(); if (neues) geaendert(new Set(), true); }
    if (fehler) throw fehler;
    await leereGeloeschte();
  }
  // Was unter „Gelöscht“ liegt, nach Prüfsumme
  async function geloeschte() {
    const l = []; let a;
    try { a = await ruf('files/list_folder', { path: SICHERUNG + '/Gelöscht' }); } catch (e) { if (e.art !== 'fehlt') throw e; return l; }
    for (;;) { l.push(...a.entries.filter(e => e['.tag'] === 'file')); if (!a.has_more) return l; a = await ruf('files/list_folder/continue', { cursor: a.cursor }); }
  }
  // Endgültig gelöscht oder wiederhergestellt: Die Kopie unter „Gelöscht“ wird nicht mehr gebraucht
  async function leereGeloeschte() {
    const weg = Object.keys(V.leere || {}); if (!weg.length) return;
    const v = V, korb = hole('papierkorb', {});
    for (const e of await geloeschte()) if (weg.includes(e.content_hash) && !korb[e.content_hash]) { try { await ruf('files/delete_v2', { path: e.path_lower }); } catch (x) { if (x.art !== 'fehlt') throw x; } }
    if (V === v) { for (const s of weg) delete V.leere[s]; merkeV(); }
  }
  /* ---------- Ordner zum Mitlesen ---------- */
  const mitPfad = (id, datei) => `${SICHERUNG}/Mitlesen/${id}/${datei}`;
  // Der Link hängt an der Datei: Sie wird nur ersetzt, nie verschoben oder gelöscht, solange der Ordner freigegeben ist
  async function legeOrdner({ id, datei, marke, packe }) {
    const path = mitPfad(id, datei), inhalt = await packe(), v = V; let da = null;
    try { da = (await ruf('files/get_metadata', { path })).content_hash; } catch (e) { if (e.art !== 'fehlt') throw e; }
    if (da !== await pruefsumme(inhalt)) await ruf('files/upload', { path, mode: 'overwrite', autorename: false, mute: true }, inhalt);
    if (V === v) { (V.mitlesen ||= {})[id] = marke; merkeV(); }
    return path;
  }
  async function gleicheOrdner() {
    for (const [path, { id, url }] of Object.entries(V.mitWeg || {})) {
      try { await ruf('sharing/revoke_shared_link', { url }); } catch (e) { if (['netz', 'getrennt', 'abgemeldet', 'besetzt'].includes(e.art)) throw e; }
      try { await ruf('files/delete_v2', { path }); } catch (e) { if (e.art !== 'fehlt') throw e; }
      delete V.mitWeg[path]; delete V.mitlesen?.[id]; merkeV();
    }
    for (const f of await freigaben()) if (V.mitlesen?.[f.id] !== f.marke) {
      // Fehlt nur dafür die Erlaubnis, bleibt der übrige Abgleich davon unberührt
      try { await legeOrdner(f); } catch (e) { if (e.art !== 'rechte' && e.art !== 'sonst') throw e; console.warn(e); }
    }
  }
  async function linkZu(path) {
    try { return (await ruf('sharing/create_shared_link_with_settings', { path, settings: { audience: 'public', access: 'viewer', allow_download: true } })).url; } catch (e) { if (!/shared_link_already_exists/.test(e.message)) throw e; }
    const [da] = (await ruf('sharing/list_shared_links', { path, direct_only: true })).links; if (!da) throw new Fehler('sonst', 'Der Link fehlt');
    return da.url;
  }
  async function lege_beiseite(pfad, ordner, n) {
    try { await ruf('files/move_v2', { from_path: pfad, to_path: `${SICHERUNG}/${ordner}/${n}`, autorename: true }); } catch (e) { if (e.art !== 'fehlt') throw e; }
  }

  /* ---------- Ablauf ---------- */
  const TEXT = { netz: 'Kein Internet. Wird später nachgeholt.', besetzt: 'Dropbox ist gerade beschäftigt. Wird später nachgeholt.', voll: 'Deine Dropbox ist voll.', abgemeldet: 'Die Verbindung ist abgelaufen. Bitte neu verbinden.', rechte: 'Dropbox erlaubt den Zugriff nicht. Prüfe die Haken unter „Permissions“ und verbinde neu.', neuer: 'Dieses Gerät hat eine ältere Version der App. Bitte neu laden.' };
  async function gleicheAb() {
    clearTimeout(uhr); uhr = 0;
    if (!verbunden()) return false;
    if (laeuft) { nochmal = true; return laeuft; }
    const v = V;
    return laeuft = (async () => {
      let gut = false;
      try {
        sage('laeuft', 'Gleiche ab …');
        for (let i = 0; i === 0 || (nochmal && i < 5); i++) { nochmal = false; const { da, stand: rev } = await liste(); await gleicheStand(rev); await gleicheKarten(da); await gleicheOrdner(); }
        V.zuletzt = Date.now(); merkeV(); gut = true; anzeige = { art: '', text: '' };
      } catch (e) {
        if (e.art !== 'netz' && e.art !== 'getrennt') console.error(e);
        anzeige = e.art === 'getrennt' ? { art: '', text: '' } : { art: e.art === 'netz' ? 'netz' : 'fehler', text: TEXT[e.art] || 'Das hat nicht geklappt: ' + e.message };
        if (e.art === 'abgemeldet' && V === v) { V = null; weg('dropbox'); }
        else if (V === v) offen = true;
      }
      laeuft = false; zeige(stand());
      return gut;
    })();
  }
  const plane = (ms = 2000) => { if (!verbunden()) return; clearTimeout(uhr); uhr = setTimeout(gleicheAb, ms); };

  /* ---------- Verbinden ---------- */
  const hierher = location.origin + location.pathname.replace(/index\.html$/, '');
  async function verbinde() {
    const geheim = zufall(48), start = { geheim, zustand: zufall(12), zeit: Date.now(), laenge: 0 };
    const probe = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(geheim)));
    // Ein Hilfseintrag im Verlauf, den Dropbox gleich ersetzt: So ist bekannt, wie weit es nachher zurückgeht
    history.pushState({ dropbox: 1 }, ''); start.laenge = history.length;
    lege('dropboxStart', start); zeige(stand());
    location.replace('https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({ client_id: APP, response_type: 'code', code_challenge: probe, code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: hierher, state: start.zustand, locale: 'de' }));
  }
  async function loeseEin(code) {
    const start = hole('dropboxStart', null); if (!start || !code) return false;
    sage('laeuft', 'Verbinde …');
    try {
      const d = await schluessel({ grant_type: 'authorization_code', code: code.trim(), code_verifier: start.geheim, redirect_uri: hierher });
      if (!d.refresh_token) throw new Fehler('sonst', 'Keine dauerhafte Erlaubnis');
      V = { dauer: d.refresh_token, zugang: d.access_token, bis: Date.now() + (d.expires_in - 120) * 1000, ordner: BASIS, karten: {}, weg: {} };
      weg('dropboxStart'); merkeV(); offen = true; navigator.storage?.persist?.().catch(() => {});
      gleicheAb(); return true;
    } catch (e) { console.error(e); if (e.art !== 'netz') weg('dropboxStart'); sage('fehler', e.art === 'netz' ? 'Kein Internet. Bitte nochmal verbinden.' : 'Das Verbinden hat nicht geklappt. Bitte nochmal versuchen.'); return false; }
  }
  /* Dropbox darf nicht im Verlauf bleiben, sonst führt Wischen vom Rand dorthin zurück. Darum merkt sich die Seite, auf der
     Dropbox ankommt, nur die Antwort und geht zurück an den Anfang. Dort wird eingelöst und alles dahinter abgeschnitten */
  let unterwegs = null;
  {
    const p = new URLSearchParams(location.search), start = hole('dropboxStart', null);
    if (start && p.get('state') === start.zustand && (p.has('code') || p.has('error'))) {
      history.replaceState(null, '', location.pathname);
      lege('dropboxAntwort', { code: p.get('code') || '' });
      const weit = history.length - start.laenge + 1;
      if (start.laenge && weit > 0 && weit < 45) { unterwegs = new Promise(ok => setTimeout(ok, 2500)); history.go(-weit); } // klappt es nicht, geht es nach der Pause hier weiter
    }
  }
  // Ein neuer Eintrag löscht alles, was im Verlauf danach kam. Er zeigt selbst nur auf dieselbe Seite
  const schneideAb = () => { if (history.length > 1) { history.pushState({ dropbox: 1 }, ''); history.back(); } };
  addEventListener('popstate', e => { if (e.state?.dropbox) history.back(); });
  addEventListener('pageshow', e => { if (e.persisted && hole('dropboxStart', null)) heim(); });
  // Antwort: '' nichts, 'da' eingelöst, 'nein' abgelehnt, sonst der Code für die App auf dem Home-Bildschirm
  async function rueckweg() {
    if (unterwegs) { await unterwegs; unterwegs = null; }
    const antwort = hole('dropboxAntwort', null), start = hole('dropboxStart', null); weg('dropboxAntwort');
    if (start && antwort) {
      schneideAb();
      if (antwort.code) { await loeseEin(antwort.code); return 'da'; }
      weg('dropboxStart'); sage('', verbunden() ? '' : 'Nicht verbunden.'); return 'nein';
    }
    const p = new URLSearchParams(location.search), code = p.get('code');
    if (code || p.has('error')) { history.replaceState(null, '', location.pathname); return code || ''; }
    if (start) { schneideAb(); if (Date.now() - start.zeit > 36e5) weg('dropboxStart'); }
    return '';
  }
  async function trenne() {
    const alt = V; V = null; weg('dropbox'); weg('dropboxStart'); clearTimeout(uhr); sage('', '');
    if (alt?.zugang) anfrage(API + '/2/auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + alt.zugang } }).catch(() => {});
  }

  // Beim Zurückholen, mit neuem Netz und alle fünf Minuten nach Neuem sehen. Beim Verlassen Offenes sofort sichern
  let gesehen = 0;
  const sieh = () => { if (document.hidden || !verbunden() || Date.now() - gesehen < 2e4) return; gesehen = Date.now(); gleicheAb(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (uhr) gleicheAb(); } else sieh(); });
  addEventListener('pageshow', sieh);
  addEventListener('online', () => { gesehen = 0; sieh(); });
  setInterval(sieh, 5 * 60e3);

  return {
    stand, verbunden, laeuft: () => !!laeuft, verbinde, loeseEin, rueckweg, trenne, gleicheAb,
    starte: () => { gesehen = Date.now(); offen = true; return gleicheAb(); },
    // eine Liste wurde auf diesem Gerät geändert
    liste: (l, wert, zeit) => { if (l in ARTEN && stempel(l, wert, zeit)) { offen = true; plane(); } },
    // Karten wurden eingelesen, "fort" sind die dabei entfernten
    karten: fort => { if (!V) return; for (const n of fort) if (V.karten?.[n]) (V.weg ||= {})[n] = true; V.kartenOffen = true; merkeV(); plane(300); },
    antworte: a => { if (!V) return; V.antwort = a; V.kartenOffen = true; merkeV(); gleicheAb(); },
    // Papierkorb: diese Kopien aufräumen, eine davon holen
    leere: summen => { if (!V) return; for (const s of summen) (V.leere ||= {})[s] = true; merkeV(); plane(300); },
    async holeGeloescht(s) { const e = (await geloeschte()).find(x => x.content_hash === s); return e ? ruf('files/download', { path: e.path_lower }) : null; },
    // Legt eine Kopie in die Dropbox und ergibt den Link dazu. Gleicher Inhalt, gleicher Link
    async teile(datei, inhalt) {
      const path = `${SICHERUNG}/Geteilt/${(await pruefsumme(inhalt)).slice(0, 12)}/${datei}`;
      await ruf('files/upload', { path, mode: 'overwrite', autorename: false, mute: true }, inhalt);
      return linkZu(path);
    },
    // Ordner zum Mitlesen: einmal freigeben, danach hält der Abgleich ihn aktuell. Beenden geht auch ohne Netz, dann wird es nachgeholt
    async gibFrei(f) { const p = mitPfad(f.id, f.datei); if (V.mitWeg?.[p]) { delete V.mitWeg[p]; merkeV(); } return linkZu(await legeOrdner(f)); },
    beende: (id, url, datei) => { if (!V) return; (V.mitWeg ||= {})[mitPfad(id, datei)] = { id, url }; merkeV(); plane(300); },
    // Hat sich hinter einem fremden Link etwas geändert?
    linkStand: url => ruf('sharing/get_shared_link_metadata', { url }).then(a => a.rev),
    anstoss: () => plane(),
    ladeGeteiltes: url => ruf('sharing/get_shared_link_file', { url }),
    brichAb: () => { weg('dropboxStart'); sage('', ''); },
  };
}
