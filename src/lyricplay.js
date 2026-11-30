/* ---------------------------------------------------------------- 1.35 Verspielter Stil: Reime, Echos, Ad-libs, Atem */
// Reine Rechnung (kein DOM) für vier kleine Zutaten des verspielten Stils (lyricstyle.js ruft sie einmal je Song):
// · rhymeKey/rhymeGroups: Zeilenenden, die sich reimen, tragen innerhalb einer Strophe bzw. eines Refrains dieselbe
//   Akzentfarbe – grobe Lautregeln je Sprache (en/de/es/fr), vom betonten Vokal bis zum Wortende. Füllwörter
//   („yeah“, „oh“) zählen nicht, dasselbe Wort zweimal ist kein Reim.
// · echoSteps: direkt wiederholte Lautwörter („baby baby baby“, „no no no“, „la la la“) klingen als Echo aus.
// · trailingAdlibs: typische Zurufe am Zeilenende („yeah“, „skrrt“, „uh“) ohne Klammern sind eine zweite Stimme.
// · breaths: ein Wort, nach dem lange nichts kommt, wird gehalten – es atmet, bis das nächste einsetzt.
// Getestet in tests/unit/lyricplay.test.js.

const bare = (s) => String(s || "").normalize("NFC").toLocaleLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{M}\p{N}']+/gu, "").replace(/^'+|'+$/g, "");

// Füllwörter und Zurufe: tragen nie den Reim
const FILL = new Set(
  ("yeah yeh yea ya yah yuh oh ooh oooh ohh uh uhh huh ah ahh ay ayy aye ayo hey woah whoa wo woo yo mm mmm hmm na nah la " +
    "skrrt skrt skrr brr brrr grr grrah ugh eh ha haha yee yessir okay ok let's baby").split(" "),
);
// Zurufe, die am Zeilenende als zweite Stimme stehen dürfen (ohne „baby“: das ist meist Text)
const ADLIB = new Set(("yeah yeh yuh oh ooh uh uhh huh ah ay ayy aye ayo hey woah whoa woo yo skrrt skrt skrr brr brrr grr grrah ugh eh ha haha yee yessir").split(" "));
// Lautwörter, die als Echo ausklingen statt sich zu steigern
const ECHO = new Set(("baby babe la na nah no oh ooh ah yeah yeh hey ay ayy da doo dum di do bye go woah whoa uh mm").split(" "));

/* ---- Sprache des Songs: grob aus Zeichen und häufigen Wörtern (en, de, es, fr) */
const HINT = {
  de: /\b(ich|und|nicht|du|dich|mich|mein|dein|ist|sie|wir|auf|kein|nur|noch|wenn|wie|das|der|die)\b/gu,
  es: /\b(que|el|mi|yo|tu|te|me|de|la|los|las|y|corazón|amor|quiero|pero|por|para|como|una)\b/gu,
  fr: /\b(je|tu|le|les|des|moi|toi|pas|est|c'est|j'ai|mon|ton|ma|et|une|dans|pour|qui|nous)\b/gu,
  en: /\b(i|you|the|and|my|me|is|it|to|in|on|we|your|love|i'm|don't|can't|baby|all)\b/gu,
};
export function langOf(texts) {
  const s = (texts || []).join("\n").toLocaleLowerCase().replace(/[’`]/g, "'");
  const score = { en: 0, de: 0, es: 0, fr: 0 };
  for (const k in HINT) score[k] = (s.match(HINT[k]) || []).length;
  score.de += 4 * (s.match(/[äöüß]/g) || []).length;
  score.es += 4 * (s.match(/[ñ¿¡]/g) || []).length;
  score.fr += 4 * (s.match(/[çœ]|[eè]re\b|eau/g) || []).length;
  let best = "en";
  for (const k in score) if (score[k] > score[best]) best = k;
  return best;
}

/* ---- Reimschlüssel: vom betonten Vokal bis zum Ende, nach groben Lautregeln */
// Großbuchstaben und Sonderzeichen stehen für Laute (A = „ei“ wie in „day“, Y = „ai“ wie in „night“ …)
const VOW = /[aeiouyäöüáéíóúàèìòùâêîôûœæAEIOUYÃÕĨŒÖ]/u;
const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
function groups(w) {
  // Vokalgruppen: [Anfang, Ende) je Gruppe
  const out = [];
  const ch = [...w];
  for (let i = 0; i < ch.length; ) {
    if (!VOW.test(ch[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < ch.length && VOW.test(ch[j])) j++;
    out.push([i, j]);
    i = j;
  }
  return { ch, out };
}
const tail = (ch, i) => ch.slice(i).join("");

// Wörter, die sich anders sprechen, als sie geschrieben sind (die häufigsten in Liedern)
const EN_IRR = { heart: "hart", eyes: "Yz", sometimes: "somtYmz", one: "wun", done: "dun", gone: "gon", come: "cum", some: "sum", love: "luv", above: "abuv", what: "wut", says: "sez", said: "sed", again: "agen", friend: "frend", eye: "Y", bye: "bY", lies: "lYz", tonight: "tonYt" };
function enKey(w0) {
  let w = (EN_IRR[w0] || w0).replace(/'/g, "").replace(/in$/, w0.length > 4 && /[^aeiou]in$/.test(w0) ? "ing" : "in");
  // -ey mehrsilbig ist unbetont (money, honey) – einsilbig ein „ei“ (they, hey)
  if (groups(w).out.length >= 2) w = w.replace(/([^aeiou])ey$/, "$1y");
  // einsilbig auf -y/-ie/-igh: langes „ai“ (my, sky, high, lie)
  w = w.replace(/igh/g, "Y").replace(/^([^aeiou]*)(?:y|ie)$/, "$1Y");
  // langes i, a, o, u mit stummem e (time, name, home, true), Doppellaute
  w = w.replace(/[iy]([^aeiouy])e(s|d)?$/, "Y$1$2").replace(/a([^aeiouy])e(s|d)?$/, "A$1$2").replace(/o([^aeiouy])e(s|d)?$/, "O$1$2").replace(/u([^aeiouy])e(s|d)?$/, "U$1$2");
  w = w.replace(/ay|ai|ey$|eigh/g, "A").replace(/ee|ea|ie(?=[^aeiou]|$)/g, "E").replace(/oa|ow$/g, "O").replace(/oo|ue$|ew|you$/g, "U").replace(/ou(?=gh?t)/g, "O");
  // einsilbig auf -e: langes e (me, be, she)
  w = w.replace(/^([^aeiouAEIOUY]*)e$/, "$1E").replace(/^([^aeiouAEIOUY]*)o$/, "$1O");
  // stummes e am Ende (nach einem Mitlaut, nicht allein)
  if (/[^aeiouAEIOUY]e$/.test(w) && groups(w).out.length >= 2) w = w.slice(0, -1);
  const { ch, out } = groups(w);
  if (!out.length) return "";
  let g = out.length - 1;
  // schwache Endungen (baby, lover, singing): betont ist die Silbe davor
  if (out.length >= 2 && /(?:[^aeiou]y|er|ing|in)$/.test(w)) g--;
  return tail(ch, out[g][0]).replace(/y$/, "i").replace(/ck/g, "k");
}
function deKey(w0) {
  let w = w0.replace(/'/g, "").replace(/ä/g, "e").replace(/äu|eu/g, "Ö").replace(/ie/g, "I").replace(/ei|ai/g, "Y").replace(/ph/g, "f").replace(/ck/g, "k").replace(/tz/g, "z").replace(/dt$/, "t").replace(/th/g, "t");
  // Auslautverhärtung
  w = w.replace(/b$/, "p").replace(/d$/, "t").replace(/g$/, "k").replace(/([^aeiouyäöüAEIOUYÖ])\1/g, "$1");
  const { ch, out } = groups(w);
  if (!out.length) return "";
  let g = out.length - 1;
  // Schwa-Endungen (Liebe, sagen, Feuer, Himmel): betont ist die Silbe davor
  if (out.length >= 2 && /e(?:n|r|l|m|s|t)?$/.test(w) && tail(ch, out[g][0]).startsWith("e")) g--;
  return tail(ch, out[g][0]);
}
function esKey(w0) {
  const w = w0.replace(/'/g, "").replace(/qu/g, "k").replace(/gu(?=[ei])/g, "g").replace(/y$/, "i");
  const { ch, out } = groups(w);
  if (!out.length) return "";
  // Betonung: geschriebener Akzent, sonst auf -Vokal/-n/-s die vorletzte Silbe, sonst die letzte
  let at = -1;
  for (let i = ch.length - 1; i >= 0 && at < 0; i--) if (/[áéíóú]/.test(ch[i])) at = i;
  if (at < 0) {
    const g = out.length >= 2 && /[aeiouns]$/.test(w) ? out.length - 2 : out.length - 1;
    const [a, b] = out[g];
    // im Doppellaut trägt der starke Vokal (a, e, o) die Betonung: „fuego“ → „ego“
    at = a;
    for (let i = a; i < b; i++)
      if (/[aeo]/.test(ch[i])) {
        at = i;
        break;
      }
    if (at === a && b - a > 1 && !/[aeo]/.test(ch[a])) at = b - 1;
  }
  return strip(tail(ch, at));
}
function frKey(w0) {
  let w = w0.replace(/^[a-z]'/, "").replace(/'/g, "");
  w = w.replace(/eaux?$|aux?$/, "O").replace(/eau|au/g, "O").replace(/oeu|eu|œu/g, "Œ").replace(/ou/g, "U").replace(/oi/g, "wa").replace(/(?:ain|ein)(?=[^aeiouy]|$)/g, "Ĩ").replace(/ai|ei/g, "E").replace(/[éèê]/g, "E").replace(/ç/g, "s");
  w = w.replace(/(?:er|ez|et)$/, "E");
  // Nasale (vor Mitlaut oder am Ende)
  w = w.replace(/(?:ain|ein|Ein)(?=[^aeiouyAEIOUŒ]|$)/g, "Ĩ").replace(/(?:an|am|en|em)(?=[^aeiouyAEIOUŒ]|$)/g, "Ã").replace(/(?:on|om)(?=[^aeiouyAEIOUŒ]|$)/g, "Õ").replace(/(?:in|im|ain|ein|Ein)(?=[^aeiouyAEIOUŒ]|$)/g, "Ĩ");
  // stumme Enden: -e/-es/-ent (Verb), danach stumme Mitlaute
  w = w.replace(/([^aeiouyAEIOUŒÃÕĨ])(?:es|e)$/, "$1").replace(/([^aeiouyAEIOUŒÃÕĨ])ent$/, "$1");
  for (let k = 0; k < 2 && /[stxdzp]$/.test(w) && w.length > 2; k++) w = w.slice(0, -1);
  const { ch, out } = groups(w);
  if (!out.length) return "";
  // (der letzte Laut der Gruppe trägt: „nuit“/„lui“, „demain“/„chemin“)
  return tail(ch, out[out.length - 1][1] - 1);
}
const KEY = { en: enKey, de: deKey, es: esKey, fr: frKey };
export function rhymeKey(word, lang = "en") {
  const w = bare(word);
  if ([...w].length < 2 || FILL.has(w) || /\d/.test(w) || !/^[\p{Script=Latin}']+$/u.test(w)) return "";
  return (KEY[lang] || enKey)(w);
}
// letztes Wort einer Zeile, das einen Reim tragen kann (ohne Hintergrund in Klammern, Füllwörter, Zurufe)
export function rhymeWordAt(texts, bg) {
  const T = texts || [];
  for (let k = T.length - 1; k >= 0; k--) {
    if (bg?.[k]) continue;
    const w = bare(T[k]);
    if (!w || FILL.has(w) || ADLIB.has(w)) continue;
    return k;
  }
  return -1;
}
// lines: [{ texts: [Wörter], bg?: [je Wort Hintergrund], set: Satz der Zeile (Strophe/Refrain …), skip?: true }]
// → je Zeile null oder { k: Wortstelle, c: Farbe 0 … 2 }. Ein Block (Strophe, Refrain) endet, wo der Satz wechselt
// oder eine Zeile ohne Text steht; höchstens 16 Zeilen. Gefärbt wird nur, wer einen Reimpartner höchstens vier
// Zeilen entfernt hat (so sieht man den Fluss, nicht jede zufällige Endung); höchstens drei Farben je Block.
export function rhymeGroups(lines, lang = "en") {
  const L = lines || [];
  const out = L.map(() => null);
  const ends = L.map((l) => {
    if (!l || l.skip) return null;
    const k = rhymeWordAt(l.texts, l.bg);
    if (k < 0) return null;
    const key = rhymeKey(l.texts[k], lang);
    return key ? { k, key, w: bare(l.texts[k]) } : null;
  });
  let i = 0;
  while (i < L.length) {
    if (!ends[i] && (!L[i] || L[i].skip || !(L[i].texts || []).length)) {
      i++;
      continue;
    }
    let j = i;
    while (j < L.length && j - i < 16 && L[j] && !L[j].skip && (L[j].texts || []).length && L[j].set === L[i].set) j++;
    if (j === i) j = i + 1;
    const col = new Map();
    for (let a = i; a < j; a++) {
      const e = ends[a];
      if (!e) continue;
      let partner = false;
      for (let b = Math.max(i, a - 4); b < Math.min(j, a + 5) && !partner; b++) if (b !== a && ends[b] && ends[b].key === e.key && ends[b].w !== e.w) partner = true;
      if (!partner) continue;
      if (!col.has(e.key)) {
        if (col.size >= 3) continue;
        col.set(e.key, col.size);
      }
      out[a] = { k: e.k, c: col.get(e.key) };
    }
    i = j;
  }
  return out;
}

/* ---- Echo: dasselbe Lautwort direkt hintereinander → je Wiederholung eine Stufe (1 … 3), sonst 0 */
export function echoSteps(texts) {
  const T = (texts || []).map(bare);
  const out = T.map(() => 0);
  for (let k = 1; k < T.length; k++) if (T[k] && T[k] === T[k - 1] && ECHO.has(T[k])) out[k] = Math.min(3, out[k - 1] + 1);
  return out;
}

/* ---- Zurufe am Zeilenende (ohne Klammern): „Ride all night, skrrt“ → Set der Wortstellen. Nur wenn davor mindestens
   drei andere Wörter stehen (sonst ist der Zuruf die Zeile) und höchstens zwei Zurufe */
export function trailingAdlibs(texts, bg) {
  const T = texts || [];
  const at = new Set();
  for (let k = T.length - 1; k >= 0 && at.size < 2; k--) {
    if (bg?.[k]) continue;
    if (!ADLIB.has(bare(T[k]))) break;
    at.add(k);
  }
  const rest = T.length - at.size - (bg ? bg.filter(Boolean).length : 0);
  return rest >= 3 ? at : new Set();
}

/* ---- Atem: gehaltene Wörter aus den Wortzeiten. Gehalten ist ein Wort, wenn bis zum nächsten Einsatz deutlich mehr
   Zeit bleibt als sonst in der Zeile (mindestens 650 ms und doppelt so viel wie der mittlere Abstand) und es nicht
   schon vorher verstummt (Pause statt Ton). ws: [{ a, b, est? }], nextA: erster Einsatz der nächsten Zeile.
   → je Wort 0 (nicht gehalten) oder die Dauer in ms bis zum nächsten Einsatz (höchstens 4 s) */
export function breaths(ws, nextA) {
  const W = ws || [];
  const gap = W.map((w, k) => {
    const n = k + 1 < W.length ? W[k + 1].a : nextA;
    return Number.isFinite(w.a) && Number.isFinite(n) ? n - w.a : 0;
  });
  const inner = gap.slice(0, -1).filter((g) => g > 0).sort((a, b) => a - b);
  const med = inner.length ? inner[inner.length >> 1] : 400;
  return W.map((w, k) => {
    const g = gap[k];
    if (w.est || !(g > 0)) return 0;
    const sung = w.b > w.a ? w.b - w.a : g;
    const held = Math.min(g, sung + 180);
    return held >= Math.max(650, 2 * med) ? Math.round(Math.min(4000, held)) : 0;
  });
}

/* ---- Hook als Hintergrund: die erste Zeile des Refrains, die sich wiederholt (ohne Klammern, höchstens sechs Wörter) */
const TRIM = new Set("the a an of to and or in on at for with my your our der die das ein eine und von zu mit el la los las de y en le les des et du un une".split(" "));
export function hookText(lines, sets, repeated) {
  const L = lines || [];
  for (let i = 0; i < L.length; i++) {
    if (sets?.[i] !== "is-p-chorus" || !repeated?.[i] || L[i]?.bg) continue;
    const t = String(L[i].text || "").replace(/\([^)]*\)|（[^）]*）/g, " ").replace(/\s+/g, " ").replace(/\s+([,;:.!?])/g, "$1").trim();
    if (!t || t === "♪") continue;
    const w = t.split(" ");
    // (Zurufe am Ende gehören nicht zur Hook)
    while (w.length > 2 && ADLIB.has(bare(w[w.length - 1]))) w.pop();
    if (w.length <= 6) return w.join(" ").replace(/[,;:.]+$/, "");
    // gekürzt: höchstens sechs Wörter, ohne Funktionswort am Ende („We are the champions“, nicht „… of the“)
    const cut = w.slice(0, 6);
    while (cut.length > 2 && TRIM.has(bare(cut[cut.length - 1]))) cut.pop();
    return cut.join(" ").replace(/[,;:.]+$/, "");
  }
  return "";
}
