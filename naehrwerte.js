// Schätzt aus den Zutaten einer Karte Nährwerte und Herkunft. Rechnet nur auf dem Gerät und genau genug für das Vorschaubild.

// Je Zeile: Namen; Herkunft; Eiweiß, Kohlenhydrate, Fett je 100 g; dann bei Bedarf Gramm je Stück, je EL, je Packung oder Dose
// und wie viel schwerer es fertig gekocht ist.
// Herkunft: g Gemüse, Obst, Hülsenfrüchte, Nüsse, Tofu · b Beilage · m Milch und Ei · f Fleisch und Fisch · - zählt nicht
const TABELLE = `
nudel,pasta,spaghetti,penne,fusilli,farfalle,tagliatelle,linguine,rigatoni,makkaroni,orzo;b;12 71 1.5;60 10 500 2.2
lasagneplatte,lasagneblatt;b;12 71 1.5;18 10 250 2.2
tortellini,tortelloni,ravioli,maultasche;b;11 44 8;50 15 250 1.2
gnocchi,schupfnudel,knodel,kloss;b;4 33 1;80 15 500
spatzle;b;6 28 2.5;60 15 400
reis,risottoreis;b;7 78 .8;60 13 125 2.7
gekochter reis;b;2.7 28 .3;150 15 250
couscous,bulgur,quinoa,hirse;b;13 68 3;60 12 250 2.4
polenta,griess;b;9 73 1.3;60 12 250 3
haferflocke,musli,granola;b;13 59 7;50 8 500 2
cornflakes;b;7 84 1;30 4 375
kartoffel,erdapfel;b;2 16 .1;110 15 1000
susskartoffel;b;1.6 20 .1;280 15 500
pommes,wedges,rosti,krokette;b;3 25 6;100 15 750
kartoffelpuree,kartoffelbrei;b;2 14 3;200 15 500
brot,vollkornbrot;b;8 45 2;45 10 500
knackebrot;b;10 65 2;12 10 200
baguette,ciabatta;b;9 52 2;250 10 250
toast,toastbrot,sandwichtoast;b;8 48 4;25 10 500
brotchen,semmel,bun;b;9 50 3;60 10 300
fladenbrot;b;9 51 2;400 10 400
pita,naan;b;9 52 3;90 10 400
wrap,tortilla,tortillafladen;b;8 50 7;60 10 370
nacho,tortilla-chips,tortillachips;b;7 60 23;5 10 200
reispapier;b;6 80 1;10 10 200
semmelbrosel,paniermehl,panko;b;12 72 3;30 10 400
mehl;b;10 72 1;100 10 1000 1.5
blatterteig;b;6 36 24;45 10 270
filoteig,yufka;b;8 55 3;35 10 250
pizzateig,flammkuchenteig,hefeteig;b;8 49 4;400 10 400
murbeteig;b;6 50 25;300 10 300
keks,butterkeks,loffelbiskuit,zwieback;b;8 72 11;6 8 200
starke,sossenbinder;-;0 86 0;40 9 400
linse;g;24 51 1.5;50 12 500 2.4
belugalinse,berglinse,tellerlinse;g;24 51 1.5;50 12 500 2.4
kichererbse,bohne,kidneybohne;g;7 17 1.5;100 15 240
grune bohne,buschbohne,prinzessbohne,stangenbohne;g;2 5 .2;8 15 400
edamame,sojabohne;g;11 7 5;50 15 400
erbse,zuckerschote;g;5 11 .5;50 15 300
sojaschnetzel,sojagranulat,sojahack;g;50 25 2;50 6 150 2.6
tofu;g;14 2 8;200 15 200
rauchertofu;g;17 2 10;175 15 175
tempeh;g;19 8 11;200 15 200
seitan;g;25 5 2;200 15 200
falafel;g;8 26 12;25 15 200
hummus;g;7 14 20;200 18 200
tahin,tahini,sesammus,sesampaste;g;20 12 56;15 15 250
zwiebel,rote zwiebel;g;1.2 7 .2;90 10 500
schalotte;g;1.5 7 .2;30 10 250
fruhlingszwiebel,lauchzwiebel;g;1.8 5 .3;20 6 120
rostzwiebel;b;6 40 45;50 5 150
knoblauch;g;6 28 .3;4 9 50
lauch,porree;g;2 4 .3;200 10 400
karotte,mohre;g;1 7 .2;80 10 500
paprika,spitzpaprika;g;1 5.5 .3;160 10 500
tomate,fleischtomate;g;1 3.5 .2;100 15 400
kirschtomate,cocktailtomate,cherrytomate,datteltomate;g;1 4 .3;15 15 250
tomatenmark;g;5 17 .5;15 17 200
tomatensauce,tomatensosse,salsa,sugo;g;1.5 7 2;100 15 400
getrocknete tomate;g;6 18 14;8 12 280
zucchini;g;1.6 2.5 .3;220 10 500
aubergine;g;1 3 .2;300 10 300
gurke;g;.6 2 .2;400 10 400
gewurzgurke,essiggurke,cornichon;g;.7 3 .2;30 10 360
brokkoli,broccoli;g;3 3 .3;400 15 500
blumenkohl;g;2 3 .3;700 15 750
romanesco;g;2.5 3 .3;500 15 500
rosenkohl;g;4.5 4 .3;15 15 500
kohl,wirsing,chinakohl,sauerkraut;g;1.4 4 .2;800 15 500
kohlrabi;g;2 4 .1;250 10 250
grunkohl;g;4 3 .9;300 10 450
pak choi,mangold;g;1.7 1.5 .3;200 10 300
kurbis,butternut;g;1.2 7 .2;1000 10 1000
hokkaido,hokkaidokurbis;g;1.7 11 .5;900 10 900
spinat,blattspinat;g;2.8 1 .4;30 10 450
salat,kopfsalat,romana,eisberg,radicchio,chicoree;g;1.2 2 .2;250 5 200
rucola,feldsalat;g;2.3 1.5 .6;50 3 125
pilz,champignon,pfifferling,seitling,shiitake;g;2.7 .8 .3;15 8 250
spargel;g;2 2 .2;40 10 500
sellerie,staudensellerie,stangensellerie;g;1 2.2 .2;50 10 350
knollensellerie;g;1.6 2.5 .3;600 10 600
fenchel;g;1.4 3 .3;250 10 250
rote bete;g;1.6 8.5 .1;120 10 500
radieschen,rettich;g;1 2 .1;10 10 150
mais;g;3 16 1.3;150 15 285
artischocke;g;2.4 3 .1;60 15 240
pastinake,petersilienwurzel;g;1.3 12 .4;120 10 500
suppengrun,gemuse;g;1.5 5 .3;400 15 400
avocado;g;2 2 19;150 15 300
olive;g;1 3 15;4 12 180
ingwer;g;2 11 .8;10 6 50
sprosse;g;3.5 3 .3;50 5 200
chilischote,peperoni,jalapeno;g;1.5 5 .3;10 8 100
apfel;g;.3 12 .2;150 15 1000
kiwi;g;1.1 11 .6;75 15 300
birne;g;.4 12 .2;160 15 1000
banane;g;1.1 20 .2;120 15 500
beere,himbeere,erdbeere,heidelbeere,blaubeere,brombeere,johannisbeere;g;1 7 .4;8 15 250
kirsche,traube;g;.8 14 .3;7 15 350
orange;g;1 8.5 .2;180 15 750
mandarine,clementine;g;.7 10 .3;60 15 175
zitrone;g;.7 3.5 .4;50 15 200
limette;g;.6 2.5 .3;35 15 150
mango,papaya;g;.7 13 .3;280 15 300
ananas;g;.5 12.5 .1;800 15 340
pfirsich,nektarine,aprikose,pflaume,zwetschge;g;.8 10 .1;70 15 480
melone;g;.7 8 .2;1000 15 500
granatapfel;g;1.5 16 1;150 12 150
dattel,feige;g;2 65 .5;10 15 200
rosine,cranberry,trockenobst;g;2 70 .5;1 10 200
apfelmus,apfelmark;g;.3 16 .1;100 18 360
mandel;g;21 6 50;1.2 9 200
walnuss,pekannuss;g;15 7 64;5 8 200
haselnuss,nuss;g;13 8 61;1.2 9 200
cashew,pistazie;g;19 25 46;1.5 9 200
erdnuss;g;26 11 49;1 10 200
pinienkern;g;18 7 60;.2 9 100
sonnenblumenkern,kurbiskern;g;24 11 47;.1 9 200
sesam;g;18 10 50;5 9 100
chiasamen,leinsamen;g;19 6 33;10 10 200
kokosraspel,kokosflocke;g;6 7 62;5 6 200
erdnussbutter,erdnussmus,mandelmus,nussmus,cashewmus;g;24 14 52;16 16 350
kokosmilch;g;1.7 3.5 18;400 15 400
haferdrink,hafermilch;g;.6 7 1.3;200 15 1000
sojadrink,sojamilch;g;3.3 2 1.8;200 15 1000
mandeldrink,mandelmilch,reisdrink;g;.6 3 1.2;200 15 1000
sojajoghurt;g;4 2.5 2.3;150 18 400
milch;m;3.4 4.9 3.5;200 15 1000
buttermilch,kefir;m;3.4 4 .8;200 15 500
kondensmilch;m;7 10 7.5;170 16 340
sahne,schlagsahne;m;2.4 3.3 31;200 15 200
kochsahne,cremefine;m;2.8 4.2 15;250 15 250
saure sahne,sauerrahm;m;3 4 10;200 18 200
schmand;m;2.5 3.4 24;200 18 200
creme fraiche;m;2.4 2.6 30;150 18 150
joghurt,naturjoghurt;m;4 5 3.5;150 18 500
griechischer joghurt;m;6 4 10;150 20 400
skyr;m;11 4 .2;150 20 450
quark,speisequark;m;11 3.5 4.5;250 20 250
magerquark;m;12 4 .2;250 20 500
frischkase;m;6 4 23;200 20 200
huttenkase,korniger frischkase;m;12 3 4.5;200 20 200
ricotta;m;9 3.5 12;250 20 250
mascarpone;m;5 4 45;250 20 250
mozzarella,burrata;m;19 1.5 19;125 15 125
feta,schafskase,hirtenkase;m;16 1 23;200 15 200
halloumi,grillkase;m;22 2 26;225 15 225
paneer;m;19 3 24;225 15 225
kase,gouda,emmentaler,cheddar,edamer,raclette;m;25 .5 29;25 10 200
parmesan,grana padano,pecorino;m;33 0 29;40 6 100
ziegenkase,camembert,brie,gorgonzola,blauschimmelkase;m;19 1 25;150 15 150
butter;m;.7 .6 82;250 12 250
ei,eier;m;12.5 .7 10;55 50 330
eigelb;m;16 .3 32;18 18 100
eiweiss,eiklar;m;11 .7 .2;33 15 100
eis,vanilleeis;m;3.8 24 10;50 25 500
proteinpulver,eiweisspulver,protein-sahnepulver;m;76 7 5;30 8 500
hahnchen,huhn,poulet;f;23 0 2;150 15 400
hahnchenschenkel,hahnchenkeule,hahnchenflugel;f;18 0 11;180 15 800
pute,truthahn;f;24 0 1.5;150 15 400
ente,gans;f;18 0 17;350 15 700
hackfleisch,gehacktes,hack,hackballchen;f;19 0 17;100 15 400
rinderhack,rinderhackfleisch,tatar;f;20 0 13;100 15 400
rind,rindfleisch;f;21 0 6;200 15 500
steak;f;22 0 6;200 15 400
schwein,schweinefleisch;f;21 0 7;150 15 500
schnitzel;f;22 0 3;150 15 400
kotelett;f;20 0 9;200 15 400
gulasch,fleisch;f;20 0 8;200 15 500
lamm;f;19 0 13;150 15 500
schinken;f;20 1 5;20 15 150
speck,bacon,schinkenwurfel,pancetta,guanciale;f;16 1 30;10 12 125
wurst,wurstchen,wiener,salami,chorizo,cabanossi;f;14 1 28;80 15 200
frikadelle,kottbullar;f;16 9 15;60 15 400
fisch,fischfilet;f;19 0 4;150 15 400
lachs;f;20 0 13;140 15 250
raucherlachs,forelle,makrele,hering;f;21 0 10;125 15 150
thunfisch;f;25 0 1;150 15 140
kabeljau,seelachs,dorsch,zander,rotbarsch,scholle,pangasius;f;18 0 1;150 15 400
fischstabchen;f;13 18 8;30 15 450
garnele,shrimp,krabbe,scampi;f;20 .5 1;10 15 225
muschel,tintenfisch,calamari;f;14 3 1.5;20 15 400
sardelle,sardine;f;22 0 10;4 12 100
ol,olivenol,rapsol,kokosol,butterschmalz,ghee,fett;-;0 0 100;10 12 500
margarine;-;0 0 80;10 12 250
zucker,puderzucker,rohrzucker,vanillezucker;-;0 100 0;10 13 8
honig,sirup,ahornsirup,agavendicksaft,dicksaft;-;0 78 0;20 20 250
marmelade,konfiture,gelee;-;.3 58 .1;20 20 340
schokolade,kuverture,schokotropfen,schokodrops;-;7 48 36;20 12 100
kakao,backkakao;-;20 12 22;6 6 125
nougatcreme,nutella;-;6 57 31;20 18 400
puddingpulver;-;0 86 0;37 10 37
mayonnaise,remoulade;-;1 4 70;15 15 250
ketchup,barbecuesauce,bbq-sauce,grillsauce;-;1 26 .3;17 17 500
senf;-;6 5 4;15 15 200
sojasauce,sojasosse;-;8 7 0;16 16 150
teriyaki,teriyakisauce,hoisin,sussscharfe sauce,chilisauce;-;2 38 .3;18 18 250
currypaste,harissa;-;3 10 7;15 15 100
pesto;-;5 6 46;15 15 190
orangensaft,apfelsaft,saft;-;.5 10 .1;150 15 1000
zitronensaft,limettensaft;-;.4 2.5 .1;30 15 200
wein,weisswein,rotwein;-;.1 1.5 0;125 15 750
bruhe,fond,gemusebruhe,wasser,mineralwasser;-;0 0 0;0 0 0
salz,pfeffer,gewurz,pulver,paprikapulver,currypulver,kurkuma,kummel,zimt,muskat,muskatnuss,nelke,lorbeer,vanille,vanilleschote,anis,kardamom,safran,natron,alkohol,sahnesteif,hefe,trockenhefe,backpulver,gelatine,agar,essig,kaper,flocke,chiliflocke,zeste,schale,zitronenschale,abrieb,aroma,extrakt,espresso,kaffee,rum,amaretto,worcestersauce,fischsauce,tabasco;-;0 0 0;0 0 0
petersilie,basilikum,dill,schnittlauch,koriander,minze,rosmarin,thymian,oregano,majoran,salbei,estragon,kresse,krauter,liebstockel,zitronengras,barlauch;-;0 0 0;0 0 0
`;
const glatt = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
const WERTE = new Map(TABELLE.trim().split('\n').flatMap(z => {
  const [namen, art, je, mass = ''] = z.split(';'), [p, k, f] = je.split(' ').map(Number), [stueck, el, packung, fertig = 1] = mass.split(' ').map(Number);
  return namen.split(',').map(n => [n, { name: n, art, p, k, f, stueck, el, packung, fertig }]);
}));
const GANZ = new Set(['ei', 'eis', 'rum', 'eier', 'hack', 'fett', 'reis', 'bun', 'wrap']); // nur als eigenes Wort oder am Wortende, sonst steckt es in anderen Wörtern

// Im Deutschen steht die Hauptsache hinten: „Kartoffelstärke“ ist Stärke, „Gurkensalat“ ist Salat.
// Es gilt der Eintrag, der am weitesten hinten endet, bei Gleichstand der längste
export function findeZutat(name) {
  const text = glatt(String(name)).replace(/\([^)]*\)/g, ' ').split(/,| oder | in | mit | zum | zur | fur | aus | nach | vom /)[0].replace(/[^a-z0-9-]+/g, ' ').trim();
  let best = null, ende = -1;
  for (const [n, w] of WERTE) {
    let i = text.lastIndexOf(n);
    if (i < 0) continue;
    const bis = i + n.length, davor = text[i - 1], danach = text[bis], wortEnde = !danach || danach === ' ' || danach === '-';
    if (n === 'ol' && !wortEnde) continue;
    if (GANZ.has(n) && !(wortEnde && (n === 'reis' || n === 'hack' || n === 'fett' || !davor || davor === ' ' || davor === '-'))) continue;
    if (bis > ende || bis === ende && n.length > best.name.length) { best = w; ende = bis; }
  }
  return best;
}

const BRUCH = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
const ZAHL = '(\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s*[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])';
function alsZahl(t) {
  const s = t.trim(), b = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (b) return Number(b[1] || 0) + b[2] / b[3];
  return (parseFloat(s.replace(',', '.')) || 0) + (BRUCH[s.at(-1)] || 0);
}
const GEWICHT = { g: 1, gramm: 1, kg: 1000, ml: 1, cl: 10, dl: 100, l: 1000, liter: 1000 };
// Menge einer Zutat in Gramm. null: keine Zahl angegeben
export function gramm(menge, w) {
  let t = String(menge ?? '').toLowerCase().replace(/^\s*(ca\.?|etwa|circa|je|gut|knapp)\s+/, '').trim();
  const innen = t.match(new RegExp(`\\(([^)]*?)${ZAHL}\\s*(g|kg|ml|l)\\b[^)]*\\)`)), mal = t.match(new RegExp(`^${ZAHL}\\s*[x×]\\s*(.+)$`));
  if (mal) return alsZahl(mal[1]) * (gramm(mal[2], w) || 0);
  t = t.replace(/\([^)]*\)/g, ' ').trim();
  const m = t.match(new RegExp(`^${ZAHL}(?:\\s*(?:-|–|bis)\\s*${ZAHL})?\\s*(.*)$`));
  const wort = glatt(m ? m[3] : t), einheit = wort.match(/[a-z]+/)?.[0] || '';
  if (!m && !/^(hand|prise|schuss|bund|ein|halb)/.test(wort)) return innen ? alsZahl(innen[2]) * GEWICHT[innen[3]] : null;
  const n = m ? (m[2] ? (alsZahl(m[1]) + alsZahl(m[2])) / 2 : alsZahl(m[1])) : 1;
  if (GEWICHT[einheit]) return n * GEWICHT[einheit];
  // „2 Dosen (400 g)“ und „2 (à 175 g)“ sind je Stück gemeint, „3 (ca. 500 g)“ insgesamt
  if (innen) return alsZahl(innen[2]) * GEWICHT[innen[3]] * (/^(dose|gla|pck|pack|pkg|becher|beutel|flasche|tute)/.test(einheit) || /à|je/.test(innen[1]) ? n : 1);
  const gr = /gross|gehauft/.test(wort) ? 1.3 : /klein|gestrichen/.test(wort) ? .7 : 1;
  if (/^(el|essl)/.test(einheit)) return n * w.el * gr;
  if (/^(tl|teel)/.test(einheit)) return n * w.el / 3 * gr;
  if (/^(pris|msp|messersp|spritz|tropf|zweig|stangel|wurfel)/.test(einheit)) return w.stueck > 100 ? 0 : n * Math.min(1, w.stueck);
  if (/^schuss/.test(einheit)) return n * w.el;
  if (/^(tasse|cup)/.test(einheit)) return n * w.el * 14;
  if (/^hand/.test(einheit)) return n * 30;
  if (/^cm$/.test(einheit)) return n * 5;
  if (/^(dose|gla|pck|pack|pkg|becher|beutel|flasche|tute|tube|tafel|rolle|knolle|bund|netz)/.test(einheit)) return n * w.packung * (/klein/.test(wort) ? .6 : 1);
  if (/^(scheibe|blatt|blatter)/.test(einheit)) return n * Math.min(w.stueck, 45);
  return n * w.stueck * gr;
}

const PFLANZLICH = 0, MILCH = 2, FLEISCH = 3;
// Ergibt { makro: [Eiweiß, Kohlenhydrate, Fett] in Gramm, herkunft: [pflanzlich, Beilage, Milch und Ei, Fleisch und Fisch] in Gramm } für das ganze Rezept
export function schaetze(d) {
  const zutaten = (Array.isArray(d?.zutaten) ? d.zutaten : []).map(z => ({ w: typeof z?.name === 'string' && findeZutat(z.name), menge: z?.menge })).filter(z => z.w);
  const mengen = zutaten.map(z => gramm(z.menge, z.w)), ohneZahlen = !mengen.some(Boolean), ern = String(d?.ernaehrung || '').toLowerCase();
  const makro = [0, 0, 0], herkunft = [0, 0, 0, 0];
  zutaten.forEach(({ w }, i) => {
    // ohne Zahl: „etwas Öl“ ist ein Löffel, Gewürze zählen nicht, sonst eine kleine Zugabe. Nennt die Karte gar keine Mengen, gilt eine übliche
    let g = mengen[i] ?? (ohneZahlen && w.art !== '-' ? Math.max(100, Math.min(w.stueck, 200)) : w.art === '-' ? (w.f > 90 ? 10 : 0) : Math.min(w.stueck, 20));
    if (w.f === 100 && g > 250) g = 60; // Öl zum Frittieren bleibt zum größten Teil in der Pfanne
    makro[0] += g * w.p / 100; makro[1] += g * w.k / 100; makro[2] += g * w.f / 100;
    let o = 'gbmf'.indexOf(w.art);
    if (o < 0) return;
    // „Sahne“ in einem veganen und „Hack“ in einem vegetarischen Rezept sind pflanzlicher Ersatz
    if (ern === 'vegan' && o >= MILCH || ern === 'vegetarisch' && o === FLEISCH) o = PFLANZLICH;
    herkunft[o] += g * w.fertig;
  });
  return { makro, herkunft };
}

// Anteile (Summe 1) für das Vorschaubild. Angaben der Karte gehen vor, sonst wird geschätzt. null: nichts bekannt
export function anteile(d) {
  const zahl = v => Number.isFinite(v) && v >= 0 ? v : null, von = l => l.every(x => x !== null) && l.some(Boolean) ? l : null;
  const geschaetzt = schaetze(d), h = d?.herkunft || {};
  const makro = von([d?.eiweiss_portion, d?.kohlenhydrate_portion, d?.fett_portion].map(zahl)) || geschaetzt.makro;
  const herkunft = von([h.pflanzlich, h.beilage, h.milch, h.fleisch].map(zahl)) || geschaetzt.herkunft;
  // Unter 3 % fällt weg, der Rest bekommt mindestens 8 %, damit man ihn sieht
  const teile = l => {
    const s = l.reduce((a, b) => a + b, 0), t = l.map(x => s && x / s >= .03 ? Math.max(.08, x / s) : 0), u = t.reduce((a, b) => a + b, 0);
    return u ? t.map(x => x / u) : null;
  };
  const oben = teile(makro.map((g, i) => g * [4, 4, 9][i])), unten = teile(herkunft); // oben nach Kalorien, unten nach Gewicht
  return oben ? { oben, unten } : null;
}

// Nährwerte für eine Portion. Angaben der Karte gehen vor, nur was fehlt, wird geschätzt.
// kcalCa und makroCa sagen, ob geschätzt wurde. null: nichts bekannt
export function proPortion(d) {
  const zahl = v => Number.isFinite(v) && v >= 0 ? v : null;
  const { makro, herkunft } = schaetze(d), kcalVon = m => m[0] * 4 + m[1] * 4 + m[2] * 9, ganz = kcalVon(makro);
  const karte = [d?.eiweiss_portion, d?.kohlenhydrate_portion, d?.fett_portion].map(zahl), alle = karte.every(x => x !== null) && karte.some(Boolean);
  const kcal = zahl(d?.kcal_portion) || zahl(d?.kcal_berechnet) || (alle ? kcalVon(karte) : null);
  if (!alle && !ganz) return null;
  // „ca. 4“ sind 4, „2-3“ sind 2,5 Portionen. Ohne Zahl gelten 4, wie auf den meisten Karten
  const m = String(d?.portionen ?? '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|bis)\s*(\d+(?:\.\d+)?))?/), portionen = m && (m[2] ? (+m[1] + +m[2]) / 2 : +m[1]) || 4;
  // Sind die Kalorien bekannt, wird die Schätzung darauf angepasst, ein bekannter Wert bleibt dabei stehen
  let je = alle ? karte : makro.map(g => g / portionen);
  if (!alle) {
    const fest = karte.map((g, i) => g === null ? 0 : g * [4, 4, 9][i]).reduce((x, y) => x + y), offen = kcalVon(je.map((g, i) => karte[i] === null ? g : 0));
    const faktor = kcal && offen ? Math.max(0, kcal - fest) / offen : 1;
    je = je.map((g, i) => karte[i] ?? g * faktor);
  }
  return { kcal: kcal ?? kcalVon(je), makro: je, herkunft: herkunft.map(g => g / portionen), kcalCa: kcal === null, makroCa: !alle };
}
