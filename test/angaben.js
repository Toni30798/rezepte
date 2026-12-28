/* Angaben eines Rezepts ändern: Ernährung, Gang und Zubereitung.
   Sie stehen danach in der PDF selbst (pdfdaten.js) und gehen so beim Teilen und über die Dropbox mit.
   Was ursprünglich dastand, bleibt in der PDF unter „original“ erhalten, bis alles wieder dem Original entspricht */
const FELDER = ['ernaehrung', 'gang', 'zubereitung'];
const HITZE = ['Ofen', 'Herd', 'Airfryer'], KALT = 'Ohne Kochen';
const liste = v => (Array.isArray(v) ? v : v ? [v] : []).map(String);
const gleich = (a, b) => JSON.stringify(liste(a).map(x => x.toLowerCase()).sort()) === JSON.stringify(liste(b).map(x => x.toLowerCase()).sort());

// zeigeAn(r, daten): Vorschau mit diesen Daten. sichere(r, daten): in die PDF schreiben, fertig(): Fenster ist zu
export function angaben({ $, chip, symbolChip, zeigeAn, sichere, fertig, oeffneFenster, GAENGE, ERN, ZUB, ZUB_BILD }) {
  let r = null, daten = null, vorher = null, uhr = 0, offen = false;
  const original = () => daten.original || daten;
  const anders = f => !!daten.original && !gleich(daten[f], daten.original[f]);

  function setze(neu) {
    const o = Object.fromEntries(FELDER.map(f => [f, original()[f]])), d = { ...daten, ...neu };
    delete d.original;
    // Gleicht ein Feld wieder dem Original, gilt dessen Schreibweise
    for (const f of FELDER) if (gleich(d[f], o[f])) { if (o[f] === undefined) delete d[f]; else d[f] = o[f]; }
    if (FELDER.some(f => !gleich(d[f], o[f]))) d.original = o;
    uebernimm(d);
  }
  function uebernimm(d) { daten = d; offen = true; zeigeAn(r, d); zeichne(); }
  // Geschrieben wird erst beim Schließen oder Verlassen der App, nicht bei jedem Antippen
  function schreibe() { if (!offen) return; offen = false; sichere(r, daten); }

  const kippe = (feld, l, w) => {
    let n = l.includes(w) ? l.filter(x => x !== w) : [...l, w];
    // „Ohne Kochen“ passt nicht zu Ofen, Herd und Airfryer
    if (feld === 'zubereitung' && n.includes(w)) n = w === KALT ? n.filter(x => !HITZE.includes(x)) : HITZE.includes(w) ? n.filter(x => x !== KALT) : n;
    setze({ [feld]: n });
  };
  function zeichne() {
    $('nName').textContent = r.name;
    $('nErn').replaceChildren(...ERN.map(w => symbolChip(w, r.ern === w, () => { if (r.ern !== w) setze({ ernaehrung: w.toLowerCase() }); })));
    $('nGang').replaceChildren(...GAENGE.map(w => chip(w, r.gang.includes(w), () => kippe('gang', r.gang, w))));
    $('nZub').replaceChildren(...ZUB.map(w => symbolChip(w, r.zub.includes(w), () => kippe('zubereitung', r.zub, w), ZUB_BILD[w])));
    for (const [id, f] of [['nErnM', 'ernaehrung'], ['nGangM', 'gang'], ['nZubM', 'zubereitung']]) $(id).classList.toggle('da', anders(f));
    $('nOriginal').hidden = !daten.original && !vorher; $('nOriginal').textContent = vorher ? 'Rückgängig' : 'Zurück zum Original';
    $('nText').hidden = !$('nOriginal').hidden;
  }
  const vergiss = () => { clearTimeout(uhr); vorher = null; };
  $('nOriginal').addEventListener('click', () => {
    if (vorher) { const v = vorher; vergiss(); return uebernimm(v); }
    const alt = daten; vergiss(); vorher = alt; uhr = setTimeout(() => { vorher = null; zeichne(); }, 6000);
    setze({ ...alt.original });
  });
  // Nach einer neuen Änderung gibt es nichts mehr zurückzuholen
  for (const id of ['nErn', 'nGang', 'nZub']) $(id).addEventListener('click', () => { if (vorher) { vergiss(); zeichne(); } }, true);
  $('dAngaben').addEventListener('close', () => { vergiss(); if (offen) { schreibe(); fertig(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('dAngaben').open) schreibe(); });

  return {
    // ohne Rezeptdaten in der PDF gibt es nichts zu ändern
    geht: rezept => !!rezept.k.daten,
    oeffne(rezept) { r = rezept; daten = r.k.daten; vergiss(); offen = false; zeichne(); oeffneFenster($('dAngaben')); },
  };
}
