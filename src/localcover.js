import { rgb2hsl, hsl2rgb, contrast } from "./hsl.js";

/* ---------------------------------------------------------------- Lokale Dateien: gezeichnetes Cover */
// Hat eine lokale Datei kein Cover (und findet sich keines), zeichnet Mirage eins. Aus Titel und Künstler wird eine
// Zahl, daraus ein Farbpaar und eines von zwölf Layouts – keine Schablone mit Initialen, sondern Bilder, die wie
// eine Plattenhülle wirken: Typo-Plakat, Bauhaus-Raster, Synthwave-Sonne, Rasterpunkte, Berge, Schallplatte,
// Farbwolken, Strahlenkranz, Laserfächer, Streifen mit Klebeband, Echo-Schrift, Ringe.
// Kennt Mirage die Genre-Familie (text.family: rave, rock, bass, chill, pop), wählt es meist aus den Layouts, die
// dazu passen (ein Pool, kein festes Bild je Genre), und das Tempo (text.bpm) gibt den Rhythmus vor: Zahl der
// Streifen, Strahlen, Rillen. Dieselbe Datei bekommt immer dasselbe Bild.
// Der Plan (coverPlan) ist reine Rechnung ohne DOM – drawCover setzt ihn mit gewöhnlichen Canvas-Befehlen um
// (Unit-Tests zeichnen gegen eine Attrappe). Das Bild trägt zwei klar verschiedene, satte Farbtöne in mittlerer
// Helligkeit: der Farbauszug (color.js) findet darin verlässlich einen Akzent und einen Partner.
// Alles Wichtige liegt in der Mitte: das Bild trägt quadratisch (Cover-Ansicht), rund (Visualizer) und winzig (Listen).

// FNV-1a, 32 Bit
function hashSeed(str) {
  let h = 0x811c9dc5;
  for (const ch of String(str)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
// kleiner Zufallsgenerator mit festem Start (mulberry32): gleiche Zahl → gleiche Folge
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Farbpaare (Grundton, Akzentton): von Hand gewählt, damit jedes Cover nach Absicht aussieht
// (Grundtöne zwischen Orange und Gelbgrün fehlen mit Absicht: dunkel werden sie braun und oliv)
const PAIRS = [[258, 322], [226, 172], [204, 36], [338, 26], [162, 208], [286, 188], [14, 326], [192, 330], [178, 48], [318, 22], [146, 56], [352, 262], [198, 286], [214, 316]];
// Paare, die zur Familie passen (Index in PAIRS) – kommen zusätzlich doppelt in den Topf
const FAMILY_PAIRS = {
  rave: [0, 5, 7, 1], // Violett/Magenta, Neon-Türkis
  rock: [3, 6, 9, 11], // Rot, Karmin
  bass: [0, 5, 8, 2], // Violett, Gold
  chill: [1, 4, 12, 13], // Blau, Petrol, Lavendel
  pop: [3, 10, 7, 9], // Pink, Grün, Koralle
};
// Layouts. TEXT: brauchen einen Namen (ohne Titel und Künstler fällt die Wahl auf ein anderes)
const LAYOUTS = ["poster", "bauhaus", "synth", "halftone", "mountains", "vinyl", "blobs", "burst", "laser", "stripes", "echo", "rings"];
const TEXT = new Set(["poster", "echo", "stripes"]);
// Pool je Familie: aus ihm kommen vier von fünf Bildern, das fünfte aus allen Layouts
const POOLS = {
  rave: ["synth", "laser", "halftone", "blobs", "echo", "rings"],
  rock: ["stripes", "halftone", "poster", "burst", "echo"],
  bass: ["echo", "poster", "vinyl", "laser", "halftone"],
  chill: ["mountains", "blobs", "vinyl", "rings", "synth"],
  pop: ["bauhaus", "burst", "blobs", "poster", "vinyl", "rings"],
};
// alter Name (Diagnose, Tests)
const MOTIFS = LAYOUTS;
const MONO = "ui-monospace, 'Cascadia Mono', Consolas, monospace";
const hueGap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Initialen: Künstler (sonst Titel), höchstens zwei Zeichen; ohne Buchstaben oder Ziffern (nur Emoji) keine
function initialsOf(artist, title) {
  const src = String(artist || title || "");
  const words = src.split(/[\s\-_/.,:;&+]+/u).map((w) => Array.from(w).filter((c) => /[\p{L}\p{N}]/u.test(c))).filter((w) => w.length);
  if (!words.length) return "";
  // Schriften ohne Wortabstände (Chinesisch, Japanisch, Koreanisch …): ein Zeichen füllt das Feld schon
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(words[0][0])) return words[0][0];
  const skip = /^(the|der|die|das|el|la|le|les|los|a|an|dj|mc)$/i;
  const main = words.length > 1 ? words.filter((w) => !skip.test(w.join(""))) : words;
  const pick = main.length ? main : words;
  return (pick[0][0] + (pick[1]?.[0] || "")).toLocaleUpperCase();
}
const clip = (s, n) => {
  const a = Array.from(String(s || "").trim());
  return a.length > n ? a.slice(0, n - 1).join("").trimEnd() + "…" : a.join("");
};
// hat der Text Buchstaben oder Ziffern (sonst: nur Emoji/Zeichen – taugt nicht als großes Schriftbild)
const wordy = (s) => /[\p{L}\p{N}]/u.test(String(s || ""));
// Wörter auf höchstens n Zeilen verteilen, möglichst gleich lang (Plakat)
function splitLines(s, n) {
  const words = String(s).split(/\s+/).filter(Boolean);
  if (words.length <= 1 || n <= 1) return [words.join(" ")];
  const total = words.join(" ").length, k = Math.min(n, words.length), out = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    cur.push(words[i]);
    const left = words.length - i - 1, slots = k - out.length - 1;
    if (slots > 0 && (cur.join(" ").length >= total / k || left === slots)) {
      out.push(cur.join(" "));
      cur = [];
    }
  }
  if (cur.length) out.push(cur.join(" "));
  return out;
}

// Farben aus Schema, Familie und Zahl (wie bisher; die Familie bevorzugt passende Paare)
function paint(rnd, scheme, family) {
  const sc = scheme?.[0] ? rgb2hsl(scheme[0]) : [258, 0.7, 0.6];
  // „Geschmack“ des Schemas: das Farbpaar, dessen Grundton dem Akzent des Schemas am nächsten liegt, kommt doppelt
  // so oft dran, und die Sättigung folgt dem Schema (ein blasses Schema bekommt keine Neonbilder)
  const near = PAIRS.reduce((b, p, i) => (hueGap(p[0], sc[0]) < hueGap(PAIRS[b][0], sc[0]) ? i : b), 0);
  const fam = FAMILY_PAIRS[family] || [];
  const pool = [...PAIRS.keys(), near, ...fam, ...fam];
  const [h1, h2] = PAIRS[pool[Math.floor(rnd() * pool.length)]];
  const sat = Math.max(0.78, Math.min(1.08, 0.72 + sc[1] * 0.4));
  const jit = (rnd() - 0.5) * 14;
  const H1 = (h1 + jit + 360) % 360, H2 = (h2 + jit * 0.5 + 360) % 360;
  // der hellere Teil des Verlaufs dreht vom Akzent WEG: so wächst der Farbabstand, statt zu schrumpfen
  const HM = (H1 + (((H2 - H1 + 540) % 360) - 180 > 0 ? -16 : 16) + 360) % 360;
  const colors = {
    deep: hsl2rgb([H1, 0.62 * sat, 0.2]),
    mid: hsl2rgb([HM, 0.66 * sat, 0.4]),
    accent: hsl2rgb([H2, Math.min(0.92, 0.8 * sat), 0.6]),
    ink: hsl2rgb([H2, 0.45, 0.94]),
  };
  // Grün und Türkis leuchten bei gleicher Helligkeit stärker: den Verlauf abdunkeln, bis die helle Schrift darauf trägt
  for (let l = 0.37; contrast(colors.ink, colors.mid) < 3.3 && l >= 0.27; l -= 0.03) colors.mid = hsl2rgb([HM, 0.66 * sat, l]);
  // Blau und Violett sind bei gleicher Helligkeit dunkler als Gelb: den Akzent anheben, bis er sich klar vom Grund löst
  for (let l = 0.63; contrast(colors.accent, colors.deep) < 3.4 && l <= 0.78; l += 0.03) colors.accent = hsl2rgb([H2, Math.min(0.92, 0.8 * sat), l]);
  // Lichtfleck: bei weit entfernten Farbtönen in der Grundfarbe (heller) – Akzent über Gegenfarbe mischte sich zu Grau
  colors.glow = hueGap(H1, H2) < 90 ? colors.accent : hsl2rgb([HM, 0.7 * sat, 0.56]);
  // sehr dunkel (Schallplatte, Nachthimmel), im Ton des Grunds
  colors.night = hsl2rgb([H1, 0.5 * sat, 0.09]);
  return colors;
}

// Verläufe als Füllung: { g: "lin", x0, y0, x1, y1, stops } oder { g: "rad", x, y, r, stops }, stops: [[o, Farbe, Deckkraft]]
const lin = (x0, y0, x1, y1, stops) => ({ g: "lin", x0: r3(x0), y0: r3(y0), x1: r3(x1), y1: r3(y1), stops });
const rad = (x, y, r, stops) => ({ g: "rad", x: r3(x), y: r3(y), r: r3(r), stops });

// Die Layouts: jedes legt Hintergrund (bg), Formen (add) und Schrift (txt) an. Maße 0..1 der Kantenlänge.
// k: { rnd, add, txt, bg, title, artist, initials, beat } – beat: Rhythmuszahl aus dem Tempo (oder dem Zufall)
const caption = (k, y = 0.085) => {
  if (k.title) k.txt({ s: k.title.toLocaleUpperCase(), x: 0.5, y, size: 0.034, w: 700, max: 0.6, base: "top", ink: "ink", a: 0.92, track: 0.12 });
  if (k.artist) k.txt({ s: k.artist, x: 0.5, y: y + 0.05, size: 0.029, w: 500, max: 0.62, base: "top", ink: "ink", a: 0.62 });
  if (k.title || k.artist) k.add({ t: "rect", x: 0.47, y: y - 0.029, w: 0.06, h: 0.005, fill: "ink", a: 0.85 });
};
const BUILD = {
  // Typo-Plakat: der Titel ist das Bild – groß, linksbündig, gestapelt; ein Akzentkreis unten rechts
  poster(k) {
    k.bg("flat");
    k.add({ t: "circle", x: 0.8 + k.rnd() * 0.06, y: 0.86, r: 0.3, fill: "accent", a: 0.95 });
    k.add({ t: "circle", x: 0.8, y: 0.86, r: 0.3, stroke: "ink", w: 0.004, a: 0.4 });
    const big = k.title || k.artist;
    const lines = splitLines(clip(big, 42).toLocaleUpperCase(), 3);
    const size = lines.length === 1 ? 0.15 : lines.length === 2 ? 0.13 : 0.112;
    const top = 0.2;
    k.add({ t: "rect", x: 0.12, y: top - 0.06, w: 0.12, h: 0.016, fill: "accent", a: 1 });
    lines.forEach((s, i) => k.txt({ s, x: 0.12, y: top + (i + 1) * size * 0.98, size, w: 900, max: 0.76, align: "left", ink: i === lines.length - 1 && lines.length > 1 ? "accent" : "ink", a: 1, track: -0.02 }));
    if (k.artist && k.title) k.txt({ s: clip(k.artist, 34).toLocaleUpperCase(), x: 0.12, y: top + lines.length * size * 0.98 + 0.07, size: 0.03, w: 600, max: 0.5, align: "left", ink: "ink", a: 0.7, font: "mono", track: 0.08 });
  },
  // Bauhaus: 3 × 3 Felder mit Viertel- und Halbkreisen, Quadraten und Dreiecken; Beschriftung unten
  bauhaus(k) {
    k.bg("flat");
    const n = 3, c = 0.22, g = 0.02, x0 = 0.5 - (n * c + (n - 1) * g) / 2, y0 = 0.1;
    const fills = ["accent", "mid", "ink", "accent", "mid"];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = x0 + i * (c + g), y = y0 + j * (c + g), f = fills[Math.floor(k.rnd() * fills.length)], a = f === "ink" ? 0.92 : 1, kind = Math.floor(k.rnd() * 6);
        if (kind === 0) {
          // Viertelkreis aus einer Ecke
          const q = Math.floor(k.rnd() * 4), ox = q & 1 ? x + c : x, oy = q & 2 ? y + c : y, a0 = [0, 90, 270, 180][q];
          const pts = [[ox, oy]];
          for (let s = 0; s <= 12; s++) {
            const t = ((a0 + (s / 12) * 90) * Math.PI) / 180;
            pts.push([ox + Math.cos(t) * c, oy + Math.sin(t) * c]);
          }
          k.add({ t: "poly", pts: pts.map(([px, py]) => [r3(px), r3(py)]), fill: f, a });
        } else if (kind === 1) k.add({ t: "circle", x: x + c / 2, y: y + c / 2, r: c / 2, fill: f, a });
        else if (kind === 2) {
          // Halbkreis auf der Unterkante
          const pts = [];
          for (let s = 0; s <= 16; s++) {
            const t = Math.PI + (s / 16) * Math.PI;
            pts.push([r3(x + c / 2 + Math.cos(t) * (c / 2)), r3(y + c + Math.sin(t) * (c / 2))]);
          }
          k.add({ t: "poly", pts, fill: f, a });
        } else if (kind === 3) k.add({ t: "rect", x, y, w: c, h: c, fill: f, a });
        else if (kind === 4) k.add({ t: "poly", pts: [[x, y + c], [x + c / 2, y], [x + c, y + c]].map(([px, py]) => [r3(px), r3(py)]), fill: f, a });
        else k.add({ t: "circle", x: x + c / 2, y: y + c / 2, r: c / 2 - 0.02, stroke: f, w: 0.022, a });
      }
    if (k.title) k.txt({ s: k.title.toLocaleUpperCase(), x: 0.5, y: 0.885, size: 0.05, w: 800, max: 0.7, ink: "ink", a: 0.96, track: 0.04, wrap: true });
    if (k.artist) k.txt({ s: k.artist, x: 0.5, y: 0.94, size: 0.03, w: 500, max: 0.6, ink: "ink", a: 0.62 });
  },
  // Synthwave: Sonne mit Schlitzen über dem Horizont, Gitterboden in Fluchtperspektive
  synth(k) {
    k.bg("sky");
    const hz = 0.64, cy = 0.46, R = 0.22;
    k.add({ t: "circle", x: 0.5, y: cy, r: R + 0.06, fill: rad(0.5, cy, R + 0.06, [[0.6, "accent", 0.35], [1, "accent", 0]]), a: 1 });
    k.add({ t: "circle", x: 0.5, y: cy, r: R, fill: lin(0, cy - R, 0, cy + R, [[0, "ink", 1], [0.55, "accent", 1], [1, "accent", 1]]), a: 1 });
    const n = clamp(k.beat, 4, 8);
    for (let i = 0; i < n; i++) {
      const y = cy + 0.01 + (i / n) * (hz - cy), h = 0.006 + (i / n) * 0.02;
      k.add({ t: "rect", x: 0.5 - R - 0.01, y, w: 2 * R + 0.02, h, fill: "deep", a: 1 });
    }
    k.add({ t: "rect", x: 0, y: hz, w: 1, h: 1 - hz, fill: lin(0, hz, 0, 1, [[0, "night", 1], [1, "deep", 1]]), a: 1 });
    for (let i = 1; i <= 7; i++) {
      const y = hz + (1 - hz) * (i / 7) ** 1.8;
      k.add({ t: "line", x1: 0, y1: y, x2: 1, y2: y, stroke: "accent", w: 0.0035, a: 0.75 });
    }
    for (let i = -6; i <= 6; i++) k.add({ t: "line", x1: 0.5 + i * 0.03, y1: hz, x2: 0.5 + i * 0.19, y2: 1, stroke: "accent", w: 0.0035, a: 0.75 });
    k.add({ t: "line", x1: 0, y1: hz, x2: 1, y2: hz, stroke: "ink", w: 0.004, a: 0.9 });
    caption(k);
  },
  // Rasterpunkte: Punkte wachsen zu einem hellen Zentrum, zweite Lage leicht versetzt (Fehldruck); Initialen als Kontur
  halftone(k) {
    k.bg("flat");
    const n = 15, step = 1 / n, fx = 0.3 + k.rnd() * 0.4, fy = 0.3 + k.rnd() * 0.3, R = 0.62;
    for (const [dx, dy, f, a] of [[0.012, 0.01, "mid", 0.9], [0, 0, "accent", 1]])
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5) * step, y = (j + 0.5) * step, d = Math.hypot(x - fx, y - fy) / R, r = step * 0.5 * clamp(1 - d, 0, 1);
          if (r > 0.004) k.add({ t: "circle", x: x + dx, y: y + dy, r, fill: f, a });
        }
    if (k.initials) k.txt({ s: k.initials, x: 0.5, y: 0.62, size: 0.36, w: 900, max: 0.7, stroke: 0.008, ink: "ink", a: 0.95 });
    if (k.title) k.txt({ s: k.title.toLocaleUpperCase(), x: 0.5, y: 0.86, size: 0.046, w: 800, max: 0.72, ink: "ink", a: 0.96, track: 0.06, shadow: true });
    if (k.artist) k.txt({ s: k.artist, x: 0.5, y: 0.915, size: 0.03, w: 500, max: 0.6, ink: "ink", a: 0.75, shadow: true });
  },
  // Landschaft: Mond mit Hof, vier Bergketten vom Dunst zum Vordergrund
  mountains(k) {
    k.bg("sky");
    const mx = 0.3 + k.rnd() * 0.4, my = 0.3;
    k.add({ t: "circle", x: mx, y: my, r: 0.2, fill: rad(mx, my, 0.2, [[0, "accent", 0.45], [1, "accent", 0]]), a: 1 });
    k.add({ t: "circle", x: mx, y: my, r: 0.085, fill: "ink", a: 0.95 });
    const layers = [["mid", 0.5, 0.46], ["glow", 0.55, 0.56], ["deep", 0.85, 0.66], ["night", 1, 0.76]];
    layers.forEach(([f, a, base], l) => {
      const p1 = k.rnd() * 6.28, p2 = k.rnd() * 6.28, f1 = 5 + l * 2 + k.rnd() * 3, f2 = 11 + l * 3, amp = 0.12 - l * 0.02, pts = [[0, 1]];
      for (let i = 0; i <= 24; i++) {
        const x = i / 24;
        pts.push([r3(x), r3(base - amp * (Math.abs(Math.sin(p1 + x * f1)) * 0.7 + Math.sin(p2 + x * f2) * 0.25))]);
      }
      pts.push([1, 1]);
      k.add({ t: "poly", pts, fill: f, a });
    });
    caption(k, 0.83);
  },
  // Schallplatte: Hülle links, Platte mit Rillen und Glanz, Etikett mit Titel
  vinyl(k) {
    k.bg("lin");
    k.add({ t: "rect", x: 0.08, y: 0.17, w: 0.6, h: 0.66, fill: "accent", a: 0.95 });
    k.add({ t: "poly", pts: [[0.12, 0.21], [0.64, 0.21], [0.64, 0.79], [0.12, 0.79]], stroke: "deep", w: 0.006, a: 0.35 });
    const cx = 0.6, cy = 0.5, R = 0.33;
    k.add({ t: "circle", x: cx, y: cy, r: R, fill: "night", a: 1 });
    const n = clamp(k.beat + 4, 7, 13);
    for (let i = 0; i < n; i++) k.add({ t: "circle", x: cx, y: cy, r: R * (0.48 + (0.5 * i) / n), stroke: "ink", w: 0.002, a: 0.06 + (i % 3) * 0.03 });
    k.add({ t: "arc", x: cx, y: cy, r: R * 0.78, from: 200, to: 245, stroke: "ink", w: R * 0.36, a: 0.07 });
    k.add({ t: "arc", x: cx, y: cy, r: R * 0.78, from: 20, to: 65, stroke: "ink", w: R * 0.36, a: 0.05 });
    k.add({ t: "circle", x: cx, y: cy, r: R * 0.36, fill: "accent", a: 1 });
    k.add({ t: "circle", x: cx, y: cy, r: R * 0.3, stroke: "deep", w: 0.003, a: 0.5 });
    k.add({ t: "circle", x: cx, y: cy, r: 0.012, fill: "night", a: 1 });
    const lab = k.initials || "";
    if (lab) k.txt({ s: lab, x: cx, y: cy - 0.03, size: 0.05, w: 900, max: R * 0.5, ink: "deep", a: 0.95 });
    if (k.title) k.txt({ s: k.title.toLocaleUpperCase(), x: cx, y: cy + 0.06, size: 0.018, w: 700, max: R * 0.55, ink: "deep", a: 0.85, track: 0.08 });
    if (k.artist) k.txt({ s: k.artist, x: 0.08, y: 0.9, size: 0.032, w: 600, max: 0.84, align: "left", ink: "ink", a: 0.8 });
  },
  // Farbwolken: weiche Flecken aus Akzent, Licht und Grund, darüber der Titel leicht und klein geschrieben
  blobs(k) {
    k.bg("mesh");
    const spots = [["accent", 0.95], ["glow", 0.8], ["deep", 0.9], ["accent", 0.7], ["ink", 0.25]];
    for (const [f, a] of spots) {
      const x = 0.1 + k.rnd() * 0.8, y = 0.1 + k.rnd() * 0.8, r = 0.3 + k.rnd() * 0.3;
      k.add({ t: "rect", x: 0, y: 0, w: 1, h: 1, fill: rad(x, y, r, [[0, f, a], [1, f, 0]]), a: 1 });
    }
    const s = k.title || k.artist;
    if (s) k.txt({ s: s.toLocaleLowerCase(), x: 0.5, y: 0.53, size: 0.1, w: 300, max: 0.8, ink: "ink", a: 0.98, track: -0.02, shadow: true, wrap: true });
    if (k.title && k.artist) k.txt({ s: k.artist.toLocaleUpperCase(), x: 0.5, y: 0.64, size: 0.026, w: 600, max: 0.6, base: "top", ink: "ink", a: 0.8, track: 0.18, shadow: true });
    if (!s && k.initials) k.txt({ s: k.initials, x: 0.5, y: 0.58, size: 0.2, w: 300, max: 0.6, ink: "ink", a: 0.95, shadow: true });
  },
  // Strahlenkranz: Keile um eine Scheibe, darin die Initialen
  burst(k) {
    k.bg("flat");
    const cx = 0.5, cy = 0.44, n = clamp(k.beat * 2, 10, 22), rot = k.rnd() * Math.PI;
    for (let i = 0; i < n; i += 2) {
      const a0 = rot + (i / n) * Math.PI * 2, a1 = rot + ((i + 1) / n) * Math.PI * 2;
      k.add({ t: "poly", pts: [[cx, cy], [cx + Math.cos(a0) * 0.8, cy + Math.sin(a0) * 0.8], [cx + Math.cos(a1) * 0.8, cy + Math.sin(a1) * 0.8]].map(([px, py]) => [r3(px), r3(py)]), fill: "mid", a: 1 });
    }
    k.add({ t: "circle", x: cx, y: cy, r: 0.25, fill: "accent", a: 1 });
    k.add({ t: "circle", x: cx, y: cy, r: 0.2, fill: "deep", a: 1 });
    k.add({ t: "circle", x: cx, y: cy, r: 0.225, stroke: "ink", w: 0.004, a: 0.8 });
    if (k.initials) k.txt({ s: k.initials, x: cx, y: cy, size: 0.15, w: 900, max: 0.3, base: "middle", ink: "ink", a: 0.97 });
    if (k.title) k.txt({ s: k.title.toLocaleUpperCase(), x: 0.5, y: 0.81, size: 0.05, w: 900, max: 0.76, ink: "ink", a: 0.98, track: 0.02, shadow: true, wrap: true });
    if (k.artist) k.txt({ s: k.artist, x: 0.5, y: 0.92, size: 0.03, w: 500, max: 0.6, ink: "ink", a: 0.78, shadow: true });
  },
  // Laserfächer: dünne Strahlen von unten, Glühen am Horizont, Titel gesperrt in Maschinenschrift
  laser(k) {
    k.bg("night");
    k.add({ t: "rect", x: 0, y: 0, w: 1, h: 1, fill: rad(0.5, 1.02, 0.75, [[0, "accent", 0.7], [1, "accent", 0]]), a: 1 });
    const n = clamp(k.beat * 2 + 4, 12, 22), spread = 70 + k.rnd() * 15;
    for (let i = 0; i < n; i++) {
      const t = ((-spread + (2 * spread * i) / (n - 1) - 90) * Math.PI) / 180;
      k.add({ t: "line", x1: 0.5, y1: 1, x2: r3(0.5 + Math.cos(t) * 1.2), y2: r3(1 + Math.sin(t) * 1.2), stroke: i % 3 ? "accent" : "ink", w: i % 3 ? 0.003 : 0.0045, a: i % 3 ? 0.7 : 0.85, op: "lighter" });
    }
    k.add({ t: "rect", x: 0, y: 0.82, w: 1, h: 0.18, fill: lin(0, 0.82, 0, 1, [[0, "night", 0], [1, "night", 0.9]]), a: 1 });
    const s = k.title || k.artist;
    if (s) k.txt({ s: s.toLocaleUpperCase(), x: 0.5, y: 0.33, size: 0.075, w: 700, max: 0.8, ink: "ink", a: 1, font: "mono", track: 0.16, shadow: true, wrap: true });
    if (k.title && k.artist) k.txt({ s: k.artist.toLocaleUpperCase(), x: 0.5, y: 0.43, size: 0.026, w: 500, max: 0.6, base: "top", ink: "accent", a: 0.95, font: "mono", track: 0.3 });
    if (!s && k.initials) k.txt({ s: k.initials, x: 0.5, y: 0.4, size: 0.18, w: 700, max: 0.6, ink: "ink", a: 1, font: "mono" });
  },
  // Streifen und Klebeband: schräge Bahnen, quer darüber ein gerissener heller Streifen mit dem Titel in Schablonenschrift
  stripes(k) {
    k.bg("flat");
    const n = clamp(k.beat + 3, 6, 11), w = 1.6 / (n * 2), sk = 0.35;
    for (let i = 0; i < n; i++) {
      const x = -0.3 + i * w * 2;
      k.add({ t: "poly", pts: [[x, 0], [x + w, 0], [x + w + sk, 1], [x + sk, 1]].map(([px, py]) => [r3(px), r3(py)]), fill: i % 2 ? "mid" : "accent", a: 1 });
    }
    const top = 0.52, bot = 0.76, pts = [];
    for (let i = 0; i <= 20; i++) pts.push([r3(-0.02 + i * 0.052), r3(top + (k.rnd() - 0.5) * 0.025 - i * 0.004)]);
    for (let i = 20; i >= 0; i--) pts.push([r3(-0.02 + i * 0.052), r3(bot + (k.rnd() - 0.5) * 0.025 - i * 0.004)]);
    k.add({ t: "poly", pts, fill: "ink", a: 0.97 });
    const s = k.title || k.artist;
    k.txt({ s: s.toLocaleUpperCase(), x: 0.5, y: 0.665, size: 0.1, w: 900, max: 0.84, ink: "night", a: 1, track: -0.01, rot: -0.24, wrap: true });
    if (k.title && k.artist) k.txt({ s: k.artist.toLocaleUpperCase(), x: 0.5, y: 0.72, size: 0.026, w: 700, max: 0.6, ink: "deep", a: 0.85, font: "mono", track: 0.15, rot: -0.24 });
  },
  // Echo: der Titel mehrfach untereinander, nur die Mitte gefüllt, die anderen als verblassende Kontur
  echo(k) {
    k.bg("lin");
    const s = clip(k.title || k.artist, 22).toLocaleUpperCase(), n = 7, mid = 3;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(i - mid);
      k.txt({ s, x: 0.5, y: 0.2 + i * 0.105, size: 0.105, w: 900, max: 0.86, ink: d ? "accent" : "ink", a: d ? 0.9 - d * 0.22 : 1, stroke: d ? 0.003 : 0, track: -0.01 });
    }
    if (k.title && k.artist) k.txt({ s: k.artist.toLocaleUpperCase(), x: 0.5, y: 0.94, size: 0.026, w: 600, max: 0.6, ink: "ink", a: 0.75, font: "mono", track: 0.2 });
  },
  // Ringe (das frühere Motiv): Ringe um eine Akzentscheibe, die Initialen darunter
  rings(k) {
    k.bg("lin");
    const cy = k.initials ? 0.4 : 0.5, n = clamp(k.beat + 2, 5, 8);
    for (let i = n; i >= 1; i--) k.add({ t: "circle", x: 0.5, y: cy, r: 0.1 + i * 0.05, stroke: "ink", w: 0.006 + (i % 2) * 0.004, a: 0.1 + 0.05 * (n - i) });
    k.add({ t: "circle", x: 0.5, y: cy, r: 0.135, fill: "accent", a: 0.96 });
    k.add({ t: "circle", x: 0.5, y: cy, r: 0.03, fill: "deep", a: 0.9 });
    if (k.initials) {
      k.add({ t: "rect", x: 0, y: 0.5, w: 1, h: 0.5, fill: lin(0, 0.5, 0, 1, [[0, "deep", 0], [1, "deep", 0.78]]), a: 1 });
      k.txt({ s: k.initials, x: 0.5, y: 0.885, size: Array.from(k.initials).length > 1 ? 0.25 : 0.28, w: 800, max: 0.6, ink: "ink", a: 0.97 });
    }
    caption(k);
  },
};

// seed = Zeichenkette (Titel|Künstler) · scheme = die drei Leitfarben des Farbschemas ([[r,g,b] × 3]) oder null
// text = { title, artist, family?, bpm? } → Plan: Farben, Hintergrund, Formen, Schrift, Körnung
function coverPlan(seed, scheme, text = {}) {
  const n = hashSeed(seed), rnd = rng(n);
  const family = POOLS[text.family] ? text.family : "";
  const colors = paint(rnd, scheme, family);
  const angle = [24, 48, 72, 108, 132, 156][Math.floor(rnd() * 6)];
  const glow = [[0.82, 0.2], [0.2, 0.22], [0.78, 0.74], [0.5, 0.3]][Math.floor(rnd() * 4)];
  const initials = initialsOf(text.artist, text.title);
  const title = wordy(text.title) ? clip(text.title, 40) : "", artist = wordy(text.artist) ? clip(text.artist, 40) : "";
  // eigenes Los fürs Layout: sonst hingen Farbpaar und Layout aneinander. Mit Familie meist aus ihrem Pool
  const lr = rng(hashSeed("motiv#" + seed) ^ 0x9e3779b9);
  const pick = lr(), fromPool = family && lr() < 0.8;
  let list = fromPool ? POOLS[family] : LAYOUTS;
  if (!title && !artist) list = list.filter((l) => !TEXT.has(l));
  if (!list.length) list = LAYOUTS.filter((l) => !TEXT.has(l));
  const layout = list[Math.floor(pick * list.length)];
  // Rhythmus: aus dem Tempo (Schläge je 20 BPM, 3–8), sonst aus dem Zufall
  const bpm = Number(text.bpm) || 0;
  const beat = bpm >= 50 && bpm <= 220 ? clamp(Math.round(bpm / 20), 3, 8) : 3 + Math.floor(rnd() * 5);
  const shapes = [], texts = [];
  let bg = "lin";
  const num = (v) => (typeof v === "number" ? r3(v) : v);
  const k = {
    rnd, title, artist, initials, beat,
    bg: (b) => (bg = b),
    add: (s) => shapes.push(Object.fromEntries(Object.entries(s).map(([key, v]) => [key, num(v)]))),
    txt: (t) => texts.push(Object.fromEntries(Object.entries(t).map(([key, v]) => [key, num(v)]))),
  };
  BUILD[layout](k);
  return {
    seed: n, colors, angle, glow, layout, motif: layout, family, bpm, bg, shapes, texts,
    initials, title: clip(text.title, 24).toLocaleUpperCase(), artist: clip(text.artist, 30),
    // Körnung: Zahl der Staubkörner (fest aus der Zahl gestreut, gezeichnet nur ab 160 px)
    grain: 900,
  };
}
// Güte des Plans (Unit-Tests, Diagnose): Farbabstand Grund/Akzent in Grad, Kontrast der Schrift auf dem Grund
const planQuality = (p) => ({
  hueGap: hueGap(rgb2hsl(p.colors.mid)[0], rgb2hsl(p.colors.accent)[0]),
  inkOnMid: contrast(p.colors.ink, p.colors.mid),
  inkOnDeep: contrast(p.colors.ink, p.colors.deep),
  light: [p.colors.deep, p.colors.mid, p.colors.accent].map((c) => rgb2hsl(c)[2]),
  sat: [p.colors.mid, p.colors.accent].map((c) => rgb2hsl(c)[1]),
});

const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${r3(a)})`;
// Füllung/Linie: Farbname oder Verlauf (in Bildpunkten)
function styleOf(x, C, f, a, S) {
  if (typeof f === "string") return css(C[f] || C.ink, a);
  const g = f.g === "rad" ? x.createRadialGradient(f.x * S, f.y * S, 0, f.x * S, f.y * S, f.r * S) : x.createLinearGradient(f.x0 * S, f.y0 * S, f.x1 * S, f.y1 * S);
  for (const [o, c, al] of f.stops) g.addColorStop(o, css(C[c] || C.ink, al * a));
  return g;
}
// Schrift setzen und einpassen: zu breit → kleiner (measureText), zur Sicherheit begrenzt fillText die Breite
function drawText(x, t, C, S, font) {
  const fam = t.font === "mono" ? MONO : font;
  let px = t.size * S;
  const max = t.max * S;
  // (abgerundet auf Zehntel: aufgerundet wäre eine eingepasste Zeile wieder ein Haar zu breit)
  const setFont = () => (x.font = `${t.w || 700} ${Math.max(1, Math.floor(px * 10) / 10)}px ${fam}`);
  const ls = "letterSpacing" in x;
  if (ls) x.letterSpacing = `${r3((t.track || 0) * px)}px`;
  setFont();
  const m = x.measureText?.(t.s)?.width;
  // zu lang für eine Zeile (müsste unter 60 % schrumpfen): auf zwei Zeilen umbrechen, jede für sich eingepasst
  if (t.wrap && Number.isFinite(m) && m > 0 && max / m < 0.6) {
    const two = splitLines(t.s, 2);
    if (two.length === 2) {
      const lh = t.size * 1.05;
      if (ls) x.letterSpacing = "0px";
      two.forEach((s, i) => drawText(x, { ...t, s, wrap: false, y: t.y + (i - 0.5) * lh }, C, S, font));
      return;
    }
  }
  if (Number.isFinite(m) && m > max && m > 0) {
    px = Math.max(1, px * (max / m) * 0.98);
    if (ls) x.letterSpacing = `${r3((t.track || 0) * px)}px`;
    setFont();
  }
  x.save();
  x.translate(t.x * S, t.y * S);
  if (t.rot) x.rotate(t.rot);
  x.textAlign = t.align || "center";
  x.textBaseline = t.base || "alphabetic";
  if (t.shadow) {
    x.shadowColor = css(C.night, 0.55);
    x.shadowBlur = Math.max(1, S * 0.03);
  }
  if (t.stroke) {
    x.strokeStyle = css(C[t.ink] || C.ink, t.a);
    x.lineWidth = Math.max(1, t.stroke * S);
    x.strokeText(t.s, 0, 0, max);
  } else {
    x.fillStyle = css(C[t.ink] || C.ink, t.a);
    x.fillText(t.s, 0, 0, max);
  }
  x.restore();
  if (ls) x.letterSpacing = "0px";
}
// Hintergrund: lin (Verlauf + Lichtfleck, wie früher), flat (Grund + weicher Fleck), sky (senkrecht, oben dunkel),
// night (fast schwarz), mesh (Verlauf, die Wolken legt das Layout darüber)
function drawBg(x, plan, S) {
  const C = plan.colors, b = plan.bg;
  if (b === "sky") {
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, css(C.night));
    g.addColorStop(0.65, css(C.mid));
    g.addColorStop(1, css(C.glow));
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return;
  }
  if (b === "night" || b === "flat") {
    x.fillStyle = css(b === "night" ? C.night : C.deep);
    x.fillRect(0, 0, S, S);
  } else {
    // Verlauf quer durchs Bild
    const rd = (plan.angle * Math.PI) / 180, dx = Math.cos(rd) * S * 0.72, dy = Math.sin(rd) * S * 0.72;
    const g = x.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy);
    g.addColorStop(0, css(C.deep));
    g.addColorStop(1, css(C.mid));
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  if (b === "night" || b === "mesh") return;
  // Lichtfleck in der Akzentfarbe
  const gl = x.createRadialGradient(plan.glow[0] * S, plan.glow[1] * S, 0, plan.glow[0] * S, plan.glow[1] * S, S * 0.7);
  gl.addColorStop(0, css(C.glow || C.accent, b === "flat" ? 0.28 : 0.5));
  gl.addColorStop(1, css(C.glow || C.accent, 0));
  x.fillStyle = gl;
  x.fillRect(0, 0, S, S);
}
// Plan auf eine Zeichenfläche bringen (S = Kantenlänge in px, font = Schriftfamilie des Themes)
function drawCover(x, plan, S = 640, font = "sans-serif") {
  const C = plan.colors;
  drawBg(x, plan, S);
  for (const s of plan.shapes) {
    x.beginPath();
    if (s.t === "circle") x.arc(s.x * S, s.y * S, s.r * S, 0, Math.PI * 2);
    else if (s.t === "ellipse") x.ellipse(s.x * S, s.y * S, s.rx * S, s.ry * S, (s.rot * Math.PI) / 180, 0, Math.PI * 2);
    else if (s.t === "arc") x.arc(s.x * S, s.y * S, s.r * S, (s.from * Math.PI) / 180, (s.to * Math.PI) / 180);
    else if (s.t === "line") {
      x.moveTo(s.x1 * S, s.y1 * S);
      x.lineTo(s.x2 * S, s.y2 * S);
    } else if (s.t === "rect") {
      if (s.rad && x.roundRect) x.roundRect(s.x * S, s.y * S, s.w * S, s.h * S, s.rad * S);
      else x.rect(s.x * S, s.y * S, s.w * S, s.h * S);
    } else if (s.t === "poly") {
      s.pts.forEach(([px, py], i) => (i ? x.lineTo(px * S, py * S) : x.moveTo(px * S, py * S)));
      x.closePath();
    }
    if (s.op) x.globalCompositeOperation = s.op;
    if (s.fill) {
      x.fillStyle = styleOf(x, C, s.fill, s.a, S);
      x.fill();
    } else {
      x.strokeStyle = styleOf(x, C, s.stroke, s.a, S);
      x.lineWidth = Math.max(0.5, s.w * S);
      x.stroke();
    }
    if (s.op) x.globalCompositeOperation = "source-over";
  }
  for (const t of plan.texts) drawText(x, t, C, S, font);
  // Körnung: feste Streuung heller und dunkler Körner – nimmt dem Bild das Glatte des Rechners (ab 160 px)
  if (S >= 160 && plan.grain) {
    const r = rng(plan.seed ^ 0x5bd1e995), d = Math.max(1, S / 400);
    for (let i = 0; i < plan.grain; i++) {
      x.fillStyle = i & 1 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)";
      x.fillRect(Math.floor(r() * S), Math.floor(r() * S), d, d);
    }
  }
}

// Im Browser: Plan → Bild als data-URL (JPEG, ~40–70 kB). Bewusst keine blob-URL: das Bild geht auch an die
// Overlay-App (anderer Prozess) und bleibt in Rückblick und Verlauf stehen – eine widerrufene Adresse wäre dort leer.
// Höchstens KEEP Bilder im Speicher, das am längsten nicht gebrauchte fliegt zuerst.
const KEEP = 24;
const made = new Map();
function coverUrl(seed, scheme, text, font, size = 640) {
  const key = seed + "|" + (scheme || []).map((c) => c.join(",")).join("/") + "|" + font + "|" + (text?.family || "") + "|" + (Number(text?.bpm) || 0);
  let url = made.get(key);
  if (url) {
    made.delete(key);
    made.set(key, url);
    return url;
  }
  try {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    drawCover(c.getContext("2d"), coverPlan(seed, scheme, text), size, font);
    url = c.toDataURL("image/jpeg", 0.9);
  } catch {
    url = "";
  }
  if (url) {
    made.set(key, url);
    if (made.size > KEEP) made.delete(made.keys().next().value);
  }
  return url;
}

export { hashSeed, rng, coverPlan, planQuality, drawCover, coverUrl, initialsOf, splitLines, MOTIFS, LAYOUTS, POOLS, PAIRS };
