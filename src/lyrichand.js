/* ---------------------------------------------------------------- Verspielter Stil: Handschrift nach Genre */
// Der verspielte Liedtext-Stil (lyricstyle.js) bekommt je Genre eine typografische „Handschrift“ – als DATEN, die
// das vorhandene Regiebuch (lyricdeck.songDeck) und die vorhandene Wahl (lyricstyle.pickTreatments) lenken, kein
// zweiter Motor. Eine Handschrift sagt: welche Rezepte je Teil vorn im Vorrat liegen (pools), welche gar nicht passen
// (ban), welche Anzeige-Schriften der Song benutzt und welche ein Teil von sich aus trägt (fonts, part), wie stark
// betont wird (emph), wie die Auftritte landen (lead: [Faktor, Mindestdauer] – immer innerhalb des geprüften Vorlaufs
// von höchstens 180 ms: kurz und hart, oder lang und weich; die Landung liegt in jedem Fall auf dem Einsatz), mit
// welcher Kurve (ease), wie groß/schwer/gesperrt/schräg der ruhende Satz steht (size, weight, track, slant, upper) und
// welche Wörter die Akzentfarbe bekommen (accent: Binnenreime, laute Wörter, Hook-Wörter, Wörter auf der Eins).
// Die Stimmung des Songs (dunkel/hell) verschiebt innerhalb der Handschrift: Ausschlag, Sättigung, Hüpfer.
// Ohne Genre (unbekannt, unsicher erkannt, Gesprochenes) gibt es keine Handschrift – dann bleibt alles wie bisher.
// „pop“ ist der bisherige Stil und ändert ebenfalls nichts; er hat nur einen Namen für die Anzeige.
// Stufe „Dezent“: nur Größe, Stärke und Farbe (keine Rezepte, keine Schriften, kein Sperren, keine Schräge).
// Rein rechnend (kein DOM): tests/unit/lyrichand.test.js.
import { RECIPES, allowed } from "./lyricdeck.js";
import { lyricMoods } from "./mood.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;

export const HANDS = {
  // der bisherige, freundliche Stil
  pop: {},
  // Rap / Hip-Hop: eng, schnell, harte Schnitte; Pointen (das Reimwort am Zeilenende) in engen Großbuchstaben,
  // Binnenreime in der Akzentfarbe des Covers
  rap: {
    pools: {
      verse: ["type", "magnet", "typer", "ricochet", "stagger"], pre: ["magnet", "stairs", "type"], chorus: ["caps", "stamp", "key"],
      hit: ["stamp", "caps"], drop: ["stamp", "slam", "glitch"], bridge: ["lean", "tilt"], rap: ["typer", "type", "magnet", "jitter"],
      shout: ["caps", "stamp"], calm: ["type", "fade"], ballad: ["write", "fade"],
    },
    ban: ["bounce", "jelly", "bubble", "heart", "tidal", "pendulum", "hop", "squash", "stretch", "fan", "swirl", "wave", "curtain", "bars"],
    fonts: ["mono", "shout"], part: { rap: "mono", chorus: "shout" }, punch: "shout",
    amp: 0.9, lead: [0.7, 0], ease: ["snap", "expo"], emph: 1.2, size: { verse: 0.96, pre: 0.96 }, track: "-0.04em",
    grade: { sat: 0.9, hue: 0 }, accent: { on: "rhyme", kind: "party" },
  },
  // Ballade / Singer-Songwriter: groß, weich, langsames Aufblenden; gehaltene Wörter in kursiver Serifenschrift
  ballad: {
    pools: {
      verse: ["fade", "glow", "drift", "rise", "write"], pre: ["rise", "peek", "glow"], chorus: ["glow", "curtain", "key"],
      hit: ["zoom"], drop: ["zoom", "key"], bridge: ["drift", "tidal", "unfold"], rap: ["write", "type"], shout: ["zoom"],
      calm: ["fade", "glow", "drift"], ballad: ["glow", "fade", "curtain", "track"],
    },
    ban: ["bounce", "hop", "jelly", "bubble", "squash", "stretch", "magnet", "ricochet", "stamp", "slam", "collide", "caps", "bars", "volley", "glitch", "jitter", "domino", "conveyor", "typer", "stagger", "ladder"],
    fonts: ["serif"], part: { chorus: "serif", ballad: "serif" }, held: "serif",
    amp: 0.8, lead: [1, 170], ease: ["smooth", "smooth"], emph: 0.85, size: { chorus: 1.06, verse: 1.03, bridge: 1.03 }, weight: 600,
    grade: { sat: 0.85, hue: 0 }, accent: null,
  },
  // Punk / Rock: schräg gesetzt, rauer Pinsel für das Schlüsselwort, Einschläge auf der Eins
  rock: {
    pools: {
      verse: ["drop", "skew", "lean", "hinge", "domino"], pre: ["stairs", "skew", "drop"], chorus: ["slam", "stamp", "punch"],
      hit: ["slam", "stamp"], drop: ["slam", "stamp", "collide"], bridge: ["tilt", "hinge", "lean"], rap: ["magnet", "ricochet"],
      shout: ["stamp", "slam"], calm: ["tilt", "rise"], ballad: ["rise", "drift"],
    },
    ban: ["bubble", "heart", "jelly", "typer", "type", "track", "accordion", "curtain", "wave", "bars", "neon", "glow"],
    fonts: ["marker", "shout"], part: { chorus: "shout" }, keyFont: "marker",
    amp: 1.1, lead: [0.85, 0], ease: ["back", "expo"], emph: 1.15, slant: "italic", weight: 800,
    grade: { sat: 0.95, hue: 0 }, accent: { on: "bar", kind: "rage" },
  },
  // Elektronisch (House, Techno, EDM): im Raster, Festbreitenschrift, mechanische Wiederholung; der Aufbau dehnt sich
  grid: {
    pools: {
      verse: ["type", "conveyor", "magnet", "bars", "track"], pre: ["accordion", "track", "stretch"], chorus: ["bars", "track", "zoom"],
      hit: ["zoom", "collide"], drop: ["zoom", "collide", "glitch"], bridge: ["mirror", "unfold", "drift"], rap: ["type", "typer", "magnet"],
      shout: ["zoom", "caps"], calm: ["neon", "fade", "accordion"], ballad: ["neon", "track", "fade"],
    },
    ban: ["bounce", "hop", "jelly", "bubble", "heart", "pendulum", "tidal", "fan", "swirl", "hinge", "domino", "squash", "wavel", "waver", "stagger"],
    fonts: ["mono", "wide"], part: { verse: "mono", pre: "mono", chorus: "wide", drop: "wide" },
    amp: 0.95, lead: [0.75, 0], ease: ["snap", "quart"], emph: 0.9, upper: ["chorus", "drop"], track: "0em",
    grade: { sat: 1.1, hue: -14 }, accent: { on: "bar", kind: "neon" },
  },
  // Metal: schwer, weit gesperrt, Wucht
  metal: {
    pools: {
      verse: ["drop", "hinge", "skew", "track", "domino"], pre: ["stairs", "accordion", "drop"], chorus: ["slam", "stamp", "collide"],
      hit: ["slam", "collide"], drop: ["slam", "collide", "zoom"], bridge: ["tilt", "unfold", "track"], rap: ["magnet", "jitter"],
      shout: ["slam", "stamp"], calm: ["fade", "track"], ballad: ["track", "fade", "rise"],
    },
    ban: ["bubble", "heart", "jelly", "hop", "bounce", "typer", "type", "wave", "fan", "bars", "neon", "stagger", "conveyor", "wavel", "waver", "wavec"],
    fonts: ["wide", "shout"], part: { chorus: "wide", drop: "wide" },
    amp: 1.15, lead: [0.9, 0], ease: ["snap", "expo"], emph: 1.3, weight: 900, track: "0.035em", upper: ["chorus", "drop"],
    grade: { sat: 0.7, hue: 0 }, accent: { on: "loud", kind: "steel" },
  },
  // Latin / Reggaeton / Afro: federnd, synkopiert, die Zeile wiegt sich
  sway: {
    pools: {
      verse: ["stagger", "ricochet", "wavel", "waver", "hop"], pre: ["stairs", "ladder", "bounce"], chorus: ["bounce", "hop", "jelly"],
      hit: ["caps", "collide"], drop: ["bounce", "collide", "caps"], bridge: ["pendulum", "tidal", "fan"], rap: ["ricochet", "magnet", "type"],
      shout: ["caps", "stamp"], calm: ["tidal", "drift", "rise"], ballad: ["tidal", "drift", "glow"],
    },
    ban: ["typer", "glitch", "jitter", "track", "accordion", "slam", "mirror", "neon"],
    fonts: ["round", "shout"], part: { chorus: "round" },
    amp: 1.1, lead: [1, 0], ease: ["bounce", "back"], emph: 1.05,
    grade: { sat: 1.15, hue: 10 }, accent: { on: "loud", kind: "warm" },
  },
  // Jazz / Soul / R&B: locker, weich hereingeschwungen
  swing: {
    pools: {
      verse: ["lean", "drift", "wavec", "pendulum", "rise"], pre: ["rise", "fan", "lean"], chorus: ["fan", "pendulum", "key"],
      hit: ["zoom"], drop: ["zoom", "key"], bridge: ["tilt", "tidal", "unfold"], rap: ["write", "lean", "type"],
      shout: ["zoom", "caps"], calm: ["drift", "glow", "fade"], ballad: ["glow", "drift", "curtain"],
    },
    ban: ["stamp", "slam", "collide", "glitch", "jitter", "typer", "bars", "squash", "stretch", "magnet", "ricochet", "conveyor", "accordion", "domino", "volley"],
    fonts: ["serif", "round"], part: { chorus: "serif", bridge: "serif" }, held: "serif",
    amp: 0.9, lead: [1, 165], ease: ["smooth", "back"], emph: 0.95, weight: 600,
    grade: { sat: 0.95, hue: 6 }, accent: { on: "hook", kind: "gold" },
  },
  // Schlager / Party: der Refrain groß zum Mitsingen, das Hook-Wort trägt die Farbe
  anthem: {
    pools: {
      verse: ["rise", "stairs", "wavec", "split", "stagger"], pre: ["stairs", "rise", "ladder"], chorus: ["key", "hop", "bounce"],
      hit: ["caps", "zoom"], drop: ["caps", "zoom", "bounce"], bridge: ["fan", "tilt", "pendulum"], rap: ["type", "magnet"],
      shout: ["caps", "stamp"], calm: ["rise", "fade"], ballad: ["glow", "rise", "heart"],
    },
    ban: ["glitch", "jitter", "typer", "mirror", "slot", "skew", "neon", "accordion"],
    fonts: ["round", "shout"], part: { chorus: "round" },
    amp: 1.05, lead: [1, 0], ease: ["back", "expo"], emph: 1.2, size: { chorus: 1.07, verse: 0.95, pre: 0.97 }, weight: 800,
    grade: { sat: 1.1, hue: 0 }, accent: { on: "hook", kind: "gold" },
  },
};
export const HAND_NAMES = Object.keys(HANDS);

/* ---- Genre → Handschrift: nach der Familie (genres.js FAMILIES), einzelne Spielarten weichen ab */
const BY_FAMILY = { electronic: "grid", urban: "rap", rock: "rock", metal: "metal", pop: "pop", asia: "pop", latin: "sway", africa: "sway", jazz: "swing" };
const KEYS = {
  swing: "rnb altrnb newjackswing soul neosoul northernsoul funk krnb gospel bossa mpb citypop electroswing triphop",
  ballad: "ballad softrock slowcore folk indiefolk acoustic americana bolero fado chanson canzone worship ccm chill lofi downtempo easylistening neoclassical enka",
  rap: "khiphop jhiphop chinesehiphop desihiphop christianhiphop latintrap",
  rock: "krock jrock latinrock christianrock anatolianrock countryrock",
  anthem: "schlager partyschlager volksmusik polka karneval discopolo europop turbofolk balkan trot disco eurodance handsup happyhardcore italodisco",
  sway: "flamenco rai",
  pop: "deutschpop countrypop arabicpop turkishpop persianpop russianpop poprock kpop jpop",
  grid: "industrial idm",
  metal: "industrialmetal",
};
const BY_KEY = {};
for (const [hand, list] of Object.entries(KEYS)) for (const k of list.split(" ")) BY_KEY[k] = hand;

// Sicherheit, ab der die Erkennung als „bekannt“ gilt (darunter hört party.js erst die Hörprobe an)
export const HAND_CONF = 0.3;
// info: party.info ({ key, family, conf, manual, talk, auto: { key, family, conf } }). Von Hand je Künstler festgelegt
// zählt immer; sonst die reine Erkennung (auto – ein fest gewählter Party-Stil sagt nichts über den Song).
// → Name der Handschrift oder "" (unbekannt: alles wie bisher)
export function handFor(info) {
  if (!info || info.talk) return "";
  const src = info.manual ? info : info.auto || info;
  if (!src?.key) return "";
  if (!info.manual && !(src.conf >= HAND_CONF)) return "";
  return BY_KEY[src.key] || BY_FAMILY[src.family || ""] || "";
}

/* ---- Stimmung: dunkel / hell – aus dem Liedtext (mood.js), der Tonart der Analyse und, wenn vorhanden, einer Vorgabe */
// lines: [{ t, text }], d: Analyse (sections mit mode) oder null, mood: { v: −1 … 1 } (Vorgabe, z. B. Tests)
export function songTone(lines, d, mood) {
  let v = 0, known = false;
  if (mood && Number.isFinite(mood.v)) (v = mood.v), (known = true);
  else {
    const ly = lyricMoods(lines || []);
    if (ly.length >= 4) (v = ly.reduce((s, x) => s + x.v, 0) / ly.length), (known = true);
    const sx = d && !d.synthetic ? d.sections || [] : [];
    if (sx.length) {
      const minor = sx.filter((x) => x.mode === 0).length / sx.length;
      v += minor >= 0.7 ? -0.15 : minor <= 0.3 ? 0.1 : 0;
      known = true;
    }
  }
  if (!known) return "";
  return v <= -0.25 ? "dark" : v >= 0.3 ? "bright" : "";
}
// was in einem dunklen Lied nicht hüpft
const DARK_BAN = ["bounce", "hop", "jelly", "bubble", "squash", "stretch", "bars"];

/* ---- Handschrift auf das Deck eines Songs legen */
// deck: lyricdeck.songDeck(…) · name: Handschrift · tone: "dark" | "bright" | "" · → dasselbe Deck (ohne Handschrift
// oder mit „pop“ unverändert), sonst eine Kopie: Vorräte (die der Handschrift vorn, die des Songs dahinter – so bleibt
// jeder Song eigen), ban (Set), w (Bonus je Rezept der Handschrift), Schriften, Kurven, Ausschlag, Farbstimmung und
// .hand = { name, tone, … } für lyricstyle.planSteps
export function handDeck(deck, name, tone = "") {
  const H = HANDS[name];
  if (!deck || !H || name === "pop") return deck;
  const level = deck.level || "playful";
  const dark = tone === "dark", bright = tone === "bright";
  const d = { ...deck, grade: { ...deck.grade } };
  // Farbstimmung und Betonung gelten auf jeder Stufe (Größe, Stärke, Farbe)
  d.grade.sat = r2(clamp(d.grade.sat * (H.grade?.sat ?? 1) * (dark ? 0.82 : bright ? 1.1 : 1), 0.5, 1.3));
  d.grade.hue = Math.round(clamp(d.grade.hue * 0.5 + (H.grade?.hue ?? 0) + (dark ? -8 : bright ? 6 : 0), -30, 30));
  const hand = { name, tone, emph: H.emph ?? 1, size: H.size || null, weight: H.weight || 0, accent: H.accent || null };
  d.hand = hand;
  d.sig = (deck.sig || "") + "|h:" + name + ":" + tone;
  if (level === "subtle") return d;
  const ok = (t) => !!RECIPES[t] && !RECIPES[t].only && allowed(t, level);
  const ban = new Set([...(H.ban || []), ...(dark ? DARK_BAN : [])]);
  const w = {};
  for (const [part, list] of Object.entries(H.pools || {})) {
    const mine = list.filter((t) => ok(t) && !ban.has(t));
    for (const t of mine) w[t] = 0.35;
    const rest = (deck[part] || []).filter((t) => !mine.includes(t) && !ban.has(t));
    d[part] = [...mine, ...rest];
    if (!d[part].length) d[part] = ["rise"];
  }
  d.ban = ban;
  d.w = w;
  d.fonts = [...(H.fonts || deck.fonts)];
  d.ease = dark ? ["expo", "smooth"] : [...(H.ease || deck.ease)];
  d.amp = r2(clamp(deck.amp * (H.amp ?? 1) * (dark ? 0.9 : bright ? 1.08 : 1), 0.6, 1.35));
  Object.assign(hand, {
    lead: H.lead || [1, 0], part: H.part || {}, punch: H.punch || "", held: H.held || "", keyFont: H.keyFont || "",
    track: H.track || "", slant: H.slant || "", upper: H.upper || [],
  });
  // dunkel: weichere, etwas längere Landungen (nie über den geprüften Vorlauf hinaus – lyricstyle.js begrenzt)
  if (dark) hand.lead = [Math.max(hand.lead[0], 0.9), Math.max(hand.lead[1], 150)];
  return d;
}
// Anzeige-Schrift, die ein Teil von der Handschrift aus trägt (f: Merkmale der Zeile aus lyricstyle.js)
export function handRole(hand, f) {
  const P = hand?.part;
  if (!P || !f) return "";
  if (f.rap && P.rap) return P.rap;
  if (f.ballad && P.ballad) return P.ballad;
  return P[f.kind] || "";
}

/* ---- Späte Handschrift: das Genre steht oft erst einen Moment nach dem Songbeginn fest (und lässt sich je Künstler
   korrigieren). Zeilen, die schon im Bild spielen (die aktive und die vorbereitete nächste), werden nie mitten in
   der Zeile umgesetzt: gemalt wird ab der nächsten Zeile – oder, wenn in den drei Zeilen danach ein neuer Teil
   beginnt, erst ab dort (der Wechsel fällt mit dem Wechsel im Song zusammen).
   active: aktive Zeile (−1/−2: noch keine), pnext: vorbereitete Zeile (−1: keine), sets[i]: Satz der Zeile i
   (Klasse des Teils, z. B. „is-p-chorus“). → erste Zeile, die neu gemalt werden darf */
export function applyFrom(active, pnext, sets) {
  const n = sets?.length || 0;
  const first = Math.max(active, pnext, -1) + 1;
  if (first <= 0) return 0;
  for (let k = first; k <= Math.min(n - 1, first + 3); k++) if (sets[k] && sets[k - 1] && sets[k] !== sets[k - 1]) return k;
  return Math.min(first, n);
}
