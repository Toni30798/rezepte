// „Startklar“: die Einrichtung in zwei Schritten (Dropbox, Kurzbefehl für Pon) und die Zeilen dazu auf der Einstellungsseite.
// Hier endet auch der Rundgang, solange noch etwas fehlt
const DATEI = './pon-kurzbefehl.shortcut', NAME = 'Rezept an Pon.shortcut'; // der Dateiname wird zum Namen des Kurzbefehls, so ruft ihn die App auf
const ICLOUD = ''; // Link „iCloud-Link kopieren“ aus der App Kurzbefehle. Ist er da, führt der Knopf direkt dorthin

export function startklar({ $, el, ikon, DB, merke, erinnere, oeffneFenster, zeigeDropbox, verbinde, versteckt }) {
  let auf = 0, text = '', datei = null;
  const da = () => [DB.verbunden(), erinnere('ponbereit', false) === true], fertig = () => da().every(Boolean);
  // Schon vorher laden: Nach dem Antippen muss das Teilen sofort beginnen, sonst lässt das iPhone es nicht zu
  const hole = () => { if (!ICLOUD && !datei) fetch(DATEI).then(a => { if (!a.ok) throw new Error(a.status); return a.blob(); }).then(b => { datei = new File([b], NAME, { type: 'application/octet-stream' }); }).catch(e => console.warn(e)); };
  function lade() { // ohne Teilen, z. B. am Computer: als Datei sichern
    const a = el('a', { href: datei ? URL.createObjectURL(datei) : DATEI, download: NAME }); document.body.append(a); a.click(); a.remove();
    text = 'Öffne die geladene Datei, dann fragt dich die App Kurzbefehle.';
  }
  async function hinzufuegen() {
    text = '';
    if (ICLOUD) return void (location.href = ICLOUD);
    if (!datei) { hole(); text = 'Einen Moment, bitte nochmal tippen.'; return zeichne(); }
    if (!navigator.canShare?.({ files: [datei] })) { lade(); return zeichne(); }
    try { await navigator.share({ files: [datei] }); text = 'In „Dateien“ gesichert? Tippe die Datei dort an, um den Kurzbefehl hinzuzufügen.'; } catch (e) { if (e.name !== 'AbortError') { console.warn(e); lade(); } }
    zeichne();
  }
  const gross = (t, klick) => el('button', { class: 'gross', klick }, t), leise = (t, klick) => el('button', { class: 's-leise', klick }, t);
  // Schritt: nr = Zahl oder Symbol, an = aufgeklappt
  const schritt = ({ art = '', nr, name, neben = '', inhalt = null, klick = null }) => el('div', { class: 's-s ' + art }, el(klick ? 'button' : 'div', { class: 's-k', ...(klick ? { klick, 'aria-expanded': String(!!inhalt) } : {}) }, el('i', {}, typeof nr === 'number' ? String(nr) : ikon(nr)), el('b', { text: name }), neben && el('small', { text: neben })), inhalt && el('div', { class: 's-i' }, ...inhalt));
  function zeichne() {
    const [db, pon] = da(), ganz = db && pon, s = DB.stand(), weg = versteckt();
    $('startKarte').hidden = ganz || weg; $('startZeile').hidden = !ganz;
    $('startRing').style.setProperty('--a', (db + pon) / 2); $('startRing').classList.toggle('nichts', !db && !pon); $('startZahl').textContent = `${db + pon}/2`;
    $('startText').textContent = !db && !pon ? 'In zwei Schritten eingerichtet' : db ? 'Noch: Kurzbefehl für Pon' : 'Noch: Dropbox anmelden';
    if (!$('dStart').open) return;
    const offen = auf || (!db ? 1 : !pon ? 2 : 0);
    $('sStand').textContent = ganz ? 'Alles eingerichtet' : db || pon ? 'Noch ein Schritt' : 'Nur zwei Schritte';
    $('sListe').replaceChildren(
      schritt({ art: db ? 'da' : offen === 1 ? 'an' : '', nr: db ? 'ok' : 1, name: db ? 'Bei Dropbox angemeldet' : 'Bei Dropbox anmelden', klick: db ? null : () => { auf = 1; zeichne(); },
        inhalt: !db && offen === 1 ? ['Dort liegen deine Rezepte sicher und sind auf allen Geräten gleich.', s.art === 'fehler' && el('p', { class: 'fehler', text: s.text }), s.art === 'laeuft' ? el('p', { text: s.text || 'Verbinde …' }) : gross('Mit Dropbox anmelden', verbinde), s.wartet && s.art !== 'laeuft' && leise('Code von Dropbox eingeben', () => { $('dStart').close(); zeigeDropbox(); })].filter(Boolean) : null }),
      schritt({ art: db ? 'da' : 'auto', nr: db ? 'ok' : 'stern', name: db ? 'Ordner „Rezepte“ ist da' : 'Ordner „Rezepte“ anlegen', neben: db ? '' : 'von selbst' }),
      schritt({ art: (pon ? 'da' : offen === 2 ? 'an' : ''), nr: pon ? 'ok' : 2, name: 'Einkaufen mit Pon', neben: pon ? '' : 'freiwillig', klick: () => { auf = offen === 2 ? (pon ? 0 : 2) : 2; zeichne(); },
        inhalt: offen === 2 ? [el('ol', {}, ...['Pon aus dem App Store laden', ICLOUD ? 'Kurzbefehl hinzufügen, Name bleibt' : 'Kurzbefehl hinzufügen oder in „Dateien“ sichern und dort antippen', 'Im Kurzbefehl deine Liste auswählen'].map(t => el('li', { text: t }))), text && el('p', { role: 'status', text }), gross('Kurzbefehl hinzufügen', hinzufuegen), !pon && leise('Schritt abhaken', () => { merke('ponbereit', true); auf = 0; text = ''; zeichne(); })].filter(Boolean) : null }));
    $('sText').textContent = ganz ? 'Viel Spaß beim Kochen!' : db ? 'Neue Rezeptkarten legst du einfach in den Ordner.' : 'Alles andere macht die App selbst.';
  }
  function oeffne(schrittNr = 0) { auf = schrittNr; text = ''; hole(); oeffneFenster($('dStart')); zeichne(); }
  $('startKarte').addEventListener('click', () => oeffne()); $('startZeile').addEventListener('click', () => oeffne()); $('ponZeile').addEventListener('click', () => oeffne(2));
  return { zeichne, oeffne, fertig };
}
