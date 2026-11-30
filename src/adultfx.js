/* ---------------------------------------------------------------- Erwachsenen-Modus: Bilder in Party */
// Nur mit cfg.adultMode (Standard aus, Einschalten mit Bestätigung – adultui.js). Gesungene Wörter zu Waffen, Gewalt,
// Sex, Drogen, Alkohol, Geld … (adultwords.js) bekommen genau auf dem Wort ein eigenes Bild: bei „shot“ gleitet eine
// Pistole herein, schlägt beim Schuss zurück, Mündungsfeuer, Hülsen fliegen, Einschusslöcher mit Sprüngen im Glas;
// bei „boom“ ein Feuerball mit Druckwelle, bei „police“ Blaulicht … Stilisiert wie ein VJ-Comic: kein Blut (höchstens
// rote Tinte), keine Nacktheit, keine Körper.
// Dazu im verspielten Liedtext (Liedtext, Mix, Party) eine eigene Bewegung des Worts (Klasse is-adx-<art>, user.css).
//
// Sicherheit: Mündungsfeuer und Explosionen sind Blitze – hell nur mit Freigabe aus dem einen Blitz-Budget
// (st.takeFlash, party.js) und nie mit „Keine Blitze“; sonst ein weiches Glühen. „Ruhig“ und weniger Bewegung: kein
// Wackeln, kein Hereinfliegen, nur sanftes Ein- und Ausblenden. Energiesparen/leicht: weniger Teilchen.
// Leistung: Bilder (Silhouetten, Löcher, Tinte …) werden einmal beim ersten Gebrauch gezeichnet, Effekte und Teilchen
// liegen in festen Pools (keine neuen Objekte je Bild). Ist der Modus aus, läuft hier nichts.
import { adultPlan, adultHits } from "./adultwords.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const easeOutBack = (x) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
// fester Zufall aus zwei Zahlen (0..1) – im Bild kein Math.random, damit Flackern ruhig und wiederholbar bleibt
const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Vorlauf (ms vor dem Wort): die Waffe gleitet herein, der Schuss fällt genau auf das Wort
const PRE = { gun: 280, rapid: 300, drink: 380, knife: 120 };
// Dauer je Art (s nach dem Wort)
const DUR = { gun: 1.3, rapid: 1.8, boom: 2.2, knife: 1.2, fight: 1.1, police: 3.2, blood: 2.6, death: 2.4, sex: 2.8, kiss: 2.4, censor: 1.6, smoke: 4, drink: 1.8, money: 3.6, devil: 3 };
// Bewegung des Worts im verspielten Liedtext (user.css: is-adx-<art>)
const WORD = { gun: "gun", rapid: "rapid", boom: "boom", knife: "slash", fight: "punch", police: "siren", blood: "ink", death: "skull", sex: "heat", kiss: "heat", censor: "censor", smoke: "haze", drink: "fizz", money: "gold", devil: "hell" };
const COMIC = { gun: ["BANG!", "BLAOW!", "BANG!"], rapid: ["BRRRAT!", "RATATAT!"], boom: ["BOOM!", "KABOOM!"], fight: ["POW!", "BAM!", "WHAM!"], pew: ["PEW!"] };

/* ---- Silhouetten (Pfade im eigenen Raster; einmal in Bilder gezeichnet) */
// Pistole, Mündung rechts (Raster 100 × 64)
const P_PISTOL = "M4 9 L93 9 Q97 9 97 13 L97 22 Q97 24 95 24 L58 24 L56 28 L49 28 Q47 36 41 37 L37 37 Q34 36 35 33 L37 28 L33 28 L28 58 Q27 62 23 62 L11 62 Q6 62 7 57 L13 27 L6 25 Q3 24 3 21 L3 11 Q3 9 4 9 Z M38 28 L46 28 Q45 33 41 34 L39 34 Q37 33 38 28 Z";
// Sturmgewehr, Mündung rechts (Raster 200 × 64)
const P_RIFLE = "M2 20 L40 15 L50 15 L52 13 L132 13 L134 16 L150 16 L150 19 L196 19 L197 23 L150 23 L150 27 L120 27 L118 30 L108 30 Q112 46 122 58 L108 62 Q98 48 96 30 L86 30 L80 50 L70 50 L74 30 L52 30 L12 42 L2 42 Z M186 12 L190 12 L190 19 L186 19 Z";
// Messer, Spitze rechts (Raster 120 × 24)
const P_BLADE = "M40 6 L96 5 Q112 7 119 12 Q104 17 40 18 Z";
const P_HANDLE = "M4 7 L36 7 L36 17 L4 17 Q1 12 4 7 Z M36 3 L40 3 L40 21 L36 21 Z";
// Totenkopf (Raster 100 × 110), Augen und Nase als Löcher
const P_SKULL = "M50 4 C22 4 6 24 8 50 C9 64 16 70 22 74 L22 88 Q22 92 26 92 L74 92 Q78 92 78 88 L78 74 C84 70 91 64 92 50 C94 24 78 4 50 4 Z M33 44 C24 44 22 56 28 61 C34 66 42 62 42 54 C42 48 39 44 33 44 Z M67 44 C61 44 58 48 58 54 C58 62 66 66 72 61 C78 56 76 44 67 44 Z M50 62 L44 74 L56 74 Z";
// Lippen (Raster 100 × 56)
const P_LIPS_TOP = "M2 28 C14 18 26 6 38 8 C44 9 48 13 50 15 C52 13 56 9 62 8 C74 6 86 18 98 28 C80 26 64 30 50 30 C36 30 20 26 2 28 Z";
const P_LIPS_BOT = "M2 30 C20 32 36 33 50 33 C64 33 80 32 98 30 C88 44 72 54 50 54 C28 54 12 44 2 30 Z";
// Horn (Raster 60 × 100), links; das rechte gespiegelt
const P_HORN = "M50 100 C30 80 18 60 22 34 C24 22 30 10 40 2 C36 18 38 34 44 50 C50 64 58 80 60 96 Z";
// Glas (Raster 40 × 100)
const P_GLASS = "M4 2 L36 2 L33 58 Q32 64 24 66 L22 66 L22 92 L32 94 L32 98 L8 98 L8 94 L18 92 L18 66 L16 66 Q8 64 7 58 Z";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Ein Effekt im Pool; Felder werden bei jedem Start neu gesetzt (keine neuen Objekte je Bild)
function blankFx() {
  return {
    on: false, c: "", t0: 0, W: 0, hit: 0, end: 0, x: 0, y: 0, tx: 0, ty: 0, side: 1, s: 1, seed: 0, n: 0,
    shots: new Float64Array(12), fired: 0, hard: 0, txt: "", font: "", band: 0, still: false, lite: false, col: [255, 255, 255],
  };
}

// host: () => Element – bekommt data-adx (Art des laufenden Bilds; für Tests)
function createAdultFx({ host } = {}) {
  let plan = null, uriNow = "", queue = [], last = null, cv = null;
  const FX_N = 10, P_N = 260, D_N = 18;
  let fxs = null;
  // Teilchen (feste Felder): Lage, Tempo, Alter, Lebensdauer, Größe, Drehung, Art
  let px, py, pvx, pvy, plife, pmax, psz, prot, pvr, pkind;
  // Abdrücke (Einschusslöcher, Sprünge, Tinte): Lage, Beginn, Art, Drehung, Größe, Dauer
  let dx, dy, dt0, dkind, drot, dsz, ddur;
  const shakes = new Float64Array(8);
  let shakeN = 0, live = false, lastAt = new Map(), still = false;

  function pools() {
    if (fxs) return;
    fxs = Array.from({ length: FX_N }, blankFx);
    px = new Float32Array(P_N);
    py = new Float32Array(P_N);
    pvx = new Float32Array(P_N);
    pvy = new Float32Array(P_N);
    plife = new Float32Array(P_N);
    pmax = new Float32Array(P_N);
    psz = new Float32Array(P_N);
    prot = new Float32Array(P_N);
    pvr = new Float32Array(P_N);
    pkind = new Uint8Array(P_N);
    dx = new Float32Array(D_N);
    dy = new Float32Array(D_N);
    dt0 = new Float64Array(D_N);
    dkind = new Uint8Array(D_N);
    drot = new Float32Array(D_N);
    dsz = new Float32Array(D_N);
    ddur = new Float32Array(D_N);
  }

  /* ---- Bilder: einmal gezeichnet */
  const SPR = {};
  function sprite(name) {
    if (SPR[name]) return SPR[name];
    let c, x;
    const metal = (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#3a3d48");
      g.addColorStop(0.18, "#1b1d24");
      g.addColorStop(0.6, "#0c0d12");
      g.addColorStop(1, "#050508");
      return g;
    };
    switch (name) {
      case "pistol": case "rifle": {
        const big = name === "rifle", W = big ? 200 : 100, H = 64, k = big ? 3 : 4.2;
        c = makeCanvas(W * k + 8, H * k + 8);
        x = c.getContext("2d");
        x.translate(4, 4);
        x.scale(k, k);
        const p = new Path2D(big ? P_RIFLE : P_PISTOL);
        x.fillStyle = metal(x, W, H);
        x.fill(p, "evenodd");
        // Glanzkante oben am Schlitten / Lauf
        x.save();
        x.clip(p, "evenodd");
        x.fillStyle = "rgba(255,255,255,0.22)";
        x.fillRect(0, big ? 13 : 9, W, 1.4);
        x.fillStyle = "rgba(255,255,255,0.06)";
        // Riffelung am Schlitten (Pistole) bzw. Handschutz (Gewehr)
        for (let i = 0; i < 6; i++) x.fillRect(big ? 136 + i * 2.2 : 12 + i * 2.4, big ? 16 : 11, 0.9, big ? 9 : 11);
        if (!big) {
          // Auswurf-Fenster, Kante zwischen Schlitten und Griffstück, Griff-Struktur
          x.fillStyle = "rgba(0,0,0,0.75)";
          x.fillRect(44, 11.5, 13, 4);
          x.fillStyle = "rgba(255,255,255,0.1)";
          x.fillRect(30, 23.6, 66, 0.7);
          x.fillStyle = "rgba(255,255,255,0.05)";
          for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) x.fillRect(15 + j * 3 - i * 0.6, 34 + i * 4.5, 1.2, 1.2);
        }
        x.restore();
        x.lineWidth = 0.6;
        x.strokeStyle = "rgba(0,0,0,0.9)";
        x.stroke(p);
        break;
      }
      case "pistolRim": case "rifleRim": {
        // Randlicht: die Kontur hell, nach innen weich (wird in der Bühnenfarbe eingefärbt)
        const big = name === "rifleRim", W = big ? 200 : 100, H = 64, k = big ? 3 : 4.2;
        c = makeCanvas(W * k + 8, H * k + 8);
        x = c.getContext("2d");
        x.translate(4, 4);
        x.scale(k, k);
        const p = new Path2D(big ? P_RIFLE : P_PISTOL);
        x.save();
        x.clip(p, "evenodd");
        x.strokeStyle = "#fff";
        for (const [lw, a] of [[3, 0.18], [1.6, 0.35], [0.7, 0.9]]) {
          x.globalAlpha = a;
          x.lineWidth = lw;
          x.stroke(p);
        }
        x.restore();
        break;
      }
      case "knife": {
        c = makeCanvas(120 * 3 + 6, 24 * 3 + 6);
        x = c.getContext("2d");
        x.translate(3, 3);
        x.scale(3, 3);
        const b = new Path2D(P_BLADE), h = new Path2D(P_HANDLE);
        const g = x.createLinearGradient(0, 4, 0, 18);
        g.addColorStop(0, "#f4f6fb");
        g.addColorStop(0.45, "#a9b0bf");
        g.addColorStop(0.55, "#596070");
        g.addColorStop(1, "#c9cfdb");
        x.fillStyle = g;
        x.fill(b);
        x.fillStyle = metal(x, 120, 24);
        x.fill(h);
        x.strokeStyle = "rgba(0,0,0,0.7)";
        x.lineWidth = 0.5;
        x.stroke(b);
        break;
      }
      case "skull": {
        c = makeCanvas(100 * 2.4, 110 * 2.4);
        x = c.getContext("2d");
        x.scale(2.4, 2.4);
        const p = new Path2D(P_SKULL);
        const g = x.createRadialGradient(45, 35, 4, 50, 50, 60);
        g.addColorStop(0, "#fbf7ea");
        g.addColorStop(0.7, "#d9d2bd");
        g.addColorStop(1, "#9c947f");
        x.fillStyle = g;
        x.fill(p, "evenodd");
        x.lineWidth = 2.2;
        x.strokeStyle = "#141218";
        x.stroke(p);
        // Zähne
        x.lineWidth = 1.6;
        x.beginPath();
        for (let i = 1; i < 5; i++) {
          x.moveTo(22 + i * 11.2, 80);
          x.lineTo(22 + i * 11.2, 92);
        }
        x.moveTo(22, 82);
        x.lineTo(78, 82);
        x.stroke();
        break;
      }
      case "lips": {
        c = makeCanvas(100 * 2.2, 56 * 2.2);
        x = c.getContext("2d");
        x.scale(2.2, 2.2);
        const g = x.createLinearGradient(0, 6, 0, 54);
        g.addColorStop(0, "#ff4f8b");
        g.addColorStop(0.5, "#d0104e");
        g.addColorStop(1, "#7c0428");
        x.fillStyle = g;
        x.fill(new Path2D(P_LIPS_TOP));
        x.fill(new Path2D(P_LIPS_BOT));
        // Glanz auf der Unterlippe
        x.fillStyle = "rgba(255,255,255,0.35)";
        x.beginPath();
        x.ellipse(40, 41, 12, 3.2, -0.1, 0, TAU);
        x.fill();
        break;
      }
      case "horn": {
        c = makeCanvas(60 * 2, 100 * 2);
        x = c.getContext("2d");
        x.scale(2, 2);
        const g = x.createLinearGradient(0, 100, 0, 0);
        g.addColorStop(0, "#3a0306");
        g.addColorStop(0.5, "#b0121b");
        g.addColorStop(1, "#ff6a3c");
        x.fillStyle = g;
        const p = new Path2D(P_HORN);
        x.fill(p);
        x.strokeStyle = "rgba(255,200,160,0.5)";
        x.lineWidth = 1;
        x.stroke(p);
        break;
      }
      case "glass": {
        c = makeCanvas(40 * 2, 100 * 2);
        x = c.getContext("2d");
        x.scale(2, 2);
        const p = new Path2D(P_GLASS);
        x.save();
        x.clip(p);
        // Getränk (Bernstein) bis zur Hälfte, Glas hell durchscheinend
        x.fillStyle = "rgba(220,235,255,0.16)";
        x.fillRect(0, 0, 40, 100);
        const g = x.createLinearGradient(0, 22, 0, 62);
        g.addColorStop(0, "rgba(255,196,80,0.95)");
        g.addColorStop(1, "rgba(200,110,20,0.95)");
        x.fillStyle = g;
        x.fillRect(0, 22, 40, 44);
        x.restore();
        x.strokeStyle = "rgba(235,245,255,0.85)";
        x.lineWidth = 1.2;
        x.stroke(p);
        x.fillStyle = "rgba(255,255,255,0.5)";
        x.fillRect(9, 6, 2, 40);
        break;
      }
      case "bill": {
        c = makeCanvas(132, 62);
        x = c.getContext("2d");
        const g = x.createLinearGradient(0, 0, 132, 62);
        g.addColorStop(0, "#9ee6a5");
        g.addColorStop(1, "#3f9a55");
        x.fillStyle = g;
        x.fillRect(2, 2, 128, 58);
        x.strokeStyle = "rgba(20,70,35,0.8)";
        x.lineWidth = 2;
        x.strokeRect(8, 8, 116, 46);
        x.beginPath();
        x.ellipse(66, 31, 15, 18, 0, 0, TAU);
        x.stroke();
        x.fillStyle = "rgba(20,70,35,0.55)";
        x.fillRect(16, 14, 18, 6);
        x.fillRect(98, 42, 18, 6);
        break;
      }
      case "hole0": case "hole1": case "hole2": case "web": {
        // Einschussloch mit Sprüngen im Glas („web“: großes Spinnennetz für eine Salve)
        const web = name === "web", v = web ? 7 : +name.slice(4), S = web ? 420 : 200, r0 = S / 2;
        c = makeCanvas(S, S);
        x = c.getContext("2d");
        const n = web ? 16 : 9;
        x.lineCap = "round";
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hash(i, v) * 0.5, len = r0 * (0.45 + 0.5 * hash(v, i));
          x.strokeStyle = `rgba(255,255,255,${0.55 + 0.3 * hash(i, v + 2)})`;
          x.lineWidth = web ? 1.6 : 1.3;
          x.beginPath();
          x.moveTo(r0, r0);
          let px0 = r0, py0 = r0;
          for (let k = 1; k <= 4; k++) {
            const aa = a + (hash(i * 5 + k, v) - 0.5) * 0.35, rr = (len * k) / 4;
            px0 = r0 + Math.cos(aa) * rr;
            py0 = r0 + Math.sin(aa) * rr;
            x.lineTo(px0, py0);
          }
          x.stroke();
        }
        // Ringe zwischen den Strahlen
        x.lineWidth = 1;
        for (let ring = 1; ring <= (web ? 3 : 2); ring++) {
          x.strokeStyle = `rgba(255,255,255,${0.35 / ring})`;
          x.beginPath();
          const rr = r0 * (0.18 + ring * (web ? 0.17 : 0.16));
          for (let i = 0; i <= n; i++) {
            const a = (i / n) * TAU + hash(i % n, v) * 0.5, j = rr * (0.85 + 0.3 * hash(i % n, ring + v));
            if (i === 0) x.moveTo(r0 + Math.cos(a) * j, r0 + Math.sin(a) * j);
            else x.lineTo(r0 + Math.cos(a) * j, r0 + Math.sin(a) * j);
          }
          x.stroke();
        }
        if (!web) {
          // Loch: dunkler Kern, heller ausgesplitterter Rand
          const g = x.createRadialGradient(r0, r0, 0, r0, r0, 15);
          g.addColorStop(0, "rgba(0,0,0,1)");
          g.addColorStop(0.55, "rgba(10,10,14,0.95)");
          g.addColorStop(0.75, "rgba(255,255,255,0.75)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          x.fillStyle = g;
          x.beginPath();
          x.arc(r0, r0, 15, 0, TAU);
          x.fill();
        }
        break;
      }
      case "splat0": case "splat1": {
        // rote Tinte (kein Blut): Klecks mit Spritzern, glänzend
        const v = +name.slice(5), S = 240, r0 = S / 2;
        c = makeCanvas(S, S);
        x = c.getContext("2d");
        const g = x.createRadialGradient(r0 - 14, r0 - 16, 4, r0, r0, 90);
        g.addColorStop(0, "#ff3b4e");
        g.addColorStop(0.5, "#c40d24");
        g.addColorStop(1, "#6d0514");
        x.fillStyle = g;
        x.beginPath();
        const n = 22;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU, rr = 48 + 26 * hash(i % n, v + 9) * (i % 3 === 0 ? 1.6 : 0.6);
          if (i === 0) x.moveTo(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
          else x.quadraticCurveTo(r0 + Math.cos(a - 0.14) * rr * 1.08, r0 + Math.sin(a - 0.14) * rr * 1.08, r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
        }
        x.fill();
        for (let i = 0; i < 14; i++) {
          const a = hash(i, v) * TAU, rr = 80 + 30 * hash(v, i), s = 3 + 7 * hash(i + 3, v);
          x.beginPath();
          x.arc(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr, s, 0, TAU);
          x.fill();
        }
        x.fillStyle = "rgba(255,255,255,0.28)";
        x.beginPath();
        x.ellipse(r0 - 20, r0 - 22, 18, 7, -0.6, 0, TAU);
        x.fill();
        break;
      }
      case "burst": {
        // Comic-Stern: gelb mit dunklem Rand
        const S = 300, r0 = S / 2;
        c = makeCanvas(S, S);
        x = c.getContext("2d");
        x.beginPath();
        const n = 14;
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * TAU, rr = i % 2 ? r0 * (0.52 + 0.08 * hash(i, 1)) : r0 * (0.86 + 0.12 * hash(i, 2));
          if (i === 0) x.moveTo(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
          else x.lineTo(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
        }
        x.closePath();
        x.fillStyle = "#ffe14a";
        x.fill();
        x.lineJoin = "round";
        x.lineWidth = 8;
        x.strokeStyle = "#16121c";
        x.stroke();
        x.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * TAU + 0.1, rr = i % 2 ? r0 * 0.34 : r0 * 0.58;
          if (i === 0) x.moveTo(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
          else x.lineTo(r0 + Math.cos(a) * rr, r0 + Math.sin(a) * rr);
        }
        x.closePath();
        x.fillStyle = "#ff6a2a";
        x.fill();
        break;
      }
      case "flash": {
        // Mündungsfeuer: Kegel nach rechts plus Stern, heller Kern (wird additiv gezeichnet)
        c = makeCanvas(220, 140);
        x = c.getContext("2d");
        const g = x.createRadialGradient(40, 70, 2, 40, 70, 110);
        g.addColorStop(0, "rgba(255,255,240,1)");
        g.addColorStop(0.2, "rgba(255,230,140,0.9)");
        g.addColorStop(0.55, "rgba(255,140,40,0.45)");
        g.addColorStop(1, "rgba(255,80,0,0)");
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(20, 70);
        for (let i = 0; i <= 10; i++) {
          const a = -0.9 + (i / 10) * 1.8, rr = i % 2 ? 70 : 175;
          x.lineTo(20 + Math.cos(a) * rr, 70 + Math.sin(a) * rr * 0.55);
        }
        x.closePath();
        x.fill();
        x.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU, rr = i % 2 ? 10 : 34;
          if (i === 0) x.moveTo(30 + Math.cos(a) * rr, 70 + Math.sin(a) * rr);
          else x.lineTo(30 + Math.cos(a) * rr, 70 + Math.sin(a) * rr);
        }
        x.closePath();
        x.fill();
        break;
      }
      case "glow": {
        c = makeCanvas(128, 128);
        x = c.getContext("2d");
        const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.2, "rgba(255,255,255,0.65)");
        g.addColorStop(0.5, "rgba(255,255,255,0.2)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
        break;
      }
      case "vignette": {
        // Rand dunkel/farbig, Mitte frei (auf die ganze Fläche gestreckt)
        c = makeCanvas(256, 160);
        x = c.getContext("2d");
        const g = x.createRadialGradient(128, 80, 40, 128, 80, 150);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.6, "rgba(255,255,255,0.25)");
        g.addColorStop(1, "rgba(255,255,255,1)");
        x.fillStyle = g;
        x.fillRect(0, 0, 256, 160);
        break;
      }
      case "smoke": {
        // weicher, unregelmäßiger Rauchballen
        c = makeCanvas(160, 160);
        x = c.getContext("2d");
        for (let i = 0; i < 7; i++) {
          const ox = 80 + (hash(i, 4) - 0.5) * 60, oy = 80 + (hash(4, i) - 0.5) * 50, rr = 30 + 26 * hash(i, 7);
          const g = x.createRadialGradient(ox, oy, 0, ox, oy, rr);
          g.addColorStop(0, "rgba(255,255,255,0.55)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          x.fillStyle = g;
          x.fillRect(0, 0, 160, 160);
        }
        break;
      }
      default:
        c = makeCanvas(2, 2);
    }
    return (SPR[name] = c);
  }
  // eingefärbte Kopie (Farbe auf 16er-Stufen gerundet, höchstens 40 im Speicher)
  const tints = new Map();
  function tinted(name, col) {
    const r = col[0] & 0xf0, g = col[1] & 0xf0, b = col[2] & 0xf0, key = name + ":" + ((r << 16) | (g << 8) | b);
    let c = tints.get(key);
    if (c) return c;
    if (tints.size > 40) tints.clear();
    const s = sprite(name);
    c = makeCanvas(s.width, s.height);
    const x = c.getContext("2d");
    x.drawImage(s, 0, 0);
    x.globalCompositeOperation = "source-in";
    x.fillStyle = `rgb(${r | 8},${g | 8},${b | 8})`;
    x.fillRect(0, 0, c.width, c.height);
    tints.set(key, c);
    return c;
  }

  /* ---- je Song: alle Zeilen durchsuchen */
  // translate: () => Promise<string[]> (englische Übersetzung, nur für Sprachen ohne Wörterbuch) oder null
  function prepare(uri, lines, hint, translate) {
    uriNow = uri;
    queue.length = 0;
    plan = null;
    if (!lines?.length) return;
    plan = adultPlan(lines, hint);
    if (!plan.known && translate) {
      translate()
        .then((tr) => {
          if (uri !== uriNow || !plan || !tr?.length) return;
          tr.forEach((s, i) => {
            if (!s || plan.hits[i]?.length) return;
            // Übersetzung: Bild zur Zeilenmitte (at −1)
            const h = adultHits(s, ["en"], "en");
            if (h.length) plan.hits[i] = h.slice(0, 2).map((x) => ({ ...x, at: -1 }));
          });
        })
        .catch(() => {});
    }
  }

  /* ---- Zeile i wird aktiv: jeder Treffer bekommt seine Zeit (Wortzeiten wie die Wortbilder) */
  function onLine(i, wt, lineStart, lineEnd, lineEl) {
    const hs = plan?.hits[i];
    if (!hs?.length) return;
    let text = "";
    if (wt?.length) for (let k = 0; k < wt.length; k++) text += (k ? " " : "") + wt[k].text;
    for (let j = 0; j < hs.length && j < 6; j++) {
      const h = hs[j];
      let at = lineStart + (lineEnd - lineStart) * 0.35, wEnd = at + 300;
      if (h.at >= 0 && wt?.length) {
        let pos = 0;
        for (const w of wt) {
          const st = text.indexOf(w.text, pos);
          pos = st + w.text.length;
          if (h.at < pos) {
            at = w.a + (w.b - w.a) * clamp((h.at - st) / Math.max(1, w.text.length), 0, 1);
            wEnd = Math.max(at + 120, w.b);
            break;
          }
        }
      }
      // n-tes Vorkommen dieses Worts in der Zeile (für die Bewegung des richtigen Wort-Elements)
      let k = 0;
      for (let q = 0; q < j; q++) if (hs[q].raw.toLowerCase() === h.raw.toLowerCase()) k++;
      queue.push({ at, wEnd, c: h.c, raw: h.raw, k, lineEl, done: 0, pew: /^pew/i.test(h.raw) });
    }
  }

  /* ---- jedes Bild: fällige Wörter auslösen. party: Bilder zeichnen (sonst nur die Bewegung im Liedtext) */
  function tick(pos, now, party) {
    for (let i = queue.length - 1; i >= 0; i--) {
      const q = queue[i];
      // zurückgespult, weit voraus oder mitten in die Zeile gesprungen (Wort schon vorbei): verwerfen
      if (pos > q.at + 400 || pos < q.at - 20000) {
        queue.splice(i, 1);
        continue;
      }
      if (!(q.done & 1) && pos >= q.at - (PRE[q.c] || 0)) {
        q.done |= 1;
        if (party && last) spawn(q, now + (q.at - pos), now);
      }
      if (!(q.done & 2) && pos >= q.at) {
        q.done |= 2;
        wordMove(q);
      }
      if (q.done === 3) queue.splice(i, 1);
    }
  }

  // das gesungene Wort im verspielten Liedtext: Klasse is-adx-<art> für die Dauer der Bewegung
  function wordMove(q) {
    const ln = q.lineEl;
    if (!ln?.isConnected || !ln.closest(".m-im-lyrics.is-playful")) return;
    const want = q.raw.toLowerCase();
    let k = q.k, hit = null;
    for (const w of ln.querySelectorAll(".m-w")) {
      if (w.closest(".m-im-tr, .m-im-rom")) continue;
      if (w.textContent.toLowerCase().includes(want) && k-- === 0) {
        hit = w;
        break;
      }
    }
    if (!hit) return;
    const cls = "is-adx-" + WORD[q.c];
    hit.classList.add("is-adx", cls);
    setTimeout(() => hit.classList.remove("is-adx", cls), 1600);
  }

  /* ---- Bilder starten */
  // Lage der aktiven Zeile im Canvas (einmal je Start gelesen, nie im Bild): Waffen und Abdrücke meiden sie
  function lineBand(q) {
    const st = last, H = st.h;
    let top = H * 0.45, bot = H * 0.62;
    try {
      const r = q.lineEl?.isConnected ? q.lineEl.getBoundingClientRect() : null, cr = cv?.getBoundingClientRect();
      if (r && cr?.height) {
        const k = H / cr.height;
        top = (r.top - cr.top) * k;
        bot = (r.bottom - cr.top) * k;
      }
    } catch {}
    // freie Fläche: über oder unter der Zeile (die größere), ohne Kopfleiste
    const head = H * 0.12, upper = top - head, lower = H - bot;
    return upper >= lower ? { a: head, b: Math.max(head + 40, top - H * 0.03) } : { a: Math.min(H - 40, bot + H * 0.03), b: H * 0.96 };
  }
  function getFx(c) {
    for (const f of fxs) if (!f.on) return f;
    // alles belegt: den ältesten ersetzen
    let o = fxs[0];
    for (const f of fxs) if (f.t0 < o.t0) o = f;
    return o;
  }
  function spawn(q, hitAt, now) {
    pools();
    const st = last, W = st.w, H = st.h, c = q.c;
    // dieselbe Waffe schießt weiter (mehrere Schüsse in Folge = Schnellfeuer)
    if (c === "gun" || c === "rapid") {
      for (const f of fxs) {
        if (f.on && (f.c === "gun" || f.c === "rapid") && now < f.end - 400 && f.n < f.shots.length) {
          addShots(f, c === "rapid" ? 6 : 1, hitAt);
          return;
        }
      }
    }
    // gleiche Art nicht öfter als alle 1,2 s (Waffen ausgenommen)
    const la = lastAt.get(c) || -1e9;
    if (now - la < 1200) return;
    lastAt.set(c, now);
    const f = getFx(c), band = lineBand(q);
    f.on = true;
    f.c = c;
    f.t0 = now;
    f.hit = hitAt;
    f.seed = Math.random();
    f.still = st.calm;
    f.lite = st.lite;
    f.n = 0;
    f.fired = 0;
    f.hard = 0;
    f.col = st.pal?.[0] || [255, 80, 160];
    f.side = f.seed < 0.5 ? -1 : 1;
    f.y = band.a + (band.b - band.a) * (0.4 + 0.2 * f.seed);
    f.x = W * (0.3 + 0.4 * hash(f.seed, 3));
    f.band = band.b - band.a;
    f.s = Math.min(W, H);
    f.W = W;
    f.end = hitAt + (DUR[c] || 2) * 1000;
    const cm = COMIC[q.pew ? "pew" : c];
    f.txt = cm ? cm[(f.seed * cm.length) | 0] : "";
    f.font = `900 ${Math.round(f.s * (c === "boom" ? 0.16 : 0.11))}px "Anton", "Impact", "Arial Black", sans-serif`;
    if (c === "gun" || c === "rapid") {
      f.x = f.side < 0 ? 0 : W;
      f.tx = f.side < 0 ? W * (0.6 + 0.3 * hash(f.seed, 1)) : W * (0.1 + 0.3 * hash(f.seed, 1));
      // nie unter die Kopfleiste oder über den unteren Rand (Höhe der Waffe ≈ ein Drittel ihrer Breite)
      const gh = f.s * (c === "rapid" ? 0.24 : 0.3);
      f.y = clamp(f.y, H * 0.12 + gh * 0.6, H - gh * 0.6);
      f.ty = f.y;
      addShots(f, c === "rapid" ? (f.still ? 3 : 9) : 1, hitAt);
    }
    if (c === "devil") {
      f.x = st.cx;
      f.y = st.cy;
    }
    live = true;
    if (host?.()) host().dataset.adx = c;
  }
  function addShots(f, n, at) {
    const gap = f.c === "rapid" ? 95 : 0;
    for (let i = 0; i < n && f.n < f.shots.length; i++) {
      // ein Schuss nicht vor dem vorigen (mindestens 90 ms Abstand)
      const t = Math.max(at + i * gap, f.n ? f.shots[f.n - 1] + 90 : 0);
      f.shots[f.n++] = t;
      f.end = Math.max(f.end, t + 900);
    }
  }
  function particle(kind, x, y, vx, vy, max, size, rot, vr) {
    // freien Platz suchen (Alter ≥ Lebensdauer); sonst nichts
    for (let i = 0; i < P_N; i++) {
      if (plife[i] < pmax[i]) continue;
      pkind[i] = kind;
      px[i] = x;
      py[i] = y;
      pvx[i] = vx;
      pvy[i] = vy;
      plife[i] = 0;
      pmax[i] = max;
      psz[i] = size;
      prot[i] = rot;
      pvr[i] = vr;
      return;
    }
  }
  function decal(kind, x, y, size, dur, now) {
    let o = 0;
    for (let i = 0; i < D_N; i++) {
      if (now - dt0[i] > ddur[i] * 1000) {
        o = i;
        break;
      }
      if (dt0[i] < dt0[o]) o = i;
    }
    dkind[o] = kind;
    dx[o] = x;
    dy[o] = y;
    dsz[o] = size;
    dt0[o] = now;
    ddur[o] = dur;
    drot[o] = Math.random() * TAU;
  }
  function kick(amp, now) {
    if (still) return;
    shakes[(shakeN++ % 4) * 2] = now;
    shakes[((shakeN - 1) % 4) * 2 + 1] = amp;
  }
  // Wackeln in CSS-Pixeln für die Bühne (immersive.js legt es auf den Wackel-Wert der Party)
  function shake(now) {
    if (!live || still) return 0;
    let a = 0;
    for (let i = 0; i < 4; i++) {
      const d = (now - shakes[i * 2]) / 1000;
      if (d >= 0 && d < 0.6) a = Math.max(a, shakes[i * 2 + 1] * Math.exp(-d * 7));
    }
    return a;
  }

  /* ---- zeichnen (nur Party) */
  // Zustand des Bilds: ein Objekt, je Bild nur neu befüllt
  const st0 = { now: 0, dt: 0.016, w: 0, h: 0, dpr: 1, cx: 0, cy: 0, R: 0, pal: null, noFlash: false, calm: false, lite: false, takeFlash: null };
  // g: Lage des Covers (cx, cy, R, dpr – immersive.js, wfxGeo)
  function draw(ctx, now, dt, w, h, g, pal, noFlash, calm, lite, takeFlash) {
    const st = st0;
    st.now = now;
    st.dt = dt || 0.016;
    st.w = w;
    st.h = h;
    st.dpr = g.dpr || 1;
    st.cx = g.cx;
    st.cy = g.cy;
    st.R = g.R;
    st.pal = pal;
    st.noFlash = noFlash;
    st.calm = calm;
    st.lite = lite;
    st.takeFlash = takeFlash;
    last = st;
    cv = ctx.canvas;
    still = !!st.calm;
    if (!live || !fxs) return;
    const S = st.dpr;
    let alive = 0;
    ctx.save();
    // Abdrücke unter allem
    for (let i = 0; i < D_N; i++) {
      const age = (now - dt0[i]) / 1000;
      if (age < 0 || age > ddur[i]) continue;
      alive++;
      drawDecal(ctx, i, age, S);
    }
    for (const f of fxs) {
      if (!f.on) continue;
      if (now > f.end + 400) {
        f.on = false;
        continue;
      }
      alive++;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      drawFx(ctx, f, st, now, S);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    // Teilchen
    for (let i = 0; i < P_N; i++) {
      if (plife[i] >= pmax[i]) continue;
      alive++;
      plife[i] += dt;
      stepParticle(ctx, i, dt, S);
    }
    ctx.restore();
    // alles verklungen: ab jetzt nichts mehr zeichnen, bis das nächste Wort kommt
    if (!alive) {
      live = false;
      if (host?.()) delete host().dataset.adx;
    }
  }

  function drawDecal(ctx, i, age, S) {
    const k = dkind[i], life = ddur[i], fade = age > life - 0.5 ? (life - age) / 0.5 : 1;
    let spr;
    if (k <= 2) spr = sprite("hole" + k);
    else if (k === 3) spr = sprite("web");
    else spr = sprite("splat" + (k - 4));
    const pop = k >= 4 ? easeOutBack(clamp(age / 0.18, 0, 1)) : 1;
    const s = dsz[i] * pop;
    ctx.globalAlpha = clamp(fade, 0, 1) * (k === 3 ? 0.8 : 0.95);
    ctx.setTransform(1, 0, 0, 1, dx[i], dy[i]);
    ctx.rotate(drot[i]);
    ctx.drawImage(spr, -s / 2, -s / 2, s, s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function stepParticle(ctx, i, dt, S) {
    const k = pkind[i], a = 1 - plife[i] / pmax[i];
    // Schwerkraft je Art (Hülsen und Tropfen fallen, Rauch und Flammen steigen)
    const grav = k === 1 ? 1400 : k === 5 ? 900 : k === 4 ? 70 : k === 8 ? 30 : k === 3 || k === 6 ? -40 : 0;
    pvy[i] += grav * S * dt;
    if (k === 2 || k === 7) (pvx[i] *= 1 - 3 * dt), (pvy[i] *= 1 - 3 * dt);
    px[i] += pvx[i] * dt;
    py[i] += pvy[i] * dt;
    prot[i] += pvr[i] * dt;
    const x = px[i], y = py[i], s = psz[i];
    switch (k) {
      case 1: {
        // Hülse: Messing, dreht sich, blitzt im Licht
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.setTransform(Math.cos(prot[i]), Math.sin(prot[i]), -Math.sin(prot[i]), Math.cos(prot[i]), x, y);
        ctx.fillStyle = "#c99a3c";
        ctx.fillRect(-s, -s * 0.38, s * 2, s * 0.76);
        ctx.fillStyle = "rgba(255,240,190,0.9)";
        ctx.fillRect(-s, -s * 0.38, s * 2, s * 0.22);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        break;
      }
      case 2: case 7: {
        // Funke / Glanz: kurzer heller Strich (Funke) oder Vierstern (Glanz)
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a;
        if (k === 2) {
          ctx.strokeStyle = "rgb(255,214,140)";
          ctx.lineWidth = s;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - pvx[i] * 0.03, y - pvy[i] * 0.03);
          ctx.stroke();
        } else {
          const tw = s * (0.6 + 0.4 * Math.sin(plife[i] * 14 + i));
          ctx.fillStyle = "rgb(255,236,170)";
          ctx.beginPath();
          ctx.moveTo(x, y - tw * 2);
          ctx.lineTo(x + tw * 0.3, y);
          ctx.lineTo(x, y + tw * 2);
          ctx.lineTo(x - tw * 0.3, y);
          ctx.moveTo(x - tw * 2, y);
          ctx.lineTo(x, y + tw * 0.3);
          ctx.lineTo(x + tw * 2, y);
          ctx.lineTo(x, y - tw * 0.3);
          ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
        break;
      }
      case 3: {
        // Rauch: wächst, wird dünner
        const g = 1 + (1 - a) * 1.6;
        ctx.globalAlpha = a * 0.5;
        const sp = tinted("smoke", pvr[i] > 0 ? [70, 72, 80] : [150, 160, 150]);
        ctx.drawImage(sp, x - s * g, y - s * g, s * g * 2, s * g * 2);
        break;
      }
      case 4: {
        // Geldschein: flattert (Kippen um die Längsachse), dreht sich langsam
        const flip = Math.cos(plife[i] * 7 + i);
        ctx.globalAlpha = Math.min(1, a * 3);
        ctx.setTransform(Math.cos(prot[i]), Math.sin(prot[i]), -Math.sin(prot[i]) * flip, Math.cos(prot[i]) * flip, x, y);
        ctx.drawImage(sprite("bill"), -s, -s * 0.47, s * 2, s * 0.94);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        break;
      }
      case 5: case 8: {
        // Tropfen (Getränk) / Tinte, die abläuft
        ctx.globalAlpha = a;
        ctx.fillStyle = k === 5 ? "rgb(255,200,90)" : "rgb(180,12,32)";
        ctx.beginPath();
        if (k === 8) ctx.ellipse(x, y, s * 0.6, s * 1.4, 0, 0, TAU);
        else ctx.arc(x, y, s, 0, TAU);
        ctx.fill();
        break;
      }
      case 6: {
        // Flamme: steigt, wird kleiner, Farbe von Gelb nach Rot
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * 0.8;
        const sz = s * (0.4 + a * 0.8);
        ctx.drawImage(tinted("glow", a > 0.6 ? [255, 190, 60] : [255, 60, 20]), x - sz, y - sz, sz * 2, sz * 2);
        ctx.globalCompositeOperation = "source-over";
        break;
      }
    }
  }

  // Comic-Schrift: gelb, dicker dunkler Rand, Schein in der Bühnenfarbe
  function comic(ctx, f, x, y, t, scale) {
    if (!f.txt || t < 0 || t > 0.9) return;
    // nicht unter die Kopfleiste, nicht über den Rand
    y = Math.max(y, f.s * 0.22);
    x = clamp(x, f.s * 0.32, f.W - f.s * 0.32);
    const pop = f.still ? 1 : easeOutBack(clamp(t / 0.16, 0, 1));
    ctx.globalAlpha = t > 0.6 ? (0.9 - t) / 0.3 : 1;
    ctx.setTransform(pop * scale, 0, 0, pop * scale, x, y);
    ctx.rotate(-0.14 + 0.28 * f.seed);
    ctx.font = f.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = f.s * 0.024;
    ctx.strokeStyle = `rgba(${f.col[0] | 0},${f.col[1] | 0},${f.col[2] | 0},0.55)`;
    ctx.strokeText(f.txt, 0, 0);
    ctx.lineWidth = f.s * 0.014;
    ctx.strokeStyle = "#120e18";
    ctx.strokeText(f.txt, 0, 0);
    ctx.fillStyle = "#ffe14a";
    ctx.fillText(f.txt, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  // heller Blitz über die ganze Fläche – nur mit Freigabe (Budget), nie mit „Keine Blitze“ oder „Ruhig“
  function mayFlash(st) {
    return !st.noFlash && !st.calm && !!st.takeFlash?.();
  }

  function drawFx(ctx, f, st, now, S) {
    const t = (now - f.hit) / 1000, W = st.w, H = st.h, life = (f.end - f.hit) / 1000;
    const out = t > life - 0.35 ? clamp((life - t) / 0.35, 0, 1) : 1;
    switch (f.c) {
      case "gun": case "rapid": return drawGun(ctx, f, st, now, t, out, S);
      case "boom": {
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          f.hard = mayFlash(st) ? 1 : 0;
          kick(14, now);
          const n = f.lite ? 8 : 18;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU, v = (300 + Math.random() * 600) * S;
            particle(2, f.x, f.y, Math.cos(a) * v, Math.sin(a) * v, 0.5 + Math.random() * 0.5, 2.5 * S, 0, 0);
          }
          for (let i = 0; i < (f.lite ? 5 : 12); i++) {
            const a = Math.random() * TAU, v = (40 + Math.random() * 120) * S;
            particle(3, f.x + Math.cos(a) * 20 * S, f.y + Math.sin(a) * 20 * S, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 30 * S, 1.6 + Math.random() * 0.8, f.s * (0.07 + Math.random() * 0.05), 0, 1);
          }
        }
        // Blitz über die Fläche (kurz), dann Feuerball, Druckwelle
        if (f.hard && t < 0.14) {
          ctx.globalAlpha = 0.32 * (1 - t / 0.14);
          ctx.fillStyle = "#fff3d6";
          ctx.fillRect(0, 0, W, H);
        }
        const R = f.s * (f.still ? 0.26 : 0.46) * easeOut(clamp(t / 0.3, 0, 1)), fa = clamp(1 - (t - 0.25) / 0.9, 0, 1) * out;
        ctx.globalCompositeOperation = "lighter";
        for (const [col, k, al] of [[[255, 70, 20], 1.25, 0.6], [[255, 150, 40], 0.95, 0.75], [[255, 235, 170], 0.55, f.hard ? 1 : 0.6]]) {
          const r = R * k * (1 + 0.04 * Math.sin(t * 40 + k));
          ctx.globalAlpha = fa * al;
          ctx.drawImage(tinted("glow", col), f.x - r, f.y - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = "source-over";
        if (!f.still && t < 0.7) {
          ctx.globalAlpha = (1 - t / 0.7) * 0.7;
          ctx.strokeStyle = "rgba(255,230,200,1)";
          ctx.lineWidth = 6 * S * (1 - t / 0.7) + 1;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.s * 0.9 * easeOut(t / 0.7), 0, TAU);
          ctx.stroke();
        }
        comic(ctx, f, f.x, Math.max(H * 0.2, f.y - f.s * 0.22), t - 0.05, 1);
        return;
      }
      case "knife": {
        // zwei Schnitte über Kreuz, Klinge fliegt mit; Narbe glüht nach
        const L = f.s * 0.55;
        for (let k = 0; k < 2; k++) {
          const tk = t - k * 0.2;
          if (tk < -0.12) continue;
          const dir = k ? -1 : 1, x0 = f.x - L * 0.5 * dir, y0 = f.y - L * 0.25, x1 = f.x + L * 0.5 * dir, y1 = f.y + L * 0.25;
          const p = clamp((tk + 0.12) / 0.16, 0, 1), hx = x0 + (x1 - x0) * easeOut(p), hy = y0 + (y1 - y0) * easeOut(p);
          const fade = clamp(1 - (tk - 0.1) / 0.9, 0, 1) * out;
          if (!(f.fired & (1 << k)) && tk >= 0) {
            f.fired |= 1 << k;
            kick(6, now);
            for (let i = 0; i < (f.lite ? 4 : 10); i++) particle(2, hx, hy, (Math.random() - 0.5) * 500 * S, (Math.random() - 0.5) * 500 * S, 0.35, 2 * S, 0, 0);
          }
          ctx.globalCompositeOperation = "lighter";
          ctx.lineCap = "round";
          ctx.globalAlpha = fade * 0.5;
          ctx.strokeStyle = `rgb(${f.col[0] | 0},${f.col[1] | 0},${f.col[2] | 0})`;
          ctx.lineWidth = 16 * S;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.globalAlpha = fade;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3.5 * S;
          ctx.stroke();
          ctx.globalCompositeOperation = "source-over";
          if (p < 1 && !f.still) {
            const sp = sprite("knife"), w = f.s * 0.3, h = (w * sp.height) / sp.width, a = Math.atan2(y1 - y0, x1 - x0);
            ctx.globalAlpha = 1;
            ctx.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), hx, hy);
            ctx.drawImage(sp, -w * 0.9, -h / 2, w, h);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
          }
        }
        return;
      }
      case "fight": {
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          kick(9, now);
        }
        const pop = f.still ? 1 : easeOutBack(clamp(t / 0.14, 0, 1)), a = clamp(1 - (t - 0.5) / 0.5, 0, 1) * out, r = f.s * 0.2 * pop;
        // Speed-Linien
        if (!f.still) {
          ctx.globalAlpha = a * 0.7;
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 2.5 * S;
          ctx.beginPath();
          for (let i = 0; i < 14; i++) {
            const an = (i / 14) * TAU + f.seed, r0 = r * (1.1 + 0.3 * t * 4), r1 = r0 + f.s * 0.12 * (0.5 + hash(i, f.seed));
            ctx.moveTo(f.x + Math.cos(an) * r0, f.y + Math.sin(an) * r0);
            ctx.lineTo(f.x + Math.cos(an) * r1, f.y + Math.sin(an) * r1);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = a;
        ctx.setTransform(1, 0, 0, 1, f.x, f.y);
        ctx.rotate(f.seed - 0.5);
        ctx.drawImage(sprite("burst"), -r, -r, r * 2, r * 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        comic(ctx, f, f.x, f.y, t, 0.9);
        return;
      }
      case "police": {
        // Blaulicht: zwei drehende Lichtkegel aus den oberen Ecken, Lichtleiste oben, weiches Wechseln rot/blau
        const a = clamp((t + 0.2) / 0.3, 0, 1) * out;
        if (a <= 0) return;
        ctx.globalCompositeOperation = "lighter";
        for (let k = 0; k < 2; k++) {
          const col = k ? [40, 90, 255] : [255, 30, 50], ox = k ? W : 0, an = (k ? Math.PI : 0) + (k ? -1 : 1) * (0.5 + 0.45 * Math.sin(t * 3.2 + k * Math.PI));
          const len = Math.hypot(W, H) * 0.9, wid = 0.16;
          const g = ctx.createLinearGradient(ox, 0, ox + Math.cos(an) * len, Math.sin(an) * len);
          g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.55)`);
          g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
          ctx.globalAlpha = a * (st.noFlash ? 0.5 : 0.8);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(ox, 0);
          ctx.lineTo(ox + Math.cos(an - wid) * len, Math.sin(an - wid) * len);
          ctx.lineTo(ox + Math.cos(an + wid) * len, Math.sin(an + wid) * len);
          ctx.closePath();
          ctx.fill();
          // Rand weich in der Farbe (langsamer Wechsel, kein Blitz)
          const w = 0.5 + 0.5 * Math.sin(t * 7 + k * Math.PI);
          ctx.globalAlpha = a * (st.noFlash ? 0.08 : 0.16) * w;
          ctx.drawImage(tinted("vignette", col), k ? W * 0.5 : 0, 0, W * 0.5, H);
        }
        // Lichtleiste oben
        const n = 8, bw = W * 0.05, gap = bw * 0.35, x0 = W / 2 - (n * (bw + gap)) / 2;
        for (let i = 0; i < n; i++) {
          const red = i < n / 2, on = 0.5 + 0.5 * Math.sin(t * 7 + (red ? 0 : Math.PI) + i * 0.4);
          ctx.globalAlpha = a * (0.25 + 0.6 * on);
          ctx.drawImage(tinted("glow", red ? [255, 40, 60] : [50, 110, 255]), x0 + i * (bw + gap) - bw * 0.4, H * 0.005 - bw * 0.6, bw * 1.8, bw * 1.6);
        }
        ctx.globalCompositeOperation = "source-over";
        return;
      }
      case "blood": {
        if (t < 0 || f.fired & 1) return;
        f.fired |= 1;
        // rote Tinte: zwei Kleckse an den Seiten, Tropfen laufen ab
        for (let k = 0; k < 2; k++) {
          const x = k ? W * (0.78 + 0.1 * f.seed) : W * (0.12 + 0.1 * f.seed), y = f.y + (k ? 0.1 : -0.05) * f.band;
          decal(4 + k, x, y, f.s * (0.3 + 0.1 * k), 2.6, now);
          for (let i = 0; i < (f.lite ? 1 : 3); i++) particle(8, x + (Math.random() - 0.5) * f.s * 0.12, y + f.s * 0.06, 0, (20 + Math.random() * 30) * S, 2.2, 4 * S, 0, 0);
        }
        kick(5, now);
        return;
      }
      case "death": {
        if (t < -0.05) return;
        const p = clamp(t / 0.2, 0, 1), sc = f.still ? 1 : 1 + 0.6 * (1 - easeOutBack(p)), a = clamp(t / 0.08, 0, 1) * out;
        if (!(f.fired & 1) && t >= 0) {
          f.fired |= 1;
          kick(6, now);
          decal(3, f.x, f.y, f.s * 0.55, 2.2, now);
        }
        // Rand dunkel
        ctx.globalAlpha = a * 0.5;
        ctx.drawImage(tinted("vignette", [0, 0, 0]), 0, 0, W, H);
        const w = f.s * 0.24 * sc, sp = sprite("skull"), h = (w * sp.height) / sp.width;
        ctx.globalAlpha = a;
        ctx.setTransform(1, 0, 0, 1, f.x, f.y + Math.sin(t * 5) * 3 * S);
        ctx.rotate((f.seed - 0.5) * 0.3);
        ctx.drawImage(sp, -w / 2, -h / 2, w, h);
        // Augen glühen in der Bühnenfarbe
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(t * 9));
        const eg = tinted("glow", f.col), er = w * 0.13;
        ctx.drawImage(eg, -w * 0.17 - er, -h * 0.03 - er, er * 2, er * 2);
        ctx.drawImage(eg, w * 0.17 - er, -h * 0.03 - er, er * 2, er * 2);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        return;
      }
      case "sex": case "kiss": {
        // Hitze: pinker Rand, flimmernde Bänder; Kussmünder stempeln sich; Neon-Plakette „18+“ (nur bei sex)
        const a = clamp((t + 0.1) / 0.3, 0, 1) * out;
        if (a <= 0) return;
        const pink = [255, 40, 150];
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * (f.c === "sex" ? 0.38 : 0.2);
        ctx.drawImage(tinted("vignette", pink), 0, 0, W, H);
        if (!f.lite && !f.still) {
          for (let i = 0; i < 5; i++) {
            const y = H - ((t * 0.25 + i / 5) % 1) * H, x = Math.sin(t * 3 + i * 1.7) * W * 0.03;
            ctx.globalAlpha = a * 0.1;
            ctx.drawImage(tinted("glow", [255, 90, 170]), x - W * 0.1, y - H * 0.06, W * 1.2, H * 0.12);
          }
        }
        ctx.globalCompositeOperation = "source-over";
        const n = f.c === "kiss" ? 4 : 2;
        for (let i = 0; i < n; i++) {
          const ti = t - i * 0.14;
          if (ti < 0) continue;
          const sx = W * (0.12 + 0.76 * hash(i, f.seed)), sy = f.y + (hash(f.seed, i) - 0.5) * f.band * 0.8;
          const p = f.still ? 1 : easeOutBack(clamp(ti / 0.16, 0, 1)), w = f.s * 0.16 * (1 + (f.still ? 0 : 0.5 * (1 - clamp(ti / 0.12, 0, 1)))) * p;
          const sp = sprite("lips"), h = (w * sp.height) / sp.width;
          ctx.globalAlpha = a * 0.92;
          ctx.setTransform(1, 0, 0, 1, sx, sy);
          ctx.rotate((hash(i + 7, f.seed) - 0.5) * 0.7);
          ctx.drawImage(sp, -w / 2, -h / 2, w, h);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        if (f.c === "sex") neon(ctx, f, W * (f.side < 0 ? 0.16 : 0.84), f.y, "18+", a, t, S);
        return;
      }
      case "censor": {
        // Zensurbalken mit Fluch-Zeichen, zerrissen (Glitch), daneben „18+“
        if (t < 0) return;
        const a = clamp(t / 0.06, 0, 1) * out, bw = f.s * 0.42, bh = f.s * 0.08, step = Math.floor(t * 16);
        for (let k = 0; k < 3; k++) {
          const off = f.still ? 0 : (hash(step, k + f.seed) - 0.5) * bw * 0.12;
          ctx.globalAlpha = a;
          ctx.fillStyle = "#050507";
          ctx.fillRect(f.x - bw / 2 + off, f.y - bh / 2 + (k * bh) / 3, bw, bh / 3 + 1);
        }
        ctx.font = `800 ${Math.round(bh * 0.62)}px "JetBrains Mono", "Consolas", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const jx = f.still ? 0 : (hash(step, 9) - 0.5) * 6 * S;
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgb(255,30,80)";
        ctx.fillText("#@$%&!", f.x + jx - 2 * S, f.y);
        ctx.fillStyle = "rgb(40,200,255)";
        ctx.fillText("#@$%&!", f.x - jx + 2 * S, f.y);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#fff";
        ctx.fillText("#@$%&!", f.x, f.y);
        neon(ctx, f, f.x + bw * 0.62, f.y - bh * 0.9, "18+", a, t, S * 0.8);
        return;
      }
      case "smoke": {
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          for (let i = 0; i < (f.lite ? 6 : 14); i++) particle(3, W * Math.random(), H * (0.9 + 0.2 * Math.random()), (Math.random() - 0.5) * 30 * S, -(30 + Math.random() * 50) * S, 3 + Math.random() * 1.5, f.s * (0.12 + Math.random() * 0.1), 0, -1);
        }
        ctx.globalAlpha = clamp(t / 0.5, 0, 1) * out * 0.22;
        ctx.drawImage(tinted("vignette", [120, 200, 140]), 0, 0, W, H);
        return;
      }
      case "drink": {
        // zwei Gläser kommen von den Seiten, stoßen auf dem Wort an: Funkeln, Spritzer
        const p = f.still ? 1 : easeOut(clamp((t + 0.38) / 0.36, 0, 1)), back = t > 1 ? easeOut(clamp((t - 1) / 0.5, 0, 1)) : 0;
        const sp = sprite("glass"), h = f.s * 0.26, w = (h * sp.width) / sp.height, cx = W / 2, gapX = w * 0.42;
        ctx.globalAlpha = (f.still ? clamp((t + 0.3) / 0.3, 0, 1) : 1) * out;
        for (let k = 0; k < 2; k++) {
          const dir = k ? 1 : -1, x = cx + dir * (gapX + (1 - p + back) * W * 0.45), tilt = dir * (0.25 - (t > -0.02 && t < 0.15 ? 0.12 : 0));
          ctx.setTransform(Math.cos(tilt), Math.sin(tilt), -Math.sin(tilt), Math.cos(tilt), x, f.y);
          ctx.drawImage(sp, -w / 2, -h / 2, w, h);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (t >= 0 && !(f.fired & 1)) {
          f.fired |= 1;
          for (let i = 0; i < (f.lite ? 6 : 14); i++) particle(5, cx, f.y - h * 0.3, (Math.random() - 0.5) * 380 * S, -(150 + Math.random() * 320) * S, 0.9, (2 + Math.random() * 2) * S, 0, 0);
          for (let i = 0; i < 5; i++) particle(7, cx + (Math.random() - 0.5) * w, f.y - h * 0.4 + (Math.random() - 0.5) * h * 0.3, 0, 0, 0.7, 5 * S, 0, 0);
        }
        return;
      }
      case "money": {
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          const n = f.lite ? 12 : f.still ? 10 : 28;
          for (let i = 0; i < n; i++) particle(4, W * Math.random(), -H * (0.05 + Math.random() * 0.4), (Math.random() - 0.5) * 60 * S, (80 + Math.random() * 120) * S, 3.4, f.s * (0.045 + Math.random() * 0.02), Math.random() * TAU, (Math.random() - 0.5) * 3);
          for (let i = 0; i < (f.lite ? 5 : 12); i++) particle(7, W * Math.random(), H * Math.random() * 0.8, 0, 0, 1 + Math.random() * 1.5, (4 + Math.random() * 4) * S, 0, 0);
        }
        return;
      }
      case "devil": {
        // Hörner wachsen aus dem Cover, roter Rand, Höllenfeuer am unteren Rand
        const a = clamp((t + 0.05) / 0.25, 0, 1) * out;
        if (a <= 0) return;
        if (!(f.fired & 1) && t >= 0) {
          f.fired |= 1;
          for (let i = 0; i < (f.lite ? 12 : 30); i++) particle(6, W * Math.random(), H * (1 + Math.random() * 0.05), (Math.random() - 0.5) * 30 * S, -(120 + Math.random() * 200) * S, 1.2 + Math.random() * 1.2, f.s * (0.04 + Math.random() * 0.05), 0, 0);
        }
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * 0.3;
        ctx.drawImage(tinted("vignette", [255, 20, 10]), 0, 0, W, H);
        ctx.globalCompositeOperation = "source-over";
        const R = st.R || f.s * 0.2, sp = sprite("horn"), g = f.still ? 1 : easeOutBack(clamp(t / 0.3, 0, 1)), hh = R * 1.05 * g, ww = (hh * sp.width) / sp.height;
        ctx.globalAlpha = a;
        for (let k = 0; k < 2; k++) {
          const dir = k ? 1 : -1, x = st.cx + dir * R * 0.62, y = st.cy - R * 0.62;
          ctx.setTransform(dir, 0, 0, 1, x, y);
          ctx.rotate(-0.25);
          ctx.drawImage(sp, -ww * 0.85, -hh, ww, hh);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        return;
      }
    }
  }

  function neon(ctx, f, x, y, text, a, t, S) {
    const fl = f.still ? 1 : 0.85 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7), bw = f.s * 0.13, bh = f.s * 0.07;
    ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";
    for (const [lw, al] of [[10, 0.12], [5, 0.3], [2, 0.95]]) {
      ctx.globalAlpha = a * al * fl;
      ctx.strokeStyle = "rgb(255,60,170)";
      ctx.lineWidth = lw * S;
      ctx.beginPath();
      ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, bh * 0.3);
      ctx.stroke();
    }
    ctx.font = `800 ${Math.round(bh * 0.6)}px "Outfit", "Arial Black", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = a * fl;
    ctx.fillStyle = "rgb(255,180,225)";
    ctx.fillText(text, x, y + bh * 0.03);
    ctx.globalCompositeOperation = "source-over";
  }

  function drawGun(ctx, f, st, now, t, out, S) {
    const W = st.w, rifle = f.c === "rapid", sp = sprite(rifle ? "rifle" : "pistol"), rim = tinted(rifle ? "rifleRim" : "pistolRim", f.col);
    const w = f.s * (rifle ? 0.66 : W < f.s * 1.6 ? 0.36 : 0.42), h = (w * sp.height) / sp.width;
    // Hereingleiten (vor dem ersten Schuss), Hinausgleiten am Ende; ruhig: nur Ein-/Ausblenden
    const tin = (now - (f.hit - (PRE[f.c] || 280))) / 1000;
    const inP = f.still ? 1 : easeOutBack(clamp(tin / 0.26, 0, 1)), outP = f.still ? 0 : 1 - out;
    const alpha = f.still ? clamp(tin / 0.25, 0, 1) * out : 1;
    const face = -f.side; // links: Mündung nach rechts
    const baseX = f.side < 0 ? w * 0.42 : W - w * 0.42, off = (1 - inP + outP * 1.2) * w * 1.1 * f.side;
    // Rückstoß je Schuss: Feder (nach oben drehen, zurückrucken)
    let rot = 0, back = 0, glowK = 0;
    for (let i = 0; i < f.n; i++) {
      const d = (now - f.shots[i]) / 1000;
      if (d < 0) continue;
      if (!(f.fired & (1 << i))) fire(f, i, st, now, baseX + off, f.y, w, h, face, S);
      if (d < 0.5) {
        const e = Math.exp(-d * 11);
        rot += (f.still ? 0.04 : rifle ? 0.1 : 0.42) * e * Math.cos(d * 26);
        back += (f.still ? 0 : w * 0.07) * e;
        glowK = Math.max(glowK, Math.exp(-d * 9));
      }
    }
    // leichtes Atmen der Waffe in der Hand
    const bob = f.still ? 0 : Math.sin(now / 260 + f.seed * 6) * 2 * S;
    const x = baseX + off - face * back, y = f.y + bob;
    // Gegenlicht in der Bühnenfarbe: die Silhouette steht vor einem Schein, beim Schuss heller
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha * (0.32 + 0.4 * glowK);
    const halo = tinted("glow", f.col), hr = w * 0.75;
    ctx.drawImage(halo, x - hr, y - hr * 0.7, hr * 2, hr * 1.4);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = alpha;
    // Rückstoß dreht die Mündung nach oben (beide Seiten)
    const ang = -rot * face;
    // gespiegelt (rechts: Mündung nach links), dann gedreht
    ctx.setTransform(Math.cos(ang) * face, Math.sin(ang) * face, -Math.sin(ang), Math.cos(ang), x, y);
    ctx.drawImage(sp, -w / 2, -h / 2, w, h);
    // Randlicht in der Bühnenfarbe, beim Schuss heller
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = alpha * (0.75 + 0.25 * glowK);
    ctx.drawImage(rim, -w / 2, -h / 2, w, h);
    ctx.globalCompositeOperation = "source-over";
    // Mündungsfeuer (Mündung oben rechts im Bild der Waffe)
    for (let i = 0; i < f.n; i++) {
      const d = (now - f.shots[i]) / 1000;
      if (d < 0 || d > 0.09) continue;
      const hard = f.hard & (1 << i), fs = sprite("flash"), fw = w * (hard ? 0.9 : 0.45) * (1 + d * 6), fh = (fw * fs.height) / fs.width;
      const mx = w * 0.48, my = -h * (rifle ? 0.17 : 0.25);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = (hard ? 1 : 0.4) * (1 - d / 0.09);
      ctx.drawImage(fs, mx - fw * 0.1, my - fh / 2, fw, fh);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Leuchtspur zum Ziel und Blitz über die Fläche
    for (let i = 0; i < f.n; i++) {
      const d = (now - f.shots[i]) / 1000;
      if (d < 0 || d > 0.12) continue;
      const mx = x + face * w * 0.5, my = y - h * (rifle ? 0.17 : 0.25), tx = targetX(f, i, W), ty = targetY(f, i);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 1 - d / 0.12;
      ctx.strokeStyle = "rgb(255,226,160)";
      ctx.lineWidth = 3 * S;
      ctx.beginPath();
      const p0 = clamp(d / 0.05, 0, 1);
      ctx.moveTo(mx + (tx - mx) * Math.max(0, p0 - 0.35), my + (ty - my) * Math.max(0, p0 - 0.35));
      ctx.lineTo(mx + (tx - mx) * p0, my + (ty - my) * p0);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
      if (f.hard & (1 << i) && d < 0.06) {
        ctx.globalAlpha = 0.16 * (1 - d / 0.06);
        ctx.fillStyle = "#fff4dc";
        ctx.fillRect(0, 0, W, st.h);
      }
    }
    // Comic-Laut beim ersten Schuss am Ziel
    comic(ctx, f, targetX(f, 0, W), targetY(f, 0) - f.s * 0.09, (now - f.shots[0]) / 1000, rifle ? 0.9 : 1);
  }
  const targetX = (f, i, W) => clamp(f.tx + (hash(i, f.seed) - 0.5) * W * (f.c === "rapid" ? 0.22 : 0.08), W * 0.05, W * 0.95);
  const targetY = (f, i) => f.ty + (hash(f.seed, i) - 0.5) * Math.min(f.band * 0.7, f.s * 0.3);

  // Schuss i fällt: Blitz-Freigabe, Hülse, Loch im Glas, Funken, Wackeln
  function fire(f, i, st, now, x, y, w, h, face, S) {
    f.fired |= 1 << i;
    if (mayFlash(st)) f.hard |= 1 << i;
    const W = st.w;
    // Hülse fliegt aus dem Auswurf (oben, nach hinten)
    particle(1, x + face * w * 0.05, y - h * 0.25, -face * (120 + Math.random() * 160) * S, -(380 + Math.random() * 200) * S, 1.1, 5 * S, Math.random() * TAU, (Math.random() - 0.5) * 30);
    const tx = targetX(f, i, W), ty = targetY(f, i);
    decal(f.c === "rapid" ? (i === 0 ? 3 : (i % 3)) : (i % 3), tx, ty, f.s * (f.c === "rapid" && i === 0 ? 0.5 : 0.17), f.c === "rapid" ? 1.8 : 2, now);
    for (let k = 0; k < (f.lite ? 3 : 7); k++) {
      const a = Math.random() * TAU, v = (150 + Math.random() * 350) * S;
      particle(2, tx, ty, Math.cos(a) * v, Math.sin(a) * v, 0.3, 2 * S, 0, 0);
    }
    kick(f.c === "rapid" ? 5 : 8, now);
  }

  // Bilder und Pools freigeben (Immersiv geschlossen); der Plan des Songs bleibt fürs Wiederöffnen
  function release() {
    queue.length = 0;
    live = false;
    if (fxs) for (const f of fxs) f.on = false;
    if (plife) plife.fill(1e9);
    if (ddur) ddur.fill(0);
    tints.clear();
    for (const k of Object.keys(SPR)) delete SPR[k];
    if (host?.()) delete host().dataset.adx;
  }
  return {
    prepare, onLine, tick, draw, shake, release,
    get uri() {
      return uriNow;
    },
    get busy() {
      return live;
    },
  };
}

export { createAdultFx };
