/* Rezepte auswählen, teilen, löschen, Papierkorb und Rezepte aus einem Link.
   Gelöschte Karten liegen auf dem Gerät in einem eigenen Speicher (KORB). Die Liste dazu (papierkorb) geht über die Dropbox auf alle Geräte:
   { Prüfsumme der PDF: { d: Dateiname, n: Rezeptname, z: Zeitpunkt } } */
import { pruefsumme } from './dropbox.js';
import { packe, ladeLink } from './teilen.js';

const MONATE = 3; // so lange bleibt etwas im Papierkorb
const abgelaufen = z => { const d = new Date(z); d.setMonth(d.getMonth() + MONATE); return d <= new Date(); };

export function auswahl({ $, $$, el, ikon, NAME, DB, KARTEN, rezepte, sichtbar, bild, modell, lies, merke, erinnere, anzahl, kachelListe, oeffneFenster, offenesRezept, schliesseRezept, wartePdf, lade, sage, zuEinstellungen, stupse, inOrdner, glatt, neu: zeichneListe }) {
  /* ---------- Papierkorb: Speicher ---------- */
  const db = new Promise((ok, nein) => {
    const r = indexedDB.open(NAME + '-papierkorb', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('karten', { keyPath: 'summe' });
    r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
  });
  db.catch(e => console.error(e));
  const korb = async (art, tu) => { const d = await db; return new Promise((ok, nein) => { const t = d.transaction('karten', art), r = tu(t.objectStore('karten')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => nein(t.error); }); };
  const inhalt = () => { const l = erinnere('papierkorb', {}); return Object.entries(l).filter(([, e]) => e && typeof e.d === 'string' && Number.isFinite(e.z)).map(([summe, e]) => ({ summe, datei: e.d, name: typeof e.n === 'string' && e.n || e.d.replace(/\.pdf$/i, ''), zeit: e.z })).sort((a, b) => b.zeit - a.zeit || a.name.localeCompare(b.name, 'de')); };
  const nimm = summen => { const l = erinnere('papierkorb', {}); for (const s of summen) delete l[s]; merke('papierkorb', l); };

  /* ---------- Löschen ---------- */
  // Erst in den Papierkorb, und nur was dort sicher liegt, verschwindet aus der Liste
  async function loesche(dateien) {
    await wartePdf();
    const neu = {}, weg = [];
    for (const datei of dateien) {
      const k = await KARTEN.eine(datei); if (!k) continue;
      const summe = await pruefsumme(k.inhalt);
      await korb('readwrite', s => s.put({ ...k, summe })); neu[summe] = { d: datei, n: modell(k).name, z: Date.now() }; weg.push(datei);
    }
    merke('papierkorb', { ...erinnere('papierkorb', {}), ...neu });
    const da = erinnere('papierkorb', {}); if (Object.keys(neu).some(s => !da[s])) throw new Error('Papierkorb voll');
    for (const datei of weg) await KARTEN.loeschen(datei);
    DB.karten(weg); await lade();
    return weg.length;
  }
  // Auf einem anderen Gerät gelöscht: Die Karte von hier bleibt für den Papierkorb erhalten
  async function weglegen(datei, summe) {
    const k = await KARTEN.eine(datei); if (k) await korb('readwrite', s => s.put({ ...k, summe }));
    await KARTEN.loeschen(datei);
  }
  const frei = (datei, belegt) => { let n = datei; for (let i = 2; belegt.has(n); i++) n = datei.replace(/\.pdf$/i, '') + ` (${i}).pdf`; return n; };
  async function stelleHer({ summe, datei }) {
    let k = await korb('readonly', s => s.get(summe));
    if (!k) {
      const b = DB.verbunden() ? await DB.holeGeloescht(summe) : null;
      if (!b) throw Object.assign(new Error('Diese Karte liegt nur auf dem Gerät, auf dem du sie gelöscht hast.'), { klar: true });
      k = { inhalt: b, ...await lies(b), ordner: false };
    }
    const da = new Map((await KARTEN.alle()).map(x => [x.datei, x])), alt = da.get(datei);
    // Dieselbe Karte ist inzwischen wieder da: nichts doppelt anlegen
    if (!alt || await pruefsumme(alt.inhalt) !== summe) await KARTEN.sichern({ ...k, summe, datei: frei(datei, da) });
    nimm([summe]); await korb('readwrite', s => s.delete(summe));
    DB.leere([summe]); DB.karten([]); await lade();
  }
  async function endgueltig(summen) {
    nimm(summen); for (const n of summen) await korb('readwrite', s => s.delete(n));
    DB.leere(summen);
  }
  // Nach drei Monaten leert sich der Papierkorb. Was ein anderes Gerät herausgenommen hat, verschwindet auch hier
  async function raeume() {
    const alt = inhalt().filter(e => abgelaufen(e.zeit)).map(e => e.summe); if (alt.length) await endgueltig(alt);
    const namen = await korb('readonly', s => s.getAllKeys()), da = erinnere('papierkorb', {});
    for (const s of namen) if (!da[s]) await korb('readwrite', x => x.delete(s));
    zeichneKorb();
  }

  /* ---------- Papierkorb: Anzeige ---------- */
  const wann = z => { const t = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = Math.round((t(new Date()) - t(new Date(z))) / 864e5); return n <= 0 ? 'Heute gelöscht' : n === 1 ? 'Gestern gelöscht' : `Am ${new Date(z).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} gelöscht`; };
  let arbeitet = false;
  const tu = async (was, sonst) => { if (arbeitet) return; arbeitet = true; $('dPapier').inert = true; try { await was(); } catch (e) { console.error(e); $('pText').textContent = e.klar ? e.message : sonst; } finally { arbeitet = false; $('dPapier').inert = false; zeichneKorb(); } };
  function zeichneKorb() {
    const l = inhalt(); $('pZahl').textContent = l.length || '';
    if (!$('dPapier').open) return;
    $('pAnzahl').textContent = l.length ? anzahl(l.length) : ''; $('pLeeren').hidden = !l.length; $('pListe').hidden = !l.length; $('pNichts').hidden = !!l.length;
    $('pListe').replaceChildren(...l.map(e => el('div', { class: 'p-z' }, el('div', {}, el('b', { text: e.name }), el('small', { text: wann(e.zeit) })),
      el('button', { class: 'gr', 'aria-label': `${e.name} wiederherstellen`, klick: () => tu(async () => { $('pText').textContent = ''; await stelleHer(e); $('pText').textContent = `„${e.name}“ ist wieder da.`; }, 'Das Wiederherstellen hat nicht geklappt.') }, ikon('rueck')),
      el('button', { class: 'rot', 'aria-label': `${e.name} endgültig löschen`, klick: async () => { if (await frage('Endgültig löschen?', `„${e.name}“ kannst du danach nicht mehr wiederherstellen.`, 'Endgültig löschen')) tu(() => { $('pText').textContent = ''; return endgueltig([e.summe]); }, 'Das Löschen hat nicht geklappt.'); } }, ikon('muell')))));
  }
  $('papier').addEventListener('click', () => { $('pText').textContent = ''; oeffneFenster($('dPapier')); zeichneKorb(); raeume().catch(e => console.error(e)); });
  $('pLeeren').addEventListener('click', async () => {
    const l = inhalt(); if (l.length && await frage('Papierkorb leeren?', `${anzahl(l.length)} ${l.length === 1 ? 'wird' : 'werden'} endgültig gelöscht.`, 'Endgültig löschen')) tu(() => { $('pText').textContent = ''; return endgueltig(l.map(e => e.summe)); }, 'Das Löschen hat nicht geklappt.');
  });

  /* ---------- Nachfrage ---------- */
  let antwort = null;
  function frage(titel, text, ja, auch = '') {
    antwort?.(false); $('tFrage').textContent = titel; $('fText').textContent = text; $('fJa').textContent = ja; $('fAuch').textContent = auch; $('fAuch').hidden = !auch;
    if (!$('dFrage').open) $('dFrage').showModal();
    return new Promise(ok => { antwort = ok; });
  }
  const antworte = w => { const a = antwort; antwort = null; if ($('dFrage').open) $('dFrage').close(); a?.(w); };
  $('fJa').addEventListener('click', () => antworte(true)); $('fNein').addEventListener('click', () => antworte(false)); $('fAuch').addEventListener('click', () => antworte('auch'));
  $('dFrage').addEventListener('close', () => antworte(false));
  const frageLoeschen = l => frage(l.length === 1 ? 'Rezept löschen?' : `${l.length} Rezepte löschen?`, l.length === 1 ? `Du kannst „${l[0].name}“ im Papierkorb wiederherstellen.` : 'Du kannst sie im Papierkorb wiederherstellen.', 'Löschen');
  async function loescheMitFrage(l, vorher) {
    if (!l.length || !await frageLoeschen(l)) return;
    vorher?.();
    try { const n = await loesche(l.map(r => r.k.datei)); sage(`${anzahl(n)} im Papierkorb.`); } catch (e) { console.error(e); sage('Das Löschen hat nicht geklappt.'); await lade(); }
  }
  $('muell').addEventListener('click', () => { const r = offenesRezept(); if (r) loescheMitFrage([r], schliesseRezept); });

  /* ---------- Auswählen ---------- */
  // Gewöhnlich in „Rezepte“. Mit einem Auftrag (starte) auch, um einen Ordner zu füllen, oder im Ordner von Freunden:
  // { liste, rezepte, sichtbar, kopf, alle, zu, an: Elemente, titel, vorher: schon gewählte Dateien, knopf(n, Set): { text, aus }, fertig(gewählte), raus() }
  let an = false; const gewaehlt = new Set(), REZEPTE = { liste: kachelListe, rezepte, sichtbar, kopf: $('hRezepte'), alle: $('wahlAlle'), zu: $('wahlZu'), an: $('wahlAn'), titel: 'Rezepte' };
  let W = REZEPTE;
  const gewaehlte = () => W.rezepte().filter(r => gewaehlt.has(r.k.datei));
  // Beim Füllen eines Ordners steht unten links ein Suchfeld: Es filtert die Liste nach Namen, die Auswahl bleibt
  let text = '';
  const sucht = r => !text || text.split(/\s+/).every(w => glatt(r.name).includes(w));
  $('wahlSuche').addEventListener('input', () => { text = glatt($('wahlSuche').value.trim()); zeichneListe(); });
  function setze(neu) { if (an === neu) return; an = neu; text = $('wahlSuche').value = ''; $('wahlSuche').nextElementSibling.hidden = true; gewaehlt.clear(); zeichne(); if (!neu && W !== REZEPTE) { W = REZEPTE; zeichne(); } stupse(); }
  function starte(auftrag) { setze(false); W = { ...REZEPTE, ...auftrag }; an = true; for (const d of W.vorher || []) gewaehlt.add(d); zeichne(); stupse(); }
  // Nach jedem Zeichnen der Liste: Haken setzen, Kopf und Leiste anpassen
  function zeichne() {
    document.body.classList.toggle('wahl', an); $('wahlLeiste').hidden = !an;
    const { liste } = W, l = W.sichtbar();
    W.an.hidden = an || !W.rezepte().length; W.alle.hidden = W.zu.hidden = !an;
    if (an) { const da = new Set(W.rezepte().map(r => r.k.datei)); for (const d of gewaehlt) if (!da.has(d)) gewaehlt.delete(d); }
    const n = gewaehlt.size;
    W.kopf.textContent = !an || W.vorher ? W.titel : n ? `${n} gewählt` : 'Auswählen';
    W.alle.textContent = l.length && l.every(r => gewaehlt.has(r.k.datei)) ? 'Keine' : 'Alle'; W.alle.disabled = !l.length;
    // Mit Auftrag steht unten statt „Ordner“ und „Löschen“ der eine große Knopf
    const auf = an && W.knopf; $('wahlFertig').hidden = !auf; $('wahlTeilen').hidden = !!auf && !!W.vorher; $('wahlOrdner').hidden = $('wahlWeg').hidden = !!auf; $('wahlSuchfeld').hidden = !(auf && W.vorher); $('wahlLeiste').classList.toggle('fuellt', !$('wahlSuchfeld').hidden);
    if (auf) { const b = W.knopf(n, gewaehlt); $('wahlFertig').lastChild.textContent = b.text; $('wahlFertig').disabled = b.aus; b.sagt ? $('wahlFertig').setAttribute('aria-label', b.sagt) : $('wahlFertig').removeAttribute('aria-label'); }
    $('wahlTeilen').disabled = $('wahlOrdner').disabled = $('wahlWeg').disabled = !n;
    for (const k of $$('.kachel', liste)) {
      const h = k.parentElement, ja = an && gewaehlt.has(k.rezept.k.datei); let z = $$('.w-h', h)[0];
      h.classList.toggle('sel', ja); an ? k.setAttribute('aria-pressed', String(ja)) : k.removeAttribute('aria-pressed');
      if (!an) { z?.remove(); continue; }
      if (!z) h.append(z = el('span', { class: 'w-h', 'aria-hidden': 'true' }, ikon('ok')));
    }
  }
  const brichAb = () => { const { raus } = W; setze(false); raus?.(); }, alleOderKeine = () => { const l = W.sichtbar(), alle = l.every(r => gewaehlt.has(r.k.datei)); for (const r of l) alle ? gewaehlt.delete(r.k.datei) : gewaehlt.add(r.k.datei); zeichne(); };
  $('wahlAn').addEventListener('click', () => setze(true));
  for (const id of ['wahlZu', 'oWahlZu']) $(id).addEventListener('click', brichAb);
  for (const id of ['wahlAlle', 'oWahlAlle']) $(id).addEventListener('click', alleOderKeine);
  // Beim Auswählen gehört jedes Antippen der Auswahl: kein Öffnen, Wischen oder langes Drücken
  for (const liste of [kachelListe, $('l-ordner')]) for (const art of ['pointerdown', 'contextmenu', 'click']) liste.addEventListener(art, e => {
    if (!an || W.liste !== liste) return; e.stopPropagation(); if (art !== 'pointerdown') e.preventDefault(); if (art !== 'click') return;
    const k = $$('.kachel', e.target.closest('.kz,.wz') || document.createElement('i'))[0]; if (!k) return;
    const d = k.rezept.k.datei; gewaehlt.has(d) ? gewaehlt.delete(d) : gewaehlt.add(d); zeichne();
  }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && an && !$$('dialog[open]').length) brichAb(); });
  $('wahlFertig').addEventListener('click', () => { const l = gewaehlte(), { fertig } = W; fertig(l); });
  $('wahlOrdner').addEventListener('click', () => { if ($('dTeilen').open) $('dTeilen').close(); $('dOrdner').open ? $('dOrdner').close() : inOrdner(gewaehlte(), () => setze(false)); });
  $('wahlWeg').addEventListener('click', () => { for (const d of ['dTeilen', 'dOrdner']) if ($(d).open) $(d).close(); loescheMitFrage(gewaehlte(), () => setze(false)); });
  $('wahlTeilen').addEventListener('click', () => { if ($('dOrdner').open) $('dOrdner').close(); $('dTeilen').open ? $('dTeilen').close() : oeffneTeilen(gewaehlte()); });

  /* ---------- Teilen ---------- */
  let auswahlT = [], stand = '', links = new Map(), lauf = 0; // stand: '' | laeuft | bereit | kopiert | rechte | fehler
  const mehrere = () => auswahlT.length > 1, dateiVon = r => r.k.eigen || r.k.datei, schluessel = () => auswahlT.map(r => dateiVon(r) + (r.k.summe || r.k.inhalt.byteLength)).join('\n');
  function oeffneTeilen(l) { if (!l.length) return; auswahlT = l; stand = ''; lauf++; zeichneTeilen(); $('tListe').scrollTop = 0; oeffneFenster($('dTeilen')); }
  function zeichneTeilen(text) {
    const m = mehrere(), mit = DB.verbunden();
    $('tName').textContent = m ? anzahl(auswahlT.length) : auswahlT[0].name;
    $('tListe').hidden = !m;
    $('tListe').replaceChildren(...(m ? auswahlT.map(r => el('div', { class: 't-z' }, bild(r), el('b', { text: r.name }), el('button', { 'aria-label': `${r.name} nicht teilen`, klick: () => { auswahlT = auswahlT.filter(x => x !== r); stand = ''; lauf++; zeichneTeilen(); } }, ikon('x')))) : []));
    $$('b', $('tPdf'))[0].textContent = m ? 'PDFs senden' : 'PDF senden';
    const [zeichen, titel, unter] = !mit ? ['link', 'Link kopieren', 'Erst Dropbox verbinden'] : { laeuft: ['link', 'Einen Moment …', 'Der Link entsteht'], bereit: ['link', 'Link ist da', 'Zum Kopieren nochmal tippen'], kopiert: ['ok', 'Link kopiert', 'Jetzt im Chat einfügen'], rechte: ['link', 'Neu verbinden', 'Dropbox muss das Teilen erlauben'] }[stand] || ['link', 'Link kopieren', 'Für andere mit dieser App'];
    $$('i', $('tLink'))[0].replaceChildren(ikon(zeichen)); $$('b', $('tLink'))[0].textContent = titel; $$('small', $('tLink'))[0].textContent = unter;
    $('tLink').classList.toggle('fertig', stand === 'kopiert'); $('tLink').disabled = stand === 'laeuft';
    $('tText').textContent = text || (m ? 'Wer den Link hat, kann die Rezepte laden.' : 'Wer den Link hat, kann das Rezept laden.');
  }
  const FEHLT = { netz: 'Für den Link brauchst du Internet.', besetzt: 'Dropbox ist gerade beschäftigt. Versuche es gleich nochmal.', voll: 'Deine Dropbox ist voll.', abgemeldet: 'Die Verbindung zu Dropbox ist abgelaufen.', rechte: 'Einmal neu verbinden, dann gehen Links. Deine Rezepte bleiben.' };
  async function machLink() {
    const s = schluessel(); if (links.has(s)) return links.get(s);
    await wartePdf();
    const l = auswahlT.map(r => ({ name: dateiVon(r), inhalt: r.k.inhalt }));
    const url = l.length > 1 ? await DB.teile(`${l.length} Rezepte.zip`, await packe(l)) : await DB.teile(l[0].name, l[0].inhalt);
    links.set(s, url); return url;
  }
  $('tLink').addEventListener('click', async () => {
    if (!DB.verbunden()) return zuEinstellungen();
    if (stand === 'rechte') return DB.verbinde().catch(e => { console.error(e); zeichneTeilen('Dropbox lässt sich hier nicht öffnen.'); });
    const nr = ++lauf, url = machLink(), setzeStand = (n, text) => { if (nr === lauf) { stand = n; zeichneTeilen(text); } }; url.catch(() => {});
    setzeStand('laeuft');
    try {
      // Safari erlaubt das Kopieren nur direkt beim Antippen, deshalb bekommt es den Link als Versprechen
      if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': url.then(u => new Blob([u], { type: 'text/plain' })) })]);
      else await navigator.clipboard.writeText(await url);
      setzeStand('kopiert');
    } catch (x) {
      try { await url; console.warn(x); setzeStand('bereit'); } catch (e) { console.warn(e); setzeStand(e.art === 'rechte' ? 'rechte' : 'fehler', FEHLT[e.art] || 'Der Link ließ sich nicht erstellen.'); }
    }
  });
  $('tPdf').addEventListener('click', async () => {
    const files = auswahlT.map(r => new File([r.k.inhalt], dateiVon(r), { type: 'application/pdf' }));
    if (!navigator.canShare?.({ files })) { // Browser ohne Teilen-Menü: herunterladen
      for (const f of files) { const a = el('a', { href: URL.createObjectURL(f), download: f.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); }
      return zeichneTeilen('Die PDF liegt in deinen Downloads.');
    }
    try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') { console.warn(e); zeichneTeilen('Das Senden hat nicht geklappt.'); } }
  });
  $('teilen').addEventListener('click', () => { const r = offenesRezept(); if (r) oeffneTeilen([r]); });

  /* ---------- Rezepte von Freunden übernehmen ---------- */
  // Neue Karten ablegen. Gibt es den Dateinamen schon mit anderem Inhalt, entscheidet der Mensch: ersetzen (die alte Fassung kommt in den Papierkorb), daneben als (2) oder gar nicht
  async function legeAb(neu) {
    const da = new Map((await KARTEN.alle()).map(k => [k.datei, k])), anders = neu.filter(k => da.has(k.datei)); let wahl = 'auch';
    if (anders.length) {
      const eins = anders.length === 1;
      wahl = await frage(eins ? 'Rezept gibt es schon' : `${anders.length} Rezepte gibt es schon`, eins ? `Du hast „${modell(da.get(anders[0].datei)).name}“ in einer anderen Fassung. Beim Ersetzen kommt deine in den Papierkorb.` : 'Du hast sie in einer anderen Fassung. Beim Ersetzen kommen deine in den Papierkorb.', 'Ersetzen', eins ? 'Als (2) übernehmen' : 'Alle als (2) übernehmen');
      if (!wahl) return false;
    }
    const belegt = new Set(da.keys()), weg = {}, ziel = [], dazu = {}, jetzt = Date.now();
    for (const k of neu) {
      const alt = da.get(k.datei), ersetzt = alt && wahl === true;
      if (ersetzt) { da.delete(k.datei); const summe = alt.summe || await pruefsumme(alt.inhalt); await korb('readwrite', x => x.put({ ...alt, summe })); weg[summe] = { d: k.datei, n: modell(alt).name, z: Date.now() }; }
      const datei = ersetzt ? k.datei : frei(k.datei, belegt); belegt.add(datei); ziel.push({ ...k, datei }); if (!ersetzt) dazu[datei] = jetzt;
    }
    if (Object.keys(weg).length) merke('papierkorb', { ...erinnere('papierkorb', {}), ...weg });
    for (const k of ziel) await KARTEN.sichern(k);
    merke('dazu', { ...erinnere('dazu', {}), ...dazu });
    navigator.storage?.persist?.().catch(() => {});
    DB.karten([]); await lade(); return true;
  }
  // Eigene Kopien von Rezepten aus Ordnern von Freunden. Gleiche Karten gibt es danach nicht doppelt
  async function uebernimm(l) {
    await wartePdf();
    const summen = new Set(); for (const k of await KARTEN.alle()) summen.add(k.summe || await pruefsumme(k.inhalt));
    const neu = l.map(r => r.k).filter(k => !summen.has(k.summe)).map(({ eigen, daten, bild, inhalt, summe }) => ({ datei: eigen, daten, bild, inhalt, summe, ordner: false }));
    if (!neu.length) { sage(l.length === 1 ? 'Dieses Rezept hast du schon.' : 'Diese Rezepte hast du schon.'); return true; }
    if (!await legeAb(neu)) return false;
    sage(`${anzahl(neu.length)} übernommen.`); return true;
  }

  /* ---------- Rezepte aus einem Link ---------- */
  let fund = [], holt = 0;
  const linkText = (t, schlecht = false) => { $('linkText').textContent = t; $('linkText').hidden = !t; $('linkText').classList.toggle('fehler', schlecht); };
  function zeichneFund() {
    const neu = fund.filter(f => !f.da);
    $('linkListe').hidden = !fund.length; $('linkDazu').hidden = !neu.length; $('linkDazu').textContent = `${anzahl(neu.length)} hinzufügen`;
    $('linkListe').replaceChildren(...fund.map(f => el('div', { class: 't-z' }, bild(f.r), el('b', { text: f.r.name }), f.da || f.anders ? el('small', { text: f.da ? 'Schon da' : 'Andere Fassung' }) : null)));
  }
  function linkZu() { holt++; fund = []; zeichneFund(); linkText(''); $('linkEin').value = ''; $('linkForm').hidden = true; $('linkAuf').hidden = false; }
  $('linkAuf').addEventListener('click', () => { linkZu(); $('linkAuf').hidden = true; $('linkForm').hidden = false; $('linkEin').focus(); });
  async function hole() {
    const text = $('linkEin').value.trim(), nr = ++holt; fund = []; zeichneFund(); if (!text) return linkText('');
    linkText('Lade …');
    try {
      const l = await ladeLink(text, url => DB.verbunden() ? DB.ladeGeteiltes(url) : Promise.reject(new Error('ohne Dropbox'))), da = await KARTEN.alle(), summen = new Set(), namen = new Set(da.map(k => k.datei)), neu = []; let schlecht = 0;
      for (const k of da) summen.add(k.summe || await pruefsumme(k.inhalt));
      for (const d of l) {
        let gelesen; try { gelesen = await lies(d.inhalt); } catch (e) { console.warn(d.name, e); schlecht++; continue; }
        const summe = await pruefsumme(d.inhalt), k = { datei: d.name, inhalt: d.inhalt, ...gelesen, ordner: false, summe };
        neu.push({ k, r: modell(k), da: summen.has(summe), anders: namen.has(d.name) }); summen.add(summe);
      }
      if (nr !== holt) return;
      fund = neu; zeichneFund(); $('linkEin').blur();
      linkText(!neu.length ? 'Hinter dem Link liegt keine lesbare Rezeptkarte.' : schlecht ? `${anzahl(schlecht)} nicht lesbar.` : neu.every(f => f.da) ? 'Diese Rezepte hast du schon.' : '', !neu.length);
      $('linkDazu').hidden || $('linkDazu').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } catch (e) { console.warn(e); if (nr === holt) linkText(e.klar ? e.message : 'Der Link ließ sich nicht laden.', true); }
  }
  $('linkForm').addEventListener('submit', e => { e.preventDefault(); hole(); });
  $('linkEin').addEventListener('paste', () => setTimeout(hole));
  $('linkDazu').addEventListener('click', async () => {
    const l = fund.filter(f => !f.da); $('linkDazu').disabled = true;
    try {
      if (await legeAb(l.map(f => f.k))) { linkZu(); linkText(`${anzahl(l.length)} hinzugefügt.`); }
    } catch (e) { console.error(e); linkText('Speichern hat nicht geklappt.', true); }
    $('linkDazu').disabled = false;
  });

  return { sucht, fuellt: () => an && !!W.vorher, zeichne, teile: r => oeffneTeilen([r]), loesche: r => loescheMitFrage([r]), uebernimm, starte, frage, an: () => an, aus: () => setze(false), weglegen, raeume: () => raeume().catch(e => console.error(e)), linkZu };
}
