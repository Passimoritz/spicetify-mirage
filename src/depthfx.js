/* ---------------------------------------------------------------- 3D-Tiefe: Vordergrund und Schwebeteilchen */
// Für die 3D-Tiefe der Party (Einstellung „party3d“, roomcam.js → venue.js): was den Raum am stärksten als Raum
// zeigt – Dinge ganz nah vor der Kamera, die beim Fahren schnell vorbeiziehen und ein wenig verdecken: ein
// Boxenturm mit Membranringen, eine Traverse als Gitter mit Diagonalen und Knoten, ein Pfeiler mit Kapitell, eine
// Palme mit Wedeln, ein Stamm mit Ästen, eine Laterne mit leuchtendem Glas, und die Köpfe und Hände der vordersten
// Gäste. Fast schwarz, mit einem schmalen Lichtsaum in der Bühnenfarbe nur auf der Seite zur Bühne, unscharf
// (einmal vorgezeichnet und weichgezeichnet) und ein wenig im Dunst. Dazu Schwebeteilchen in vier Tiefen.
// Beides blendet nur ein, während die Kamera aus der Ruhelage fährt (m = 0 … 1): in Ruhe ist das Bild genau die
// gewohnte flache Bühne. Keine Speicheranforderung je Bild: Bilder und Teilchen liegen bereit.

import { createPeople, FIGS } from "./people.js";
import { clamp } from "./num.js";
import { WAVE_V, WAVE_D0 } from "./roomcam.js";

// Stoßwelle des Drops (roomcam.js): wie hell sie gerade in Tiefe d ist (0 = noch nicht da / vorbei … Stärke)
const waveAt = (st, d) => {
  const v = st.view;
  if (!v || !(v.wv >= 0) || !v.ws) return 0;
  return v.ws * Math.exp(-(((v.wv - (d - WAVE_D0) / WAVE_V) / 0.12) ** 2));
};

// Vordergrund je Ort: [Art, Seite (−1 links, 1 rechts), Höhe (Anteil der Bildhöhe), Tiefe]
const NEAR = {
  club: [["speaker", -1, 0.56, 1.7], ["speaker", 1, 0.56, 1.7], ["heads", 1, 0.46, 1.45]],
  warehouse: [["pillar", -1, 1.25, 1.8], ["truss", 1, 1.25, 1.6], ["heads", -1, 0.46, 1.45]],
  festival: [["truss", -1, 1.25, 1.65], ["truss", 1, 1.25, 1.65], ["heads", 1, 0.48, 1.45]],
  stadium: [["truss", 1, 1.25, 1.65], ["heads", -1, 0.48, 1.45], ["heads", 1, 0.44, 1.5]],
  beach: [["palm", -1, 1.3, 1.75], ["heads", 1, 0.46, 1.45]],
  forest: [["trunk", -1, 1.3, 1.8], ["trunk", 1, 1.3, 1.9], ["heads", 1, 0.46, 1.45]],
  rooftop: [["lamp", -1, 1.1, 1.7], ["heads", 1, 0.46, 1.45]],
  neon: [["lamp", 1, 1.1, 1.7], ["pillar", -1, 1.25, 1.8]],
  cathedral: [["pillar", -1, 1.3, 1.75], ["pillar", 1, 1.3, 1.75]],
  hall: [["pillar", -1, 1.3, 1.75], ["pillar", 1, 1.3, 1.75]],
  jazzbar: [["lamp", -1, 0.95, 1.6], ["heads", 1, 0.46, 1.45]],
  pub: [["pillar", -1, 1.25, 1.7], ["heads", 1, 0.46, 1.45]],
  cellar: [["pillar", -1, 1.25, 1.75], ["pillar", 1, 1.25, 1.75]],
  home: [["lamp", 1, 0.95, 1.6]],
  space: [["heads", -1, 0.46, 1.45], ["heads", 1, 0.48, 1.5]],
  desert: [["heads", -1, 0.46, 1.45], ["heads", 1, 0.46, 1.5]],
  skihut: [["trunk", -1, 1.25, 1.75], ["heads", 1, 0.46, 1.45]],
};
// Größe der Vorlagen je Art (Breite × Höhe in Pixeln; gezeichnet wird gestreckt)
const SIZE = { speaker: [220, 400], truss: [150, 560], pillar: [210, 560], palm: [300, 560], trunk: [220, 560], lamp: [150, 520], heads: [420, 300] };

function createDepthFx(makeCanvas, glowSprite) {
  const sprites = {};
  // Form als Maske (weiß auf leer). Rechts ist die Seite zur Bühne – rechts stehende Dinge werden gespiegelt.
  function shape(x, kind, W, H) {
    x.fillStyle = "#fff";
    x.strokeStyle = "#fff";
    x.lineCap = "round";
    x.lineJoin = "round";
    if (kind === "speaker") {
      // Boxenturm: drei Gehäuse mit Rahmen, je ein Tieftöner (Ringe) und ein Hochtöner; Ausschnitte bleiben dunkel
      // (sie werden später über den Saum als feine Kreise sichtbar)
      const bw = W * 0.82, bx = (W - bw) / 2, bh = H / 3.15;
      for (let k = 0; k < 3; k++) {
        const y0 = H - (k + 1) * bh;
        // (ohne Fugen gezeichnet: der Saum läuft nur außen herum, die Fugen kommen als dunkle Linien)
        x.fillRect(bx, y0, bw, bh + 1);
      }
    } else if (kind === "truss") {
      // Traverse: zwei Gurte, Diagonalen im Zickzack, Knotenbleche alle paar Felder
      const a = W * 0.24, b = W * 0.76, step = W * 0.5;
      x.lineWidth = W * 0.07;
      x.beginPath();
      x.moveTo(a, 0);
      x.lineTo(a, H);
      x.moveTo(b, 0);
      x.lineTo(b, H);
      x.stroke();
      x.lineWidth = W * 0.035;
      x.beginPath();
      for (let y = 0, i = 0; y < H; y += step, i++) {
        x.moveTo(i % 2 ? b : a, y);
        x.lineTo(i % 2 ? a : b, y + step);
        x.moveTo(a, y);
        x.lineTo(b, y);
      }
      x.stroke();
      for (let y = 0; y < H; y += step * 2) x.fillRect(a - W * 0.08, y - W * 0.06, b - a + W * 0.16, W * 0.12);
    } else if (kind === "pillar") {
      // Pfeiler mit Kapitell, Schaft mit zwei feinen Kanneluren, Sockel
      x.fillRect(W * 0.22, H * 0.09, W * 0.56, H * 0.86);
      x.fillRect(W * 0.08, H * 0.04, W * 0.84, H * 0.05);
      x.fillRect(W * 0.14, H * 0.09, W * 0.72, H * 0.025);
      x.fillRect(W * 0.12, H * 0.94, W * 0.76, H * 0.06);
    } else if (kind === "palm") {
      // Palme: gebogener, nach oben schlanker Stamm mit Ringen, Wedel mit Fiedern
      const top = [W * 0.72, H * 0.08];
      // ein Stamm aus einem Stück (die Ringe kommen als dunkle Linien, nicht als Saum)
      const P = (f, side) => {
        const px = W * 0.3 + (top[0] - W * 0.3) * f * f, py = H - (H - top[1]) * f, r = W * (0.075 - 0.04 * f);
        return [px + side * r, py];
      };
      x.beginPath();
      for (let i = 0; i <= 20; i++) x.lineTo(...P(i / 20, -1));
      for (let i = 20; i >= 0; i--) x.lineTo(...P(i / 20, 1));
      x.fill();
      for (let k = 0; k < 8; k++) {
        const a = -Math.PI / 2 + (k - 3.5) * 0.42, L = W * (0.42 + (k % 2) * 0.08);
        const ex = top[0] + Math.cos(a) * L, ey = top[1] + Math.sin(a) * L * 0.6 + L * 0.35;
        const mx = top[0] + Math.cos(a) * L * 0.5, my = top[1] + Math.sin(a) * L * 0.5 - 8;
        x.lineWidth = 5;
        x.beginPath();
        x.moveTo(top[0], top[1]);
        x.quadraticCurveTo(mx, my, ex, ey);
        x.stroke();
        // Fiedern entlang des Wedels
        x.lineWidth = 2.2;
        for (let j = 2; j < 10; j++) {
          const t = j / 10, qx = (1 - t) * (1 - t) * top[0] + 2 * (1 - t) * t * mx + t * t * ex, qy = (1 - t) * (1 - t) * top[1] + 2 * (1 - t) * t * my + t * t * ey;
          const len = W * 0.09 * (1 - t * 0.6);
          x.beginPath();
          x.moveTo(qx, qy);
          x.lineTo(qx + Math.cos(a + 1.2) * len, qy + Math.sin(a + 1.2) * len + len * 0.4);
          x.moveTo(qx, qy);
          x.lineTo(qx + Math.cos(a - 1.2) * len, qy + Math.sin(a - 1.2) * len + len * 0.4);
          x.stroke();
        }
      }
    } else if (kind === "trunk") {
      // Baumstamm mit Ästen und Zweigen (nach oben schlanker)
      const branch = (sx, sy, a, len, w, depth) => {
        const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
        x.lineWidth = w;
        x.beginPath();
        x.moveTo(sx, sy);
        x.quadraticCurveTo((sx + ex) / 2 + Math.sin(a) * len * 0.1, (sy + ey) / 2, ex, ey);
        x.stroke();
        if (depth > 0) for (const da of [-0.5, 0.45]) branch(ex, ey, a + da, len * 0.62, w * 0.6, depth - 1);
      };
      x.beginPath();
      x.moveTo(W * 0.32, H);
      x.quadraticCurveTo(W * 0.38, H * 0.5, W * 0.46, 0);
      x.lineTo(W * 0.56, 0);
      x.quadraticCurveTo(W * 0.56, H * 0.5, W * 0.68, H);
      x.fill();
      branch(W * 0.5, H * 0.42, -0.6, W * 0.42, W * 0.06, 2);
      branch(W * 0.47, H * 0.62, -2.5, W * 0.35, W * 0.05, 2);
      branch(W * 0.52, H * 0.22, -1.1, W * 0.3, W * 0.04, 2);
    } else if (kind === "lamp") {
      // Laterne: Mast mit Fuß, Ausleger, Laternenkopf mit Dach (das Glas leuchtet, siehe drawNear)
      x.fillRect(W * 0.46, H * 0.16, W * 0.08, H * 0.84);
      x.fillRect(W * 0.38, H * 0.94, W * 0.24, H * 0.06);
      x.fillRect(W * 0.43, H * 0.6, W * 0.14, H * 0.02);
      x.beginPath();
      x.moveTo(W * 0.3, H * 0.1);
      x.lineTo(W * 0.7, H * 0.1);
      x.lineTo(W * 0.62, H * 0.16);
      x.lineTo(W * 0.38, H * 0.16);
      x.fill();
      x.beginPath();
      x.moveTo(W * 0.36, H * 0.1);
      x.lineTo(W * 0.5, H * 0.04);
      x.lineTo(W * 0.64, H * 0.1);
      x.fill();
      x.fillRect(W * 0.35, H * 0.16, W * 0.3, H * 0.01);
      x.fillRect(W * 0.38, H * 0.215, W * 0.24, H * 0.012);
    } else {
      // vorderste Gäste: zwei Köpfe mit Schultern, dazwischen eine Hand mit Handy, eine geballte Faust
      const head = (cx, cy, s, hair) => {
        x.beginPath();
        x.ellipse(cx, cy, 34 * s, 40 * s, 0, 0, Math.PI * 2);
        x.fill();
        if (hair) {
          x.beginPath();
          x.ellipse(cx - 6 * s, cy - 22 * s, 38 * s, 26 * s, -0.2, 0, Math.PI * 2);
          x.fill();
        }
        x.beginPath();
        x.moveTo(cx - 100 * s, H);
        x.quadraticCurveTo(cx - 96 * s, cy + 80 * s, cx - 20 * s, cy + 52 * s);
        x.lineTo(cx + 20 * s, cy + 52 * s);
        x.quadraticCurveTo(cx + 96 * s, cy + 80 * s, cx + 100 * s, H);
        x.fill();
      };
      head(W * 0.27, H * 0.5, 1.05, true);
      head(W * 0.72, H * 0.6, 0.92, false);
      // erhobener Arm: Oberarm breiter, Unterarm schmaler, Hand mit Handy (das Display leuchtet, siehe drawNear)
      const arm = (bx, by, ex, ey, w0, w1) => {
        const dx = ex - bx, dy = ey - by, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
        x.beginPath();
        x.moveTo(bx + nx * w0, by + ny * w0);
        x.lineTo(ex + nx * w1, ey + ny * w1);
        x.lineTo(ex - nx * w1, ey - ny * w1);
        x.lineTo(bx - nx * w0, by - ny * w0);
        x.fill();
        x.beginPath();
        x.arc(ex, ey, w1, 0, Math.PI * 2);
        x.fill();
      };
      arm(W * 0.42, H * 0.86, W * 0.47, H * 0.5, 15, 12);
      arm(W * 0.47, H * 0.5, W * 0.5, H * 0.2, 12, 9);
      x.beginPath();
      x.ellipse(W * 0.5, H * 0.17, 13, 16, 0.2, 0, Math.PI * 2);
      x.fill();
      x.fillRect(W * 0.485, H * 0.03, 22, 40);
    }
  }
  // Körper (fast schwarz, weichgezeichnet) und Saum (weiß, nur auf der Bühnenseite rechts und oben, weich)
  function sprite(kind) {
    if (sprites[kind]) return sprites[kind];
    const [W, H] = SIZE[kind];
    const mk = () => {
      const c = makeCanvas(W, H);
      [c.width, c.height] = [W, H];
      return c;
    };
    const mask = mk();
    shape(mask.getContext("2d"), kind, W, H);
    const blur = (src, px) => {
      const c = mk(), x = c.getContext("2d");
      x.filter = `blur(${px}px)`;
      x.drawImage(src, 0, 0);
      x.filter = "none";
      return c;
    };
    const body = blur(mask, kind === "heads" ? 4 : 3), bx = body.getContext("2d");
    bx.globalCompositeOperation = "source-in";
    bx.fillStyle = "rgb(5,4,10)";
    bx.fillRect(0, 0, W, H);
    // Einzelheiten als kaum hellere Linien im Dunkel (Membranringe, Kanneluren) – sie lesen sich, leuchten aber nicht
    bx.globalCompositeOperation = "source-atop";
    bx.strokeStyle = "rgba(60,56,78,0.55)";
    bx.lineWidth = 2;
    if (kind === "speaker") {
      const bw = W * 0.82, bh = H / 3.15;
      for (let k = 0; k < 3; k++) {
        const y0 = H - (k + 1) * bh;
        bx.strokeRect(W * 0.09 + 3, y0 + 3, bw - 6, bh - 6);
        for (const r of [bw * 0.34, bw * 0.25, bw * 0.08]) {
          bx.beginPath();
          bx.arc(W / 2, y0 + bh * 0.58, r, 0, Math.PI * 2);
          bx.stroke();
        }
        bx.beginPath();
        bx.arc(W / 2, y0 + bh * 0.16, bw * 0.06, 0, Math.PI * 2);
        bx.stroke();
      }
    } else if (kind === "palm") {
      for (let i = 1; i < 20; i++) {
        const f = i / 20, px = W * 0.3 + (W * 0.72 - W * 0.3) * f * f, py = H - (H - H * 0.08) * f, r = W * (0.075 - 0.04 * f);
        bx.beginPath();
        bx.moveTo(px - r, py);
        bx.quadraticCurveTo(px, py + r * 0.5, px + r, py);
        bx.stroke();
      }
    } else if (kind === "pillar") {
      for (const fx of [0.36, 0.5, 0.64]) {
        bx.beginPath();
        bx.moveTo(W * fx, H * 0.13);
        bx.lineTo(W * fx, H * 0.92);
        bx.stroke();
      }
    }
    bx.globalCompositeOperation = "source-over";
    // Saum: die Maske minus dieselbe, ein Stück nach links unten versetzt = Kante rechts und oben
    const rim = mk(), rx = rim.getContext("2d");
    rx.drawImage(mask, 0, 0);
    rx.globalCompositeOperation = "destination-out";
    rx.drawImage(mask, -3, 3);
    const rimB = blur(rim, 1.2);
    return (sprites[kind] = { body, rim: rimB, tint: mk(), key: -1, W, H });
  }
  function tinted(s, c) {
    const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    if (s.key === k) return s.tint;
    s.key = k;
    const x = s.tint.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(s.rim, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${(c[0] * 3 + 255) >> 2},${(c[1] * 3 + 255) >> 2},${(c[2] * 3 + 255) >> 2})`;
    x.fillRect(0, 0, s.W, s.H);
    x.globalCompositeOperation = "source-over";
    return s.tint;
  }
  /* ---- Menschen ganz nah (people.js): die vordersten Gäste am Rand und die Einstellung über die Schulter */
  const people = createPeople(makeCanvas, glowSprite);
  // über die Schulter: links unten drei Menschen in drei Tiefen (hinten → vorn gezeichnet, überlappend; je näher,
  // desto unschärfer), rechts am Rand einer; cx/cy = Kopfmitte, h = Höhe (Anteile), d = Tiefe, lv = Schärfestufe
  const SHOULDER = [
    { i: 0, f: 3, d: 1.95, lv: 1, cx: 0.215, cy: 0.79, h: 0.5, rest: 0, ph: 0.13, amp: 0.8 },
    { i: 1, f: 0, d: 2.25, lv: 1, cx: 0.105, cy: 0.73, h: 0.66, rest: 0.55, ph: 0.31, amp: 1.1 },
    { i: 2, f: 1, d: 2.7, lv: 2, cx: -0.01, cy: 0.7, h: 0.86, rest: 0, ph: 0.02, amp: 0.7 },
    { i: 3, f: 4, d: 2.15, lv: 1, cx: 0.975, cy: 0.8, h: 0.56, rest: 0, ph: 0.47, amp: 0.95, flip: true },
  ];
  const SHQ = SHOULDER.map(() => ({}));
  // vorderste Gäste je Ort und Platz: zwei Figuren (fest gewählt aus dem Ort), Zustand bleibt an der Gruppe
  const GUESTS = new Map();
  function guests(decor, i, side, hFrac) {
    const key = decor + ":" + i;
    let g = GUESTS.get(key);
    if (!g) {
      let h = 7;
      for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const f0 = h % FIGS.length, f1 = (f0 + 3 + (h >> 4) % 3) % FIGS.length, fl = side > 0;
      const edge = (x) => (fl ? 1 - x : x);
      g = [
        { f: f1, lv: 0, dd: -0.08, cx0: edge(0.1), cy0: 1 - hFrac * 0.5, h0: hFrac * 1.1, flip: fl, rest: (h >> 7) % 2 ? 0.5 : 0, ph: 0.21, amp: 0.85 },
        { f: f0, lv: 1, dd: 0.06, cx0: edge(0.025), cy0: 1 - hFrac * 0.62, h0: hFrac * 1.35, flip: fl, rest: 0, ph: 0.04 + ((h >> 9) % 5) / 20, amp: 1.05 },
      ];
      GUESTS.set(key, g);
    }
    return g;
  }
  // Vordergrund eines Orts zeichnen; layer(d) setzt die Kamera für die Tiefe d; m = Einblendung (0 = Ruhelage)
  function drawNear(ctx, st, v, layer, vw, vh, m) {
    if (m < 0.01) return;
    const list = NEAR[v.decor === "towers" ? "festival" : v.decor === "stands" ? "stadium" : v.decor === "fairy" ? "home" : v.decor];
    if (!list) return;
    // (die Stoßwelle des Drops erreicht zuletzt den Vordergrund: sein Gegenlicht leuchtet kurz auf)
    const pal = st.pal, px = st.px || {}, glow = Math.max(px.accent || 0, (px.kickEnv || 0) * (px.energy || 0), waveAt(st, 1.6) * (st.noFlash ? 0.4 : 0.9));
    // Wippen der vordersten Gäste im Takt (wie die Menge: auf dem Schlag tief)
    const ph = ((px.phase ?? 0) % 1 + 1) % 1, bob = st.paused ? 0 : (1 - Math.cos(ph * Math.PI * 2)) * 0.5 * (0.4 + (px.energy || 0) * 0.6);
    // Gegenlicht der Gäste: so hell wie die Lichter gerade (ohne Blitze ruhiger)
    const I = 0.42 + glow * (st.noFlash ? 0.2 : 0.4);
    for (let i = 0; i < list.length; i++) {
      const [kind, side, hFrac, d] = list[i];
      if (kind === "heads") {
        // vorderste Gäste: zwei Menschen am Rand, der hintere etwas weiter innen, beide ein wenig verschieden tief
        // (schmale Fenster: kleiner und weiter an den Rand)
        const g = guests(v.decor, i, side, hFrac), wd = clamp((vw / vh - 1.15) / 0.6, 0, 1), sc = 0.62 + 0.38 * wd, sx = 0.7 + 0.3 * wd;
        for (const p of g) {
          p.h = p.h0 * sc;
          p.cy = 1 - (1 - p.cy0) * sc;
          p.cx = p.flip ? 1 - (1 - p.cx0) * sx : p.cx0 * sx;
          layer(d + p.dd);
          people.draw(ctx, st, p, vw, vh, pal[(i + p.f) % 3], I, m * 0.97);
        }
        continue;
      }
      layer(d);
      const s = sprite(kind), heads = false;
      const H = vh * hFrac, W = (H * s.W) / s.H;
      // am äußersten Rand: höchstens ein gutes Zehntel der Breite ragt in der Ruhelage ins Bild
      const x = side < 0 ? -W * (heads ? 0.42 : 0.55) : vw - W * (heads ? 0.58 : 0.45);
      // (im Drop gehen die Hände der vordersten Gäste hoch)
      const y = vh - H + (heads ? H * 0.16 + bob * H * 0.05 - clamp(px.drop || 0, 0, 1) * H * 0.14 : 0);
      const c = pal[i % 3];
      // Gegenlicht hinter den Köpfen: der Dunst dort leuchtet, die Silhouetten heben sich ab
      if (heads) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp((0.28 + glow * 0.25) * m, 0, 1);
        const r = W * 0.7;
        ctx.drawImage(glowSprite(c, true), x + W / 2 - r, y + H * 0.1 - r * 0.6, r * 2, r * 1.2);
      }
      ctx.save();
      // der Saum der Vorlage sitzt rechts: rechts stehende Dinge werden gespiegelt, so zeigt er immer zur Bühne (Bildmitte)
      if (side > 0) {
        ctx.translate(x + W, 0);
        ctx.scale(-1, 1);
      } else ctx.translate(x, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.97 * m;
      ctx.drawImage(s.body, 0, y, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp((0.3 + glow * 0.2) * m, 0, 1);
      ctx.drawImage(tinted(s, c), 0, y, W, H);
      // ein Hauch Dunst über dem Ding (es steht im Raum, nicht davor)
      ctx.globalAlpha = 0.06 * m;
      ctx.drawImage(glowSprite(c, true), 0, y, W, H);
      ctx.restore();
      if (heads) {
        // das Handy-Display (oben am erhobenen Arm) – bei rechts stehenden Gästen gespiegelt
        const hx = side > 0 ? x + W * (1 - 0.51) : x + W * 0.51, hy = y + H * 0.08, r = W * 0.06;
        ctx.globalAlpha = 0.75 * m;
        ctx.drawImage(glowSprite([190, 215, 255]), hx - r, hy - r, r * 2, r * 2);
      }
      if (kind === "lamp") {
        // das Glas der Laterne leuchtet warm
        const lx = x + W * 0.5, ly = y + H * 0.13, r = W * 0.55;
        ctx.globalAlpha = 0.7 * m;
        ctx.drawImage(glowSprite([255, 206, 150]), lx - r, ly - r, r * 2, r * 2);
      }
    }
    // über die Schulter (view.fg): zwei Gäste der vordersten Reihe ganz nah, groß, unscharf, links unten im Bild
    const fg = (st.view?.fg || 0) * m;
    if (fg > 0.01) {
      // schmale Fenster: kleiner und weiter in die Ecke (sonst decken sie die halbe Menge zu)
      const wide = clamp((vw / vh - 1.15) / 0.6, 0, 1), sc = 0.66 + 0.34 * wide;
      for (const p of SHOULDER) {
        layer(p.d);
        const q = SHQ[p.i];
        [q.f, q.lv, q.flip, q.rest, q.ph, q.amp] = [p.f, p.lv, p.flip, p.rest, p.ph, p.amp];
        q.h = p.h * sc;
        q.cx = p.flip ? 1 - (1 - p.cx) * (0.55 + 0.45 * wide) : p.cx * (0.55 + 0.45 * wide) - (1 - wide) * 0.03;
        q.cy = 1 - (1 - p.cy) * sc;
        people.draw(ctx, st, q, vw, vh, pal[p.i % 3], I, fg);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
  }
  /* ---- Lichtsäulen: vom Rig durch den Dunst, in vier Tiefen (sie ziehen beim Fahren verschieden schnell vorbei) */
  let shaftCv = null;
  function shaftSprite() {
    if (shaftCv) return shaftCv;
    const W = 64, H = 256;
    shaftCv = makeCanvas(W, H);
    [shaftCv.width, shaftCv.height] = [W, H];
    const x = shaftCv.getContext("2d"), img = x.createImageData(W, H), d = img.data;
    for (let j = 0; j < H; j++) {
      const v = j / H, half = 0.12 + v * 0.38;
      for (let i = 0; i < W; i++) {
        const u = Math.abs(i / W - 0.5) / half, o = (j * W + i) * 4;
        const a = u < 1 ? (1 - u * u) * (1 - v) ** 1.4 * Math.min(1, v * 12) : 0;
        d[o] = d[o + 1] = d[o + 2] = 255;
        d[o + 3] = Math.round(a * 255);
      }
    }
    x.putImageData(img, 0, 0);
    return shaftCv;
  }
  const SHAFTS = [[0.18, 0.42], [0.4, 0.58], [0.63, 0.72], [0.86, 0.86]];
  function drawShafts(ctx, st, layer, vw, vh, m) {
    if (m < 0.01) return;
    // im Aufbau rücken die Säulen näher heran und zur Mitte zusammen und werden heller (das Licht kommt auf die Menge
    // zu); die Stoßwelle des Drops lässt jede kurz aufleuchten, wenn sie ihre Tiefe erreicht
    const pal = st.pal, e = st.px?.energy || 0, sp = shaftSprite(), b = clamp(st.px?.build || 0, 0, 1);
    for (let i = 0; i < SHAFTS.length; i++) {
      const [fx0, d0] = SHAFTS[i], d = d0 + 0.3 * b, fx = fx0 + (0.5 - fx0) * 0.22 * b;
      layer(d);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(0.1 * m * (0.6 + e * 0.5) * (1 + 0.9 * b) + 0.14 * m * waveAt(st, d) * (st.noFlash ? 0.4 : 1), 0, 1);
      const W = vw * 0.16, c = pal[i % 3];
      ctx.drawImage(tintOf(sp, c, i), fx * vw - W / 2, -vh * 0.05, W, vh * 0.95);
    }
    ctx.globalAlpha = 1;
  }
  // eingefärbte Kopie eines weißen Bilds (je Platz eine, neu nur bei anderer Farbe)
  const tints = [], dimC = [0, 0, 0];
  function tintOf(src, c, slot) {
    const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    let t = tints[slot];
    if (!t) {
      t = tints[slot] = { cv: makeCanvas(src.width, src.height), key: -1 };
      [t.cv.width, t.cv.height] = [src.width, src.height];
    }
    if (t.key !== k) {
      t.key = k;
      const x = t.cv.getContext("2d");
      x.globalCompositeOperation = "copy";
      x.drawImage(src, 0, 0);
      x.globalCompositeOperation = "source-in";
      x.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      x.fillRect(0, 0, src.width, src.height);
      x.globalCompositeOperation = "source-over";
    }
    return t.cv;
  }
  /* ---- Hängende Dinge in verschiedenen Tiefen: Spiegelkugel (Club), Papierlaternen (Strand, Dachterrasse),
     Fahnen (Festival, Stadion) */
  let lanternCv = null, bannerCv = null;
  // Spiegelkugel: 256 px, Plättchen in Breiten- und Längenreihen auf der Kugel (zum Rand hin perspektivisch
  // kleiner und schmaler), dunkle Fugen, Licht von oben links; BALL_F Bilder einer Drehung um eine Plättchenbreite
  // (im Kreis abgespielt dreht sie sich ohne Sprung). Je Plättchen bleibt die Helligkeit gleich, wenn es wandert.
  const BALL_F = 6, BALL_ROWS = 24, ballCv = [];
  let glintCv = null;
  function ballSprite(f) {
    if (ballCv[f]) return ballCv[f];
    const S = 256, c = makeCanvas(S, S);
    [c.width, c.height] = [S, S];
    const x = c.getContext("2d"), R = S / 2 - 3, cx = S / 2, cy = S / 2;
    // Grund: dunkle Kugel (die Fugen)
    const g = x.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    g.addColorStop(0, "rgb(70,72,84)");
    g.addColorStop(1, "rgb(12,12,18)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, R, 0, Math.PI * 2);
    x.fill();
    const L = [-0.45, -0.6, 0.66], dl = Math.hypot(...L);
    const pt = (la, lo) => [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
    for (let row = 0; row < BALL_ROWS; row++) {
      const la0 = -Math.PI / 2 + (row / BALL_ROWS) * Math.PI, la1 = la0 + Math.PI / BALL_ROWS, lam = (la0 + la1) / 2;
      const n = Math.max(4, Math.round(BALL_ROWS * 2 * Math.cos(lam))), step = (Math.PI * 2) / n;
      for (let k = 0; k < n; k++) {
        const lo0 = k * step + (f / BALL_F) * step + (row % 2) * step * 0.5, lo1 = lo0 + step, lom = (lo0 + lo1) / 2;
        const nm = pt(lam, lom);
        if (nm[2] <= 0.02) continue;
        // Fuge: das Plättchen ist etwas kleiner als seine Zelle
        const ga = 0.14, a0 = la0 + (la1 - la0) * ga, a1 = la1 - (la1 - la0) * ga, b0 = lo0 + step * ga, b1 = lo1 - step * ga;
        // Helligkeit: Licht von oben links + gespiegelte Umgebung (hängt von der Richtung ab, nicht vom Plättchen:
        // so wandern die Plättchen durch helle und dunkle Stellen, und die Schleife der Bilder springt nicht)
        const h = 0.5 + 0.5 * Math.sin(lom * 5.3 + row * 2.1) * Math.cos(lam * 3.4 + lom * 2.7);
        const dif = Math.max(0, (nm[0] * L[0] + nm[1] * L[1] + nm[2] * L[2]) / dl);
        const l = clamp(38 + 120 * dif * dif + 70 * h * nm[2] + (h > 0.93 ? 70 : 0), 0, 255);
        x.fillStyle = `rgb(${l | 0},${(l + 2) | 0},${Math.min(255, l + 14) | 0})`;
        x.beginPath();
        for (const [la, lo] of [[a0, b0], [a0, b1], [a1, b1], [a1, b0]]) {
          const p = pt(la, lo);
          x.lineTo(cx + p[0] * R, cy + p[1] * R);
        }
        x.fill();
      }
    }
    // Kugelschatten am Rand und ein weicher Glanz oben links
    const s = x.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    s.addColorStop(0, "rgba(0,0,0,0)");
    s.addColorStop(1, "rgba(0,0,0,0.55)");
    x.fillStyle = s;
    x.beginPath();
    x.arc(cx, cy, R, 0, Math.PI * 2);
    x.fill();
    const hl = x.createRadialGradient(cx - R * 0.4, cy - R * 0.42, 0, cx - R * 0.4, cy - R * 0.42, R * 0.45);
    hl.addColorStop(0, "rgba(255,255,255,0.32)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = hl;
    x.fillRect(0, 0, S, S);
    // klare Kante: ein dunkler Rand ringsum (hebt die Kugel von hellen Wänden ab) und eine scharfe Glanzkante
    // oben links, wo das Licht die Rundung streift
    x.strokeStyle = "rgba(0,0,0,0.7)";
    x.lineWidth = 3;
    x.beginPath();
    x.arc(cx, cy, R - 1.5, 0, Math.PI * 2);
    x.stroke();
    const sg = x.createLinearGradient(cx - R, cy - R, cx, cy);
    sg.addColorStop(0, "rgba(255,255,255,0.9)");
    sg.addColorStop(1, "rgba(255,255,255,0)");
    x.strokeStyle = sg;
    x.lineWidth = 2.5;
    x.beginPath();
    x.arc(cx, cy, R - 4, Math.PI * 0.98, Math.PI * 1.62);
    x.stroke();
    // Aufhängung oben
    x.fillStyle = "rgb(26,26,32)";
    x.fillRect(cx - 7, 0, 14, 8);
    return (ballCv[f] = c);
  }
  // Funkeln: ein kleiner Stern (Kreuz aus zwei feinen Strichen + Kern), weiß, wird beim Zeichnen gestreckt
  function glintSprite() {
    if (glintCv) return glintCv;
    const S = 64, c = (glintCv = makeCanvas(S, S));
    [c.width, c.height] = [S, S];
    const x = c.getContext("2d"), h = S / 2;
    for (const [w, l] of [[1.6, h], [5, h * 0.35]]) {
      const gx = x.createLinearGradient(0, 0, S, 0);
      gx.addColorStop(0, "rgba(255,255,255,0)");
      gx.addColorStop(0.5, "rgba(255,255,255,1)");
      gx.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gx;
      x.fillRect(h - l, h - w / 2, l * 2, w);
      const gy = x.createLinearGradient(0, 0, 0, S);
      gy.addColorStop(0, "rgba(255,255,255,0)");
      gy.addColorStop(0.5, "rgba(255,255,255,1)");
      gy.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gy;
      x.fillRect(h - w / 2, h - l, w, l * 2);
    }
    const r = x.createRadialGradient(h, h, 0, h, h, 9);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = r;
    x.fillRect(0, 0, S, S);
    return c;
  }
  // feste Stellen für das Funkeln auf der Kugel (Anteile des Radius) und die Lichtpunkte im Raum
  const GLINTS = [[-0.42, -0.38], [-0.15, -0.6], [0.3, -0.45], [-0.6, 0.05], [0.05, -0.15], [0.48, 0.1], [-0.3, 0.35], [0.2, 0.5]];
  // Lichtpunkte der Kugel: an der Rückwand und im Dunst (SPOTS), über die Köpfe der Menge (CSPOTS); im Refrain und
  // Drop mehr (die ersten SPOT_BASE immer, der Rest kommt dazu)
  const SPOT_BASE = 14;
  const SPOTS = Array.from({ length: 28 }, (_, i) => ({ a: (i / 28) * Math.PI * 2 * 3.1 + (i % 3) * 0.4, y: 0.06 + (((i * 37) % 17) / 17) * 0.66, s: 0.75 + ((i * 11) % 5) / 7 }));
  const CSPOTS = Array.from({ length: 12 }, (_, i) => ({ a: (i / 12) * Math.PI * 2 * 2.3 + (i % 2) * 0.7, y: 0.72 + (((i * 7) % 5) / 5) * 0.22, s: 0.8 + ((i * 3) % 4) / 6 }));
  // ein Lichtpunkt mit Hof: kleiner heller Kern, weicher Schein (Bloom), einmal gemalt
  let spotCv = null, ringCv = null;
  function spotSprite() {
    if (spotCv) return spotCv;
    const S = 64, c = (spotCv = makeCanvas(S, S));
    [c.width, c.height] = [S, S];
    const x = c.getContext("2d"), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.16, "rgba(255,252,244,0.95)");
    g.addColorStop(0.3, "rgba(255,240,225,0.35)");
    g.addColorStop(1, "rgba(255,230,210,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return c;
  }
  // dunkler Hof hinter der Kugel: trennt sie von hellen Strahlen und LED-Wänden
  function ringSprite() {
    if (ringCv) return ringCv;
    const S = 128, c = (ringCv = makeCanvas(S, S));
    [c.width, c.height] = [S, S];
    const x = c.getContext("2d"), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(0.5, "rgba(0,0,0,0.6)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return c;
  }
  // Drehung der Kugel (in der ruhigen Kamera-Art steht sie)
  const ballTurn = (st) => (st.view?.calm || st.paused ? 0 : st.t * 0.35);
  const spotCount = (st) => SPOT_BASE + (st.px?.kind === "drop" || st.px?.kind === "chorus" ? SPOTS.length - SPOT_BASE : Math.round((st.px?.energy || 0) * 4));
  function drawSpots(ctx, st, list, n, vw, vh, m, size, bright) {
    const sp = spotSprite(), turn = ballTurn(st), beat = Math.max(st.px?.accent || 0, st.px?.kickEnv || 0), fl = st.noFlash ? 0.5 : 1;
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < n; k++) {
      const s = list[k], a = s.a + turn, cz = Math.cos(a);
      if (cz < 0.08) continue;
      const sx = vw * (0.5 + Math.sin(a) * 0.62), sy = vh * s.y, rr = vh * size * s.s * (0.7 + cz * 0.6);
      ctx.globalAlpha = clamp(m * Math.min(1, cz * 1.6) * (bright + beat * 0.3) * fl, 0, 1);
      ctx.drawImage(sp, sx - rr, sy - rr, rr * 2, rr * 2);
    }
    ctx.globalAlpha = 1;
  }
  // Lichtpunkte über die Köpfe der Menge und die vorderen Flächen (nach der Menge gezeichnet, nur im Club)
  function drawBallSpots(ctx, st, v, layer, vw, vh, m) {
    if (m < 0.01 || v.decor !== "club") return;
    layer(1);
    drawSpots(ctx, st, CSPOTS, st.px?.kind === "drop" || st.px?.kind === "chorus" ? CSPOTS.length : 7, vw, vh, m, 0.02, 0.6);
  }
  function lanternSprite() {
    if (lanternCv) return lanternCv;
    const W = 64, H = 96;
    lanternCv = makeCanvas(W, H);
    [lanternCv.width, lanternCv.height] = [W, H];
    const x = lanternCv.getContext("2d"), g = x.createRadialGradient(W / 2, H * 0.55, 2, W / 2, H * 0.55, W * 0.5);
    g.addColorStop(0, "rgb(255,236,200)");
    g.addColorStop(0.6, "rgb(255,170,90)");
    g.addColorStop(1, "rgb(170,70,40)");
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(W / 2, H * 0.55, W * 0.42, H * 0.38, 0, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = "rgba(120,50,30,0.6)";
    x.lineWidth = 1.5;
    for (const k of [-0.2, 0, 0.2]) {
      x.beginPath();
      x.ellipse(W / 2, H * 0.55 + k * H, W * 0.42 * Math.sqrt(1 - (k / 0.38) ** 2 * 0.9), 2.5, 0, 0, Math.PI * 2);
      x.stroke();
    }
    x.fillStyle = "rgb(40,20,14)";
    x.fillRect(W * 0.36, H * 0.14, W * 0.28, H * 0.05);
    x.fillRect(W * 0.36, H * 0.91, W * 0.28, H * 0.05);
    return lanternCv;
  }
  function bannerSprite() {
    if (bannerCv) return bannerCv;
    const W = 80, H = 240;
    bannerCv = makeCanvas(W, H);
    [bannerCv.width, bannerCv.height] = [W, H];
    const x = bannerCv.getContext("2d");
    // Fahne: weiß (wird eingefärbt), unten ausgeschnitten, mit leichtem Faltenwurf
    x.fillStyle = "#fff";
    x.beginPath();
    x.moveTo(4, 8);
    x.lineTo(W - 4, 8);
    x.lineTo(W - 4, H - 4);
    x.lineTo(W / 2, H - 34);
    x.lineTo(4, H - 4);
    x.fill();
    x.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 5; i++) {
      const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
      g.addColorStop(0, "rgba(0,0,0,0.28)");
      g.addColorStop(0.5, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.18)");
      x.fillStyle = g;
      x.fillRect(i * 16, 0, 16, H);
    }
    x.globalCompositeOperation = "source-over";
    x.fillStyle = "rgb(30,26,34)";
    x.fillRect(0, 0, W, 10);
    return bannerCv;
  }
  // [x (Anteil), y (Anteil), Größe (Anteil der Höhe), Tiefe]
  const HANG = {
    club: [["ball", 0.27, 0.15, 0.13, 0.62]],
    beach: [["lantern", 0.12, 0.2, 0.06, 0.55], ["lantern", 0.3, 0.12, 0.05, 0.45], ["lantern", 0.7, 0.14, 0.05, 0.5], ["lantern", 0.9, 0.22, 0.07, 0.75]],
    rooftop: [["lantern", 0.1, 0.16, 0.06, 0.6], ["lantern", 0.32, 0.1, 0.045, 0.42], ["lantern", 0.68, 0.11, 0.05, 0.48], ["lantern", 0.88, 0.18, 0.07, 0.8]],
    towers: [["banner", 0.1, 0.06, 0.3, 0.55], ["banner", 0.27, 0.04, 0.22, 0.42], ["banner", 0.73, 0.04, 0.22, 0.42], ["banner", 0.9, 0.06, 0.3, 0.55]],
    stands: [["banner", 0.12, 0.05, 0.26, 0.5], ["banner", 0.88, 0.05, 0.26, 0.5]],
  };
  function drawHanging(ctx, st, v, layer, vw, vh, m) {
    if (m < 0.01) return;
    const list = HANG[v.decor];
    if (!list) return;
    const pal = st.pal, t = st.t, beat = Math.max(st.px?.accent || 0, st.px?.kickEnv || 0);
    for (let i = 0; i < list.length; i++) {
      const [kind, fx, fy, size, d] = list[i];
      layer(d);
      const H = vh * size, x = fx * vw, y = fy * vh + Math.sin(t * 0.7 + i) * vh * 0.004;
      // Schnur von oben
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.5 * m;
      ctx.fillStyle = "rgb(20,18,26)";
      ctx.fillRect(x - 0.75, -vh * 0.2, 1.5, y + vh * 0.2 - H * 0.5);
      if (kind === "ball") {
        const r = H / 2, fl = st.noFlash ? 0.5 : 1;
        // dunkler Hof zuerst (vor hellen Wänden und Strahlen hebt sich die Kugel so ab), darüber der farbige
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 0.75 * m;
        ctx.drawImage(ringSprite(), x - r * 1.75, y - r * 1.75, r * 3.5, r * 3.5);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp(m * (0.22 + beat * 0.2) * fl, 0, 1);
        ctx.drawImage(glowSprite(pal[0], true), x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
        // Drehung: Bild im Kreis (eine Plättchenbreite je Umlauf der Bilder)
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = m;
        ctx.drawImage(ballSprite(Math.floor(ballTurn(st) * 25.7) % BALL_F), x - r, y - r, r * 2, r * 2);
        // Farbe der Bühne spiegelt sich auf der Kugel
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.16 * m;
        ctx.drawImage(glowSprite(pal[1], true), x - r, y - r * 0.2, r * 2, r * 1.3);
        // Funkeln: immer nur wenige Plättchen zugleich, jedes kurz auf und ab
        const gs = glintSprite();
        for (let k = 0; k < GLINTS.length; k++) {
          const w = Math.sin(t * (1.7 + k * 0.23) + k * 2.1);
          if (w < 0.55) continue;
          const q = (w - 0.55) / 0.45, gr = r * (0.28 + q * 0.32 + beat * 0.15);
          ctx.globalAlpha = clamp(m * q * (0.7 + beat * 0.3) * fl, 0, 1);
          ctx.drawImage(gs, x + GLINTS[k][0] * r - gr, y + GLINTS[k][1] * r - gr, gr * 2, gr * 2);
        }
        // Lichtpunkte: ziehen über Rückwand und Dunst, drehen mit der Kugel (über die Menge: drawBallSpots)
        layer(0.2);
        drawSpots(ctx, st, SPOTS, spotCount(st), vw, vh, m, 0.016, 0.75);
      } else if (kind === "lantern") {
        const sp = lanternSprite(), W = (H * 64) / 96;
        ctx.globalAlpha = m;
        ctx.drawImage(sp, x - W / 2, y - H / 2, W, H);
        ctx.globalCompositeOperation = "lighter";
        const r = H * 1.3;
        ctx.globalAlpha = 0.35 * m;
        ctx.drawImage(glowSprite([255, 190, 120]), x - r, y - r, r * 2, r * 2);
      } else {
        const W = (H * 80) / 240, sway = Math.sin(t * 0.9 + i * 1.7) * 0.03;
        ctx.save();
        ctx.translate(x, y - H / 2);
        ctx.rotate(sway);
        ctx.globalAlpha = 0.85 * m;
        const pc = pal[i % 3];
        [dimC[0], dimC[1], dimC[2]] = [pc[0] * 0.55, pc[1] * 0.55, pc[2] * 0.55];
        ctx.drawImage(tintOf(bannerSprite(), dimC, 4 + i), -W / 2, 0, W, H);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
  }
  /* ---- Flug durch die Strahlen (view.fly): Staub und Konfetti, durch die die Kamera fliegt (strömen von der Mitte
     nach außen und werden dabei größer) */
  // (feste Menge, keine Anforderung je Bild; neu gesetzt wird nur, was hinten wieder anfängt)
  const FLY = Array.from({ length: 64 }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: Math.random(), sp: 0.5 + Math.random(), c: i % 4, conf: i % 3 === 0, spin: Math.random() * 6 }));
  // Bewegungsunschärfe: ein weißer Streif (vorn hell und rund, nach hinten auslaufend), wird eingefärbt und gedreht
  let streakCv = null;
  function streakSprite() {
    if (streakCv) return streakCv;
    const W = 128, H = 16, c = (streakCv = makeCanvas(W, H));
    [c.width, c.height] = [W, H];
    const x = c.getContext("2d"), img = x.createImageData(W, H), d = img.data;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / W, v = Math.abs(j / (H - 1) - 0.5) * 2, w = 0.25 + 0.75 * u, o = (j * W + i) * 4;
      const a = v < w ? (1 - (v / w) ** 2) * u ** 1.6 : 0;
      d[o] = d[o + 1] = d[o + 2] = 255;
      d[o + 3] = Math.round(a * 255);
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  const FLYW = [255, 236, 210];
  function drawFly(ctx, st, vw, vh, fly) {
    const dt = st.dt || 0.016;
    for (const p of FLY) {
      p.r += dt * p.sp * (0.25 + p.r * 1.4) * (fly > 0.01 ? 1 : 0);
      if (p.r > 1.25) [p.r, p.a] = [0.02 + Math.random() * 0.1, Math.random() * Math.PI * 2];
    }
    if (fly < 0.01) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    const cx = vw / 2, cy = vh * 0.42, R = Math.hypot(vw, vh) * 0.55, pal = st.pal, sc = Math.min(vw, vh * 1.6) / 1440;
    const sk = streakSprite(), beat = Math.max(st.px?.accent || 0, st.px?.kickEnv || 0), fl = st.noFlash ? 0.7 : 1;
    for (let i = 0; i < FLY.length; i++) {
      const p = FLY[i], ca = Math.cos(p.a), sa = Math.sin(p.a);
      const x = cx + ca * p.r * R, y = cy + sa * p.r * R * 0.8;
      // nah = groß: wächst mit dem Weg nach außen (die Kamera fliegt hindurch)
      const s = (3 + p.r * p.r * 34) * sc;
      // in den Strahlen (obere Hälfte, wo die Lichter hinunter scheinen) heller, mit dem Schlag ein wenig mehr
      const lit = (sa < 0 ? 1.35 : 0.9) * (1 + beat * 0.4) * fl;
      const A = clamp(fly * (0.18 + p.r * 0.55) * (1.25 - p.r) * lit, 0, 1);
      const col = p.c === 3 ? FLYW : pal[p.c];
      // Streif nach innen (woher es kommt); je schneller und näher, desto länger
      const len = s * (2.5 + p.sp * p.r * 9);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.a);
      ctx.globalAlpha = A * (p.conf ? 0.45 : 0.8);
      ctx.drawImage(tintOf(sk, col, 12 + (p.c % 4)), -len, -s * 0.45, len + s * 0.3, s * 0.9);
      if (p.conf) {
        // Konfetti: ein Plättchen, das sich dreht (kippt: mal breit, mal schmal)
        ctx.rotate(p.spin + p.r * 7);
        const k = 0.25 + 0.75 * Math.abs(Math.cos(p.spin * 2 + p.r * 11));
        ctx.globalAlpha = A;
        ctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
        ctx.fillRect(-s * 0.6, -s * 0.3 * k, s * 1.2, s * 0.6 * k);
      } else {
        ctx.globalAlpha = A;
        ctx.drawImage(glowSprite(col), -s, -s, s * 2, s * 2);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  /* ---- Linsenreflex: zieht die Kamera an einer hellen Lampe im Rig vorbei, ein feiner Streif und drei Geisterbilder
     (leise; ohne Blitze noch leiser) */
  function drawFlare(ctx, st, vw, vh, m, sx) {
    if (m < 0.05) return;
    const px = st.px || {}, k = clamp(1 - Math.abs(sx - vw / 2) / (vw * 0.35), 0, 1);
    const I = m * k * (0.35 + Math.max(px.accent || 0, px.kickEnv || 0) * 0.5) * (st.noFlash ? 0.5 : 1);
    if (I < 0.02) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    const sy = vh * 0.04, c = st.pal[1];
    // Streif: ein flach gezogener Leuchtpunkt
    ctx.globalAlpha = clamp(I * 0.55, 0, 1);
    [dimC[0], dimC[1], dimC[2]] = [(c[0] + 255) / 2, (c[1] + 255) / 2, (c[2] + 255) / 2];
    ctx.drawImage(glowSprite(dimC), sx - vw * 0.35, sy - vh * 0.012, vw * 0.7, vh * 0.024);
    // Geisterbilder auf der Linie durch die Bildmitte
    for (const [f, r, a] of [[0.55, 0.03, 0.2], [1.25, 0.05, 0.12], [1.7, 0.08, 0.07]]) {
      const gx = sx + (vw / 2 - sx) * f * 2, gy = sy + (vh / 2 - sy) * f * 2, R = vh * r;
      ctx.globalAlpha = clamp(I * a, 0, 1);
      ctx.drawImage(glowSprite(c, true), gx - R, gy - R, R * 2, R * 2);
    }
    ctx.globalAlpha = 1;
  }
  // Schwebeteilchen in vier Tiefen: fern (fein, dicht) … ganz nah (groß, weich, selten); dof macht ferne weicher
  const BANDS = [0.22, 0.55, 0.95, 1.55], COUNT = [44, 30, 18, 7];
  const parts = BANDS.map((d, b) => Array.from({ length: COUNT[b] }, (_, i) => ({ x: Math.random() * 1.5 - 0.25, y: Math.random() * 0.95, ph: Math.random() * 6.3, sp: 0.004 + Math.random() * 0.01, c: i % 4 })));
  const WARM = [255, 214, 170];
  function drawMotes(ctx, st, band, layer, vw, vh, m, dof = 0) {
    const d = BANDS[band], list = parts[band], t = st.t, dt = st.dt || 0.016, pal = st.pal;
    // (die Teilchen ziehen auch unsichtbar weiter – sonst stünden sie beim Einblenden alle am selben Fleck)
    for (const p of list) {
      p.x += p.sp * dt * (st.paused ? 0.2 : 1);
      if (p.x > 1.25) p.x -= 1.5;
    }
    if (m < 0.01) return;
    layer(d);
    ctx.globalCompositeOperation = "lighter";
    const dens = clamp(0.5 + (st.px?.energy || 0) * 0.5, 0, 1) * (st.paused ? 0.5 : 1) * m;
    const blurK = band === 0 ? 1 + dof * 1.5 : 1;
    const size = (2 + 26 * d * d) * (st.dpr || 1) * blurK, aBase = (band === 3 ? 0.06 : band === 2 ? 0.12 : 0.16) / blurK;
    for (const p of list) {
      const x = p.x * vw, y = (p.y + Math.sin(t * 0.3 + p.ph) * 0.01) * vh;
      const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + p.sp * 40) + p.ph);
      ctx.globalAlpha = clamp(aBase * tw * dens, 0, 1);
      ctx.drawImage(glowSprite(p.c === 3 ? WARM : pal[p.c]), x - size, y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  }
  /* ---- Verfolger (Halten auf dem Hintergrund, roomcam.js): ein Lichtkegel aus dem Rig über der Bühne auf die Stelle
     unter dem Zeiger, mit Staub im Kegel und einem Lichtkreis auf den Köpfen; der Rest des Raums tritt etwas zurück.
     Ruhiges, warmweißes Licht (kein Blitz), Kegel einmal vorgezeichnet */
  let coneCv = null;
  function coneSprite() {
    if (coneCv) return coneCv;
    const W = 96, H = 256;
    coneCv = makeCanvas(W, H);
    [coneCv.width, coneCv.height] = [W, H];
    const x = coneCv.getContext("2d"), img = x.createImageData(W, H), d = img.data;
    for (let j = 0; j < H; j++) {
      const v = j / (H - 1), half = 0.035 + v * 0.465;
      for (let i = 0; i < W; i++) {
        const u = Math.abs((i + 0.5) / W - 0.5) / half, o = (j * W + i) * 4;
        // weicher Rand, nahe der Lampe heller, unten läuft der Kegel in den Lichtkreis aus
        const a = u < 1 ? (1 - u * u) ** 1.3 * (0.3 + 0.7 * (1 - v) ** 1.5) * Math.min(1, v * 25) * (1 - 0.5 * smooth01((v - 0.8) / 0.2)) : 0;
        d[o] = d[o + 1] = d[o + 2] = 255;
        d[o + 3] = Math.round(a * 255);
      }
    }
    x.putImageData(img, 0, 0);
    return coneCv;
  }
  const smooth01 = (x) => {
    const t = clamp(x, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const SPOTC = [255, 244, 228], spotC = [255, 244, 228], SPOT_DUST = Array.from({ length: 9 }, (_, i) => ({ f: 0.18 + (i / 9) * 0.75, o: (((i * 37) % 11) / 11 - 0.5) * 0.7, ph: i * 1.7, s: 0.6 + ((i * 5) % 4) / 5 }));
  function drawSpot(ctx, st, vw, vh) {
    const v = st.view, a = v?.sa || 0;
    if (a < 0.005) return;
    const pal = st.pal, t = st.t, k = (st.px?.level ?? 3) >= 3 ? 1 : 0.8;
    for (let i = 0; i < 3; i++) spotC[i] = SPOTC[i] * 0.85 + pal[1][i] * 0.15;
    const tx = v.sx * vw, ty = v.sy * vh, ox = vw * (0.5 + (v.sx - 0.5) * 0.3), oy = -vh * 0.03;
    const dx = tx - ox, dy = ty - oy, L = Math.hypot(dx, dy) || 1, R = vh * 0.13;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // der Raum tritt zurück (ein Hauch dunkler), damit der Kegel trägt
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.2 * a;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalCompositeOperation = "lighter";
    // Kegel: vom Rig zur Stelle, unten so breit wie der Lichtkreis
    ctx.translate(ox, oy);
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    ctx.globalAlpha = clamp(0.42 * a * k, 0, 1);
    ctx.drawImage(tintOf(coneSprite(), spotC, 21), -R * 1.05, 0, R * 2.1, L);
    // Staub im Kegel: treibt langsam, blinkt nicht
    for (const p of SPOT_DUST) {
      const f = (p.f + t * 0.012 * p.s) % 1, w = 0.035 + f * 0.465, r = vh * 0.004 * (1 + f) * p.s;
      ctx.globalAlpha = clamp(a * 0.5 * (0.5 + 0.5 * Math.sin(t * 0.7 + p.ph)) * (1 - f * 0.6), 0, 1);
      ctx.drawImage(glowSprite(spotC), p.o * w * R * 2 + Math.sin(t * 0.4 + p.ph) * R * 0.08 - r * 2, f * L - r * 2, r * 4, r * 4);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Lichtkreis auf Köpfen und Boden (flach, weil schräg von oben), mit hellerem Kern
    ctx.globalAlpha = clamp(0.42 * a * k, 0, 1);
    ctx.drawImage(glowSprite(spotC, true), tx - R * 1.6, ty - R * 0.75, R * 3.2, R * 1.5);
    ctx.globalAlpha = clamp(0.14 * a * k, 0, 1);
    ctx.drawImage(glowSprite(spotC, true), tx - R * 0.9, ty - R * 0.4, R * 1.8, R * 0.8);
    ctx.restore();
  }
  return { drawNear, drawMotes, drawShafts, drawHanging, drawBallSpots, drawFly, drawFlare, drawSpot };
}

export { createDepthFx, NEAR };
