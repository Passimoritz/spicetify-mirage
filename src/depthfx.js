/* ---------------------------------------------------------------- 3D-Tiefe: Vordergrund und Schwebeteilchen */
// Für die 3D-Tiefe der Party (Einstellung „party3d“, roomcam.js → venue.js): was den Raum am stärksten als Raum
// zeigt – Dinge ganz nah vor der Kamera, die beim Fahren schnell vorbeiziehen und ein wenig verdecken: ein
// Boxenturm mit Membranringen, eine Traverse als Gitter mit Diagonalen und Knoten, ein Pfeiler mit Kapitell, eine
// Palme mit Wedeln, ein Stamm mit Ästen, eine Laterne mit leuchtendem Glas, und die Köpfe und Hände der vordersten
// Gäste. Fast schwarz, mit einem schmalen Lichtsaum in der Bühnenfarbe nur auf der Seite zur Bühne, unscharf
// (einmal vorgezeichnet und weichgezeichnet) und ein wenig im Dunst. Dazu Schwebeteilchen in vier Tiefen.
// Beides blendet nur ein, während die Kamera aus der Ruhelage fährt (m = 0 … 1): in Ruhe ist das Bild genau die
// gewohnte flache Bühne. Keine Speicheranforderung je Bild: Bilder und Teilchen liegen bereit.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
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
  // Vordergrund eines Orts zeichnen; layer(d) setzt die Kamera für die Tiefe d; m = Einblendung (0 = Ruhelage)
  function drawNear(ctx, st, v, layer, vw, vh, m) {
    if (m < 0.01) return;
    const list = NEAR[v.decor === "towers" ? "festival" : v.decor === "stands" ? "stadium" : v.decor === "fairy" ? "home" : v.decor];
    if (!list) return;
    const pal = st.pal, px = st.px || {}, glow = Math.max(px.accent || 0, (px.kickEnv || 0) * (px.energy || 0));
    // Wippen der vordersten Gäste im Takt (wie die Menge: auf dem Schlag tief)
    const ph = ((px.phase ?? 0) % 1 + 1) % 1, bob = st.paused ? 0 : (1 - Math.cos(ph * Math.PI * 2)) * 0.5 * (0.4 + (px.energy || 0) * 0.6);
    for (let i = 0; i < list.length; i++) {
      const [kind, side, hFrac, d] = list[i];
      layer(d);
      const s = sprite(kind), heads = kind === "heads";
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
      layer(2.3);
      const s = sprite("heads"), H = vh * 0.78, W = (H * s.W) / s.H, x = -W * 0.18, y = vh - H * 0.86 + bob * H * 0.03;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(0.3 * fg, 0, 1);
      ctx.drawImage(glowSprite(pal[0], true), x, y - H * 0.25, W * 1.1, H);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.98 * fg;
      ctx.drawImage(s.body, x, y, W, H);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35 * fg;
      ctx.drawImage(tinted(s, pal[1]), x, y, W, H);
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
    const pal = st.pal, e = st.px?.energy || 0, sp = shaftSprite();
    for (let i = 0; i < SHAFTS.length; i++) {
      const [fx, d] = SHAFTS[i];
      layer(d);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(0.1 * m * (0.6 + e * 0.5), 0, 1);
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
  let ballCv = null, lanternCv = null, bannerCv = null;
  function ballSprite() {
    if (ballCv) return ballCv;
    const S = 128;
    ballCv = makeCanvas(S, S);
    [ballCv.width, ballCv.height] = [S, S];
    const x = ballCv.getContext("2d"), r = S / 2 - 2;
    // Kugel aus Spiegelplättchen: Raster auf der Kugel, jedes Plättchen etwas anders hell
    let seed = 17;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let j = -r; j < r; j += 7) for (let i = -r; i < r; i += 7) {
      const q = Math.hypot(i + 3.5, j + 3.5);
      if (q > r) continue;
      const z = Math.sqrt(1 - (q / r) ** 2), l = 40 + 150 * z * (0.5 + 0.5 * rnd());
      x.fillStyle = `rgb(${l | 0},${l | 0},${(l + 12) | 0})`;
      x.fillRect(S / 2 + i, S / 2 + j, 6, 6);
    }
    return ballCv;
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
    club: [["ball", 0.3, 0.13, 0.075, 0.62]],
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
        const sp = ballSprite(), r = H / 2, rot = (t * 0.6) % 1;
        ctx.globalAlpha = m;
        ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
        // Glanzpunkte wandern mit der Drehung
        ctx.globalCompositeOperation = "lighter";
        for (let k = 0; k < 5; k++) {
          const a = (k / 5 + rot) * Math.PI * 2, gx = x + Math.cos(a) * r * 0.6, gy = y + Math.sin(a * 1.3) * r * 0.5, gr = r * (0.18 + beat * 0.2);
          ctx.globalAlpha = clamp(m * (0.35 + beat * 0.5) * (0.5 + 0.5 * Math.cos(a)), 0, 1);
          ctx.drawImage(glowSprite(k % 2 ? [255, 255, 255] : pal[k % 3]), gx - gr, gy - gr, gr * 2, gr * 2);
        }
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
  const FLY = Array.from({ length: 48 }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: Math.random(), sp: 0.5 + Math.random(), c: i % 4, conf: i % 3 === 0 }));
  function drawFly(ctx, st, vw, vh, fly) {
    const dt = st.dt || 0.016;
    for (const p of FLY) {
      p.r += dt * p.sp * (0.25 + p.r * 1.4) * (fly > 0.01 ? 1 : 0);
      if (p.r > 1.25) [p.r, p.a] = [0.02 + Math.random() * 0.1, Math.random() * Math.PI * 2];
    }
    if (fly < 0.01) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    const cx = vw / 2, cy = vh * 0.42, R = Math.hypot(vw, vh) * 0.55, pal = st.pal;
    for (const p of FLY) {
      const x = cx + Math.cos(p.a) * p.r * R, y = cy + Math.sin(p.a) * p.r * R * 0.8, s = (2 + p.r * p.r * 22) * (st.dpr || 1);
      ctx.globalAlpha = clamp(fly * (0.08 + p.r * 0.35) * (1.2 - p.r), 0, 1);
      if (p.conf) {
        ctx.fillStyle = `rgb(${pal[p.c % 3][0] | 0},${pal[p.c % 3][1] | 0},${pal[p.c % 3][2] | 0})`;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.a + p.r * 6);
        ctx.fillRect(-s * 0.5, -s * 0.25, s, s * 0.5);
        ctx.restore();
      } else ctx.drawImage(glowSprite(p.c === 3 ? [255, 230, 200] : pal[p.c]), x - s, y - s, s * 2, s * 2);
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
  return { drawNear, drawMotes, drawShafts, drawHanging, drawFly, drawFlare };
}

export { createDepthFx, NEAR };
