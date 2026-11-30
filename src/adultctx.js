/* ---------------------------------------------------------------- Erwachsenen-Modus: Zusammenhänge im Song */
// Reines Modul ohne DOM (adultwords.js ruft es aus adultPlan). Ein Wort allein sagt oft wenig: „smoke“ neben „opps“
// und „glock“ meint Schießen, neben „blunt“ und „roll“ Rauchen; „pop“ neben „pill“ eine Pille, neben „glock“ einen
// Schuss, sonst nichts; „this is fire“ ist ein Lob, „the house is on fire“ echtes Feuer. Jedes mehrdeutige Wort hat
// eine Standard-Art (oder keine), Alternativen mit Hinweis-Wörtern und feste Wendungen.
// Wertung je Alternative: Hinweis in derselben Zeile 2, in der Zeile davor/danach 1, dazu ein Song-Gewicht bis 1,2 aus
// dem Anteil der Zeilen mit dieser Art (eindeutige Treffer). Ab 1 gewinnt die beste Alternative, sonst die Standard-Art;
// schwache Standard-Arten („bang“, „ice“, „heart“) nur, wenn der Song das Thema schon hat.
// Dazu je Treffer eine Stärke 0–1 aus der Dichte derselben Art in ±2 Zeilen (ein einzelnes Wort bleibt fein).

const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").replace(/ß/g, "ss").replace(/[’']/g, "");
const TOKEN = /[\p{L}\p{M}\p{N}'’]+/gu;
const set = (s) => new Set(s.split(" ").filter(Boolean));

// Hinweis-Wörter je Thema (klein, ohne Akzente)
const CUE = {
  gun: set("opp opps opposition block blocks glock glocks strap strapped trigger clip clips mag mags drum drums choppa choppas draco dracos ak bullet bullets shooter shooters shoot shootin shooting shots hitta hittas slide slidin sliding spin spinnin spinning aim beef pistol pistols gun guns gat burner knarre knarren pistole waffe waffen schuss schusse magazin kugeln flingue flingues balles tirer calibre pistola balas bala plomo fierro disparos arma armi sparare spara proiettili gatilho tiro tiros"),
  weed: set("blunt blunts weed joint joints roll rollin rolling rolled lighter kush gas zaza pack backwood backwoods papers stoned spliff dank ganja marijuana high pound ounce tree trees"),
  drug: set("pill pills perc percs percocet molly xan xans xanax addy lean mdma ecstasy coke plug codeine oxy line lines nose snort white brick bricks kilo kilos dealer trap"),
  money: set("cash money racks rack bands stacks guap bag bags bankroll plug lick licks score bread paper dollars dollar bucks rich hunnids hundreds benjamins millions bills profit"),
  car: set("car cars whip whips benz lambo lambos ferrari porsche bentley wraith maybach coupe engine motor wheel wheels pedal highway road drive drivin driving lane dashboard backseat passenger seat skrrt skrt mph speed speeding foreign foreigns droptop tank auto karre voiture carro coche macchina"),
  fire: set("flames flame burn burning burnin burned burnt ashes ash house city gasoline lighter matches match blaze inferno smoke feuer flammen fuego llamas feu flammes fogo chamas fuoco fiamme"),
  ice: set("wrist wrists neck chain chains rolex watch diamonds diamond vvs karat karats carat carats rocks bling pendant drip drippin dripping earrings ring rings flooded bust frozen froze icy iced jeweler patek cartier piece"),
  lean: set("cup cups styrofoam sprite codeine wock wocky wockhardt purple pour pourin pouring sip sippin sipping drank syrup actavis tris double muddy dirty"),
  drink: set("drink drinks drinking glass glasses bottle bottles bar tequila rum henny hennessy patron vodka whiskey champagne cheers bartender liquor ice jack cola diet"),
  heart: set("beat beating beats pounding racing races racin pulse chest heartbeat skip skips skipped stop stops stopped schlagt rast pocht klopft late latiendo bat batte bate battere"),
  police: set("cops cop police feds sirens siren popo"),
};

// mehrdeutige Wörter: Formen → { def (Standard-Art oder null), weak (nur mit Thema), theme (Arten fürs Thema),
// alts [[Art, Hinweis-Themen]], rules [[Wendung, Art|null]] (gilt, wenn die Wendung das Wort enthält),
// over (Arten aus der Zeilen-Suche, die eine Alternative mit Hinweis in derselben Zeile ablösen darf), en (nur in
// englischen Songs), lang (nur, wenn der Song diese Sprache hat) }
const COMPLIMENT = "(?:is|s|so|straight|pure|that|this|you'?re|youre|ur|you are|it'?s|its|was|be|sounds?|lookin'?|looking|looks?|kinda|lowkey|hella|too)";
const AMBIG = [
  { forms: "smoke smokes smoking smokin smoked", def: "smoke", alts: [["gun", ["gun"]], ["smoke", ["weed", "drug"]], ["fire", ["fire"]]],
    rules: [[/\bsmoke (?:and mirrors|signals?|machine|detector|alarm|break)\b/gu, null], [/\bsmok(?:e|ed|in'?|ing) (?:him|them|em|'em|that opp|the opps?|you|ya|his)\b/gu, "gun"], [/\bsmok(?:e|ed|ing|in'?) (?:a |the |that |some )?(?:blunt|joint|weed|kush|gas|pack|loud|spliff)\b/gu, "smoke"]] },
  { forms: "pop pops popping poppin popped", def: null, alts: [["smoke", ["drug"]], ["gun", ["gun"]]],
    rules: [[/\b(?:k-?|j-?)?pop (?:music|star|stars|song|songs|culture|punk|up|off|out|quiz|corn)\b/gu, null], [/\bpop(?:ped|pin'?|ping|s)? (?:a |some |two |the |another )?(?:pills?|percs?|mollys?|xans?|xanax|addys?|bean|beans|tabs?)\b/gu, "smoke"], [/\bpop(?:ped|pin'?|ping|s)? (?:a |the |that )?(?:bottle|cork|champagne|champagne bottle|bottles)\b/gu, "drink"], [/\bpop(?:ped|pin'?|ping|s)? (?:a )?(?:shell|clip|cap|nine|opp|opps)\b/gu, "gun"]] },
  { forms: "hit hits hittin hitting", def: null, alts: [["money", ["money"]], ["gun", ["gun"]]],
    rules: [[/\bhit(?:s|tin'?|ting)? (?:a |the )?licks?\b/gu, "money"], [/\bhit(?:s|tin'?|ting)? the (?:gas|highway|road)\b/gu, "car"], [/\bhit(?:s|tin'?|ting)? (?:me up|my line|my phone|the gym|the floor|the club|the spot|different|the dab|the blunt|that blunt|the bong|the pen)\b/gu, null], [/\bhit (?:song|record|single|list|parade)s?\b/gu, null]] },
  { forms: "blow blows blowin blowing blew", def: null, alts: [["money", ["money"]], ["smoke", ["drug"]]],
    rules: [[/\bbl(?:ow|ew|owin'?|owing|ows) (?:a |the )?(?:kiss|kisses|bubble|bubbles|candles?|mind|minds|whistle|wind)\b/gu, null], [/\bbl(?:ow|ew|owin'?|owing|ows) (?:a |the |my |that |some |a hundred |thousands )?(?:bag|bags|check|checks|racks?|bands?|cash|money|stacks?|hundreds?|hunnids?|bankroll)\b/gu, "money"]] },
  { forms: "fire fires firing", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]],
    rules: [[/\bopen(?:ed|s|ing)? fire\b/gu, "gun"], [/\bfir(?:e|ing|es) (?:shots?|rounds?|off|at|the (?:glock|gun|strap|pistol|chopper|choppa)|away)\b/gu, "gun"],
      [new RegExp("\\b" + COMPLIMENT + " fire\\b(?! (?:in|on|at|from|burning|escape|alarm|truck))", "gu"), null], [/\b(?:straight|pure|that'?s|this'?s|so) fire\b/gu, null], [/\bfire (?:emoji|track|song|beat|verse|bars|fit|outfit|playlist)s?\b/gu, null],
      [/\b(?:i'?m|i am|you'?re|youre|you are|we'?re|we are|he'?s|she'?s|they'?re|ur) (?:\S+ )?on fire\b/gu, null], [/\bset (?:\S+ ){0,3}on fire\b/gu, "fire"], [/\b(?:got|get|getting|been|you'?re|you were) fired\b/gu, null], [/\bfirefl(?:y|ies)\b/gu, null]] },
  { forms: "ride rides ridin riding rode", def: null, alts: [["car", ["car"]]], over: ["sex"] },
  { forms: "drive drives drivin driving drove", def: null, alts: [["car", ["car"]]], rules: [[/\bdrive (?:me|you|him|her|us|them) (?:crazy|insane|wild|mad|home)\b/gu, null]] },
  { forms: "foreign foreigns", def: null, alts: [["car", ["car", "money"]]], en: 1 },
  { forms: "gas", def: null, alts: [["smoke", ["weed"]], ["car", ["car"]]], rules: [[/\b(?:hit|step on|pump|press) (?:the |on the )?gas\b/gu, "car"]] },
  { forms: "bang bangs bangin banging banged", def: "gun", weak: 1, alts: [["gun", ["gun"]]],
    rules: [[/\b(?:is|s|so|straight|that|this|it'?s|its|sounds?|shit|track|song|beat) bang(?:in'?|ing)\b/gu, null], [/\bbang(?:in'?|ing) (?:beat|track|song|tune|tunes|playlist)s?\b/gu, null], [/\bbang(?:s)? (?:the|my|your) (?:door|drum|drums|table)\b/gu, null]] },
  { forms: "heat", def: null, alts: [["gun", ["gun"]], ["fire", ["fire"]]], rules: [[/\bpack(?:ing|in'?|s|ed)? (?:the |some )?heat\b/gu, "gun"], [/\bheat (?:of the moment|wave|waves)\b/gu, null]] },
  { forms: "stick sticks pole poles tool tools iron irons piece nina nine mac", def: null, alts: [["gun", ["gun"]]], en: 1,
    rules: [[/\bnine to five\b/gu, null], [/\bpiece of (?:me|my|you|your|cake|mind|shit|work|art)\b/gu, null]] },
  { forms: "hammer", def: null, alts: [["gun", ["gun"]]], en: 1 },
  { forms: "clip clips mag mags drum drums", def: null, alts: [["gun", ["gun"]]], en: 1, rules: [[/\b(?:video|music|tiktok|news) clips?\b/gu, null]] },
  { forms: "burn burns burning burnin burned burnt", def: "fire", weak: 1, alts: [["smoke", ["weed"]], ["fire", ["fire"]]],
    rules: [[/\bburn(?:in'?|ing)? (?:one|a blunt|the kush|that kush|the weed|some weed|a joint)\b/gu, "smoke"], [/\bburn(?:s|ed|ing|in'?|t)? (?:it|this|the (?:city|house|club|place|world|town|bridge|bridges)|them|everything) (?:all )?down\b/gu, "fire"], [/\bburn(?:s|ed|ing|in'?)? (?:for|inside|with desire|so bright)\b/gu, null]] },
  { forms: "blaze blazes blazing blazin blazed", def: "fire", alts: [["smoke", ["weed"]], ["fire", ["fire"]]], rules: [[/\bblaze (?:it|one|up)\b/gu, "smoke"], [/\bblazed\b/gu, "smoke"]] },
  { forms: "ice icy iced", def: "ice", weak: 1, theme: ["ice", "money"], alts: [["ice", ["ice", "money"]], ["drink", ["drink"]]],
    rules: [[/\bic(?:e|ed) (?:cream|creams|age|tea|coffee|latte|skating|skate|rink|cube|cubes|queen|king|princess|bucket|pop|pops|lolly|berg|bergs)\b/gu, null], [/\b(?:break|breaking|broke) the ice\b/gu, null], [/\bthin ice\b/gu, null], [/\bcold as ice\b/gu, null], [/\bon ice\b/gu, "drink"], [/\biced out\b/gu, "ice"], [/\bheart of ice\b/gu, null]] },
  { forms: "rocks rock", def: null, alts: [["ice", ["ice"]]], rules: [[/\bon the rocks\b/gu, "drink"]] },
  { forms: "chain chains", def: "ice", weak: 1, theme: ["ice", "money"], alts: [["ice", ["ice", "money"]]], rules: [[/\b(?:break|breaking|broke|broken|in|free from|off) (?:the |my |these |your )?chains?\b/gu, null], [/\bchain (?:reaction|smoker|gang|of)\b/gu, null]] },
  { forms: "drip drippin dripping dripped", def: null, alts: [["ice", ["ice", "money"]]] },
  { forms: "heart hearts", def: "heart", weak: 1, alts: [["heart", ["heart"]]] },
  { forms: "breathe breathing breathin breath breathless", def: "heart", weak: 1, alts: [["heart", ["heart"]]] },
  { forms: "herz herzen", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "de" },
  { forms: "atem atmen", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "de" },
  { forms: "corazon corazones respirar aliento", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "es" },
  { forms: "coeur souffle respirer", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "fr" },
  { forms: "coracao respirar folego", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "pt" },
  { forms: "cuore respiro respirare", def: "heart", weak: 1, alts: [["heart", ["heart"]]], lang: "it" },
  { forms: "lean leanin leaning", def: null, alts: [["lean", ["lean"]]], rules: [[/\blean(?:in'?|ing)? (?:on|back|over|against|with|forward)\b/gu, null]] },
  { forms: "drank", def: "drink", alts: [["lean", ["lean"]], ["drink", ["drink"]]], rules: [[/\bpurple drank\b/gu, "lean"]] },
  { forms: "sip sips sippin sipping sipped", def: "drink", alts: [["lean", ["lean"]], ["drink", ["drink"]]] },
  { forms: "pour pours pourin pouring poured", def: null, en: 1, alts: [["lean", ["lean"]], ["drink", ["drink"]]], rules: [[/\bpour(?:s|ed|in'?|ing)? (?:my |your |out )?(?:heart|soul|love|rain)\b/gu, null], [/\bpouring rain\b/gu, null]] },
  { forms: "cup cups", def: null, alts: [["lean", ["lean"]]], rules: [[/\b(?:world|tea|coffee|paper) cups?\b/gu, null], [/\bcups? of (?:tea|coffee|joe|sugar)\b/gu, null], [/\bdouble cups?\b/gu, "lean"]] },
  { forms: "coke", def: "smoke", weak: 1, alts: [["drink", ["drink"]], ["smoke", ["drug"]]], rules: [[/\b(?:rum|jack|whiskey|diet|cherry|vanilla) (?:and |n |& )?coke\b/gu, "drink"], [/\bcoke (?:and|n) (?:rum|jack|whiskey)\b/gu, "drink"], [/\bcoke (?:bottle|can|zero)\b/gu, null]] },
  { forms: "bands", def: "money", weak: 1, en: 1, alts: [["money", ["money"]]], rules: [[/\b(?:rock|boy|girl|marching|cover|indie|wedding|favorite|favourite) bands\b/gu, null]] },
  { forms: "paper bread bag bags", def: null, en: 1, alts: [["money", ["money"]]], rules: [[/\bpaper (?:plane|planes|heart|hearts|thin|moon|airplane|airplanes|towns?)\b/gu, null]] },
  { forms: "shot shots", def: "gun", alts: [["drink", ["drink"]], ["gun", ["gun"]]], rules: [[/\bshots? of\b/gu, "drink"], [/\b(?:tequila|vodka|patron|jager|whiskey|henny) shots?\b/gu, "drink"]] },
  { forms: "whip whips", def: "car", alts: [["smoke", ["drug"]], ["car", ["car"]]], rules: [[/\bwhip(?:ped)? cream\b/gu, null], [/\bwhip it\b/gu, null], [/\bwhip(?:pin'?|ping)? (?:the |up )?(?:work|pot|brick|bricks|yola)\b/gu, "smoke"]] },
  { forms: "kugel kugeln", def: "gun", weak: 1, alts: [["gun", ["gun"]]], lang: "de", rules: [[/\bkugeln? eis\b/gu, null], [/\bdisco ?kugel\b/gu, null]] },
  { forms: "feuer", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]], lang: "de", rules: [[/\bfeuer frei\b/gu, "gun"], [/\bfeuer und flamme\b/gu, null]] },
  { forms: "ballern ballert ballerei", def: "gun", alts: [["drink", ["drink"]], ["gun", ["gun"]]], lang: "de", rules: [[/\b(?:das|es|der beat|beat|bass|der bass|track|song) ballert\b/gu, null]] },
  { forms: "feu", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]], lang: "fr", rules: [[/\b(?:ouvrir|ouvre|ouvert) le feu\b/gu, "gun"], [/\bfeux? (?:rouge|vert|d'artifice)s?\b/gu, null]] },
  { forms: "fuego", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]], lang: "es", rules: [[/\babr(?:ir|e|en|io) fuego\b/gu, "gun"]] },
  { forms: "fogo", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]], lang: "pt", rules: [[/\babr(?:ir|e|em|iu) fogo\b/gu, "gun"]] },
  { forms: "fuoco", def: "fire", alts: [["gun", ["gun"]], ["fire", ["fire"]]], lang: "it", rules: [[/\bapr(?:ire|e|ono) (?:il )?fuoco\b/gu, "gun"]] },
];
// Formen → Eintrag
const BY = new Map();
for (const e of AMBIG) for (const f of e.forms.split(" ")) if (!BY.has(f)) BY.set(f, e);
// Arten, deren Hinweise je Thema mitzählen (eindeutige Treffer dieser Art sind auch Hinweise)
const THEME_CATS = { gun: ["gun", "rapid"], weed: ["smoke"], drug: ["smoke", "lean"], money: ["money", "ice"], car: ["car"], fire: ["fire", "boom"], ice: ["ice"], lean: ["lean"], drink: ["drink"], heart: ["heart"], police: ["police"] };

// Zahl der Zeilen-Treffer, ab der ein Song „viel“ hat (Nachtstimmung), ohne Herz und Kuss
const MOOD_SKIP = new Set(["heart", "kiss", "fire", "car", "ice"]);

/**
 * Zusammenhänge über den ganzen Song. texts: Zeilentexte, hits: Treffer je Zeile (adultHits), langs/main wie dort.
 * Gibt neue Treffer-Listen zurück (mit k = Stärke 0–1) und das Song-Gewicht je Art.
 */
// Wort, das der Zusammenhang entscheidet (eigene Wörter, adultown.js, lassen es in Ruhe)
export const isCtxWord = (w) => BY.has(w);

export function adultContext(texts, hits, langs = ["en"], main = "en") {
  const n = texts.length;
  const lows = texts.map((t) => String(t || "").toLocaleLowerCase());
  // Wörter je Zeile (gefaltet) mit Stelle
  const toks = lows.map((lo) => {
    const out = [];
    for (const m of lo.matchAll(TOKEN)) {
      const pre = /^(?:[ldjcmnst]|qu|dell|nell|sull)['’](?=\p{L}{2})/iu.exec(m[0])?.[0].length || 0;
      const raw = m[0].slice(pre).replace(/['’]+$/, "");
      out.push({ w: fold(raw), at: m.index + pre, len: raw.length });
    }
    return out;
  });
  const isAmbig = (w) => {
    const e = BY.get(w);
    return !!e && (!e.lang || langs.includes(e.lang)) && (!e.en || main === "en");
  };
  // Song-Gewicht: Anteil der Zeilen mit eindeutigen Treffern je Art (kurze Songs zählen wie 8 Zeilen)
  const lineCats = hits.map((hs, i) => {
    const s = new Set();
    for (const h of hs || []) if (!isAmbig(fold(String(h.raw).toLocaleLowerCase()))) s.add(h.c);
    return s;
  });
  const count = {};
  for (const s of lineCats) for (const c of s) count[c] = (count[c] || 0) + 1;
  const prior = {};
  for (const [c, k] of Object.entries(count)) prior[c] = Math.min(1.2, (k / Math.max(8, n)) * 6);
  // Hinweis für ein Thema in Zeile i (ohne das Wort selbst an Stelle skip)
  const cueIn = (i, theme, skip) => {
    if (i < 0 || i >= n) return false;
    const cs = CUE[theme];
    for (const t of toks[i]) if (t.at !== skip && cs.has(t.w)) return true;
    for (const c of THEME_CATS[theme] || [theme]) if (lineCats[i].has(c)) return true;
    return false;
  };
  const themePrior = (themes) => themes.reduce((m, th) => Math.max(m, ...(THEME_CATS[th] || [th]).map((c) => prior[c] || 0)), 0);
  const out = hits.map((hs) => (hs || []).map((h) => ({ ...h })));
  for (let i = 0; i < n; i++) {
    for (const t of toks[i]) {
      if (!isAmbig(t.w)) continue;
      const e = BY.get(t.w);
      const cur = out[i].findIndex((h) => h.at <= t.at && h.at + h.len > t.at);
      // eigene Wendungen (adultwords.js, own) sind selbst eindeutig
      if (cur >= 0 && out[i][cur].own) continue;
      const had = cur >= 0 ? out[i][cur].c : null;
      // Treffer aus Wortgruppen anderer Art („blow up“ = Explosion) bleiben, außer over erlaubt es
      const mine = had == null || had === e.def || e.alts.some(([c]) => c === had);
      let pick, forced = false;
      for (const [re, c] of e.rules || []) {
        re.lastIndex = 0;
        for (const m of lows[i].matchAll(re)) {
          if (t.at >= m.index && t.at < m.index + m[0].length) {
            pick = c;
            forced = true;
            break;
          }
        }
        if (forced) break;
      }
      let local = 0;
      if (!forced) {
        let best = null, bs = 0;
        for (const [c, themes] of e.alts) {
          let loc = 0;
          for (const th of themes) {
            if (cueIn(i, th, t.at)) loc = 2;
            else if (loc < 1 && (cueIn(i - 1, th, -1) || cueIn(i + 1, th, -1))) loc = 1;
          }
          const s = loc + Math.min(1.2, themePrior(themes));
          if (s > bs) (bs = s), (best = c), (local = loc);
        }
        if (best && bs >= 1) pick = best;
        else if (e.def && (!e.weak || themePrior(e.theme || [e.def]) >= 0.3)) pick = e.def;
        else pick = null;
      }
      if (!mine && !(forced || (e.over?.includes(had) && local >= 2))) continue;
      if (cur >= 0) {
        if (pick) out[i][cur].c = pick;
        else out[i].splice(cur, 1);
      } else if (pick) {
        out[i].push({ c: pick, at: t.at, len: t.len, raw: texts[i].slice(t.at, t.at + t.len) });
      }
    }
    out[i].sort((a, b) => a.at - b.at);
  }
  // Stärke: dieselbe Art in ±2 Zeilen (ein Treffer 0, fünf und mehr 1)
  const per = out.map((hs) => {
    const m = {};
    for (const h of hs) m[h.c] = (m[h.c] || 0) + 1;
    return m;
  });
  let busy = 0;
  for (let i = 0; i < n; i++) {
    if (out[i].some((h) => !MOOD_SKIP.has(h.c))) busy++;
    for (const h of out[i]) {
      let k = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) k += per[j][h.c] || 0;
      h.k = Math.min(1, Math.max(0, (k - 1) / 4));
    }
  }
  // viele derbe Stellen im Song: Nachtstimmung (adultfx/immersive: data-adx-mood)
  const heavy = busy >= 4 && busy / Math.max(8, n) >= 0.18;
  return { hits: out, prior, heavy };
}
