/* Schreibt die Rezeptdaten (Anhang rezept.json) in einer PDF neu.
   Die bisherigen Bytes bleiben unverändert: Der neue Anhang wird hinten angehängt, wie es das PDF-Format für Änderungen vorsieht („incremental update“).
   Eine Marke merkt sich, wo die eigene Ergänzung beginnt. Die nächste Änderung ersetzt sie, so wächst die Datei nicht */
const MARKE = '\n%RezepteApp ';
// Ein Zeichen je Byte, damit Stellen im Text und in der Datei übereinstimmen
const alsText = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return s; };
const alsBytes = s => Uint8Array.from(s, c => c.charCodeAt(0));
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wert = (woerterbuch, name) => woerterbuch.match(new RegExp(`/${name}\\s*(\\d+\\s+\\d+\\s+R|\\d+|\\[[^\\]]*\\])`))?.[1];

// Länge der Datei ohne die eigene Ergänzung. Hat danach noch ein anderes Programm etwas geändert, bleibt alles stehen
export function ohneErgaenzung(text) {
  const i = text.lastIndexOf(MARKE);
  if (i < 0 || +text.slice(i + MARKE.length).match(/^\d+/)?.[0] !== i) return text.length;
  return text.slice(i).split('%%EOF').length === 2 && /%%EOF\s*$/.test(text) ? i : text.length;
}
async function entpacke(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
// Der Anhang mit genau diesen Daten: { nr, gen }. Der letzte gilt
async function sucheAnhang(text, daten) {
  let fund = null;
  for (const t of text.matchAll(/\/EmbeddedFile(?![A-Za-z])/g)) {
    const kopf = [...text.slice(Math.max(0, t.index - 2000), t.index).matchAll(/(?:^|[\r\n\s])(\d+)\s+(\d+)\s+obj\b/g)].at(-1), s = text.slice(t.index).match(/stream\r?\n/);
    if (!kopf || !s) continue;
    const start = t.index + s.index + s[0].length, buch = text.slice(text.lastIndexOf('obj', t.index), start), l = wert(buch, 'Length');
    let ende = /^\d+$/.test(l || '') ? start + +l : text.indexOf('endstream', start);
    try {
      let b = alsBytes(text.slice(start, ende).replace(/[\r\n]+$/, ''));
      if (/\/FlateDecode/.test(buch)) b = await entpacke(/^\d+$/.test(l || '') ? alsBytes(text.slice(start, ende)) : b);
      if (gleich(JSON.parse(new TextDecoder().decode(b)), daten)) fund = { nr: +kopf[1], gen: +kopf[2] };
    } catch { /* anderer Anhang */ }
  }
  return fund;
}
const zehn = n => String(n).padStart(10, '0');

// Ergibt den Inhalt der PDF mit neuen Daten. alt: bisherige Daten, daran wird der Anhang erkannt
export async function schreibeDaten(puffer, alt, neu) {
  const bytes = new Uint8Array(puffer), ganz = alsText(bytes), n = ohneErgaenzung(ganz), text = ganz.slice(0, n);
  const anhang = await sucheAnhang(ganz, alt);
  if (!anhang) throw new Error('Rezeptdaten in der PDF nicht gefunden');
  // Steht alles wieder wie am Anfang, bleibt genau die ursprüngliche Datei übrig
  if (n < ganz.length && await sucheAnhang(text, neu)) return bytes.slice(0, n).buffer;
  const start = +text.match(/startxref\s+(\d+)\s+%%EOF\s*$/)?.[1], tafel = text.slice(start);
  if (!Number.isFinite(start)) throw new Error('Aufbau der PDF unbekannt');
  const klassisch = /^\s*xref\b/.test(tafel), buch = klassisch ? tafel.slice(tafel.indexOf('trailer')) : tafel.match(/^\s*\d+\s+\d+\s+obj\b([\s\S]*?)stream\r?\n/)?.[1];
  const root = buch && wert(buch, 'Root'), groesse = buch && +wert(buch, 'Size');
  if (!root || !groesse || /\/Encrypt\b/.test(buch)) throw new Error('Aufbau der PDF unbekannt');
  const json = new TextEncoder().encode(JSON.stringify(neu)), dazu = [];
  let hier = n;
  const haenge = x => { const b = typeof x === 'string' ? alsBytes(x) : x; dazu.push(b); hier += b.length; };
  haenge(`${MARKE}${n}\n`);
  const objekt = hier;
  haenge(`${anhang.nr} ${anhang.gen} obj\n<<\n/Type /EmbeddedFile\n/Length ${json.length}\n>>\nstream\n`); haenge(json); haenge('\nendstream\nendobj\n');
  const xref = hier, rest = `/Root ${root}${['Info', 'ID'].map(k => wert(buch, k) ? ` /${k} ${wert(buch, k)}` : '').join('')} /Prev ${start}`;
  if (klassisch) haenge(`xref\n0 1\n0000000000 65535 f \n${anhang.nr} 1\n${zehn(objekt)} ${String(anhang.gen).padStart(5, '0')} n \ntrailer\n<< /Size ${groesse} ${rest} >>\n`);
  else {
    // Neuere PDFs führen ihr Verzeichnis als Objekt, dann muss die Ergänzung das auch tun
    const zeile = (stelle, gen) => [1, stelle >>> 24, stelle >>> 16 & 255, stelle >>> 8 & 255, stelle & 255, gen >> 8, gen & 255];
    haenge(`${groesse} 0 obj\n<< /Type /XRef /Size ${groesse + 1} /W [1 4 2] /Index [${anhang.nr} 1 ${groesse} 1] ${rest} /Length 14 >>\nstream\n`);
    haenge(Uint8Array.from([...zeile(objekt, anhang.gen), ...zeile(xref, 0)])); haenge('\nendstream\nendobj\n');
  }
  haenge(`startxref\n${xref}\n%%EOF\n`);
  const aus = new Uint8Array(hier); aus.set(bytes.subarray(0, n)); let i = n;
  for (const b of dazu) { aus.set(b, i); i += b.length; }
  return aus.buffer;
}
