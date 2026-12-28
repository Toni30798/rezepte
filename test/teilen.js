/* Rezepte teilen: mehrere PDFs in eine Datei packen (ZIP), auspacken und geteilte Links laden.
   Ein Link führt entweder zu einer einzelnen PDF oder zu einer ZIP-Datei mit mehreren. Beides lässt sich auch ohne die App öffnen */
const HOECHSTENS = 200 * 1024 * 1024;
const ORDNER = 'ordner.json'; // liegt in der ZIP-Datei eines Ordners zum Mitlesen und enthält seinen Namen
const TAFEL = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const pruefzahl = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = TAFEL[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
const fehler = text => Object.assign(new Error(text), { klar: true }); // klar: Der Text ist für die Anzeige gedacht

// dateien: [{ name, inhalt }]. Ohne Verkleinern, PDFs sind schon komprimiert
export function packe(dateien) {
  const teile = [], verzeichnis = []; let stelle = 0;
  const kopf = (kennung, felder) => {
    const v = new DataView(new ArrayBuffer(4 + felder.reduce((s, [, n]) => s + n, 0))); let i = 4; v.setUint32(0, kennung, true);
    for (const [w, n] of felder) { n === 4 ? v.setUint32(i, w, true) : v.setUint16(i, w, true); i += n; }
    return new Uint8Array(v.buffer);
  };
  for (const { name, inhalt } of dateien) {
    const b = new Uint8Array(inhalt), n = new TextEncoder().encode(name);
    // Version 2.0, Namen in UTF-8, unverkleinert, fester Zeitpunkt: Gleicher Inhalt ergibt so immer dieselbe Datei
    const gleich = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [pruefzahl(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
    verzeichnis.push(kopf(0x02014b50, [[20, 2], ...gleich, [0, 2], [0, 2], [0, 2], [0, 4], [stelle, 4]]), n);
    const k = kopf(0x04034b50, gleich); teile.push(k, n, b); stelle += k.length + n.length + b.length;
  }
  const lang = verzeichnis.reduce((s, x) => s + x.length, 0);
  return new Blob([...teile, ...verzeichnis, kopf(0x06054b50, [[0, 2], [0, 2], [dateien.length, 2], [dateien.length, 2], [lang, 4], [stelle, 4], [0, 2]])]).arrayBuffer();
}

export async function entpacke(puffer) {
  const v = new DataView(puffer), aus = []; aus.ordner = null; let ende = puffer.byteLength - 22, summe = 0;
  while (ende >= 0 && v.getUint32(ende, true) !== 0x06054b50) ende--;
  if (ende < 0) throw fehler('Die geteilte Datei ist beschädigt.');
  let i = v.getUint32(ende + 16, true);
  for (let z = v.getUint16(ende + 10, true); z > 0; z--) {
    if (v.getUint32(i, true) !== 0x02014b50) throw fehler('Die geteilte Datei ist beschädigt.');
    const art = v.getUint16(i + 10, true), zahl = v.getUint32(i + 16, true), klein = v.getUint32(i + 20, true), gross = v.getUint32(i + 24, true), n = v.getUint16(i + 28, true), stelle = v.getUint32(i + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(puffer, i + 46, n)).split('/').pop();
    i += 46 + n + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
    if (name !== ORDNER && (!/\.pdf$/i.test(name) || name.startsWith('.'))) continue;
    if ((summe += gross) > HOECHSTENS) throw fehler('Die geteilte Datei ist zu groß.');
    const start = stelle + 30 + v.getUint16(stelle + 26, true) + v.getUint16(stelle + 28, true);
    let inhalt = puffer.slice(start, start + klein);
    if (art === 8) inhalt = await new Response(new Blob([inhalt]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); // von einem anderen Programm neu gepackt
    else if (art) continue;
    if (pruefzahl(new Uint8Array(inhalt)) !== zahl) throw fehler('Die geteilte Datei ist beschädigt.');
    if (name === ORDNER) { try { const o = JSON.parse(new TextDecoder().decode(inhalt)); if (typeof o?.name === 'string') aus.ordner = { name: o.name.trim().slice(0, 60) || 'Ordner' }; } catch { /* dann ist es eine gewöhnliche Sammlung */ } continue; }
    aus.push({ name, inhalt });
  }
  return aus;
}

// Sucht den Link im eingefügten Text, auch mitten in einer Nachricht. Nur Dropbox ist erlaubt
export function linkIn(text) {
  for (const [t] of text.matchAll(/https:\/\/[^\s<>"„“]+/g)) {
    let u; try { u = new URL(t); } catch { continue; }
    if (['www.dropbox.com', 'dropbox.com'].includes(u.hostname) && !u.port && !u.username && /^\/(scl\/f[io]|s|sh)\//.test(u.pathname)) return u;
  }
  return null;
}

// Ein Ordner zum Mitlesen: die Rezepte und sein Name in einer Datei
export const packeOrdner = (name, dateien) => packe([{ name: ORDNER, inhalt: new TextEncoder().encode(JSON.stringify({ v: 1, name })) }, ...dateien]);
// Derselbe Link immer gleich geschrieben, ohne Zusätze
export const linkSchluessel = u => u.origin.replace('//dropbox', '//www.dropbox') + u.pathname + (u.searchParams.get('rlkey') ? '?rlkey=' + u.searchParams.get('rlkey') : '');
export const direktLink = link => { const u = new URL(link); u.hostname = 'dl.dropboxusercontent.com'; return u; };

// Lädt, was hinter dem Link liegt: [{ name, inhalt }], bei einem Ordner zum Mitlesen mit .ordner = { name }. ueberDropbox(link): zweiter Weg mit der eigenen Verbindung
export async function ladeLink(text, ueberDropbox) {
  const link = linkIn(text);
  if (!link) throw fehler('Das ist kein Link zu geteilten Rezepten.');
  if (/^\/(scl\/fo|sh)\//.test(link.pathname)) throw fehler('Links zu ganzen Ordnern gehen nicht. Teile die Rezepte aus der App heraus.');
  if (!navigator.onLine) throw fehler('Dafür brauchst du Internet.');
  const direkt = direktLink(link);
  let inhalt = null, status = 0;
  try {
    const a = await fetch(direkt, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); status = a.status;
    if (+a.headers.get('Content-Length') > HOECHSTENS) throw fehler('Die geteilte Datei ist zu groß.');
    if (a.ok) inhalt = await a.arrayBuffer();
  } catch (e) { if (e.klar) throw e; console.warn(e); }
  if (!inhalt) inhalt = await ueberDropbox(link.href).catch(e => { console.warn(e); return null; });
  if (!inhalt) throw [403, 404, 410].includes(status) ? Object.assign(fehler('Diesen Link gibt es nicht mehr.'), { ende: status !== 403 }) : fehler('Der Link ließ sich nicht laden. Versuche es später nochmal.');
  const anfang = new TextDecoder('latin1').decode(new Uint8Array(inhalt, 0, Math.min(1024, inhalt.byteLength)));
  let l = [];
  if (anfang.startsWith('PK')) l = await entpacke(inhalt);
  else if (anfang.includes('%PDF-')) {
    let name = link.pathname.split('/').pop(); try { name = decodeURIComponent(name.replace(/\+/g, ' ')); } catch { /* bleibt, wie er ist */ }
    l = [{ name: /\.pdf$/i.test(name) ? name : 'Rezept.pdf', inhalt }];
  }
  if (!l.length && !l.ordner) throw fehler('Hinter dem Link liegen keine Rezepte.');
  return Object.assign(l.map(d => ({ ...d, name: d.name.replace(/[\\/:\u0000-\u001f]/g, ' ').normalize('NFC') })), { ordner: l.ordner || null });
}
