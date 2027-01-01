// Rundgang durch die App, die Hilfe hinter dem Fragezeichen bei den Einstellungen und die Glühbirne auf jeder Seite.
// Rundgang und Glühbirne zeigen die echte App: Alles außer der erklärten Stelle wird dunkler, daneben steht ein kurzer Text.
// Antippen lässt sich dabei nur dieser Text, es wird also nichts verstellt.
// Kommt ein Knopf dazu oder ändert sich einer: HILFE (Nachlesen), SCHRITTE (Rundgang) und SEITEN (Glühbirne) anpassen
const $ = id => document.getElementById(id);

/* ---------- Hilfe: Überschrift, Symbol, Zeilen [Symbol, Name, Erklärung, Farbe] ---------- */
const HILFE = [
  ['Die Leiste unten', 'haus', [
    ['buch', 'Rezepte', 'Alle deine Rezepte. Nochmal antippen zeigt Filter, Favoriten, Ordner und Suche.'],
    ['kalender', 'Kalender', 'Was du wann gekocht hast. Nochmal antippen zeigt die Auswertung.'],
    ['stern', 'Was koche ich?', 'Schlägt dir ein Gericht vor.'],
    ['korb', 'Einkaufswagen', 'Die Zutaten für deine ausgewählten Rezepte. Nochmal antippen zeigt Senden und Leeren.'],
    ['rad', 'Einstellungen', 'Dropbox, Rezepte hinzufügen, Kurzbefehl für Pon und Papierkorb. Nochmal antippen zeigt das Fragezeichen mit dieser Hilfe.'],
    ['birne', 'Glühbirne', 'Sie sitzt oben rechts auf fast jeder Seite und erklärt dir genau diese Seite.'],
    ['plus', 'Schneller', 'Statt nochmal zu tippen, kannst du einen Knopf auch lange drücken.'],
    ['x', 'Menü schließen', 'Tippe daneben oder scrolle.'],
    ['offen', 'Kleine Zeichen am Knopf', 'Die Karte heißt: Hier ist noch ein Rezept offen. Der Filter heißt: Es sind Filter gewählt. Bei Herz und Ordner warst du dort zuletzt.'],
  ]],
  ['Rezepte', 'buch', [
    ['karte', 'Öffnen', 'Tippe auf ein Rezept.'],
    ['kalender', 'Eintragen', 'Drücke lange auf ein Rezept und wähle Gestern, Heute, Morgen oder einen anderen Tag. Derselbe Tag nochmal nimmt es wieder heraus.'],
    ['stift', 'Ändern, Teilen, Ordner, Löschen', 'Auch das findest du, wenn du lange auf ein Rezept drückst.'],
    ['herz', 'Favorit', 'Tippe auf das Herz. In der Balkenansicht wischst du nach links.'],
    ['korb', 'Einkaufen', 'Tippe auf den Einkaufswagen. In der Balkenansicht wischst du nach rechts.'],
    ['wahl', 'Mehrere auswählen', 'Tippe oben auf dieses Zeichen. Dann kannst du mehrere Rezepte zusammen teilen, in einen Ordner legen oder löschen.'],
    ['ab', 'Sortieren', 'Tippe über den Rezepten auf die Sortierung, zum Beispiel „A bis Z“. „Neu“ zeigt zuerst, was zuletzt dazukam. Es geht auch nach Zeit oder danach, was du oft oder selten kochst.'],
    ['balken', 'Ansicht', 'Rechts neben der Sortierung wechselst du zwischen Kacheln und Balken.'],
    ['neu', 'Neues holen', 'Ziehe die Seite ganz oben nach unten. Dafür muss Dropbox verbunden sein.'],
  ]],
  ['Filter und Suche', 'filter', [
    ['filter', 'Filter', 'Tippe zweimal auf „Rezepte“ und dann auf dieses Zeichen. Wähle Gang, Ernährung, Zeit, Zubereitung und Zutaten.'],
    ['ok', 'Mit und Ohne', '„Mit“ zeigt nur Rezepte mit dieser Zutat, „Ohne“ schließt sie aus.'],
    ['plus', 'Hab ich', 'Tippe auf „Mit“, dann wird daraus „Hab ich“. Rezepte, die zu deinem Vorrat passen, stehen dann zuerst.'],
    ['such', 'Suche', 'Die Lupe sitzt ganz oben über „Rezepte“. Suche nach Namen, Zutaten, Gang oder Ernährung. Du kannst mehrere Wörter sammeln.'],
    ['x', 'Einen Filter entfernen', 'Gewählte Filter stehen über der Leiste. Tippe einen an, dann ist er weg.'],
    ['filterweg', 'Alle entfernen', 'Tippe rechts daneben auf dieses Zeichen.'],
  ]],
  ['Ordner und Mitlesen', 'ordner', [
    ['ordner', 'Ordner öffnen', 'Tippe zweimal auf „Rezepte“ und dann auf dieses Zeichen.'],
    ['plus', 'Neuer Ordner', 'Tippe bei „Ordner“ oben auf das Plus und gib ihm einen Namen.'],
    ['ordnerplus', 'Rezepte hineinlegen', 'Das geht im Ordner mit dem Plus, im offenen Rezept, beim langen Drücken und beim Auswählen. Ein Rezept kann in mehreren Ordnern liegen.'],
    ['stift', 'Bearbeiten', 'Tippe im Ordner auf „Bearbeiten“. Dort änderst du den Namen oder löschst den Ordner. Deine Rezepte bleiben.'],
    ['leute', 'Freunde mitlesen lassen', 'Tippe im Ordner auf dieses Zeichen, schalte die Freigabe ein und schicke den Link. Deine Freunde sehen auch, was später dazukommt. Ändern kannst nur du.'],
    ['link', 'Ordner von Freunden', 'Füge den Link bei „Ordner“ ein. Du brauchst dafür keine Dropbox.'],
    ['nimm', 'Übernehmen', 'Rezepte von Freunden stehen nur in ihrem Ordner. Damit machst du aus einem dein eigenes.'],
  ]],
  ['Teilen und Löschen', 'teilen', [
    ['teilen', 'PDF senden', 'Schickt die Rezeptkarte, zum Beispiel über WhatsApp, AirDrop oder Mail.'],
    ['link', 'Link kopieren', 'Für andere mit dieser App. Dafür brauchst du Dropbox.'],
    ['nimm', 'Link bekommen?', 'Füge ihn in den Einstellungen bei „Rezepte von Freunden“ ein. Du siehst erst die Rezepte und kannst sie dann hinzufügen.'],
    ['karte', 'Rezept gibt es schon', 'Dann fragt die App, ob du deins ersetzen oder beide behalten willst.'],
    ['muell', 'Löschen', 'Das geht im offenen Rezept, beim langen Drücken und beim Auswählen. Das Rezept kommt zuerst in den Papierkorb.'],
    ['rueck', 'Papierkorb', 'Er steht in den Einstellungen. Dort holst du Rezepte zurück. Nach 3 Monaten werden sie endgültig gelöscht.'],
  ]],
  ['Was koche ich?', 'stern', [
    ['stern', 'Ein Gericht', 'Wähle, worauf du Lust hast, und lass dir etwas vorschlagen. Ohne Auswahl ist alles möglich.'],
    ['proteinquelle', '3 in 1', 'Stellt aus drei Rezepten ein Essen zusammen: Kohlenhydrate, Beilage und Proteinquelle.'],
    ['plus', 'Hab ich', 'Trage ein, was du zu Hause hast. Passende Rezepte kommen zuerst.'],
    ['wurf', 'Anderer Vorschlag', 'Würfelt neu.'],
    ['tausch', 'Tauschen', 'Tauscht bei „3 in 1“ nur diesen einen Teil.'],
    ['kacheln', 'Alle anzeigen', 'Zeigt bei „Ein Gericht“ alle passenden Rezepte.'],
    ['ok', 'Das koche ich', 'Trägt bei „3 in 1“ alle drei Rezepte für heute in den Kalender ein.'],
    ['filterweg', 'Zurücksetzen', 'Löscht deine Auswahl.'],
  ]],
  ['Im offenen Rezept', 'karte', [
    ['kalender', 'Kalender', 'Trägt das Rezept für einen Tag ein.'],
    ['korb', 'Einkaufen', 'Zeigt die Zutaten und legt sie in den Einkaufswagen.'],
    ['stift', 'Ändern', 'Hier berichtigst du Ernährung, Gang und Zubereitung. Es steht danach auch in der PDF. Mit „Zurück zum Original“ machst du es rückgängig.'],
    ['teilen', 'Teilen', 'Als PDF oder als Link.'],
    ['ordnerplus', 'Ordner', 'Legt das Rezept in einen oder mehrere Ordner.'],
    ['groesser', 'Größer', 'Tippe auf dieses Zeichen oder direkt auf die Karte.'],
    ['muell', 'Löschen', 'Legt das Rezept in den Papierkorb.'],
    ['mittel', 'Timer', 'Drehe am Ring oder tippe auf eine Zahl, dann auf Start. Er klingelt nur, solange die App offen ist.'],
    ['start', 'Stoppuhr', 'Misst, wie lange du brauchst.'],
    ['ok', 'Grüner Haken', 'Speichert die Zeit und trägt das Rezept für heute in den Kalender ein.'],
    ['offen', 'Bleibt offen', 'Wechselst du unten den Bereich, bleibt das Rezept offen. Mit dem Knopf, an dem die kleine Karte sitzt, kommst du zurück.'],
    ['zurueck', 'Schließen', 'Tippe auf den Pfeil oder wische die Karte weg.'],
  ]],
  ['Einkaufswagen', 'korb', [
    ['karte', 'Deine Gerichte', 'Sie stehen oben. Tippe eins an, um es zu öffnen oder herauszunehmen.'],
    ['ok', 'Abhaken', 'Haken weg heißt: Das hast du schon.'],
    ['haus', 'Meist im Haus', 'Wische eine Zutat nach links, bis das kleine Haus rechts sitzt. So merkt sich die App, was du fast immer da hast, zum Beispiel Salz.'],
    ['vor', 'Menge und Packung', 'Tippe auf den Namen der Zutat.'],
    ['pon', 'An Pon senden', 'Schickt die Liste an die App Pon. Dafür brauchst du auf dem iPhone den Kurzbefehl „Rezept an Pon“. Du findest ihn in den Einstellungen.'],
    ['stift', 'Name in Pon', 'Heißt eine Zutat in Pon anders? Tippe auf ihren Namen und trage ihn dort ein. Die App merkt ihn sich.'],
    ['bombe', 'Leeren', 'Leert den Einkaufswagen. Das kannst du kurz rückgängig machen.'],
  ]],
  ['Kalender und Auswertung', 'kalender', [
    ['kalender', 'Tag ansehen', 'Tippe auf einen Tag. Darunter stehen die Gerichte.'],
    ['x', 'Herausnehmen', 'Tippe neben dem Gericht auf das x.'],
    ['tausch', 'Blättern', 'Wische zur Seite oder tippe auf die Pfeile. „Heute“ führt zurück.'],
    ['auswertung', 'Auswertung', 'Zeigt, was du oft und was du lange nicht gekocht hast. Tippe auf ein Feld, um mehr zu sehen.'],
  ]],
  ['So liest du die Bilder', 'kacheln', 'bilder'],
  ['Zeichen auf den Rezepten', 'vegan', [
    ['vegan', 'Vegan', 'Grünes Blatt.', 'e1'], ['vegan', 'Vegetarisch', 'Gelbes Blatt.', 'e2'], ['fleisch', 'Fleisch', 'Rotbraune Keule.', 'e3'], ['fisch', 'Fisch', 'Blauer Fisch.', 'e4'],
    ['protein', 'Protein', 'Ein Arm: mehr als 30 % Protein. Zwei Arme: mehr als 40 %.', 'e5'],
    ['neustart', '45 min (75)', 'So lange arbeitest du, in Klammern die gesamte Zeit.'],
  ]],
  ['So denkt die App mit', 'birne', [
    ['wurf', 'Würfeln', 'Was du lange nicht gekocht hast, kommt eher dran, Favoriten auch etwas öfter. Gerade Gekochtes macht Pause. Ein bisschen Zufall bleibt.'],
    ['plus', 'Hab ich', 'Zuerst kommen Rezepte, für die am wenigsten fehlt. Salz, Pfeffer, Öl und Wasser zählen nicht mit.'],
    ['proteinquelle', '3 in 1', 'Die App erkennt am Namen, was Kohlenhydrate, Beilage oder Proteinquelle ist. Fehlt ein Teil, kannst du selbst ein Rezept zuordnen.'],
    ['korb', 'Packungen', 'Beim Einkaufen werden aus Rezeptmengen übliche Packungen, zum Beispiel aus 300 g Butter zwei. Gleiche Zutaten werden zusammengezählt.'],
    ['haus', 'Schon einsortiert', 'Salz, Pfeffer, Öl und alles ohne Menge steht von selbst bei „Meist im Haus“.'],
    ['such', 'Zutaten finden', 'Die Suche nach „Käse“ findet auch Schafskäse, die nach „Pilze“ auch Champignons.'],
    ['kalender', 'Geplantes', 'Zählt in der Auswertung erst, wenn der Tag da ist. Gelöschte Rezepte zählen weiter mit.'],
    ['karte', 'Bildschirm bleibt an', 'Solange ein Rezept offen ist, geht er nicht aus. Nach zwei Stunden ohne Berührung schon.'],
    ['neustart', 'Abgleich', 'Mit Dropbox holt sich die App Neues von selbst, beim Öffnen und danach alle paar Minuten. Dabei schaut sie auch in die Ordner deiner Freunde.'],
  ]],
  ['Einstellungen', 'rad', [
    ['ok', 'Startklar', 'Führt dich durch die Einrichtung: bei Dropbox anmelden und, wenn du magst, den Kurzbefehl für Pon hinzufügen.'],
    ['wolke', 'Dropbox', 'Sichert Rezepte, Ordner, Favoriten, Kalender und Einkaufswagen in deiner eigenen Dropbox. So sind alle deine Geräte auf demselben Stand.'],
    ['ordnerneu', 'Rezeptkarten einlesen', 'Fügt Rezeptkarten hinzu, einzelne PDFs oder einen ganzen Ordner. Darunter steht, wie viele neu und aktualisiert sind.'],
    ['link', 'Rezepte von Freunden', 'Hier fügst du einen Link ein. Er lädt Rezepte, die dir jemand geschickt hat.'],
    ['stift', 'Rezeptkarten erstellen', 'Freiwillig: Eine KI wie ChatGPT, Claude oder Perplexity macht aus einem Rezept eine Karte für diese App. Hier bekommst du die Textdatei dafür.'],
    ['pon', 'Kurzbefehl für Pon', 'Damit schickt der Einkaufswagen deine Liste an die App Pon. Einmal hinzufügen genügt.'],
    ['muell', 'Papierkorb', 'Hier liegen gelöschte Rezepte.'],
    ['haus', 'Offline', 'Steht unten „bereit“, geht die App auch ohne Internet.'],
    ['stern', 'Neue Version', 'Die App meldet sich, wenn es eine gibt. Einmal antippen genügt.'],
  ]],
  ['Häufige Fragen', 'frage', [
    ['ordnerneu', 'Wie kommen neue Rezepte in die App?', 'Lege die Rezeptkarte als PDF in deinen Dropbox-Ordner „Rezepte“ oder lies sie in den Einstellungen ein.'],
    ['neu', 'Ein neues Rezept fehlt noch?', 'Ziehe die Rezepte ganz oben nach unten. Mit Dropbox holt die App dann alles Neue.'],
    ['stift', 'Eine Angabe stimmt nicht?', 'Tippe im offenen Rezept auf den Stift. Zeiten, Zutaten und Mengen stehen fest auf der Karte und lassen sich dort nicht ändern.'],
    ['rueck', 'Aus Versehen gelöscht?', 'Öffne in den Einstellungen den Papierkorb und tippe neben dem Rezept auf den Pfeil.'],
    ['leute', 'Können Freunde die App auch nutzen?', 'Ja, jeder mit seinen eigenen Rezepten. Zum Austauschen gibt es Links und Ordner zum Mitlesen.'],
    ['haus', 'Geht die App ohne Internet?', 'Ja. Nur für Dropbox, Links und neue Rezepte von Freunden brauchst du Internet.'],
    ['karte', 'Neues iPhone?', 'Lege die App dort auf den Home-Bildschirm und verbinde dieselbe Dropbox. Dann ist alles wieder da.'],
  ]],
];

export function hilfe({ einrichten, zeigeEinrichtung, el, ikon, FARBEN, bildVon, geheZu, menueOffen, rezept, balken, filter, zeige, schliesseRezept, merke, erinnere }) {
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
  // In einer langen Liste das erste Rezept, das gerade ganz zu sehen ist. So springt die Liste nicht
  const frei = () => [Math.max($('oben').offsetHeight, ...alles('.fest').map(n => n.getBoundingClientRect().bottom)), $('unten').getBoundingClientRect().top - 8];
  const imBild = (liste, stelle = '') => () => {
    const [oben, unten] = frei();
    const l = alles(liste + ' .kachel'), n = l.find(k => { const p = k.getBoundingClientRect(); return p.top >= oben - 1 && p.bottom <= unten; }) || l[0];
    return !n ? [] : [stelle ? (n.closest('.kz') || n).querySelector(stelle) : n].filter(sichtbar);
  };
  // Die Erklärung der Farben ist hoch: das erste Bild, unter dem sie Platz hat, sonst das mit dem meisten Platz darüber oder darunter
  const bildMitPlatz = liste => () => {
    const [oben, unten] = frei(), l = alles(liste + ' .bild.gemischt').map(n => { const p = n.getBoundingClientRect(), drunter = innerHeight - p.bottom; return { n, p, drunter, platz: Math.max(p.top - $('oben').offsetHeight, drunter) }; });
    const da = l.filter(b => b.p.top >= oben - 1 && b.p.bottom <= unten), b = da.find(b => b.drunter >= 460) || da.sort((a, b) => b.platz - a.platz)[0] || l[0];
    return b ? [b.n] : [];
  };
  const quer = () => matchMedia('(orientation:landscape) and (max-height:599px)').matches;
  const RAUPE = {
    filter: { raupe: 'filter', kreise: ['rezepteKnopf', 'mFilter', 'mFav', 'mOrdn', 'haupt'] }, kalender: { raupe: 'kalender', kreise: ['kalenderKnopf', 'mAus'] },
    wagen: { raupe: 'wagen', kreise: ['wagenKnopf', 'mPon', 'mLeer'] }, einst: { raupe: 'einst', kreise: ['einstKnopf', 'mHilfe'] },
  };
  // Die Leiste mit den gewählten Filtern ist so breit wie die untere
  const leiste = () => { const u = $('unten').getBoundingClientRect(), g = $('gWeg').getBoundingClientRect(), m = (g.top + g.bottom) / 2; return [u.left, m - 26, u.right, m + 26]; };
  const dasBild = ziel => ({ ziel, titel: 'So liest du das Bild', text: 'Je breiter, desto mehr davon.', legende: true });
  const SCHRITTE = [
    { wo: 'rezepte', titel: 'Willkommen', text: 'Ich zeige dir den Aufbau und die wichtigsten Funktionen.' },
    { wo: 'rezepte', wenn: () => !rezept(), ziel: eins('#l-rezepte .gross'), titel: 'Deine Rezepte', text: 'Hier erscheinen deine Rezepte. Verbinde zuerst deine Dropbox oder füge Rezeptkarten hinzu.' },
    { wo: 'rezepte', wenn: rezept, ziel: imBild('#l-rezepte'), titel: 'Ein Rezept', text: () => 'Antippen öffnet es. ' + (balken() ? 'Nach links wischen: Favorit. Nach rechts wischen: Einkaufen.' : 'Mit dem Herz wird es Favorit, mit dem Wagen kaufst du ein.') },
    { wo: 'rezepte', wenn: rezept, ziel: imBild('#l-rezepte'), titel: 'Lange drücken', text: 'Damit trägst du das Rezept in den Kalender ein. Auch Ändern, Teilen, Ordner und Löschen findest du dort.' },
    { wo: 'rezepte', wenn: () => rezept()?.anteile, ...dasBild(bildMitPlatz('#l-rezepte')) },
    { wo: 'rezepte', wenn: rezept, ziel: eins('#wahlAn'), titel: 'Auswählen', text: 'Wähle mehrere Rezepte aus, um sie zusammen zu teilen, in einen Ordner zu legen oder zu löschen.' },
    { wo: 'rezepte', ziel: eins('#s-rezepte .birne'), titel: 'Die Glühbirne', text: 'Sie sitzt auf fast jeder Seite oben rechts. Tippe darauf, dann erkläre ich dir genau diese Seite.' },
    { wo: 'rezepte', ...RAUPE.filter, titel: 'Nochmal antippen', text: 'Tippe nochmal auf „Rezepte“ oder drücke lange. Von unten nach oben: Filter, Favoriten, Ordner und Suche.' },
    { wo: 'rezepte', rezept: true, wenn: rezept, ziel: viele('.leiste .rechts .rund'), rund: 22, titel: 'Im Rezept', text: 'Von links: Kalender, Einkaufen, Ändern, Teilen, Ordner, Größer und Löschen.' },
    { wo: 'rezepte', rezept: true, wenn: () => rezept() && !quer(), ziel: viele('#uhr'), rund: 24, titel: 'Timer und Stoppuhr', text: 'Drehe am Ring für den Timer. Die Stoppuhr misst deine Kochzeit, der grüne Haken speichert sie.' },
    { wo: 'kalender', ...RAUPE.kalender, titel: 'Kalender', text: 'Hier siehst du, was du wann gekocht hast. Nochmal antippen führt zur Auswertung.' },
    { wo: 'kochen', ziel: viele('.unten>[data-tab=kochen]'), titel: 'Was koche ich?', text: 'Keine Idee? Wähle aus, worauf du Lust hast, und lass dir ein Gericht vorschlagen.' },
    { wo: 'wagen', ...RAUPE.wagen, titel: 'Einkaufswagen', text: 'Hier sammeln sich die Zutaten. Nochmal antippen: an die App Pon senden oder den Wagen leeren.' },
    { wo: 'einst', ziel: eins('#dbZeile'), rund: 26, titel: 'Dropbox', text: 'Sie sichert deine Rezepte und hält alle deine Geräte auf demselben Stand.' },
    { wo: 'einst', ...RAUPE.einst, titel: 'Alles nachlesen', text: () => 'Hinter dem Fragezeichen findest du die Hilfe und diesen Rundgang.' + (einrichten() ? ' Jetzt richten wir die App kurz ein.' : ' Tippe dafür nochmal auf die Einstellungen.') },
  ];
  // Erklärung je Seite. Schritte ohne sichtbares Ziel fallen weg, z. B. die Knöpfe zum Einkaufen bei leerem Wagen
  const zutat = '#einkaufListe .art ';
  const einkauf = [
    { ziel: eins(zutat + '.hak'), rund: 22, titel: 'Der Haken', text: 'Angehakt heißt: Das fehlt noch. Nimm den Haken weg, wenn du die Zutat schon hast.' },
    { ziel: eins('#einkaufListe .art'), rund: 18, titel: 'Meist im Haus', text: 'Wische nach links, bis das kleine Haus rechts sitzt. Die Zutat steht dann immer unten bei „Meist im Haus“. Nochmal wischen holt sie zurück.' },
    { ziel: eins(zutat + '.was'), rund: 18, titel: 'Menge und Packung', text: 'Aus der Rezeptmenge macht die App übliche Packungen. Tippe auf den Namen, um Größe, Packungsart, Eigenschaften und den Namen in Pon zu ändern.' },
  ];
  const sortieren = seite => ({ ziel: eins(seite + ' [data-sort]'), rund: 14, titel: 'Sortieren', text: 'Sortiere nach Name, nach Neuem, nach Zeit oder danach, wie oft du etwas gekocht hast.' });
  const ansicht = seite => ({ ziel: eins(seite + ' [data-ansicht]'), rund: 20, titel: 'Kacheln oder Balken', text: 'Balken sind kleiner, so passen mehr Rezepte auf den Bildschirm.' });
  const nochmal = 'Tippe nochmal auf „Rezepte“. Von unten nach oben: Filter, Favoriten, Ordner und Suche.', allesHier = 'Tippe zweimal auf „Rezepte“, dann siehst du wieder alle.';
  const SEITEN = {
    rezepte: () => rezept() ? [
      { ziel: () => [...imBild('#l-rezepte')(), ...erste('#l-rezepte .leer')].slice(0, 1), rund: 24, titel: () => erste('#l-rezepte .kachel').length ? 'Rezept öffnen' : 'Nichts gefunden', text: () => erste('#l-rezepte .kachel').length ? 'Tippe auf ein Rezept, um die Karte zu öffnen.' : 'Zu deinen Filtern passt kein Rezept. Setze sie zurück, dann siehst du wieder alle.' },
      { ziel: imBild('#l-rezepte'), titel: 'Lange drücken', text: 'So trägst du das Rezept in den Kalender ein: für gestern, heute, morgen oder einen anderen Tag. Darunter stehen Ändern, Teilen, Ordner und Löschen.' },
      dasBild(bildMitPlatz('#l-rezepte')),
      { wenn: () => !balken(), ziel: imBild('#l-rezepte', '.hz'), rund: 18, titel: 'Favorit', text: 'Tippe auf das Herz. Das Rezept steht dann auch bei den Favoriten.' },
      { wenn: () => !balken(), ziel: imBild('#l-rezepte', '.wg'), rund: 18, titel: 'Einkaufen', text: 'Tippe auf den Wagen. Du siehst die Zutaten und legst sie in den Einkaufswagen.' },
      { wenn: balken, ziel: imBild('#l-rezepte'), titel: 'Wischen', text: 'Wische nach links für das Herz und nach rechts zum Einkaufen. Nochmal wischen nimmt es wieder weg.' },
      { ziel: eins('#wahlAn'), titel: 'Auswählen', text: 'Wähle mehrere Rezepte aus. Unten kannst du sie dann zusammen teilen, in einen Ordner legen oder löschen.' },
      sortieren('#s-rezepte'), ansicht('#s-rezepte'),
      { wenn: filter, rechteck: leiste, rund: 26, titel: 'Gewählte Filter', text: 'Tippe einen an, um ihn zu entfernen. Das Zeichen ganz rechts löscht alle.' },
      { ...RAUPE.filter, titel: 'Nochmal antippen', text: nochmal },
    ] : [{ ziel: eins('#l-rezepte .gross'), titel: 'Noch keine Rezepte', text: 'Verbinde in den Einstellungen deine Dropbox oder füge Rezeptkarten hinzu.' }],
    favoriten: () => [
      { ziel: () => [...imBild('#l-favoriten')(), ...erste('#l-favoriten .leer')].slice(0, 1), rund: 24, titel: 'Deine Favoriten', text: () => 'Hier stehen alle Rezepte mit Herz. ' + (balken() ? 'Wische nach links, um eins zu entfernen.' : 'Tippe auf das Herz, um eins zu entfernen.') },
      sortieren('#s-favoriten'), ansicht('#s-favoriten'),
      { ...RAUPE.filter, titel: 'Zurück zu allen Rezepten', text: allesHier },
    ],
    // Übersicht, eigener Ordner oder Ordner von Freunden
    ordner: () => !$('o-liste').hidden ? [
      { ziel: eins('#oInhalt .o-g:nth-of-type(1) .o-k'), titel: 'Meine Ordner', text: 'Sammle Rezepte, zum Beispiel für den Grillabend. Ein Rezept kann in mehreren Ordnern liegen und bleibt auch bei „Rezepte“ stehen.' },
      { ziel: eins('#oNeu'), titel: 'Neuer Ordner', text: 'Gib ihm einen Namen und wähle dann aus, welche Rezepte hineinsollen.' },
      { ziel: () => alles('#oInhalt .o-g:last-of-type .o-k').slice(-1), titel: 'Ordner von Freunden', text: 'Hat dir jemand einen Link zu einem Ordner geschickt? Füge ihn hier ein. Du siehst dann auch, was später dazukommt.' },
      { ...RAUPE.filter, titel: 'Zurück zu allen Rezepten', text: allesHier },
    ] : !$('oPlus').hidden ? [
      { ziel: eins('#oPlus'), titel: 'Rezepte hinzufügen', text: 'Wähle aus allen Rezepten aus. Ohne Haken kommt ein Rezept wieder aus dem Ordner heraus.' },
      { ziel: eins('#oLeute'), titel: 'Mitlesen lassen', text: 'Gib den Ordner frei und schicke deinen Freunden den Link. Sie sehen auch, was später dazukommt. Ändern kannst nur du.' },
      { ziel: eins('#oTun'), rund: 14, titel: 'Bearbeiten', text: 'Hier änderst du den Namen oder löschst den Ordner. Deine Rezepte bleiben.' },
      { ziel: () => [...imBild('#l-ordner')(), ...erste('#l-ordner .leer')].slice(0, 1), rund: 24, titel: () => erste('#l-ordner .kachel').length ? 'Deine Rezepte' : 'Noch leer', text: () => erste('#l-ordner .kachel').length ? 'Sie funktionieren hier genauso wie bei „Rezepte“: antippen, lange drücken, Herz und Einkaufswagen.' : 'Lege hier deine ersten Rezepte hinein.' },
      sortieren('#o-auf'), ansicht('#o-auf'),
      { ziel: viele('#oSuchleiste>*'), rund: 27, titel: 'Suche im Ordner', text: 'Findet Rezepte in diesem Ordner nach ihrem Namen.' },
      { ziel: eins('#oZurueck'), titel: 'Zurück', text: 'Zeigt wieder alle Ordner.' },
    ] : [
      { ziel: () => [...imBild('#l-ordner')(), ...erste('#l-ordner .leer')].slice(0, 1), rund: 24, titel: 'Rezepte zum Lesen', text: 'Diese Rezepte gehören jemand anderem. Du kannst sie öffnen und nachkochen, aber nicht ändern.' },
      { ziel: eins('#oWahlAn'), titel: 'Übernehmen', text: 'Wähle aus, was dir gefällt. Mit „Übernehmen“ bekommst du eine eigene Kopie bei deinen Rezepten. Danach gehen auch Kalender, Favorit und Einkaufen.' },
      sortieren('#o-auf'), ansicht('#o-auf'),
      { ziel: eins('#oTun'), rund: 14, titel: 'Entfernen', text: 'Der Ordner verschwindet bei dir. Was du übernommen hast, bleibt.' },
      { ziel: viele('#oSuchleiste>*'), rund: 27, titel: 'Suche im Ordner', text: 'Findet Rezepte in diesem Ordner nach ihrem Namen.' },
      { ziel: eins('#oZurueck'), titel: 'Zurück', text: 'Zeigt wieder alle Ordner.' },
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
      { ziel: eins('#kalHeute'), titel: 'Heute', text: 'Führt zurück zum heutigen Tag.' },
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
      { ziel: eins('#kLos'), titel: 'Los', text: 'Würfelt dir einen Vorschlag. Was du lange nicht gekocht hast, kommt eher dran, Favoriten auch etwas öfter.' },
      { ziel: eins('#kWeg'), titel: 'Zurücksetzen', text: 'Löscht deine Auswahl.' },
    ],
    vorschlag: () => [
      dasBild(eins('#vorschlag .bild.gemischt')),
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
      { ziel: eins('#stift'), titel: 'Ändern', text: 'Stimmt etwas nicht? Hier berichtigst du Ernährung, Gang und Zubereitung.' },
      { ziel: eins('#teilen'), titel: 'Teilen', text: 'Schicke die Karte als PDF oder als Link für andere mit dieser App.' },
      { ziel: eins('#inOrdner'), titel: 'In einen Ordner legen', text: 'Wähle einen oder mehrere Ordner aus oder lege einen neuen an.' },
      { ziel: eins('#nimm'), titel: 'Übernehmen', text: 'Dieses Rezept gehört jemand anderem. Damit bekommst du eine eigene Kopie bei deinen Rezepten.' },
      { ziel: eins('#zoom'), titel: 'Größer', text: 'Vergrößert die Karte und macht sie wieder klein.' },
      { ziel: eins('#muell'), titel: 'Löschen', text: 'Legt das Rezept in den Papierkorb. Dort kannst du es 3 Monate lang zurückholen.' },
      { ziel: eins('#u-rad'), rund: 999, titel: 'Timer', text: 'Drehe am Ring oder tippe auf eine Zahl, dann auf Start. Er klingelt nur, solange die App offen ist.' },
      { ziel: eins('.u-uhr'), titel: 'Stoppuhr', text: 'Misst, wie lange du brauchst. Der grüne Haken speichert die Zeit und trägt das Rezept für heute in den Kalender ein.' },
      { ziel: eins('.u-male'), titel: 'Zuvor', text: 'Deine letzten fünf Zeiten mit Durchschnitt. Zweimal antippen löscht eine Zeit.' },
      { ziel: eins('.unten .mitkarte'), titel: 'Bleibt offen', text: 'Wechselst du unten den Bereich, bleibt das Rezept offen. Mit diesem Knopf kommst du zurück. Nochmal antippen schließt es.' },
    ],
    einst: () => [
      { ziel: eins('#startKarte'), rund: 26, titel: 'Startklar', text: 'Hier richtest du die App ein. Ist alles erledigt, verschwindet diese Karte.' },
      { ziel: eins('#dbZeile'), rund: 26, titel: 'Dropbox', text: 'Sichert alles in deiner eigenen Dropbox und hält deine Geräte auf demselben Stand. Antippen zeigt mehr.' },
      { ziel: eins('#einPille'), rund: 20, titel: 'Rezeptkarten einlesen', text: 'Fügt Rezeptkarten hinzu. Nach dem Antippen wählst du einzelne PDFs oder einen ganzen Ordner.' },
      { ziel: viele('#linkAuf,#linkForm'), rund: 14, titel: 'Rezepte von Freunden', text: 'Hat dir jemand Rezepte als Link geschickt? Füge ihn hier ein. Du siehst sie erst und kannst sie dann hinzufügen.' },
      { ziel: eins('#skillZeile'), rund: 14, titel: 'Rezeptkarten erstellen', text: 'Freiwillig: Deine KI macht aus einem Rezept eine Karte für diese App. Hier bekommst du die Textdatei dafür.' },
      { ziel: eins('#zahlen'), rund: 14, titel: 'Neu, Aktualisiert, Insgesamt', text: 'Nach dem Einlesen siehst du hier, wie viele Rezepte dazugekommen sind und wie viele sich geändert haben.' },
      { ziel: eins('#ponZeile'), rund: 14, titel: 'Kurzbefehl für Pon', text: 'Damit schickt der Einkaufswagen deine Liste an die App Pon.' },
      { ziel: eins('#papier'), rund: 14, titel: 'Papierkorb', text: 'Hier liegen gelöschte Rezepte. Du kannst sie zurückholen, nach 3 Monaten werden sie endgültig gelöscht.' },
      { ziel: eins('#dEinlesen .status'), rund: 12, titel: 'Offline und Version', text: 'Steht hier „bereit“, geht die App auch ohne Internet.' },
      { ...RAUPE.einst, titel: 'Hilfe und Rundgang', text: 'Stehen in der Liste. Schneller geht es so: Tippe nochmal auf die Einstellungen und dann auf das Fragezeichen.' },
    ],
  };
  const huelle = $('rundgang'), dunkel = $('rgDunkel'), ring = $('rgRing'), karte = $('rgKarte'), LUFT = 3, STRICH = 2.5;
  let liste = [], nr = -1, bild = 0, zeit = 0, loch = null, platz = null, wechsel = 0, vorher = null, ganz = false, gerollt = null, treffer = [], kreise = 0;
  const ruhe = ms => new Promise(ok => setTimeout(ok, ms)), wert = w => typeof w === 'function' ? w() : w;

  // Die helle Stelle liegt überall gleich weit um ihr Ziel, auch während es sich noch bewegt, und hat dieselbe Rundung
  function zielRechteck() {
    const s = liste[nr]; let q, rund;
    if (s.kreise) {
      // Kreise eines Raupenmenüs: genau die gläserne Form darum
      const r = $('unten').clientHeight / 2 - 2, m = s.kreise.map(id => { const p = $(id).getBoundingClientRect(); return [p.left + p.width / 2, p.top + p.height / 2]; }), x = m[0][0];
      q = [x - r, Math.min(...m.map(p => p[1])) - r, x + r, m[0][1] + r]; rund = r;
    } else if (s.rechteck) { q = s.rechteck(); rund = s.rund; } else {
      if (!treffer.length || treffer.some(k => !k.isConnected)) treffer = s.ziel?.() || [];
      const n = treffer; if (!n.length) return null;
      const l = n.map(k => k.getBoundingClientRect());
      q = [Math.min(...l.map(p => p.left)), Math.min(...l.map(p => p.top)), Math.max(...l.map(p => p.right)), Math.max(...l.map(p => p.bottom))];
      const eigen = getComputedStyle(n[0]).borderTopLeftRadius; rund = s.rund ?? (eigen.endsWith('%') ? 999 : parseFloat(eigen));
    }
    const luft = Math.max(0, Math.min(LUFT, q[0] - STRICH - 1, innerWidth - q[2] - STRICH - 1)), b = q[2] - q[0] + 2 * luft, h = q[3] - q[1] + 2 * luft;
    return b > 8 && h > 8 ? { x: q[0] - luft, y: q[1] - luft, b, h, r: Math.min(rund + luft, b / 2, h / 2), t: s.kreise ? 1 : 0 } : null;
  }
  // Umriss der hellen Stelle, d weiter außen und um x, y verschoben. t sagt, wie weit er sich zwischen den Kreisen eines Raupenmenüs verjüngt (so tief wie dessen Glas, TAILLE in app.js)
  function umriss(l, d = 0, x = 0, y = 0) {
    const z = v => v.toFixed(2), r = Math.max(0, Math.min(l.r, l.b / 2, l.h / 2)), R = r + d, K = (rad, dreh, px, py) => `A${z(rad)} ${z(rad)} 0 0 ${dreh} ${z(px - x)} ${z(py - y)}`;
    const c = l.x + l.b / 2, u = l.y + l.h - r, h = kreise > 1 ? (l.h - 2 * r) / (kreise - 1) / 2 : 0, t = l.t * Math.max(0, 1 - (l.b / 2 - r) / 4) * Math.min(1, Math.max(0, (h * 2 - r - 10) / 14));
    const b = r * (1 - .38 * t), f = t > .03 ? (b * b + h * h - r * r) / (2 * (r - b)) : 0;
    if (f > d + 2) {
      const q = R / (r + f), bx = (b + f) * q, by = h * q, m = [...Array(kreise).keys()].map(i => u - 2 * h * i), oben = m[kreise - 1]; let p = `M${z(c - x)} ${z(u + R - y)}`;
      for (let i = 0; i < kreise - 1; i++) p += K(R, 1, c - bx, m[i] - by) + K(f - d, 0, c - bx, m[i + 1] + by);
      p += K(R, 1, c, oben - R);
      for (let i = kreise - 1; i > 0; i--) p += K(R, 1, c + bx, m[i] + by) + K(f - d, 0, c + bx, m[i - 1] - by);
      return p + K(R, 1, c, u + R) + 'Z';
    }
    const [x0, y0, x1, y1] = [l.x - d, l.y - d, l.x + l.b + d, l.y + l.h + d], P = (px, py) => `${z(px - x)} ${z(py - y)}`;
    return `M${P(x0 + R, y0)}L${P(x1 - R, y0)}${K(R, 1, x1, y0 + R)}L${P(x1, y1 - R)}${K(R, 1, x1 - R, y1)}L${P(x0 + R, y1)}${K(R, 1, x0, y1 - R)}L${P(x0, y0 + R)}${K(R, 1, x0 + R, y0)}Z`;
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
    // Passt er nirgends ganz, dann in die Ecke, in der er am wenigsten verdeckt, ohne Unterschied unten in der Mitte
    const deckt = p => Math.max(0, Math.min(p.x + w, l.x + l.b) - Math.max(p.x, l.x)) * Math.max(0, Math.min(p.y + h, l.y + l.h) - Math.max(p.y, l.y));
    return [hoehe(u), o].flatMap(y => [mitte, innerWidth - w - rand, rand].map(x => ({ x, y }))).reduce((a, b) => deckt(b) < deckt(a) * .9 ? b : a);
  }
  function male(jetzt) {
    const teil = 1 - Math.exp(-Math.min(50, jetzt - zeit) / 85); zeit = jetzt; bild = requestAnimationFrame(male);
    if (!wechsel) {
      const z = zielRechteck(), p = kartenPlatz(z), naeher = (a, b) => { for (const k in b) a[k] += (b[k] - a[k]) * teil; };
      if (z) loch ? naeher(loch, z) : loch = { x: z.x + z.b / 2, y: z.y + z.h / 2, b: 0, h: 0, r: 0, t: z.t };
      else if (loch) { naeher(loch, { x: loch.x + loch.b / 2, y: loch.y + loch.h / 2, b: 0, h: 0, r: 0 }); if (loch.b < 1) loch = null; }
      platz ? naeher(platz, p) : platz = p;
    }
    const l = loch || { x: 0, y: 0, b: 0, h: 0, r: 0, t: 0 }, band = ring.firstChild, [bx, by] = [l.x - STRICH, l.y - STRICH];
    dunkel.style.clipPath = `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0Z${l.b > 1 ? umriss(l) : ''}")`;
    Object.assign(band.style, { transform: `translate(${bx}px,${by}px)`, width: l.b + 2 * STRICH + 'px', height: l.h + 2 * STRICH + 'px', clipPath: `path(evenodd,"${umriss(l, STRICH, bx, by)}${umriss(l, 0, bx, by)}")` });
    ring.style.opacity = Math.min(1, l.b / 30) * getComputedStyle(huelle).opacity;
    if (platz) karte.style.transform = `translate(${platz.x}px,${platz.y}px)`;
    // Wo der Text über der hellen Stelle liegt, hört der Ring an seinem Rand auf
    const w = karte.offsetWidth, h = karte.offsetHeight, R = 30, x = platz ? platz.x : 0, y = platz ? platz.y : 0, b = (p, q) => `A${R} ${R} 0 0 1 ${p} ${q}`;
    const deckt = platz && x < l.x + l.b + STRICH && y < l.y + l.h + STRICH && x + w > l.x - STRICH && y + h > l.y - STRICH;
    ring.style.clipPath = deckt ? `path(evenodd,"M0 0H${innerWidth}V${innerHeight}H0ZM${x + R} ${y}H${x + w - R}${b(x + w, y + R)}V${y + h - R}${b(x + w - R, y + h)}H${x + R}${b(x, y + h - R)}V${y + R}${b(x + R, y)}Z")` : '';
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
    nr = n; treffer = []; if (s.kreise) kreise = s.kreise.length;
    schreibe(s);
    $('rgWeiter').textContent = n === liste.length - 1 ? (ganz && einrichten() ? 'Einrichten' : 'Fertig') : ganz && n === 0 ? 'Los geht’s' : 'Weiter';
    $('rgZurueck').classList.toggle('aus', !n); $('rgZurueck').disabled = !n; $('rgEnde').classList.toggle('aus', n === liste.length - 1); $('rgEnde').disabled = n === liste.length - 1;
    [...$('rgPunkte').children].forEach((p, i) => p.classList.toggle('an', i === n)); $('rgPunkte').setAttribute('aria-label', `Schritt ${n + 1} von ${liste.length}`);
    wechsel = 0; $('rgText').classList.remove('weg'); karte.classList.remove('wartet');
  }
  // Liegt das Ziel in einer Liste gerade außerhalb, rollt sie dorthin
  function zeigeZiel(s) {
    const [n] = s.ziel?.() || []; if (!n || n.closest('#unten,#anzeige,.fest,#oSuchleiste')) return;
    const p = n.getBoundingClientRect();
    if (p.top < $('oben').offsetHeight || p.bottom > $('unten').getBoundingClientRect().top - 8) { n.style.scrollMarginTop = $('oben').offsetHeight + 12 + 'px'; n.scrollIntoView({ block: p.height > innerHeight / 2 ? 'start' : 'center' }); n.style.scrollMarginTop = ''; }
  }
  function starte(seite = null) {
    if (nr !== -1) return;
    ganz = !seite; vorher = document.activeElement; if (ganz) merke('rundgang', true);
    liste = (ganz ? SCHRITTE : SEITEN[seite]()).filter(s => (!s.wenn || s.wenn()) && (ganz || s.kreise || s.rechteck || s.ziel().length)); if (!liste.length) return;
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
    if (ganz && einrichten()) zeigeEinrichtung(); else if (ganz) { geheZu('rezepte'); scrollTo(0, 0); } else for (const [n, y] of gerollt) n.scrollTop = y;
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
