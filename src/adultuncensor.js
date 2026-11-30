/* ---------------------------------------------------------------- Erwachsenen-Modus: zensierte Wörter auflösen */
// Nur mit Erwachsenen-Modus: im Liedtext schon zensierte Wörter („f**k“, „sh*t“, „motherf***er“) werden in der Anzeige
// wieder ausgeschrieben – aber nur, wenn es sicher ist. Kandidaten kommen ausschließlich aus den Listen Fluch und Sex in
// adultwords.js (Sprachen des Songs plus Englisch) und den eigenen Wörtern dieser Arten; keine dieser Listen enthält
// Beleidigungen von Gruppen (eigene Wörter filtert adultdeny.js), darum kann so etwas nie entstehen. Jedes Maskenzeichen steht für genau einen Buchstaben, sichtbare Buchstaben müssen passen.
// Ersetzt wird nur, wenn genau ein Wort passt – oder genau eines davon im Song unzensiert vorkommt – oder genau eines
// davon im Song schon sicher aufgelöst wurde. Ganz maskiert („****“, „[censored]“, „(bleep)“) bleibt immer stehen.
// Die Länge bleibt gleich (Wortzeiten und Karaoke stimmen weiter); sonst bleibt das Original.
import { adultLangs, adultMaskWords, adultOwnRev } from "./adultwords.js";

const MASK_CH = "*#@$%_!";
const isMask = (ch) => MASK_CH.includes(ch);
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").replace(/ß/g, "ss");
const low = (s) => s.toLocaleLowerCase();
// Schreibweise in der Anzeige für Listenwörter ohne Akzente (die Listen sind gefaltet)
const SPELL = { scheiss: "scheiß", scheisse: "scheiße", cabron: "cabrón", encule: "enculé", batard: "bâtard", stohnen: "stöhnen", verfuhren: "verführen", tesao: "tesão", cono: "coño" };
// Wort mit Masken: Buchstaben und Maskenzeichen; „!“ nur zwischen Buchstaben
const TOKEN = /[\p{L}*#@$%_!]+/gu;

// Kandidaten je Sprache (einmal gebaut; neu, wenn sich die eigenen Wörter ändern)
const CANDS = new Map();
let candsRev = -1;
function candsFor(langs) {
  if (candsRev !== adultOwnRev()) (CANDS.clear(), (candsRev = adultOwnRev()));
  const key = [...langs].sort().join(",");
  let c = CANDS.get(key);
  if (c) return c;
  const seen = new Set();
  c = [];
  for (const { w } of adultMaskWords(langs)) {
    const d = SPELL[w] || w;
    if (seen.has(d)) continue;
    seen.add(d);
    c.push({ d, f: fold(d) });
  }
  CANDS.set(key, c);
  return c;
}

// Stellen mit Masken in einem Text: [{ at, raw }] – ohne Doppelgänger ($100, #tag, @name, 5*, C#, 4*4, *seufz*)
function masks(text) {
  const out = [];
  for (const m of text.matchAll(TOKEN)) {
    let raw = m[0], at = m.index;
    // Satzzeichen „!“ am Rand gehört nicht zum Wort
    while (raw.startsWith("!")) (raw = raw.slice(1)), at++;
    while (raw.endsWith("!")) raw = raw.slice(0, -1);
    if (raw.length < 2) continue;
    let letters = 0, mk = 0;
    for (const ch of raw) isMask(ch) ? mk++ : letters++;
    // ganz maskiert oder ganz ohne Maske: nichts
    if (!letters || !mk) continue;
    const before = text[at - 1] || "", after = text[at + raw.length] || "";
    // Zahlen daneben ($100, 5*, 4*4), Adressen und Pfade
    if (/[\p{N}./\\:]/u.test(before) || /[\p{N}/\\]/u.test(after) || (after === "." && /\p{L}/u.test(text[at + raw.length + 1] || ""))) continue;
    // #tag, @name, C#, *betont*, _kursiv_
    if (/^[#@]/.test(raw) || /^\p{L}#$/u.test(raw) || (isMask(raw[0]) && isMask(raw[raw.length - 1]))) continue;
    // nur ein Buchstabe sichtbar und mehr als drei Masken: zu wenig, um sicher zu sein
    if (letters < 2 && mk > 3) continue;
    out.push({ at, raw, letters });
  }
  return out;
}

// passende Kandidaten (Anzeigeform) für eine Maske
function fits(raw, cands) {
  const r = [...raw], out = [];
  for (const c of cands) {
    const d = [...c.d];
    if (d.length !== r.length || c.d.length !== raw.length) continue;
    let ok = true;
    for (let k = 0; k < r.length && ok; k++) if (!isMask(r[k]) && fold(low(r[k])) !== fold(low(d[k]))) ok = false;
    if (ok) out.push(c);
  }
  return out;
}

// Groß/klein wie im Original: F**K → FUCK, F**k → Fuck, f**k → fuck; ganze Zeile groß → groß
function cased(raw, word, text) {
  const vis = [...raw].filter((ch) => !isMask(ch));
  const up = (ch) => ch !== low(ch);
  const rest = text.replace(raw, "").replace(/[^\p{L}]/gu, "");
  const allUp = (vis.length >= 2 && vis.every(up)) || (rest.length >= 4 && rest === rest.toLocaleUpperCase() && vis.every(up));
  const r = [...raw], w = [...word];
  return r.map((ch, k) => (isMask(ch) ? (allUp ? w[k].toLocaleUpperCase() : w[k]) : ch)).join("");
}

/**
 * Kontext eines Songs: Sprachen, Kandidaten, unzensierte Wörter und sicher aufgelöste Masken.
 * lines: Zeilen ({ text } oder Text), hint: Sprache von Spotify
 */
export function uncensorCtx(lines, hint) {
  const texts = (lines || []).map((l) => String(l?.text ?? l ?? ""));
  const { langs } = adultLangs(texts, hint);
  const cands = candsFor(langs);
  const plain = new Set();
  for (const t of texts) for (const m of t.matchAll(/[\p{L}]+/gu)) plain.add(fold(low(m[0])));
  const ctx = { cands, plain, sure: new Set() };
  // erste Runde: eindeutige Masken merken (für Regel 3)
  for (const t of texts) {
    for (const k of masks(t)) {
      const f = fits(k.raw, cands);
      if (f.length === 1) ctx.sure.add(f[0].f);
    }
  }
  return ctx;
}

// eine Maske entscheiden: Anzeigeform oder null
function decide(raw, ctx) {
  const f = fits(raw, ctx.cands);
  if (f.length === 1) return f[0].d;
  if (f.length < 2) return null;
  const inSong = f.filter((c) => ctx.plain.has(c.f));
  if (inSong.length === 1) return inSong[0].d;
  const sure = f.filter((c) => ctx.sure.has(c.f));
  if (sure.length === 1) return sure[0].d;
  return null;
}

/**
 * Text mit aufgelösten Masken (gleiche Länge) und die Stellen: { text, swaps: [{ at, len, from, to }] }
 */
export function uncensor(text, ctx) {
  const s = String(text ?? "");
  if (!s || !/[*#@$%_!]/.test(s)) return { text: s, swaps: [] };
  const c = ctx || uncensorCtx([s]);
  const swaps = [];
  for (const k of masks(s)) {
    const d = decide(k.raw, c);
    if (!d || d.length !== k.raw.length) continue;
    swaps.push({ at: k.at, len: k.raw.length, from: k.raw, to: cased(k.raw, d, s) });
  }
  if (!swaps.length) return { text: s, swaps };
  let out = "", p = 0;
  for (const w of swaps) (out += s.slice(p, w.at) + w.to), (p = w.at + w.len);
  return { text: out + s.slice(p), swaps };
}

// Anzeige: alle Textknoten unter root (eine Liedtext-Zeile) auflösen. Das Wort-Element merkt sich sein Original
// (data-adxo – adultfx.js findet das gesungene Wort darüber wieder)
export function uncensorDom(root, ctx) {
  if (!root || !ctx || !/[*#@$%_!]/.test(root.textContent)) return 0;
  const tw = root.ownerDocument.createTreeWalker(root, 4);
  const nodes = [];
  for (let n = tw.nextNode(); n; n = tw.nextNode()) if (/[*#@$%_!]/.test(n.data)) nodes.push(n);
  let k = 0;
  for (const n of nodes) {
    const r = uncensor(n.data, ctx);
    if (!r.swaps.length || r.text.length !== n.data.length) continue;
    const p = n.parentElement;
    if (p && !p.dataset.adxo) p.dataset.adxo = p.textContent;
    n.data = r.text;
    k += r.swaps.length;
  }
  return k;
}
