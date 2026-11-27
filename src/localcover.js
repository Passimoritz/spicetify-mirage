import { rgb2hsl, hsl2rgb, contrast } from "./hsl.js";

/* ---------------------------------------------------------------- Lokale Dateien: gezeichnetes Cover */
// Hat eine lokale Datei kein Cover (und findet sich keines), zeichnet Mirage eins: aus Titel und Künstler wird eine
// Zahl, daraus ein Farbpaar, ein Verlauf, ein geometrisches Motiv und die Initialen in der Schrift des Themes.
// Dieselbe Datei bekommt immer dasselbe Bild. Der Plan (coverPlan) ist reine Rechnung ohne DOM – drawCover setzt
// ihn mit gewöhnlichen Canvas-Befehlen um (Unit-Tests zeichnen gegen eine Attrappe).
// Das Bild trägt zwei klar verschiedene, satte Farbtöne in mittlerer Helligkeit: der Farbauszug (color.js)
// findet darin verlässlich einen Akzent und einen Partner.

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
const MOTIFS = ["rings", "sun", "bars", "arcs", "dots", "waves", "split", "orbit"];
const hueGap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const r3 = (v) => Math.round(v * 1000) / 1000;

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

// seed = Zeichenkette (Titel|Künstler) · scheme = die drei Leitfarben des Farbschemas ([[r,g,b] × 3]) oder null
// → Plan: Farben, Verlauf, Formen (alle Maße 0..1 der Kantenlänge), Beschriftung
function coverPlan(seed, scheme, text = {}) {
  const n = hashSeed(seed), rnd = rng(n);
  const sc = scheme?.[0] ? rgb2hsl(scheme[0]) : [258, 0.7, 0.6];
  // „Geschmack“ des Schemas: das Farbpaar, dessen Grundton dem Akzent des Schemas am nächsten liegt, kommt doppelt
  // so oft dran, und die Sättigung folgt dem Schema (ein blasses Schema bekommt keine Neonbilder)
  const near = PAIRS.reduce((b, p, i) => (hueGap(p[0], sc[0]) < hueGap(PAIRS[b][0], sc[0]) ? i : b), 0);
  const pool = [...PAIRS.keys(), near];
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
  const angle = [24, 48, 72, 108, 132, 156][Math.floor(rnd() * 6)];
  const glow = [[0.82, 0.2], [0.2, 0.22], [0.78, 0.74], [0.5, 0.3]][Math.floor(rnd() * 4)];
  // eigenes Los fürs Motiv: sonst hingen Farbpaar und Motiv aneinander
  const motif = MOTIFS[Math.floor(rng(hashSeed("motiv#" + seed) ^ 0x9e3779b9)() * MOTIFS.length)];
  const initials = initialsOf(text.artist, text.title);
  const shapes = [];
  const add = (s) => shapes.push(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? r3(v) : v])));
  // alles auf der Mittelachse: das Bild trägt quadratisch (Cover-Ansicht), rund (Visualizer) und winzig (Listen).
  // Das Motiv sitzt über den Initialen; ohne Initialen (nur Emoji, kein Name) füllt es die Mitte
  const cx = 0.5 + (rnd() - 0.5) * 0.05, cy = initials ? 0.38 : 0.5;
  if (motif === "rings") {
    const k = 5 + Math.floor(rnd() * 3);
    for (let i = k; i >= 1; i--) add({ t: "circle", x: cx, y: cy, r: 0.1 + i * 0.055, stroke: "ink", w: 0.006 + (i % 2) * 0.004, a: 0.1 + 0.05 * (k - i) });
    add({ t: "circle", x: cx, y: cy, r: 0.135, fill: "accent", a: 0.96 });
    add({ t: "circle", x: cx, y: cy, r: 0.03, fill: "deep", a: 0.9 });
  } else if (motif === "sun") {
    const R = 0.235;
    add({ t: "circle", x: cx, y: cy, r: R, fill: "accent", a: 0.96 });
    // Streifen im unteren Teil der Scheibe, nach unten breiter – jeder genau so lang wie die Scheibe dort breit ist
    for (let i = 0; i < 5; i++) {
      const y = cy + 0.02 + i * 0.045, h = 0.01 + i * 0.006, half = Math.sqrt(Math.max(0, R * R - (y - cy) ** 2)) + 0.004;
      add({ t: "rect", x: cx - half, y, w: half * 2, h, fill: "deep", a: 0.9 });
    }
    add({ t: "circle", x: cx - 0.3, y: cy - 0.17, r: 0.014, fill: "ink", a: 0.8 });
  } else if (motif === "bars") {
    const k = 9, w = 0.036, gap = 0.024, x0 = cx - (k * w + (k - 1) * gap) / 2, ph = rnd() * 6.28, f = 0.5 + rnd() * 0.5;
    for (let i = 0; i < k; i++) {
      const h = 0.09 + 0.3 * Math.abs(Math.sin(ph + i * f)) * (0.55 + 0.45 * Math.sin((i / (k - 1)) * Math.PI));
      add({ t: "rect", x: x0 + i * (w + gap), y: cy - h / 2, w, h, rad: w / 2, fill: i % 3 === 1 ? "ink" : "accent", a: i % 3 === 1 ? 0.9 : 0.95 });
    }
  } else if (motif === "arcs") {
    for (let i = 0; i < 4; i++) add({ t: "arc", x: cx, y: cy + 0.17, r: 0.1 + i * 0.075, from: 180, to: 360, stroke: i % 2 ? "ink" : "accent", w: 0.044, a: i % 2 ? 0.3 : 0.95 - i * 0.12 });
    add({ t: "circle", x: cx, y: cy + 0.17, r: 0.034, fill: "ink", a: 0.95 });
  } else if (motif === "dots") {
    const k = 6, step = 0.068, fx = rnd() * (k - 1), fy = rnd() * (k - 1);
    for (let j = 0; j < k; j++)
      for (let i = 0; i < k; i++) {
        const d = Math.hypot(i - fx, j - fy);
        add({ t: "circle", x: cx - ((k - 1) * step) / 2 + i * step, y: cy + 0.03 - ((k - 1) * step) / 2 + j * step, r: Math.max(0.007, 0.031 - d * 0.0065), fill: d < 1.3 ? "ink" : "accent", a: d < 1.3 ? 0.95 : Math.max(0.35, 0.95 - d * 0.12) });
      }
  } else if (motif === "waves") {
    const ph = rnd() * 6.28;
    for (let l = 0; l < 4; l++) {
      const base = 0.34 + l * 0.1, amp = 0.05 - l * 0.006, pts = [[0, 1]];
      for (let i = 0; i <= 16; i++) pts.push([r3(i / 16), r3(base + amp * Math.sin(ph + l * 1.3 + (i / 16) * (5 + l)))]);
      pts.push([1, 1]);
      add({ t: "poly", pts, fill: l % 2 ? "mid" : "accent", a: l % 2 ? 0.94 : 0.88 - l * 0.1 });
    }
    add({ t: "circle", x: cx + 0.14, y: 0.2, r: 0.05, fill: "ink", a: 0.9 });
  } else if (motif === "split") {
    const d = 0.19, ox = cx + 0.07, oy = cy + 0.03;
    add({ t: "circle", x: cx - 0.08, y: cy + 0.02, r: 0.15, fill: "accent", a: 0.96 });
    add({ t: "poly", pts: [[ox, oy - d], [ox + d, oy], [ox, oy + d], [ox - d, oy]].map(([px, py]) => [r3(px), r3(py)]), fill: "ink", a: 0.34 });
    add({ t: "poly", pts: [[ox, oy - d], [ox + d, oy], [ox, oy + d], [ox - d, oy]].map(([px, py]) => [r3(px), r3(py)]), stroke: "ink", w: 0.006, a: 0.9 });
    add({ t: "circle", x: cx + 0.2, y: cy - 0.15, r: 0.022, fill: "ink", a: 0.95 });
  } else {
    const tilt = -30 + rnd() * 60;
    add({ t: "circle", x: cx, y: cy, r: 0.14, fill: "accent", a: 0.96 });
    for (let i = 0; i < 2; i++) add({ t: "ellipse", x: cx, y: cy, rx: 0.26 + i * 0.065, ry: 0.08 + i * 0.028, rot: tilt, stroke: "ink", w: 0.006, a: 0.5 - i * 0.2 });
    const a0 = ((tilt + 0) * Math.PI) / 180;
    add({ t: "circle", x: cx + Math.cos(a0) * 0.26, y: cy + Math.sin(a0) * 0.26, r: 0.024, fill: "ink", a: 0.95 });
  }
  return {
    seed: n, colors, angle, glow, motif, shapes,
    initials,
    title: clip(text.title, 24).toLocaleUpperCase(),
    artist: clip(text.artist, 30),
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
// Plan auf eine Zeichenfläche bringen (S = Kantenlänge in px, font = Schriftfamilie des Themes)
function drawCover(x, plan, S = 640, font = "sans-serif") {
  const C = plan.colors, col = (k, a) => css(C[k] || C.ink, a);
  // Verlauf quer durchs Bild
  const rad = (plan.angle * Math.PI) / 180, dx = Math.cos(rad) * S * 0.72, dy = Math.sin(rad) * S * 0.72;
  const g = x.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy);
  g.addColorStop(0, css(C.deep));
  g.addColorStop(1, css(C.mid));
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  // Lichtfleck in der Akzentfarbe
  const gl = x.createRadialGradient(plan.glow[0] * S, plan.glow[1] * S, 0, plan.glow[0] * S, plan.glow[1] * S, S * 0.7);
  gl.addColorStop(0, css(C.glow || C.accent, 0.5));
  gl.addColorStop(1, css(C.glow || C.accent, 0));
  x.fillStyle = gl;
  x.fillRect(0, 0, S, S);
  for (const s of plan.shapes) {
    x.beginPath();
    if (s.t === "circle") x.arc(s.x * S, s.y * S, s.r * S, 0, Math.PI * 2);
    else if (s.t === "ellipse") x.ellipse(s.x * S, s.y * S, s.rx * S, s.ry * S, (s.rot * Math.PI) / 180, 0, Math.PI * 2);
    else if (s.t === "arc") x.arc(s.x * S, s.y * S, s.r * S, (s.from * Math.PI) / 180, (s.to * Math.PI) / 180);
    else if (s.t === "rect") {
      if (s.rad && x.roundRect) x.roundRect(s.x * S, s.y * S, s.w * S, s.h * S, s.rad * S);
      else x.rect(s.x * S, s.y * S, s.w * S, s.h * S);
    } else if (s.t === "poly") {
      s.pts.forEach(([px, py], i) => (i ? x.lineTo(px * S, py * S) : x.moveTo(px * S, py * S)));
      x.closePath();
    }
    if (s.fill) {
      x.fillStyle = col(s.fill, s.a);
      x.fill();
    } else {
      x.strokeStyle = col(s.stroke, s.a);
      x.lineWidth = s.w * S;
      x.stroke();
    }
  }
  // unten dunkler: die Initialen stehen ruhig, und das Bild bekommt Gewicht
  if (plan.initials) {
    const sh = x.createLinearGradient(0, S * 0.5, 0, S);
    sh.addColorStop(0, css(C.deep, 0));
    sh.addColorStop(1, css(C.deep, 0.78));
    x.fillStyle = sh;
    x.fillRect(0, 0, S, S);
  }
  x.textAlign = "center";
  if (plan.initials) {
    const wide = Array.from(plan.initials).length > 1;
    x.font = `800 ${Math.round(S * (wide ? 0.25 : 0.28))}px ${font}`;
    x.textBaseline = "alphabetic";
    x.fillStyle = col("ink", 0.97);
    x.fillText(plan.initials, S / 2, S * 0.885, S * 0.6);
  }
  // oben klein: Titel in Versalien, darunter der Künstler – wie die Zeile auf einer Plattenhülle
  x.textBaseline = "top";
  if (plan.title) {
    x.font = `700 ${Math.round(S * 0.034)}px ${font}`;
    x.fillStyle = col("ink", 0.92);
    x.fillText(plan.title, S / 2, S * 0.085, S * 0.56);
  }
  if (plan.artist) {
    x.font = `500 ${Math.round(S * 0.029)}px ${font}`;
    x.fillStyle = col("ink", 0.62);
    x.fillText(plan.artist, S / 2, S * 0.135, S * 0.6);
  }
  if (plan.title || plan.artist) {
    x.fillStyle = col("ink", 0.85);
    x.fillRect(S * 0.47, S * 0.056, S * 0.06, Math.max(2, S * 0.005));
  }
}

// Im Browser: Plan → Bild als data-URL (JPEG, ~40–70 kB). Bewusst keine blob-URL: das Bild geht auch an die
// Overlay-App (anderer Prozess) und bleibt in Rückblick und Verlauf stehen – eine widerrufene Adresse wäre dort leer.
// Höchstens KEEP Bilder im Speicher, das am längsten nicht gebrauchte fliegt zuerst.
const KEEP = 24;
const made = new Map();
function coverUrl(seed, scheme, text, font, size = 640) {
  const key = seed + "|" + (scheme || []).map((c) => c.join(",")).join("/") + "|" + font;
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

export { hashSeed, rng, coverPlan, planQuality, drawCover, coverUrl, initialsOf, MOTIFS, PAIRS };
