// Rundgang durch die App und die Hilfe hinter dem Fragezeichen bei den Einstellungen.
// Der Rundgang zeigt die echte App: Sie wechselt selbst die Bereiche, alles außer der erklärten Stelle wird dunkler, daneben steht ein kurzer Text.
// Antippen lässt sich dabei nur dieser Text, es wird also nichts verstellt.
const $ = id => document.getElementById(id);

/* ---------- Hilfe: Überschrift, Symbol, Zeilen [Symbol, Name, Erklärung] ---------- */
const HILFE = [
  ['Die Leiste unten', 'haus', [
    ['buch', 'Rezepte', 'Alle deine Rezepte. Nochmal antippen zeigt Filter, Favoriten und Suche.'],
    ['kalender', 'Kalender', 'Was du wann gekocht hast. Nochmal antippen zeigt die Auswertung.'],
    ['stern', 'Was koche ich?', 'Schlägt dir ein Gericht vor.'],
    ['korb', 'Einkaufswagen', 'Zutaten für deine ausgewählten Rezepte. Nochmal antippen zeigt Senden und Leeren.'],
    ['rad', 'Einstellungen', 'Dropbox und Rezepte hinzufügen. Nochmal antippen zeigt das Fragezeichen mit dieser Hilfe.'],
    ['plus', 'Schneller', 'Statt zweimal zu tippen, kannst du einen Knopf auch lange drücken.'],
  ]],
  ['Rezepte', 'buch', [
    ['karte', 'Öffnen', 'Tippe auf ein Rezept.'],
    ['kalender', 'Eintragen', 'Drücke lange auf ein Rezept und wähle Gestern, Heute, Morgen oder einen anderen Tag.'],
    ['herz', 'Favorit', 'Tippe auf das Herz. In der Balkenansicht wischst du nach links.'],
    ['korb', 'Einkaufen', 'Tippe auf den Einkaufswagen. In der Balkenansicht wischst du nach rechts.'],
    ['balken', 'Ansicht', 'Oben rechts wechselst du zwischen Kacheln und Balken.'],
    ['ab', 'Sortieren', 'Tippe rechts über den Rezepten auf die Sortierung, zum Beispiel „A bis Z“.'],
  ]],
  ['Filter und Suche', 'filter', [
    ['filter', 'Filter', 'Tippe zweimal auf „Rezepte“ und dann auf das Filterzeichen. Wähle Gang, Ernährung, Zeit, Gerät und Zutaten.'],
    ['such', 'Suche', 'Die Lupe sitzt ganz oben über „Rezepte“. Suche nach Namen oder Zutaten.'],
    ['x', 'Einen Filter entfernen', 'Tippe ihn unten über der Leiste an.'],
    ['filterweg', 'Alle entfernen', 'Tippe rechts daneben auf dieses Zeichen. Danach kannst du sie kurz zurückholen.'],
  ]],
  ['Was koche ich?', 'stern', [
    ['stern', 'Ein Gericht', 'Wähle, worauf du Lust hast, und lass dir etwas vorschlagen. Ohne Auswahl ist alles möglich.'],
    ['proteinquelle', '3 in 1', 'Stellt aus drei Rezepten ein Essen zusammen: Kohlenhydrate, Beilage und Proteinquelle.'],
    ['plus', 'Hab ich', 'Trage ein, was du zu Hause hast. Passende Rezepte kommen zuerst.'],
    ['wurf', 'Anderer Vorschlag', 'Würfelt neu.'],
    ['kacheln', 'Alle anzeigen', 'Zeigt bei „Ein Gericht“ alle passenden Rezepte.'],
  ]],
  ['Im offenen Rezept', 'karte', [
    ['kalender', 'Kalender', 'Trägt das Rezept für einen Tag ein.'],
    ['korb', 'Einkaufen', 'Zeigt die Zutaten und legt sie in den Einkaufswagen.'],
    ['such', 'Größer', 'Tippe auf „Größer“ oder direkt auf die Karte.'],
    ['mittel', 'Timer', 'Drehe am Ring oder tippe auf eine Zahl, dann auf Start. Er klingelt nur, solange die App offen ist.'],
    ['start', 'Stoppuhr', 'Misst, wie lange du brauchst.'],
    ['ok', 'Grüner Haken', 'Speichert die Zeit und trägt das Rezept für heute in den Kalender ein.'],
    ['zurueck', 'Schließen', 'Tippe auf den Pfeil oder wische die Karte weg.'],
  ]],
  ['Einkaufswagen', 'korb', [
    ['ok', 'Abhaken', 'Haken weg heißt: Das hast du schon.'],
    ['haus', 'Meist im Haus', 'Wische eine Zutat nach links, wenn du sie fast immer da hast, zum Beispiel Salz.'],
    ['vor', 'Menge ändern', 'Tippe auf den Namen der Zutat.'],
    ['pon', 'An Pon senden', 'Schickt die Liste an die App Pon. Dafür brauchst du auf dem iPhone den Kurzbefehl „Rezept an Pon“.'],
    ['bombe', 'Leeren', 'Leert den Einkaufswagen. Das kannst du kurz rückgängig machen.'],
  ]],
  ['Kalender und Auswertung', 'kalender', [
    ['kalender', 'Tag ansehen', 'Tippe auf einen Tag. Darunter stehen die Gerichte.'],
    ['x', 'Herausnehmen', 'Tippe neben dem Gericht auf das x.'],
    ['tausch', 'Blättern', 'Wische zur Seite oder tippe auf die Pfeile.'],
    ['auswertung', 'Auswertung', 'Zeigt, was du oft und was du lange nicht gekocht hast. Tippe auf ein Feld, um mehr zu sehen.'],
  ]],
  ['Zeichen auf den Rezepten', 'vegan', [
    ['vegan', 'Vegan', 'Grünes Blatt.', 'e1'], ['vegan', 'Vegetarisch', 'Gelbes Blatt.', 'e2'], ['fleisch', 'Fleisch', 'Rotbraune Keule.', 'e3'], ['fisch', 'Fisch', 'Blauer Fisch.', 'e4'],
    ['protein', 'Protein', 'Ein Arm: mehr als 30 % Protein. Zwei Arme: mehr als 40 %.', 'e5'],
    ['neustart', '45 min (75)', 'So lange arbeitest du, in Klammern die gesamte Zeit.'],
  ]],
  ['Häufige Fragen', 'such', [
    ['ordnerneu', 'Wie kommen neue Rezepte in die App?', 'Lege die Rezeptkarte als PDF in deinen Dropbox-Ordner „Rezepte“ oder wähle sie in den Einstellungen aus.'],
    ['neu', 'Ein neues Rezept fehlt noch?', 'Ziehe die Rezepte ganz oben nach unten. Mit Dropbox holt die App dann alles Neue.'],
    ['bombe', 'Wie lösche ich ein Rezept?', 'Lösche die Karte im Dropbox-Ordner „Rezepte“. Beim nächsten Abgleich verschwindet sie auch hier.'],
    ['haus', 'Geht die App ohne Internet?', 'Ja. Nur der Abgleich mit Dropbox braucht Internet.'],
    ['karte', 'Neues iPhone?', 'Lege die App dort auf den Home-Bildschirm und verbinde dieselbe Dropbox. Dann ist alles wieder da.'],
  ]],
];

export function hilfe({ el, ikon, geheZu, menueOffen, rezept, balken, zeige, schliesseRezept, merke, erinnere }) {
  /* ---------- Hilfe ---------- */
  const zeichen = (name, farbe) => { const i = el('span', { class: 'h-i' + (name === 'pon' ? ' bunt' : '') + (['vegan', 'fleisch', 'fisch', 'protein', 'proteinquelle'].includes(name) ? ' voll' : '') }, ikon(name)); if (farbe) i.style.color = `var(--${farbe})`; return i; };
  function zeichneHilfe() {
    const teile = HILFE.map(([titel, bild, zeilen], n) => {
      const inhalt = el('div', { class: 'h-in', id: 'h-in' + n, role: 'region', 'aria-label': titel }, el('div', {}, ...zeilen.map(([i, name, text, farbe]) => el('div', { class: 'h-z' }, zeichen(i, farbe), el('div', {}, el('b', { text: name }), el('p', { text }))))));
      const kopf = el('button', { class: 'h-k', 'aria-expanded': 'false', 'aria-controls': 'h-in' + n, klick: () => {
        const auf = kopf.getAttribute('aria-expanded') !== 'true';
        for (const t of teile) { const an = t === teil && auf; t.classList.toggle('auf', an); t.firstChild.setAttribute('aria-expanded', String(an)); }
        // Sobald alles seine Höhe hat: das Aufgeklappte ganz zeigen, auf jeden Fall aber seine Überschrift
        if (auf) setTimeout(() => {
          const l = $('hilfeListe').getBoundingClientRect(), t = teil.getBoundingClientRect(), weg = t.top < l.top ? t.top - l.top : Math.max(0, Math.min(t.bottom - l.bottom, t.top - l.top));
          if (weg) $('hilfeListe').scrollBy({ top: weg, behavior: 'smooth' });
        }, 300);
      } }, zeichen(bild), el('b', { text: titel }), ikon('ab'));
      const teil = el('div', { class: 'box h-teil' }, kopf, inhalt);
      return teil;
    });
    $('hilfeListe').replaceChildren(...teile);
  }
  zeichneHilfe();

  /* ---------- Rundgang ---------- */
  // wo: Bereich, raupe: aufgeklappter Knopf, ziel: Stellen, die hell bleiben, rund: Rundung der hellen Stelle
  const sichtbar = n => n && !n.closest('[hidden]') && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
  const erste = s => [...document.querySelectorAll(s)].filter(sichtbar).slice(0, 1);
  const alles = s => [...document.querySelectorAll(s)].filter(sichtbar);
  const SCHRITTE = [
    { wo: 'rezepte', titel: 'Willkommen', text: 'Ich zeige dir kurz die wichtigsten Knöpfe. Das dauert etwa eine Minute.' },
    { wo: 'rezepte', wenn: () => !rezept(), ziel: () => erste('#l-rezepte .gross'), rund: 27, titel: 'Deine Rezepte', text: 'Hier erscheinen deine Rezepte. Verbinde zuerst deine Dropbox oder füge Rezeptkarten hinzu.' },
    { wo: 'rezepte', wenn: rezept, ziel: () => erste('#l-rezepte .kz,#l-rezepte .wz'), rund: 24, titel: 'Ein Rezept', text: () => 'Antippen öffnet es. Langes Drücken trägt es in den Kalender ein. ' + (balken() ? 'Nach links wischen: Favorit. Nach rechts wischen: Einkaufen.' : 'Mit dem Herz wird es Favorit, mit dem Wagen kaufst du ein.') },
    { wo: 'rezepte', wenn: rezept, ziel: () => erste('#s-rezepte [data-ansicht]'), rund: 99, titel: 'Kacheln oder Balken', text: 'Hier wechselst du die Ansicht. Balken sind kleiner, so passen mehr Rezepte auf den Bildschirm.' },
    { wo: 'rezepte', raupe: 'filter', ziel: () => [$('rezepteKnopf'), $('mFilter'), $('mFav'), $('haupt')], rund: 99, titel: 'Nochmal antippen', text: 'Tippe nochmal auf „Rezepte“ oder drücke lange. Von unten nach oben: Filter, Favoriten und Suche.' },
    { wo: 'rezepte', rezept: true, wenn: rezept, ziel: () => alles('#koche,#korb,#zoom'), rund: 99, titel: 'Im Rezept', text: 'Hier trägst du das Rezept in den Kalender ein, kaufst die Zutaten ein oder machst die Karte größer.' },
    { wo: 'rezepte', rezept: true, wenn: () => rezept() && !matchMedia('(orientation:landscape) and (max-height:599px)').matches, ziel: () => alles('#uhr'), rund: 28, titel: 'Timer und Stoppuhr', text: 'Drehe am Ring für den Timer. Die Stoppuhr misst deine Kochzeit, der grüne Haken speichert sie.' },
    { wo: 'kalender', raupe: 'kalender', ziel: () => [$('kalenderKnopf'), $('mAus')], rund: 99, titel: 'Kalender', text: 'Hier siehst du, was du wann gekocht hast. Nochmal antippen führt zur Auswertung.' },
    { wo: 'kochen', ziel: () => alles('.unten>[data-tab=kochen]'), rund: 99, titel: 'Was koche ich?', text: 'Keine Idee? Wähle aus, worauf du Lust hast, und lass dir ein Gericht vorschlagen.' },
    { wo: 'wagen', raupe: 'wagen', ziel: () => [$('wagenKnopf'), $('mPon'), $('mLeer')], rund: 99, titel: 'Einkaufswagen', text: 'Hier sammeln sich die Zutaten. Nochmal antippen: an die App Pon senden oder den Wagen leeren.' },
    { wo: 'einst', raupe: 'einst', ziel: () => [$('einstKnopf'), $('mHilfe')], rund: 99, titel: 'Alles nachlesen', text: 'Hinter dem Fragezeichen findest du die Hilfe und diesen Rundgang. Tippe dafür nochmal auf die Einstellungen.' },
  ];
  const huelle = $('rundgang'), dunkel = $('rgDunkel'), ring = $('rgRing'), karte = $('rgKarte'), LUFT = 6;
  let liste = [], nr = -1, bild = 0, zeit = 0, loch = null, platz = null, wechsel = 0, vorher = null;
  const ruhe = ms => new Promise(ok => setTimeout(ok, ms));

  // Die helle Stelle umschließt alle Ziele, auch während sie sich noch bewegen
  function zielRechteck() {
    const r = (liste[nr].ziel?.() || []).map(n => { const q = n.getBoundingClientRect(), p = n.classList.contains('perle') ? 10 : 0; return [q.left + p, q.top + p, q.right - p, q.bottom - p]; });
    if (!r.length) return null;
    const oben = $('oben').offsetHeight, x = Math.max(4, Math.min(...r.map(q => q[0])) - LUFT), y = Math.max(oben, Math.min(...r.map(q => q[1])) - LUFT);
    const b = Math.min(innerWidth - 4, Math.max(...r.map(q => q[2])) + LUFT) - x, h = Math.min(innerHeight - 4, Math.max(...r.map(q => q[3])) + LUFT) - y;
    return b > 8 && h > 8 ? { x, y, b, h, r: Math.min(liste[nr].rund + LUFT, b / 2, h / 2) } : null;
  }
  // Der Text steht unter oder über der hellen Stelle, quer auch daneben. Ohne Ziel steht er in der Mitte
  function kartenPlatz(l) {
    const w = karte.offsetWidth, h = karte.offsetHeight, o = $('oben').offsetHeight + 6, u = innerHeight - 14, abstand = 14, rand = 12;
    const links = x => Math.max(rand, Math.min(innerWidth - w - rand, x)), hoehe = y => Math.max(o, Math.min(u - h, y));
    if (!l) return { x: (innerWidth - w) / 2, y: hoehe((innerHeight - h) / 2) };
    const mitte = links(l.x + l.b / 2 - w / 2), unter = l.y + l.h + abstand, ueber = l.y - abstand - h;
    if (unter + h <= u) return { x: mitte, y: unter };
    if (ueber >= o) return { x: mitte, y: ueber };
    const y = hoehe(l.y + l.h / 2 - h / 2);
    if (l.x + l.b + abstand + w <= innerWidth - rand) return { x: l.x + l.b + abstand, y };
    if (l.x - abstand - w >= rand) return { x: l.x - abstand - w, y };
    return { x: mitte, y: l.y > innerHeight - l.y - l.h ? o : hoehe(u) };
  }
  function male(jetzt) {
    const teil = 1 - Math.exp(-Math.min(50, jetzt - zeit) / 85); zeit = jetzt; bild = requestAnimationFrame(male);
    if (!wechsel) {
      const z = zielRechteck(), p = kartenPlatz(z), naeher = (a, b) => { for (const k in b) a[k] += (b[k] - a[k]) * teil; };
      if (z) loch ? naeher(loch, z) : loch = { x: z.x + z.b / 2, y: z.y + z.h / 2, b: 0, h: 0, r: 0 };
      else if (loch) { naeher(loch, { x: loch.x + loch.b / 2, y: loch.y + loch.h / 2, b: 0, h: 0, r: 0 }); if (loch.b < 1) loch = null; }
      platz ? naeher(platz, p) : platz = p;
    }
    const l = loch || { x: 0, y: 0, b: 0, h: 0, r: 0 }, r = Math.max(0, Math.min(l.r, l.b / 2, l.h / 2)), a = (x, y) => `A${r} ${r} 0 0 1 ${x} ${y}`;
    dunkel.style.clipPath = `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0Z` + (l.b > 1 ? `M${l.x + r} ${l.y}H${l.x + l.b - r}${a(l.x + l.b, l.y + r)}V${l.y + l.h - r}${a(l.x + l.b - r, l.y + l.h)}H${l.x + r}${a(l.x, l.y + l.h - r)}V${l.y + r}${a(l.x + r, l.y)}Z` : '') + '")';
    Object.assign(ring.style, { transform: `translate(${l.x}px,${l.y}px)`, width: l.b + 'px', height: l.h + 'px', borderRadius: r + 'px', opacity: Math.min(1, l.b / 30) });
    if (platz) karte.style.transform = `translate(${platz.x}px,${platz.y}px)`;
  }
  async function gehe(n) {
    if (wechsel || nr === n) return;
    if (n >= liste.length) return beende();
    const s = liste[n], alt = liste[nr]; wechsel = 1; $('rgText').classList.add('weg'); karte.classList.add('wartet');
    await ruhe(alt ? 160 : 0); if (nr === -2) return;
    // Erst aufräumen, was der letzte Schritt geöffnet hat, dann den nächsten Bereich zeigen
    if (alt?.raupe && alt.raupe !== s.raupe) menueOffen(null);
    if (alt?.rezept && !s.rezept) schliesseRezept();
    if (alt?.wo !== s.wo) geheZu(s.wo);
    if (s.wo === 'rezepte' && !s.rezept) scrollTo(0, 0);
    if (s.rezept && !alt?.rezept) { zeige(rezept()); await ruhe(350); if (nr === -2) return; }
    if (s.raupe) menueOffen(s.raupe);
    nr = n;
    $('rgTitel').textContent = s.titel; $('rgSatz').textContent = typeof s.text === 'function' ? s.text() : s.text;
    $('rgWeiter').textContent = n === 0 ? 'Los geht’s' : n === liste.length - 1 ? 'Fertig' : 'Weiter';
    $('rgZurueck').classList.toggle('aus', !n); $('rgZurueck').disabled = !n; $('rgEnde').classList.toggle('aus', n === liste.length - 1); $('rgEnde').disabled = n === liste.length - 1;
    [...$('rgPunkte').children].forEach((p, i) => p.classList.toggle('an', i === n)); $('rgPunkte').setAttribute('aria-label', `Schritt ${n + 1} von ${liste.length}`);
    wechsel = 0; $('rgText').classList.remove('weg'); karte.classList.remove('wartet');
  }
  function starte() {
    if (nr >= 0) return;
    vorher = document.activeElement; merke('rundgang', true);
    liste = SCHRITTE.filter(s => !s.wenn || s.wenn()); loch = platz = null; wechsel = 0; nr = -1;
    $('rgPunkte').replaceChildren(...liste.map(() => el('i')));
    $('rgTitel').textContent = liste[0].titel; $('rgSatz').textContent = liste[0].text;
    huelle.hidden = false; huelle.offsetWidth; huelle.classList.add('da'); zeit = performance.now(); bild = requestAnimationFrame(male);
    gehe(0); $('rgWeiter').focus({ preventScroll: true });
  }
  function beende() {
    if (nr === -1 && huelle.hidden) return;
    const s = liste[nr]; nr = -2; wechsel = 1; huelle.classList.remove('da');
    menueOffen(null); if (s?.rezept) schliesseRezept();
    geheZu('rezepte'); scrollTo(0, 0);
    setTimeout(() => { cancelAnimationFrame(bild); huelle.hidden = true; wechsel = 0; nr = -1; if (vorher?.isConnected && vorher.getClientRects().length) vorher.focus({ preventScroll: true }); }, 300);
  }
  $('rgWeiter').addEventListener('click', () => gehe(nr + 1)); $('rgZurueck').addEventListener('click', () => gehe(nr - 1)); $('rgEnde').addEventListener('click', beende);
  $('rundgangLos').addEventListener('click', starte);
  // Die App darunter bekommt von Berührungen und Tasten nichts mit. Seitlich wischen blättert
  let finger = null;
  huelle.addEventListener('touchstart', e => { e.stopPropagation(); finger = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  huelle.addEventListener('touchmove', e => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });
  huelle.addEventListener('touchend', e => {
    e.stopPropagation(); if (!finger) return;
    const x = e.changedTouches[0].clientX - finger[0], y = e.changedTouches[0].clientY - finger[1]; finger = null;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.5) { if (e.cancelable) e.preventDefault(); if (x > 0 ? nr > 0 : nr < liste.length - 1) gehe(nr + (x > 0 ? -1 : 1)); }
  }, { passive: false });
  for (const art of ['pointerdown', 'pointermove', 'pointerup']) huelle.addEventListener(art, e => e.stopPropagation());
  addEventListener('keydown', e => {
    if (huelle.hidden) return;
    if (e.key === 'Escape') beende(); else if (e.key === 'ArrowRight') gehe(nr + 1); else if (e.key === 'ArrowLeft' && nr > 0) gehe(nr - 1);
    else if (e.key === 'Tab') { const k = [...karte.querySelectorAll('button:not([disabled])')], i = k.indexOf(document.activeElement); k[(i + (e.shiftKey ? -1 : 1) + k.length) % k.length].focus(); document.documentElement.classList.add('tasten'); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  return {
    laeuft: () => !huelle.hidden,
    // Beim allerersten Öffnen, solange es noch keine Rezepte gibt, startet der Rundgang von selbst
    erstesMal: () => { if (!rezept() && !erinnere('rundgang', false)) starte(); },
  };
}
