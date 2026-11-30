/* ---------------------------------------------------------------- 3D-Tiefe: Vordergrund und Schwebeteilchen */
// Für die 3D-Tiefe der Party (Einstellung „party3d“, roomcam.js → venue.js): was den Raum am stärksten als Raum
// zeigt – Dinge ganz nah vor der Kamera, die beim Fahren schnell vorbeiziehen und ein wenig verdecken (Boxentürme,
// Traversen, Pfeiler, Palmstämme, Laternen, Köpfe und Hände der vordersten Gäste), dunkel, im Gegenlicht der Bühne
// gesäumt und unscharf (einmal vorgezeichnet, weichgezeichnet); dazu Schwebeteilchen (Dunstflocken, Funken) in vier
// Tiefen, die beim Fahren verschieden schnell wandern. In Ruhe stehen die Vordergrund-Dinge nur am äußersten Rand –
// Cover, Liedtext und Knöpfe bleiben frei. Keine Speicheranforderung je Bild: Bilder und Teilchen liegen bereit.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Vordergrund je Ort: [Art, Seite (−1 links, 1 rechts), Höhe (Anteil der Bildhöhe), Tiefe]
const NEAR = {
  club: [["speaker", -1, 0.62, 1.7], ["speaker", 1, 0.62, 1.7], ["heads", 1, 0.42, 1.45]],
  warehouse: [["pillar", -1, 1.2, 1.8], ["truss", 1, 1.2, 1.6], ["heads", -1, 0.42, 1.45]],
  festival: [["truss", -1, 1.25, 1.65], ["truss", 1, 1.25, 1.65], ["heads", 1, 0.42, 1.45]],
  stadium: [["truss", 1, 1.25, 1.65], ["heads", -1, 0.42, 1.45], ["heads", 1, 0.42, 1.5]],
  beach: [["palm", -1, 1.3, 1.75], ["heads", 1, 0.42, 1.45]],
  forest: [["trunk", -1, 1.3, 1.8], ["trunk", 1, 1.3, 1.9], ["heads", 1, 0.42, 1.45]],
  rooftop: [["lamp", -1, 1.1, 1.7], ["heads", 1, 0.42, 1.45]],
  neon: [["lamp", 1, 1.1, 1.7], ["pillar", -1, 1.2, 1.8]],
  cathedral: [["pillar", -1, 1.3, 1.75], ["pillar", 1, 1.3, 1.75]],
  hall: [["pillar", -1, 1.3, 1.75], ["pillar", 1, 1.3, 1.75]],
  jazzbar: [["lamp", -1, 0.9, 1.6], ["heads", 1, 0.42, 1.45]],
  pub: [["pillar", -1, 1.2, 1.7], ["heads", 1, 0.42, 1.45]],
  cellar: [["pillar", -1, 1.2, 1.75], ["pillar", 1, 1.2, 1.75]],
  home: [["lamp", 1, 0.95, 1.6]],
  space: [["heads", -1, 0.42, 1.45], ["heads", 1, 0.42, 1.5]],
  desert: [["heads", -1, 0.42, 1.45], ["heads", 1, 0.42, 1.5]],
  skihut: [["trunk", -1, 1.2, 1.75], ["heads", 1, 0.42, 1.45]],
};
const SW = 160, SH = 480;

function createDepthFx(makeCanvas, glowSprite) {
  const sprites = {};
  // Form einer Art als weiße Maske (oben schmal genug, dass der Saum oben und innen sitzt)
  function shape(x, kind) {
    x.fillStyle = "#fff";
    x.strokeStyle = "#fff";
    x.lineCap = "round";
    const W = SW, H = SH;
    if (kind === "speaker") {
      for (let k = 0; k < 3; k++) {
        const y0 = H - (k + 1) * (H / 3.2);
        x.fillRect(W * 0.18, y0, W * 0.64, H / 3.2 - 6);
      }
    } else if (kind === "truss") {
      x.lineWidth = 9;
      x.beginPath();
      for (const bx of [W * 0.3, W * 0.7]) [x.moveTo(bx, 0), x.lineTo(bx, H)];
      for (let y = 0; y < H; y += 40) [x.moveTo(W * 0.3, y), x.lineTo(W * 0.7, y + 40)];
      x.stroke();
    } else if (kind === "pillar") {
      x.fillRect(W * 0.2, 30, W * 0.6, H - 30);
      x.fillRect(W * 0.1, 18, W * 0.8, 26);
    } else if (kind === "palm" || kind === "trunk") {
      x.lineWidth = kind === "palm" ? 22 : 30;
      x.beginPath();
      x.moveTo(W * 0.45, H);
      x.quadraticCurveTo(W * 0.4, H * 0.45, W * (kind === "palm" ? 0.7 : 0.5), 30);
      x.stroke();
      if (kind === "palm") for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + (k - 3) * 0.5, cx = W * 0.7, cy = 34;
        x.beginPath();
        x.moveTo(cx, cy);
        x.quadraticCurveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60 - 10, cx + Math.cos(a) * 110, cy + Math.sin(a) * 110 + 40);
        x.lineWidth = 10;
        x.stroke();
      }
      else {
        x.lineWidth = 9;
        for (const [y, s] of [[H * 0.35, 1], [H * 0.55, -1], [H * 0.2, -1]]) {
          x.beginPath();
          x.moveTo(W * 0.47, y);
          x.lineTo(W * 0.47 + s * 60, y - 50);
          x.stroke();
        }
      }
    } else if (kind === "lamp") {
      x.fillRect(W * 0.46, 40, 12, H - 40);
      x.beginPath();
      x.ellipse(W * 0.5, 40, 34, 18, 0, 0, Math.PI * 2);
      x.fill();
    } else {
      // Köpfe und Schultern der vordersten Gäste, eine Hand mit Handy
      for (const [cx, s] of [[0.28, 1], [0.7, 0.9]]) {
        const X = W * cx;
        x.beginPath();
        x.ellipse(X, H - 200 * s, 30 * s, 36 * s, 0, 0, Math.PI * 2);
        x.fill();
        x.beginPath();
        x.moveTo(X - 75 * s, H);
        x.quadraticCurveTo(X - 70 * s, H - 150 * s, X, H - 160 * s);
        x.quadraticCurveTo(X + 70 * s, H - 150 * s, X + 75 * s, H);
        x.fill();
      }
      x.lineWidth = 14;
      x.beginPath();
      x.moveTo(W * 0.62, H - 200);
      x.quadraticCurveTo(W * 0.66, H - 300, W * 0.6, H - 380);
      x.stroke();
      x.fillRect(W * 0.55, H - 420, 20, 34);
    }
  }
  // Körper (fast schwarz) und Saum (weiß, wird eingefärbt), beide weichgezeichnet – einmal je Art
  function sprite(kind) {
    if (sprites[kind]) return sprites[kind];
    const mask = makeCanvas(SW, SH);
    [mask.width, mask.height] = [SW, SH];
    shape(mask.getContext("2d"), kind);
    const blur = (src, px) => {
      const c = makeCanvas(SW, SH);
      [c.width, c.height] = [SW, SH];
      const x = c.getContext("2d");
      x.filter = `blur(${px}px)`;
      x.drawImage(src, 0, 0);
      x.filter = "none";
      return c;
    };
    // Körper: Maske dunkel eingefärbt
    const body = blur(mask, 5), bx = body.getContext("2d");
    bx.globalCompositeOperation = "source-in";
    bx.fillStyle = "rgb(6,5,12)";
    bx.fillRect(0, 0, SW, SH);
    // Saum: Maske minus nach unten-außen versetzte Maske = heller Rand oben und zur Mitte
    const rim = makeCanvas(SW, SH);
    [rim.width, rim.height] = [SW, SH];
    const rx = rim.getContext("2d");
    rx.drawImage(mask, 0, 0);
    rx.globalCompositeOperation = "destination-out";
    rx.drawImage(mask, 0, 7);
    const rimB = blur(rim, 3);
    return (sprites[kind] = { body, rim: rimB, tint: makeCanvas(SW, SH), key: "" });
  }
  function tinted(s, c) {
    const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    if (s.key === k) return s.tint;
    s.key = k;
    [s.tint.width, s.tint.height] = [SW, SH];
    const x = s.tint.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(s.rim, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${(c[0] + 255) >> 1},${(c[1] + 255) >> 1},${(c[2] + 255) >> 1})`;
    x.fillRect(0, 0, SW, SH);
    x.globalCompositeOperation = "source-over";
    return s.tint;
  }
  // Vordergrund eines Orts zeichnen; layer(d) setzt die Kamera für die Tiefe d
  function drawNear(ctx, st, v, layer, vw, vh) {
    const list = NEAR[v.decor === "towers" ? "festival" : v.decor === "stands" ? "stadium" : v.decor === "fairy" ? "home" : v.decor];
    if (!list) return;
    const pal = st.pal, glow = Math.max(st.px?.accent || 0, (st.px?.kickEnv || 0) * (st.px?.energy || 0));
    for (let i = 0; i < list.length; i++) {
      const [kind, side, hFrac, d] = list[i];
      layer(d);
      const s = sprite(kind), H = vh * hFrac, W = (H * SW) / SH;
      // am äußersten Rand: höchstens ein knappes Zehntel der Breite ragt ins Bild
      const heads = kind === "heads";
      const x = side < 0 ? -W * (heads ? 0.3 : 0.52) : vw - W * (heads ? 0.7 : 0.48), y = vh - H + (heads ? H * 0.12 : 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.96;
      if (side > 0) {
        ctx.save();
        ctx.translate(x + W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(s.body, 0, y, W, H);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp(0.7 + glow * 0.3, 0, 1);
        ctx.drawImage(tinted(s, pal[i % 3]), 0, y, W, H);
        ctx.restore();
      } else {
        ctx.drawImage(s.body, x, y, W, H);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp(0.7 + glow * 0.3, 0, 1);
        ctx.drawImage(tinted(s, pal[i % 3]), x, y, W, H);
      }
      // Laterne: ihr Licht leuchtet
      if (kind === "lamp") {
        const r = W * 0.5, lx = side < 0 ? x + W * 0.5 : x + W * 0.5, ly = y + (40 / SH) * H;
        ctx.globalAlpha = 0.55;
        ctx.drawImage(glowSprite([255, 200, 140]), lx - r, ly - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
  }
  // Schwebeteilchen in vier Tiefen: fern (fein, dicht) … ganz nah (groß, weich, selten)
  const BANDS = [0.22, 0.55, 0.95, 1.55], COUNT = [44, 30, 18, 7];
  const parts = BANDS.map((d, b) => Array.from({ length: COUNT[b] }, (_, i) => ({ x: Math.random() * 1.5 - 0.25, y: Math.random() * 0.95, ph: Math.random() * 6.3, sp: 0.004 + Math.random() * 0.01, c: i % 4 })));
  const WARM = [255, 214, 170];
  function drawMotes(ctx, st, band, layer, vw, vh) {
    const d = BANDS[band], list = parts[band], t = st.t, dt = st.dt || 0.016, pal = st.pal;
    layer(d);
    ctx.globalCompositeOperation = "lighter";
    const dens = clamp(0.5 + (st.px?.energy || 0) * 0.5, 0, 1) * (st.paused ? 0.5 : 1);
    const size = (2 + 26 * d * d) * (st.dpr || 1), aBase = band === 3 ? 0.06 : band === 2 ? 0.12 : 0.16;
    for (const p of list) {
      p.x += p.sp * dt * (st.paused ? 0.2 : 1);
      if (p.x > 1.25) p.x -= 1.5;
      const x = p.x * vw, y = (p.y + Math.sin(t * 0.3 + p.ph) * 0.01) * vh;
      const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + p.sp * 40) + p.ph);
      ctx.globalAlpha = clamp(aBase * tw * dens, 0, 1);
      ctx.drawImage(glowSprite(p.c === 3 ? WARM : pal[p.c]), x - size, y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  }
  return { drawNear, drawMotes };
}

export { createDepthFx, NEAR };
