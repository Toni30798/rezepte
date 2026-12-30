/* Ordner: eigene Sammlungen von Rezepten und Ordner von Freunden zum Mitlesen.
   Eigene (Liste „ordner“, geht über die Dropbox auf alle Geräte): { Kennung: { n: Name, z: angelegt, f: Link zum Mitlesen, p: Datei dahinter, 'r:Dateiname': 1 } }
   Von Freunden (Liste „mitlesen“): { Link: { n: Name, z: hinzugefügt } }. Ihre Rezepte liegen auf dem Gerät in einem eigenen Speicher und nie zwischen den eigenen */
import { pruefsumme } from './dropbox.js';
import { packeOrdner, ladeLink, linkIn, linkSchluessel, direktLink } from './teilen.js';

const PAUSE = 10 * 60e3, SPAETESTENS = 12 * 3600e3; // so oft nach Neuem in Ordnern von Freunden sehen, und spätestens dann ganz laden
const istTafel = x => !!x && typeof x === 'object' && !Array.isArray(x);

export function ordner({ glatt, $, $$, el, ikon, NAME, DB, WAHL, KARTEN, rezepte, sortiert, kacheln, bild, modell, lies, merke, erinnere, anzahl, oeffneFenster, sage, zeichneAlles, geheZu, zuEinstellungen, menueZu, offenesRezept, schliesseRezept }) {
  /* ---------- Eigene Ordner ---------- */
  const tafel = k => { const t = erinnere(k, {}); return istTafel(t) ? t : {}; };
  const nachName = (a, b) => a.name.localeCompare(b.name, 'de') || a.zeit - b.zeit;
  const ausEintrag = ([id, o]) => ({ id, name: o.n, zeit: o.z || 0, link: typeof o.f === 'string' ? o.f : '', datei: o.p || '', dateien: new Set(Object.keys(o).filter(k => k.startsWith('r:')).map(k => k.slice(2))) });
  const meine = () => Object.entries(tafel('ordner')).filter(([, o]) => istTafel(o) && typeof o.n === 'string' && o.n).map(ausEintrag).sort(nachName);
  const mein = id => meine().find(o => o.id === id) || null;
  const inhaltVon = o => rezepte().filter(r => o.dateien.has(r.k.datei));
  const aendere = (id, tu) => { const t = tafel('ordner'); tu(t[id] ||= {}); merke('ordner', t); DB.anstoss(); };
  const lege = (id, l, an) => aendere(id, o => { for (const r of l) if (an) o['r:' + r.k.datei] = 1; else delete o['r:' + r.k.datei]; });
  const neueKennung = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
  const neuerOrdner = (name, l = []) => { const id = neueKennung(); aendere(id, o => { o.n = name; o.z = Date.now(); }); if (l.length) lege(id, l, true); return id; };
  function loesche(o) {
    if (o.link) DB.beende(o.id, o.link, o.datei);
    const t = tafel('ordner'); delete t[o.id]; merke('ordner', t);
  }

  /* ---------- Zum Mitlesen freigeben ---------- */
  const summeVon = async k => k.summe || pruefsumme(k.inhalt);
  async function freigabe(o, karten) {
    const l = karten.filter(k => o.dateien.has(k.datei)).sort((a, b) => a.datei < b.datei ? -1 : 1), summen = await Promise.all(l.map(summeVon));
    return { id: o.id, datei: o.datei, marke: JSON.stringify([o.name, l.map((k, i) => [k.datei, summen[i]])]), packe: () => packeOrdner(o.name, l.map(k => ({ name: k.datei, inhalt: k.inhalt }))) };
  }
  // Für den Abgleich, immer aus dem Speicher: Die Anzeige kann noch einen älteren Stand haben
  async function freigaben() {
    const l = meine().filter(o => o.link && o.datei); if (!l.length) return [];
    const karten = await KARTEN.alle(); return Promise.all(l.map(o => freigabe(o, karten)));
  }

  /* ---------- Ordner von Freunden: Speicher ---------- */
  const db = new Promise((ok, nein) => {
    const r = indexedDB.open(NAME + '-mitlesen', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('ordner', { keyPath: 'link' });
    r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error);
  });
  db.catch(e => console.error(e));
  const speicher = async (art, tu) => { const d = await db; return new Promise((ok, nein) => { const t = d.transaction('ordner', art), r = tu(t.objectStore('ordner')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => nein(t.error); }); };
  const FREMD = new Map(); // Link zu { was im Speicher steht, r: Rezepte }
  // Eigener Dateiname je Ordner, damit Kalender, Favoriten und Zeiten nie ein eigenes Rezept treffen. Der echte steht in eigen
  function rezeptAus(k, link) {
    const r = modell(k); r.k = { ...k, eigen: k.datei, datei: `mitlesen:${link.split('/').slice(-2)[0]}/${k.datei}` }; r.fremd = link; return r;
  }
  const behalte = o => FREMD.set(o.link, { ...o, r: o.karten.map(k => rezeptAus(k, o.link)) });
  const freunde = () => Object.entries(tafel('mitlesen')).filter(([, o]) => istTafel(o)).map(([link, o]) => { const f = FREMD.get(link); return { link, name: f?.name || o.n || 'Ordner', zeit: o.z || 0, r: f?.r || [], ende: !!f?.ende, geladen: !!f }; }).sort(nachName);
  async function ladeFreunde() {
    for (const o of await speicher('readonly', s => s.getAll())) behalte(o);
  }

  // Holt den Ordner hinter dem Link. Unveränderte Karten werden nicht nochmal ausgewertet
  async function hole(link, stand) {
    const l = await ladeLink(link, url => DB.verbunden() ? DB.ladeGeteiltes(url) : Promise.reject(new Error('ohne Dropbox')));
    if (!l.ordner) throw Object.assign(new Error('Das ist ein Link zu einzelnen Rezepten. Füge ihn in den Einstellungen bei „Rezepte von Freunden“ ein.'), { klar: true });
    const alt = new Map((FREMD.get(link)?.karten || []).map(k => [k.summe, k])), karten = [];
    for (const { name, inhalt } of l) {
      const summe = await pruefsumme(inhalt), war = alt.get(summe);
      try { karten.push(war ? { ...war, datei: name } : { datei: name, inhalt, ...await lies(inhalt), summe }); } catch (e) { console.warn(name, e); }
    }
    return { link, name: l.ordner.name, karten, zeit: Date.now(), stand, ende: false };
  }
  // Kurz nachsehen, ob sich etwas geändert hat, ohne alles zu laden: mit eigener Dropbox über die Fassung, sonst über die Größe der Datei
  async function standVon(link) {
    if (DB.verbunden()) try { return 'v' + await DB.linkStand(link); } catch (e) { console.warn(e); }
    try { const a = await fetch(direktLink(link), { method: 'HEAD', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }), n = a.headers.get('Content-Length'); if ([404, 410].includes(a.status)) return 'weg'; if (a.ok && n) return 'g' + n; } catch (e) { console.warn(e); }
    return '';
  }
  let sucht = null, gesehen = 0;
  function pruefe(sofort = false) {
    if (sucht) return sucht;
    if (!navigator.onLine || document.hidden || !sofort && Date.now() - gesehen < PAUSE) return Promise.resolve();
    gesehen = Date.now();
    return sucht = (async () => {
      let neu = false;
      await geladen;
      for (const { link } of freunde()) try {
        const f = FREMD.get(link), stand = await standVon(link);
        if (f && !f.ende && Date.now() - f.zeit < SPAETESTENS && (stand ? stand === f.stand : Date.now() - f.zeit < PAUSE)) continue;
        const o = await hole(link, stand);
        if (!(link in tafel('mitlesen'))) continue; // inzwischen entfernt
        const gleich = f && !f.ende && f.name === o.name && f.karten.length === o.karten.length && f.karten.every((k, i) => k.summe === o.karten[i].summe && k.datei === o.karten[i].datei);
        await speicher('readwrite', s => s.put(o));
        if (gleich) Object.assign(f, { zeit: o.zeit, stand }); else { behalte(o); neu = true; }
      } catch (e) {
        console.warn(link, e); const f = FREMD.get(link);
        if (e.ende && f && !f.ende) { f.ende = neu = true; const { r, ...o } = f; await speicher('readwrite', s => s.put(o)); }
      }
      sucht = null; if (neu) zeichneAlles();
    })().catch(e => { sucht = null; console.error(e); });
  }
  // Auf einem anderen Gerät hinzugefügt oder entfernt
  async function gleiche() {
    const t = tafel('mitlesen'); await geladen;
    for (const link of [...FREMD.keys()]) if (!(link in t)) { FREMD.delete(link); await speicher('readwrite', s => s.delete(link)); }
    if (Object.keys(t).some(l => !FREMD.has(l))) pruefe(true);
  }
  async function entferne(link) {
    const t = tafel('mitlesen'); delete t[link]; merke('mitlesen', t); FREMD.delete(link);
    await speicher('readwrite', s => s.delete(link));
  }
  async function fuegeHinzu(text) {
    const u = linkIn(text); if (!u) throw Object.assign(new Error('Das ist kein Link zu einem Ordner.'), { klar: true });
    const link = linkSchluessel(u);
    if (meine().some(o => o.link && linkSchluessel(new URL(o.link)) === link)) throw Object.assign(new Error('Das ist dein eigener Ordner.'), { klar: true });
    if (!(link in tafel('mitlesen')) || !FREMD.has(link)) {
      const o = await hole(link, await standVon(link)); await speicher('readwrite', s => s.put(o)); behalte(o);
      merke('mitlesen', { ...tafel('mitlesen'), [link]: { n: o.name, z: Date.now() } });
      navigator.storage?.persist?.().catch(() => {});
    }
    return link;
  }

  /* ---------- Anzeige: Übersicht und offener Ordner ---------- */
  let auf = null, rolle = 0; // auf: { id } eigener Ordner, { link } Ordner von Freunden
  const offen = () => !auf ? null : auf.id ? mein(auf.id) : freunde().find(f => f.link === auf.link) || null;
  const sucheLeer = () => { $('oSuche').value = ''; $('oSuche').nextElementSibling.hidden = true; };
  function oeffne(was) { rolle = scrollY; auf = was; sucheLeer(); zeichneAlles(); scrollTo(0, 0); }
  function zu(sprung = true) { if (!auf) return; WAHL.aus(); auf = null; sucheLeer(); zeichneAlles(); if (sprung) scrollTo(0, rolle); }
  const streifen = l => el('span', { class: 'o-s', 'aria-hidden': 'true' }, ...[0, 1, 2].map(i => l[i] ? bild(l[i], true) : el('i')));
  const ordnerKachel = (o, l, klick, leute, text) => el('button', { class: 'o-k', klick }, streifen(l), el('b', { text: o.name }), el('small', {}, leute && ikon('leute'), text || anzahl(l.length)));
  const plusKachel = (zeichen, text, klick) => el('button', { class: 'o-k o-n', klick }, ikon(zeichen), text);
  function zeichneListe() {
    const m = meine(), f = freunde(), nach = l => [...l].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    $('oInhalt').replaceChildren(
      el('h2', { class: 'o-t', text: 'Meine Ordner' }),
      el('div', { class: 'o-g' }, ...m.map(o => ordnerKachel(o, nach(inhaltVon(o)), () => oeffne({ id: o.id }), !!o.link)), m.length ? null : plusKachel('ordnerplus', 'Neuer Ordner', () => frageNeu())),
      el('h2', { class: 'o-t', text: 'Von Freunden' }),
      el('div', { class: 'o-g' }, ...f.map(o => ordnerKachel(o, nach(o.r), () => oeffne({ link: o.link }), false, o.ende ? 'Nicht mehr freigegeben' : o.geladen ? '' : 'Wird geladen …')), plusKachel('link', 'Link einfügen', frageLink)));
  }
  function leer(o) {
    if (o.link && !o.id) return el('div', { class: 'leer' }, o.geladen ? 'In diesem Ordner sind noch keine Rezepte.' : 'Der Ordner wird geladen, sobald du Internet hast.');
    return el('div', { class: 'leer' }, el('b', { text: 'Noch leer' }), rezepte().length ? 'Wähle aus, welche Rezepte in diesen Ordner sollen.' : 'Lies zuerst Rezepte ein.', rezepte().length ? el('button', { class: 'gross', text: 'Rezepte hinzufügen', klick: fuelle }) : null);
  }
  // Ein längerer Name wird etwas kleiner. Reicht das nicht, läuft er rechts weich aus
  function passeName() {
    const n = $('oName'); n.style.fontSize = ''; n.classList.remove('lang');
    for (let g = parseFloat(getComputedStyle(n).fontSize); n.scrollWidth > n.clientWidth && g > 21; g--) n.style.fontSize = g - 1 + 'px';
    n.classList.toggle('lang', n.scrollWidth > n.clientWidth);
  }
  addEventListener('resize', () => { if (offen()) passeName(); });
  function zeichne() {
    const o = offen(); if (auf && !o) auf = null; // auf einem anderen Gerät gelöscht
    $('o-liste').hidden = !!o; $('o-auf').hidden = !o;
    if (!o) { $('oSuchleiste').hidden = true; return zeichneListe(); }
    const eigen = !!o.id, l = sortiert(eigen ? inhaltVon(o) : [...o.r]);
    if (!WAHL.an()) { $('oName').textContent = o.name; $('oWahlAn').hidden = eigen || !l.length; }
    $('oLeute').hidden = $('oPlus').hidden = !eigen; passeName(); $('oLeute').classList.toggle('frei', eigen && !!o.link);
    $('oStand').replaceChildren(...(eigen ? o.link ? [ikon('leute'), 'Zum Mitlesen freigegeben'] : ['Nur für dich'] : [ikon('leute'), o.ende ? 'Nicht mehr freigegeben' : 'Von Freunden, nur zum Lesen']));
    $('oTun').textContent = eigen ? 'Bearbeiten' : 'Entfernen';
    $('z-ordner').textContent = l.length ? anzahl(l.length) : '';
    for (const b of $$('[data-sort],[data-ansicht]', $('o-auf'))) b.hidden = !l.length;
    const s = glatt($('oSuche').value.trim()), t = l.filter(r => glatt(r.name).includes(s));
    $('oSuchleiste').hidden = !l.length || WAHL.an(); $('oTreffer').textContent = t.length; $('oTreffer').setAttribute('aria-label', anzahl(t.length));
    $('z-ordner').textContent = t.length ? anzahl(t.length) : '';
    kacheln('l-ordner', t, () => l.length ? el('div', { class: 'leer' }, el('b', { text: 'Nichts gefunden' }), 'Kein Rezept in diesem Ordner heißt so.') : leer(o));
    if (WAHL.an()) WAHL.zeichne();
  }
  $('oSuche').addEventListener('input', () => zeichneAlles());
  $('oZurueck').addEventListener('click', () => zu());
  $('oPlus').addEventListener('click', () => fuelle());
  $('oNeu').addEventListener('click', () => frageNeu());

  // Im Ordner: aus allen Rezepten auswählen. Was schon drin ist, trägt den Haken und lässt sich so auch herausnehmen
  function fuelle() {
    const o = offen(); if (!o?.id) return;
    const { id } = o, vorher = inhaltVon(o).map(r => r.k.datei), war = new Set(vorher), zurueck = () => geheZu('ordner', true);
    geheZu('rezepte');
    WAHL.starte({ titel: o.name, vorher, raus: zurueck,
      knopf: (n, jetzt) => { const dazu = [...jetzt].filter(d => !war.has(d)).length, weg = vorher.filter(d => !jetzt.has(d)).length; return { text: n, sagt: `${anzahl(n)} in den Ordner übernehmen`, aus: !dazu && !weg }; },
      fertig: l => {
        const jetzt = new Set(l.map(r => r.k.datei));
        aendere(id, x => { for (const d of vorher) if (!jetzt.has(d)) delete x['r:' + d]; for (const d of jetzt) x['r:' + d] = 1; });
        WAHL.aus(); zurueck();
      } });
  }
  // Im Ordner von Freunden: übernehmen oder weiterteilen
  $('oWahlAn').addEventListener('click', () => {
    const o = offen(); if (!o || o.id) return;
    const l = () => offen()?.r || [];
    WAHL.starte({ liste: $('l-ordner'), rezepte: l, sichtbar: l, kopf: $('oName'), alle: $('oWahlAlle'), zu: $('oWahlZu'), an: $('oWahlAn'), titel: o.name,
      knopf: n => ({ text: 'Übernehmen', aus: !n }), fertig: async x => { if ($('dTeilen').open) $('dTeilen').close(); if (await nimm(x)) WAHL.aus(); } });
  });
  const nimm = async l => { try { return await WAHL.uebernimm(l); } catch (e) { console.error(e); sage('Das Übernehmen hat nicht geklappt.'); return false; } };
  $('nimm').addEventListener('click', () => { const r = offenesRezept(); if (r?.fremd) nimm([r]); });

  /* ---------- Fenster mit einem Eingabefeld: neuer Ordner, Name ändern, Link einfügen ---------- */
  let eingabe = null;
  function frageText({ titel, text = '', wert = '', platz = '', ja, weg = null, art = 'text', tu }) {
    menueZu(); eingabe = { tu, weg }; $('tNamen').textContent = titel; $('nmText').textContent = text; $('nmText').classList.remove('fehler'); $('nmJa').textContent = ja; $('nmWeg').hidden = !weg;
    Object.assign($('nmEin'), { value: wert, placeholder: platz, inputMode: art, maxLength: art === 'url' ? 2000 : 40 }); $('nmEin').setAttribute('aria-label', titel);
    if (!$('dNamen').open) $('dNamen').showModal();
    $('nmEin').focus({ preventScroll: true }); if (wert) $('nmEin').select(); pruefeText();
  }
  const pruefeText = () => { $('nmJa').disabled = !$('nmEin').value.trim(); };
  $('nmEin').addEventListener('input', pruefeText);
  $('nmForm').addEventListener('submit', async e => {
    e.preventDefault(); const w = $('nmEin').value.trim().replace(/\s+/g, ' '), was = eingabe; if (!w || !was || $('nmJa').disabled) return;
    $('nmJa').disabled = true;
    try { await was.tu(w); if (eingabe === was) $('dNamen').close(); }
    catch (x) { console.warn(x); if (eingabe === was) { $('nmText').textContent = x.klar ? x.message : 'Das hat nicht geklappt.'; $('nmText').classList.add('fehler'); } }
    pruefeText();
  });
  $('nmNein').addEventListener('click', () => $('dNamen').close());
  $('nmWeg').addEventListener('click', () => { const { weg } = eingabe; $('dNamen').close(); weg(); });
  $('dNamen').addEventListener('close', () => { eingabe = null; });
  const pruefeName = (name, id) => { if (meine().some(o => o.id !== id && o.name.toLowerCase() === name.toLowerCase())) throw Object.assign(new Error('Einen Ordner mit diesem Namen gibt es schon.'), { klar: true }); };
  function frageNeu(l = null) {
    frageText({ titel: 'Neuer Ordner', platz: 'Name', ja: 'Anlegen', tu: name => { pruefeName(name); const id = neuerOrdner(name, l || []); if (l) { gewaehlt = true; zeichneBlatt(); } else oeffne({ id }); } });
  }
  function frageLink() {
    frageText({ titel: 'Ordner von Freunden', text: 'Füge den Link ein, den du bekommen hast.', platz: 'Link', art: 'url', ja: 'Hinzufügen', tu: async t => { $('nmText').textContent = 'Lade …'; $('nmText').classList.remove('fehler'); const link = await fuegeHinzu(t); if ($('dNamen').open) oeffne({ link }); } });
  }
  $('oTun').addEventListener('click', async () => {
    const o = offen(); if (!o) return;
    if (!o.id) { if (await WAHL.frage('Ordner entfernen?', `„${o.name}“ verschwindet bei dir. Rezepte, die du übernommen hast, bleiben.`, 'Entfernen')) { await entferne(o.link); zu(); } return; }
    frageText({ titel: 'Ordner bearbeiten', wert: o.name, platz: 'Name', ja: 'Sichern', tu: name => { if (name === o.name) return; pruefeName(name, o.id); aendere(o.id, x => { x.n = name; }); zeichneAlles(); },
      weg: async () => { if (await WAHL.frage('Ordner löschen?', o.link ? 'Deine Rezepte bleiben. Freunde bekommen aus diesem Ordner nichts Neues mehr.' : 'Deine Rezepte bleiben, nur der Ordner verschwindet.', 'Löschen')) { loesche(o); zu(); } } });
  });

  /* ---------- Rezepte in Ordner legen ---------- */
  let auswahl = [], danach = null, gewaehlt = false;
  function inOrdner(l, fertig = null) { if (!l.length) return; auswahl = l; danach = fertig; gewaehlt = false; zeichneBlatt(); $('oListe').scrollTop = 0; oeffneFenster($('dOrdner')); }
  function zeichneBlatt() {
    $('oAnzahl').textContent = auswahl.length === 1 ? auswahl[0].name : anzahl(auswahl.length);
    $('oListe').replaceChildren(...meine().map(o => {
      const n = auswahl.filter(r => o.dateien.has(r.k.datei)).length, alle = n === auswahl.length;
      return el('button', { class: 'o-z', role: 'checkbox', 'aria-checked': alle ? 'true' : n ? 'mixed' : 'false', klick: () => { lege(o.id, auswahl, !alle); gewaehlt = true; zeichneBlatt(); } },
        el('i', {}, ikon(o.link ? 'leute' : 'ordner')), el('b', { text: o.name }), el('small', { text: inhaltVon(o).length }), el('span', { class: 'o-h' + (alle ? ' an' : n ? ' teils' : '') }, ikon('ok')));
    }), el('button', { class: 'o-z o-dazu', klick: () => frageNeu(auswahl) }, el('i', {}, ikon('plus')), el('b', { text: 'Neuer Ordner' })));
  }
  $('dOrdner').addEventListener('close', () => { const f = danach; danach = null; if (gewaehlt) { f?.(); zeichneAlles(); } });
  $('inOrdner').addEventListener('click', () => { const r = offenesRezept(); if (r && !r.fremd) inOrdner([r]); });

  /* ---------- Fenster „Mitlesen“ ---------- */
  let stand = '', lauf = 0, freiId = ''; // stand: '' | laeuft | kopiert | bereit | rechte
  const FEHLT = { netz: 'Dafür brauchst du Internet.', besetzt: 'Dropbox ist gerade beschäftigt. Versuche es gleich nochmal.', voll: 'Deine Dropbox ist voll.', abgemeldet: 'Die Verbindung zu Dropbox ist abgelaufen.', rechte: 'Einmal neu verbinden, dann gehen Links. Deine Rezepte bleiben.' };
  function zeichneMit(text = '') {
    const o = mein(freiId); if (!o) return $('dMit').close();
    const mit = DB.verbunden();
    $('mName').textContent = o.name; $('mSchalter').setAttribute('aria-checked', String(!!o.link)); $('mSchalter').disabled = !mit || stand === 'laeuft';
    $('mLink').hidden = mit && !o.link && stand !== 'rechte';
    $('mLink').lastChild.textContent = !mit ? 'Mit Dropbox verbinden' : { rechte: 'Neu verbinden', kopiert: 'Link kopiert', bereit: 'Link kopieren' }[stand] || 'Link kopieren';
    $$('use', $('mLink'))[0].setAttribute('href', stand === 'kopiert' ? '#i-ok' : '#i-link');
    $('mText').textContent = text || (!mit ? 'Zum Freigeben brauchst du deine Dropbox. Freunde brauchen keine.' : stand === 'laeuft' ? 'Einen Moment …' : o.link ? 'Wer den Link hat, sieht auch neue und geänderte Rezepte. Ändern kannst nur du.' : 'Freunde können die Rezepte in diesem Ordner sehen und für sich übernehmen.');
  }
  $('oLeute').addEventListener('click', () => { const o = offen(); if (!o?.id) return; freiId = o.id; stand = ''; lauf++; zeichneMit(); oeffneFenster($('dMit')); });
  $('mSchalter').addEventListener('click', async () => {
    const o = mein(freiId); if (!o || stand === 'laeuft') return;
    if (o.link) {
      if (!await WAHL.frage('Freigabe beenden?', 'Der Link geht dann nicht mehr. Was Freunde schon haben, bleibt bei ihnen.', 'Beenden')) return;
      DB.beende(o.id, o.link, o.datei); aendere(o.id, x => { delete x.f; delete x.p; }); stand = ''; zeichneMit(); return zeichneAlles();
    }
    const nr = ++lauf, datei = (o.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '') || 'Ordner') + '.zip'; stand = 'laeuft'; zeichneMit();
    try {
      const url = await DB.gibFrei(await freigabe({ ...o, datei }, await KARTEN.alle()));
      if (mein(o.id)) aendere(o.id, x => { x.f = url; x.p = datei; }); else DB.beende(o.id, url, datei); // inzwischen gelöscht
      if (nr === lauf) stand = '';
    } catch (e) { console.warn(e); if (nr === lauf) { stand = e.art === 'rechte' ? 'rechte' : ''; if ($('dMit').open) zeichneMit(FEHLT[e.art] || 'Das Freigeben hat nicht geklappt.'); } return; }
    if ($('dMit').open) zeichneMit(); zeichneAlles();
  });
  $('mLink').addEventListener('click', async () => {
    if (!DB.verbunden()) return zuEinstellungen();
    if (stand === 'rechte') return DB.verbinde().catch(e => { console.error(e); zeichneMit('Dropbox lässt sich hier nicht öffnen.'); });
    const o = mein(freiId); if (!o?.link) return;
    try { await navigator.clipboard.writeText(o.link); stand = 'kopiert'; zeichneMit('Schick ihn deinen Freunden. In der App fügen sie ihn unter „Ordner“ ein.'); } catch (e) { console.warn(e); zeichneMit('Kopieren hat nicht geklappt: ' + o.link); }
  });

  /* ---------- Ablauf ---------- */
  const geladen = ladeFreunde().catch(e => console.error(e));
  geladen.then(() => { if (FREMD.size) zeichneAlles(); return gleiche(); }).then(() => pruefe());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pruefe(); });
  addEventListener('online', () => pruefe(true));
  setInterval(() => pruefe(), PAUSE);

  return {
    zeichne, zu, freigaben, inOrdner, pruefe, nimm,
    tief: () => !!offen(),
    neu: listen => { if (listen.has('mitlesen')) gleiche().catch(e => console.error(e)); },
  };
}
