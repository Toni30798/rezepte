// Stoppuhr und Timer im offenen Rezept, dazu die letzten fünf gestoppten Zeiten („Zuvor“).
// Jedes Rezept hat seine eigene Stoppuhr und seinen eigenen Timer. Beides bleibt auf diesem Gerät (stoppuhr), die Zeiten werden abgeglichen (zeiten).
// Gemerkt werden nur Zeitpunkte: So stimmt alles auch nach dem Sperren oder neuen Öffnen.
const $ = i => document.getElementById('u-' + i), zwei = n => String(n).padStart(2, '0');
const RUNDE = 30, HOECHST = 240, KLINGELT = 60e3; // Minuten je Umdrehung, längster Timer, so lange klingelt er höchstens
const uhr = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${zwei(m)}:${zwei(s % 60)}` : `${m}:${zwei(s % 60)}`; };
const leerS = () => ({ start: 0, summe: 0 }), leerT = () => ({ ende: 0, dauer: 0 }); // T.fern: Der Timer der Uhr klingelt, die App zeigt nur die Zeit

// Die Uhr klingelt auch bei gesperrtem Gerät: Der Kurzbefehl „Rezept-Timer“ bekommt die Minuten als Text und stellt damit ihren Timer
const KURZBEFEHL = 'Rezept-Timer';

// merke, erinnere: Speicher der App. wach: der Bildschirm soll neu entscheiden, ob er an bleibt
// gekocht(datei): das Rezept ist gekocht. Gibt zurück, wie sich das rückgängig machen lässt, oder null
export function uhren({ merke: lege, erinnere, wach, gekocht, melde }) {
const alle = erinnere('stoppuhr', {}), anzeige = document.getElementById('anzeige'), zu = () => anzeige.hidden;
for (const [d, x] of Object.entries(alle)) if (!x?.S || !x?.T) delete alle[d];
let datei = '', name = '', karte = null, S = leerS(), T = leerT(), davor = null, neueste = '', rueckUhr = 0;
function merke() {
  if (S.start || S.summe || T.ende) alle[datei] = { S, T, name }; else delete alle[datei];
  lege('stoppuhr', alle); wach();
}
const laufend = () => Object.values(alle).some(x => x.T.ende), klingelnd = () => Object.values(alle).some(x => x.T.ende && !x.T.fern);

/* ---------- Weiche Wechsel ---------- */
// Bewegt sich wie die App auch bei „Bewegung reduzieren“
const glatt = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
// Tauscht einen Text. Ändert sich seine Art (z. B. „Läuft“ zu „Angehalten“), blendet der alte aus und der neue ein; reines Weiterzählen bleibt ruhig
function wechsel(el, text, art) {
  if (el.dataset.art !== undefined && el.dataset.art !== String(art)) {
    const g = document.createElement('i'), c = getComputedStyle(el); g.textContent = el.textContent; g.setAttribute('aria-hidden', 'true');
    g.style.cssText = `position:absolute;left:${el.offsetLeft}px;top:${el.offsetTop}px;width:${el.offsetWidth}px;font:${c.fontStyle} ${c.fontWeight} ${c.fontSize}/${c.lineHeight} ${c.fontFamily};letter-spacing:${c.letterSpacing};padding:${c.padding};color:${c.color};text-align:${c.textAlign};white-space:nowrap;display:block;pointer-events:none`;
    el.after(g); g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }); setTimeout(() => g.remove(), 170); el.animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1 }], { duration: 420 });
  }
  el.dataset.art = art; if (el.textContent !== String(text)) el.textContent = text;
}

/* ---------- Drehring ---------- */
let roh = 0, wert = 0, zieht = null, fertig = false; // roh: genaue Stellung, wert: ganze Minuten
const R = 132, punkt = (w, r) => [150 + r * Math.sin(w * 2 * Math.PI), 150 - r * Math.cos(w * 2 * Math.PI)], farbe = i => `var(--r${Math.min(4, i + 1)})`;
function zeichneRad(min) {
  const runde = Math.max(0, Math.ceil(min / RUNDE - 1e-9) - 1), teil = min / RUNDE - runde, [x, y] = punkt(teil, R);
  // Volle Runden liegen als ganzer Ring darunter, jede weitere Runde kommt dunkler darüber
  let s = runde ? `<circle cx="150" cy="150" r="${R}" stroke="${farbe(runde - 1)}"/>` : '';
  const o = Math.min(1, teil / .012); // Anfang einer Runde blendet ein und aus, statt als Punkt aufzutauchen
  if (teil > .0005) { const [x0, y0] = punkt(0, R); s += teil > .9995 ? `<circle cx="150" cy="150" r="${R}" stroke="${farbe(runde)}"/>` : `<path stroke-opacity="${o}" stroke="${farbe(runde)}" d="M${x0} ${y0}A${R} ${R} 0 ${teil > .5 ? 1 : 0} 1 ${x} ${y}"/>`; }
  $('ringe').innerHTML = s;
  // Der Griff trägt das x, sobald eine Zeit eingestellt ist. Läuft der Timer, bleibt nur der Ring mit rundem Ende
  $('griff').setAttribute('transform', `translate(${x} ${y})`); $('griffx').style.opacity = wert ? 1 : 0; $('griffp2').style.opacity = wert ? 0 : 1;
  // Zahlen zählen mit jeder Runde weiter: 5 bis 30, dann 35 bis 60
  if ($('marken').dataset.r !== String(runde)) {
    const alt = $('marken').lastElementChild, neu = document.createElementNS('http://www.w3.org/2000/svg', 'g'); $('marken').dataset.r = runde;
    neu.innerHTML = [5, 10, 15, 20, 25, 30].map(m => { const [a, b] = punkt(m / 30, 97); return `<text class="u-marke" x="${a}" y="${b}">${m + runde * RUNDE}</text>`; }).join('');
    $('marken').replaceChildren(...(alt ? [alt, neu] : [neu]));
    if (alt) { alt.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }); neu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 }); setTimeout(() => alt.remove(), 250); }
  }
}
$('striche').innerHTML = Array.from({ length: 30 }, (_, i) => { if (i % 5 === 4) return ''; const [a, b] = punkt((i + 1) / 30, 110), [c, d] = punkt((i + 1) / 30, 106); return `<path class="u-strich" d="M${a} ${b}L${c} ${d}"/>`; }).join('');
const winkel = e => { const b = $('rad').getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; return { w: (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1, weit: Math.hypot(x, y) / b.width }; };
function setze(min, f = false) { roh = Math.max(0, Math.min(HOECHST, min)); wert = f ? hin : Math.round(roh); fertig = f; zeichne(); }
let lauf = 0, hin = null; // hin: Ziel einer laufenden Bewegung
function gleite(ziel, f = false) { cancelAnimationFrame(lauf); hin = ziel; const von = roh, t0 = performance.now(), dauer = f ? 900 : 200 + Math.min(400, Math.abs(ziel - von) * 8), schritt = t => { const p = Math.max(0, Math.min(1, (t - t0) / dauer)); setze(von + (ziel - von) * (1 - (1 - p) ** 3), f); if (p < 1) lauf = requestAnimationFrame(schritt); else hin = null; }; lauf = requestAnimationFrame(schritt); }
$('rad').addEventListener('pointerdown', e => {
  if (T.ende || e.target.closest('.u-tk button')) return; const { w, weit } = winkel(e); if (weit < .27) return;
  // Drehen zählt ab der jetzigen Zeit, egal wo der Finger liegt, wie bei einer Eieruhr. Kurz tippen: Griff = 0, Marke = diese Zeit
  cancelAnimationFrame(lauf); if (hin !== null) setze(hin); hin = null;
  const b = $('rad').getBoundingClientRect(), [gx, gy] = punkt((roh / RUNDE) % 1, R), mass = b.width / 300;
  zieht = { id: e.pointerId, w, x: e.clientX, y: e.clientY, tipp: true, innen: weit < .37, griff: Math.hypot(e.clientX - b.left - gx * mass, e.clientY - b.top - gy * mass) < Math.max(26 * mass, 18) }; try { $('rad').setPointerCapture(e.pointerId); } catch {} e.preventDefault();
});
$('rad').addEventListener('pointermove', e => {
  if (!zieht || e.pointerId !== zieht.id) return; const { w, weit } = winkel(e); if (weit < .06) return;
  if (zieht.tipp && Math.hypot(e.clientX - zieht.x, e.clientY - zieht.y) < 7) return; zieht.tipp = false; // ein leichtes Zittern beim Tippen ist noch kein Drehen
  let d = w - zieht.w; d -= Math.round(d); if (Math.abs(d) < .002) return; cancelAnimationFrame(lauf); zieht.w = w; setze(roh + d * RUNDE);
});
const los = e => { if (!zieht || e.pointerId !== zieht.id) return; const { tipp, griff, w, innen } = zieht; zieht = null;
  if (tipp && e.type === 'pointerup') {
    if (griff) { if (wert) gleite(0); return; }
    const k = Math.round(w * 6); if (Math.abs(w * 6 - k) < .3 && (wert || innen || k % 6)) gleite(+$('marken').dataset.r * RUNDE + (k || 6) * 5); return; // genau die Zahl, die dort steht. Bei 0 zählt oben nur die Zahl 30 selbst, damit knapp neben der 0 nichts springt
  }
  if (Math.abs(roh - wert) > .01) gleite(wert); };
$('rad').addEventListener('pointerup', los); $('rad').addEventListener('pointercancel', los);
$('rad').addEventListener('keydown', e => { if (e.key === 'Home' && !T.ende) { e.preventDefault(); gleite(0); } const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key]; if (d && !T.ende) { e.preventDefault(); setze(wert + d); } });
$('tLos').addEventListener('click', () => { if (!T.ende && wert) { T = { ende: Date.now() + wert * 6e4, dauer: wert }; tonAn(); } fertig = false; merke(); zeichne(); });
$('tUhr').addEventListener('click', () => {
  if (T.ende || !wert) return; const min = wert; T = { ende: Date.now() + min * 6e4, dauer: min, fern: true }; fertig = false; merke(); zeichne();
  location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(KURZBEFEHL)}&input=text&text=${min}`;
});
// Das x in der Mitte gibt es nur, während der Timer läuft: beendet ihn und stellt auf 0
$('tWeg').addEventListener('click', () => { if (T.ende) { const { fern } = T; roh = (T.ende - Date.now()) / 6e4; T = leerT(); merke(); tonAus(); if (fern) melde('Der Timer in der Uhr läuft noch. Beende ihn dort.'); } gleite(0); });

/* ---------- Stoppuhr ---------- */
const gestoppt = () => (S.summe + (S.start ? Date.now() - S.start : 0)) / 1000;
$('sLos').addEventListener('click', () => { if (S.start) S = { start: 0, summe: S.summe + Date.now() - S.start }; else S = { ...S, start: Date.now() }; merke(); zeichne(); });
$('sNeu').addEventListener('click', () => { $('sNeu').firstElementChild.firstElementChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 550, easing: 'cubic-bezier(.3,.8,.3,1)' }); nullung++; S = { start: S.start ? Date.now() : 0, summe: 0 }; merke(); zeichne(); });
$('sOk').addEventListener('click', () => {
  const min = Math.max(1, Math.round(gestoppt() / 60)), alt = S, wann = String(Date.now()), wo = datei;
  S = leerS(); nullung++; merke(); neueste = wann; setzeZeit(wo, wann, min);
  const zurueck = gekocht(wo); // gekocht: ab in den Kalender
  rueckgaengig(() => { zurueck?.(); setzeZeit(wo, wann, null); if (!S.start && !S.summe) { S = alt; nullung++; merke(); } });
});
// zeiten: Rezept zu { Zeitpunkt: Minuten }. Jeder Eintrag steht für sich, damit beim Abgleich zweier Geräte keiner verloren geht
const zeitenVon = d => Object.entries(erinnere('zeiten', {})[d] || {}).filter(([k, m]) => Number(k) > 0 && Number.isFinite(m)).sort((a, b) => b[0] - a[0]);
function setzeZeit(d, wann, min) {
  const z = erinnere('zeiten', {}), l = z[d] ||= {};
  if (min === null) delete l[wann]; else l[wann] = min;
  if (!Object.keys(l).length) delete z[d];
  lege('zeiten', z);
}
function rueckgaengig(tu) {
  davor = tu; clearTimeout(rueckUhr); rueckUhr = setTimeout(() => { davor = null; zeichneMale(); }, 6000); zeichne(); zeichneMale();
}
$('rueck').addEventListener('click', () => { const tu = davor; davor = null; clearTimeout(rueckUhr); tu?.(); zeichne(); zeichneMale(); });
const tagText = k => { const d = new Date(Number(k)); return d.toDateString() === new Date().toDateString() ? 'Heute' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }).replace(/\.$/, ''); };
let gezeigt = null, wegUhr = 0;
const entwaffne = () => { clearTimeout(wegUhr); for (const e of $('liste').querySelectorAll('.u-weg')) e.classList.remove('u-weg'); };
function kachel([k, min]) {
  const b = document.createElement('button'), m = document.createElement('b'), t = document.createElement('span'), x = document.createElement('i');
  b.dataset.id = k; m.textContent = min; t.textContent = tagText(k); x.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-x"/></svg>'; b.append(m, t, x);
  if (k === neueste) b.className = 'u-neu';
  b.setAttribute('aria-label', `${min} Minuten, ${t.textContent}. Zweimal tippen löscht`);
  // Erst zeigt die Kachel ein x, der zweite Tipp löscht. So geht nichts aus Versehen verloren
  b.addEventListener('click', () => {
    if (!b.classList.contains('u-weg')) { entwaffne(); b.classList.add('u-weg'); wegUhr = setTimeout(entwaffne, 3000); return; }
    const wo = datei; clearTimeout(wegUhr); setzeZeit(wo, k, null); rueckgaengig(() => setzeZeit(wo, k, min));
  });
  return b;
}
function zeichneMale() {
  const L = $('liste'), male = zeitenVon(datei).slice(0, 5), neu = male.map(m => m.join()).join(' '), erst = gezeigt === null;
  if (neu !== gezeigt) { // Zeiten rücken weiter, die neue blendet ein, die älteste aus
    const alt = new Map([...L.children].filter(e => !e.matches('.u-geist')).map(e => [e.dataset.id, e])), wo = new Map([...alt].map(([k, e]) => [k, [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight]]));
    if (male.length) L.replaceChildren(...male.map(kachel));
    else { const p = document.createElement('p'); p.dataset.id = 'leer'; p.textContent = 'Stoppe beim Kochen die Zeit, dann steht sie hier.'; L.replaceChildren(p); }
    if (!erst) {
      const zeit = { duration: 480, easing: 'cubic-bezier(.3,.9,.3,1)' };
      for (const e of [...L.children]) { const w = wo.get(e.dataset.id); alt.delete(e.dataset.id); e.animate(w ? [{ transform: `translate(${w[0] - e.offsetLeft}px,${w[1] - e.offsetTop}px)` }, { transform: 'none' }] : [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], zeit); }
      for (const [k, e] of alt) { const [l, o, b, h] = wo.get(k); e.classList.add('u-geist'); e.style.cssText = `position:absolute;left:${l}px;top:${o}px;width:${b}px;height:${h}px`; L.append(e); e.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }], { duration: 300, fill: 'forwards' }); setTimeout(() => e.remove(), 300); }
    }
    gezeigt = neu; const d = male.length ? Math.round(male.reduce((a, m) => a + m[1], 0) / male.length) : 0;
    $('mittel').classList.toggle('u-aus', !d); if (d) wechsel($('mZahl'), `${d} min`, d);
  }
  $('schnitt').textContent = karte ? `Karte: ${karte} min` : ''; $('schnitt').classList.toggle('u-aus', !!davor); $('rueck').classList.toggle('u-aus', !davor);
}

/* ---------- Knöpfe der Stoppuhr als Wassertropfen ----------
   Drei Pillen, gezeichnet als eine flüssige Form. auf: 0 = ein Knopf, 1 = oben löst sich ein zweiter. teil: 0 = untere Pille ganz, 1 = in zwei geteilt.
   lauf: Farbe und Symbol des Hauptknopfs. Jede Bewegung kann mitten drin umkehren. */
const G = { auf: 0, teil: 0, lauf: 0 }, Z = { auf: 0, teil: 0, lauf: 0 }, DAUER = { auf: 760, teil: 720, lauf: 420 }, RAND = 14, LUFT = 6; let tropfUhr = 0, zuletzt = 0, stand = '';
const misch = (a, b, t) => a + (b - a) * t, feder = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2, zieh = t => t <= 0 ? 0 : t >= 1 ? 1 : glatt(t / .68) + (t > .5 ? .13 * Math.sin((t - .5) * 2 * Math.PI) ** 2 : 0);
const pille = (x, y, [l, o, b, h]) => { const r = Math.min(b, h) / 2, qx = Math.max(Math.abs(x - l - b / 2) - b / 2 + r, 0), qy = Math.max(Math.abs(y - o - h / 2) - h / 2 + r, 0); return Math.hypot(qx, qy) - r; };
const verschmelze = (a, b, k) => { if (k < .01) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const ton = n => { let h = getComputedStyle(document.documentElement).getPropertyValue(n).trim().slice(1); if (h.length < 5) h = [...h].map(c => c + c).join(''); return [0, 2, 4, 6].map(i => i < h.length ? parseInt(h.slice(i, i + 2), 16) / (i === 6 ? 255 : 1) : 1); };
const farbmix = (a, b, t) => { const w = misch(a[3], b[3], t); return [0, 1, 2].map(i => misch(a[i] * a[3], b[i] * b[3], t) / (w || 1)).concat(w); }, rgba = ([a, b, c, d], f = 1) => `rgba(${a | 0},${b | 0},${c | 0},${d * f})`;
// Umriss der Form als Linienzug (Höhenlinie bei 0)
function umriss(d, B, H) {
  const s = 3, n = Math.ceil(B / s) + 1, m = Math.ceil(H / s) + 1, w = new Float32Array(n * m), nach = new Map(), ort = new Map(), T = 0, Re = 1, U = 2, L = 3;
  const S = [[], [U, L], [Re, U], [Re, L], [T, Re], [T, Re, U, L], [T, U], [T, L], [L, T], [U, T], [L, T, Re, U], [Re, T], [L, Re], [U, Re], [L, U], []];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) w[j * n + i] = d(i * s, j * s);
  const kante = (i, j, k) => { const x = k === Re ? i + 1 : i, y = k === U ? j + 1 : j, quer = k === T || k === U, id = 2 * (y * n + x) + (quer ? 0 : 1); if (!ort.has(id)) { const a = w[y * n + x], b = w[quer ? y * n + x + 1 : (y + 1) * n + x], t = a / (a - b); ort.set(id, quer ? [(x + t) * s, y * s] : [x * s, (y + t) * s]); } return id; };
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) { const q = j * n + i, z = S[(w[q] < 0 ? 8 : 0) + (w[q + 1] < 0 ? 4 : 0) + (w[q + n + 1] < 0 ? 2 : 0) + (w[q + n] < 0 ? 1 : 0)]; for (let e = 0; e < z.length; e += 2) nach.set(kante(i, j, z[e]), kante(i, j, z[e + 1])); }
  const p = new Path2D(); while (nach.size) { const start = nach.keys().next().value; let k = start, erst = true; while (nach.has(k)) { const [x, y] = ort.get(k), f = nach.get(k); nach.delete(k); erst ? p.moveTo(x, y) : p.lineTo(x, y); erst = false; k = f; } p.closePath(); }
  return p;
}
function maleTropfen() {
  const B = $('kn').clientWidth, H = $('kn').clientHeight; if (!B) return; const reihe = H < 60, h = reihe ? H : (H - LUFT) / 2, tief = H - h, p = G.auf, q = G.teil, v = zieh(p), u = zieh(q);
  const ganz = [0, tief, B, h]; let A, U, k = 0;
  if (reihe) { const a = misch((B - LUFT) * .615, (B - 2 * LUFT) * .44, glatt(q)); A = [0, 0, a, h]; U = [a + LUFT, 0, B - a - LUFT, h]; }
  else { // Der Tropfen quillt aus der Mitte, steigt auf, reißt ab und breitet sich dann aus
    const b = misch(h, B, 1 - (1 - glatt((p - .5) / .5)) ** 1.5); A = [(B - b) / 2, tief * (1 - feder(p / .72)), b, h]; U = ganz; k = 30 * glatt(p / .16) * (1 - glatt((p - .36) / .36));
  }
  const halb = (U[2] - LUFT) / 2, UL = [U[0], U[1], halb, h], UR = [U[0] + halb + LUFT, U[1], halb, h];
  const unten = (x, y) => { const g = pille(x, y, U); return q <= 0 ? g : misch(g, verschmelze(pille(x, y, UL), pille(x, y, UR), 16 * (1 - glatt(q / .75))), u); };
  const form = (x, y) => { x -= RAND; y -= RAND; if (p <= 0) return pille(x, y, ganz); return reihe ? misch(pille(x, y, ganz), verschmelze(pille(x, y, A), unten(x, y), 16 * (1 - glatt(p / .75))), v) : verschmelze(pille(x, y, A), unten(x, y), k); };
  const c = $('tropfen'), dp = Math.min(3, devicePixelRatio || 1), bw = B + 2 * RAND, bh = H + 2 * RAND; if (c.width !== Math.round(bw * dp) || c.height !== Math.round(bh * dp)) { c.width = Math.round(bw * dp); c.height = Math.round(bh * dp); c.style.width = bw + 'px'; c.style.height = bh + 'px'; }
  const x = c.getContext('2d'); x.setTransform(dp, 0, 0, dp, 0, 0); x.clearRect(0, 0, bw, bh);
  // Farben fließen zwischen den Tropfen ineinander, an der Engstelle am weichsten
  const haupt = farbmix(ton('--akf'), ton('--tx'), glatt(G.lauf)), fU = farbmix(ton('--akf'), ton('--fu'), glatt((p - .1) / .75)), fR = farbmix(fU, [42, 125, 64, 1], glatt(q / .85));
  const weg = umriss(form, bw, bh), breit = (t, spalt) => Math.max(spalt / 2, misch(20, .5, glatt(t / .7))), mU = RAND + U[0] + U[2] / 2, bU = breit(q, LUFT), quer = x.createLinearGradient(0, 0, bw, 0), stopp = (g, ort, laenge, f) => g.addColorStop(Math.max(0, Math.min(1, ort / laenge)), f);
  if (reihe && p > 0) { const mA = RAND + A[2] + LUFT / 2, bA = breit(p, LUFT); stopp(quer, mA - bA, bw, rgba(haupt)); stopp(quer, mA + bA, bw, rgba(fU)); }
  stopp(quer, mU - bU, bw, rgba(p > 0 ? fU : haupt)); stopp(quer, mU + bU, bw, rgba(p > 0 ? fR : haupt)); x.fillStyle = quer;
  if (reihe || p <= 0) x.fill(weg);
  else { // oben und unten getrennt füllen, damit durchscheinende Farben nicht doppelt liegen
    x.fill(weg); const mA = RAND + (A[1] + h + tief) / 2, bA = Math.max((tief - A[1] - h) / 2, misch(20, .5, glatt((p - .4) / .32))), hoch = (a, b) => { const g = x.createLinearGradient(0, 0, 0, bh); stopp(g, mA - bA, bh, a); stopp(g, mA + bA, bh, b); return g; };
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = hoch('#000', '#0000'); x.fillRect(0, 0, bw, bh); x.globalCompositeOperation = 'lighter'; x.fillStyle = hoch(rgba(haupt), rgba(haupt, 0)); x.fill(weg); x.globalCompositeOperation = 'source-over';
  }
  // Die echten Knöpfe liegen unsichtbar über den Tropfen und tragen die Symbole
  const lege = (b, [l, o, w, hh]) => { b.style.left = l + 'px'; b.style.top = o + 'px'; b.style.width = w + 'px'; b.style.height = hh + 'px'; }, zeige = (i, o) => { i.style.opacity = o; i.style.transform = `scale(${misch(.5, 1, o)})`; };
  const rA = reihe ? [0, 0, misch(B, A[2], v), h] : p < .02 ? ganz : [0, A[1], B, h], [play, halt] = $('sLos').children; lege($('sLos'), rA); zeige(play, glatt(1 - G.lauf * 2)); zeige(halt, glatt(G.lauf * 2 - 1));
  const uL = [misch(U[0], UL[0], u), U[1], misch(U[2], UL[2], u), h]; lege($('sNeu'), uL); lege($('sOk'), UR); zeige($('sNeu').firstElementChild, glatt((p - .35) / .55)); zeige($('sOk').firstElementChild, glatt((q - .3) / .6));
  for (const [b, an, w] of [['sNeu', Z.auf, p], ['sOk', Z.teil, q]]) { $(b).style.visibility = w > 0 || an ? '' : 'hidden'; $(b).style.pointerEvents = an ? '' : 'none'; } $('sLos').style.zIndex = Z.auf ? '' : 1;
}
function tropfe(sofort) {
  const da = !!(S.start || S.summe); Object.assign(Z, { auf: +da, teil: +(da && !S.start), lauf: +!!S.start });
  if (sofort) Object.assign(G, Z); const neu = [$('kn').clientWidth, $('kn').clientHeight, ton('--tx'), ton('--fu')].join();
  if (Object.keys(Z).every(k => G[k] === Z[k])) { if (neu + Object.values(Z) !== stand) { stand = neu + Object.values(Z); maleTropfen(); } return; }
  if (tropfUhr) return; zuletzt = performance.now(); tropfUhr = requestAnimationFrame(function schritt(t) {
    const dt = Math.max(0, Math.min(50, t - zuletzt)); zuletzt = t; let fertig = true;
    for (const k in Z) { if (k === 'auf' && !Z.auf && G.teil > .45) { fertig = false; continue; } // erst unten verbinden, dann den oberen Tropfen aufnehmen
      const d = dt / DAUER[k]; G[k] = Z[k] > G[k] ? Math.min(Z[k], G[k] + d) : Math.max(Z[k], G[k] - d); if (G[k] !== Z[k]) fertig = false; }
    maleTropfen(); tropfUhr = fertig ? 0 : requestAnimationFrame(schritt); if (fertig) stand = '';
  });
}
addEventListener('resize', () => { if (!zu()) tropfe(); });

/* ---------- Anzeige ---------- */
let ersteAnzeige = true, nullung = 0; // zählt mit, wie oft die Stoppuhr auf 0 gestellt wurde, damit die Zahl dann überblendet
function zeichne() {
  const rest = T.ende ? Math.max(0, (T.ende - Date.now()) / 1000) : 0;
  const an = !!T.ende; $('rad').classList.toggle('u-laeuft', an); zeichneRad(an ? rest / 60 : roh);
  const lang = an && rest >= 3600; wechsel($('tZahl'), an ? uhr(Math.ceil(rest)) : wert, an ? lang ? 'lang' : 'uhr' : 'min'); $('tZahl').classList.toggle('u-lang', lang); const e = new Date(an ? T.ende : Date.now() + wert * 6e4);
  wechsel($('tText'), fertig ? 'Fertig!' : an || wert ? `${an ? T.fern ? 'Uhr, ' : '' : 'min, '}bis ${e.getHours()}:${zwei(e.getMinutes())}` : 'min aufdrehen', fertig ? 'fertig' : an ? 'an' : wert ? 'wert' : 'leer');
  $('tLos').classList.toggle('u-aus', an); $('tUhr').classList.toggle('u-aus', an); $('tLos').disabled = $('tUhr').disabled = !wert; $('tWeg').classList.toggle('u-aus', !an);
  $('rad').setAttribute('aria-valuenow', wert); $('rad').setAttribute('aria-valuetext', `${wert} Minuten`);
  const s = gestoppt(), st = S.start ? 'Läuft' : S.summe ? 'Angehalten' : 'Stoppuhr'; wechsel($('sZahl'), uhr(s), nullung); wechsel($('sText'), st, st);
  $('sLos').setAttribute('aria-label', S.start ? 'Stopp' : S.summe ? 'Weiter' : 'Start'); tropfe(ersteAnzeige); ersteAnzeige = false;
}

/* ---------- Klingeln ----------
   Der Ton geht nur, solange die App offen ist, dann aber auch bei stummem iPhone (audioSession „playback“). Nach dem Antippen von Start
   bleibt die Tonausgabe still bereit, sonst dürfte sie später nicht von selbst losklingen. */
let klang = null, klingelUhr = 0, klingelBis = 0; const fertige = new Map(), hinweis = document.getElementById('timerToast');
const sitzung = art => { try { if (navigator.audioSession) navigator.audioSession.type = art; } catch { /* ältere Geräte: dann gilt der Stummschalter */ } };
function tonAn() { try { klang ||= new (window.AudioContext || window.webkitAudioContext)(); if (klang.state !== 'running') klang.resume().catch(() => {}); } catch { /* ohne Ton bleibt der Hinweis */ } }
function tonAus() { if (!klingelnd() && !klingelUhr) klang?.suspend?.().catch(() => {}); }
function laeute() {
  if (Date.now() > klingelBis) return stille();
  if (!klang) return; if (klang.state !== 'running') { klang.resume().catch(() => {}); return; }
  for (const [i, f] of [[0, 880], [.2, 1175], [.4, 1568]]) {
    const t = klang.currentTime + .03 + i, o = klang.createOscillator(), g = klang.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .5); o.connect(g).connect(klang.destination); o.start(t); o.stop(t + .55);
  }
}
function stille() {
  if (klingelUhr) { clearInterval(klingelUhr); klingelUhr = 0; sitzung('auto'); tonAus(); }
}
function hinweisWeg() { stille(); fertige.clear(); hinweis.classList.add('u-aus'); }
hinweis.querySelector('button').addEventListener('click', hinweisWeg);
document.getElementById('uhr').addEventListener('pointerdown', () => { if (fertige.size) hinweisWeg(); });
// Nach neuem Laden oder einem Anruf darf der Ton erst nach der nächsten Berührung wieder
document.addEventListener('click', () => { if (klingelnd() || klingelUhr) tonAn(); });
function pruefe() {
  let neu = false;
  for (const [d, x] of Object.entries(alle)) {
    if (!x.T.ende || x.T.ende > Date.now()) continue;
    const { ende, dauer, fern } = x.T; neu = true; fertige.set(d, [x.name, ende]);
    if (!fern && Date.now() - ende < 2 * 60e3) klingelBis = Date.now() + KLINGELT; // viel zu spät zurück in der App: nur noch der Hinweis
    x.T = leerT(); if (!x.S.start && !x.S.summe) delete alle[d];
    if (d === datei) { T = leerT(); if (!zu()) { roh = 0; wert = dauer; fertig = true; gleite(dauer, true); } }
  }
  if (!neu) return;
  lege('stoppuhr', alle); wach();
  hinweis.querySelector('span').textContent = [...fertige.values()].map(([n, ende]) => { const m = Math.floor((Date.now() - ende) / 6e4); return `${n}: Timer ${m ? `seit ${m} min ` : ''}fertig`; }).join(', '); hinweis.classList.remove('u-aus');
  if (klingelBis > Date.now() && !klingelUhr) { sitzung('playback'); klingelUhr = setInterval(laeute, 1600); laeute(); }
}
const takt = () => { if (laufend()) pruefe(); if (!zu() && !zieht && (S.start || T.ende || wert)) zeichne(); };
setInterval(takt, 250); document.addEventListener('visibilitychange', () => { if (!document.hidden) { takt(); if (klingelnd() && klang) tonAn(); } });

return {
  // Ein Rezept wird gezeigt: alles steht sofort auf seinem Stand, ohne Übergang
  oeffne(d, n, minuten) {
    cancelAnimationFrame(lauf); cancelAnimationFrame(tropfUhr); tropfUhr = 0; clearTimeout(rueckUhr); clearTimeout(wegUhr);
    datei = d; name = n; karte = minuten; S = alle[d]?.S || leerS(); T = alle[d]?.T || leerT(); roh = wert = 0; hin = zieht = davor = gezeigt = null; fertig = false; neueste = ''; stand = '';
    for (const i of ['tZahl', 'tText', 'sZahl', 'sText', 'mZahl']) delete $(i).dataset.art;
    $('marken').replaceChildren(); delete $('marken').dataset.r;
    const u = document.getElementById('uhr'); u.classList.add('u-still'); ersteAnzeige = true; zeichne(); zeichneMale(); requestAnimationFrame(() => requestAnimationFrame(() => u.classList.remove('u-still')));
  },
  neu() { if (!zu() && datei) zeichneMale(); }, // Zeiten kamen von einem anderen Gerät
  timer: laufend, klingelt: klingelnd,
};
}
