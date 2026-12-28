// Auswertung: alles, was im Kochkalender steht, auf einer Seite. Eine Kachel zeigt die Übersicht, Antippen öffnet die Einzelheiten.
// Es wird nichts gezählt gespeichert: beim Öffnen wird aus dem Kalender neu gerechnet. Was dort herausgenommen wird, fehlt also auch hier.
// Damit gelöschte Karten weiter mitzählen, gibt es zu jedem gekochten Gericht einen Steckbrief (steckbriefe): Anteile, Gerät, Zeit und Ernährung
const GERAETE = [['Ofen', 'ofen'], ['Herd', 'herd'], ['Airfryer', 'airfryer'], ['Küchenmaschine', 'maschine'], ['Nutriblender', 'blender']], GNAMEN = GERAETE.map(x => x[0]), KALT = 'Ohne Kochen';
const ERN = ['Vegan', 'Vegetarisch', 'Fleisch', 'Fisch'], WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], WTL = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const RUHE = 14; // ab so vielen Tagen gilt ein Gericht als „lange nicht gekocht“

// rezepte(): alle Karten. kalender(): der Kochkalender. bild(r): Vorschaubild als Element. verlauf, FARBEN: die Farben dieser Bilder
// trageEin(tag, [[datei, name]], an): Kalender ändern. zeige(r): Rezept öffnen. oeffne(fenster): Fenster über der Leiste. segment: Umschalter. zuRezepten(): Bereich wechseln
export function auswertung({ rezepte, kalender, tagName, merke, erinnere, bild, verlauf, FARBEN, trageEin, zeige, oeffne, segment, zuRezepten }) {
const $ = i => document.getElementById('a-' + i), feld = $('kacheln'), d = document.getElementById('dAus');
const sicher = t => String(t).replace(/[&<>"']/g, z => `&#${z.charCodeAt(0)};`); // Namen stammen aus den Karten
const ikon = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const ERNBILD = { Vegan: 'vegan', Vegetarisch: 'vegan', Fleisch: 'fleisch', Fisch: 'fisch' }, ernKl = e => 'e-' + e.toLowerCase();
const ernIkon = e => e ? `<svg class="a-i ${ernKl(e)}" role="img" aria-label="${e}"><use href="#i-${ERNBILD[e]}"/></svg>` : '';

/* ---------- Steckbriefe ---------- */
const steckbrief = r => ({ ern: r.ern, zeit: r.zeit, zub: r.zub, ...(r.anteile ? { oben: r.anteile.oben.map(rund), unten: r.anteile.unten?.map(rund) || null } : {}) }), rund = x => Math.round(x * 1000) / 1000;
// neu: diese Dateien wurden gerade eingetragen, ihr Steckbrief wird aufgefrischt. Sonst kommt nur dazu, was fehlt
function ergaenze(neu = []) {
  const alt = erinnere('steckbriefe', {}), b = alt && typeof alt === 'object' && !Array.isArray(alt) ? alt : {}, k = kalender(), da = new Map(rezepte().map(r => [r.k.datei, r])); let anders = false;
  const setze = datei => { const r = da.get(datei); if (!r) return; const s = steckbrief(r); if (JSON.stringify(s) !== JSON.stringify(b[datei])) { b[datei] = s; anders = true; } };
  for (const datei of neu) setze(datei);
  for (const tag in k) for (const datei in k[tag]) if (!b[datei]) setze(datei);
  if (anders) merke('steckbriefe', b);
}

/* ---------- Rechnen ---------- */
// KOCH: ein Eintrag je gekochtem Gericht, ältestes zuerst. g ist das Rezept, bei gelöschten Karten nachgebaut aus dem Steckbrief (weg)
let KOCH = [], KARTEN = [], HEUTE, JAHR, MONATE = [], GEKOCHT = new Set();
function lies() {
  const jetzt = new Date(), heute = tagName(jetzt), k = kalender(), b = erinnere('steckbriefe', {}) || {}, von = new Map();
  HEUTE = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate()); JAHR = HEUTE.getFullYear(); KARTEN = rezepte(); KOCH = [];
  for (const r of KARTEN) von.set(r.k.datei, r);
  const gericht = (datei, name) => {
    if (!von.has(datei)) { const s = b[datei] || {}; von.set(datei, { weg: true, k: { datei }, name: typeof name === 'string' && name || datei.replace(/\.pdf$/i, ''), ern: ERN.includes(s.ern) ? s.ern : '', zeit: s.zeit || null, zub: Array.isArray(s.zub) ? s.zub : [], unbekannt: !b[datei], anteile: Array.isArray(s.oben) ? { oben: s.oben, unten: s.unten || null } : null }); }
    return von.get(datei);
  };
  for (const tag of Object.keys(k).sort()) {
    if (tag > heute || !/^\d{4}-\d\d-\d\d$/.test(tag) || !k[tag] || typeof k[tag] !== 'object') continue; // Geplantes zählt erst, wenn der Tag da ist
    const [j, m, t] = tag.split('-').map(Number), am = new Date(j, m - 1, t);
    for (const [datei, name] of Object.entries(k[tag])) KOCH.push({ tag, d: am, j, m: m - 1, g: gericht(datei, name) });
  }
  GEKOCHT = new Set(KOCH.map(x => x.g));
  MONATE = Array.from({ length: 12 }, (_, i) => { const x = new Date(JAHR, HEUTE.getMonth() - 11 + i, 1); return { j: x.getFullYear(), m: x.getMonth(), kurz: x.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '').slice(0, 3), lang: x.toLocaleDateString('de-DE', { month: 'long' }) }; });
}
const tageVor = x => Math.round((HEUTE - x) / 864e5), summe = (l, f) => l.reduce((a, x) => a + f(x), 0), imJahr = j => KOCH.filter(k => k.j === j), imMonat = (j, m) => KOCH.filter(k => k.j === j && k.m === m);
const rangliste = l => { const m = new Map(); for (const k of l) m.set(k.g, (m.get(k.g) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name, 'de')); };
const proz = (n, von) => `${von ? Math.round(100 * n / von) : 0} %`, stunden = l => { const h = summe(l, k => k.g.zeit || 0) / 60; return h && h < 10 ? h.toFixed(1).replace('.', ',').replace(',0', '') : String(Math.round(h)); }, gerichte = n => n === 1 ? 'Gericht' : 'Gerichte';
const her = n => n < 1 ? 'heute' : n < 2 ? 'gestern' : n < 14 ? `vor ${n} Tagen` : n < 60 ? `vor ${Math.round(n / 7)} Wochen` : n < 730 ? `vor ${Math.round(n / 30.4)} Monaten` : `vor ${Math.floor(n / 365)} Jahren`;
const datum = x => x.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' }), monatJahr = x => x.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
// Der Topf: Durchschnitt aller gekochten Gerichte, jedes Kochen zählt gleich viel. Karten ohne Angaben fehlen darin
function topf(l) {
  const mittel = (teil, zahl) => { const da = l.map(k => k.g.anteile?.[teil]).filter(Boolean); return da.length ? Array.from({ length: zahl }, (_, i) => summe(da, t => t[i] || 0) / da.length) : null; };
  const zub = GNAMEN.map(z => summe(l, k => { const n = k.g.zub.filter(x => GNAMEN.includes(x)); return n.includes(z) ? 1 / n.length : 0; })), alle = summe(zub, x => x);
  return { oben: mittel('oben', 3), unten: mittel('unten', 4), zub: alle ? zub.map(x => x / alle) : null };
}
const lange = () => { const m = new Map(); for (const k of KOCH) if (!k.g.weg) m.set(k.g, k.d); return [...m].filter(x => tageVor(x[1]) >= RUHE).sort((a, b) => a[1] - b[1]); };
const nie = () => KARTEN.filter(g => !GEKOCHT.has(g)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
function serie() {
  const wochen = new Set(KOCH.map(k => Math.floor((Date.UTC(k.j, k.m, k.d.getDate()) / 864e5 + 3) / 7))), jetztW = Math.floor((Date.UTC(JAHR, HEUTE.getMonth(), HEUTE.getDate()) / 864e5 + 3) / 7);
  let best = 0, lauf = 0, akt = 0; for (let w = Math.min(...wochen); w <= jetztW; w++) { lauf = wochen.has(w) ? lauf + 1 : 0; best = Math.max(best, lauf); }
  for (let w = wochen.has(jetztW) ? jetztW : jetztW - 1; wochen.has(w); w--) akt++;
  return { best, akt };
}

/* ---------- Bilder ---------- */
// Sammeltopf: der Topf aus dem App-Symbol (gleiche Maße, etwas breiter), gefüllt mit dem Vorschaubild. b = Breite bei 352 Höhe
let topfNr = 0;
function topfBild(t, b = 560) {
  const nr = 't' + topfNr++, defs = [], fuellung = (farben, teile, hoch) => {
    const farbe = teile ? verlauf('90deg', farben, teile.map(x => x > .005 ? x : 0)).match(/rgb\([^)]*\)/g) : ['var(--fu)'], id = `${nr}-${defs.length}`;
    defs.push(`<linearGradient id="${id}" ${hoch ? 'x1="0" y1="0" x2="0" y2="1"' : ''}>${farbe.map((c, i) => `<stop offset="${farbe.length > 1 ? i / (farbe.length - 1) : 0}" stop-color="${c}"/>`).join('')}</linearGradient>`); return `url(#${id})`;
  };
  const l = 50, r = b - 50, m = b / 2, w = 19.5, il = l + w, ir = r - w, oben = 116, unten = 332, strich = 11, zub = !!t.zub, x = zub ? il + (ir - il - strich) * 2 / 3 : ir, h = (unten - oben - strich) / 2;
  const innen = `M${il} ${oben}H${ir}V${unten - 48}a48 48 0 0 1-48 48H${il + 48}a48 48 0 0 1-48-48Z`;
  const farben = `<rect x="${il}" y="${oben}" width="${x - il}" height="${h}" fill="${fuellung(FARBEN.oben, t.oben)}"/><rect x="${il}" y="${oben + h + strich}" width="${x - il}" height="${h}" fill="${fuellung(FARBEN.unten, t.unten)}"/>${zub ? `<rect x="${x + strich}" y="${oben}" width="${ir - x - strich}" height="${unten - oben}" fill="${fuellung(GNAMEN.map(z => FARBEN.geraet[z]), t.zub, true)}"/>` : ''}`;
  return `<svg class="a-topf" viewBox="0 0 ${b} 352" role="img" aria-label="Sammeltopf">
<defs>${defs.join('')}<clipPath id="${nr}-c"><path d="${innen}"/></clipPath></defs>
<g class="a-metall"><path d="M${m - 54} 58V54a54 54 0 0 1 108 0v4h-24v-4a30 30 0 0 0-60 0v4Z"/><rect x="26" y="54" width="${b - 52}" height="33" rx="16.5"/><rect x="1" y="133" width="80" height="33" rx="16.5"/><rect x="${b - 81}" y="133" width="80" height="33" rx="16.5"/><path d="M${l} 96H${r}V${351 - 68}a68 68 0 0 1-68 68H${l + 68}a68 68 0 0 1-68-68Z"/></g><g clip-path="url(#${nr}-c)">${farben}</g></svg>`;
}

/* ---------- Bausteine ---------- */
const bi = (g, kl = '') => `<span class="a-bi ${kl}">${bild(g).outerHTML}</span>`, name = g => sicher(g.name) + (g.weg ? ' <small>Karte gelöscht</small>' : '');
const ernZahl = l => ERN.map(e => [e, l.filter(k => k.g.ern === e).length]), ernSumme = z => summe(z, x => x[1]);
const stapel = z => `<div class="a-stapel">${z.filter(x => x[1]).map(([e, n]) => `<i class="${ernKl(e)}" style="flex:${n} 1 0"></i>`).join('')}</div>`;
const wert = (b, t, kl) => `<div class="a-w${kl ? ' kl' : ''}"><b>${b}</b><span>${t}</span></div>`;
// Eine Zeile mit Rezept öffnet es beim Antippen, solange es die Karte gibt
const zeile = (g, innen, mehr = '') => g.weg ? `<div${mehr}>${innen}</div>` : `<button data-rezept="${sicher(g.k.datei)}"${mehr}>${innen}</button>`;
const rang = l => l.length ? `<div class="a-li">${l.map(([g, n], i) => zeile(g, `<span class="nr">${i + 1}</span><span class="n">${name(g)}</span><span class="z">${n}<small> mal</small></span><span class="a-sl"><i style="width:${100 * n / l[0][1]}%"></i></span>`)).join('')}</div>` : '<p class="a-le">In dieser Zeit ist nichts eingetragen.</p>';
const saeulen = (l, hoechst = Math.max(1, ...l.map(x => x.n))) => `<div class="a-saeulen">${l.map(x => `<div>${x.n || ''}<div class="f"><i style="height:${100 * x.n / hoechst}%"></i></div><span>${x.t}</span></div>`).join('')}</div>`;
// Nur Geräte, die vorkommen, sonst wird die Zeile zu voll
const genutzt = zub => { const i = zub ? GNAMEN.map((_, i) => i).filter(i => zub[i]) : []; return [i.map(x => GNAMEN[x]), i.map(x => FARBEN.geraet[GNAMEN[x]]), zub && i.map(x => zub[x])]; };
const teile = t => [['Nährwerte', ['Eiweiß', 'Kohlenh.', 'Fett'], FARBEN.oben, t.oben], ['Herkunft', ['Pflanzlich', 'Beilage', 'Milch, Ei', 'Tierisch'], FARBEN.unten, t.unten], ['Geräte', ...genutzt(t.zub)]].filter(x => x[3])
  .map(([h, n, f, w]) => `<div><h3>${h}</h3><div class="a-teile${n.length > 3 ? ' vier' : ''}">${n.map((x, i) => `<span><i style="background:${f[i]}"></i>${x}<b>${proz(w[i], 1)}</b></span>`).join('')}</div></div>`).join('');
const wochentage = l => WT.map((t, i) => ({ t, n: l.filter(k => (k.d.getDay() + 6) % 7 === i).length })), staerkster = l => l.reduce((a, b) => b.n > a.n ? b : a);
const geraete = l => [...GERAETE, [KALT, 'kalt']].map(([z, i]) => [z, i, l.filter(k => k.g.zub.includes(z) || z === KALT && !k.g.zub.length && !k.g.unbekannt && k.g.anteile).length]);
const haeufigste = l => { const drei = [...l].sort((a, b) => b[2] - a[2]).slice(0, 3); return l.filter(x => drei.includes(x)); }; // die Kachel hat Platz für drei
const geraetIkon = (z, i) => `<svg class="a-i" role="img" aria-label="${z}"><use href="#i-${i}"/></svg>`;

/* ---------- Kacheln: kleine Übersicht (k). Fenster: Einzelheiten beim Antippen (d), Satz in der Fußzeile (f) ---------- */
const W = { top: 'immer', jahr: 0 };
const KACHELN = {
  topf: { t: 'Sammeltopf', k: () => `<div class="a-in a-topfin">${topfBild(topf(KOCH))}</div>`,
    d: () => `<div class="a-pot">${topfBild(topf(KOCH))}</div>${teile(topf(KOCH))}${KOCH.length ? `<div><h3>Zuletzt hineingekommen</h3><div class="a-li">${KOCH.slice(-3).reverse().map((k, i) => `<div>${bi(k.g)}<span class="n">${name(k.g)}<br><small>${datum(k.d)}</small></span><button class="a-raus" data-raus="${KOCH.length - 1 - i}" aria-label="${sicher(k.g.name)} herausnehmen">${ikon('x')}</button></div>`).join('')}</div></div>` : ''}`,
    f: () => KOCH.length ? `${KOCH.length} ${gerichte(KOCH.length)} vereint. Mit dem x nimmst du eins heraus, auch aus dem Kalender.` : 'Der Topf ist leer.' },
  zahl: { t: 'Gekocht', k: () => { const n = imMonat(MONATE[11].j, MONATE[11].m).length; return `<div class="a-in"><div><div class="a-gr">${KOCH.length}</div><small>${gerichte(KOCH.length)}</small></div><div><b>${n}</b> <small>im ${MONATE[11].lang}</small></div></div>`; },
    d: () => { const j = imJahr(JAHR), seit = Math.min(tageVor(new Date(JAHR, 0, 1)), KOCH.length ? tageVor(KOCH[0].d) : 0) + 1; return `<div class="a-drei">${wert(KOCH.length, 'insgesamt')}${wert(j.length, `im Jahr ${JAHR}`)}${wert((j.length / Math.max(1, seit / 7)).toFixed(1).replace('.', ','), 'pro Woche')}</div><div><h3>Gerichte je Monat</h3>${saeulen(MONATE.map(m => ({ t: m.kurz, n: imMonat(m.j, m.m).length })))}</div><div><h3>Zuletzt gekocht</h3><div class="a-li">${KOCH.slice(-4).reverse().map(k => zeile(k.g, `${bi(k.g)}<span class="n">${name(k.g)}</span><small class="a-le">${datum(k.d)}</small>`)).join('')}</div></div>`; },
    f: () => KOCH.length ? `${GEKOCHT.size} ${GEKOCHT.size === 1 ? 'verschiedenes' : 'verschiedene'} ${gerichte(GEKOCHT.size)} seit ${monatJahr(KOCH[0].d)}.` : '' },
  top: { t: 'Top 10', k: () => `<div class="a-in">${rangliste(KOCH).slice(0, 6).map(([g, n], i) => `<div class="a-zl"><span class="a-eng"><small>${i + 1}</small> ${sicher(g.name)}</span><b>${n}</b></div>`).join('')}</div>`,
    seg: () => ['top', [['30 Tage', 'monat'], [String(JAHR), 'jahr'], ['Immer', 'immer']]],
    d: () => rang(rangliste(W.top === 'immer' ? KOCH : W.top === 'jahr' ? imJahr(JAHR) : KOCH.filter(k => tageVor(k.d) < 30)).slice(0, 10)),
    f: () => 'So oft gekocht. Gelöschte Karten zählen weiter.' },
  ern: { t: 'Ernährung', neben: () => 'in %', k: () => { const z = ernZahl(KOCH), n = ernSumme(z); return `<div class="a-in">${n ? stapel(z) : ''}<div class="a-leg">${z.map(([e, x]) => `<span>${ernIkon(e)}${n ? Math.round(100 * x / n) : 0}</span>`).join('')}</div></div>`; },
    d: () => { const z = ernZahl(KOCH), n = ernSumme(z), h = Math.max(1, ...MONATE.map(m => imMonat(m.j, m.m).length)); return `<div>${n ? stapel(z) : ''}</div><div class="a-li">${z.map(([e, x]) => `<div>${ernIkon(e)}<span class="n">${e}</span><span class="z">${proz(x, n)} <small>${x} mal</small></span></div>`).join('')}</div><div><h3>Verlauf je Monat</h3><div class="a-saeulen">${MONATE.map(m => { const l = imMonat(m.j, m.m); return `<div>${l.length || ''}<div class="f">${ernZahl(l).filter(x => x[1]).reverse().map(([e, x]) => `<i class="${ernKl(e)}" style="height:${94 * x / h}%"></i>`).join('')}</div><span>${m.kurz}</span></div>`; }).join('')}</div></div>`; },
    f: () => { const z = ernZahl(KOCH); return `${proz(z[0][1] + z[1][1], ernSumme(z))} waren ohne Fleisch und Fisch.`; } },
  lange: { t: 'Lange nicht gekocht', k: () => { const l = lange(); return `<div class="a-in">${l.length ? l.slice(0, 3).map(([g, x]) => `<div class="a-lz">${bi(g)}<span class="a-eng">${sicher(g.name)}</span><small>${her(tageVor(x))}</small></div>`).join('') : '<small>Alles Gekochte ist höchstens zwei Wochen her.</small>'}</div>`; },
    d: () => { const l = lange(); return l.length ? `<div class="a-li hoch">${l.slice(0, 8).map(([g, x]) => zeile(g, `${bi(g)}<span class="n">${sicher(g.name)}</span><small class="a-le">${her(tageVor(x))}</small>`)).join('')}</div>` : '<p class="a-le">Alles Gekochte ist höchstens zwei Wochen her.</p>'; },
    f: () => lange().length ? 'Antippen öffnet das Rezept.' : '' },
  nie: { t: 'Ausprobiert', k: () => KARTEN.length ? '<div class="a-punkte"></div>' : '<div class="a-in"><small>Keine Rezepte da.</small></div>',
    d: () => { const l = nie(); return `${KARTEN.length ? '<div class="a-punkte gross-p"></div>' : ''}<div><h3>Noch nie gekocht: ${l.length}</h3><div class="a-marken">${l.map(g => `<button data-rezept="${sicher(g.k.datei)}">${ernIkon(g.ern)}<span>${sicher(g.name)}</span></button>`).join('')}</div></div>`; },
    f: () => `${proz(KARTEN.length - nie().length, KARTEN.length)} deiner Rezepte hast du ausprobiert.` },
  ger: { t: 'Geräte', titel: 'Geräte und Zeit', neben: () => `${stunden(KOCH)} Std.`, k: () => { const l = haeufigste(geraete(KOCH).slice(0, -1)), h = Math.max(1, ...l.map(x => x[2])); return `<div class="a-in"><div class="a-zb">${l.map(([z, i, n]) => `${geraetIkon(z, i)}<i style="width:${100 * n / h}%"></i><span>${n}</span>`).join('')}</div></div>`; },
    d: () => { const l = geraete(KOCH), h = Math.max(1, ...l.map(x => x[2])), mit = KOCH.filter(k => k.g.zeit), nz = [...new Set(mit.map(k => k.g))].sort((a, b) => a.zeit - b.zeit), e = nz[nz.length - 1]; return `<div class="a-drei">${wert(stunden(KOCH) + ' Std.', 'insgesamt')}${wert((mit.length ? Math.round(summe(mit, k => k.g.zeit) / mit.length) : 0) + ' min', 'im Schnitt')}${wert(proz(mit.filter(k => k.g.zeit <= 30).length, mit.length), 'bis 30 min')}</div><div class="a-li">${l.map(([z, i, n]) => `<div>${geraetIkon(z, i)}<span class="n">${z}</span><span class="z">${n}<small> mal</small></span><span class="a-sl"><i style="width:${100 * n / h}%"></i></span></div>`).join('')}</div>${e ? `<div class="a-drei zwei">${wert(sicher(nz[0].name), `am schnellsten, ${nz[0].zeit} min`, 1)}${wert(sicher(e.name), `am längsten, ${e.zeit} min`, 1)}</div>` : ''}`; },
    f: () => 'Gezählt wird die Gesamtzeit aus den Karten.' },
  tage: { t: 'Kochtage', k: () => { const l = wochentage(KOCH), h = Math.max(1, ...l.map(x => x.n)); return `<div class="a-wt">${l.map(x => `<div><div class="f"><i style="height:${100 * x.n / h}%"></i></div><span>${x.t}</span></div>`).join('')}</div>`; },
    d: () => { const s = serie(); return `<div class="a-drei">${wert(s.akt, 'Wochen in Folge')}${wert(s.best, 'längste Serie')}${wert(new Set(KOCH.map(k => k.tag)).size, 'Tage gekocht')}</div><div><h3>Gerichte je Wochentag</h3>${saeulen(wochentage(KOCH))}</div>`; },
    f: () => `Am meisten kochst du am ${WTL[WT.indexOf(staerkster(wochentage(KOCH)).t)]}. Eine Woche zählt ab einem Gericht.` },
  jahr: { t: 'Jahresrückblick', k: () => { const j = imJahr(JAHR), l = MONATE.map(m => imMonat(m.j, m.m).length), h = Math.max(1, ...l); return `<div class="a-in"><div><div class="a-mi">${JAHR}</div><div class="a-eng"><b>${j.length}</b> <small>${gerichte(j.length)},</small> <b>${stunden(j)}</b> <small>Std.</small></div></div><div class="a-wt a-breit">${MONATE.map((m, i) => `<div><div class="f"><i style="height:${100 * l[i] / h}%"></i></div><span>${m.kurz}</span></div>`).join('')}</div></div>`; },
    seg: () => { const l = [...new Set([...KOCH.map(k => k.j), JAHR])].slice(-4); return l.length > 1 && ['jahr', l.map(j => [String(j), j])]; },
    d: () => { const l = imJahr(W.jahr), vor = new Set(KOCH.filter(k => k.j < W.jahr).map(k => k.g)), neu = new Set(l.map(k => k.g).filter(g => !vor.has(g))).size, mo = staerkster(Array.from({ length: 12 }, (_, m) => ({ n: imMonat(W.jahr, m).length, m }))), z = ernZahl(l), g = rangliste(l)[0], wo = staerkster(wochentage(l));
      return l.length ? `<div class="a-pot klein">${topfBild(topf(l))}</div><div class="a-drei">${wert(l.length, gerichte(l.length))}${wert(stunden(l) + ' Std.', 'gekocht')}${wert(neu, 'neu probiert')}</div><div class="a-drei zwei">${wert(sicher(g[0].name), `Lieblingsgericht, ${g[1]} mal`, 1)}${wert(WTL[WT.indexOf(wo.t)], `liebster Kochtag, ${wo.n} mal`, 1)}${wert(new Date(W.jahr, mo.m, 1).toLocaleDateString('de-DE', { month: 'long' }), `stärkster Monat, ${mo.n} ${gerichte(mo.n)}`, 1)}${wert(proz(z[0][1] + z[1][1], ernSumme(z)), 'ohne Fleisch und Fisch', 1)}</div>` : '<p class="a-le">In diesem Jahr ist noch nichts eingetragen.</p>'; },
    f: () => 'Alles aus einem Jahr auf einer Seite.' },
};
// Verteilt a Punkte: gleicher Abstand auf beiden Bahnen und dazwischen, innen ohne erkennbare Reihen. Ergebnis je Größe gemerkt
const verteilt = new Map();
function verteile(b, h, a, frei, bahn) {
  const wie = [b, h, a].join(); if (verteilt.has(wie)) return verteilt.get(wie);
  const mx = b / 2, my = h / 2, eng = Math.min(mx, my) - frei; let r = 2, s, aussen, innen, ri, hb, hh;
  for (let n = 0; n < 12; n++) {
    ri = frei + r; hb = mx - r; hh = my - r; aussen = bahn(hb, hh, Math.min(14, hb, hh)); innen = bahn(ri, ri, ri);
    const um = aussen.lang + innen.lang, flaeche = 4 * hb * hh - Math.PI * ri * ri; let u = 1, o = 400;
    for (let i = 0; i < 40; i++) { s = (u + o) / 2; if (um / s + Math.max(0, flaeche - um * s / 2) / (.866 * s * s) > a) u = s; else o = s; }
    r = (r + Math.max(.8, Math.min(6.5, s * .32, eng / 4.4))) / 2;
  }
  const n1 = Math.min(a, Math.round(aussen.lang / s)), n2 = Math.min(a - n1, Math.round(innen.lang / s)), frei2 = a - n1 - n2, fest = [];
  for (const [x, n] of [[aussen, n1], [innen, n2]]) for (let i = 0; i < n; i++) fest.push(x.punkt((i + .5) * x.lang / n));
  // Start gestreut, dann stoßen sich die Punkte gegenseitig ab, bis alle ähnlich viel Platz haben
  const drin = ([x, y]) => Math.hypot(x, y) > ri + s * .5 && Math.abs(x) < hb - s * .4 && Math.abs(y) < hh - s * .4, halton = (i, q) => { let f = 1, e = 0; while (i) { f /= q; e += f * (i % q); i = Math.floor(i / q); } return e; };
  const lose = []; for (let i = 1; lose.length < frei2 && i < 1e5; i++) { const p = [(halton(i, 2) * 2 - 1) * hb, (halton(i, 3) * 2 - 1) * hh]; if (drin(p) || i > 5e4) lose.push(p); }
  const alle = [...lose, ...fest], weit = s * 1.75;
  for (let n = 0; n < 260 && lose.length; n++) {
    const kraft = s * .22 * (1 - n / 300);
    for (let i = 0; i < lose.length; i++) {
      const p = lose[i]; let fx = 0, fy = 0;
      for (const q of alle) { const u = p[0] - q[0], v = p[1] - q[1]; if (q === p || u > weit || u < -weit || v > weit || v < -weit) continue; const d = Math.hypot(u, v) || .01; if (d < weit) { const f = (1 - d / weit) ** 2 / d; fx += u * f; fy += v * f; } }
      p[0] += fx * kraft * 2; p[1] += fy * kraft * 2;
      const d = Math.hypot(p[0], p[1]), nah = ri + r; if (d < nah) { p[0] *= nah / d; p[1] *= nah / d; }
      p[0] = Math.max(r - hb, Math.min(hb - r, p[0])); p[1] = Math.max(r - hh, Math.min(hh - r, p[1]));
      const ex = Math.abs(p[0]) - hb + 14, ey = Math.abs(p[1]) - hh + 14, ed = Math.hypot(ex, ey), em = 14 - r; if (ex > 0 && ey > 0 && ed > em) { p[0] -= Math.sign(p[0]) * ex * (1 - em / ed); p[1] -= Math.sign(p[1]) * ey * (1 - em / ed); } // runde Ecken
    }
  }
  const e = { r, pl: [...fest, ...lose].map(([x, y]) => [mx + x, my + y]) }; verteilt.set(wie, e); return e;
}
// Ausprobiert: ein Punkt je Gericht füllt die ganze Fläche, in der Mitte der Ring. Punkte und Ring laufen gleich herum, oben beginnend
function zeichnePunkte(k) {
  const b = k.clientWidth, h = k.clientHeight, a = KARTEN.length, n = a - nie().length; if (!b || !h || !a) return;
  const mx = b / 2, my = h / 2, R = Math.min(b * .285, h * .33), frei = R + Math.max(4, R * .12);
  // Zwei feste Bahnen: eine am Rand der Kachel, eine eng um den Ring. Dazwischen verteilen sich die übrigen Punkte locker, siehe verteile()
  const bahn = (hb, hh, e) => { const g = 2 * (hb - e), v = 2 * (hh - e), q = Math.PI * e / 2; return { lang: 2 * (g + v) + 4 * q, punkt(s) {
    // Strecke s ab oben Mitte, im Uhrzeigersinn
    for (const [l, f] of [[g / 2, t => [t, -hh]], [q, t => [g / 2 + e * Math.sin(t / e), -v / 2 - e * Math.cos(t / e)]], [v, t => [hb, t - v / 2]], [q, t => [g / 2 + e * Math.cos(t / e), v / 2 + e * Math.sin(t / e)]], [g, t => [g / 2 - t, hh]], [q, t => [-g / 2 - e * Math.sin(t / e), v / 2 + e * Math.cos(t / e)]], [v, t => [-hb, v / 2 - t]], [q, t => [-g / 2 - e * Math.cos(t / e), -v / 2 - e * Math.sin(t / e)]], [g / 2, t => [t - g / 2, -hh]]]) { if (s <= l + 1e-6) return f(e || l ? s : 0); s -= l; }
    return [0, -hh]; } }; };
  const { pl, r } = verteile(b, h, a, frei, bahn);
  const w = ([x, y]) => (Math.atan2(x - mx, my - y) + 2 * Math.PI) % (2 * Math.PI); pl.sort((p, q) => w(p) - w(q));
  const dick = Math.max(4, R * .15), rr = R - dick / 2, luecke = dick * 1.7 / rr, pkt = t => `${mx + rr * Math.sin(t)} ${my - rr * Math.cos(t)}`;
  const bogen = (von, bis, kl) => { const lang = Math.max(.001, bis - von - luecke), s = (von + bis - lang) / 2; return `<path class="${kl}" stroke-width="${dick}" d="M${pkt(s)}A${rr} ${rr} 0 ${lang > Math.PI ? 1 : 0} 1 ${pkt(s + lang)}"/>`; };
  const t = 2 * Math.PI * n / a, ring = n === 0 || n === a ? `<circle class="voll${n ? ' an' : ''}" cx="${mx}" cy="${my}" r="${rr}" stroke-width="${dick}"/>` : bogen(0, t, 'an') + bogen(t, 2 * Math.PI, '');
  k.innerHTML = `<svg role="img" aria-label="${n} von ${a} Gerichten ausprobiert">${pl.map(([x, y], i) => `<circle class="p${i < n ? ' an' : ''}" cx="${x}" cy="${y}" r="${r}"/>`).join('')}${ring}<text x="${mx}" y="${my + R * .1}" font-size="${R * .56}">${n}</text><text class="u" x="${mx}" y="${my + Math.max(R * .45, R * .1 + 10)}" font-size="${Math.max(9.5, R * .27)}">von ${a}</text></svg>`;
}

const punkte = () => { for (const k of document.querySelectorAll('.a-punkte')) zeichnePunkte(k); };
let offen = '', weg = null;
function zeichne() {
  lies(); const leer = !KOCH.length;
  $('seit').textContent = leer ? '' : 'seit ' + KOCH[0].d.toLocaleDateString('de-DE', { month: 'short', year: 'numeric' });
  feld.classList.toggle('leer-a', leer);
  if (leer) {
    feld.innerHTML = `<div class="leer"><div class="a-pot">${topfBild(topf([]))}</div><b>Noch nichts gekocht</b>Trage Gerichte in den Kalender ein: lange auf ein Rezept drücken, oder beim Kochen die Stoppuhr mit dem grünen Haken beenden.<button class="gross">Zu den Rezepten</button></div>`;
    feld.querySelector('button').addEventListener('click', zuRezepten); return;
  }
  feld.innerHTML = Object.entries(KACHELN).map(([id, k]) => `<button class="a-k" style="grid-area:${id}" data-k="${id}"><h2>${k.t}<span>${k.neben ? k.neben() : ''}${ikon('vor')}</span></h2>${k.k()}</button>`).join('');
  passeAn();
}
// Bei wenig Höhe zeigen die Listen in den Kacheln eine Zeile weniger
function passeAn() { if (!feld.clientHeight) return; feld.classList.toggle('niedrig', innerWidth < 900 && feld.clientHeight < 560); punkte(); }
function fuelle(weich) {
  const k = KACHELN[offen], s = k.seg?.(), inhalt = $('in');
  $('titel').textContent = k.titel || k.t; $('text').textContent = k.f(); $('holen').hidden = !weg;
  $('seg').hidden = !s; if (s) segment($('seg'), s[1], W[s[0]], w => { if (W[s[0]] === w) return; W[s[0]] = w; fuelle(true); });
  inhalt.innerHTML = k.d(); punkte();
  if (weich) inhalt.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
}
feld.addEventListener('click', e => {
  const b = e.target.closest('[data-k]'); if (!b) return;
  offen = b.dataset.k; weg = null; W.jahr = JAHR; oeffne(d); fuelle(); $('in').scrollTop = 0;
});
$('in').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.rezept) { const r = KARTEN.find(x => x.k.datei === b.dataset.rezept); if (r) { d.close(); zeige(r); } return; }
  if (!b.dataset.raus) return;
  const k = KOCH[+b.dataset.raus]; weg = [k.tag, k.g.k.datei, kalender()[k.tag]?.[k.g.k.datei] ?? k.g.name];
  trageEin(weg[0], [[weg[1]]], false); neu();
});
// Nach dem Herausnehmen: Kacheln und Fenster frisch. War es das letzte Gericht, bleibt das Fenster offen, damit „Rückgängig“ geht
const neu = () => { zeichne(); fuelle(true); };
$('holen').addEventListener('click', () => { if (weg) trageEin(weg[0], [[weg[1], weg[2]]], true); weg = null; neu(); });
addEventListener('resize', passeAn);
return { zeichne, ergaenze };
}
