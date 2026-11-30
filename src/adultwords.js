/* ---------------------------------------------------------------- Erwachsenen-Modus: Wörter → Kategorien */
// Nur mit „Erwachsenen-Modus“ (cfg.adultMode, Standard aus): gesungene Wörter zu Waffen, Gewalt, Sex, Drogen, Alkohol,
// Geld … bekommen in Party ein eigenes, stilisiertes Bild (adultfx.js) und im verspielten Liedtext eine eigene Bewegung.
// Reines Modul ohne DOM: Englisch plus Deutsch, Spanisch, Französisch, Portugiesisch und Italienisch, mit Slang.
// Andere Sprachen gehen über die englische Übersetzung (immersive.js holt sie wie für die Wortbilder).
// Wortgrenzen: verglichen werden ganze Wörter („screenshot“ ist kein Schuss), dazu ein paar Wortgruppen
// („machine gun“, „make love“) und Redewendungen, die nichts bedeuten („shoot your shot“, „killing it“, „the bomb“).

import { adultContext, isCtxWord } from "./adultctx.js";

// Kategorien (Reihenfolge = Wichtigkeit, wenn sich zwei Treffer überdecken)
// (1.35, zweite Runde: Feuer, Autos, Schmuck, Herzschlag und „Lean“ – ohne neue derbe Wörter)
export const ADULT_CATS = ["rapid", "gun", "boom", "knife", "fight", "police", "blood", "death", "sex", "kiss", "curse", "lean", "smoke", "drink", "money", "ice", "car", "fire", "heart", "devil"];

// je Sprache und Kategorie: Wörter (ohne Akzente, klein, ß → ss). Ein „!“ am Ende: nur, wenn der Song englisch ist
// (sonst ein anderes Wort: „die“ ist im Deutschen ein Artikel)
const W = {
  en: {
    gun: "gun guns pistol pistols glock glocks strap strapped blicky blickies pew bang bangin banging blaow shot shots shoot shoots shooting shootin shooter shooters bullet bullets trigger revolver gat gats burner sniper shotgun shotguns rifle rifles handgun handguns 9mm 45s ammo ammunition silencer beretta",
    rapid: "choppa choppas chopper choppers draco dracos ak ak47 uzi uzis tec machinegun brrt brrrt brrrrt extendo kalashnikov",
    boom: "bomb bombs bombing explode exploded explodes exploding explosion explosions dynamite grenade grenades boom kaboom detonate nuke nukes tnt c4 missile missiles kamikaze",
    knife: "knife knives blade blades shank shanked stab stabbed stabbing switchblade machete razor sword swords",
    fight: "fight fights fighting fightin punch punches punched brawl knockout uppercut jab fist fists slap slapped smack pow wham boxing",
    police: "police cops cop popo feds sirens siren sheriff swat handcuffs cuffs cuffed officer officers detective detectives",
    blood: "blood bloody bleed bleeding bled",
    death: "kill kills killed killing killin killer killers murder murdered murderer die! dies! died dying dead deadly death grave graves skull skulls coffin homicide funeral funerals casket caskets graveyard cemetery corpse reaper",
    sex: "sex sexy sexual naked nude nudes freaky horny lust seduce seduction lingerie stripper strippers kinky cock cocks dick dicks pussy pussies blowjob blowjobs deepthroat cum cumming orgasm orgasms tits titties boobs booty ass thick thot thots hoe hoes porn porno xxx nsfw anal twerk twerking doggy doggystyle sexting moan moaning naughty threesome condom condoms",
    kiss: "kiss kisses kissing kissed lips lipstick smooch",
    curse: "fuck fucking fuckin fucked fucks motherfucker motherfuckers shit shitty bullshit bitch bitches whore asshole bastard damn goddamn cunt slut sluts",
    smoke: "weed blunt blunts joint joints spliff kush ganja marijuana stoned smoke smoking smokin cocaine drugs pill pills perc percs percocet percocets xan xans xanax ecstasy mdma shrooms heroin meth oxy oxycodone adderall",
    drink: "drunk drink drinks drinking liquor alcohol whiskey whisky tequila vodka henny hennessy champagne cognac rum! gin beer wine cheers sippin sipping tipsy wasted bottles",
    money: "money cash racks guap dollars dollar bucks benjamins bankroll bling millionaire billionaire millions stacks guala moolah cheddar hunnids",
    lean: "sizzurp codeine wock wockhardt wocky actavis promethazine",
    ice: "diamonds diamond vvs vvs1 vvs2 rolex rollie rollies patek cartier audemars karats carats jewelry jewellery jewels bustdown pendant",
    car: "car! cars benz benzo mercedes lambo lambos lamborghini ferrari ferraris rari raris porsche bentley bentleys wraith maybach mclaren bugatti coupe! coupes convertible drifting burnout horsepower",
    fire: "flames flame flaming ablaze inferno! wildfire wildfires bonfire embers ember arson firestorm",
    heart: "heartbeat heartbeats pulse pulses palpitations",
    devil: "devil devils demon demons satan lucifer hell hellfire 666 demonic diabolic hades",
  },
  de: {
    gun: "knarre knarren pistole pistolen waffe waffen schuss schusse schiessen schiesst schoss geschossen ballern ballert ballerei kugel kugeln gewehr abdrucken peng glock munition patronen kaliber",
    rapid: "maschinengewehr kalaschnikow kalash",
    boom: "bombe bomben explodieren explodiert sprengen granate granaten dynamit bumm",
    knife: "messer klinge klingen stechen abstechen schwert",
    fight: "schlagerei faust fauste boxen kampfen kampf prugeln prugelei",
    police: "polizei bullen sirene sirenen blaulicht handschellen razzia polizisten streife",
    blood: "blut blutig bluten blutet",
    death: "tot tote toten tod toten totet sterben stirbt starb mord morder totenkopf umbringen sarg friedhof leiche beerdigung",
    sex: "sex sexy nackt lust verfuhren dessous stohnen bumsen ficken fick fickt schwanz schwanze muschi titten arsch poppen vogeln blasen lutschen lutsch porno nutte nutten dreier",
    kiss: "kuss kusse kussen lippen lippenstift",
    curse: "scheisse scheiss hure huren fotze schlampe wichser arschloch hurensohn verdammt",
    smoke: "kiffen kiff gras joint rauchen rauch drogen koks pillen ecstasy",
    drink: "betrunken besoffen saufen trinken schnaps wodka bier wein sekt prost",
    money: "geld kohle knete scheine batzen euros millionar millionen para moneten zaster",
    ice: "diamanten diamant schmuck",
    car: "auto autos karre karren amg",
    fire: "feuer flammen flamme lodern lodert glut brand",
    heart: "herzschlag puls",
    devil: "teufel holle damonen satan",
  },
  es: {
    gun: "pistola pistolas arma armas disparo disparos disparar dispara bala balas plomo fierro fierros cuete cuetes tiro tiros balazo balazos gatillo escopeta rifle municion cargador",
    rapid: "metralleta ametralladora cuerno metra",
    boom: "bomba bombas explosion explotar explota granada granadas dinamita",
    knife: "cuchillo cuchillos navaja filo machete espada punal apunalar",
    fight: "pelea pelear golpe golpes puno punos trompada",
    police: "policia policias patrulla sirena sirenas tombos",
    blood: "sangre sangrar sangra",
    death: "muerte muerto muertos morir muere matar mato asesino calavera tumba ataud cementerio difunto cadaver",
    sex: "sexo sexy desnudo desnuda desnudos perreo perrear deseo lujuria polla verga cono tetas culo chupar chupamela mamar mamada follar porno cachondo cachonda",
    kiss: "beso besos besar besame labios",
    curse: "puta puto mierda joder cabron pendejo chingar perra hijueputa malparido",
    smoke: "mota porro porros fumar humo marihuana hierba droga drogas pastillas cocaina perico tusi",
    drink: "borracho borracha beber trago tragos copas cerveza vino salud chupito chupitos tequila",
    money: "dinero plata billete billetes pesos dolares millonario millones efectivo varo pacas",
    ice: "diamantes diamante joyas",
    car: "carro carros coche coches auto",
    fire: "fuego incendio incendios hoguera arde arder quemar quema",
    heart: "latido latidos",
    devil: "diablo diabla demonio demonios infierno satanas lucifer",
  },
  fr: {
    gun: "flingue flingues pistolet pistolets arme armes balle balles tirer tir fusil gachette calibre glock munitions chargeur",
    rapid: "kalash kalach rafale mitraillette",
    boom: "bombe bombes exploser explose explosion grenade grenades dynamite",
    knife: "couteau couteaux lame poignard poignarder schlass epee",
    fight: "bagarre baston frapper poing poings",
    police: "police flic flics keufs keuf sirene sirenes menottes condes schmitts",
    blood: "saigner saigne sanglant",
    death: "mort morts mourir meurt tuer tue meurtre tueur tombe cercueil cimetiere cadavre enterrement",
    sex: "sexe sexy nue desir luxure baiser coquine bite chatte seins cul sucer suce branler porno levrette",
    kiss: "bisou bisous embrasse embrasser levres",
    curse: "putain merde salope pute connard nique niquer encule batard",
    smoke: "beuh weed joint petard fumer fume fumee drogue spliff cocaine",
    drink: "bourre boire verre verres biere vin sante champagne ivre",
    money: "argent fric oseille billets thune monnaie biff liasse millions millionnaire moula liasses",
    ice: "diamants diamant bijoux",
    car: "voiture voitures bolide gamos",
    fire: "feu flammes flamme incendie brasier brule bruler",
    heart: "pouls battement battements",
    devil: "diable demon demons enfer satan",
  },
  pt: {
    gun: "arma armas pistola tiro tiros bala balas disparo oitao atirar atira atirou gatilho glock municao",
    rapid: "fuzil metralhadora",
    boom: "bomba bombas explodir explode explosao granada dinamite",
    knife: "faca facas facada navalha punhal espada lamina",
    fight: "briga brigar soco socos porrada murro",
    police: "policia viatura sirene algemas gambe",
    blood: "sangue sangrar sangra sangrando",
    death: "morte morto morrer morreu matar mata matou assassino caveira tumulo caixao cemiterio cadaver enterro",
    sex: "sexo sexy nua pelada desejo tesao safada safado transar pau pica buceta peitos bunda chupar mamar porno putaria",
    kiss: "beijo beijos beijar labios",
    curse: "porra merda caralho puta foda foder vadia",
    smoke: "maconha baseado fumaca fumar erva droga drogas beck cocaina",
    drink: "bebado bebada beber bebida cerveja vinho cachaca saude copo dose",
    money: "dinheiro grana milhao milhoes bufunfa",
    ice: "diamantes diamante joias",
    car: "carro carros carrao auto",
    fire: "fogo chamas incendio queimar queima fogueira brasa",
    heart: "batimento batimentos pulsacao",
    devil: "diabo demonio inferno satanas capeta",
  },
  it: {
    gun: "pistola pistole arma armi sparo spari sparare spara proiettile proiettili grilletto fucile munizioni caricatore",
    rapid: "mitra mitragliatrice kalashnikov",
    boom: "bomba bombe esplodere esplode esplosione granata dinamite",
    knife: "coltello coltelli lama pugnale spada accoltellare",
    fight: "rissa pugno pugni botte picchiare cazzotto",
    police: "polizia sbirri sirena sirene manette carabinieri",
    blood: "sangue sanguinare sanguina",
    death: "morte morto morire muore uccidere uccide ucciso assassino teschio tomba bara cimitero cadavere funerale",
    sex: "sesso sexy nuda nudo desiderio lussuria figa tette culo succhiare pompino scopare porno",
    kiss: "bacio baci baciare labbra",
    curse: "cazzo merda puttana vaffanculo stronzo fanculo",
    smoke: "erba canna spinello fumo fumare droga cocaina pasticche",
    drink: "ubriaco ubriaca bere bevo birra vino brindisi sbronzo",
    money: "soldi denaro contanti grana milioni milionario banconote verdoni",
    ice: "diamanti diamante gioielli",
    car: "macchina macchine bolide auto",
    fire: "fuoco fiamme fiamma incendio rogo brucia bruciare",
    heart: "battito battiti",
    devil: "diavolo demone demoni inferno satana",
  },
};
export const ADULT_LANGS = Object.keys(W);

// Wörterbuch je Sprache: Wort → Kategorie (das erste gewinnt), dazu die nur-englisch-Wörter
const DICT = {};
const EN_ONLY = new Set();
for (const [lang, cats] of Object.entries(W)) {
  const m = new Map();
  for (const c of ADULT_CATS) {
    for (let w of (cats[c] || "").split(" ")) {
      if (!w) continue;
      if (w.endsWith("!")) {
        w = w.slice(0, -1);
        EN_ONLY.add(w);
      }
      if (!m.has(w)) m.set(w, c);
    }
  }
  DICT[lang] = m;
}

// Wortgruppen → Kategorie (gesucht im klein geschriebenen Text; der Treffer liegt auf dem letzten Wort)
const PHRASES = [
  [/\b(?:machine|tommy|sub-?machine)[ -]?guns?\b/gu, "rapid"],
  [/\brat[- ]?a[- ]?tat(?:[- ]?tat)*\b/gu, "rapid"],
  [/\bfull[- ]auto\b/gu, "rapid"],
  [/\bak[- ]?47s?\b/gu, "rapid"],
  [/\bcuerno de chivo\b/gu, "rapid"],
  [/\bmake (?:sweet )?love\b/gu, "sex"],
  [/\bsuck(?:s|ing|in'?)? (?:my|your|his|her|it|on|this|that)\b/gu, "sex", 1],
  [/\bgive (?:me |you |him |her )?head\b/gu, "sex"],
  [/\bride (?:it|me|my|that|this|on)\b/gu, "sex", 1],
  [/\bbend (?:it )?over\b/gu, "sex", 1],
  [/\bgrind(?:s|ing|in'?)? on\b/gu, "sex", 1],
  [/\blick(?:s|ing|in'?)? (?:it|my|your|me|that)\b/gu, "sex", 1],
  [/\b(?:fuck|fuckin'?|fucking) (?:me|her|him|you good|you right|all night)\b/gu, "sex", 1],
  [/\bfick (?:mich|dich|sie)\b/gu, "sex", 1],
  [/\bblas (?:mir|ihn)\b/gu, "sex"],
  [/\bmaking love\b/gu, "sex"],
  [/\bfaire l'amour\b/gu, "sex"],
  [/\bhacer el amor\b/gu, "sex"],
  [/\bfazer amor\b/gu, "sex"],
  [/\bfare l'amore\b/gu, "sex"],
  [/\bbl[eo]w(?:s|ing)? (?:it )?up\b/gu, "boom"],
  [/\bshots? of\b/gu, "drink", 1],
  [/\bcin[- ]cin\b/gu, "drink"],
  [/\bcoup de poing\b/gu, "fight"],
  [/\bthrow(?:in'?|ing)? hands\b/gu, "fight"],
  [/\brest in peace\b/gu, "death"],
  // (1.35, zweite Runde) Autos, Schmuck, Lean, Polizei, Waffen-Kürzel
  [/\bdrop[- ]?tops?\b/gu, "car"],
  [/\bbust(?:ed)?[- ]?downs?\b/gu, "ice", 1],
  [/\biced[- ]out\b/gu, "ice", 1],
  [/\bpurple drank\b/gu, "lean"],
  [/\bdouble[- ]cups?\b/gu, "lean"],
  [/\bboys in blue\b/gu, "police"],
  [/\bmac[- ]?(?:10|11)s?\b/gu, "rapid", 1],
  [/\bar[- ]?15s?\b/gu, "rapid", 1],
];
// Redewendungen ohne Gewalt oder Bedeutung: Treffer darin zählen nicht
const NOT = [
  /\bshoot(?:in'?|ing|s)? (?:your|my|his|her|our|their|the|a|one|another) shot\b/gu,
  /\b(?:take|took|taking|takin'?|give|gave) (?:a|my|your|his|her|our|the|one|another) shot\b/gu,
  /\bphoto ?shoots?\b/gu, /\bbig shots?\b/gu, /\bbig bang\b/gu, /\bbang(?:s|ed)? (?:the|my|your) head\b/gu,
  /\bshoot(?:s|ing|in'?)? (?:a|the|my|our|this) (?:video|film|movie|scene|photo|clip)s?\b/gu,
  /\bshoot(?:ing)? (?:for|up to) the (?:stars|moon|sky)\b/gu, /\bshooting stars?\b/gu,
  /\bkill(?:s|ing|in'?|ed)? it\b/gu, /\bdressed to kill\b/gu, /\bkiller (?:queen|smile|look|body|style|vibe|heels|beat)\w*/gu,
  /\bto die for\b/gu, /\bdying to\b/gu, /\bdead (?:tired|serious)\b/gu, /\bdrop[- ]dead\b/gu,
  /\b(?:the|da) bomb\b/gu, /\bphoto ?bomb\w*/gu, /\b(?:a|the) blast\b/gu,
  /\bfed up\b/gu, /\bholy shit\b/gu, /\btrigger(?:ed|s)\b/gu, /\bhell (?:yeah|yes|no)\b/gu, /\bwhat the hell\b/gu,
  /\bjoint (?:account|venture)\b/gu, /\bsmoke (?:and mirrors|signals?)\b/gu,
];

const TOKEN = /[\p{L}\p{M}\p{N}'’]+/gu;
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").replace(/ß/g, "ss").replace(/[’']/g, "");
const low = (s) => String(s || "").toLocaleLowerCase();
// englische Endungen: „shootin'“, „bombs“, „kissed“ (nur, wenn das Wort selbst nicht im Wörterbuch steht)
function enStem(w, d) {
  for (const suf of ["s", "es", "ed", "in", "ing", "z"]) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      const b = w.slice(0, -suf.length);
      if (d.has(b)) return d.get(b);
      if (suf === "ing" || suf === "in") {
        // „shooting“ → „shoot“, „stabbing“ → „stab“
        if (b.length > 3 && b[b.length - 1] === b[b.length - 2] && d.has(b.slice(0, -1))) return d.get(b.slice(0, -1));
      }
    }
  }
  return null;
}

// [1.35] Eigene Wörter (adultown.js: mitgelieferte Liste plus „Eigene Wörter“ des Nutzers). Das Wörterbuch oben und
// der Zusammenhang (adultctx.js) gehen vor; eigene Einträge ergänzen Wörter, die es nicht kennt. Jeder Eintrag hat
// seine Sprache aus dem Abschnitt der Liste („# Deutsch – …“): Englisch und ohne Abschnitt gilt in jedem Song, sonst
// nur in Songs dieser Sprache. Einzelne Wörter, die in der Sprache des Songs alltäglich sind (OWN_STOP: französisch
// „car“, deutsch „die“), zählen dort nicht. Wendungen (mehrere Wörter, auch mit Bindestrich) treffen auf ihr letztes
// Wort. Gebaut nur, wenn sich die Listen ändern (useOwnWords) – je Zeile kostet es ein Nachschlagen je Wort.
const words = (s) => new Set(s.split(" "));
export const OWN_STOP = {
  en: words("loud rich bar pack kick kicking kickin cell twelve 12 evil highway freeway engine bedroom tongue automatic federal booked loaded magazine barrel crack fade dough lighter rip phantom flex flexing flexin grind grinding grindin puff inhale exhale baked faded acid dope drift torch wallet vault bracelet freak climax execute execution warrant bail pig ap"),
  de: words("fahren fahrt fahre atemlos die war will hell man also bald rat gift kind arm art fast see tag mist bad hat rot wand top ring bank boot brand chef handy herd fun gang not rest sage gut wo hier dir mir weg los"),
  es: words("mama como con sin que para pero solo mas todo nada hace hay fin red sol mar once dos van den chica dale toda nada"),
  fr: words("car mais que qui pour son sur sous main pain coin chat bas fin lit vie mer nos ton mon tire sale bal dire nous ca"),
  pt: words("como com para que nao mas sim mal bem dar fazer mar sol fim nos boa tudo nada"),
  it: words("come con per che non solo dare fare male bene ciao mare sole fine tutto niente"),
};
let OWN = null;
let ownRev = 0;
export function setAdultOwn(entries) {
  ownRev++;
  OWN = null;
  if (!entries?.length) return;
  const one = new Map(), byLast = new Map();
  for (const e of entries) {
    const toks = String(e.words).split(/[\s-]+/).map((x) => fold(x)).filter(Boolean);
    if (!toks.length) continue;
    const v = { c: e.cat, lang: e.lang || "", toks };
    const k = toks[toks.length - 1], m = toks.length === 1 ? one : byLast;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
  }
  // längere Wendungen zuerst („make it rain“ vor „it rain“)
  for (const l of byLast.values()) l.sort((a, b) => b.toks.length - a.toks.length);
  OWN = { one, byLast };
}
// Stand der eigenen Listen (adultuncensor.js baut seine Kandidaten danach neu)
export const adultOwnRev = () => ownRev;
const ownFits = (v, langs) => !v.lang || v.lang === "en" || langs.includes(v.lang);
function ownWord(w, langs, main) {
  const l = OWN.one.get(w);
  if (!l || OWN_STOP[main]?.has(w)) return null;
  for (const v of l) if (ownFits(v, langs)) return v.c;
  return null;
}
// für das Lesen der Listen: kennt Mirage das Wort schon? "ctx" (Zusammenhang), "dict" (Wörterbuch) oder ""
export function adultKnown(w, lang) {
  if (isCtxWord(w)) return "ctx";
  if (DICT.en.has(w) || (lang ? DICT[lang]?.has(w) : ADULT_LANGS.some((l) => DICT[l].has(w)))) return "dict";
  return "";
}

// Füllwörter je Sprache: welche Sprache der Song spricht (nur unter den sechs mit Wörterbuch)
const STOP = {
  en: "the you and i my your me it is to of in that we on don't i'm",
  de: "ich du und der die das nicht ist mit mein dein wir auf ein eine",
  es: "que el la de y yo tu mi no me te es en los las por",
  fr: "je tu et le la les de que pas moi toi est une dans mon ton",
  pt: "eu voce que de não nao com meu minha uma para é sou",
  it: "io tu che di non il la è sono mi ti per una con mio",
};
const STOPS = Object.fromEntries(Object.entries(STOP).map(([l, s]) => [l, new Set(s.split(" "))]));

// Sprache eines Songs: { main, langs (zum Vergleichen), known (eine der sechs?) }
export function adultLangs(lines, hint) {
  const n = {};
  let words = 0, latin = 0, letters = 0;
  for (const l of lines || []) {
    const t = low(typeof l === "string" ? l : l?.text);
    for (const ch of t) if (/\p{L}/u.test(ch)) (letters++, /\p{Script=Latin}/u.test(ch) && latin++);
    for (const m of t.matchAll(TOKEN)) {
      words++;
      const w = m[0].replace(/’/g, "'");
      for (const [lang, set] of Object.entries(STOPS)) if (set.has(w)) n[lang] = (n[lang] || 0) + 1;
    }
  }
  const h = String(hint || "").slice(0, 2).toLowerCase();
  let main = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  if (h && DICT[h] && (n[h] || 0) * 2 >= (n[main] || 0)) main = h;
  const nonLatin = letters > 20 && latin / letters < 0.5;
  // bekannte Sprache: der Hinweis (Spotify) nennt eine der sechs, oder die Füllwörter sind deutlich
  const known = !nonLatin && (h ? !!DICT[h] : !!main && (n[main] || 0) >= Math.max(3, words * 0.04));
  if (!main || nonLatin) main = h && DICT[h] ? h : "en";
  return { main, langs: main === "en" ? ["en"] : ["en", main], known };
}

// Treffer einer Zeile: [{ c, at, len, raw }] (Stellen im Originaltext), sortiert nach Stelle
export function adultHits(text, langs = ["en"], main = langs[langs.length - 1]) {
  const s = String(text || "");
  if (!s) return [];
  const lo = low(s);
  // Stellen, die nicht zählen (Redewendungen)
  const no = [];
  for (const re of NOT) for (const m of lo.matchAll(re)) no.push([m.index, m.index + m[0].length]);
  const blocked = (a, b) => no.some(([x, y]) => a < y && b > x);
  const out = [];
  // Wörter der Zeile für eigene Wendungen (nur, wenn es welche gibt)
  const tk = OWN?.byLast.size ? [] : null;
  let stemOwn = null;
  for (const m of s.matchAll(TOKEN)) {
    if (tk) {
      const r = m[0].replace(/['’]+$/, "");
      tk.push({ w: fold(low(r)), at: m.index, len: r.length });
    }
    // Elision (Französisch, Italienisch: „d'oseille“, „l'arme“): das Wort beginnt nach dem Apostroph
    const pre = /^(?:[ldjcmnst]|qu|dell|nell|sull)['’](?=\p{L}{2})/iu.exec(m[0])?.[0].length || 0;
    const raw = m[0].slice(pre).replace(/['’]+$/, "");
    const at0 = m.index + pre;
    const w = fold(low(raw));
    if (w.length < 2 && !/\d/.test(w)) continue;
    // Salven als Laut: „brrt“, „brrrrrah“
    // … und Reifen als Laut: „skrrt“
    let c = /^b+r{2,}(?:a+h?|t+)$/.test(w) ? "rapid" : /^sk+r+t+$/.test(w) ? "car" : null;
    if (!c) for (const lang of langs) {
      const d = DICT[lang];
      if (!d) continue;
      if (d.has(w)) {
        if (lang === "en" && EN_ONLY.has(w) && main !== "en") continue;
        c = d.get(w);
      } else if (lang === "en") c = enStem(w, d);
      if (c) break;
    }
    // eigene Wörter (auch mit Elision geschrieben: „l'arme“; englische Endungen: „zorblaxes“)
    if (!c && OWN) {
      c = ownWord(w, langs, main) || (pre ? ownWord(fold(low(m[0].replace(/['’]+$/, ""))), langs, main) : null);
      if (!c && langs.includes("en")) c = enStem(w, (stemOwn ||= { has: (b) => !!ownWord(b, langs, main), get: (b) => ownWord(b, langs, main) }));
    }
    if (!c || blocked(at0, at0 + raw.length)) continue;
    out.push({ c, at: at0, len: raw.length, raw });
  }
  // eigene Wendungen: Wort für Wort verglichen, der Treffer liegt auf dem letzten Wort (vor den Wortgruppen unten:
  // die gehen vor; Redewendungen sperren auch hier). Die Wendung ist selbst der Zusammenhang: adultctx.js lässt sie
  // stehen (own)
  if (tk) {
    for (let j = 0; j < tk.length; j++) {
      const cands = OWN.byLast.get(tk[j].w);
      if (!cands) continue;
      for (const p of cands) {
        const n = p.toks.length;
        if (j + 1 < n || !ownFits(p, langs)) continue;
        let ok = true;
        for (let q = 0; q < n - 1 && ok; q++) ok = tk[j - n + 1 + q].w === p.toks[q];
        const a = ok ? tk[j - n + 1].at : 0, end = tk[j].at + tk[j].len;
        if (!ok || blocked(a, end)) continue;
        for (let i = out.length - 1; i >= 0; i--) if (out[i].at >= a && out[i].at < end) out.splice(i, 1);
        out.push({ c: p.c, at: tk[j].at, len: tk[j].len, raw: s.slice(tk[j].at, end), own: true });
        break;
      }
    }
  }
  // Wortgruppen: das letzte Wort der Gruppe bekommt die Kategorie (oder wird neu)
  // (first: auf dem ersten Wort, „shots of tequila“ → „shots“)
  for (const [re, c, first] of PHRASES) {
    for (const m of lo.matchAll(re)) {
      if (blocked(m.index, m.index + m[0].length)) continue;
      const end = m.index + m[0].length;
      // Treffer innerhalb der Gruppe fallen weg, die Gruppe zählt als ein Wort
      for (let i = out.length - 1; i >= 0; i--) if (out[i].at >= m.index && out[i].at < end) out.splice(i, 1);
      const one = first ? m[0].match(/^[\p{L}\p{N}]+/u)?.[0] || m[0] : m[0].match(/[\p{L}\p{N}]+$/u)?.[0] || m[0];
      const at = first ? m.index : end - one.length;
      out.push({ c, at, len: one.length, raw: s.slice(at, at + one.length) });
    }
  }
  const masked = maskedHits(s, lo, langs);
  if (masked.length) {
    for (let i = out.length - 1; i >= 0; i--) if (masked.some((k) => out[i].at < k.at + k.len && out[i].at + out[i].len > k.at)) out.splice(i, 1);
    out.push(...masked);
  }
  return out.sort((a, b) => a.at - b.at);
}

// Schon zensierte Wörter („f**k“, „f*ck“, „sh*t“, „b***h“, „s*x“, „****“, „motherf***er“, „[censored]“, „bleep“):
// sichtbare Buchstaben bleiben, jedes Maskenzeichen steht für genau einen Buchstaben – passt ein Wort gleicher Länge aus
// den Wörterbüchern, gilt dessen Kategorie (s*x → sex, f**k → curse); sonst ist es ein Fluch (ganz maskiert: „****“)
const MASKED = /(?<![\p{L}\p{N}*#@$%])([\p{L}]{0,10}[*#@$%_]+[\p{L}*#@$%_]{0,10}|[\p{L}]+!+[\p{L}]+)(?![\p{L}\p{N}*#@$%])/gu;
const BLEEP = /\[(?:censored|bleep|explicit)\]|\((?:censored|bleep)\)|\bbleep(?:ed|ing)?\b/gu;
function maskedHits(s, lo, langs) {
  const out = [];
  for (const m of s.matchAll(MASKED)) {
    const raw = m[1];
    if (raw.length < 2 || !/[*#@$%_!]/.test(raw)) continue;
    // nur echte Masken: kein „$100“, kein „#hashtag“, kein „@name“
    if (/^[#@$]\p{L}+$/u.test(raw)) continue;
    const w = fold(low(raw)).replace(/!/g, "*");
    let c = null;
    if (/\p{L}/u.test(w)) {
      const re = new RegExp("^" + w.replace(/[*#@$%_]/g, ".") + "$", "u");
      for (const lang of langs) {
        // mehrdeutige Masken („sh!t“ passt auf shit und shot): Fluch und Sex gehen vor
        for (const [word, cat] of DICT[lang] || []) {
          if (word.length !== w.length || !re.test(word)) continue;
          if (cat === "curse" || cat === "sex") {
            c = cat;
            break;
          }
          c ||= cat;
        }
        if (c === "curse" || c === "sex") break;
      }
      // eigene Wörter, wenn das Wörterbuch keinen Fluch und kein Sex-Wort kennt
      if (OWN && c !== "curse" && c !== "sex") {
        for (const [word, l] of OWN.one) {
          if (word.length !== w.length || !re.test(word)) continue;
          const v = l.find((x) => ownFits(x, langs));
          if (!v) continue;
          if (v.c === "curse" || v.c === "sex") {
            c = v.c;
            break;
          }
          c ||= v.c;
        }
      }
    }
    out.push({ c: c || "curse", at: m.index, len: raw.length, raw });
  }
  for (const m of lo.matchAll(BLEEP)) out.push({ c: "curse", at: m.index, len: m[0].length, raw: s.slice(m.index, m.index + m[0].length) });
  return out;
}

// alle Zeilen eines Songs: je Zeile die Treffer (leer = nichts), danach die Zusammenhänge über den Song (adultctx.js:
// mehrdeutige Wörter, Stärke k je Treffer, prior = Gewicht je Art, heavy = viele derbe Stellen)
export function adultPlan(lines, hint) {
  const lg = adultLangs(lines, hint);
  const texts = (lines || []).map((l) => String(l?.text ?? l ?? ""));
  const cx = adultContext(texts, texts.map((t) => adultHits(t, lg.langs, lg.main)), lg.langs, lg.main);
  return { ...lg, hits: cx.hits, prior: cx.prior, heavy: cx.heavy };
}

// Wörter der Listen Fluch und Sex (für das Auflösen zensierter Wörter, adultuncensor.js) – nur diese, nie andere;
// dazu eigene Wörter dieser beiden Arten in den Sprachen des Songs (nur Buchstaben; Beleidigungen gegen Gruppen
// filtert adultdeny.js schon beim Lesen der Listen)
export function adultMaskWords(langs = ["en"]) {
  const out = [];
  if (OWN) {
    for (const [w, l] of OWN.one) {
      const v = l.find((x) => ownFits(x, langs));
      if (v && (v.c === "curse" || v.c === "sex") && /^\p{L}+$/u.test(w)) out.push({ w, c: v.c, lang: v.lang || "own" });
    }
  }
  for (const lang of new Set(["en", ...langs])) {
    for (const c of ["curse", "sex"]) for (const w of (W[lang]?.[c] || "").split(" ")) if (w && !w.endsWith("!")) out.push({ w, c, lang });
  }
  return out;
}
