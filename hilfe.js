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
    ['birne', 'Glühbirne', 'Oben rechts auf fast jeder Seite. Sie erklärt dir genau diese Seite.'],
    ['plus', 'Schneller', 'Statt zweimal zu tippen, kannst du einen Knopf auch lange drücken.'],
  ]],
  ['Rezepte', 'buch', [
    ['karte', 'Öffnen', 'Tippe auf ein Rezept.'],
    ['kalender', 'Eintragen', 'Drücke lange auf ein Rezept und wähle Gestern, Heute, Morgen oder einen anderen Tag.'],
    ['herz', 'Favorit', 'Tippe auf das Herz. In der Balkenansicht wischst du nach links.'],
    ['korb', 'Einkaufen', 'Tippe auf den Einkaufswagen. In der Balkenansicht wischst du nach rechts.'],
    ['balken', 'Ansicht', 'Rechts neben der Sortierung wechselst du zwischen Kacheln und Balken.'],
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
    ['groesser', 'Größer', 'Tippe auf dieses Zeichen oder direkt auf die Karte.'],
    ['mittel', 'Timer', 'Drehe am Ring oder tippe auf eine Zahl, dann auf Start. Er klingelt nur, solange die App offen ist.'],
    ['start', 'Stoppuhr', 'Misst, wie lange du brauchst.'],
    ['ok', 'Grüner Haken', 'Speichert die Zeit und trägt das Rezept für heute in den Kalender ein.'],
    ['zurueck', 'Schließen', 'Tippe auf den Pfeil oder wische die Karte weg.'],
  ]],
  ['Einkaufswagen', 'korb', [
    ['ok', 'Abhaken', 'Haken weg heißt: Das hast du schon.'],
    ['haus', 'Meist im Haus', 'Wische eine Zutat nach links, bis das kleine Haus rechts sitzt. So merkt sich die App, was du fast immer da hast, zum Beispiel Salz.'],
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
  ['So liest du die Bilder', 'kacheln', 'bilder'],
  ['Zeichen auf den Rezepten', 'vegan', [
    ['vegan', 'Vegan', 'Grünes Blatt.', 'e1'], ['vegan', 'Vegetarisch', 'Gelbes Blatt.', 'e2'], ['fleisch', 'Fleisch', 'Rotbraune Keule.', 'e3'], ['fisch', 'Fisch', 'Blauer Fisch.', 'e4'],
    ['protein', 'Protein', 'Ein Arm: mehr als 30 % Protein. Zwei Arme: mehr als 40 %.', 'e5'],
    ['neustart', '45 min (75)', 'So lange arbeitest du, in Klammern die gesamte Zeit.'],
  ]],
  ['So denkt die App mit', 'birne', [
    ['wurf', 'Würfeln', 'Was du lange nicht gekocht hast, kommt eher dran. Nie Gekochtes hat die besten Chancen. Ein bisschen Zufall bleibt.'],
    ['plus', 'Hab ich', 'Zuerst kommen Rezepte, für die am wenigsten fehlt. Salz, Pfeffer, Öl und Wasser zählen nicht mit.'],
    ['proteinquelle', '3 in 1', 'Die App erkennt am Namen, was Kohlenhydrate, Beilage oder Proteinquelle ist. Fehlt ein Teil, kannst du selbst ein Rezept zuordnen.'],
    ['korb', 'Packungen', 'Beim Einkaufen werden aus Rezeptmengen übliche Packungen, zum Beispiel aus 300 g Butter zwei. Gleiche Zutaten werden zusammengezählt.'],
    ['haus', 'Schon einsortiert', 'Salz, Pfeffer, Öl und alles ohne Menge steht von selbst bei „Meist im Haus“.'],
    ['such', 'Zutaten finden', 'Die Suche nach „Käse“ findet auch Schafskäse, die nach „Pilze“ auch Champignons.'],
    ['kalender', 'Geplantes', 'Zählt in der Auswertung erst, wenn der Tag da ist. Gelöschte Rezepte zählen weiter mit.'],
    ['karte', 'Bildschirm bleibt an', 'Solange ein Rezept offen ist, geht er nicht aus. Nach zwei Stunden ohne Berührung schon.'],
    ['neustart', 'Abgleich', 'Mit Dropbox holt sich die App Neues von selbst, beim Öffnen und danach alle paar Minuten.'],
  ]],
  ['Häufige Fragen', 'such', [
    ['ordnerneu', 'Wie kommen neue Rezepte in die App?', 'Lege die Rezeptkarte als PDF in deinen Dropbox-Ordner „Rezepte“ oder wähle sie in den Einstellungen aus.'],
    ['neu', 'Ein neues Rezept fehlt noch?', 'Ziehe die Rezepte ganz oben nach unten. Mit Dropbox holt die App dann alles Neue.'],
    ['bombe', 'Wie lösche ich ein Rezept?', 'Lösche die Karte im Dropbox-Ordner „Rezepte“. Beim nächsten Abgleich verschwindet sie auch hier.'],
    ['haus', 'Geht die App ohne Internet?', 'Ja. Nur der Abgleich mit Dropbox braucht Internet.'],
    ['karte', 'Neues iPhone?', 'Lege die App dort auf den Home-Bildschirm und verbinde dieselbe Dropbox. Dann ist alles wieder da.'],
  ]],
];

export function hilfe({ el, ikon, FARBEN, bildVon, geheZu, menueOffen, rezept, balken, zeige, schliesseRezept, merke, erinnere }) {
  /* ---------- Hilfe ---------- */
  const zeichen = (name, farbe) => { const i = el('span', { class: 'h-i' + (name === 'pon' ? ' bunt' : '') + (['vegan', 'fleisch', 'fisch', 'protein', 'proteinquelle'].includes(name) ? ' voll' : '') }, ikon(name)); if (farbe) i.style.color = `var(--${farbe})`; return i; };
  // Aufbau der Vorschaubilder: was wo steht, dahinter die Farben
  const BILDER = [['Oben', 'die Nährwerte', FARBEN.oben, ['Protein', 'Kohlenhydrate', 'Fett']], ['Unten', 'die Zutaten', FARBEN.unten, ['Pflanzlich', 'Beilage', 'Milch und Ei', 'Fleisch und Fisch']], ['Rechts', 'das Gerät', Object.values(FARBEN.geraet), Object.keys(FARBEN.geraet)]];
  const legende = () => BILDER.map(([wo, was, farben, namen]) => el('span', { class: 'lg' }, el('span', { class: 'lg-t' }, el('strong', { text: wo }), ' ' + was), ...namen.map((n, i) => { const punkt = el('i'); punkt.style.background = farben[i]; return el('span', { class: 'lg-f' }, punkt, n); })));
  const bilderHilfe = () => [el('div', { class: 'lg-box' }, bildVon({ anteile: { oben: [.3, .42, .28], unten: [.4, .22, .16, .22] }, zub: ['Ofen'] }), ...legende(),
    el('p', { text: 'Je breiter eine Farbe ist, desto mehr steckt davon im Gericht. Oben geht es nach Kalorien, unten nach Gewicht.' }),
    el('p', { text: 'Fehlt der rechte Teil, brauchst du keins dieser Geräte. Bei mehreren Geräten teilen sie sich den Platz.' }),
    el('p', { text: 'Stehen die Nährwerte nicht auf der Karte, schätzt die App sie aus Zutaten und Mengen.' }))];
  function zeichneHilfe() {
    const teile = HILFE.map(([titel, bild, zeilen], n) => {
      const inhalt = el('div', { class: 'h-in', id: 'h-in' + n, role: 'region', 'aria-label': titel }, el('div', {}, ...zeilen === 'bilder' ? bilderHilfe() : zeilen.map(([i, name, text, farbe]) => el('div', { class: 'h-z' }, zeichen(i, farbe), el('div', {}, el('b', { text: name }), el('p', { text }))))));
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

  /* ---------- Rundgang und Erklärung je Seite ---------- */
  // wo: Bereich (nur im Rundgang), raupe: aufgeklappter Knopf, ziel: Stellen, die hell bleiben, kreise: runde Knöpfe eines Raupenmenüs, rund: Rundung, sonst die der Stelle selbst
  const sichtbar = n => n && !n.closest('[hidden]') && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
  const alles = s => [...document.querySelectorAll(s)].filter(sichtbar), erste = s => alles(s).slice(0, 1);
  const eins = s => () => erste(s), viele = s => () => alles(s);
  const quer = () => matchMedia('(orientation:landscape) and (max-height:599px)').matches;
  const RAUPE = {
    filter: { raupe: 'filter', kreise: ['rezepteKnopf', 'mFilter', 'mFav', 'haupt'] }, kalender: { raupe: 'kalender', kreise: ['kalenderKnopf', 'mAus'] },
    wagen: { raupe: 'wagen', kreise: ['wagenKnopf', 'mPon', 'mLeer'] }, einst: { raupe: 'einst', kreise: ['einstKnopf', 'mHilfe'] },
  };
  const dasBild = wo => ({ ziel: eins(wo + ' .bild.gemischt'), titel: 'So liest du das Bild', text: 'Je breiter eine Farbe, desto mehr davon.', legende: true });
  const SCHRITTE = [
    { wo: 'rezepte', titel: 'Willkommen', text: 'Ich zeige dir den Aufbau und die wichtigsten Funktionen.' },
    { wo: 'rezepte', wenn: () => !rezept(), ziel: eins('#l-rezepte .gross'), titel: 'Deine Rezepte', text: 'Hier erscheinen deine Rezepte. Verbinde zuerst deine Dropbox oder füge Rezeptkarten hinzu.' },
    { wo: 'rezepte', wenn: rezept, ziel: eins('#l-rezepte .kachel'), titel: 'Ein Rezept', text: () => 'Antippen öffnet es. Langes Drücken trägt es in den Kalender ein. ' + (balken() ? 'Nach links wischen: Favorit. Nach rechts wischen: Einkaufen.' : 'Mit dem Herz wird es Favorit, mit dem Wagen kaufst du ein.') },
    { wo: 'rezepte', wenn: () => rezept()?.anteile, ...dasBild('#l-rezepte') },
    { wo: 'rezepte', ziel: eins('#s-rezepte .birne'), titel: 'Die Glühbirne', text: 'Sie sitzt auf fast jeder Seite oben rechts. Tippe darauf, dann erkläre ich dir genau diese Seite.' },
    { wo: 'rezepte', ...RAUPE.filter, titel: 'Nochmal antippen', text: 'Tippe nochmal auf „Rezepte“ oder drücke lange. Von unten nach oben: Filter, Favoriten und Suche.' },
    { wo: 'rezepte', rezept: true, wenn: rezept, ziel: viele('#koche,#korb,#zoom'), titel: 'Im Rezept', text: 'Hier trägst du das Rezept in den Kalender ein, kaufst die Zutaten ein oder machst die Karte größer.' },
    { wo: 'rezepte', rezept: true, wenn: () => rezept() && !quer(), ziel: viele('#uhr'), rund: 24, titel: 'Timer und Stoppuhr', text: 'Drehe am Ring für den Timer. Die Stoppuhr misst deine Kochzeit, der grüne Haken speichert sie.' },
    { wo: 'kalender', ...RAUPE.kalender, titel: 'Kalender', text: 'Hier siehst du, was du wann gekocht hast. Nochmal antippen führt zur Auswertung.' },
    { wo: 'kochen', ziel: viele('.unten>[data-tab=kochen]'), titel: 'Was koche ich?', text: 'Keine Idee? Wähle aus, worauf du Lust hast, und lass dir ein Gericht vorschlagen.' },
    { wo: 'wagen', ...RAUPE.wagen, titel: 'Einkaufswagen', text: 'Hier sammeln sich die Zutaten. Nochmal antippen: an die App Pon senden oder den Wagen leeren.' },
    { wo: 'einst', ...RAUPE.einst, titel: 'Alles nachlesen', text: 'Hinter dem Fragezeichen findest du die Hilfe und diesen Rundgang. Tippe dafür nochmal auf die Einstellungen.' },
  ];
  // Schritte ohne sichtbares Ziel fallen weg, z. B. die Knöpfe zum Einkaufen bei leerem Wagen
  const zutat = '#einkaufListe .art ';
  const einkauf = [
    { ziel: eins(zutat + '.hak'), rund: 22, titel: 'Der Haken', text: 'Angehakt heißt: Das fehlt noch. Nimm den Haken weg, wenn du die Zutat schon hast.' },
    { ziel: eins('#einkaufListe .art'), rund: 18, titel: 'Meist im Haus', text: 'Wische nach links, bis das kleine Haus rechts sitzt. Die Zutat steht dann immer unten bei „Meist im Haus“. Nochmal wischen holt sie zurück.' },
    { ziel: eins(zutat + '.was'), rund: 18, titel: 'Menge und Packung', text: 'Aus der Rezeptmenge macht die App übliche Packungen. Tippe auf den Namen, um Größe, Packungsart und Eigenschaften zu ändern.' },
  ];
  const SEITEN = {
    rezepte: () => rezept() ? [
      { ziel: eins('#l-rezepte .kachel'), titel: 'Rezept öffnen', text: 'Tippe auf ein Rezept, um die Karte zu öffnen.' },
      dasBild('#l-rezepte'),
      { ziel: eins('#l-rezepte .kachel'), titel: 'Lange drücken', text: 'So trägst du das Rezept in den Kalender ein: für gestern, heute, morgen oder einen anderen Tag.' },
      { wenn: () => !balken(), ziel: eins('#l-rezepte .hz'), rund: 18, titel: 'Favorit', text: 'Tippe auf das Herz. Das Rezept steht dann auch bei den Favoriten.' },
      { wenn: () => !balken(), ziel: eins('#l-rezepte .wg'), rund: 18, titel: 'Einkaufen', text: 'Tippe auf den Wagen. Du siehst die Zutaten und legst sie in den Einkaufswagen.' },
      { wenn: balken, ziel: eins('#l-rezepte .kachel'), titel: 'Wischen', text: 'Wische nach links für das Herz und nach rechts zum Einkaufen. Nochmal wischen nimmt es wieder weg.' },
      { ziel: eins('#segGang'), titel: 'Gang', text: 'Zeigt nur Frühstück, Hauptgang, Dessert, Backen oder Snack.' },
      { ziel: eins('#s-rezepte [data-sort]'), rund: 14, titel: 'Sortieren', text: 'Sortiere nach Name, Zeit oder danach, wie oft du etwas gekocht hast.' },
      { ziel: eins('#s-rezepte [data-ansicht]'), rund: 20, titel: 'Kacheln oder Balken', text: 'Balken sind kleiner, so passen mehr Rezepte auf den Bildschirm.' },
      { ...RAUPE.filter, titel: 'Filter, Favoriten, Suche', text: 'Tippe nochmal auf „Rezepte“. Von unten nach oben: Filter, Favoriten und Suche.' },
    ] : [{ ziel: eins('#l-rezepte .gross'), titel: 'Noch keine Rezepte', text: 'Verbinde in den Einstellungen deine Dropbox oder füge Rezeptkarten hinzu.' }],
    favoriten: () => [
      { ziel: () => [...erste('#l-favoriten .kachel'), ...erste('#l-favoriten .leer')].slice(0, 1), rund: 24, titel: 'Deine Favoriten', text: () => 'Hier stehen alle Rezepte mit Herz. ' + (balken() ? 'Wische nach links, um eins zu entfernen.' : 'Tippe auf das Herz, um eins zu entfernen.') },
      { ziel: eins('#s-favoriten [data-sort]'), rund: 14, titel: 'Sortieren', text: 'Sortiere nach Name, Zeit oder danach, wie oft du etwas gekocht hast.' },
      { ziel: eins('#s-favoriten [data-ansicht]'), rund: 20, titel: 'Kacheln oder Balken', text: 'Hier wechselst du die Ansicht.' },
      { ...RAUPE.filter, titel: 'Zurück zu allen Rezepten', text: 'Tippe zweimal auf „Rezepte“.' },
    ],
    filter: () => [
      { ziel: eins('#fGang'), rund: 20, titel: 'Gang', text: 'Du kannst überall mehrere Felder zugleich wählen. Nochmal antippen wählt ab.' },
      { ziel: eins('#fErn'), rund: 16, titel: 'Ernährung', text: 'Protein heißt mehr als 30 %, High Protein mehr als 40 %.' },
      { ziel: eins('#fRegler'), rund: 16, titel: 'Zeit', text: 'Ziehe die beiden Griffe. Gemeint ist die gesamte Zeit, ganz rechts gibt es keine Grenze.' },
      { ziel: eins('#fZub'), rund: 16, titel: 'Zubereitung', text: 'Womit möchtest du kochen? „Ohne Kochen“ sind kalte Gerichte.' },
      { ziel: viele('#fWechsel,#fMitPlus'), rund: 22, titel: 'Mit oder Hab ich', text: 'Tippe auf das Wort, um zu wechseln. „Mit“ zeigt nur Rezepte mit dieser Zutat. „Hab ich“ zeigt zuerst, was zu deinem Vorrat passt.' },
      { ziel: viele('#fOhnePlus,#fOhneLeer'), rund: 14, titel: 'Ohne', text: 'Mit dem Plus schließt du Zutaten aus. Die Bombe löscht die ganze Spalte.' },
      { ziel: eins('#fLos'), titel: 'Anzeigen', text: 'Schließt den Filter und zeigt die passenden Rezepte.' },
      { ziel: eins('#fWeg'), titel: 'Zurücksetzen', text: 'Löscht alle Filter auf einmal.' },
    ],
    kalender: () => [
      { ziel: eins('#kalTage'), rund: 14, titel: 'Der Monat', text: 'An jedem Tag siehst du die Bilder der Gerichte. Geplantes ist blass. Wische zur Seite für andere Monate.' },
      { ziel: eins('#kalTage [aria-pressed=true]'), titel: 'Ein Tag', text: 'Tippe auf einen Tag, dann stehen seine Gerichte darunter.' },
      { ziel: () => [...erste('#kalTag .teil'), ...erste('#kalTag .kalLeer')].slice(0, 1), rund: 24, titel: 'Die Gerichte', text: 'Antippen öffnet ein Rezept, das x nimmt es aus dem Kalender. Eintragen geht bei „Rezepte“ durch langes Drücken.' },
      { ...RAUPE.kalender, titel: 'Auswertung', text: 'Tippe nochmal auf den Kalender. Dort siehst du, was du wie oft gekocht hast.' },
    ],
    auswertung: () => [
      { ziel: eins('#s-auswertung .leer'), rund: 24, titel: 'Noch leer', text: 'Sobald Gerichte im Kalender stehen, siehst du hier, was du wie oft gekocht hast.' },
      { ziel: eins('[data-k=topf]'), titel: 'Sammeltopf', text: 'Alles, was du gekocht hast, in einem Topf. Tippe ein Feld an, um mehr zu sehen. Das geht bei allen.' },
      { ziel: eins('[data-k=ern]'), titel: 'Ernährung', text: 'So oft hast du vegan, vegetarisch, mit Fleisch oder mit Fisch gekocht.' },
      { ziel: eins('[data-k=ger]'), titel: 'Geräte und Zeit', text: 'Womit du kochst und wie lange es dauert.' },
      { ziel: eins('[data-k=top]'), titel: 'Top 10', text: 'Deine häufigsten Gerichte.' },
      { ziel: eins('[data-k=nie]'), titel: 'Ausprobiert', text: 'Jeder Punkt ist ein Rezept. Graue Punkte hast du noch nie gekocht.' },
      { ziel: eins('[data-k=lange]'), titel: 'Lange nicht gekocht', text: 'Gerichte, die seit mindestens zwei Wochen nicht dran waren.' },
      { ...RAUPE.kalender, titel: 'Zurück zum Kalender', text: 'Tippe zweimal auf den Kalender.' },
    ],
    kochen: () => [
      { ziel: eins('#kArt'), titel: 'Ein Gericht oder 3 in 1', text: '3 in 1 stellt aus drei Rezepten ein Essen zusammen: Kohlenhydrate, Beilage und Proteinquelle.' },
      { ziel: eins('#fragen .box'), titel: 'Worauf hast du Lust?', text: 'Wähle, was dir wichtig ist. Ohne Auswahl ist alles möglich.' },
      { ziel: viele('#kMitPlus,#kMitLeer'), rund: 14, titel: 'Hab ich', text: 'Trage ein, was du zu Hause hast. Rezepte, für die wenig fehlt, kommen zuerst. Salz, Pfeffer und Öl zählen nicht mit.' },
      { ziel: viele('#kOhnePlus,#kOhneLeer'), rund: 14, titel: 'Ohne', text: 'Diese Zutaten kommen nicht vor. Die Bombe löscht die ganze Spalte.' },
      { ziel: eins('#kLos'), titel: 'Los', text: 'Würfelt dir einen Vorschlag. Was du lange nicht gekocht hast, kommt eher dran.' },
      { ziel: eins('#kWeg'), titel: 'Zurücksetzen', text: 'Löscht deine Auswahl.' },
    ],
    vorschlag: () => [
      dasBild('#vorschlag'),
      { ziel: viele('#vorschlag .hab'), rund: 14, titel: 'Dein Vorschlag', text: 'Hier steht, was du schon hast und was noch fehlt.' },
      { ziel: eins('#vorschlag .teil'), rund: 24, titel: 'Drei Rezepte', text: 'Antippen öffnet ein Rezept.' },
      { ziel: eins('#vorschlag .tausch'), rund: 14, titel: 'Tauschen', text: 'Gefällt dir eins nicht? Tausche nur diesen Teil.' },
      { ziel: eins('#kAlle'), titel: () => $('kAlle').getAttribute('aria-label') === 'Zutaten einkaufen' ? 'Einkaufen' : 'Alle anzeigen', text: () => $('kAlle').getAttribute('aria-label') === 'Zutaten einkaufen' ? 'Zeigt die Zutaten für alle drei Rezepte.' : 'Zeigt alle passenden Rezepte auf einmal.' },
      { ziel: eins('#kAuf'), titel: () => $('kAuf').textContent, text: () => $('kAuf').textContent === 'Das koche ich' ? 'Trägt alle drei Rezepte für heute in den Kalender ein.' : 'Öffnet die Karte zum Kochen.' },
      { ziel: eins('#kWurf'), titel: 'Nochmal würfeln', text: 'Zeigt dir einen anderen Vorschlag.' },
    ],
    wagen: () => alles('#einkaufListe .art').length ? [
      { ziel: eins('#wagenRezepte .gericht'), titel: 'Deine Gerichte', text: 'Tippe auf ein Gericht. Dann kannst du es öffnen oder aus dem Wagen nehmen.' },
      ...einkauf,
      { ziel: eins('#inWagen'), titel: 'In den Einkaufswagen', text: 'Legt dieses Rezept in den Einkaufswagen. So sammelst du mehrere Rezepte.' },
      { ziel: eins('#anPon'), titel: 'An Pon senden', text: 'Schickt alles Angehakte an deine Einkaufslisten-App Pon.' },
      { ziel: eins('#wagenLeer'), titel: 'Leeren', text: 'Leert den ganzen Wagen. Das kannst du kurz rückgängig machen.' },
    ] : [{ ziel: eins('#einkaufListe .gross'), titel: 'Noch leer', text: 'Tippe bei einem Rezept auf den Einkaufswagen oder lass dir hier etwas vorschlagen.' }],
    rezept: () => [
      { ziel: eins('#seiten canvas'), rund: 8, titel: 'Die Karte', text: 'Lies sie von links nach rechts: Zutaten, dann die Schritte. Antippen macht sie größer, wegwischen schließt sie.' },
      { ziel: eins('#koche'), titel: 'In den Kalender', text: 'Trägt das Rezept für heute oder einen anderen Tag ein.' },
      { ziel: eins('#korb'), titel: 'Einkaufen', text: 'Zeigt die Zutaten und legt sie in den Einkaufswagen.' },
      { ziel: eins('#zoom'), titel: 'Größer', text: 'Vergrößert die Karte und macht sie wieder klein.' },
      { ziel: eins('#u-rad'), rund: 999, titel: 'Timer', text: 'Drehe am Ring oder tippe auf eine Zahl, dann auf Start. Er klingelt nur, solange die App offen ist.' },
      { ziel: eins('.u-uhr'), titel: 'Stoppuhr', text: 'Misst, wie lange du brauchst. Der grüne Haken speichert die Zeit und trägt das Rezept für heute in den Kalender ein.' },
      { ziel: eins('.u-male'), titel: 'Zuvor', text: 'Deine letzten fünf Zeiten mit Durchschnitt. Zweimal antippen löscht eine Zeit.' },
    ],
    einst: () => [
      { ziel: eins('#dbInhalt'), rund: 26, titel: 'Dropbox', text: 'Sichert alles in deiner eigenen Dropbox und hält deine Geräte auf demselben Stand.' },
      { ziel: () => alles('#dEinlesen label').slice(0, 2), rund: 27, titel: 'Rezepte hinzufügen', text: 'Wähle einzelne Rezeptkarten oder einen ganzen Ordner aus.' },
      { ziel: eins('#dEinlesen .status'), rund: 12, titel: 'Offline und Version', text: 'Steht hier „bereit“, geht die App auch ohne Internet.' },
      { ...RAUPE.einst, titel: 'Hilfe und Rundgang', text: 'Tippe nochmal auf die Einstellungen und dann auf das Fragezeichen.' },
    ],
  };
  const huelle = $('rundgang'), dunkel = $('rgDunkel'), ring = $('rgRing'), karte = $('rgKarte'), LUFT = 3, STRICH = 2.5;
  let liste = [], nr = -1, bild = 0, zeit = 0, loch = null, platz = null, wechsel = 0, vorher = null, ganz = false, gerollt = null;
  const ruhe = ms => new Promise(ok => setTimeout(ok, ms)), wert = w => typeof w === 'function' ? w() : w;

  // Die helle Stelle liegt überall gleich weit um ihr Ziel, auch während es sich noch bewegt, und hat dieselbe Rundung
  function zielRechteck() {
    const s = liste[nr]; let q, rund;
    if (s.kreise) {
      // Kreise eines Raupenmenüs: genau die gläserne Form darum
      const r = $('unten').clientHeight / 2 - 2, m = s.kreise.map(id => { const p = $(id).getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2]; }), x = m[0][0];
      q = [x - r, Math.min(...m.map(p => p[1])) - r, x + r, m[0][1] + r]; rund = r;
    } else {
      const n = s.ziel?.().filter(k => k.isConnected) || []; if (!n.length) return null;
      const l = n.map(k => k.getBoundingClientRect());
      q = [Math.min(...l.map(p => p.left)), Math.min(...l.map(p => p.top)), Math.max(...l.map(p => p.right)), Math.max(...l.map(p => p.bottom))];
      const eigen = getComputedStyle(n[0]).borderTopLeftRadius; rund = s.rund ?? (eigen.endsWith('%') ? 999 : parseFloat(eigen));
    }
    const luft = Math.max(0, Math.min(LUFT, q[0] - STRICH - 1, innerWidth - q[2] - STRICH - 1)), b = q[2] - q[0] + 2 * luft, h = q[3] - q[1] + 2 * luft;
    return b > 8 && h > 8 ? { x: q[0] - luft, y: q[1] - luft, b, h, r: Math.min(rund + luft, b / 2, h / 2) } : null;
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
    return { x: mitte, y: l.h < innerHeight / 2 && l.y > innerHeight - l.y - l.h ? o : hoehe(u) };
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
    Object.assign(ring.style, { transform: `translate(${l.x - STRICH}px,${l.y - STRICH}px)`, width: l.b + 2 * STRICH + 'px', height: l.h + 2 * STRICH + 'px', borderRadius: r + STRICH + 'px', opacity: Math.min(1, l.b / 30) * getComputedStyle(huelle).opacity });
    if (platz) karte.style.transform = `translate(${platz.x}px,${platz.y}px)`;
    // Wo der Text über der hellen Stelle liegt, hört der Ring an seinem Rand auf
    const w = karte.offsetWidth, h = karte.offsetHeight, R = 30, x = platz ? platz.x - l.x + STRICH : 0, y = platz ? platz.y - l.y + STRICH : 0, b = (p, q) => `A${R} ${R} 0 0 1 ${p} ${q}`;
    const deckt = platz && x < l.b + 5 && y < l.h + 5 && x + w > 0 && y + h > 0;
    ring.style.clipPath = deckt ? `path(evenodd,"M-3000 -3000H6000V6000H-3000ZM${x + R} ${y}H${x + w - R}${b(x + w, y + R)}V${y + h - R}${b(x + w - R, y + h)}H${x + R}${b(x, y + h - R)}V${y + R}${b(x + R, y)}Z")` : '';
  }
  function schreibe(s) { $('rgTitel').textContent = wert(s.titel); $('rgSatz').replaceChildren(wert(s.text), ...s.legende ? legende() : []); }
  async function gehe(n) {
    if (wechsel || nr === n) return;
    if (n >= liste.length) return beende();
    const s = liste[n], alt = liste[nr]; wechsel = 1; $('rgText').classList.add('weg'); karte.classList.add('wartet');
    await ruhe(alt ? 160 : 0); if (nr === -2) return;
    // Erst aufräumen, was der letzte Schritt geöffnet hat, dann den nächsten Bereich zeigen
    if (alt?.raupe && alt.raupe !== s.raupe) menueOffen(null);
    if (alt?.rezept && !s.rezept) schliesseRezept();
    if (ganz) { if (alt?.wo !== s.wo) geheZu(s.wo); if (s.wo === 'rezepte' && !s.rezept) scrollTo(0, 0); }
    else zeigeZiel(s);
    if (s.rezept && !alt?.rezept) { zeige(rezept()); await ruhe(350); if (nr === -2) return; }
    if (s.raupe) menueOffen(s.raupe);
    nr = n;
    schreibe(s);
    $('rgWeiter').textContent = n === liste.length - 1 ? 'Fertig' : ganz && n === 0 ? 'Los geht’s' : 'Weiter';
    $('rgZurueck').classList.toggle('aus', !n); $('rgZurueck').disabled = !n; $('rgEnde').classList.toggle('aus', n === liste.length - 1); $('rgEnde').disabled = n === liste.length - 1;
    [...$('rgPunkte').children].forEach((p, i) => p.classList.toggle('an', i === n)); $('rgPunkte').setAttribute('aria-label', `Schritt ${n + 1} von ${liste.length}`);
    wechsel = 0; $('rgText').classList.remove('weg'); karte.classList.remove('wartet');
  }
  // Liegt das Ziel in einer Liste gerade außerhalb, rollt sie dorthin
  function zeigeZiel(s) {
    const [n] = s.ziel?.() || []; if (!n || n.closest('#unten,#anzeige')) return;
    const p = n.getBoundingClientRect();
    if (p.top < $('oben').offsetHeight || p.bottom > $('unten').getBoundingClientRect().top - 8) n.scrollIntoView({ block: p.height > innerHeight / 2 ? 'start' : 'center' });
  }
  function starte(seite = null) {
    if (nr !== -1) return;
    ganz = !seite; vorher = document.activeElement; if (ganz) merke('rundgang', true);
    liste = (ganz ? SCHRITTE : SEITEN[seite]()).filter(s => (!s.wenn || s.wenn()) && (ganz || s.kreise || s.ziel().length)); if (!liste.length) return;
    gerollt = ganz ? null : [[document.scrollingElement, scrollY], ...[...document.querySelectorAll('dialog[open] .rollt')].map(n => [n, n.scrollTop])];
    loch = platz = null; wechsel = 0;
    $('rgPunkte').replaceChildren(...liste.map(() => el('i'))); $('rgPunkte').hidden = liste.length < 2;
    schreibe(liste[0]);
    huelle.hidden = ring.hidden = false; ring.style.opacity = 0; huelle.offsetWidth; huelle.classList.add('da'); zeit = performance.now(); bild = requestAnimationFrame(male);
    gehe(0); $('rgWeiter').focus({ preventScroll: true });
  }
  function beende() {
    if (nr === -2 || huelle.hidden) return;
    const s = liste[nr]; nr = -2; wechsel = 1; huelle.classList.remove('da');
    menueOffen(null); if (s?.rezept) schliesseRezept();
    if (ganz) { geheZu('rezepte'); scrollTo(0, 0); } else for (const [n, y] of gerollt) n.scrollTop = y;
    setTimeout(() => { cancelAnimationFrame(bild); huelle.hidden = ring.hidden = true; wechsel = 0; nr = -1; if (vorher?.isConnected && vorher.getClientRects().length) vorher.focus({ preventScroll: true }); }, 300);
  }
  // Die Glühbirne erklärt die Seite, auf der sie sitzt
  document.addEventListener('click', e => { const b = e.target.closest?.('.birne'); if (b) starte(b.dataset.birne); });
  $('rgWeiter').addEventListener('click', () => gehe(nr + 1)); $('rgZurueck').addEventListener('click', () => gehe(nr - 1)); $('rgEnde').addEventListener('click', beende);
  $('rundgangLos').addEventListener('click', () => starte());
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
