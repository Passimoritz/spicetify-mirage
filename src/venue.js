/* ---------------------------------------------------------------- Party-Location */
// Bühnenlicht, Dekor und Publikum des Party-Modus – ohne Zugriff auf Spotify oder das Fenster, darum läuft
// dasselbe Modul im Hintergrund-Thread (eigenes OffscreenCanvas, venue-worker.js) und, wo das nicht geht,
// im Hauptfenster. Jedes Bild bekommt seinen Zustand als „st“ (Takt, Energie, Farben, Kamera …) mitgeteilt.
import { createShow, BEAM_W, BEAM_H, beamFall, beamBody, beamCore } from "./show.js";
import { createFlashCap } from "./flashcap.js";
import { kin, kinSet } from "./styles.js";
import { createCrowdMind, dance, jumps, armsUp } from "./crowd.js";
import { createStageFx, createReactFx } from "./stagefx.js";
import { createInstFx } from "./instfx.js";
import { addStops } from "./fxenv.js";
import { paintMoon, paintPlanet } from "./moon.js";
import { createDepthFx } from "./depthfx.js";
import { WAVE_V, SWEEP_V, WAVE_D0 } from "./roomcam.js";
import { clamp } from "./num.js";

const rgbaF = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(4)})`;
// Abfall eines Kegels: wie vorher (Mitte ~35 %), nur glatt statt in zwei geraden Stücken
const coneFall = (u) => (1 - u) ** 1.6;
const smoothstep = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// Messung (tools/party-perf.js): Zeit je Ebene, neue Leuchtbilder, Körperbilder und Canvas – nur mit st.prof,
// sonst kostet sie nichts (ein Vergleich je Ebene)
const PROF = ["stage", "rig", "decor", "inst", "fx", "sfx", "fog", "drones", "crowd", "reacts", "fade"];
function createVenue(mkCanvas) {
  let vw = 0, vh = 0;
  const prof = { on: false, ms: new Float64Array(PROF.length), n: 0, glowMiss: 0, bodyMiss: 0, canvases: 0, t: 0 };
  const makeCanvas = (w, h) => (prof.canvases++, mkCanvas(w, h));
  const lap = (k) => {
    if (!prof.on) return;
    const n = performance.now();
    prof.ms[k] += n - prof.t;
    prof.t = n;
  };
  // Bühnenlicht: jedes Genre hat seine eigene Lichtsprache. Alles mit „lighter“ – Licht addiert sich wie echtes.
  // Leuchtpunkt-Bild je Farbe, einmal gerendert: 90 Discokugel-Punkte kosten dann nur drawImage
  // Zwei Größen: 64 px für kleine Punkte, 256 px für große Scheine (Bodenlicht, Rückwand – bis ~1000 px gestreckt).
  // Der Abfall wird je Pixel gerechnet (statt 3 Verlaufsstufen, die gestreckt als Ringe sichtbar wurden) und leicht
  // verrauscht (Dithering): 8-Bit-Deckkraft zeigt bei schwachem Licht sonst Stufen. Die Form entsteht einmal als
  // weiße Maske, je Farbe wird sie nur eingefärbt (source-in) – ein neues Leuchtbild kostet so fast nichts.
  // Zuletzt benutzte bleiben (statt den Speicher ab 25 Bildern ganz zu leeren – das traf genau den Szenenwechsel).
  const glowSmall = new Map(), glowBig = new Map(), masks = {};
  function glowMask(size, core) {
    const key = size + (core ? "c" : "");
    if (masks[key]) return masks[key];
    const cv = makeCanvas(size, size);
    cv.width = cv.height = size;
    const x = cv.getContext("2d"), img = x.createImageData(size, size), d = img.data, h = size / 2;
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const u = Math.min(1, Math.hypot(i + 0.5 - h, j + 0.5 - h) / h);
        // Schein: weich nach außen, am Rand flach (kein Knick); Kern: weißer Punkt in der Mitte
        const w = Math.max(0, 1 - u / 0.3), a = core ? w * w * (3 - 2 * w) : Math.min(0.8, 1.15 * (1 - u) * (1 - u * u));
        const o = (j * size + i) * 4;
        d[o] = d[o + 1] = d[o + 2] = 255;
        // Dithering: ±1 Stufe Dreiecksrauschen, nur wo überhaupt Licht ist
        d[o + 3] = a > 0 ? Math.max(0, Math.min(255, Math.round(a * 255 + rnd() + rnd() - 1))) : 0;
      }
    }
    x.putImageData(img, 0, 0);
    return (masks[key] = cv);
  }
  function glowSprite(c, big) {
    // auf 4er-Stufen gerastert (gleitende Farben brauchen sonst in jedem Bild ein neues Leuchtbild)
    const k = c.map((v) => Math.max(0, Math.min(255, Math.round(v / 4) * 4))).join(",");
    const map = big ? glowBig : glowSmall, size = big ? 256 : 64;
    let cv = map.get(k);
    if (cv) {
      // zuletzt benutzt ans Ende (voll → das am längsten unbenutzte fliegt zuerst hinaus)
      map.delete(k);
      map.set(k, cv);
      return cv;
    }
    prof.glowMiss++;
    // voll: das am längsten unbenutzte Canvas für die neue Farbe wiederverwenden
    if (map.size >= (big ? 16 : 64)) {
      const old = map.keys().next().value;
      cv = map.get(old);
      map.delete(old);
    } else {
      cv = makeCanvas(size, size);
      cv.width = cv.height = size;
    }
    const x = cv.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(glowMask(size, false), 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${k})`;
    x.fillRect(0, 0, size, size);
    x.globalCompositeOperation = "source-over";
    x.drawImage(glowMask(size, true), 0, 0);
    map.set(k, cv);
    return cv;
  }
  // neue Songfarben: die Leuchtbilder der drei Lichtfarben vorab bereitlegen (nicht erst im Szenenwechsel) – aber erst,
  // wenn die Farben eine halbe Sekunde stehen: gleiten sie (Melodie, Übergänge), wären die meisten vorab gemalten
  // Bilder (sechs je neuer Farbe, drei davon 256 px) schon veraltet, bevor sie jemand braucht (tools/party-perf.js)
  let warmKey = "", warmSeen = "", warmAt = 0;
  function warmGlows(pal, t) {
    const p0 = pal[0], p1 = pal[1], p2 = pal[2];
    const k = (p0[0] >> 2) + "," + (p0[1] >> 2) + "," + (p0[2] >> 2) + "|" + (p1[0] >> 2) + "," + (p1[1] >> 2) + "," + (p1[2] >> 2) + "|" + (p2[0] >> 2) + "," + (p2[1] >> 2) + "," + (p2[2] >> 2);
    if (k === warmKey) return;
    if (k !== warmSeen) [warmSeen, warmAt] = [k, t];
    if (t - warmAt < 0.5) return;
    warmKey = k;
    for (const c of pal) {
      glowSprite(c);
      glowSprite(c, true);
    }
  }
  // Blitz-Schranke der Bühne (zweite Sicherung neben dem Budget des Hauptthreads, flashcap.js): Stroboskop, Blinder,
  // Gitarrenblitze und die Blitze der Bühnenbilder zünden nur mit Freigabe (st.flashGo) UND durch diese Schranke –
  // zusammen höchstens drei pro Sekunde, auch wenn eine Freigabe einmal doppelt ankommt
  // Strahl-Bilder der Moving Heads (show.js): die Form eines Strahls im Dunst wird einmal je Pixel gerechnet (Körper
  // mit weichem Rand, dazu der helle Kern), je Farbe nur eingefärbt – ein Kopf kostet dann ein bis zwei drawImage statt
  // dreier Verläufe je Bild. Farben in 16er-Stufen (show.js), die zuletzt benutzten 64 bleiben (ein Farbprogramm kehrt alle paar Takte zu denselben Farben zurück).
  const beams = new Map();
  let beamTmp = null;
  function beamMask(core) {
    const key = core ? "beamC" : "beamB";
    if (masks[key]) return masks[key];
    const cv = makeCanvas(BEAM_W, BEAM_H);
    cv.width = BEAM_W;
    cv.height = BEAM_H;
    const x = cv.getContext("2d"), img = x.createImageData(BEAM_W, BEAM_H), d = img.data, h = BEAM_H / 2;
    let seed = 4711;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let j = 0; j < BEAM_H; j++) {
      for (let i = 0; i < BEAM_W; i++) {
        // am Kopf ist der Kegel schmaler als ein Pixel: dort zählt die Fläche, die er vom Pixel bedeckt
        const u = (i + 0.5) / BEAM_W, half = h * u, v = (j + 0.5 - h) / Math.max(0.75, half);
        const a = Math.abs(v) < 1 ? beamFall(u) * (core ? 0.55 * beamCore(v) : beamBody(v)) * Math.min(1, half / 0.75) : 0;
        const o = (j * BEAM_W + i) * 4;
        d[o] = d[o + 1] = d[o + 2] = 255;
        d[o + 3] = a > 0 ? Math.max(0, Math.min(255, Math.round(a * 255 + rnd() + rnd() - 1))) : 0;
      }
    }
    x.putImageData(img, 0, 0);
    return (masks[key] = cv);
  }
  function beamSprite(c, core) {
    const k = (((c[0] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[2] >> 3)) * 2 + (core ? 1 : 0);
    let cv = beams.get(k);
    if (cv) {
      beams.delete(k);
      beams.set(k, cv);
      return cv;
    }
    prof.glowMiss++;
    if (beams.size >= 64) {
      const old = beams.keys().next().value;
      cv = beams.get(old);
      beams.delete(old);
    } else {
      cv = makeCanvas(BEAM_W, BEAM_H);
      cv.width = BEAM_W;
      cv.height = BEAM_H;
    }
    const x = cv.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(beamMask(false), 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
    x.fillRect(0, 0, BEAM_W, BEAM_H);
    if (core) {
      // Kern: zur Hälfte ins Weiße gemischt, als Licht dazu
      if (!beamTmp) {
        beamTmp = makeCanvas(BEAM_W, BEAM_H);
        beamTmp.width = BEAM_W;
        beamTmp.height = BEAM_H;
      }
      const y = beamTmp.getContext("2d");
      y.globalCompositeOperation = "copy";
      y.drawImage(beamMask(true), 0, 0);
      y.globalCompositeOperation = "source-in";
      y.fillStyle = `rgb(${(c[0] + 255) >> 1},${(c[1] + 255) >> 1},${(c[2] + 255) >> 1})`;
      y.fillRect(0, 0, BEAM_W, BEAM_H);
      x.globalCompositeOperation = "lighter";
      x.drawImage(beamTmp, 0, 0);
    }
    x.globalCompositeOperation = "source-over";
    beams.set(k, cv);
    return cv;
  }
  // Dunstband: ein senkrechter Verlauf (oben aus, zur Mitte dichter, unten etwas lichter), je Farbe einmal gemalt und
  // dann nur gestreckt – für den Dunst zwischen den Reihen der Menge und die Rückwand (kein Verlauf je Bild)
  const bands = new Map();
  function bandSprite(c) {
    const k = ((c[0] >> 3) << 10) | ((c[1] >> 3) << 5) | (c[2] >> 3);
    let cv = bands.get(k);
    if (cv) {
      bands.delete(k);
      bands.set(k, cv);
      return cv;
    }
    prof.glowMiss++;
    if (bands.size >= 12) {
      const old = bands.keys().next().value;
      cv = bands.get(old);
      bands.delete(old);
    } else {
      cv = makeCanvas(2, 64);
      cv.width = 2;
      cv.height = 64;
    }
    const x = cv.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 64);
    for (let i = 0; i <= 8; i++) {
      const u = i / 8, w = u / 0.55, a = u < 0.55 ? w * w * (3 - 2 * w) : 1 - 0.3 * ((u - 0.55) / 0.45);
      g.addColorStop(u, rgbaF(c, a));
    }
    x.globalCompositeOperation = "copy";
    x.fillStyle = g;
    x.fillRect(0, 0, 2, 64);
    x.globalCompositeOperation = "source-over";
    bands.set(k, cv);
    return cv;
  }
  const flashCap = createFlashCap();
  const show = createShow(glowSprite, flashCap, beamSprite);
  // Szenarien (scenarios.js → stagefx.js): Bühnenbilder auf gesungene Wörter und Momente der Musik
  const sfx = createStageFx(glowSprite, flashCap);
  // Reaktionen der Gäste (Lichtzeichen aus der Menge, stagefx.js)
  const rfx = createReactFx(glowSprite, makeCanvas);
  // Bilder der Klang-Detektoren (weitere Instrumente und Soundeffekte, instfx.js)
  const ifx = createInstFx(glowSprite);
  // ein Wort wie „jump“ lässt die Menge springen (0..1, gilt für dieses Bild)
  let wordJump = 0;
  let disco = null, tunnel = [];
  // Szenenwechsel der Lichtregie: das alte Bühnenlicht blendet aus, während das neue einblendet (nur für die
  // Dauer des Übergangs werden beide gezeichnet)
  function drawStage(ctx, pal, px, rgba, cx, cy, R, dpr, dt, st, v) {
    const now = px.P.spot, old = px.spot2 || now, sx = px.sx ?? 1;
    if (sx < 1 && old !== now) drawSpot(old, 1 - sx, ctx, pal, px, rgba, cx, cy, R, dpr, dt, st, v);
    drawSpot(now, old !== now ? sx : 1, ctx, pal, px, rgba, cx, cy, R, dpr, dt, st, v);
  }
  function drawSpot(kind, k, ctx, pal, px, rgba, cx, cy, R, dpr, dt, st, v) {
    // t = Bewegungsuhr der Lichtregie (im Break langsamer, im Drop schneller, ohne Sprung), sonst die Uhrzeit
    const t = px.mt ?? st.t, far = Math.hypot(vw, vh) * 1.1;
    const beat = px.accent, vis = k * clamp(1 - px.low * 0.8, 0.15, 1) * (px.level >= 3 ? 1 : 0.6) * (v?.spot ?? 1);
    if (vis < 0.01) return;
    // was welches Licht treibt: Boden = Kick, Spots von oben = Snare, Glitzern/Scanner = Hi-Hats
    // (Boden: auch der gehaltene Bass – eine Bass-Linie oder 808 hält das Bodenlicht, statt nach 0,14 s zu verlöschen)
    const kickL = Math.max(beat, px.kickEnv, (px.bass || 0) * 0.6), snareL = Math.max(beat * 0.8, px.snareEnv), hatL = Math.max(beat * 0.6, px.hatEnv);
    // Kegelbreite nach der Stimmung: zärtlich weit und weich, aggressiv eng gebündelt
    const spread = px.spread ?? 1;
    const cone = (sx, sy, a, wd0, c, al, reach = far) => {
      const wd = wd0 * spread;
      // viele Stufen statt drei: der Abfall bleibt glatt (sonst zeigen breite Kegel Stufen im Licht)
      const g = addStops(ctx.createRadialGradient(sx, sy, 0, sx, sy, reach), c, al, coneFall, 8, rgbaF);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a - wd) * reach, sy + Math.sin(a - wd) * reach);
      ctx.lineTo(sx + Math.cos(a + wd) * reach, sy + Math.sin(a + wd) * reach);
      ctx.closePath();
      ctx.fill();
    };
    switch (kind) {
      case "cross": {
        // Rave: zwei Kegel aus den unteren Ecken kreuzen sich – im Aufbau immer schneller, beim Drop weit offen
        const sp = 0.6 + px.energy * 0.8 + px.build * 3;
        const al = (0.05 + beat * 0.2 + px.drop * 0.12) * vis;
        for (const [sx, dir, c] of [[0, 1, pal[1]], [vw, -1, pal[2]]]) {
          cone(sx, vh, -Math.PI / 2 + dir * (0.45 + 0.4 * Math.sin(t * sp * dir + px.spin * 0.3)), 0.07 + px.drop * 0.07, c, al);
        }
        break;
      }
      case "top": {
        // Rock: harte, warmweiße Bühnenspots von oben – die Snare auf 2 und 4 reißt sie auf
        const al = (0.06 + snareL * 0.3) * vis;
        const warm = (c) => [0, 1, 2].map((k) => Math.round(c[k] * 0.55 + [255, 236, 210][k] * 0.45));
        for (const [sx, dir, c] of [[vw * 0.18, 1, pal[0]], [vw * 0.82, -1, pal[2]]]) {
          cone(sx, 0, Math.PI / 2 - dir * (0.25 + 0.18 * Math.sin(t * 0.7 + dir)), 0.16, warm(c), al, vh * 1.25);
        }
        break;
      }
      case "floor": {
        // Bass: Licht quillt vom Boden hoch, schwer auf 1 und 3, mit langem Nachhall
        const al = (0.12 + kickL * 0.5 + px.drop * 0.2) * (0.5 + px.I * 0.5) * vis;
        // Farbe gleitet von der ersten zur zweiten Lichtfarbe, Deckkraft fällt in vielen Stufen (keine Ringe)
        const g = ctx.createRadialGradient(vw / 2, vh * 1.05, 0, vw / 2, vh * 1.05, vh * (0.55 + kickL * 0.25));
        for (let i = 0; i < 9; i++) {
          const u = i / 8, m = Math.min(1, u / 0.6), c = [0, 1, 2].map((j) => pal[0][j] + (pal[1][j] - pal[0][j]) * m);
          g.addColorStop(u, rgbaF(c, al * (1 - u) ** 1.15));
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, vh * 0.3, vw, vh * 0.7);
        break;
      }
      case "pan": {
        // Pop: weiche Schwenks, die Farben wandern alle vier Sekunden weiter
        const al = (0.05 + beat * 0.14 + px.drop * 0.1) * vis;
        for (const [sx, dir, k] of [[0, 1, 0], [vw, -1, 1]]) {
          cone(sx, vh, -Math.PI / 2 + dir * (0.55 + 0.3 * Math.sin(t * 0.45 + k * 2)), 0.12, pal[(k + Math.floor(t / 4)) % 3], al);
        }
        break;
      }
      case "scan": {
        // Techno: weiche, breite Lichtbänder ziehen im Tempo über das Bild und leuchten auf den Hi-Hats auf –
        // bewusst keine harten Linien (die wirkten wie ein Gitter)
        // ein Durchlauf = 8 Schläge (Schlag-Uhr der Regie), bei Techno lange, hypnotische 16
        const bps = (st.bpm || 125) / 60, beats = px.mb ?? t * bps, per = px.scan ? 16 : 8;
        const al = (0.05 + hatL * 0.22 + px.drop * 0.12) * vis;
        for (let k = 0; k < 2; k++) {
          const y = ((((beats / per + k * 0.5 + px.scene * 0.17) % 1) + 1) % 1) * vh * 1.3 - vh * 0.15;
          const band = vh * (0.16 + 0.06 * px.energy);
          const g = ctx.createLinearGradient(0, y - band, 0, y + band);
          g.addColorStop(0, rgba(pal[k], 0));
          g.addColorStop(0.5, rgba(pal[k], al));
          g.addColorStop(1, rgba(pal[k], 0));
          ctx.fillStyle = g;
          ctx.fillRect(0, y - band, vw, band * 2);
        }
        break;
      }
      case "disco": {
        // House: Discokugel – Lichtpunkte drehen sich langsam über das Bild und blitzen auf dem Schlag auf
        disco ||= Array.from({ length: 90 }, () => ({ th: Math.random() * Math.PI * 2, ph: Math.asin(Math.random() * 2 - 1), tw: Math.random() * 6.3, s: 0.6 + Math.random() }));
        const rot = t * 0.32 + px.spin * 0.08;
        disco.forEach((d, i) => {
          const a = d.th + rot, face = Math.cos(a) * Math.cos(d.ph);
          if (face <= 0.05) return;
          const x = vw / 2 + Math.sin(a) * Math.cos(d.ph) * vw * 0.62, y = vh * 0.42 + Math.sin(d.ph) * vh * 0.62;
          const tw = 0.5 + 0.5 * Math.sin(t * 4.5 + d.tw);
          ctx.globalAlpha = clamp(face * (0.22 + Math.max(beat * 0.7, hatL) * 0.9 + px.drop * 0.3) * (0.4 + 0.6 * tw) * vis, 0, 1);
          const r = (12 + d.s * 13 + beat * 16) * dpr;
          ctx.drawImage(glowSprite(pal[i % 3]), x - r, y - r, r * 2, r * 2);
        });
        ctx.globalAlpha = 1;
        break;
      }
      case "aurora": {
        // Trance: Polarlicht – drei weiche Bänder wehen über die obere Bildhälfte; im Aufbau steigen sie auf
        for (let k = 0; k < 3; k++) {
          const base = vh * (0.14 + 0.11 * k) - px.build * vh * 0.08;
          const amp = vh * (0.05 + 0.025 * k) * (0.6 + px.I * 0.6), thick = vh * (0.08 + 0.05 * px.I);
          const al = (0.05 + px.I * 0.1 + beat * 0.08 + px.drop * 0.1) * vis;
          const wave = (i, off) => Math.sin(i * 0.45 + t * (0.45 + 0.12 * k) + k * 2 + off) * amp + Math.sin(i * 0.17 - t * 0.3) * amp * 0.6;
          ctx.beginPath();
          for (let i = 0; i <= 24; i++) i ? ctx.lineTo((i / 24) * vw, base + wave(i, 0)) : ctx.moveTo(0, base + wave(0, 0));
          for (let i = 24; i >= 0; i--) ctx.lineTo((i / 24) * vw, base + thick + wave(i, 0.6) * 0.8);
          ctx.closePath();
          const g = ctx.createLinearGradient(0, base - amp, 0, base + thick + amp);
          g.addColorStop(0, rgba(pal[k], 0));
          g.addColorStop(0.5, rgba(pal[k], al));
          g.addColorStop(1, rgba(pal[(k + 1) % 3], 0));
          ctx.fillStyle = g;
          ctx.fill();
        }
        break;
      }
      case "tunnel": {
        // Drum & Bass/Hardstyle: auf jedem Treffer läuft ein weicher Lichtring aus dem Cover nach außen
        // (früher eckige Rahmen – zusammen sahen sie wie ein Gitter aus)
        if (px.hit && px.beat > 0.5) tunnel.push({ s: 1, a: 0.4 + 0.5 * px.accent, c: tunnel.length % 3 });
        tunnel = tunnel.filter((f) => (f.a *= Math.exp(-dt * 1.8)) > 0.02 && f.s < 8);
        for (const f of tunnel) {
          f.s *= Math.exp(dt * 1.7);
          const r = R * f.s, w = (10 + f.s * 6) * dpr;
          const g = ctx.createRadialGradient(cx, cy, Math.max(0, r - w), cx, cy, r + w);
          g.addColorStop(0, rgba(pal[f.c], 0));
          g.addColorStop(0.5, rgba(pal[f.c], f.a * vis * 0.5));
          g.addColorStop(1, rgba(pal[f.c], 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r + w, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      default: {
        // Chill: breite, sehr weiche Lichtbahnen von oben, die langsam wandern (Balladen: sie atmen über zwei Takte)
        const al = (0.035 + beat * 0.05) * (0.6 + px.I * 0.4) * (1 + (px.swell || 0) * 0.8);
        for (let k = 0; k < 3; k++) {
          cone(vw * (0.2 + 0.3 * k) + Math.sin(t * 0.12 + k * 2) * vw * 0.08, -vh * 0.1, Math.PI / 2 + Math.sin(t * 0.09 + k) * 0.12, 0.2, pal[k], al, vh * 1.3);
        }
      }
    }
  }


  /* ---------------------------------------------------------------- Locations */
  // Wo die Party stattfindet: Größe und Dichte des Publikums, Dunst, wie weit das Licht strahlt, Dekor.
  // Reihen: [Aussehen 0 = vorne/schwarz … 2 = hinten/im Dunst, Größe, Abstand]
  const VENUES = {
    club: { rows: [[1, 0.8, 38], [0, 1.04, 48]], haze: 1.5, spot: 0.85, decor: "club" },
    festival: { rows: [[2, 0.5, 28], [2, 0.62, 34], [1, 0.8, 40], [0, 1.04, 50]], haze: 1, spot: 1.25, decor: "towers" },
    stadium: { rows: [[2, 0.4, 20], [2, 0.5, 26], [2, 0.62, 32], [1, 0.8, 40], [0, 1.04, 50]], haze: 0.75, spot: 1.1, decor: "stands" },
    // Wohnzimmer: keine Menge, nur ein paar Freunde vorne, die mitwippen
    home: { rows: [[0, 1.7, 230]], haze: 0.5, spot: 0.5, decor: "fairy" },
    warehouse: { rows: [[1, 0.78, 34], [0, 1.02, 46]], haze: 1.8, spot: 0.9, decor: "warehouse" },
    beach: { rows: [[2, 0.55, 30], [1, 0.8, 40], [0, 1.04, 50]], haze: 0.6, spot: 0.8, decor: "beach", open: true },
    // „open“: unter freiem Himmel (Feuerwerk erlaubt) · „calm“: drinnen und gediegen – kein CO2, keine Flammen,
    // kein Stroboskop, kein Konfetti · „seated“: das Publikum sitzt (Konzertsaal) und wiegt sich nur
    rooftop: { rows: [[1, 0.76, 36], [0, 1.02, 48]], haze: 0.8, spot: 0.9, decor: "rooftop", open: true },
    cathedral: { rows: [[1, 0.72, 42], [0, 0.98, 54]], haze: 1.3, spot: 0.7, decor: "cathedral", calm: true },
    jazzbar: { rows: [[0, 1.08, 64]], haze: 1.7, spot: 0.55, decor: "jazzbar", calm: true },
    forest: { rows: [[2, 0.55, 30], [1, 0.8, 40], [0, 1.04, 50]], haze: 1.2, spot: 1, decor: "forest", open: true },
    hall: { rows: [[2, 0.48, 22], [1, 0.7, 28], [0, 0.94, 38]], haze: 0.6, spot: 0.7, decor: "hall", calm: true, seated: true },
    cellar: { rows: [[1, 0.8, 34], [0, 1.04, 44]], haze: 2, spot: 0.8, decor: "cellar" },
    // 1.17: Weltall, Neon-Straße, Pub, Skihütte, Wüste
    space: { rows: [[2, 0.5, 30], [1, 0.76, 40], [0, 1.02, 52]], haze: 0.5, spot: 1.1, decor: "space", open: true },
    neon: { rows: [[1, 0.78, 36], [0, 1.03, 46]], haze: 1.2, spot: 0.9, decor: "neon" },
    pub: { rows: [[1, 0.82, 40], [0, 1.06, 52]], haze: 1.4, spot: 0.6, decor: "pub", calm: true },
    skihut: { rows: [[1, 0.78, 34], [0, 1.03, 44]], haze: 0.9, spot: 0.85, decor: "skihut", open: true },
    desert: { rows: [[2, 0.52, 30], [1, 0.78, 40], [0, 1.03, 50]], haze: 0.7, spot: 1, decor: "desert", open: true },
  };
  // 1.35 Tiefe: wie weit das Dekor eines Orts im Bild steht (für die Tiefen-Ebenen)
  const DECOR_D = { space: 0.06, desert: 0.16, skihut: 0.14, rooftop: 0.2, beach: 0.42, forest: 0.5, warehouse: 0.42, neon: 0.5, stands: 0.25, towers: 0.4, cathedral: 0.45, hall: 0.4, jazzbar: 0.35, pub: 0.38, cellar: 0.35, fairy: 0.3, club: 0.3 };
  // „Automatisch“: der Ort passt zum Genre
  const AUTO_VENUE = {
    techno: "warehouse", dnb: "warehouse", house: "club", bass: "club", disco: "club", jazz: "jazzbar",
    rave: "festival", trance: "festival", hardstyle: "festival", reggae: "beach", afro: "beach", latin: "beach",
    rock: "stadium", metal: "stadium", punk: "cellar", pop: "stadium", kpop: "stadium", country: "forest",
    chill: "home", classical: "hall",
    edm: "festival", deephouse: "beach", techhouse: "warehouse", psytrance: "forest", dubstep: "festival", garage: "rooftop",
    eurodance: "club", synthwave: "rooftop", hyperpop: "club", trap: "club", drill: "cellar", phonk: "cellar", rnb: "rooftop",
    soul: "jazzbar", indie: "festival", alternative: "stadium", blues: "jazzbar", schlager: "festival", ballad: "stadium", gospel: "cathedral",
    reggaeton: "club", salsa: "beach", brazil: "beach", flamenco: "club", bollywood: "stadium", arabic: "festival", ambient: "home",
    cinematic: "space",
    melodictechno: "space", hardtechno: "warehouse", futurebass: "neon", electroswing: "jazzbar", breakbeat: "warehouse",
    boombap: "rooftop", dancehall: "beach", cloudrap: "neon", hardrock: "stadium", postrock: "space", ska: "pub", emo: "cellar",
    jpop: "neon", musical: "hall", christmas: "skihut", celtic: "pub", balkan: "pub", amapiano: "beach", lofi: "home",
    neoclassical: "hall", acoustic: "pub",
  };
  // alle weiteren Spielarten: eigener Ort aus styles.js, sonst der des Verwandten
  kin(AUTO_VENUE, 1);
  function drawDecor(ctx, v, px, pal, rgba, dpr, st) {
    // 1.35 Tiefe: fernes, mittleres und nahes Dekor je Ort in eigener Tiefe (ohne Kamera nichts)
    const L = (d) => st.view && layer(ctx, st, d);
    const t = st.t, beat = Math.max(px.accent, px.kickEnv * px.energy);
    if (v.decor === "club") {
      // niedrige Decke: ein warmer Lichtbalken oben, der auf dem Schlag aufglimmt (Tiefe: Decke über der Bühne;
      // LED-Wand fern in der Rückwand, Rig mitte, Boxen nah im Vordergrund – depthfx.js)
      L(0.3);
      const g = ctx.createLinearGradient(0, 0, 0, vh * 0.22);
      g.addColorStop(0, rgba(pal[0], (0.08 + beat * 0.14).toFixed(3)));
      g.addColorStop(1, rgba(pal[0], 0));
      ctx.fillStyle = g;
      ctx.fillRect(-vw * 0.2, -vh * 0.1, vw * 1.4, vh * 0.32);
    } else if (v.decor === "towers") {
      // Festival: zwei Licht-Türme links und rechts, oben je ein Lampenkopf, der im Takt strahlt (Tiefe: mitte-nah)
      L(0.55);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(6,4,14,0.85)";
      for (const x of [vw * 0.06, vw * 0.94]) {
        ctx.fillRect(x - 7 * dpr, vh * 0.3, 14 * dpr, vh * 0.7);
        ctx.fillRect(x - 26 * dpr, vh * 0.3, 52 * dpr, 10 * dpr);
      }
      ctx.globalCompositeOperation = "lighter";
      for (const [x, c] of [[vw * 0.06, pal[1]], [vw * 0.94, pal[2]]]) {
        const r = (60 + beat * 70) * dpr;
        ctx.globalAlpha = clamp(0.35 + beat * 0.6, 0, 1);
        ctx.drawImage(glowSprite(c), x - r, vh * 0.3 - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "stands") {
      // Stadion: Ränge im Hintergrund voller kleiner Lichter, oben zwei Flutlicht-Schimmer
      L(0.15);
      stands ||= Array.from({ length: 140 }, () => ({ x: Math.random(), y: 0.52 + Math.random() * 0.2, ph: Math.random() * 6.3 }));
      for (const s1 of stands) {
        const tw = 0.5 + 0.5 * Math.sin(t * 2 + s1.ph);
        ctx.globalAlpha = clamp((0.15 + tw * 0.4) * (0.4 + px.energy * 0.6) + sea.a * 0.35 * tw, 0, 1);
        const r = 5 * dpr;
        ctx.drawImage(glowSprite(s1.ph > 3 ? [255, 245, 220] : pal[2]), s1.x * vw - r, s1.y * vh - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      L(0.25);
      for (const x of [vw * 0.1, vw * 0.9]) {
        const g = ctx.createRadialGradient(x, 0, 0, x, 0, vh * 0.6);
        g.addColorStop(0, `rgba(255,250,235,${(0.08 + beat * 0.08).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,250,235,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - vh * 0.6, 0, vh * 1.2, vh * 0.6);
      }
    } else if (v.decor === "warehouse") {
      // Lagerhalle: Betonpfeiler im Dunst, dazwischen nackte Lampen, die auf der Kick schaukeln und aufglühen
      L(0.5);
      ctx.globalCompositeOperation = "source-over";
      for (const f of [0.04, 0.27, 0.73, 0.96]) {
        const g = ctx.createLinearGradient(0, 0, 0, vh);
        g.addColorStop(0, "rgba(5,4,10,0.55)");
        g.addColorStop(0.75, "rgba(5,4,10,0.3)");
        g.addColorStop(1, "rgba(5,4,10,0)");
        ctx.fillStyle = g;
        ctx.fillRect(f * vw - 11 * dpr, 0, 22 * dpr, vh);
      }
      ctx.globalCompositeOperation = "lighter";
      L(0.4);
      for (let k = 0; k < 5; k++) {
        const swing = Math.sin(t * 1.3 + k) * 0.05 + px.kickEnv * 0.02 * (k % 2 ? 1 : -1);
        const x = vw * (0.19 + k * 0.155) + Math.sin(swing) * vh * 0.18, y = vh * (0.12 + 0.03 * (k % 2));
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.moveTo(vw * (0.19 + k * 0.155), 0);
        ctx.lineTo(x, y);
        ctx.stroke();
        const r = (22 + beat * 40) * dpr;
        ctx.globalAlpha = clamp(0.35 + beat * 0.65, 0, 1);
        ctx.drawImage(glowSprite([255, 225, 180]), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "beach") {
      // Strand: Abendrot über dem Meer am Horizont, Palmen links und rechts wiegen sich im Takt
      L(0.06);
      const g = ctx.createLinearGradient(0, vh * 0.45, 0, vh * 0.75);
      g.addColorStop(0, "rgba(255,120,60,0)");
      g.addColorStop(0.7, `rgba(255,140,70,${(0.12 + beat * 0.06).toFixed(3)})`);
      g.addColorStop(1, "rgba(255,90,90,0.04)");
      ctx.fillStyle = g;
      ctx.fillRect(0, vh * 0.45, vw, vh * 0.3);
      ctx.fillStyle = `rgba(255,200,150,${(0.05 + beat * 0.05).toFixed(3)})`;
      ctx.fillRect(0, vh * 0.72, vw, 2 * dpr);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(5,4,10,0.9)";
      L(0.55);
      for (const [bx, dir] of [[vw * 0.05, 1], [vw * 0.95, -1]]) {
        const sway = Math.sin(t * 0.8 + bx) * 0.04 + px.kickEnv * 0.015;
        const tx = bx + dir * vh * 0.12 + Math.sin(sway) * vh * 0.4, ty = vh * 0.32;
        ctx.beginPath();
        ctx.moveTo(bx - 9 * dpr, vh);
        ctx.quadraticCurveTo(bx + dir * vh * 0.05, vh * 0.6, tx, ty);
        ctx.lineTo(tx + 6 * dpr, ty + 4 * dpr);
        ctx.quadraticCurveTo(bx + dir * vh * 0.06 + 10 * dpr, vh * 0.62, bx + 9 * dpr, vh);
        ctx.fill();
        for (let k = 0; k < 6; k++) {
          const a = -Math.PI / 2 + (k - 2.5) * 0.55 + sway * 3;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.quadraticCurveTo(tx + Math.cos(a) * vh * 0.09, ty + Math.sin(a) * vh * 0.09 - 10 * dpr, tx + Math.cos(a) * vh * 0.17, ty + Math.sin(a) * vh * 0.17 + vh * 0.05);
          ctx.lineTo(tx + Math.cos(a) * vh * 0.15, ty + Math.sin(a) * vh * 0.15 + vh * 0.055);
          ctx.quadraticCurveTo(tx + Math.cos(a) * vh * 0.08, ty + Math.sin(a) * vh * 0.08, tx, ty + 4 * dpr);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "lighter";
    } else if (v.decor === "rooftop") {
      // Dachterrasse: Skyline am Horizont mit funkelnden Fenstern, vorne ein Geländer, oben eine Lichterkette
      L(0.12);
      sky ||= Array.from({ length: 26 }, (_, i) => ({ x: i / 26, w: 0.025 + Math.random() * 0.03, h: 0.04 + Math.random() * 0.1 }));
      win ||= Array.from({ length: 90 }, () => ({ b: Math.floor(Math.random() * 26), fx: Math.random(), fy: Math.random(), ph: Math.random() * 6.3 }));
      const hz = vh * 0.8;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(6,5,14,0.6)";
      for (const b of sky) ctx.fillRect(b.x * vw, hz - b.h * vh, b.w * vw, b.h * vh + 2);
      ctx.globalCompositeOperation = "lighter";
      for (const w of win) {
        const b = sky[w.b], tw = 0.5 + 0.5 * Math.sin(t * 0.7 + w.ph);
        if (tw < 0.25) continue;
        const r = 3.2 * dpr;
        ctx.globalAlpha = clamp(tw * (0.35 + beat * 0.25), 0, 1);
        ctx.drawImage(glowSprite(w.ph > 4.6 ? pal[1] : [255, 214, 150]), (b.x + w.fx * b.w) * vw - r, hz - (0.1 + w.fy * 0.85) * b.h * vh - r, r * 2, r * 2);
      }
      L(0.42);
      for (let k = 0; k <= 18; k++) {
        const f = k / 18, y = vh * (0.06 + 0.05 * Math.sin(f * Math.PI));
        ctx.globalAlpha = clamp((0.28 + beat * 0.3) * (0.6 + 0.4 * Math.sin(t * 1.4 + k * 2.1)), 0, 1);
        const r = (8 + beat * 5) * dpr;
        ctx.drawImage(glowSprite(k % 2 ? [255, 200, 130] : pal[k % 3]), f * vw - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      L(0.8);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(5,4,10,0.75)";
      ctx.fillRect(0, vh * 0.84, vw, 3 * dpr);
      for (let x = 0; x < vw; x += 70 * dpr) ctx.fillRect(x, vh * 0.84, 2 * dpr, vh * 0.16);
      ctx.globalCompositeOperation = "lighter";
    } else if (v.decor === "cathedral") {
      // Kathedrale: spitze Bögen rahmen die Bühne, oben eine Rosette in den Songfarben, Kerzen an den Seiten
      L(0.45);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(5,4,12,0.8)";
      for (const [x0, x1] of [[0, vw * 0.16], [vw * 0.84, vw]]) {
        const mid = (x0 + x1) / 2, iw = (x1 - x0) * 0.32;
        ctx.beginPath();
        ctx.rect(x0, 0, x1 - x0, vh);
        ctx.moveTo(mid + iw, vh);
        ctx.lineTo(mid + iw, vh * 0.36);
        ctx.quadraticCurveTo(mid + iw, vh * 0.2, mid, vh * 0.12);
        ctx.quadraticCurveTo(mid - iw, vh * 0.2, mid - iw, vh * 0.36);
        ctx.lineTo(mid - iw, vh);
        ctx.closePath();
        ctx.fill("evenodd");
      }
      // in den Bögen leuchten hohe Glasfenster in den Songfarben, auf dem Schlag etwas heller
      ctx.globalCompositeOperation = "lighter";
      for (const [x0, x1] of [[0, vw * 0.16], [vw * 0.84, vw]]) {
        const mid = (x0 + x1) / 2, iw = (x1 - x0) * 0.26, al = 0.14 + beat * 0.1 + px.energy * 0.08;
        const g = ctx.createLinearGradient(0, vh * 0.15, 0, vh * 0.7);
        g.addColorStop(0, rgba(pal[0], al.toFixed(3)));
        g.addColorStop(0.5, rgba(pal[1], (al * 0.9).toFixed(3)));
        g.addColorStop(1, rgba(pal[2], 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(mid + iw, vh * 0.7);
        ctx.lineTo(mid + iw, vh * 0.38);
        ctx.quadraticCurveTo(mid + iw, vh * 0.22, mid, vh * 0.15);
        ctx.quadraticCurveTo(mid - iw, vh * 0.22, mid - iw, vh * 0.38);
        ctx.lineTo(mid - iw, vh * 0.7);
        ctx.fill();
      }
      L(0.55);
      for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
        const x = vw / 2 + side * vw * (0.25 + k * 0.022), y = vh * (0.66 - (k % 3) * 0.018);
        const r = (7 + Math.sin(t * 9 + k * 3 + side) * 1.6) * dpr;
        ctx.globalAlpha = 0.55;
        ctx.drawImage(glowSprite([255, 190, 110]), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "jazzbar") {
      // Jazz-Bar: drei Pendelleuchten werfen warmes Licht nach unten, links glimmt die Bar, viel Rauch
      // (Tiefe: Rauch fern, Leuchten mitte, Flaschen an der Bar nah)
      L(0.42);
      for (let k = 0; k < 3; k++) {
        const x = vw * (0.22 + k * 0.28) + Math.sin(t * 0.6 + k) * vw * 0.01, y = vh * (0.16 + (k % 2) * 0.03);
        ctx.strokeStyle = "rgba(255,255,255,0.07)";
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.moveTo(vw * (0.22 + k * 0.28), 0);
        ctx.lineTo(x, y);
        ctx.stroke();
        const g = ctx.createRadialGradient(x, y, 0, x, y, vh * 0.85);
        g.addColorStop(0, `rgba(255,190,120,${(0.16 + beat * 0.08).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,190,120,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - 8 * dpr, y);
        ctx.lineTo(x - vh * 0.22, vh);
        ctx.lineTo(x + vh * 0.22, vh);
        ctx.lineTo(x + 8 * dpr, y);
        ctx.fill();
        const r = (16 + beat * 8) * dpr;
        ctx.globalAlpha = 0.8;
        ctx.drawImage(glowSprite([255, 210, 150]), x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      }
      L(0.6);
      for (let k = 0; k < 9; k++) {
        const r = 4 * dpr;
        ctx.globalAlpha = clamp(0.25 + 0.2 * Math.sin(t * 1.2 + k), 0, 1);
        ctx.drawImage(glowSprite(k % 3 ? [255, 180, 90] : pal[0]), vw * (0.03 + k * 0.012) - r, vh * (0.6 - (k % 2) * 0.03) - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      L(0.25);
      for (let k = 0; k < 4; k++) {
        const x = vw * (0.5 + 0.45 * Math.sin(t * 0.05 + k * 1.7)), y = vh * (0.35 + 0.15 * Math.sin(t * 0.07 + k)), r = vh * 0.35;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(200,190,220,0.04)");
        g.addColorStop(1, "rgba(200,190,220,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    } else if (v.decor === "forest") {
      // Waldbühne: Baumsilhouetten links und rechts, Lichterketten dazwischen, Glühwürmchen auf den Hi-Hats
      ctx.globalCompositeOperation = "source-over";
      L(0.55);
      ctx.fillStyle = "rgba(4,4,10,0.9)";
      for (const bx of [vw * 0.04, vw * 0.96, vw * 0.15, vw * 0.85]) {
        const tall = Math.abs(bx - vw / 2) > vw * 0.4, sway = Math.sin(t * 0.4 + bx) * 4 * dpr;
        const top = vh * (tall ? 0.08 : 0.3), wide = vw * (tall ? 0.085 : 0.05);
        ctx.fillRect(bx - (tall ? 7 : 5) * dpr, top, (tall ? 14 : 10) * dpr, vh);
        for (let k = 0; k < 5; k++) {
          const y0 = top + (vh - top) * 0.14 * k, w = wide * (0.45 + k * 0.16), sx = sway * (1 - k * 0.18);
          ctx.beginPath();
          ctx.moveTo(bx + sx, y0);
          ctx.lineTo(bx + w + sx * 0.5, y0 + (vh - top) * 0.22);
          ctx.lineTo(bx - w + sx * 0.5, y0 + (vh - top) * 0.22);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = "lighter";
      L(0.38);
      for (let k = 0; k <= 16; k++) {
        const f = k / 16, x = vw * (0.15 + 0.7 * f), y = vh * (0.3 + 0.08 * Math.sin(f * Math.PI));
        ctx.globalAlpha = clamp((0.25 + beat * 0.3) * (0.6 + 0.4 * Math.sin(t * 1.3 + k * 1.9)), 0, 1);
        const r = (7 + beat * 4) * dpr;
        ctx.drawImage(glowSprite(k % 3 ? [255, 205, 130] : pal[1]), x - r, y - r, r * 2, r * 2);
      }
      L(0.7);
      flies ||= Array.from({ length: 50 }, () => ({ x: Math.random(), y: 0.35 + Math.random() * 0.45, ph: Math.random() * 6.3, sp: 0.3 + Math.random() * 0.5 }));
      const hat = px.hatEnv || 0;
      for (const f of flies) {
        const x = (f.x + Math.sin(t * f.sp * 0.3 + f.ph) * 0.03) * vw, y = (f.y + Math.cos(t * f.sp * 0.4 + f.ph) * 0.03) * vh;
        ctx.globalAlpha = clamp((0.2 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.4 + f.ph))) * (0.6 + hat * 0.8), 0, 1);
        const r = 5 * dpr;
        ctx.drawImage(glowSprite([200, 255, 140]), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "hall") {
      // Konzertsaal: Ränge mit warmen Lämpchen, zwei Kronleuchter oben – das Licht ist gedämpft und edel
      L(0.42);
      for (const side of [-1, 1]) for (let tier = 0; tier < 3; tier++) {
        const y = vh * (0.3 + tier * 0.15), w = vw * (0.14 - tier * 0.015), x0 = side < 0 ? 0 : vw - w;
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(8,6,16,0.8)";
        ctx.fillRect(x0, y, w, vh * 0.05);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = clamp(0.32 + beat * 0.15, 0, 1);
        for (let k = 0; k < 6; k++) {
          const r = 5 * dpr;
          ctx.drawImage(glowSprite([255, 214, 160]), x0 + ((k + 0.5) / 6) * w - r, y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
      }
      L(0.28);
      for (const x of [vw * 0.25, vw * 0.75]) {
        ctx.globalAlpha = clamp(0.5 + px.energy * 0.3, 0, 1);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2, r = (9 + Math.sin(t * 3 + k) * 1.5) * dpr;
          ctx.drawImage(glowSprite([255, 235, 200]), x + Math.cos(a) * 26 * dpr - r, vh * 0.12 + Math.sin(a) * 8 * dpr - r, r * 2, r * 2);
        }
        const r = (60 + beat * 30) * dpr;
        ctx.globalAlpha = clamp(0.25 + beat * 0.2, 0, 1);
        ctx.drawImage(glowSprite([255, 220, 170]), x - r, vh * 0.12 - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "cellar") {
      // Keller: niedriges Ziegelgewölbe, nackte Glühbirnen, die auf der Kick aufglühen, dichter Dunst
      const n = 4;
      // (Tiefe: Gewölbe mitte, Glühbirnen etwas davor; Gewölbe über die Ränder hinaus – in Ruhe unsichtbar)
      L(0.45);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(6,4,10,0.85)";
      ctx.beginPath();
      ctx.rect(-vw / n, -vh * 0.2, vw + (2 * vw) / n, vh * 0.52);
      for (let k = -1; k <= n; k++) {
        const x0 = (k / n) * vw, x1 = ((k + 1) / n) * vw;
        ctx.moveTo(x1, vh * 0.32);
        ctx.quadraticCurveTo((x0 + x1) / 2, vh * 0.02, x0, vh * 0.32);
        ctx.closePath();
      }
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = dpr;
      ctx.beginPath();
      for (let y = vh * 0.03; y < vh * 0.3; y += 14 * dpr) {
        ctx.moveTo(-vw * 0.25, y);
        ctx.lineTo(vw * 1.25, y);
      }
      ctx.stroke();
      ctx.globalCompositeOperation = "lighter";
      L(0.5);
      for (let k = 0; k < n; k++) {
        const x = ((k + 0.5) / n) * vw, y = vh * (0.2 + Math.sin(t * 1.1 + k) * 0.004);
        const r = (20 + px.kickEnv * 44) * dpr;
        ctx.globalAlpha = clamp(0.4 + px.kickEnv * 0.6, 0, 1);
        ctx.drawImage(glowSprite([255, 200, 140]), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "fairy") {
      // Wohnzimmer: eine Lichterkette hängt oben durchs Bild und glimmt im Takt (Tiefe: an der Wand, mitte)
      L(0.3);
      for (let k = 0; k <= 26; k++) {
        const f = k / 26, x = f * vw, y = vh * (0.05 + 0.07 * Math.sin(f * Math.PI));
        const tw = 0.55 + 0.45 * Math.sin(t * 1.6 + k * 1.7);
        ctx.globalAlpha = clamp((0.3 + beat * 0.35) * tw, 0, 1);
        const r = (9 + beat * 6) * dpr;
        ctx.drawImage(glowSprite(k % 3 ? [255, 200, 120] : pal[k % 3]), x - r, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "space") {
      // Weltall: Sternenfeld, das langsam vorbeizieht, oben rechts ein Planet mit leuchtendem Rand,
      // auf großen Schlägen eine Sternschnuppe
      L(0.02);
      stars ||= Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random() * 0.8, z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6.3 }));
      for (const s1 of stars) {
        const x = (((s1.x - t * 0.004 * s1.z) % 1) + 1) % 1, tw = 0.55 + 0.45 * Math.sin(t * (1 + s1.z) + s1.ph);
        ctx.globalAlpha = clamp(tw * s1.z * (0.45 + px.energy * 0.35 + beat * 0.2), 0, 1);
        const r = (1.6 + s1.z * 2.4) * dpr * (1 + dofG * 1.6);
        ctx.drawImage(glowSprite(s1.ph > 5 ? pal[2] : [235, 240, 255]), x * vw - r, s1.y * vh - r, r * 2, r * 2);
      }
      L(0.07);
      // 1.35: Planet als gemalte Kugel (Bänder, Licht von links oben, Nachtseite) statt einer dunklen Scheibe
      const pr = Math.min(vw, vh) * 0.32, pxx = vw * 0.86, pyy = -pr * 0.35;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(planetSprite(pal[1]), pxx - pr, pyy - pr, pr * 2, pr * 2);
      ctx.globalCompositeOperation = "lighter";
      // Atmosphäre: ein dünner Saum, der auf der Lichtseite leuchtet und zur Nachtseite verlischt (atmet mit der Energie, nicht im Takt)
      const rim = ctx.createRadialGradient(pxx, pyy, pr * 0.97, pxx, pyy, pr * 1.09);
      rim.addColorStop(0, rgba(pal[1], 0));
      rim.addColorStop(0.3, rgba(pal[1], (0.2 + px.energy * 0.1).toFixed(3)));
      rim.addColorStop(1, rgba(pal[1], 0));
      ctx.save();
      ctx.beginPath();
      ctx.rect(pxx - pr * 1.2, pyy - pr * 1.2, pr * 1.2, pr * 2.4);
      ctx.clip();
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(pxx, pyy, pr * 1.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const hr = pr * 1.6;
      ctx.globalAlpha = 0.1;
      ctx.drawImage(glowSprite(pal[1], true), pxx - hr * 1.1, pyy - hr * 0.8, hr * 1.6, hr * 1.6);
      ctx.globalAlpha = 1;
      if (px.dropHit || (px.hit && px.inBar === 0 && px.energy > 0.7 && Math.random() < 0.35)) shoot = { t0: t, y: 0.08 + Math.random() * 0.3, x: 0.2 + Math.random() * 0.5 };
      if (shoot) {
        const f = (t - shoot.t0) / 0.9;
        if (f > 1) shoot = null;
        else {
          const x0 = (shoot.x + f * 0.35) * vw, y0 = (shoot.y + f * 0.18) * vh, len = 140 * dpr;
          const g = ctx.createLinearGradient(x0, y0, x0 - len, y0 - len * 0.5);
          g.addColorStop(0, `rgba(255,255,255,${(0.8 * (1 - f)).toFixed(3)})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.strokeStyle = g;
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 - len, y0 - len * 0.5);
          ctx.stroke();
        }
      }
    } else if (v.decor === "neon") {
      // Neon-Straße: Häuserzeilen links und rechts mit senkrechten Leuchtschildern, die im Takt flackern,
      // und ein nasser Boden, der die Farben spiegelt
      L(0.5);
      neonSigns ||= Array.from({ length: 10 }, (_, i) => ({ side: i % 2 ? 1 : -1, d: Math.floor(i / 2) / 5, h: 0.14 + Math.random() * 0.16, y: 0.18 + Math.random() * 0.3, c: i % 3, ph: Math.random() * 6.3 }));
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(5,4,12,0.88)";
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? 0 : vw * 0.8;
        ctx.fillRect(x0, vh * 0.12, vw * 0.2, vh);
      }
      ctx.globalCompositeOperation = "lighter";
      for (const n of neonSigns) {
        const x = n.side < 0 ? vw * (0.03 + n.d * 0.15) : vw * (0.97 - n.d * 0.15), y = vh * n.y, h = vh * n.h;
        // (ohne Blitze flackern die Röhren nicht)
        const flick = !st.noFlash && Math.sin(t * 13 + n.ph) > 0.97 ? 0.3 : 1;
        const a = clamp((0.35 + beat * 0.5) * flick, 0, 1), c = pal[n.c];
        ctx.fillStyle = rgba(c, (a * 0.9).toFixed(3));
        ctx.fillRect(x - 4 * dpr, y, 8 * dpr, h);
        const r = 26 * dpr;
        ctx.globalAlpha = a * 0.55;
        for (let k = 0; k < 3; k++) ctx.drawImage(glowSprite(c), x - r, y + (h * k) / 2 - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      }
      L(0.85);
      const wet = ctx.createLinearGradient(0, vh * 0.86, 0, vh);
      wet.addColorStop(0, rgba(pal[0], 0));
      wet.addColorStop(1, rgba(pal[0], (0.08 + beat * 0.12).toFixed(3)));
      ctx.fillStyle = wet;
      ctx.fillRect(0, vh * 0.86, vw, vh * 0.14);
    } else if (v.decor === "pub") {
      // Pub: dunkle Holzbalken unter der Decke, warme Glühbirnen, die leicht pendeln, hinten der Tresen
      // mit glänzenden Flaschen
      // (Tiefe: Tresen und Flaschen fern, Balken mitte, Glühbirnen davor; Balken über die Ränder hinaus)
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(10,6,4,0.9)";
      L(0.25);
      ctx.fillRect(vw * 0.04, vh * 0.8, vw * 0.92, vh * 0.035);
      L(0.5);
      for (let k = 0; k < 4; k++) ctx.fillRect(-vw * 0.25, vh * (0.02 + k * 0.045), vw * 1.5, 7 * dpr);
      ctx.globalCompositeOperation = "lighter";
      L(0.45);
      for (let k = 0; k < 7; k++) {
        const x = vw * (0.1 + k * 0.133), sw = Math.sin(t * 1.1 + k) * 6 * dpr, y = vh * 0.22;
        ctx.strokeStyle = "rgba(60,40,25,0.5)";
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(x, vh * 0.04);
        ctx.lineTo(x + sw, y);
        ctx.stroke();
        ctx.globalAlpha = clamp(0.45 + beat * 0.35, 0, 1);
        const r = (22 + beat * 10) * dpr;
        ctx.drawImage(glowSprite([255, 180, 95]), x + sw - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      }
      L(0.25);
      for (let k = 0; k < 24; k++) {
        const tw = 0.5 + 0.5 * Math.sin(t * 0.9 + k * 2.3);
        if (tw < 0.4) continue;
        ctx.globalAlpha = clamp(tw * (0.25 + beat * 0.2), 0, 1);
        const r = 4 * dpr;
        ctx.drawImage(glowSprite(k % 4 ? [255, 210, 140] : pal[k % 3]), vw * (0.08 + k * 0.036) - r, vh * 0.79 - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "skihut") {
      // Skihütte: verschneite Gipfel im Hintergrund, eine Lichterkette am Dachgiebel, leise fallender Schnee
      ctx.globalCompositeOperation = "source-over";
      // Berge nur am Rand und unten (das Cover und der Titel bleiben frei), Schnee als heller Saum am Grat
      L(0.12);
      const peaks = [[0, 0.62], [0.1, 0.5], [0.22, 0.66], [0.34, 0.74], [0.5, 0.78], [0.66, 0.73], [0.78, 0.64], [0.9, 0.48], [1, 0.6]];
      const ridge = new Path2D();
      // (über die Ränder hinaus: fährt die Kamera, öffnet sich unten und seitlich keine Lücke – in Ruhe unsichtbar)
      ridge.moveTo(-vw * 0.15, vh * 1.4);
      ridge.lineTo(-vw * 0.15, vh * 0.62);
      for (const [x, y] of peaks) ridge.lineTo(vw * x, vh * y);
      ridge.lineTo(vw * 1.15, vh * 0.6);
      ridge.lineTo(vw * 1.15, vh * 1.4);
      ridge.closePath();
      ctx.fillStyle = "rgba(14,16,30,0.8)";
      ctx.fill(ridge);
      ctx.save();
      ctx.clip(ridge);
      const snowG = ctx.createLinearGradient(0, vh * 0.48, 0, vh * 0.7);
      snowG.addColorStop(0, "rgba(225,232,255,0.22)");
      snowG.addColorStop(1, "rgba(225,232,255,0)");
      ctx.fillStyle = snowG;
      ctx.fillRect(0, vh * 0.45, vw, vh * 0.3);
      ctx.restore();
      ctx.globalCompositeOperation = "lighter";
      L(0.45);
      for (let k = 0; k <= 20; k++) {
        const f = k / 20, x = vw * f, y = vh * (0.04 + 0.1 * (1 - Math.abs(f - 0.5) * 2));
        ctx.globalAlpha = clamp((0.3 + beat * 0.35) * (0.6 + 0.4 * Math.sin(t * 1.5 + k * 1.3)), 0, 1);
        const r = (9 + beat * 5) * dpr;
        ctx.drawImage(glowSprite(k % 2 ? [255, 205, 130] : pal[k % 3]), x - r, y - r, r * 2, r * 2);
      }
      L(0.95);
      snow ||= Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), sp: 0.02 + Math.random() * 0.04, ph: Math.random() * 6.3 }));
      for (const f of snow) {
        const y = (f.y + t * f.sp) % 1, x = f.x + Math.sin(t * 0.6 + f.ph) * 0.01;
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(f.ph + t);
        const r = 3 * dpr;
        ctx.drawImage(glowSprite([235, 240, 255]), x * vw - r, y * vh - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
    } else if (v.decor === "desert") {
      // Wüste: Dünen am Horizont, ein großer Mond, Sterne, und ein warmes Feuerglühen hinter der Menge
      L(0.02);
      stars ||= Array.from({ length: 160 }, () => ({ x: Math.random(), y: Math.random() * 0.8, z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6.3 }));
      for (const s1 of stars) {
        if (s1.y > 0.5) continue;
        ctx.globalAlpha = clamp((0.25 + 0.3 * Math.sin(t * 1.3 + s1.ph)) * s1.z, 0, 1);
        const r = (1.4 + s1.z * 2) * dpr * (1 + dofG * 1.6);
        ctx.drawImage(glowSprite([255, 240, 220]), s1.x * vw - r, s1.y * vh - r, r * 2, r * 2);
      }
      L(0.04);
      // 1.35: Mond als gemalte Scheibe (Meere, Krater, Randverdunklung) mit einem Lichthof, der im Dunst weiter und
      // weicher wird – er pulsiert nicht im Takt (ein Mond tut das nicht), er wird nur mit der Energie etwas heller
      const mr = Math.min(vw, vh) * 0.062, mx = vw * 0.2, my = vh * 0.2, hz = med;
      for (const [k, a] of [[9 + hz * 5, 0.05 + hz * 0.04], [3.6, 0.16]]) {
        ctx.globalAlpha = clamp(a * (0.85 + px.energy * 0.25), 0, 1);
        ctx.drawImage(glowSprite([255, 226, 190], true), mx - mr * k, my - mr * k, mr * k * 2, mr * k * 2);
      }
      ctx.globalCompositeOperation = "source-over";
      // der Dunst liegt auch vor dem Mond: je dichter, desto flauer
      ctx.globalAlpha = clamp(1 - hz * 0.28, 0.6, 1);
      // (Tiefenunschärfe: das weichgezeichnete Bild blendet über, wenn die Kamera nah ist)
      const ma = ctx.globalAlpha;
      ctx.globalAlpha = ma * (1 - dofG);
      ctx.drawImage(moonSprite(), mx - mr, my - mr, mr * 2, mr * 2);
      if (dofG > 0.01) {
        ctx.globalAlpha = ma * dofG;
        ctx.drawImage(moonSoft(), mx - mr * 1.08, my - mr * 1.08, mr * 2.16, mr * 2.16);
      }
      ctx.globalAlpha = 1;
      L(0.22);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(14,8,6,0.85)";
      for (const [y0, amp, ph] of [[0.76, 0.04, 0], [0.83, 0.03, 2]]) {
        ctx.beginPath();
        // (über die Ränder hinaus, siehe Skihütte)
        ctx.moveTo(-vw * 0.15, vh * 1.4);
        for (let x = -4; x <= 28; x++) ctx.lineTo((vw * x) / 24, vh * (y0 + amp * Math.sin(x * 0.55 + ph)));
        ctx.lineTo(vw * 1.17, vh * 1.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = "lighter";
      L(0.6);
      const fire = ctx.createRadialGradient(vw / 2, vh, 0, vw / 2, vh, vh * 0.45);
      fire.addColorStop(0, `rgba(255,140,60,${(0.12 + px.kickEnv * 0.1 + px.drop * 0.08).toFixed(3)})`);
      fire.addColorStop(1, "rgba(255,140,60,0)");
      ctx.fillStyle = fire;
      ctx.fillRect(0, vh * 0.55, vw, vh * 0.45);
    }
    ctx.globalCompositeOperation = "lighter";
  }
  let stands = null, sky = null, win = null, flies = null, stars = null, neonSigns = null, snow = null, shoot = null;
  // Mond und Planet (moon.js): einmal gemalt; der Planet je Songfarbe eingefärbt (in 16er-Stufen, höchstens einmal je Song)
  let moonCv = null, planetGrey = null, planetCv = null, planetKey = -1;
  // weichgezeichneter Mond (einmal, für die Tiefenunschärfe)
  let moonSoftCv = null;
  function moonSoft() {
    if (moonSoftCv) return moonSoftCv;
    moonSoftCv = makeCanvas(256, 256);
    moonSoftCv.width = moonSoftCv.height = 256;
    const x = moonSoftCv.getContext("2d");
    x.filter = "blur(7px)";
    x.drawImage(moonSprite(), 9, 9, 238, 238);
    x.filter = "none";
    return moonSoftCv;
  }
  function moonSprite() {
    if (moonCv) return moonCv;
    moonCv = makeCanvas(256, 256);
    moonCv.width = moonCv.height = 256;
    paintMoon(moonCv.getContext("2d"), 256);
    return moonCv;
  }
  function planetSprite(c) {
    const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    if (planetCv && k === planetKey) return planetCv;
    if (!planetGrey) {
      planetGrey = makeCanvas(384, 384);
      planetGrey.width = planetGrey.height = 384;
      paintPlanet(planetGrey.getContext("2d"), 384);
      planetCv = makeCanvas(384, 384);
      planetCv.width = planetCv.height = 384;
    }
    planetKey = k;
    const x = planetCv.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(planetGrey, 0, 0);
    // Songfarbe auf der Kugel: multipliziert (die Nachtseite bleibt dunkel), halb ins Weiße gemischt – die Bänder
    // bleiben sichtbar; danach wieder auf die Kugel zugeschnitten
    x.globalCompositeOperation = "multiply";
    x.fillStyle = `rgb(${(c[0] + 255) >> 1},${(c[1] + 255) >> 1},${(c[2] + 255) >> 1})`;
    x.fillRect(0, 0, 384, 384);
    x.globalCompositeOperation = "destination-in";
    x.drawImage(planetGrey, 0, 0);
    x.globalCompositeOperation = "source-over";
    return planetCv;
  }

  /* ---------------------------------------------------------------- Bühneneffekte */
  // Nur wo sie hingehören: CO2-Fontänen bei elektronischer Musik, Pyro-Flammen bei Rock/Metal/Punk/Hardstyle,
  // Feuerwerk im letzten Refrain im Stadion und auf dem Festival, Stroboskop bei harten Drops (höchstens einmal
  // pro Schlag und nur durch die Blitz-Schranke – also auch bei 200 BPM nie mehr als 3 Blitze/s). Ausgelöst vom Drop und, in der Spitze, vom Taktanfang.
  const CO2 = new Set(["rave", "techno", "house", "trance", "dnb", "bass", "hardstyle", "kpop", "pop", "disco", "edm", "dubstep", "psytrance", "techhouse", "eurodance", "hyperpop", "trap", "reggaeton", "schlager"]);
  const PYRO = new Set(["rock", "metal", "punk", "hardstyle", "alternative", "phonk"]);
  const STROBE = new Set(["techno", "hardstyle", "rave", "dnb", "bass", "dubstep", "psytrance", "techhouse", "edm", "phonk", "hyperpop"]);
  // weitere Spielarten: Effekte aus styles.js oder wie der Verwandte
  kinSet(CO2, "c"), kinSet(PYRO, "p"), kinSet(STROBE, "s");
  const fx = { jets: [], flames: [], rockets: [], sparks: [], confetti: [], streamers: [], strobe: 0, beat: -1, bar: 0, barId: -1, confAt: -99 };
  const GOLD = [255, 214, 120], WHITE = [255, 255, 255];
  // Konfetti-Kanonen: zwei Fontänen von den Bühnenecken, die Schnipsel taumeln langsam herab; dazu Luftschlangen von oben
  function confetti(pal, big, few, deep) {
    // Songfarben kräftig gesättigt und aufgehellt, dazu Gold und Weiß – sonst verschwimmen sie mit dem Licht
    const pop = (c) => { const m = Math.max(...c, 1); return c.map((v) => Math.round(clamp(((v - m * 0.45) / (m * 0.55)) * 255, 0, 255))); };
    const n = Math.round((big ? 220 : 140) * (few ? 0.5 : 1) * (deep ? 0.55 : 1)), cols = [pop(pal[0]), pop(pal[1]), pop(pal[2]), GOLD, WHITE];
    for (let k = 0; k < n && fx.confetti.length < 420; k++) {
      const side = k % 2 ? 1 : -1;
      if (deep) {
        // 3D: aus mehreren Kanonen über die ganze Breite, jedes Stück in seiner Tiefe (z: 0 fern … 1 ganz nah)
        const z = Math.random() ** 1.6;
        fx.confetti.push({
          x: vw * (0.06 + 0.88 * Math.random()), y: vh * (0.9 + Math.random() * 0.15), vx: (Math.random() - 0.5) * vh * 0.5, vy: -vh * (1.05 + Math.random() * 0.75),
          r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 10, w: (9 + Math.random() * 6) * (vh / 720), h: (5 + Math.random() * 3) * (vh / 720), ph: Math.random() * 6.3, c: cols[k % cols.length], a: 1, z,
        });
        continue;
      }
      fx.confetti.push({
        x: vw * (side < 0 ? 0.12 : 0.88), y: vh * 0.98, vx: -side * vh * (0.12 + Math.random() * 0.45), vy: -vh * (1.25 + Math.random() * 0.6),
        r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14, w: (9 + Math.random() * 8) * (vh / 720), h: (5 + Math.random() * 4) * (vh / 720), ph: Math.random() * 6.3, c: cols[k % cols.length], a: 1,
      });
    }
    for (let k = 0; k < (few ? 6 : 12); k++) fx.streamers.push({ x: Math.random() * vw, y: -vh * Math.random() * 0.4, vy: vh * (0.12 + Math.random() * 0.08), len: vh * (0.16 + Math.random() * 0.14), ph: Math.random() * 6.3, c: cols[k % cols.length], a: 1 });
  }
  // Konfetti der 3D-Tiefe: nah groß und weich (vorgezeichnet unscharf), fern klein und scharf; zieht mit der Kamera
  // je nach Tiefe; Folie blitzt kurz auf, wenn ein Stück sich ins Licht dreht; schnelle Stücke ziehen einen Schweif
  const confSoft = new Map(), NOVIEW = { x: 0, y: 0, z: 0 };
  function confSprite(c, lv) {
    const key = c.join(",") + ":" + lv;
    let cv = confSoft.get(key);
    if (cv) return cv;
    if (confSoft.size > 48) confSoft.clear();
    const W = 64, H = 44, b = lv > 1 ? 5 : 2.2;
    cv = makeCanvas(W, H);
    [cv.width, cv.height] = [W, H];
    const x = cv.getContext("2d");
    x.filter = `blur(${b}px)`;
    x.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
    x.fillRect(W / 2 - 16, H / 2 - 9, 32, 18);
    x.filter = "none";
    confSoft.set(key, cv);
    return cv;
  }
  function deepPiece(ctx, st, c, flip, w, h) {
    const v = st.view || NOVIEW, z = c.z, d = 0.4 + z * 1.5;
    // Lage im Bild: wie eine Ebene der Tiefe d (Versatz und Heranfahren um die Mitte am unteren Rand)
    const S = 1 + Math.max(-0.4, v.z || 0) * TZ * d, ox = -(v.x || 0) * vw * TX * (d - FOCUS), oy = -(v.y || 0) * vh * TY * (1 - d);
    const sc = (0.5 + z * z * 2.6) * S, px = vw / 2 + (c.x - vw / 2) * S + ox, py = vh + (c.y - vh) * S + oy;
    const A = clamp(c.a, 0, 1), co = Math.cos(c.r), si = Math.sin(c.r), W = w * sc, H = h * sc;
    const lv = z > 0.8 ? 2 : z > 0.55 ? 1 : 0;
    // Schweif: schnelle Stücke (im Aufstieg) mit zwei blassen Kopien entlang der Bahn
    const sp = Math.hypot(c.vx, c.vy);
    const draw = (x, y, a) => {
      ctx.globalAlpha = a;
      ctx.setTransform(co, si, -si, co, x, y);
      if (lv) ctx.drawImage(confSprite(c.c, lv), -W, -H, W * 2, H * 2);
      else ctx.fillRect(-W / 2, -H / 2, W, H);
    };
    ctx.fillStyle = `rgb(${c.c[0]},${c.c[1]},${c.c[2]})`;
    // dreht es sich von der Kante weg, wird es heller; nah (unscharf) etwas durchscheinend
    const base = A * (0.45 + 0.55 * flip) * (lv === 2 ? 0.7 : 1);
    if (sp > vh * 0.35) {
      const k = sc * S * 0.014;
      draw(px - c.vx * k, py - c.vy * k, base * 0.3);
      draw(px - c.vx * k * 0.5, py - c.vy * k * 0.5, base * 0.45);
    }
    draw(px, py, base);
    // Folie im Licht: kurzer Glanz, wenn die Fläche zur Bühne zeigt
    if (flip > 0.9) {
      const q = ((flip - 0.9) / 0.1) ** 2, r = Math.max(W, H) * 1.3;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(A * q * (0.55 + (st.px?.accent || 0) * 0.45) * (st.noFlash ? 0.4 : 1), 0, 1);
      ctx.drawImage(glowSprite(WHITE), px - r, py - r, r * 2, r * 2);
      ctx.globalCompositeOperation = "source-over";
    }
  }
  function drawFx(ctx, st, v, px, pal, dpr) {
    const dt = st.dt, key = px.key;
    const big = v.decor === "towers" || v.decor === "stands";
    const newBeat = px.beatIdx >= 0 && px.beatIdx !== fx.beat;
    if (newBeat) fx.beat = px.beatIdx;
    // neuer Takt = der erste Schlag des Takts hat sich geändert – nicht „Schlag 1 gesehen“: bei einem
    // ruckelnden Bild kann genau der übersprungen werden, dann gingen Konfetti, Feuerwerk und Fontänen nie los
    const barId = px.beatIdx - (px.inBar || 0), barStart = newBeat && barId !== fx.barId;
    if (newBeat) fx.barId = barId;
    if (barStart) fx.bar++;
    // Konfetti im letzten Refrain: auf dem ersten Taktanfang des Finales und auf seinem Drop (höchstens alle 6 s)
    if (st.fx && !px.blackout && !v.calm && px.finale && (px.dropHit || (barStart && fx.confAt < 0)) && st.t - fx.confAt > 6) {
      fx.confAt = st.t;
      confetti(pal, big, st.quality < 1 || v.decor === "fairy", !!st.view);
    }
    if (!px.finale && st.t - fx.confAt > 30) fx.confAt = -99;
    // Konfetti-Kanone auf Knopfdruck (Taste C / Knopf oben) – überall außer im Wohnzimmer
    if (st.confetti && st.confetti !== fx.confManual) {
      fx.confManual = st.confetti;
      if (v.decor !== "fairy") confetti(pal, big, st.quality < 1, !!st.view);
    }
    if (st.fx && !px.blackout && v.decor !== "fairy" && !v.calm) {
      // Drop: immer. Danach und in der Spitze eines Refrains: auf jedem zweiten Taktanfang, nicht jedes Mal
      // (die Regie erlaubt Bühneneffekte nur im Refrain und Drop – in Strophe und Break bleibt es beim Drop selbst)
      const peak = (px.fxMul ?? 1) >= 0.75 && (px.drop > 0.3 || (px.energy > 0.85 && px.build < 0.15) || px.finale);
      const fire = px.dropHit || (barStart && peak && fx.bar % 2 === 0 && Math.random() < 0.7);
      if (fire && CO2.has(key)) {
        const n = big ? 6 : 4;
        for (let k = 0; k < n; k++) fx.jets.push({ x: vw * (0.12 + (0.76 * k) / (n - 1)), t: 0, h: vh * (0.5 + Math.random() * 0.15) });
      }
      if (fire && PYRO.has(key)) for (const f of big ? [0.1, 0.3, 0.7, 0.9] : [0.2, 0.8]) fx.flames.push({ x: vw * f, t: 0 });
      // Feuerwerk: im letzten Refrain auf fast jedem Taktanfang ein bis zwei Raketen
      if (px.finale && (big || v.open) && barStart && fx.rockets.length < 4 && Math.random() < 0.85) {
        for (let k = Math.random() < 0.4 ? 2 : 1; k > 0; k--) fx.rockets.push({ x: vw * (0.15 + Math.random() * 0.7), y: vh, vy: -vh * (1.1 + Math.random() * 0.3), c: pal[Math.floor(Math.random() * 3)] });
      }
      if (st.strobe && st.flashGo && STROBE.has(key) && px.drop > 0.5 && newBeat && flashCap.take(st.t)) fx.strobe = 1;
    }
    ctx.globalCompositeOperation = "lighter";
    // CO2: weiße Säule schießt in 0,25 s hoch und verweht dann über eine Sekunde
    fx.jets = fx.jets.filter((j) => (j.t += dt) < 1.4);
    for (const j of fx.jets) {
      const up = Math.min(1, j.t / 0.25), fade = j.t < 0.25 ? 1 : Math.max(0, 1 - (j.t - 0.25) / 1.15);
      const top = vh - j.h * up, w = (18 + j.t * 70) * dpr;
      const g = ctx.createLinearGradient(0, top, 0, vh);
      g.addColorStop(0, "rgba(220,230,255,0)");
      g.addColorStop(0.25, `rgba(220,230,255,${(0.32 * fade).toFixed(3)})`);
      g.addColorStop(1, `rgba(220,230,255,${(0.5 * fade).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(j.x - 8 * dpr, vh);
      ctx.quadraticCurveTo(j.x - w * 0.4, (top + vh) / 2, j.x - w, top);
      ctx.lineTo(j.x + w, top);
      ctx.quadraticCurveTo(j.x + w * 0.4, (top + vh) / 2, j.x + 8 * dpr, vh);
      ctx.fill();
    }
    // Pyro: flackernde Flammensäule aus warmen Leuchtpunkten, dazu Hitzeschein am Boden
    fx.flames = fx.flames.filter((f) => (f.t += dt) < 0.9);
    for (const f of fx.flames) {
      const life = 1 - f.t / 0.9, h = vh * 0.5 * Math.min(1, f.t / 0.12) * (0.7 + 0.3 * life);
      for (let k = 0; k < 9; k++) {
        // Flackern als gleitendes Rauschen (zwei Sinuswellen je Leuchtpunkt) statt Zufall je Bild – lodert, statt zu zittern
        const n1 = Math.sin(f.t * 23 + k * 1.7 + f.x * 0.01), n2 = Math.sin(f.t * 15 + k * 2.9);
        const y = vh - (h * k) / 8, r = (58 - k * 4.5) * dpr * (1 + 0.2 * n1);
        ctx.globalAlpha = clamp(life * (0.9 - k * 0.07), 0, 1);
        ctx.drawImage(glowSprite(k < 3 ? [255, 210, 120] : k < 6 ? [255, 130, 40] : [220, 60, 20]), f.x - r + n2 * (3 + k) * dpr, y - r, r * 2, r * 2);
      }
      ctx.globalAlpha = life * 0.5;
      const r = vh * 0.3;
      ctx.drawImage(glowSprite([255, 120, 40], true), f.x - r, vh - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    // Feuerwerk: Rakete steigt, platzt in Funken der Songfarben, die sinken und verglühen
    fx.rockets = fx.rockets.filter((r) => {
      r.vy += vh * 1.1 * dt;
      r.y += r.vy * dt;
      ctx.drawImage(glowSprite([255, 240, 210]), r.x - 4 * dpr, r.y - 4 * dpr, 8 * dpr, 8 * dpr);
      if (r.vy < -vh * 0.12) return true;
      for (let k = 0; k < 56; k++) {
        const a = (k / 56) * Math.PI * 2, sp = vh * (0.2 + Math.random() * 0.14);
        fx.sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: 1, c: r.c });
      }
      return false;
    });
    fx.sparks = fx.sparks.filter((s) => (s.a -= dt * 0.5) > 0);
    for (const s of fx.sparks) {
      s.vy += vh * 0.25 * dt;
      s.vx *= 1 - dt * 0.8;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const r = 9 * dpr;
      ctx.globalAlpha = s.a;
      ctx.drawImage(glowSprite(s.c), s.x - r, s.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    // Konfetti: schießt hoch, bremst, taumelt dann flatternd herab (die Breite pulsiert – es dreht sich im Licht)
    fx.confetti = fx.confetti.filter((c) => c.y < vh * 1.05 && (c.a -= dt * 0.07) > 0);
    fx.streamers = fx.streamers.filter((m) => m.y - m.len < vh && (m.a -= dt * 0.08) > 0);
    if (fx.confetti.length || fx.streamers.length) {
      ctx.globalCompositeOperation = "source-over";
      for (const c of fx.confetti) {
        c.vy = c.vy < vh * 0.1 ? c.vy + vh * 1.4 * dt : vh * 0.1;
        c.vx *= 1 - dt * 1.6;
        c.ph += dt * 5;
        c.r += c.vr * dt;
        c.x += (c.vx + Math.sin(c.ph) * vh * 0.05) * dt;
        c.y += c.vy * dt;
        const flip = Math.abs(Math.cos(c.ph * 1.3)), w = c.w * (0.3 + 0.7 * flip), h = c.h;
        if (c.z !== undefined) {
          deepPiece(ctx, st, c, flip, w, h);
          continue;
        }
        ctx.globalAlpha = clamp(c.a, 0, 1) * (0.55 + 0.45 * flip);
        ctx.fillStyle = `rgb(${c.c[0]},${c.c[1]},${c.c[2]})`;
        const co = Math.cos(c.r), si = Math.sin(c.r);
        ctx.setTransform(co, si, -si, co, c.x, c.y);
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Luftschlangen: geschwungene Bänder, die langsam von oben herabsinken
      ctx.lineWidth = 4 * (vh / 720);
      ctx.lineCap = "round";
      for (const m of fx.streamers) {
        m.y += m.vy * dt;
        m.ph += dt * 2;
        ctx.globalAlpha = clamp(m.a, 0, 1) * 0.85;
        ctx.strokeStyle = `rgb(${m.c[0]},${m.c[1]},${m.c[2]})`;
        ctx.beginPath();
        for (let k = 0; k <= 10; k++) {
          const f = k / 10, x = m.x + Math.sin(m.ph + f * 7) * 14 * dpr, y = m.y - f * m.len;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
    }
    // Stroboskop: kurzer weißer Blitz, der in ~0,1 s verlischt
    if (fx.strobe > 0.02) {
      ctx.fillStyle = `rgba(255,255,255,${(fx.strobe * 0.3).toFixed(3)})`;
      ctx.fillRect(0, 0, vw, vh);
      fx.strobe *= Math.exp(-dt * 28);
    }
  }

  // Bühneneffekte auf ein gesungenes Wort (stagefx.js fragt): true = gezündet. Nur wo sie hingehören – nicht im
  // Wohnzimmer, nicht in ruhigen Locations, nicht ohne Bühneneffekte (Leicht, Stärke niedrig); Raketen nur im Freien
  let hv = null, hst = null;
  const hookOk = () => !!hst?.fx && !hst.px.blackout && hv.decor !== "fairy" && !hv.calm;
  const hooks = {
    pyro: () => {
      if (!hookOk()) return false;
      for (const f of [0.2, 0.8]) fx.flames.push({ x: vw * f, t: 0 });
      return true;
    },
    co2: () => {
      if (!hookOk()) return false;
      for (let k = 0; k < 4; k++) fx.jets.push({ x: vw * (0.12 + (0.76 * k) / 3), t: 0, h: vh * (0.5 + Math.random() * 0.15) });
      return true;
    },
    rockets: () => {
      const big = hv.decor === "towers" || hv.decor === "stands";
      if (!hookOk() || !(big || hv.open) || fx.rockets.length >= 4) return false;
      for (let k = 0; k < 2; k++) fx.rockets.push({ x: vw * (0.2 + Math.random() * 0.6), y: vh, vy: -vh * (1.1 + Math.random() * 0.3), c: hst.pal[k % 3] });
      return true;
    },
    confetti: () => {
      if (!hst?.fx || hv.decor === "fairy" || hv.calm) return false;
      confetti(hst.pal, hv.decor === "towers" || hv.decor === "stands", true);
      return true;
    },
  };

  /* ---------------------------------------------------------------- Publikum */
  // Jede Bewegung ist an die Schlagphase gekoppelt (0 = genau auf dem Schlag): Sprünge LANDEN auf dem Schlag,
  // Nicken geht auf dem Schlag runter, Klatschen sitzt auf 2 und 4 – so kann nichts zu früh oder zu spät sein.
  // WAS sie tun, wählt eine träge Stimmung aus dem Song (Energiekurve, Aufbau, Drop, Break) und das Genre:
  // Rave/Techno springen und pumpen, Rock/Metal bangen, Pop klatscht, Latin/Afro wippen, Reggae skankt,
  // Hip-Hop nickt, ruhige Musik wiegt mit Handylicht und Feuerzeug.
  // Was die Menge tut (Stimmung, Bewegung je Genre und Teil des Songs, wer springt): crowd.js
  const mind = createCrowdMind();
  // Lichtermeer: bei Balladen und ruhigen, getragenen Songs halten im Refrain viele Handys und Feuerzeuge hoch
  // und schwenken sie gemeinsam langsam hin und her (über zwei Takte)
  const SEA = new Set(["ballad", "gospel", "soul", "rnb", "blues", "country", "cinematic", "chill", "classical", "acoustic", "christmas", "postrock", "musical"]);
  kinSet(SEA, "l");
  const sea = { a: 0 };
  // (dazu jeder langsame, leise Song im Refrain, in der Bridge und im Outro – crowd.js dance().sea)
  function seaLevel(px, dt, st, D) {
    const genre = SEA.has(px.key) && (st.bpm || 120) < 120 && px.energy > 0.32 && !px.blackout ? clamp((px.energy - 0.32) * 2.2, 0, 1) : 0;
    // (1.35: px.sea – Lichtermeer der Lichtsprache je Genre, genrelight.js)
    const on = Math.max(genre, px.sea || 0, (D?.sea || 0) * clamp((px.energy - 0.18) * 3, 0, 1));
    sea.a += (on - sea.a) * (1 - Math.exp(-dt * (on > sea.a ? 0.8 : 0.5)));
    return sea.a;
  }
  // immer gleiche Zufallszahl je Person und Takt: wer in diesem Takt springt, steht fest (kein Flackern)
  const hash = (a, b) => {
    const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  let crowd = null, crowdA = 0;
  const rowA = [1, 1, 1];
  // Farbe des Lichts der Welle (aus der Bühnenfarbe, aufgehellt; ein Feld für alle Bilder)
  const washC = [255, 255, 255];
  // Frisuren und Kopfbedeckungen, von hinten gesehen: viele verschiedene Umrisse statt einer Reihe gleicher Köpfe
  const HAIR = ["", "short", "short", "buzz", "long", "long", "bob", "pony", "bun", "pigtails", "cap", "beanie", "hat", "afro", "curl", "spiky", "hood"];
  // hintere, kleine Reihen: nur grobe Umrisse – feine Unterschiede sieht dort niemand, und es braucht weniger Körperbilder
  const FAR_HAIR = { short: "", buzz: "", spiky: "", bob: "long", pony: "long", pigtails: "long", beanie: "cap", hood: "cap", curl: "afro" };
  const BUILD = [0.86, 0.95, 1.05, 1.17];
  // Arme: Ober- und Unterarm (Länge in Körpereinheiten), Ellbogen per Zwei-Gelenk-Rechnung
  const L1 = 26, L2 = 25;
  function makeCrowd(u, v) {
    const people = [];
    let id = 0;
    v.rows.forEach(([row, scale, gap], lv) => {
      // kleine (hintere) Reihen zeichnen vereinfacht: gröbere Frisuren, Arme als Strich
      const far = scale < 0.66;
      for (let x = -vw * 0.15; x < vw * 1.15; x += gap * u * (0.8 + Math.random() * 0.45)) {
        const r = Math.random;
        const h0 = HAIR[Math.floor(r() * HAIR.length)];
        people.push({
          id: id++, x, row, lv, far, sc: scale, s: scale * (0.88 + r() * 0.26), ph: r() * 6.3, up: r(), hand: r() < 0.5 ? -1 : 1,
          hair: far ? (FAR_HAIR[h0] ?? h0) : h0,
          // Statur (vier Stufen) und Kleidung (nichts, Kapuze, Kragen, Rucksack) – wenige Stufen = wenige Körperbilder
          wd: far ? 1 + Math.floor(r() * 2) : Math.floor(r() * 4), det: far ? 0 : Math.floor(r() * 4),
          // eigene kleine Verzögerung: nicht alle reagieren im selben Augenblick auf den Schlag
          lag: r() * 0.09,
          gadget: r() < 0.16 ? "phone" : r() < 0.26 ? "lighter" : "", arm: 0, spr: null, pk: "",
        });
      }
    });
    return { w: vw, venue: v, people, lift: -1, liftUntil: 0, wave: -1, nextWave: 0, flashes: [], lastPh: -1, phOff: 0, pk: "", T: [] };
  }
  const mixC = (a, b, f) => [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * f));
  const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  // Farben einer Reihe: vorne fast schwarz, nach hinten heller im farbigen Dunst (Luftperspektive);
  // Kanten im Gegenlicht der Bühne (Songfarben, aufgehellt) – vorne kräftig, hinten weich
  function tones(z, pal) {
    // z: Tiefe 0 = hinten (im Dunst, nah an der Bühne) … 1 = vorne (fast schwarz, scharf)
    const dark = [7, 6, 14], light = mixC(mixC(pal[0], pal[2], 0.45), [255, 255, 255], 0.35);
    const base = mixC(dark, mixC(dark, pal[1], 0.45), 0.06 + (1 - z) * 0.26);
    const low = mixC(base, [0, 0, 0], 0.35 * z);
    return {
      top: css(mixC(base, light, 0.08 + (1 - z) * 0.04)), low: css(low), rim: css(mixC(base, light, 0.85 - (1 - z) * 0.35)),
      mid: css(mixC(base, light, 0.4 - (1 - z) * 0.15)), det: css(mixC(base, light, 0.05)), arm: css(mixC(base, light, 0.06)),
      chair: css(mixC(base, [120, 28, 40], 0.3)), chairLow: css(mixC(low, [70, 14, 22], 0.25)), ext: css(low),
    };
  }
  // Silhouette mit Gegenlicht: erst ganz in Kantenfarbe, darüber (nur innen) zweimal versetzt der Körper –
  // es bleibt ein heller Saum oben und zur Bühnenmitte hin. Einmal ins Körperbild gemalt, kostet beim Zeichnen nichts.
  function paint(x, P, S, top, bottom, T, c0, c1) {
    // der Saum ist oben (Schultern, Scheitel) am hellsten und läuft an den Seiten nach unten aus
    const lin = (a, b, c) => {
      const g = x.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, a);
      g.addColorStop(0.45, b);
      g.addColorStop(1, c);
      return g;
    };
    x.fillStyle = lin(T.rim, T.mid, c1);
    x.fill(P);
    x.globalCompositeOperation = "source-atop";
    x.translate(-0.55 * S, 0.75 * S);
    x.fillStyle = lin(T.mid, c0, c1);
    x.fill(P);
    x.translate(-0.55 * S, 0.75 * S);
    const g = x.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    x.fillStyle = g;
    x.fill(P);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "source-over";
  }
  // alle Teilformen im Uhrzeigersinn (am Bildschirm), damit sie sich beim Füllen vereinigen statt Löcher zu stanzen
  function bodyPath(cx, y, S, W, det) {
    const P = new Path2D(), X = (d) => cx + d * S, Y = (d) => y + d * S;
    const n = 4.4, sh = 21.5 * W, hip = 20 * W;
    P.moveTo(X(-n), Y(-50));
    P.lineTo(X(n), Y(-50));
    // Nacken → Schulter → runder Oberarm → leicht schmaler zur Taille (Arme hängen in der Silhouette mit)
    P.quadraticCurveTo(X(n + 6 * W), Y(-48.6), X(sh - 3), Y(-45.6));
    P.bezierCurveTo(X(sh + 0.6), Y(-44.6), X(sh + 1.1), Y(-40), X(sh + 0.7), Y(-35));
    P.quadraticCurveTo(X(sh - 0.2), Y(-14), X(hip), Y(20));
    P.lineTo(X(-hip), Y(20));
    P.quadraticCurveTo(X(-sh + 0.2), Y(-14), X(-sh - 0.7), Y(-35));
    P.bezierCurveTo(X(-sh - 1.1), Y(-40), X(-sh - 0.6), Y(-44.6), X(-sh + 3), Y(-45.6));
    P.quadraticCurveTo(X(-n - 6 * W), Y(-48.6), X(-n), Y(-50));
    P.closePath();
    if (det === 1) {
      // Kapuze im Nacken
      P.moveTo(X(10.5), Y(-47.5));
      P.ellipse(X(0), Y(-47.5), 10.5 * S, 5.2 * S, 0, 0, Math.PI * 2);
    } else if (det === 2) {
      // hochgestellter Jackenkragen
      P.moveTo(X(-8.5), Y(-45.5));
      P.lineTo(X(-6.6), Y(-53.5));
      P.lineTo(X(6.6), Y(-53.5));
      P.lineTo(X(8.5), Y(-45.5));
      P.closePath();
    }
    return P;
  }
  function headPath(ox, oy, S, hair) {
    const P = new Path2D(), X = (d) => ox + d * S, Y = (d) => oy + d * S;
    const E = (cx, cy, rx, ry) => {
      P.moveTo(X(cx + rx), Y(cy));
      P.ellipse(X(cx), Y(cy), rx * S, ry * S, 0, 0, Math.PI * 2);
    };
    const rx = hair === "buzz" ? 8 : 8.6, ry = hair === "buzz" ? 9.6 : 10.2;
    E(0, 0, rx, ry);
    if (["", "short", "buzz", "cap", "spiky", "pony", "bun"].includes(hair)) {
      E(-rx + 0.3, 1.4, 1.7, 2.9);
      E(rx - 0.3, 1.4, 1.7, 2.9);
    }
    const tail = (x0, dir) => {
      P.moveTo(X(x0 - 2), Y(-4));
      P.lineTo(X(x0 + 2.2), Y(-4));
      P.quadraticCurveTo(X(x0 + 2.2 + dir * 2.6), Y(8), X(x0 + dir * 3), Y(19));
      P.quadraticCurveTo(X(x0 + dir * 1.2), Y(20.5), X(x0 - 0.6), Y(18));
      P.quadraticCurveTo(X(x0 + 0.4), Y(6), X(x0 - 2), Y(-4));
      P.closePath();
    };
    if (hair === "short") E(0, -1.6, 9.2, 9.6);
    else if (hair === "long" || hair === "bob") {
      const b = hair === "long" ? 22 : 10, f = hair === "long" ? 11.4 : 10.6;
      E(0, -1.5, 9.6, 10);
      P.moveTo(X(-9.6), Y(-2));
      P.lineTo(X(9.6), Y(-2));
      P.quadraticCurveTo(X(f), Y(b * 0.55), X(f - 0.8), Y(b));
      P.quadraticCurveTo(X(0), Y(b + 2.5), X(-f + 0.8), Y(b));
      P.quadraticCurveTo(X(-f), Y(b * 0.55), X(-9.6), Y(-2));
      P.closePath();
    } else if (hair === "pony") {
      E(0, -1.4, 9, 9.6);
      tail(0.4, 1);
      E(0.4, -3, 2.8, 2.3);
    } else if (hair === "bun") {
      E(0, -1.4, 9, 9.6);
      E(0, -11.6, 4.6, 4.2);
    } else if (hair === "pigtails") {
      E(0, -1.4, 9, 9.6);
      E(-9.6, 5.5, 2.6, 6.6);
      E(9.6, 5.5, 2.6, 6.6);
    } else if (hair === "cap") {
      E(0, -3, 9.5, 8.6);
      E(0, -1.4, 11.4, 1.5);
      E(0, -11.4, 1.4, 1.1);
    } else if (hair === "beanie") {
      E(0, -4.6, 9.6, 9.8);
      P.rect(X(-9.9), Y(-3.6), 19.8 * S, 3.6 * S);
      E(0, -15.2, 3.2, 3);
    } else if (hair === "hat") {
      E(0, -4.6, 15.5, 2.3);
      P.roundRect(X(-7.4), Y(-15), 14.8 * S, 10.6 * S, [3.6 * S, 3.6 * S, 0, 0]);
    } else if (hair === "afro" || hair === "curl") {
      const R = hair === "afro" ? 12.4 : 9.8, c = hair === "afro" ? -3 : -2, k = hair === "afro" ? 11 : 8, br = hair === "afro" ? 3.3 : 2.7;
      E(0, c, R, R);
      for (let i = 0; i < k; i++) {
        const a = hair === "afro" ? (i / k) * Math.PI * 2 : Math.PI + (i / (k - 1)) * Math.PI;
        E(Math.cos(a) * (R - 1.2), c + Math.sin(a) * (R - 1.2), br, br);
      }
    } else if (hair === "spiky") {
      E(0, -1.4, 9, 9.6);
      for (let k = -2; k <= 2; k++) {
        const bx = k * 3.6, by = -8.6 + Math.abs(k) * 1.1;
        P.moveTo(X(bx - 2.2), Y(by));
        P.lineTo(X(bx + k * 0.9), Y(by - 5.6 + Math.abs(k) * 0.9));
        P.lineTo(X(bx + 2.2), Y(by));
        P.closePath();
      }
    } else if (hair === "hood") {
      P.moveTo(X(-12.5), Y(17));
      P.quadraticCurveTo(X(-13.8), Y(-8), X(-5), Y(-13.6));
      P.quadraticCurveTo(X(0), Y(-15.6), X(5), Y(-13.6));
      P.quadraticCurveTo(X(13.8), Y(-8), X(12.5), Y(17));
      P.closePath();
    }
    return P;
  }
  // Körperbilder: einmal je Reihe, Frisur, Statur, Kleidung und Palette gemalt, danach nur noch drawImage.
  // Jede Reihe in ihrer eigenen Größe (hinten klein = wenig Speicher, beim Zeichnen nie vergrößert).
  // Ein Stadion braucht so rund 130 Bilder je Palette; nur die ältesten verwerfen (zuerst die der vorigen Palette).
  const bodySprites = new Map();
  let palKey = "", spriteBudget = 0, firstBudget = 0;
  function bodySprite(p, u, T, seated) {
    const key = `${p.lv}|${p.sc}|${p.hair}|${p.wd}|${p.det}|${seated ? 1 : 0}|${palKey}|${u.toFixed(2)}`;
    let sp = bodySprites.get(key);
    if (sp) return sp;
    // Palettenwechsel: höchstens ein paar Dutzend neue Bilder je Bild – wer noch keins hat, behält kurz das alte
    if (spriteBudget-- <= 0) return null;
    prof.bodyMiss++;
    if (bodySprites.size >= 200) bodySprites.delete(bodySprites.keys().next().value);
    const S = p.sc * 1.14 * u, W = BUILD[p.wd], pad = 2;
    const bwU = Math.max(46 * W, seated ? 52 : 0);
    // hintere Reihen: Kopf gleich mit ins Körperbild (ein drawImage statt zwei – dort nickt man nur ein paar Pixel)
    const top = p.far ? 86 : 57;
    const w = Math.ceil(bwU * S) + pad * 2, h = Math.ceil((top + 21) * S) + pad * 2;
    const c = makeCanvas(w, h);
    c.width = w;
    c.height = h;
    const x = c.getContext("2d"), cx = w / 2, y = pad + top * S;
    paint(x, bodyPath(cx, y, S, W, p.det), S, y - 56 * S, y + 20 * S, T, T.top, T.low);
    if (p.det === 3) {
      // Rucksack: Riemen und Packsack nur als leicht hellere Fläche auf dem Rücken
      x.globalCompositeOperation = "source-atop";
      x.fillStyle = T.det;
      x.beginPath();
      x.roundRect(cx - 9 * W * S, y - 33 * S, 18 * W * S, 27 * S, 5 * S);
      x.fill();
      x.strokeStyle = T.det;
      x.lineWidth = 1.6 * S;
      x.beginPath();
      x.moveTo(cx - 10 * W * S, y - 46 * S);
      x.lineTo(cx - 9.5 * W * S, y - 34 * S);
      x.moveTo(cx + 10 * W * S, y - 46 * S);
      x.lineTo(cx + 9.5 * W * S, y - 34 * S);
      x.stroke();
      x.globalCompositeOperation = "source-over";
    }
    if (seated) {
      // Konzertsaal: Rückenlehne des Sitzes vor dem Körper (Samt, oben mit Lichtkante)
      const Q = new Path2D();
      Q.roundRect(cx - 25 * S, y - 16 * S, 50 * S, 36 * S, [6 * S, 6 * S, 0, 0]);
      paint(x, Q, S * 0.7, y - 16 * S, y + 20 * S, T, T.chair, T.chairLow);
    }
    const hw = Math.ceil(36 * S) + pad * 2, hh = Math.ceil(48 * S) + pad * 2;
    const hc = makeCanvas(hw, hh);
    hc.width = hw;
    hc.height = hh;
    const ox = hw / 2, oy = pad + 20 * S;
    const hx = hc.getContext("2d");
    paint(hx, headPath(ox, oy, S, p.hair), S, oy - 20 * S, oy + 26 * S, T, T.top, T.low);
    // Hals dahinter, ohne Lichtsaum: der nickende Kopf reißt nie vom Körper ab
    hx.globalCompositeOperation = "destination-over";
    hx.fillStyle = T.top;
    hx.fillRect(ox - 3.4 * S, oy + 4 * S, 6.8 * S, 15 * S);
    hx.globalCompositeOperation = "source-over";
    if (p.far) x.drawImage(hc, cx - ox, y - 64 * S - oy);
    sp = { c, w, h, ax: cx, ay: y, head: p.far ? null : hc, hox: ox, hoy: oy, S, ext: seated ? T.chairLow : T.ext, ew: seated ? 50 : 40 * W };
    bodySprites.set(key, sp);
    return sp;
  }
  function drawCrowd(ctx, px, pal, dpr, rgba, dt, st, v, A) {
    const u = Math.max(0.75, vh / (950 * dpr)) * dpr;
    // neue Fenster- oder Bildgröße (z. B. die Leistungsstufe wechselt): dieselben Leute, nur mitskaliert –
    // neu würfeln ließe das ganze Publikum mitten im Song springen. Neu nur bei einer anderen Location.
    if (crowd && crowd.venue === v && crowd.w !== vw) {
      const f = vw / crowd.w;
      for (const p of crowd.people) p.x *= f;
      crowd.w = vw;
    }
    if (!crowd || crowd.venue !== v) crowd = makeCrowd(u, v);
    if (!crowd.people.length) return;
    // Farben der Körperbilder: ruhige Grundfarbe des Songs, gerastert und erst bei deutlicher Änderung neu.
    // Vorher bekam die Menge jede Zwischenfarbe der Licht-Überblendung – beim Songwechsel malte sie so zwei
    // Sekunden lang in jedem Bild Dutzende Körperbilder neu, und die Bildrate halbierte sich.
    const src = st.crowdPal || pal;
    if (!crowd.palC || src.some((c, i) => c.some((x, k) => Math.abs(x - (crowd.palC[i]?.[k] ?? -99)) > 18))) [crowd.palC, crowd.palU] = [src.map((c) => c.map((x) => Math.round(x / 6) * 6)), -1];
    const cp = crowd.palC;
    // Schlüssel nur neu bauen, wenn sich Farben oder Größe ändern (sonst zwei neue Zeichenketten je Bild)
    if (crowd.palU !== u) [crowd.palU, palKey, crowd.pkNow] = [u, `${cp[0].join()}|${cp[1].join()}|${cp[2].join()}`, `${cp[0].join()}|${cp[1].join()}|${cp[2].join()}|${u.toFixed(2)}`];
    const pk = crowd.pkNow;
    if (crowd.pk !== pk) {
      crowd.pk = pk;
      crowd.T = v.rows.map((_, lv) => tones(v.rows.length > 1 ? lv / (v.rows.length - 1) : 1, cp));
      // Farbe des Dunsts zwischen den Reihen: Bühnenlicht, etwas entsättigt (steht mit den Körperfarben fest)
      crowd.veilC = mixC(mixC(cp[1], cp[0], 0.4), [150, 150, 165], 0.35);
    }
    // neue Farben: höchstens 4 neue Körperbilder je Bild (je ~3 ms im Venue-Thread) – der Rest behält kurz die alten (dunkle Silhouetten,
    // der Wechsel ist nach gut einer halben Sekunde durch und fällt nicht auf)
    spriteBudget = 4;
    firstBudget = 12;
    const X = mind.mood(px, dt, st.hype), t = st.t;
    const D = dance(px, X, v.seated, st.bpm), style = D.style;
    const SEAa = seaLevel(px, dt, st, D);
    // Schlagphase (0 = Schlag): schnelle Songs bewegen sich im halben Tempo
    const half = st.bpm > 150;
    const beatN = px.beatIdx >= 0 ? px.beatIdx : Math.floor(t * (st.bpm / 60));
    // Takt-Sprung (Songwechsel, neue Analyse): den Versatz aufnehmen und über ~1 s abbauen – sonst zucken alle
    // Tänzer gleichzeitig in eine neue Haltung
    const raw = clamp(px.phase ?? 0, 0, 1);
    if (crowd.lastPh >= 0) {
      let d = raw - ((crowd.lastPh + (dt || 0) * (st.bpm / 60)) % 1);
      d -= Math.round(d);
      if (Math.abs(d) > 0.12) crowd.phOff += d;
    }
    crowd.lastPh = raw;
    crowd.phOff *= Math.exp(-(dt || 0.016) * 3);
    if (Math.abs(crowd.phOff) < 0.005) crowd.phOff = 0;
    const phi = (((raw - crowd.phOff) % 1) + 1) % 1;
    const bar = Math.floor(beatN / 4), inBar = px.inBar ?? beatN & 3;
    const beatPos = beatN + phi;
    // Anspannung vor dem Drop: alle gehen leicht in die Knie und die Hände kommen schon halb hoch
    const build = D.crouch;
    // La-Ola: in der Spitze etwa alle 20 s eine Welle über zwei Takte
    if (X > 0.65 && t > crowd.nextWave && crowd.wave < 0) [crowd.wave, crowd.nextWave] = [t, t + 20 + Math.random() * 10];
    const waveX = crowd.wave >= 0 ? ((t - crowd.wave) / ((8 * 60) / st.bpm)) * vw * 1.3 - vw * 0.15 : -1e9;
    if (crowd.wave >= 0 && waveX > vw * 1.2) crowd.wave = -1;
    // Dunst über der Menge
    const hz = 260 * u, haze = ctx.createLinearGradient(0, vh, 0, vh - hz);
    haze.addColorStop(0, rgba(pal[1], ((0.1 + 0.18 * X) * v.haze).toFixed(3)));
    haze.addColorStop(1, rgba(pal[1], 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, vh - hz, vw, hz);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = A;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const glows = [];
    let arms = new Path2D(), fore = new Path2D(), nArms = 0, curLv = -1, lastFill = "";
    // Gegenlicht: ein Streifen leuchtender Dunst hinter den Köpfen, der mit Kick und Drop aufglüht
    {
      // tiefe Töne: der Dunst über den Köpfen glüht, solange der Bass hält, und hebt sich kurz bei jedem neuen tiefen Ton
      const top = vh * 0.72, glow = (0.07 + px.kickEnv * 0.12 * (0.4 + px.energy) + px.drop * 0.1 + (px.bass || 0) * 0.08 + (px.bassPulse || 0) * 0.05) * A;
      const g = ctx.createLinearGradient(0, top, 0, vh);
      g.addColorStop(0, rgba(pal[0], 0));
      g.addColorStop(0.55, rgba(pal[0], glow.toFixed(3)));
      g.addColorStop(1, rgba(pal[1], (glow * 0.6).toFixed(3)));
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.fillRect(0, top, vw, vh - top);
      ctx.globalCompositeOperation = "source-over";
    }
    // Qualitätsstufe: hintere Reihen blenden weich aus und ein, statt schlagartig zu verschwinden
    for (let r = 0; r < 3; r++) rowA[r] += ((r <= st.quality ? 1 : 0) - rowA[r]) * (1 - Math.exp(-dt * 2));
    // Arme einer Reihe auf einmal: vorne Oberarme kräftig, Unterarme schmaler (zwei Striche mit runden Enden =
    // Ellbogen und Faust), hinten ein einziger Strich. Gefüllte Flächen mit Lichtsaum sahen kaum besser aus,
    // kosteten aber beim Rastern das Doppelte.
    const flushArms = (lv) => {
      if (!nArms) return;
      const [row, sc] = v.rows[lv], k = sc * u;
      ctx.globalAlpha = A * rowA[row];
      ctx.strokeStyle = crowd.T[lv].arm;
      ctx.lineWidth = (sc < 0.66 ? 5.6 : 7.2) * k;
      ctx.stroke(arms);
      if (sc >= 0.66) {
        ctx.lineWidth = 5.8 * k;
        ctx.stroke(fore);
        fore = new Path2D();
      }
      arms = new Path2D();
      nArms = 0;
    };
    // Handylichter, Feuerzeuge und Kamerablitze einer Reihe gleich nach ihr zeichnen – die Reihen davor
    // verdecken sie dann (vorher lagen alle Lichter über allen Köpfen und schienen durch die Leute vorne)
    const flushLights = (lv) => {
      ctx.globalCompositeOperation = "lighter";
      for (const [gx, gy, kind, s1, r0] of glows) {
        const r = (kind === "phone" ? 16 : 13 + Math.sin(t * 13 + gx) * 2) * s1;
        ctx.globalAlpha = (kind === "phone" ? 0.85 : 0.6) * (1 - r0 * 0.25) * A * rowA[r0];
        ctx.drawImage(glowSprite(kind === "phone" ? px.seaCol || [170, 200, 255] : [255, 170, 70]), gx - r, gy - r, r * 2, r * 2);
      }
      glows.length = 0;
      for (const f of crowd.flashes) {
        if ((f.lv ?? 0) !== lv) continue;
        const r = 34 * f.s;
        ctx.globalAlpha = f.a * A;
        ctx.drawImage(glowSprite([255, 255, 255]), f.x - r, f.y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = "source-over";
    };
    // Luftperspektive: nach jeder hinteren Reihe ein Schleier Dunst in der Farbe des Bühnenlichts – wer weiter hinten
    // steht, liegt unter mehr Schleiern (heller, flauer, weniger Kontrast); die vorderste Reihe bleibt schwarz und scharf
    const medNow = st.med ?? 0.7, veilC = crowd.veilC;
    // 1.36 Licht der Welle (Stoßwelle des Drops, Lichtwelle im Takt – roomcam.js): rollt Reihe für Reihe von der Bühne
    // nach vorn, als heller Schein über den Köpfen der Reihe (die Reihen davor verdecken ihn)
    const washAt = (lv) => {
      const d = 0.6 + 0.45 * (v.rows.length > 1 ? lv / (v.rows.length - 1) : 1);
      let w = 0;
      if (wvA >= 0) w = wvS * Math.exp(-(((wvA - (d - WAVE_D0) / WAVE_V - 0.05) / 0.12) ** 2)) * (st.noFlash ? 0.35 : 1);
      if (btA >= 0 && !st.noFlash) w = Math.max(w, 0.3 * Math.exp(-(((btA - (d - WAVE_D0) / SWEEP_V - 0.04) / 0.15) ** 2)));
      return w * lvK;
    };
    const wash = (lv) => {
      const w = washAt(lv);
      if (w < 0.01) return;
      const sc = v.rows[lv][1], top = vh - 150 * sc * u, hgt = 170 * sc * u;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.45, w * 0.42) * A;
      ctx.drawImage(glowSprite(washC, true), -vw * 0.15, top - hgt * 0.45, vw * 1.3, hgt);
      ctx.globalCompositeOperation = "source-over";
    };
    const veil = (lv) => {
      wash(lv);
      const [row, sc] = v.rows[lv], top = vh - 150 * sc * u, al = (0.05 + 0.1 * medNow) * Math.min(1.5, v.haze) * A * rowA[row];
      if (al < 0.01 || (st.quality ?? 2) < 1) return;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.3, al);
      ctx.drawImage(bandSprite(veilC), 0, top, vw, vh - top);
      ctx.globalCompositeOperation = "source-over";
    };
    const mid = vw / 2;
    // sichtbarer Ausschnitt (mit Kamerazoom): Leute außerhalb nur weiterrechnen, nicht zeichnen
    const cs = st.cam?.s || 1, ctx0 = ((1 - cs) * vw) / 2 + ((st.cam?.x || 0) + (st.dep?.on ? st.dep.x * 34 : 0)) * dpr;
    // (mit der Tiefen-Kamera rücken Leute vom Rand ins Bild: etwas Spielraum)
    // (in Ruhe genau der Ausschnitt der flachen Bühne – auch wer am Rand nur mit einem Arm ins Bild ragt, wird gleich behandelt)
    const sv = st.view, moving = !!sv && !!(sv.x || sv.y || sv.z || sv.r);
    const mg = moving ? vw * 0.12 : 0, vx0 = -ctx0 / cs - mg, vx1 = (vw - ctx0) / cs + mg;
    // 1.36 Spiel mit dem Raum (roomcam.js): Jubel um einen Klick (ein Ring von der Stelle aus – Hände hoch, ein Hüpfer),
    // Hände hoch im Lichtkreis des Verfolgers, die Stoßwelle des Drops springt Reihe für Reihe von der Bühne nach vorn
    const ckA = sv && sv.ca >= 0 ? sv.ca : -1, ckX = (sv?.cx || 0) * vw, ckY = Math.max(sv?.cy || 0, 0.62) * vh;
    const spA = sv?.sa || 0, spX = (sv?.sx || 0) * vw, spY = (sv?.sy || 0) * vh, spR = vh * 0.17;
    const wvA = sv && sv.wv >= 0 && sv.ws > 0 ? sv.wv : -1, wvS = sv?.ws || 0, btA = sv && sv.bt >= 0 ? sv.bt : -1;
    const play = ckA >= 0 || spA > 0.04 || wvA >= 0, lvK = (px.level ?? 3) >= 3 ? 1 : 0.75;
    if (wvA >= 0 || btA >= 0) for (let k = 0; k < 3; k++) washC[k] = (pal[0][k] * 2 + 255) / 3;
    for (const p of crowd.people) {
      if (p.lv !== curLv) {
        if (curLv >= 0) {
          flushArms(curLv);
          flushLights(curLv);
          veil(curLv);
        }
        curLv = p.lv;
        if (st.view) layer(ctx, st, 0.6 + 0.45 * (v.rows.length > 1 ? curLv / (v.rows.length - 1) : 1), 0, true);
      }
      const ra = rowA[p.row];
      if (ra < 0.02) continue;
      if (p.pk !== pk) {
        // wer noch gar kein Körperbild hat (Menge erscheint), bekommt eins aus einem eigenen Topf: sonst tauchten
        // die Leute beim ersten Mal einzeln nacheinander auf
        if (!p.spr && firstBudget-- > 0) spriteBudget++;
        const sp2 = bodySprite(p, u, crowd.T[p.lv], v.seated);
        if (sp2) [p.spr, p.pk] = [sp2, pk];
      }
      const sp = p.spr;
      if (!sp) continue;
      ctx.globalAlpha = A * ra;
      const s1 = p.s * u, me = clamp(X + (p.up - 0.5) * 0.3, 0, 1);
      // La-Ola: weicher Buckel, der durch die Reihe läuft (statt an/aus mitten im Sprung)
      const wave = waveX > -1e8 ? Math.exp(-(((p.x - waveX) / (75 * u)) ** 2)) : 0;
      const inWave = wave > 0.35;
      // eigener Takt der Person: ein paar Hundertstel nach dem Schlag – die Menge reagiert gestaffelt, nicht wie ein Uhrwerk
      const bp = beatPos - p.lag, bN = Math.floor(bp), ph = bp - bN;
      const cyc = half ? ((bN & 1) + ph) / 2 : ph, cycN = half ? bN >> 1 : bN;
      const down = Math.exp(-ph * 6);
      // --- Körper: springen / wippen / skanken – alles phasenstarr. Ob jemand springt, steht zu Beginn jedes
      // Sprungs fest – ändert sich die Stimmung mitten in der Luft, wird der Sprung trotzdem zu Ende gesprungen
      if (p.cyc !== cycN) {
        p.cyc = cycN;
        // auf ein Wort wie „jump“ springt ein Teil der Menge mit (wer ohnehin nur wiegt oder sitzt, nicht)
        p.jmp = jumps(D, me, hash(p.id, bar), px) || (wordJump > 0.05 && !v.seated && style !== "sway" && hash(p.id, bar + 7) < wordJump * 0.75);
      }
      let lift = wave * (14 + me * 18) * s1;
      // Sprung landet auf dem Schlag, danach kurz in die Knie (Landung federt)
      if (p.jmp) lift = Math.max(lift, (16 + me * 22) * s1 * 4 * cyc * (1 - cyc)) - 3 * s1 * Math.exp(-cyc * 16);
      else if (style === "bounce" && me > 0.3) lift = 6 * s1 * me * Math.sin(Math.PI * ph);
      else if (style === "skank" && me > 0.25) lift = 7 * s1 * me * Math.exp(-((ph - 0.5) ** 2) * 40);
      else if (me > 0.35) lift = 2.5 * s1 * me * Math.sin(Math.PI * ph);
      lift -= build * 4 * s1 * (0.4 + me * 0.6);
      // (Spiel mit dem Raum, siehe oben: react = Hände hoch 0..1)
      let react = 0;
      if (play) {
        const hy = vh - 70 * s1, sxp = lt.a * p.x + lt.c * hy + lt.e, syp = lt.b * p.x + lt.d * hy + lt.f;
        if (ckA >= 0) {
          // Ring von der Klickstelle aus (hintere Reihen liegen höher im Bild – sie kommen ein wenig später dran)
          const dd = Math.hypot(sxp - ckX, (syp - ckY) * 1.4) / vh, loc = ckA - dd * 1.1 - p.lag * 2;
          if (dd < 0.5 && loc > 0 && loc < 1.8) {
            const w = Math.min(1, 1.25 * (1 - dd / 0.5));
            react = w * Math.min(1, loc * 6) * (loc > 1.4 ? (1.8 - loc) / 0.4 : 1);
            if (loc < 0.5 && !v.seated) lift += (9 + me * 9) * s1 * w * Math.sin((Math.PI * loc) / 0.5);
          }
        }
        if (spA > 0.04) {
          const dd = Math.hypot(sxp - spX, (syp - spY) * 1.8);
          if (dd < spR) react = Math.max(react, Math.min(1, spA * (1 - dd / spR) * 1.6));
        }
        if (wvA >= 0) {
          // jede Reihe springt, wenn die Welle ihre Tiefe erreicht (die Reihe auf einmal, mit kleinem Versatz je Person)
          const loc = wvA - (0.6 + 0.45 * (v.rows.length > 1 ? p.lv / (v.rows.length - 1) : 1) - WAVE_D0) / WAVE_V - p.lag * 0.6;
          if (loc > 0 && loc < 1.3) {
            if (loc < 0.42 && !v.seated) lift += wvS * (12 + me * 14) * s1 * Math.sin((Math.PI * loc) / 0.42);
            react = Math.max(react, wvS * (loc < 1 ? 1 : (1.3 - loc) / 0.3));
          }
        }
      }
      // Wiegen mit Nachschwung: der Kopf folgt den Schultern etwas später und weiter
      const th = (bp / 2) * Math.PI + p.ph, swA = (2 + (1 - me) * 4) * s1;
      const sway = Math.sin(th) * swA;
      const base = vh + 8 * u, y = base - lift, x = p.x + sway;
      // --- Kopf: Nicken auf dem Schlag; Rock/Metal bangen kräftig
      const nodAmp = style === "bang" ? (me > 0.5 ? 9 : 4) : style === "nod" ? 6 : me > 0.3 ? 3 : 1;
      const nod = nodAmp * s1 * down * (0.4 + me * 0.6) * (1 - build * 0.5);
      const hdx = Math.sin(th - 0.55) * swA * 1.25 - sway + (style === "bang" ? nod * 0.3 * p.hand : 0);
      // auf den Schultern: dieselbe Person sitzt eine Etage höher und reißt die Arme hoch
      const lifted = p.id === crowd.lift;
      p.sh = (p.sh || 0) + ((lifted ? 1 : 0) - (p.sh || 0)) * (1 - Math.exp(-dt * 4)); // weich hoch auf die Schultern
      const yy = y - 58 * s1 * p.sh;
      // Licht kommt von der Bühnenmitte: rechts davon gespiegelt zeichnen, damit der Lichtsaum zur Mitte zeigt
      const vis = moving ? lt.a * x + lt.e > -110 * s1 * lt.a - vw * 0.04 && lt.a * x + lt.e < vw * 1.04 + 110 * s1 * lt.a : x > vx0 - 60 * s1 && x < vx1 + 60 * s1;
      // Messung (st.prof): Breite, die jede Reihe auf dem Bild abdeckt, und wo ihr oberer Rand steht
      if (prof.on && vis) {
        const sx = lt.a * x + lt.c * yy + lt.e, R = rowCov[p.lv] ||= [1e9, -1e9, 1e9];
        if (sx < R[0]) R[0] = sx;
        if (sx > R[1]) R[1] = sx;
        const sy = lt.b * x + lt.d * (vh - 150 * p.sc * u) + lt.f;
        if (sy < R[2]) R[2] = sy;
      }
      const k1 = s1 / sp.S, flip = p.x > mid, bx = flip ? -x : x, hx = bx + (flip ? -hdx : hdx);
      if (vis) {
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(sp.c, bx - sp.ax * k1, yy - sp.ay * k1 + (sp.head ? 0 : nod * 0.5), sp.w * k1, sp.h * k1);
        // Körper bis weit unter den Bildrand verlängern: beim Springen, auf den Schultern und bei
        // Kamerafahrten schwebt sonst ein abgeschnittener Oberkörper in der Luft
        if (lastFill !== sp.ext) ctx.fillStyle = lastFill = sp.ext;
        ctx.fillRect(bx - (sp.ew / 2) * s1, yy + 20 * s1 - 0.5, sp.ew * s1, vh * 0.6 + (base - yy));
        if (sp.head) ctx.drawImage(sp.head, hx - sp.hox * k1, yy - 64 * s1 + nod - sp.hoy * k1, sp.head.width * k1, sp.head.height * k1);
        if (flip) ctx.scale(-1, 1);
      }
      // --- Arme: hoch mit der Stimmung, Faust auf der Kick, Klatschen auf 2 und 4, Winken, Handys
      // im Lichtermeer machen immer mehr mit – wer, steht je Person fest; im Saal bleiben die Hände unten
      const inSea = SEAa > 0.05 && hash(p.id, 7) < 0.15 + 0.65 * SEAa;
      const gadget = inSea ? p.gadget || (hash(p.id, 9) < 0.55 ? "phone" : "lighter") : p.gadget;
      // „Hands up“: im Refrain gehen (fast) alle Hände gleichzeitig hoch – beide Arme, als großes V
      // (dazu im Refrain ein Teil der Menge von selbst – wer, steht je Person fest: crowd.js dance().hands)
      const allUp = !v.seated && (react > 0.45 || ((st.handsUp || 0) > 0.05 && hash(p.id, 11) < 0.92) || (D.hands > 0 && me > 0.4 && hash(p.id, 13) < D.hands));
      const au = armsUp(D, me, p.up);
      let wantUp = allUp ? 1 : v.seated && !inSea ? 0 : lifted || inWave || au === 1 ? 1 : inSea ? 0.9 : p.gadget && me < 0.5 ? 0.8 : au;
      if (!v.seated && build > 0.2 && me > 0.4 && p.up < 0.6) wantUp = Math.max(wantUp, 0.55 * build);
      if (react > 0.2) wantUp = Math.max(wantUp, Math.min(1, react * 1.2));
      // (wer jubelt, reißt die Arme schneller hoch)
      p.arm += (wantUp - p.arm) * (1 - Math.exp(-dt * (react > 0.2 ? 9 : 5)));
      const clapOn = style === "clap" && (inBar === 1 || inBar === 3) ? down : 0;
      const Wb = BUILD[p.wd];
      // (Zählschleife statt „of [-1, 1]“: kein neues Feld je Person und Bild)
      for (let side = -1; side <= 1; side += 2) {
        // der zweite Arm geht nur ganz mit hoch (halb gehobene Arme sähen wie Zeigen aus)
        const a = side === p.hand || allUp || me > 0.6 || style === "clap" || lifted ? p.arm : 0;
        // hängende Arme gehören zur Silhouette des Körperbilds – erst gehobene Arme werden einzeln gezeichnet
        if (a < 0.2 || !vis) continue;
        const sx = x + side * 16.5 * Wb * s1, sy = yy - 41 * s1;
        // Hände schwingen etwas hinter dem Körper her (Nachschwung)
        const ths = th - 0.35;
        let ux = side * (12 + 6 * Math.sin(ths)) * s1, uy = -50 * s1;
        if (style === "wave" || st.hype) ux = side * 16 * s1 + Math.sin(ths * 2) * 14 * s1;
        // Lichtermeer: alle schwenken im selben langsamen Bogen, leicht versetzt von links nach rechts
        if (inSea && side === p.hand) [ux, uy] = [side * 6 * s1 + Math.sin((bp / 8) * Math.PI * 2 - p.x / (vw * 0.9)) * 18 * s1, -56 * s1];
        if (style === "clap") [ux, uy] = [side * (14 - clapOn * 12) * s1, -40 * s1];
        if (allUp) [ux, uy] = [side * (20 + 4 * Math.sin(ths)) * s1, -54 * s1 - 6 * s1 * down];
        if ((style === "pump" || style === "jump" || style === "bang") && side === p.hand && me > 0.55) uy -= 14 * s1 * down;
        // Weg der Hand: vom gestreckt hängenden Arm erst am Körper hoch, dann nach oben-außen (Bogen statt Gerade)
        const b0 = (1 - a) * (1 - a), b1 = 2 * a * (1 - a), b2 = a * a;
        let hxA = sx + (b0 * side * 3 + b1 * side + b2 * ux / s1) * s1, hyA = sy + (b0 * 50 + b1 * 22) * s1 + b2 * uy;
        // Ellbogen: zwei Gelenke, nach außen geknickt – erst wenn die Hand über die Schulter kommt (darunter knickt er
        // zum Betrachter hin und bleibt hinter dem Körper); seitlich höchstens ein Stück, der Rest zeigt nach vorn; zu weit entfernte Hände bleiben am gestreckten Arm
        let dx = hxA - sx, dy = hyA - sy, d = Math.hypot(dx, dy) || 1;
        const dm = (L1 + L2 - 0.5) * s1;
        if (d > dm) [hxA, hyA, dx, dy, d] = [sx + (dx / d) * dm, sy + (dy / d) * dm, (dx / d) * dm, (dy / d) * dm, dm];
        const l1 = L1 * s1, l2 = L2 * s1, al = (l1 * l1 - l2 * l2 + d * d) / (2 * d), hh = Math.min(Math.sqrt(Math.max(0, l1 * l1 - al * al)), 9 * s1) * clamp((sy + 10 * s1 - hyA) / (30 * s1), 0, 1);
        let nx = -dy / d, ny = dx / d;
        if (nx * side < 0) [nx, ny] = [-nx, -ny];
        const ex = sx + (dx / d) * al + nx * hh, ey = sy + (dy / d) * al + ny * hh;
        arms.moveTo(sx, sy);
        arms.lineTo(ex, ey);
        if (p.far) arms.lineTo(hxA, hyA);
        else {
          fore.moveTo(ex, ey);
          fore.lineTo(hxA, hyA);
        }
        nArms++;
        if (side === p.hand && gadget && a > 0.5 && (inSea || me < 0.55 || gadget === "phone")) glows.push([hxA, hyA - 6 * s1, gadget, s1, p.row]);
      }
      // Kamerablitze aus der Menge: in der Spitze öfter
      // (mit „Keine Blitze“ bleiben die Handys dunkel)
      if (st.noFlash) {
        // nichts
      } else if (!st.paused && p.gadget === "phone" && Math.random() < dt * (0.03 + X * 0.25)) crowd.flashes.push({ x: x, y: yy - 70 * s1, a: 1, s: s1, lv: p.lv });
      // Blitzlicht-Gewitter (großer Refrain): viele Handys blitzen gleichzeitig
      else if (!st.paused && (st.flashStorm || 0) > 0.05 && Math.random() < dt * 2.2 * st.flashStorm) crowd.flashes.push({ x: x + p.hand * 18 * s1, y: yy - 92 * s1, a: 1, s: s1 * 0.8, lv: p.lv });
    }
    if (curLv >= 0) {
      flushArms(curLv);
      flushLights(curLv);
      wash(curLv);
    }
    ctx.globalCompositeOperation = "lighter";
    if (crowd.flashes.length > 160) crowd.flashes.splice(0, crowd.flashes.length - 160);
    crowd.flashes = crowd.flashes.filter((f) => (f.a -= dt * 7) > 0);
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- Bodennebel */
  // Langsam wabernde Nebelbänke über dem Boden, hinter der Menge. Die Scheinwerfer färben sie in den
  // Songfarben, die Kick lässt sie kurz aufglühen. Im Wohnzimmer kein Nebel, in gediegenen Orten nur ein Hauch.
  const fogBanks = Array.from({ length: 9 }, (_, i) => ({ x: i / 8, sp: 0.006 + Math.random() * 0.01, r: 0.18 + Math.random() * 0.14, ph: Math.random() * 6.3, c: i % 3 }));
  function drawFog(ctx, st, v) {
    if (v.decor === "fairy") return;
    // Nebel nach der Regie: in Intro und Break dichter (das Licht steht im Dunst), im Drop klarer
    const px = st.px, t = st.t, dens = (v.calm ? 0.45 : 1) * (0.55 + 0.45 * (px.energy || 0)) * (px.haze ?? 1);
    ctx.globalCompositeOperation = "lighter";
    for (const b of fogBanks) {
      const x = (((b.x + t * b.sp) % 1.3) - 0.15) * vw, r = b.r * vw, y = vh * (0.86 + 0.03 * Math.sin(t * 0.3 + b.ph));
      ctx.globalAlpha = clamp((0.05 + 0.07 * (px.kickEnv || 0) + 0.05 * (px.drop || 0)) * dens, 0, 0.3);
      ctx.drawImage(glowSprite(st.pal[b.c], true), x - r, y - r * 0.35, r * 2, r * 0.7);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- Drohnen-Lichtshow */
  // Unter freiem Himmel, einmal pro Song beim ersten großen Drop: 120 Lichtpunkte fliegen von überall
  // heran, formen ein Herz, einen Stern, einen Kreis oder eine Welle, leuchten im Takt und fliegen wieder auseinander.
  const drones = { song: "", t: -1, pts: [], shape: 0 };
  function shapePoint(kind, i, n) {
    const a = (i / n) * Math.PI * 2;
    if (kind === 0) return [(16 * Math.sin(a) ** 3) / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17];
    if (kind === 1) {
      const k = Math.floor((i / n) * 10), f = (i / n) * 10 - k, r0 = k % 2 ? 0.42 : 1, r1 = k % 2 ? 1 : 0.42;
      const a0 = (k / 10) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 1) / 10) * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(a0) * r0 * (1 - f) + Math.cos(a1) * r1 * f, Math.sin(a0) * r0 * (1 - f) + Math.sin(a1) * r1 * f];
    }
    if (kind === 2) return [Math.cos(a), Math.sin(a)];
    return [(i / n) * 2 - 1, Math.sin((i / n) * Math.PI * 4) * 0.35];
  }
  function drawDrones(ctx, st) {
    const px = st.px, t = st.t;
    if (st.song && st.song !== drones.song && st.drones && px.dropHit && px.energy > 0.7 && !px.blackout) {
      drones.song = st.song;
      drones.t = t;
      drones.shape = Math.floor(Math.random() * 4);
      drones.pts = Array.from({ length: 120 }, (_, i) => ({ sx: Math.random(), sy: Math.random() * 0.5, i }));
    }
    if (drones.t < 0) return;
    const age = t - drones.t;
    if (age > 9) return void (drones.t = -1);
    // heranfliegen 2 s, halten 5 s, auseinander 2 s
    const f = age < 2 ? age / 2 : age < 7 ? 1 : 1 - (age - 7) / 2, e = f * f * (3 - 2 * f);
    const cx = vw / 2, cy = vh * 0.2, S = Math.min(vw, vh) * 0.12, beat = Math.max(px.kickEnv || 0, px.accent || 0);
    ctx.globalCompositeOperation = "lighter";
    for (const p of drones.pts) {
      const [qx, qy] = shapePoint(drones.shape, p.i, drones.pts.length);
      const x = p.sx * vw + (cx + qx * S - p.sx * vw) * e, y = p.sy * vh + (cy + qy * S - p.sy * vh) * e;
      const c = st.pal[p.i % 3], r = (3 + beat * 2.5) * st.dpr;
      ctx.globalAlpha = clamp((0.35 + 0.65 * e) * (0.7 + 0.3 * Math.sin(t * 6 + p.i)), 0, 1);
      ctx.drawImage(glowSprite(c.map((x2) => Math.round(x2 + (255 - x2) * 0.5))), x - r * 2, y - r * 2, r * 4, r * 4);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- Rückwand */
  // Was hinter der Bühne steht, trägt die Farben des Covers – schwach, damit Liedtext und Cover davor ruhig bleiben:
  // · große Bühnen (Festival, Stadion) und Clubs: LED-Wände aus senkrechten Streifen links und rechts der Bühne, über
  //   die langsam eine Helligkeitswelle zieht (über viele Sekunden, nie im Takt – nichts blinkt); hinter Cover und
  //   Liedtext in der Mitte bleibt die Wand fast dunkel, damit die Zeile ruhig lesbar bleibt
  // · unter freiem Himmel: ein Lichtsaum am Horizont · drinnen ohne Bühne: ein weicher Schein an der Wand
  // Alles liegt hinter Licht und Menge und im Dunst (je dichter, desto flauer und breiter der Schein).
  const WALL = { towers: 34, stands: 40, club: 22, warehouse: 18, neon: 26 };
  function drawBackdrop(ctx, v, st) {
    const px = st.px, pal = st.pal, q = st.quality ?? 2;
    const vis = px.blackout ? 0 : clamp(1 - (px.low || 0) * 0.6, 0.3, 1) * (0.55 + 0.45 * (px.I ?? 1));
    if (vis <= 0 || q < 1) return;
    ctx.globalCompositeOperation = "lighter";
    const n = WALL[v.decor] || 0, yF = vh * (v.floor ?? 0.8);
    if (n && q >= 2) {
      const x0 = vw * 0.1, w = (vw * 0.8) / n, t = st.t;
      for (let i = 0; i < n; i++) {
        // Lage 0 = Bildmitte … 1 = außen: außen hoch und kräftig, zur Mitte hin niedrig und fast aus
        const e = Math.abs((i + 0.5) / n - 0.5) * 2, side = smoothstep((e - 0.3) / 0.5);
        // eine langsame Welle (ein Durchlauf ~20 s) zieht über die Wand; die Streifen tragen reihum die drei Lichtfarben
        const f = 0.5 + 0.5 * Math.sin(i * 0.5 - t * 0.31), top = vh * (0.62 - 0.2 * side);
        ctx.globalAlpha = clamp((0.03 + 0.07 * f) * (0.25 + 0.75 * side) * vis * (1.15 - 0.4 * med), 0, 0.2);
        // (reicht bis hinter die Köpfe der Menge: sie verdeckt das untere Ende)
        ctx.drawImage(bandSprite(pal[i % 3]), x0 + i * w + w * 0.16, top, w * 0.68, vh * 0.93 - top);
      }
    }
    // Schein der Wand bzw. Lichtsaum am Horizont: ein flaches, breites Leuchtbild in der Grundfarbe
    const r = vw * (v.open ? 0.7 : 0.5), ry = vh * (v.open ? 0.1 : 0.2);
    ctx.globalAlpha = clamp((v.open ? 0.09 : 0.055) * vis * (0.6 + 0.6 * med), 0, 0.2);
    ctx.drawImage(glowSprite(pal[v.open ? 0 : 1], true), vw / 2 - r, yF - ry * (v.open ? 1 : 1.4), r * 2, ry * 2);
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- ein Bild der Location */
  function stageCam(ctx, st) {
    const dx = st.cam.x + (st.dep.on ? st.dep.x * 34 : 0), dy = st.cam.y + (st.dep.on ? st.dep.y * 14 : 0);
    if (st.cam.s === 1 && !dx && !dy) return;
    ctx.setTransform(st.cam.s, 0, 0, st.cam.s, ((1 - st.cam.s) * vw) / 2 + dx * st.dpr, ((1 - st.cam.s) * vh) / 2 + dy * st.dpr);
  }
  // 1.35 Tiefe: Ebene in Tiefe d (0 = unendlich weit, 0,35 = Bühne, 1 = vorderste Reihe, > 1 = Vordergrund).
  // · Seitfahrt mit Gegenschwenk: die Bühne (Fokus) bleibt stehen, Nahes zieht vorbei, Fernes wandert gegenläufig –
  //   so liest sich der Versatz als Raum (nicht als Schieben des ganzen Bilds)
  // · Höhe: die vorderste Reihe bleibt, wo sie ist (die Kamera neigt mit); steigt die Kamera, rücken Bühne und
  //   hintere Reihen nach oben, die Reihen gehen auseinander – sinkt sie, schieben sie sich zusammen
  // · näher: vom Boden aus vergrößert (die Menge verlässt nie den unteren Rand), Nahes mehr als Fernes
  // · Neigung (≤ 1,5°): alle Ebenen gleich, um den Winkel größer gezeichnet, damit keine Ecke leer wird
  // · skew: Strahlen – ihr Ursprung steht im Rig (d), ihr Ende in Tiefe skew; der Kegel streckt sich durch den Raum
  // Ohne Kamera (oder in Ruhe): genau stageCam. lt hält die zuletzt gesetzte Abbildung (für Ausschnitt und Messung).
  // · row: Reihen der Menge und Bodennebel liegen auf dem Boden – bei Seitfahrt dreht sich die Reihe etwas mit (ein Ende
  //   tiefer und näher als das andere), statt als flache Tafel zu gleiten; gedreht wird um das höher liegende Ende,
  //   damit unten keine Lücke aufgeht
  // · preS: alles verkleinert (für die Tiefenunschärfe der Rückwand in ein kleines Bild gezeichnet)
  const TX = 0.1, TY = 0.09, TZ = 0.22, FOCUS = 0.35;
  let preS = 1, dofG = 0;
  const lt = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  function layer(ctx, st, d, skew = 0, row = false) {
    const v = st.view;
    if (!v || (!v.x && !v.y && !v.z && !v.r)) {
      // in Ruhe: die Abbildung bleibt genau, wie die flache Bühne sie gerade hat (auch, wenn eine Ebene davor sie
      // verändert hat) – nur die Merkwerte für Ausschnitt und Messung
      lt.a = lt.d = st.cam.s;
      lt.b = lt.c = 0;
      lt.e = ((1 - st.cam.s) * vw) / 2;
      lt.f = ((1 - st.cam.s) * vh) / 2;
      return;
    }
    const dx = st.cam.x + (st.dep.on ? st.dep.x * 34 : 0), dy = st.cam.y + (st.dep.on ? st.dep.y * 14 : 0);
    const ox = -v.x * vw * TX * (d - FOCUS), oy = -v.y * vh * TY * (1 - d);
    const cr = Math.cos(v.r), sr = Math.sin(v.r);
    // schmale Fenster: beim Heranfahren wachsen die vorderen Reihen weniger (sie würden sonst das Bild füllen)
    const nz = v.z > 0 && d > 0.6 ? 0.6 + 0.4 * Math.min(1, Math.max(0, (vw / vh - 1.15) / 0.6)) : 1;
    const S = st.cam.s * (1 + Math.max(-0.4, v.z) * TZ * d * nz) * (1 + 2.2 * Math.abs(sr));
    // Abbildung p' = R·S·(p − A) + A + o, A = Bildmitte am unteren Rand
    const A0 = vw / 2, A1 = vh;
    const m00 = S * cr, m01 = -S * sr, m10 = S * sr, m11 = S * cr;
    let e = A0 + ox + dx * st.dpr - (m00 * A0 + m01 * A1), f2 = A1 + oy + dy * st.dpr - (m10 * A0 + m11 * A1);
    let c = m01;
    if (skew) {
      // Kegelende (unten) folgt der Tiefe skew, der Ursprung (oben) der Tiefe d
      const k = (-v.x * vw * TX * (skew - FOCUS) - ox) / vh;
      c += k * S;
    }
    // Ränder: Flächen, die genau bildbreit gezeichnet sind (Bodenlicht, Dunstbänder, Abendrot …), würden beim Fahren
    // eine Kante zeigen – darum jede Ebene (außer Reihen der Menge und Vordergrund, die über den Rand reichen und am
    // unteren Rand bleiben müssen) um genau ihren Versatz größer, um die Bildmitte. In Ruhe ist das 1.
    let a = m00, b = m10, dd = m11, over = 1;
    if (!row && d <= 1) {
      const k0 = S / st.cam.s;
      over = Math.max(1 + (2.1 * Math.abs(ox)) / vw, 1 + (2.1 * Math.abs(oy)) / vh, k0 < 1 ? 1 / k0 : 1);
      if (over > 1) {
        a *= over;
        b *= over;
        c *= over;
        dd *= over;
        e = over * e + (1 - over) * A0;
        f2 = over * f2 + (1 - over) * (vh / 2);
      }
    }
    // Reihen auf dem Boden: bei Seitfahrt etwas mitgedreht (siehe oben)
    if (row) {
      const ks = -v.x * 0.03 * (d - FOCUS) * (vh / vw);
      b += ks * S;
      f2 += -ks * S * A0 + Math.abs(ks) * S * A0;
    }
    lt.a = a;
    lt.b = b;
    lt.c = c;
    lt.d = dd;
    lt.e = e;
    lt.f = f2;
    ctx.setTransform(a * preS, b * preS, c * preS, dd * preS, e * preS, f2 * preS);
  }
  // Überblendung zwischen Locations: das letzte Bild der alten bleibt kurz liegen und blendet aus
  let lastV = null, vSnap = null, vT = 0, med = 0.6, layCtx = null, laySt = null, farCv = null;
  const dfx = createDepthFx(makeCanvas, glowSprite);
  const lay = (d) => layer(layCtx, laySt, d);
  const V_FADE = 1.3;
  function draw(ctx, st) {
    vw = st.vw;
    vh = st.vh;
    prof.on = !!st.prof;
    if (prof.on) [prof.t, prof.n] = [performance.now(), prof.n + 1];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    const vNext = VENUES[st.venue] || VENUES[AUTO_VENUE[st.px.key] || "stadium"];
    if (lastV && vNext !== lastV && ctx.canvas?.width && crowdA > 0.05) {
      try {
        vSnap = vSnap && vSnap.width === ctx.canvas.width && vSnap.height === ctx.canvas.height ? vSnap : makeCanvas(ctx.canvas.width, ctx.canvas.height);
        vSnap.width = ctx.canvas.width;
        vSnap.height = ctx.canvas.height;
        vSnap.getContext("2d").drawImage(ctx.canvas, 0, 0);
        vT = st.t;
      } catch {
        vT = 0;
      }
    }
    lastV = vNext;
    ctx.clearRect(0, 0, vw, vh);
    if (st.pal) warmGlows(st.pal, st.t);
    // Pause: das Publikum blendet weich aus (stillstehend tanzen sähe falsch aus) und kommt mit der Musik zurück
    crowdA += ((st.crowd && !st.paused ? 1 : 0) - crowdA) * (1 - Math.exp(-(st.dt || 0.016) * (st.paused ? 3 : 2)));
    if (!st.stage && crowdA < 0.01) {
      // ohne Bühne (Ansage, ruhig): Reaktionen der Gäste steigen trotzdem leise auf
      if (st.reacts) rfx.draw(ctx, st);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      return;
    }
    const rgba = (c, al) => `rgba(${c[0]},${c[1]},${c[2]},${al})`;
    const v = vNext;
    // Dunst als Medium: steht immer leicht im Raum und wird mit der Energie des Songs dichter (träge, über Sekunden –
    // er pumpt nicht). Lichthöfe der Strahlen, Lichtflecken am Boden, Rückwand und die Schleier der Menge hängen daran.
    med += (clamp((0.42 + 0.5 * (st.px.energy || 0)) * (st.px.haze ?? 1) * (0.7 + 0.3 * Math.min(1.5, v.haze)), 0.3, 1) - med) * (1 - Math.exp(-(st.dt || 0.016) * 0.6));
    st.med = med;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    stageCam(ctx, st);
    [layCtx, laySt] = [ctx, st];
    // Tiefe: Vordergrund und Teilchen blenden nur ein, während die Kamera aus der Ruhelage fährt (in Ruhe genau die
    // flache Bühne); Tiefenunschärfe für Fernes, wenn die Kamera nah heran ist (Drop-Schwung, Heranfahren)
    // (der Zeiger allein – hx/hy, ein leichtes Lehnen – blendet nichts ein)
    const sv = st.view, dm = sv ? smoothstep((Math.abs(sv.x - (sv.hx || 0)) + Math.abs(sv.y - (sv.hy || 0)) + Math.abs(sv.z) * 1.3 - 0.03) / 0.35) : 0;
    dofG = sv ? clamp((sv.z - 0.12) / 0.45, 0, 1) : 0;
    if (st.stage) {
      if (st.view) layer(ctx, st, 0.12);
      // Rückwand unscharf: ab halber Unschärfe in ein Viertelbild gezeichnet und groß gezogen (weich, und billiger)
      if (dofG > 0.5 && (st.quality ?? 2) >= 1) {
        const w4 = Math.max(8, Math.ceil(vw / 4)), h4 = Math.max(8, Math.ceil(vh / 4));
        farCv ||= makeCanvas(w4, h4);
        if (farCv.width !== w4 || farCv.height !== h4) [farCv.width, farCv.height] = [w4, h4];
        const fx2 = farCv.getContext("2d");
        fx2.setTransform(1, 0, 0, 1, 0, 0);
        fx2.clearRect(0, 0, w4, h4);
        fx2.globalCompositeOperation = "lighter";
        preS = w4 / vw;
        layer(fx2, st, 0.12);
        drawBackdrop(fx2, v, st);
        preS = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1;
        ctx.drawImage(farCv, 0, 0, vw, vh);
      } else drawBackdrop(ctx, v, st);
      // Strahlen: Ursprung im Rig, Ende vorn bei der Menge (sie strecken sich beim Fahren durch den Raum)
      if (st.view) layer(ctx, st, 0.35, 1.1);
      drawStage(ctx, st.pal, st.px, rgba, st.cx, st.cy, st.R, st.dpr, st.dt, st, v);
      lap(0);
      if (st.view) layer(ctx, st, 0.35, 1.1);
      show.drawRig(ctx, st, v, st.px, st.pal, st.dpr);
      lap(1);
      if (st.view) layer(ctx, st, DECOR_D[v.decor] ?? 0.3);
      drawDecor(ctx, v, st.px, st.pal, rgba, st.dpr, st);
      // Schwebeteilchen fern
      if (st.view) dfx.drawMotes(ctx, st, 0, lay, vw, vh, dm, dofG);
      lap(2);
    }
    if (st.view) layer(ctx, st, 0.38);
    if (st.inst) {
      show.drawInst(ctx, st, st.px, st.pal, st.dpr);
      ifx.draw(ctx, st);
      lap(3);
    }
    if (st.view) layer(ctx, st, 0.5);
    drawFx(ctx, st, v, st.px, st.pal, st.dpr);
    lap(4);
    wordJump = 0;
    if (st.stage && (st.px.scn || st.cues?.length)) {
      hv = v;
      hst = st;
      const cr = sfx.draw(ctx, st, v, hooks);
      wordJump = cr.jump;
      if (cr.hands > (st.handsUp || 0)) st.handsUp = cr.hands;
    }
    lap(5);
    if (st.view) layer(ctx, st, 0.62, 0, true);
    if (st.stage && st.fog) drawFog(ctx, st, v);
    if (st.view && st.stage) dfx.drawMotes(ctx, st, 1, lay, vw, vh, dm);
    // Tiefe: Lichtsäulen durch den Dunst und hängende Dinge (Spiegelkugel, Laternen, Fahnen) – nur beim Fahren
    // (wenige vorgezeichnete Bilder – auch auf der kleinsten Qualitätsstufe)
    const xq = true;
    if (st.view && st.stage && xq) {
      dfx.drawShafts(ctx, st, lay, vw, vh, dm);
      dfx.drawHanging(ctx, st, v, lay, vw, vh, dm);
    }
    lap(6);
    if (st.view) layer(ctx, st, 0.1);
    if (st.stage && v.open) drawDrones(ctx, st);
    lap(7);
    if (crowdA > 0.01) drawCrowd(ctx, st.px, st.pal, st.dpr, rgba, st.dt, st, v, crowdA);
    lap(8);
    // 1.36 Verfolger (Halten auf dem Hintergrund): auf der Menge, vor dem Vordergrund (der verdeckt ihn)
    if (st.view && st.view.sa > 0.005) dfx.drawSpot(ctx, st, vw, vh);
    // Tiefe: Teilchen vor der Menge, dann der Vordergrund ganz nah (zieht beim Fahren vorbei)
    if (st.view && st.stage) {
      dfx.drawMotes(ctx, st, 2, lay, vw, vh, dm);
      dfx.drawBallSpots(ctx, st, v, lay, vw, vh, dm);
      dfx.drawNear(ctx, st, v, lay, vw, vh, dm);
      dfx.drawMotes(ctx, st, 3, lay, vw, vh, dm);
    }
    // Reaktionen der Gäste: vor der Menge, im unteren Viertel
    if (st.view) layer(ctx, st, 1.1);
    rfx.draw(ctx, st);
    // Tiefe: Flug durch Staub und Konfetti (Drop), Linsenreflex an der mittleren Rig-Lampe
    if (st.view && st.stage && xq) {
      layer(ctx, st, 0.35);
      const fxs = lt.a * (vw / 2) + lt.c * (vh * 0.04) + lt.e;
      dfx.drawFly(ctx, st, vw, vh, st.view.fly || 0);
      dfx.drawFlare(ctx, st, vw, vh, dm, fxs);
    }
    lap(9);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (vT && vSnap) {
      const f = clamp((st.t - vT) / V_FADE, 0, 1), e = f * f * (3 - 2 * f);
      if (f >= 1) vT = 0;
      else {
        // neues Bild anteilig ausblenden, altes darunterlegen
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = `rgba(0,0,0,${(1 - e).toFixed(3)})`;
        ctx.fillRect(0, 0, vw, vh);
        ctx.globalCompositeOperation = "destination-over";
        ctx.globalAlpha = 1 - e;
        ctx.drawImage(vSnap, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = "source-over";
    lap(10);
  }
  // Messwerte seit dem letzten Abruf (und zurücksetzen): Millisekunden je Ebene, neue Bilder, Größe der Speicher
  const rowCov = [];
  function stats() {
    const ms = {};
    PROF.forEach((k, i) => (ms[k] = Math.round(prof.ms[i] * 100) / 100));
    const out = { n: prof.n, ms, glowMiss: prof.glowMiss, bodyMiss: prof.bodyMiss, canvases: prof.canvases, glows: glowSmall.size + glowBig.size, bodies: bodySprites.size, people: crowd?.people.length || 0, rows: rowCov.map((r) => r && r.map((x) => Math.round(x))), vw, vh };
    rowCov.length = 0;
    prof.ms.fill(0);
    prof.n = prof.glowMiss = prof.bodyMiss = prof.canvases = 0;
    return out;
  }

  return { draw, glowSprite, stats };
}

export { createVenue };
