/* Angaben eines Rezepts in der App ändern: Ernährung, Gang, Zubereitung und Zeiten.
   Die PDF bleibt unberührt. Gemerkt wird nur, was vom Original abweicht: angaben = { Datei: { Feld: Wert } }, abgeglichen über die Dropbox (ARTEN in dropbox.js) */
const FELDER = ['ernaehrung', 'gang', 'zubereitung', 'arbeitszeit_min', 'gesamtzeit_min'];
const istTafel = x => !!x && typeof x === 'object' && !Array.isArray(x);
const gleich = (a, b) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a ?? null) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b ?? null);
const HITZE = ['Ofen', 'Herd', 'Airfryer'], KALT = 'Ohne Kochen', HOECHSTENS = 24 * 60;

// original(k): Modell ohne Änderungen. geaendert(r): nach jeder Änderung, fertig(): beim Schließen
export function angaben({ $, el, ikon, chip, symbolChip, merke, erinnere, original, geaendert, fertig, oeffneFenster, GAENGE, ERN, ZUB, ZUB_BILD }) {
  const lies = () => { const a = erinnere('angaben', {}); return istTafel(a) ? a : {}; };
  let tafel = lies(), r = null, dirty = false, vorher = null, uhr = 0;
  const eigene = datei => Object.hasOwn(tafel, datei) && istTafel(tafel[datei]) ? tafel[datei] : {};

  // Daten der Karte mit den eigenen Änderungen darüber
  function daten(k) {
    const e = eigene(k.datei), d = { ...k.daten };
    for (const f of FELDER) if (Object.hasOwn(e, f)) d[f] = e[f];
    if (Object.hasOwn(e, 'ernaehrung')) d.tags = []; // sonst käme eine abgewählte Ernährung aus den Schlagwörtern zurück
    if (Object.hasOwn(e, 'arbeitszeit_min') && !d.gesamtzeit_min) d.gesamtzeit_min = original(k).zeit; // sonst würde die Gesamtzeit neu zusammengezählt
    return d;
  }
  const werte = m => ({ ernaehrung: m.ern, gang: m.gang, zubereitung: m.zub, arbeitszeit_min: m.arbeit, gesamtzeit_min: m.zeit });

  function setze(neu) {
    const datei = r.k.datei, o = werte(original(r.k)), e = { ...eigene(datei), ...neu };
    for (const f of FELDER) if (Object.hasOwn(e, f) && gleich(e[f], o[f])) delete e[f];
    tafel = { ...tafel }; if (Object.keys(e).length) tafel[datei] = e; else delete tafel[datei];
    sichere();
  }
  function sichere() { merke('angaben', tafel); dirty = true; geaendert(r); zeichne(); }

  /* ---------- Fenster ---------- */
  const kippe = (feld, liste, w) => {
    let l = liste.includes(w) ? liste.filter(x => x !== w) : [...liste, w];
    // „Ohne Kochen“ passt nicht zu Ofen, Herd und Airfryer
    if (feld === 'zubereitung' && l.includes(w)) l = w === KALT ? l.filter(x => !HITZE.includes(x)) : HITZE.includes(w) ? l.filter(x => x !== KALT) : l;
    setze({ [feld]: l });
  };
  function stelleZeit(feld, um) {
    let { arbeit, zeit } = r; const alt = (feld === 'arbeit' ? arbeit : zeit) || 0, schritt = um > 0 ? (alt >= 120 ? 15 : 5) : alt > 120 ? 15 : 5;
    const neu = Math.min(HOECHSTENS, Math.max(5, um > 0 ? (Math.floor(alt / schritt) + 1) * schritt : (Math.ceil(alt / schritt) - 1) * schritt));
    if (neu === alt) return;
    if (feld === 'arbeit') { arbeit = neu; zeit = Math.max(zeit || 0, neu); } else { zeit = neu; if (arbeit) arbeit = Math.min(arbeit, neu); }
    setze({ arbeitszeit_min: arbeit, gesamtzeit_min: zeit });
  }
  function haltbar(knopf, tu) {
    let u = 0, lief = false;
    const aus = () => { clearTimeout(u); u = 0; };
    knopf.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; aus(); lief = false; let ms = 420; const weiter = () => { lief = true; tu(); ms = Math.max(70, ms * .72); u = setTimeout(weiter, ms); }; u = setTimeout(weiter, ms); });
    for (const art of ['pointerup', 'pointercancel', 'pointerleave']) knopf.addEventListener(art, aus);
    $('dAngaben').addEventListener('close', aus);
    knopf.addEventListener('contextmenu', e => e.preventDefault());
    knopf.addEventListener('click', () => { if (!lief) tu(); lief = false; });
  }
  for (const [id, feld, um] of [['nArbeitWeniger', 'arbeit', -1], ['nArbeitMehr', 'arbeit', 1], ['nZeitWeniger', 'zeit', -1], ['nZeitMehr', 'zeit', 1]]) haltbar($(id), () => stelleZeit(feld, um));

  const minuten = m => !m ? 'offen' : m < 120 ? `${m} min` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60}` : ''}`;
  function zeichne() {
    if (!r) return;
    const e = eigene(r.k.datei), anders = Object.keys(e).length > 0;
    $('nName').textContent = r.name;
    $('nErn').replaceChildren(...ERN.map(w => symbolChip(w, r.ern === w, () => setze({ ernaehrung: r.ern === w ? '' : w }))));
    $('nGang').replaceChildren(...GAENGE.map(w => chip(w, r.gang.includes(w), () => kippe('gang', r.gang, w))));
    $('nZub').replaceChildren(...ZUB.map(w => symbolChip(w, r.zub.includes(w), () => kippe('zubereitung', r.zub, w), ZUB_BILD[w])));
    $('nArbeit').textContent = minuten(r.arbeit); $('nZeit').textContent = minuten(r.zeit);
    $('nArbeitWeniger').disabled = !r.arbeit || r.arbeit <= 5; $('nZeitWeniger').disabled = !r.zeit || r.zeit <= 5;
    for (const [id, ...felder] of [['nErnM', 'ernaehrung'], ['nGangM', 'gang'], ['nZubM', 'zubereitung'], ['nArbeitM', 'arbeitszeit_min'], ['nZeitM', 'gesamtzeit_min']]) $(id).classList.toggle('da', felder.some(f => Object.hasOwn(e, f)));
    $('nOriginal').hidden = !anders && !vorher; $('nOriginal').textContent = vorher ? 'Rückgängig' : 'Zurück zum Original';
    $('nText').hidden = anders || !!vorher;
  }
  const vergiss = () => { clearTimeout(uhr); vorher = null; };
  $('nOriginal').addEventListener('click', () => {
    const datei = r.k.datei;
    if (vorher) { tafel = { ...tafel, [datei]: vorher }; vergiss(); return sichere(); }
    const alt = eigene(datei); tafel = { ...tafel }; delete tafel[datei];
    vergiss(); vorher = alt; uhr = setTimeout(() => { vorher = null; zeichne(); }, 6000); sichere();
  });
  // Nach einer neuen Änderung gibt es nichts mehr zurückzuholen
  for (const id of ['nErn', 'nGang', 'nZub', 'nZeiten']) $(id).addEventListener('click', () => { if (vorher) { vergiss(); zeichne(); } }, true);
  $('dAngaben').addEventListener('close', () => { vergiss(); if (dirty) { dirty = false; fertig(); } });

  return {
    daten,
    oeffne(rezept) { r = rezept; vergiss(); zeichne(); oeffneFenster($('dAngaben')); },
    neu() { tafel = lies(); }, // Änderungen kamen von einem anderen Gerät
  };
}
