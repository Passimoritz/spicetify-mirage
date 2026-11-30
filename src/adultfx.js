/* ---------------------------------------------------------------- Erwachsenen-Modus: Licht in Party */
// Nur mit cfg.adultMode (Standard aus, Einschalten mit Bestätigung – adultui.js). Gesungene Wörter zu Waffen, Gewalt,
// Sex, Drogen, Alkohol, Geld … (adultwords.js) lassen genau auf dem Wort die Lichtshow selbst antworten – wie ein
// Konzert-VJ: alles ist Licht, Dunst, Kamera. Keine Aufkleber, keine Comic-Schrift, keine gezeichneten Gegenstände.
//   Schuss: Mündungslicht vom Bildrand (heißer Kern, kurzes Aufblühen, Licht auf Dunst und Menge), dünne Leuchtspuren
//   quer durch den Dunst, kleiner Kamera-Stoß, ein feiner Haarriss im Glas, der das Bühnenlicht fängt. Salve: Licht-
//   Stöße im Rhythmus. Explosion: Lichtring als Druckwelle, Dunst wird weggedrückt, Glut. Polizei: Rot/Blau übernimmt
//   das Licht. Sex/Kuss: tiefes Rot/Magenta, langsames Pulsieren, weiche Lichtpunkte. Geld/Trinken: Gold- bzw.
//   Bernsteinlicht mit Funkeln. Rauch: dichter, angeleuchteter Dunst. Tod/Teufel: dunkles Rot, Glutregen.
//   Fluchwörter nur im Liedtext (eleganter Unschärfe-Zensor, user.css), Blut gar nicht.
// Nie über Cover, aktiver Zeile oder Bedienleiste (Bereiche werden ausgespart), höchstens ein starkes Bild zugleich,
// weich ein- und ausgeblendet, Farben aus der Bühnen-Palette (außer Polizei-Rot/Blau und Gold).
//
// Sicherheit: Mündungslicht und Explosion sind Blitze – hell nur mit Freigabe aus dem einen Blitz-Budget
// (st.takeFlash, party.js) und nie mit „Keine Blitze“; sonst ein weiches Glühen. „Ruhig“ und weniger Bewegung: kein
// Kamera-Stoß, kein Blitz, ruhige Pulse. Energiesparen/leicht: weniger Teilchen.
// Leistung: Lichtbilder (Schein, Rand, Dunst, Kegel, Riss) einmal beim ersten Gebrauch gezeichnet, Effekte und Teilchen
// in festen Pools, eingefärbte Bilder beim Start eines Effekts gewählt (keine neuen Objekte je Bild). Ist der Modus
// aus, läuft hier nichts.
import { adultPlan, adultHits } from "./adultwords.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const easeOut = (x) => 1 - (1 - x) * (1 - x) * (1 - x);
const smooth = (x) => x * x * (3 - 2 * x);
// fester Zufall aus zwei Zahlen (0..1) – im Bild kein Math.random, damit Flackern ruhig und wiederholbar bleibt
const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Dauer je Art (s nach dem Wort); Blut: kein Bild. Fluchwörter: ein kurzer, heißer Lichtstoß (keine Zensur)
// (1.35, zweite Runde) Feuer: warmes Flackern im Dunst, aufsteigende Glut. Auto: zwei Scheinwerfer schwenken durch den
// Dunst, ein wenig Reifenrauch am unteren Rand. Schmuck („ice“): kalte, gebrochene Glanzpunkte entlang feiner Strahlen.
// Herz: tiefroter Rand im Herzschlag (ruhig: stehend). Lean: violetter Dunst. Stärke k (adultctx.js, 0–1) macht ein
// Bild größer bzw. dichter – immer im Blitz-Budget und mit nur einem starken Bild zugleich.
const DUR = { gun: 1.2, rapid: 1.7, boom: 2.4, knife: 1, fight: 0.9, curse: 0.8, police: 3.4, death: 3, sex: 3.2, kiss: 2.6, smoke: 4.2, drink: 2.4, money: 3.4, devil: 3, fire: 3.4, car: 2.6, ice: 2.8, heart: 3.8, lean: 4.4 };
// Bewegung des Worts im verspielten Liedtext (user.css: is-adx-<art>)
const WORD = { gun: "gun", rapid: "rapid", boom: "boom", knife: "slash", fight: "punch", police: "siren", death: "dark", sex: "heat", kiss: "heat", curse: "curse", smoke: "haze", drink: "fizz", money: "gold", devil: "dark", fire: "ember", car: "drive", ice: "ice", heart: "pulse", lean: "lean" };
// starke Bilder: nur eins zugleich (ein neues blendet das alte rasch aus)
const STRONG = new Set(["gun", "rapid", "boom", "police", "death", "devil", "sex", "knife", "fight", "car"]);
const RED = [255, 30, 50], BLUE = [40, 90, 255], GOLD = [255, 196, 80], AMBER = [255, 160, 60], MAGENTA = [235, 20, 110], WARM = [255, 214, 160];
const FLAME = [255, 118, 36], HEAD = [255, 242, 220], ICE = [175, 222, 255], PURPLE = [150, 60, 225], HEART = [175, 8, 34];
// Herzschlag (72 Schläge je Minute): zwei Schläge kurz nacheinander, dann Ruhe – 0..1
const beat = (t) => {
  const ph = t % 0.833;
  return Math.max(Math.exp(-ph * 16), ph > 0.2 ? 0.7 * Math.exp(-(ph - 0.2) * 16) : 0);
};

// Spotify kennzeichnet explizite Songs im Wiedergabe-Eintrag: metadata.is_explicit ist ein Text („true“), neuere
// Fassungen geben isExplicit als Wahrheitswert
const explicitTrack = (it) => !!it && (it.isExplicit === true || it.is_explicit === true || String(it.metadata?.is_explicit) === "true");

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Ein Effekt im Pool; Felder werden bei jedem Start neu gesetzt (keine neuen Objekte je Bild)
function blankFx() {
  return {
    on: false, c: "", t0: 0, hit: 0, end: 0, x: 0, y: 0, tx: 0, side: 1, s: 1, seed: 0, n: 0, W: 0, H: 0, k: 0,
    shots: new Float64Array(12), fired: 0, hard: 0, still: false, lite: false, col: [255, 255, 255],
    w1: null, w2: null, g1: null, g2: null, cone: null, cone2: null,
  };
}

function createAdultFx({ host } = {}) {
  let plan = null, uriNow = "", queue = [], last = null, cv = null;
  const FX_N = 8, P_N = 220;
  let fxs = null;
  // Teilchen (feste Felder): Lage, Tempo, Alter, Lebensdauer, Größe, Art, Deckkraft, eingefärbtes Bild
  let px, py, pvx, pvy, plife, pmax, psz, pkind, palpha, pspr;
  // Haarriss: höchstens einer zugleich
  let crackX = 0, crackY = 0, crackAt = -1e9, crackSpr = null, crackR = 0;
  const shakes = new Float64Array(8);
  let shakeN = 0, live = false, lastAt = new Map(), still = false;
  // ausgesparte Bereiche (Canvas-Pixel): Cover (Kreis), aktive Zeile, Bedienleiste – bei jedem Start erneuert
  const keep = { cx: 0, cy: 0, R: 0, lt: 0, lb: 0, ct: 0 };

  function pools() {
    if (fxs) return;
    fxs = Array.from({ length: FX_N }, blankFx);
    px = new Float32Array(P_N);
    py = new Float32Array(P_N);
    pvx = new Float32Array(P_N);
    pvy = new Float32Array(P_N);
    plife = new Float32Array(P_N).fill(1);
    pmax = new Float32Array(P_N);
    psz = new Float32Array(P_N);
    pkind = new Uint8Array(P_N);
    palpha = new Float32Array(P_N);
    pspr = new Array(P_N).fill(null);
  }

  /* ---- Lichtbilder: einmal gezeichnet */
  const SPR = {};
  function sprite(name) {
    if (SPR[name]) return SPR[name];
    let c, x;
    switch (name) {
      case "glow": {
        c = makeCanvas(128, 128);
        x = c.getContext("2d");
        const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.18, "rgba(255,255,255,0.6)");
        g.addColorStop(0.45, "rgba(255,255,255,0.18)");
        g.addColorStop(0.75, "rgba(255,255,255,0.04)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
        break;
      }
      case "edge": case "edgeL": case "edgeR": {
        // Licht vom Rand: ganze Fläche (edge) oder nur von links/rechts, die Mitte bleibt frei
        c = makeCanvas(256, 160);
        x = c.getContext("2d");
        if (name === "edge") {
          const g = x.createRadialGradient(128, 80, 50, 128, 80, 160);
          g.addColorStop(0, "rgba(255,255,255,0)");
          g.addColorStop(0.55, "rgba(255,255,255,0.18)");
          g.addColorStop(1, "rgba(255,255,255,0.85)");
          x.fillStyle = g;
        } else {
          const l = name === "edgeL", g = x.createLinearGradient(l ? 0 : 256, 0, l ? 256 : 0, 0);
          g.addColorStop(0, "rgba(255,255,255,0.8)");
          g.addColorStop(0.35, "rgba(255,255,255,0.22)");
          g.addColorStop(0.7, "rgba(255,255,255,0)");
          x.fillStyle = g;
        }
        x.fillRect(0, 0, 256, 160);
        break;
      }
      case "edgeB": {
        // Licht vom unteren Rand (Feuerschein), nach oben verlöschend
        c = makeCanvas(64, 160);
        x = c.getContext("2d");
        const g = x.createLinearGradient(0, 160, 0, 0);
        g.addColorStop(0, "rgba(255,255,255,0.85)");
        g.addColorStop(0.3, "rgba(255,255,255,0.25)");
        g.addColorStop(0.65, "rgba(255,255,255,0)");
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 160);
        break;
      }
      case "smoke": {
        // weicher, unregelmäßiger Dunstballen
        c = makeCanvas(160, 160);
        x = c.getContext("2d");
        for (let i = 0; i < 7; i++) {
          const ox = 80 + (hash(i, 4) - 0.5) * 60, oy = 80 + (hash(4, i) - 0.5) * 50, rr = 30 + 26 * hash(i, 7);
          const g = x.createRadialGradient(ox, oy, 0, ox, oy, rr);
          g.addColorStop(0, "rgba(255,255,255,0.4)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          x.fillStyle = g;
          x.fillRect(0, 0, 160, 160);
        }
        break;
      }
      case "cone": {
        // weicher Lichtkegel, Spitze oben in der Mitte, nach unten breiter und blasser
        c = makeCanvas(256, 512);
        x = c.getContext("2d");
        for (const [wd, a] of [[0.5, 0.05], [0.32, 0.07], [0.18, 0.1], [0.07, 0.16]]) {
          const g = x.createLinearGradient(0, 0, 0, 512);
          g.addColorStop(0, `rgba(255,255,255,${a * 3})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          x.fillStyle = g;
          x.beginPath();
          x.moveTo(128, 0);
          x.lineTo(128 + 128 * wd * 2, 512);
          x.lineTo(128 - 128 * wd * 2, 512);
          x.closePath();
          x.fill();
        }
        break;
      }
      case "crack": {
        // feiner Haarriss im Glas: dünne Linien, die nach außen verlöschen (wird in der Bühnenfarbe eingefärbt)
        const S = 300, r0 = S / 2;
        c = makeCanvas(S, S);
        x = c.getContext("2d");
        x.lineCap = "round";
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hash(i, 3) * 0.6, len = r0 * (0.5 + 0.45 * hash(3, i));
          let px0 = r0, py0 = r0;
          for (let k = 1; k <= 5; k++) {
            const aa = a + (hash(i * 5 + k, 3) - 0.5) * 0.4, rr = (len * k) / 5;
            const nx = r0 + Math.cos(aa) * rr, ny = r0 + Math.sin(aa) * rr;
            x.strokeStyle = `rgba(255,255,255,${0.75 * (1 - k / 6)})`;
            x.lineWidth = 1.1 - k * 0.12;
            x.beginPath();
            x.moveTo(px0, py0);
            x.lineTo(nx, ny);
            x.stroke();
            px0 = nx;
            py0 = ny;
          }
        }
        break;
      }
      default:
        c = makeCanvas(2, 2);
    }
    return (SPR[name] = c);
  }
  // eingefärbte Kopie (Farbe auf 16er-Stufen gerundet, höchstens 40 im Speicher) – nur beim Start eines Effekts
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
      let at = lineStart + (lineEnd - lineStart) * 0.35;
      if (h.at >= 0 && wt?.length) {
        let pos = 0;
        for (const w of wt) {
          const st = text.indexOf(w.text, pos);
          pos = st + w.text.length;
          if (h.at < pos) {
            at = w.a + (w.b - w.a) * clamp((h.at - st) / Math.max(1, w.text.length), 0, 1);
            break;
          }
        }
      }
      // n-tes Vorkommen dieses Worts in der Zeile (für die Bewegung des richtigen Wort-Elements)
      let k = 0;
      for (let q = 0; q < j; q++) if (hs[q].raw.toLowerCase() === h.raw.toLowerCase()) k++;
      queue.push({ at, c: h.c, raw: h.raw, k, lineEl, done: 0, int: h.k || 0 });
    }
  }

  /* ---- jedes Bild: fällige Wörter auslösen. party: Licht (sonst nur die Bewegung im Liedtext) */
  function tick(pos, now, party) {
    for (let i = queue.length - 1; i >= 0; i--) {
      const q = queue[i];
      // zurückgespult, weit voraus oder mitten in die Zeile gesprungen (Wort schon vorbei): verwerfen
      if (pos > q.at + 400 || pos < q.at - 20000) {
        queue.splice(i, 1);
        continue;
      }
      if (pos >= q.at) {
        if (party && last) spawn(q, now + (q.at - pos), now);
        wordMove(q);
        queue.splice(i, 1);
      }
    }
  }

  // das gesungene Wort im verspielten Liedtext: Klasse is-adx-<art> für die Dauer der Bewegung
  function wordMove(q) {
    const ln = q.lineEl;
    if (!WORD[q.c] || !ln?.isConnected || !ln.closest(".m-im-lyrics.is-playful")) return;
    const want = q.raw.toLowerCase();
    let k = q.k, hit = null;
    for (const w of ln.querySelectorAll(".m-w")) {
      if (w.closest(".m-im-tr, .m-im-rom")) continue;
      // (aufgelöste Zensur: das Original steht in data-adxo – adultuncensor.js)
      if ((w.dataset.adxo || w.textContent).toLowerCase().includes(want) && k-- === 0) {
        hit = w;
        break;
      }
    }
    if (!hit) return;
    const cls = "is-adx-" + WORD[q.c];
    hit.classList.add("is-adx", cls);
    setTimeout(() => hit.classList.remove("is-adx", cls), 1600);
  }

  /* ---- Licht starten */
  // Lage der aktiven Zeile im Canvas (einmal je Start gelesen, nie im Bild)
  function measure(q) {
    const st = last, H = st.h;
    let top = H * 0.5, bot = H * 0.62;
    try {
      const r = q.lineEl?.isConnected ? q.lineEl.getBoundingClientRect() : null, cr = cv?.getBoundingClientRect();
      if (r && cr?.height) {
        const k = H / cr.height;
        top = (r.top - cr.top) * k;
        bot = (r.bottom - cr.top) * k;
      }
    } catch {}
    keep.cx = st.cx;
    keep.cy = st.cy;
    keep.R = st.R;
    keep.lt = top;
    keep.lb = bot;
    keep.ct = H * 0.82;
  }
  // freier Punkt neben dem Cover (die breitere Seite), auf Höhe des Covers, nicht in der Zeile
  function freeSpot(f, W, H) {
    const left = keep.cx - keep.R * 1.15, right = W - (keep.cx + keep.R * 1.15);
    const onLeft = left > right || (left === right && f.seed < 0.5);
    f.side = onLeft ? -1 : 1;
    f.x = onLeft ? Math.max(left, 0) * 0.5 : W - Math.max(right, 0) * 0.5;
    let y = keep.cy;
    if (y > keep.lt - H * 0.06 && y < keep.lb + H * 0.06) y = keep.lt - H * 0.1;
    f.y = clamp(y, H * 0.2, H * 0.75);
  }
  function getFx() {
    for (const f of fxs) if (!f.on) return f;
    let o = fxs[0];
    for (const f of fxs) if (f.t0 < o.t0) o = f;
    return o;
  }
  function spawn(q, hitAt, now) {
    const c = q.c;
    if (!DUR[c]) return;
    pools();
    const st = last, W = st.w, H = st.h;
    // derselbe Schütze schießt weiter (mehrere Schüsse in Folge = Schnellfeuer)
    if (c === "gun" || c === "rapid") {
      for (const f of fxs) {
        if (f.on && (f.c === "gun" || f.c === "rapid") && now < f.end - 300 && f.n < f.shots.length) {
          addShots(f, c === "rapid" ? 5 : q.int > 0.6 ? 2 : 1, hitAt);
          return;
        }
      }
    }
    // gleiche Art nicht öfter als alle 1,2 s (Waffen ausgenommen)
    if (c !== "gun" && c !== "rapid" && now - (lastAt.get(c) || -1e9) < 1200) return;
    lastAt.set(c, now);
    measure(q);
    // ein starkes Bild zugleich: das laufende klingt rasch aus
    if (STRONG.has(c)) for (const o of fxs) if (o.on && STRONG.has(o.c)) o.end = Math.min(o.end, now + 150);
    const f = getFx(), pal = st.pal || [[255, 80, 160], [120, 140, 255], [255, 200, 120]];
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
    f.k = clamp(q.int || 0, 0, 1);
    f.col = pal[0];
    f.s = Math.min(W, H);
    f.W = W;
    f.H = H;
    f.end = hitAt + DUR[c] * 1000;
    freeSpot(f, W, H);
    // eingefärbte Bilder jetzt wählen (im Bild keine Suche, keine Texte)
    const P = (k) => pal[k % pal.length];
    switch (c) {
      case "gun": case "rapid":
        // Licht von einem Rand (gegenüber dem freien Ziel), Spuren quer hinüber
        f.side = f.seed < 0.5 ? -1 : 1;
        f.y = clamp(keep.lt > H * 0.45 ? keep.lt - H * 0.16 : keep.lb + H * 0.12, H * 0.18, H * 0.78);
        f.g1 = tinted("glow", WARM);
        f.g2 = tinted("glow", mix(P(0), WARM, 0.35));
        f.w1 = tinted(f.side < 0 ? "edgeL" : "edgeR", mix(P(0), WARM, 0.5));
        // dichte Stelle (Stärke): längere Salve bzw. ein Doppelschuss – jeder helle Moment bleibt im Blitz-Budget
        addShots(f, c === "rapid" ? (f.still ? 3 : 6 + Math.round(f.k * 4)) : f.k > 0.6 && !f.still ? 2 : 1, hitAt);
        break;
      case "fire":
        f.w1 = tinted("edge", mix(P(0), FLAME, 0.75));
        f.w2 = tinted("edgeB", FLAME);
        break;
      case "car": {
        // Scheinwerfer: von einer Seite unten, schwenken über die Fläche (Paar mit kleinem Abstand)
        f.side = f.seed < 0.5 ? -1 : 1;
        f.cone = tinted("cone", HEAD);
        f.cone2 = tinted("cone", mix(HEAD, P(0), 0.25));
        break;
      }
      case "ice": {
        // zwei bis drei feine Strahlen schräg durch die freien Seiten (Lage fest je Effekt, in shots abgelegt)
        f.w1 = tinted("glow", ICE);
        const nb = f.k > 0.5 ? 3 : 2;
        f.n = nb;
        for (let b = 0; b < nb; b++) {
          const x0 = sideX(f, hash(b, f.seed)), y0 = H * (0.08 + 0.2 * hash(f.seed, b)), dx = (b % 2 ? -1 : 1) * W * (0.14 + 0.1 * hash(b + 4, f.seed));
          f.shots[b * 4] = x0;
          f.shots[b * 4 + 1] = y0;
          f.shots[b * 4 + 2] = x0 + dx;
          f.shots[b * 4 + 3] = y0 + H * (0.5 + 0.2 * hash(f.seed, b + 7));
        }
        break;
      }
      case "heart":
        f.w1 = tinted("edge", HEART);
        break;
      case "lean":
        f.w1 = tinted("edge", mix(P(0), PURPLE, 0.75));
        break;
      case "boom":
        f.g1 = tinted("glow", mix(P(0), AMBER, 0.6));
        f.w1 = tinted("edge", mix(P(0), AMBER, 0.5));
        f.g2 = tinted("smoke", mix(P(0), [120, 110, 105], 0.75));
        break;
      case "police":
        f.w1 = tinted("edgeL", RED);
        f.w2 = tinted("edgeR", BLUE);
        f.cone = tinted("cone", RED);
        f.cone2 = tinted("cone", BLUE);
        break;
      case "sex": case "kiss":
        f.w1 = tinted("edge", c === "sex" ? MAGENTA : mix(MAGENTA, [255, 140, 190], 0.5));
        f.w2 = tinted("edge", c === "sex" ? [150, 0, 30] : mix(P(0), [255, 120, 170], 0.5));
        break;
      case "money": case "drink":
        f.w1 = tinted("edge", c === "money" ? GOLD : AMBER);
        break;
      case "smoke":
        f.w1 = tinted("edge", mix(P(0), [180, 180, 190], 0.5));
        break;
      case "death": case "devil":
        f.w1 = tinted("edge", [0, 0, 0]);
        f.w2 = tinted("edge", [200, 10, 20]);
        break;
      case "knife":
        f.g1 = tinted("glow", mix(P(0), [255, 255, 255], 0.5));
        break;
      case "fight":
        f.g1 = tinted("glow", mix(P(0), WARM, 0.4));
        break;
      case "curse":
        // heiß: rot-weißer Kern statt der Bühnenfarbe
        f.g1 = tinted("glow", mix(RED, WARM, 0.35));
        break;
    }
    seedParticles(f, st);
    live = true;
    if (host?.()) host().dataset.adx = c;
  }
  function addShots(f, n, at) {
    const gap = f.c === "rapid" ? 110 : 0;
    for (let i = 0; i < n && f.n < f.shots.length; i++) {
      // ein Schuss nicht vor dem vorigen (mindestens 100 ms Abstand)
      const t = Math.max(at + i * gap, f.n ? f.shots[f.n - 1] + 100 : 0);
      f.shots[f.n++] = t;
      f.end = Math.max(f.end, t + 800);
    }
  }
  function particle(kind, x, y, vx, vy, max, size, alpha, spr) {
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
      palpha[i] = alpha;
      pspr[i] = spr;
      return;
    }
  }
  // Teilchen der Lichtbilder – nur in den freien Seiten (neben dem Cover), nie über Zeile oder Cover
  function sideX(f, k) {
    const W = f.W, l = Math.max(0, keep.cx - keep.R * 1.2), r = Math.max(0, W - keep.cx - keep.R * 1.2);
    return k < 0.5 ? (k / 0.5) * l : W - ((k - 0.5) / 0.5) * r;
  }
  function seedParticles(f, st) {
    const H = f.H, S = st.dpr || 1, k = f.lite ? 0.5 : 1, R = Math.random;
    // Stärke: einzelne Erwähnung etwas weniger, dichte Stelle mehr Teilchen
    const n = (x) => Math.max(1, Math.round(x * k * (f.still ? 0.6 : 1) * (0.75 + 0.5 * f.k)));
    switch (f.c) {
      case "fire": {
        // Glut steigt aus dem unteren Rand der freien Seiten, schwankt und verlischt
        const em = tinted("glow", FLAME), hot = tinted("glow", mix(FLAME, WARM, 0.5));
        for (let i = 0; i < n(26); i++) particle(8, sideX(f, R()), H * (0.92 + 0.12 * R()), (R() - 0.5) * 18 * S, -(40 + R() * 70) * S, 2.2 + R() * 1.6, (1.6 + R() * 2.6) * S, 0.85, i % 3 ? em : hot);
        break;
      }
      case "car": {
        // ein wenig Reifenrauch am unteren Rand, auf der Seite, von der die Scheinwerfer kommen
        const sm = tinted("smoke", mix(f.col, [190, 190, 196], 0.7)), W = f.W;
        for (let i = 0; i < n(7); i++) {
          const x = f.side < 0 ? W * (0.02 + 0.3 * R()) : W * (0.68 + 0.3 * R());
          particle(3, x, H * (0.98 + 0.04 * R()), -f.side * (20 + R() * 40) * S, -(6 + R() * 14) * S, 2.2 + R(), f.s * (0.07 + R() * 0.05), 0.2, sm);
        }
        break;
      }
      case "ice": {
        // gebrochene Glanzpunkte entlang der Strahlen: je Punkt drei leicht versetzte Farben (Kalt, Weiß, Rosé)
        const cols = [tinted("glow", [120, 200, 255]), tinted("glow", [255, 255, 255]), tinted("glow", [255, 170, 235])];
        for (let i = 0; i < n(9); i++) {
          const b = i % f.n, p = R(), x = f.shots[b * 4] + (f.shots[b * 4 + 2] - f.shots[b * 4]) * p, y = f.shots[b * 4 + 1] + (f.shots[b * 4 + 3] - f.shots[b * 4 + 1]) * p;
          const sz = (3 + R() * 4) * S, life = 1.2 + R() * 1.2, off = 1.6 * S;
          for (let c = 0; c < 3; c++) particle(7, x + (c - 1) * off, y, 0, 0, life, sz * (c === 1 ? 1 : 0.8), c === 1 ? 0.9 : 0.45, cols[c]);
        }
        break;
      }
      case "lean": {
        const sm = tinted("smoke", mix(f.col, PURPLE, 0.7));
        for (let i = 0; i < n(12); i++) particle(3, sideX(f, R()), H * (0.8 + 0.3 * R()), (R() - 0.5) * 18 * S, -(12 + R() * 22) * S, 4 + R() * 1.5, f.s * (0.14 + R() * 0.1), 0.26, sm);
        break;
      }
      case "boom": {
        // Dunst wird weggedrückt, Glut steigt
        for (let i = 0; i < n(10); i++) {
          const a = R() * TAU, v = (60 + R() * 140) * S;
          particle(3, f.x + Math.cos(a) * f.s * 0.05, f.y + Math.sin(a) * f.s * 0.05, Math.cos(a) * v, Math.sin(a) * v * 0.6, 2 + R(), f.s * (0.08 + R() * 0.06), 0.22, f.g2);
        }
        const em = tinted("glow", AMBER);
        for (let i = 0; i < n(26); i++) {
          const a = R() * TAU, v = (80 + R() * 260) * S;
          particle(6, f.x, f.y, Math.cos(a) * v, Math.sin(a) * v - 60 * S, 1.2 + R() * 1.2, (3 + R() * 4) * S, 0.9, em);
        }
        break;
      }
      case "sex": case "kiss": {
        const cols = f.c === "sex" ? [MAGENTA, [200, 20, 60], mix(f.col, MAGENTA, 0.5)] : [[255, 120, 170], [255, 170, 200], mix(f.col, [255, 140, 190], 0.5)];
        for (let i = 0; i < n(f.c === "sex" ? 12 : 8); i++) {
          particle(9, sideX(f, R()), H * (0.25 + R() * 0.6), (R() - 0.5) * 14 * S, -(8 + R() * 18) * S, 2.4 + R() * 1.2, f.s * (f.c === "sex" ? 0.04 + R() * 0.05 : 0.02 + R() * 0.03), f.c === "sex" ? 0.4 : 0.32, tinted("glow", cols[i % 3]));
        }
        break;
      }
      case "money": case "drink": {
        const col = f.c === "money" ? GOLD : AMBER, gl = tinted("glow", col), dust = tinted("glow", mix(col, [255, 255, 255], 0.3));
        for (let i = 0; i < n(14); i++) particle(7, sideX(f, R()), H * (0.15 + R() * 0.65), (R() - 0.5) * 10 * S, (f.c === "money" ? 10 : -14) * S, 1.6 + R() * 1.6, (5 + R() * 6) * S, 0.85, gl);
        for (let i = 0; i < n(22); i++) particle(9, sideX(f, R()), f.c === "money" ? -H * R() * 0.2 : H * (0.6 + R() * 0.4), (R() - 0.5) * 16 * S, (f.c === "money" ? 30 + R() * 40 : -(30 + R() * 40)) * S, 3 + R(), (2 + R() * 3) * S, 0.55, dust);
        break;
      }
      case "smoke": {
        const sm = tinted("smoke", mix(f.col, [170, 170, 180], 0.55));
        for (let i = 0; i < n(14); i++) particle(3, sideX(f, R()), H * (0.85 + 0.25 * R()), (R() - 0.5) * 30 * S, -(25 + R() * 40) * S, 3.4 + R() * 1.2, f.s * (0.14 + R() * 0.1), 0.32, sm);
        break;
      }
      case "death": case "devil": {
        const em = tinted("glow", [255, 90, 30]);
        for (let i = 0; i < n(28); i++) particle(8, sideX(f, R()), -H * R() * 0.3, (R() - 0.5) * 20 * S, (50 + R() * 70) * S, 2.4 + R() * 1.4, (2 + R() * 3) * S, 0.9, em);
        break;
      }
    }
  }
  function kick(amp, now) {
    if (still) return;
    shakes[(shakeN % 4) * 2] = now;
    shakes[(shakeN % 4) * 2 + 1] = amp;
    shakeN++;
  }
  // Kamera-Stoß in CSS-Pixeln (immersive.js legt ihn auf den Wackel-Wert der Party): höchstens 6 px, weich abklingend
  function shake(now) {
    if (!live || still) return 0;
    let a = 0;
    for (let i = 0; i < 4; i++) {
      const d = (now - shakes[i * 2]) / 1000;
      if (d >= 0 && d < 0.5) a = Math.max(a, shakes[i * 2 + 1] * Math.exp(-d * 9));
    }
    return Math.min(6, a);
  }

  /* ---- zeichnen (nur Party) */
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
    still = !!calm;
    if (!live || !fxs) return;
    const S = st.dpr;
    let alive = 0;
    ctx.save();
    // Rand-Licht (Farbwechsel über die Fläche): ohne Aussparung, die Mitte des Bilds ist ohnehin frei – eine harte
    // Aussparungs-Kante wäre sonst als Kasten um die Zeile zu sehen
    ctx.globalCompositeOperation = "lighter";
    for (const f of fxs) if (f.on && now <= f.end + 300) drawWash(ctx, f, st, now);
    // das Cover aussparen (sein Kreis hat ohnehin einen leuchtenden Rand); Zeile und Bedienleiste meiden die Effekte
    // selbst (Teilchen nur an den Seiten, Licht vom Rand) – eine harte Aussparungs-Kante wäre dort als Kasten zu sehen
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(st.cx + st.R * 1.04, st.cy);
    ctx.arc(st.cx, st.cy, st.R * 1.04, 0, TAU);
    ctx.clip("evenodd");
    if (now - crackAt < 1400) {
      alive++;
      const a = 1 - (now - crackAt) / 1400;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = a * a * 0.8;
      ctx.drawImage(crackSpr, crackX - crackR, crackY - crackR, crackR * 2, crackR * 2);
    }
    for (const f of fxs) {
      if (!f.on) continue;
      if (now > f.end + 300) {
        f.on = false;
        continue;
      }
      alive++;
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
      drawFx(ctx, f, st, now, S);
    }
    // Teilchen
    for (let i = 0; i < P_N; i++) {
      if (plife[i] >= pmax[i]) continue;
      alive++;
      plife[i] += st.dt;
      stepParticle(ctx, i, st.dt);
    }
    ctx.restore();
    // alles verklungen: ab jetzt nichts mehr zeichnen, bis das nächste Wort kommt
    if (!alive) {
      live = false;
      if (host?.()) delete host().dataset.adx;
    }
  }

  function stepParticle(ctx, i, dt) {
    const k = pkind[i], q = plife[i] / pmax[i];
    // weich ein- und ausblenden
    const a = palpha[i] * smooth(clamp(q / 0.15, 0, 1)) * smooth(clamp((1 - q) / 0.35, 0, 1));
    if (k === 3) (pvx[i] *= 1 - 1.2 * dt), (pvy[i] *= 1 - 0.6 * dt);
    if (k === 6) (pvx[i] *= 1 - 2.2 * dt), (pvy[i] = pvy[i] * (1 - 2.2 * dt) - 40 * dt);
    px[i] += pvx[i] * dt;
    py[i] += pvy[i] * dt;
    const x = px[i], y = py[i], s = psz[i], spr = pspr[i];
    if (!spr) return;
    ctx.globalCompositeOperation = k === 3 ? "source-over" : "lighter";
    switch (k) {
      case 3: {
        // Dunst: wächst langsam, im Bühnenlicht
        const g = s * (1 + q * 0.8);
        ctx.globalAlpha = a;
        ctx.drawImage(spr, x - g, y - g, g * 2, g * 2);
        break;
      }
      case 6: case 8: {
        // Glut: flackert leicht, schwankt
        const fl = 0.75 + 0.25 * Math.sin(plife[i] * 19 + i);
        ctx.globalAlpha = a * fl;
        const sx = k === 8 ? Math.sin(plife[i] * 2 + i) * 6 : 0;
        ctx.drawImage(spr, x + sx - s * 2, y - s * 2, s * 4, s * 4);
        break;
      }
      case 7: {
        // Funkeln: kurz aufblühend, ein feiner Kreuzschein
        const tw = Math.max(0, Math.sin(q * Math.PI * 2 + i)) * a;
        ctx.globalAlpha = tw;
        ctx.drawImage(spr, x - s * 1.5, y - s * 1.5, s * 3, s * 3);
        ctx.globalAlpha = tw * 0.6;
        ctx.drawImage(spr, x - s * 4, y - s * 0.18, s * 8, s * 0.36);
        ctx.drawImage(spr, x - s * 0.18, y - s * 4, s * 0.36, s * 8);
        break;
      }
      case 9: {
        // weicher Lichtpunkt (Bokeh)
        ctx.globalAlpha = a;
        ctx.drawImage(spr, x - s, y - s, s * 2, s * 2);
        break;
      }
    }
  }

  // heller Moment über der Fläche – nur mit Freigabe (Budget), nie mit „Keine Blitze“ oder „Ruhig“
  const mayFlash = (st) => !st.noFlash && !st.calm && !!st.takeFlash?.();
  // Rand-Licht über die ganze Fläche
  const wash = (ctx, spr, a, W, H) => {
    if (a <= 0.002 || !spr) return;
    ctx.globalAlpha = a;
    ctx.drawImage(spr, 0, 0, W, H);
  };

  // weich hinein (0,25 s) und hinaus (0,6 s)
  const envOf = (f, t) => smooth(clamp((t + 0.05) / 0.3, 0, 1)) * smooth(clamp(((f.end - f.hit) / 1000 - t) / 0.6, 0, 1));
  function drawWash(ctx, f, st, now) {
    const t = (now - f.hit) / 1000, W = st.w, H = st.h, env = envOf(f, t);
    ctx.globalCompositeOperation = "lighter";
    switch (f.c) {
      case "gun": case "rapid": {
        // Licht des Mündungsfeuers auf dem Dunst der Seite, ein Hauch über der ganzen Fläche bei Freigabe
        for (let i = 0; i < f.n; i++) {
          const d = (now - f.shots[i]) / 1000;
          if (d < 0 || d > 0.7) continue;
          const hard = f.hard & (1 << i), side = f.c === "rapid" && i % 2 ? -f.side : f.side, bloom = Math.exp(-d * (hard ? 9 : 12));
          if (side === f.side) wash(ctx, f.w1, bloom * (hard ? 0.55 : 0.25), W, H);
          if (hard && d < 0.07) {
            ctx.globalAlpha = 0.08 * (1 - d / 0.07);
            ctx.fillStyle = "#fff6e6";
            ctx.fillRect(0, 0, W, H);
          }
        }
        return;
      }
      case "boom":
        if (t < 0) return;
        if (f.hard && t < 0.16) wash(ctx, f.w1, 0.55 * (1 - t / 0.16), W, H);
        wash(ctx, f.w1, 0.22 * env * Math.exp(-t * 1.2), W, H);
        return;
      case "police": {
        // Rot und Blau übernehmen das Licht: Ränder im langsamen Wechsel
        const ph = Math.sin(t * Math.PI * 1.3), soft = st.noFlash || f.still ? 0.6 : 1;
        wash(ctx, f.w1, env * soft * (0.3 + 0.22 * ph), W, H);
        wash(ctx, f.w2, env * soft * (0.3 - 0.22 * ph), W, H);
        return;
      }
      case "sex": case "kiss": {
        // tiefes Rot/Magenta, langsamer Puls im Dunst
        const pulse = 0.5 + 0.5 * Math.sin(t * TAU * (f.c === "sex" ? 0.45 : 0.6));
        wash(ctx, f.w1, env * (f.c === "sex" ? 0.34 + 0.16 * pulse : 0.2 + 0.08 * pulse), W, H);
        wash(ctx, f.w2, env * (f.c === "sex" ? 0.22 : 0.12) * (1 - pulse * 0.5), W, H);
        return;
      }
      case "money": case "drink":
        wash(ctx, f.w1, env * (f.c === "money" ? 0.26 : 0.2), W, H);
        return;
      case "smoke":
        wash(ctx, f.w1, env * 0.12, W, H);
        return;
      case "fire": {
        // warmes Flackern im Dunst (zwei langsame Wellen, ruhig: stehend), Schein vom unteren Rand
        const fl = f.still ? 0.8 : 0.72 + 0.16 * Math.sin(t * 11 + f.seed * 9) + 0.12 * Math.sin(t * 6.3 + 1.7);
        wash(ctx, f.w1, env * (0.12 + 0.08 * f.k) * fl, W, H);
        wash(ctx, f.w2, env * (0.2 + 0.12 * f.k) * fl, W, H);
        return;
      }
      case "heart": {
        // tiefroter Rand im Herzschlag; ruhig oder weniger Bewegung: ein stehender, leiser Rand
        const b = f.still ? 0.45 : beat(Math.max(0, t));
        wash(ctx, f.w1, env * (0.08 + (0.16 + 0.08 * f.k) * b), W, H);
        return;
      }
      case "lean": {
        const br = f.still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.4);
        wash(ctx, f.w1, env * (0.12 + 0.06 * br), W, H);
        return;
      }
      case "death": case "devil":
        // Ränder werden dunkel, darin ein tiefes Rot
        ctx.globalCompositeOperation = "source-over";
        wash(ctx, f.w1, env * 0.55, W, H);
        ctx.globalCompositeOperation = "lighter";
        wash(ctx, f.w2, env * (0.22 + 0.06 * Math.sin(t * 3)), W, H);
        return;
    }
  }

  function drawFx(ctx, f, st, now, S) {
    const t = (now - f.hit) / 1000, H = st.h, env = envOf(f, t);
    switch (f.c) {
      case "gun": case "rapid": return drawShots(ctx, f, st, now, S);
      case "boom": {
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          f.hard = mayFlash(st) ? 1 : 0;
          kick(6, now);
        }
        // Lichtring als Druckwelle und ein weicher Kern (das warme Aufhellen zeichnet drawWash)
        const core = Math.exp(-t * (f.hard ? 4 : 6)), r0 = f.s * (f.still ? 0.12 : 0.2) * (0.6 + 0.6 * easeOut(clamp(t / 0.4, 0, 1)));
        ctx.globalAlpha = core * (f.hard ? 0.9 : 0.5);
        ctx.drawImage(f.g1, f.x - r0, f.y - r0, r0 * 2, r0 * 2);
        const q = clamp(t / 1.1, 0, 1), rr = (f.s * 0.08 + f.s * 1.2 * easeOut(q)) * (0.85 + 0.3 * f.k);
        for (const [lw, al] of [[18, 0.07], [7, 0.16], [1.6, 0.55]]) {
          ctx.globalAlpha = al * (1 - q) * (1 - q);
          ctx.strokeStyle = `rgb(${f.col[0] | 0},${f.col[1] | 0},${f.col[2] | 0})`;
          ctx.lineWidth = lw * S;
          ctx.beginPath();
          ctx.arc(f.x, f.y, rr, 0, TAU);
          ctx.stroke();
        }
        return;
      }
      case "knife": {
        // ein heller Schnitt aus Licht schräg durch die freie Seite
        if (t < 0) return;
        const L = f.s * 0.32, x0 = f.x - L * 0.5, y0 = f.y - L * 0.22, x1 = f.x + L * 0.5, y1 = f.y + L * 0.22;
        const p = easeOut(clamp(t / 0.12, 0, 1)), fade = clamp(1 - (t - 0.12) / 0.6, 0, 1);
        if (!(f.fired & 1)) {
          f.fired |= 1;
          kick(3, now);
        }
        const hx = x0 + (x1 - x0) * p, hy = y0 + (y1 - y0) * p;
        ctx.lineCap = "round";
        for (const [lw, al] of [[14, 0.08], [5, 0.22], [1.4, 0.95]]) {
          ctx.globalAlpha = al * fade;
          ctx.strokeStyle = lw < 2 ? "#fff" : `rgb(${f.col[0] | 0},${f.col[1] | 0},${f.col[2] | 0})`;
          ctx.lineWidth = lw * S;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(hx, hy);
          ctx.stroke();
        }
        const r = f.s * 0.05;
        ctx.globalAlpha = fade * (p < 1 ? 0.9 : 0.4);
        ctx.drawImage(f.g1, hx - r, hy - r, r * 2, r * 2);
        return;
      }
      case "fight": case "curse": {
        // Aufprall (Kampf) bzw. Fluch: ein kurzer Lichtpuls mit feinem Ring, kleiner Kamera-Stoß
        if (t < 0) return;
        if (!(f.fired & 1)) {
          f.fired |= 1;
          kick(f.c === "curse" ? 3 : 4, now);
        }
        const q = clamp(t / 0.5, 0, 1), r = f.s * (0.06 + 0.16 * easeOut(q));
        ctx.globalAlpha = (1 - q) * 0.7;
        ctx.drawImage(f.g1, f.x - r * 1.6, f.y - r * 1.6, r * 3.2, r * 3.2);
        ctx.globalAlpha = (1 - q) * 0.5;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.4 * S;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, TAU);
        ctx.stroke();
        return;
      }
      case "police": {
        // zwei weiche Kegel schwenken von unten (die Ränder färbt drawWash)
        const soft = st.noFlash || f.still ? 0.6 : 1, W = st.w;
        const cw = H * 0.55, ch = H * 1.1;
        for (let k = 0; k < 2; k++) {
          const ox = k ? W * 0.94 : W * 0.06, an = (k ? -1 : 1) * (0.35 + 0.3 * Math.sin(t * 1.6 + k * 1.7)) + Math.PI;
          ctx.globalAlpha = env * soft * 0.4;
          ctx.setTransform(Math.cos(an), Math.sin(an), -Math.sin(an), Math.cos(an), ox, H * 1.02);
          ctx.drawImage(k ? f.cone2 : f.cone, -cw / 2, 0, cw, ch);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        return;
      }
      case "car": {
        // zwei Scheinwerfer von unten an einer Seite, schwenken einmal über die Fläche (ruhig: stehen fast)
        if (t < -0.05) return;
        const W = st.w, dir = f.side < 0 ? 1 : -1, ox = f.side < 0 ? -W * 0.04 : W * 1.04;
        const sw = smooth(clamp(t / ((f.end - f.hit) / 1000), 0, 1)), amp = f.still ? 0.12 : 0.55;
        const cw = H * 0.42, ch = W * (0.85 + 0.2 * f.k);
        for (let k = 0; k < 2; k++) {
          // Winkel: −π/2 zeigt nach rechts; der Kegel hebt sich beim Schwenk vom Boden in den Dunst
          const an = dir > 0 ? -Math.PI / 2 - 0.12 - amp * sw + k * 0.06 : Math.PI / 2 + 0.12 + amp * sw - k * 0.06;
          ctx.globalAlpha = env * (0.26 + 0.1 * f.k) * (k ? 0.8 : 1);
          ctx.setTransform(Math.cos(an), Math.sin(an), -Math.sin(an), Math.cos(an), ox, H * (0.86 + k * 0.05));
          ctx.drawImage(k ? f.cone2 : f.cone, -cw / 2, 0, cw, ch);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
        }
        return;
      }
      case "ice": {
        // feine kalte Strahlen (die Glanzpunkte darauf sind Teilchen)
        ctx.lineCap = "round";
        for (let b = 0; b < f.n; b++) {
          const x0 = f.shots[b * 4], y0 = f.shots[b * 4 + 1], x1 = f.shots[b * 4 + 2], y1 = f.shots[b * 4 + 3];
          for (const [lw, al] of [[6, 0.05], [1.2, 0.22]]) {
            ctx.globalAlpha = env * al;
            ctx.strokeStyle = "rgb(200,232,255)";
            ctx.lineWidth = lw * S;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
          }
        }
        return;
      }
      // (Sex, Kuss, Geld, Trinken, Rauch, Tod, Feuer, Herz, Lean: nur Rand-Licht – drawWash – und Teilchen)
    }
  }

  // Schüsse: Mündungslicht vom Rand, Leuchtspuren durch den Dunst, Licht auf Dunst und Menge, Haarriss am Ziel
  function drawShots(ctx, f, st, now, S) {
    const W = st.w, H = st.h;
    for (let i = 0; i < f.n; i++) {
      const d = (now - f.shots[i]) / 1000;
      if (d < 0 || d > 0.7) continue;
      // Salve: abwechselnd von beiden Seiten
      const side = f.c === "rapid" && i % 2 ? -f.side : f.side;
      const ex = side < 0 ? 0 : W, ey = f.y + (hash(i, f.seed) - 0.5) * H * 0.12;
      const tx = side < 0 ? W * (0.72 + 0.22 * hash(f.seed, i)) : W * (0.06 + 0.22 * hash(f.seed, i)), ty = ey + (hash(i + 3, f.seed) - 0.5) * H * 0.2;
      if (!(f.fired & (1 << i))) {
        f.fired |= 1 << i;
        if (mayFlash(st)) f.hard |= 1 << i;
        kick(f.c === "rapid" ? 3 : 5, now);
        // Haarriss: höchstens einer zugleich, nur beim ersten Schuss
        if (i === 0 && now - crackAt > 1400 && !f.lite) {
          crackAt = now;
          crackX = tx;
          crackY = ty;
          crackR = f.s * 0.09;
          crackSpr = tinted("crack", mix(f.col, [255, 255, 255], 0.55));
        }
      }
      const hard = f.hard & (1 << i);
      // Mündungslicht am Rand: heißer Kern, kurzes Aufblühen; Licht auf den Dunst dieser Seite
      const bloom = Math.exp(-d * (hard ? 9 : 12));
      const r = f.s * (hard ? 0.5 : 0.3) * (0.7 + 0.5 * (1 - bloom));
      ctx.globalAlpha = bloom * (hard ? 1 : 0.45);
      ctx.drawImage(f.g1, ex - r, ey - r, r * 2, r * 2);
      ctx.globalAlpha = bloom * (hard ? 0.7 : 0.3);
      ctx.drawImage(f.g2, ex - r * 2, ey - r * 1.2, r * 4, r * 2.4);
      // Leuchtspur: der Kopf fliegt in 0,12 s hinüber, die Spur verglimmt
      const p = easeOut(clamp(d / 0.12, 0, 1)), tail = clamp((d - 0.05) / 0.25, 0, 1);
      const hx = ex + (tx - ex) * p, hy = ey + (ty - ey) * p, sx = ex + (tx - ex) * tail * p, sy = ey + (ty - ey) * tail * p;
      const fade = clamp(1 - (d - 0.12) / 0.5, 0, 1);
      ctx.lineCap = "round";
      for (const [lw, al, white] of [[9, 0.07, false], [3.5, 0.2, false], [1.2, 0.95, true]]) {
        ctx.globalAlpha = al * fade;
        ctx.strokeStyle = white ? "#fff8ec" : `rgb(${f.col[0] | 0},${f.col[1] | 0},${f.col[2] | 0})`;
        ctx.lineWidth = lw * S;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
    }
  }

  // Bilder und Pools freigeben (Immersiv geschlossen); der Plan des Songs bleibt fürs Wiederöffnen
  function release() {
    queue.length = 0;
    live = false;
    crackAt = -1e9;
    if (fxs) for (const f of fxs) f.on = false;
    if (plife) plife.fill(1);
    if (pmax) pmax.fill(0);
    if (pspr) pspr.fill(null);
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
    // viele derbe Stellen im Song (adultctx.js) – für die Nachtstimmung
    get heavy() {
      return !!plan?.heavy;
    },
  };
}

export { createAdultFx, explicitTrack };
