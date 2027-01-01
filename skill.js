// „Rezeptkarten erstellen“: gibt die Anleitung für die eigene KI (ChatGPT, Claude, Perplexity …) als Textdatei weiter. Freiwillig, die App selbst braucht keine KI
const DATEI = './rezeptkarten-skill.txt', NAME = 'Rezeptkarten-Skill.txt';

export function skill({ $, el, oeffneFenster }) {
  let datei = null, text = '';
  // Vorher laden: Das Teilen muss direkt nach dem Antippen beginnen, sonst lässt das iPhone es nicht zu
  const hole = () => { if (!datei) fetch(DATEI).then(a => { if (!a.ok) throw new Error(a.status); return a.blob(); }).then(b => { datei = new File([b], NAME, { type: 'text/plain' }); }).catch(e => console.warn(e)); };
  function lade() { const a = el('a', { href: datei ? URL.createObjectURL(datei) : DATEI, download: NAME }); document.body.append(a); a.click(); a.remove(); text = 'Die Datei liegt jetzt bei deinen Downloads.'; }
  async function gib() {
    text = '';
    if (!datei) { hole(); text = 'Einen Moment, bitte nochmal tippen.'; return zeichne(); }
    if (!navigator.canShare?.({ files: [datei] })) { lade(); return zeichne(); }
    try { await navigator.share({ files: [datei] }); } catch (e) { if (e.name !== 'AbortError') { console.warn(e); lade(); } }
    zeichne();
  }
  const schritt = (n, name, was, ...mehr) => el('div', { class: 's-s' }, el('div', { class: 's-k' }, el('i', {}, String(n)), el('b', { text: name })), el('div', { class: 's-i' }, was, ...mehr.filter(Boolean)));
  function zeichne() {
    $('kListe').replaceChildren(
      schritt(1, 'Textdatei sichern', 'Darin steht für die KI, wie eine Rezeptkarte geht. Sichere sie in „Dateien“ oder teile sie direkt.', text && el('p', { role: 'status', text }), el('button', { class: 'gross', klick: gib }, 'Textdatei sichern oder teilen')),
      schritt(2, 'An deine KI schicken', 'Zum Beispiel ChatGPT, Claude oder Perplexity. Schreib dazu: „Richte das bei dir ein.“'),
      schritt(3, 'Rezept schicken', 'Als Text, Foto oder PDF. Die fertige Karte liest du hier in der App ein.'));
  }
  $('skillZeile').addEventListener('click', () => { text = ''; hole(); oeffneFenster($('dSkill')); zeichne(); });
}
