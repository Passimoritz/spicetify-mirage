import { clamp } from "./num.js";
/* ---------------------------------------------------------------- Party in 3D-Tiefe: Kamera */
// Eine gedachte Kamera vor der Party-Bühne. venue.js zeichnet seine Ebenen (Himmel, Dekor fern/mitte/nah, Bühne,
// Strahlen, Nebel, jede Reihe der Menge, Vordergrund) je nach Tiefe verschoben, vergrößert und gekippt. Ohne Fenster
// und Canvas, darum prüfbar (tests/unit/roomcam.test.js).
// Ausgabe view = { x, y, z, r, fg, fly }: x = seitliche Fahrt (−1..1, die Kamera schwenkt dabei gegen, so bleibt die
// Bühne im Bild und Nahes zieht vorbei), y = Höhe (+ oben), z = näher (+) / weiter (−), r = Neigung (rad, eine
// Seitfahrt legt sie bis 1,5° in die Kurve, eine gekippte Einstellung bis 4°), fg = Vordergrund groß (über die
// Schulter der vordersten Reihe, 0..1), fly = Flug durch die Strahlen (0..1, für die Teilchen). In Ruhe ist alles 0.
// Die Musik führt wie ein Kameramann: je Abschnitt EINE Einstellung aus einer Bibliothek (SHOTS) – seitlich von links
// oder rechts, tief aus der Menge zum Rig hinauf, hoch und weit, über die Schulter, langsam heran auf den Hook, Bogen
// im Refrain, gekippt bei hartem Rock, Flug durch die Strahlen beim größten Drop, zum Schluss zurück. Gewählt nach
// Abschnitt, Energie und Genre-Familie (pickShot), nie zweimal dieselbe hintereinander; eine Fahrt dauert 5–8 s, weich
// an- und auslaufend, dann steht sie. Ein harter Wechsel (Aufbau → Drop) beginnt mit einem schnellen, aber weichen
// Reißschwenk (≤ 0,6 s). Wer zieht (Maus, Finger, Stift), fährt selbst; Rad = näher/weiter; Doppelklick = zurück;
// nach 6 s übernimmt wieder die Musik. Kamera-Art (Einstellung party3dCam): „auto“ wie beschrieben, „calm“ nur
// langsame, ruhige Fahrten, „off“ keine Fahrten der Musik. Ruhe/weniger Bewegung: wie „off“.

// weich an- und auslaufen (ohne Ruck: erste und zweite Ableitung an den Enden 0)
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const DEG = Math.PI / 180;
// Einstellungen: Ziel p = [x, y, z, r], via = Bogenpunkt (Fahrt auf einer Kurve), Dauer, fg = Vordergrund groß,
// fly = Flug durch die Strahlen, whip = Reißschwenk (kurz), calm = auch für die ruhige Kamera-Art
const SHOTS = {
  sideL: { p: [-1.05, 0.12, 0.1, 0], dur: 7, calm: 1 },
  sideR: { p: [1.05, 0.12, 0.1, 0], dur: 7, calm: 1 },
  lowHero: { p: [0.15, -0.8, 0.3, 0], dur: 6 },
  highWide: { p: [0, 0.95, -0.4, 0], dur: 8, calm: 1 },
  shoulder: { p: [-0.32, -0.45, 0.6, 0], dur: 6, fg: 1 },
  hookIn: { p: [0, 0.05, 0.85, 0], dur: 8, calm: 1 },
  pullBack: { p: [0, 0.55, -0.5, 0], dur: 8, calm: 1 },
  dutchL: { p: [-0.4, -0.25, 0.3, -3.6 * DEG], dur: 5 },
  dutchR: { p: [0.4, -0.25, 0.3, 3.6 * DEG], dur: 5 },
  orbit: { p: [0.85, 0.3, 0.15, 0], via: [-0.2, 0.75, 0.35, 0], dur: 8 },
  flyThrough: { p: [0.2, -0.15, 0.95, 0], via: [0, 0.85, 0.15, 0], dur: 5, fly: 1 },
  whipL: { p: [-0.9, 0.1, 0.12, 0], dur: 0.55, whip: 1 },
  whipR: { p: [0.9, 0.1, 0.12, 0], dur: 0.55, whip: 1 },
};
// Genre-Familien (Schlüssel aus genres.js/party.js): welche Einstellungen zu welcher Musik passen
const FAMILY = {
  techno: "techno hardtechno melodictechno techhouse house deephouse trance psytrance rave edm dnb hardstyle dubstep bass eurodance hyperpop futurebass breakbeat garage amapiano",
  hiphop: "hiphop rap trap drill boombap cloudrap phonk rnb grime",
  rock: "rock metal punk hardrock alternative emo postrock",
  ballad: "ballad acoustic soul jazz blues classical neoclassical chill ambient lofi gospel musical cinematic",
};
const FAM = {};
for (const [f, keys] of Object.entries(FAMILY)) for (const k of keys.split(" ")) FAM[k] = f;
const familyOf = (key) => FAM[key] || "";
// Einstellungen je Abschnitt; Familie und Energie schieben die Auswahl
function candidates(kind, fam, energy) {
  const big = energy > 0.75;
  switch (kind) {
    case "intro": return fam === "ballad" ? ["highWide", "sideL", "sideR"] : ["highWide", "sideL", "sideR", "orbit"];
    case "verse": return fam === "hiphop" ? ["lowHero", "shoulder", "sideL", "sideR"] : fam === "ballad" ? ["sideL", "sideR", "highWide"] : ["sideL", "sideR", "shoulder", "lowHero"];
    case "pre": return ["hookIn"];
    case "chorus": return fam === "rock" ? ["sideL", "sideR", "lowHero", "orbit"] : fam === "hiphop" ? ["lowHero", "shoulder", "orbit"] : fam === "ballad" ? ["highWide", "orbit", "hookIn"] : ["orbit", "highWide", "lowHero", "shoulder"];
    case "drop": return fam === "techno" && big ? ["flyThrough", "orbit", "lowHero", "dutchR"] : fam === "rock" ? ["dutchL", "dutchR", "sideL", "sideR"] : fam === "hiphop" ? ["lowHero", "shoulder", "dutchL"] : big ? ["flyThrough", "lowHero", "orbit"] : ["lowHero", "orbit", "sideL", "sideR"];
    case "break": return ["pullBack", "highWide"];
    case "bridge": return ["sideL", "sideR", "shoulder"];
    case "outro": return ["pullBack", "highWide"];
    default: return [];
  }
}
// Auswahl: passend zum Abschnitt, nie dieselbe wie zuletzt; „calm“ nur ruhige; rnd() ∈ [0,1)
function pickShot(kind, key, energy, last, rnd, mode = "auto") {
  let list = candidates(kind, familyOf(key), energy || 0);
  if (mode === "calm") {
    list = list.filter((s) => SHOTS[s].calm);
    if (!list.length && kind) list = ["sideL", "sideR", "highWide"];
  }
  // nie zweimal hintereinander (auch nicht die gespiegelte Schwester einer Seitfahrt/Kippung direkt wieder)
  const twin = (s) => s.replace(/L$/, "#").replace(/R$/, "#");
  const fresh = list.filter((s) => s !== last && !(twin(s) === twin(last || "") && twin(s).endsWith("#") && list.length > 2));
  const pool = fresh.length ? fresh : list.filter((s) => s !== last);
  if (!pool.length) return "";
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))];
}
// harter Wechsel: Aufbau → Drop, Break → Drop, Break → Refrain (mit genug Energie) beginnt mit einem Reißschwenk
const hardCut = (from, to, energy) => (to === "drop" && (from === "pre" || from === "break" || from === "verse")) || (to === "chorus" && from === "break" && energy > 0.6);
const LIM = { x: 1, yLo: -0.7, yHi: 0.9, zLo: -0.5, zHi: 0.9, back: 6000, roll: 1.5 * DEG, tilt: 4 * DEG, heavy: 7.5 * DEG };
// schwerer Drop (Rock/Metal/Techno, viel Energie): die gekippte Einstellung darf deutlich kippen (bis 7°), sonst ≤ 4°
const HEAVY_ROLL = 7 * DEG;
const heavyDrop = (kind, key, energy) => kind === "drop" && energy > 0.75 && (familyOf(key) === "rock" || familyOf(key) === "techno");

// Spiel mit dem Raum (1.36): Zeit bis aus einem stillen Druck ein Verfolger wird, Weite des Blicks mit dem Zeiger
const HOLD_MS = 280, HOVER = { x: 0.12, y: 0.07 };
// Stoßwelle des Drops: Tiefe je Sekunde (von der Bühne, 0,35, durch die Reihen, 0,6 … 1,05, bis vor die Kamera, ~2) und
// die Lichtwelle im Takt (langsamer) – venue.js und depthfx.js rechnen damit, wann die Welle wo ist
const WAVE_V = 2.6, SWEEP_V = 1.6, WAVE_D0 = 0.35;

function createRoomCam(rnd = Math.random) {
  // ca/cx/cy = Jubel nach einem Klick (Alter in s, −1 = keiner; Stelle als Anteil des Fensters), sa/sx/sy = Verfolger
  // (Stärke 0..1, Ziel), wv/ws = Stoßwelle des Songs (Alter in s, −1 = keine; Stärke), bt = Lichtwelle im Takt,
  // hx/hy = Anteil des Zeigers an x/y (der Vordergrund blendet dafür nicht ein – halb durchsichtige Gäste sähen billig aus)
  const view = { x: 0, y: 0, z: 0, r: 0, fg: 0, fly: 0, calm: 0, hx: 0, hy: 0, ca: -1, cx: 0, cy: 0, sa: 0, sx: 0, sy: 0, wv: -1, ws: 0, bt: -1 };
  // Zeiger ohne Taste (Blick folgt ein wenig), Klick, Halten; Song im Raum (Stoßwelle, Takt-Lichtwelle, Atmen im Break)
  const h = { x: 0, y: 0, tx: 0, ty: 0 };
  const tap = { x: 0, y: 0, age: -1 };
  const spot = { on: false, x: 0, y: 0, tx: 0, ty: 0, a: 0 };
  const song = { wv: -1, ws: 0, bt: -1, bar: -1, kind: "", br: 0 };
  // Fahrt der Musik: von f nach t (über v, wenn ein Bogen) ab t0 über dur; c = aktuelle Stellung
  const a = { kind: "", shot: "", next: "", f: [0, 0, 0, 0], v: null, to: [0, 0, 0, 0], c: [0, 0, 0, 0], t0: 0, dur: 1, fg: 0, fly: 0, t: 0, lastIn: -1e9, freeze: false, swoop: -1 };
  const u = { x: 0, y: 0, z: 0, vx: 0, vy: 0, drag: false, home: 0 };
  let first = true;

  function drag(dx, dy, w, now) {
    const k = 2.6 / Math.max(320, w);
    u.vx = -dx * k;
    u.vy = dy * k;
    u.x = clamp(u.x + u.vx, -LIM.x, LIM.x);
    u.y = clamp(u.y + u.vy, LIM.yLo, LIM.yHi);
    u.home = 0;
    a.lastIn = now;
  }
  function wheel(dy, now) {
    u.z = clamp(u.z + (dy > 0 ? -0.12 : 0.12), LIM.zLo, LIM.zHi);
    u.home = 0;
    a.lastIn = now;
  }
  function reset() {
    u.home = 1;
    u.vx = u.vy = 0;
    a.lastIn = -1e9;
  }
  // Zeiger über dem Bild (Anteile 0..1 des Fensters): der Blick lehnt sich ein wenig dorthin; out() = Zeiger weg
  function hover(fx, fy) {
    h.tx = clamp(fx * 2 - 1, -1, 1) * HOVER.x;
    h.ty = -clamp(fy * 2 - 1, -1, 1) * HOVER.y;
  }
  const hoverOut = () => (h.tx = h.ty = 0);
  // Klick ins Leere: die Gäste dort jubeln (ein Doppelklick löst keinen zweiten Jubel aus)
  function tapAt(fx, fy) {
    if (tap.age >= 0 && tap.age < 0.35) return;
    [tap.x, tap.y, tap.age] = [clamp(fx, 0, 1), clamp(fy, 0, 1), 0];
  }
  // Halten: ein Verfolger aus dem Rig folgt dem Zeiger, bis losgelassen wird
  function spotOn(fx, fy) {
    spot.on = true;
    [spot.tx, spot.ty] = [clamp(fx, 0, 1), clamp(fy, 0, 1)];
    if (spot.a < 0.02) [spot.x, spot.y] = [spot.tx, spot.ty];
  }
  const spotMove = (fx, fy) => ([spot.tx, spot.ty] = [clamp(fx, 0, 1), clamp(fy, 0, 1)]);
  const spotOff = () => (spot.on = false);
  const userActive = (now) => u.drag || now - a.lastIn < LIM.back;
  // Einstellung beginnen: ab der aktuellen Stellung (kein Sprung)
  function start(id, slow = 1, heavy = false) {
    const s = SHOTS[id];
    if (!s) return;
    for (let i = 0; i < 4; i++) [a.f[i], a.to[i]] = [a.c[i], s.p[i]];
    a.heavy = heavy && !!s.p[3];
    if (a.heavy) a.to[3] = Math.sign(s.p[3]) * HEAVY_ROLL;
    a.v = s.via || null;
    a.t0 = a.t;
    a.dur = s.dur * (s.whip ? 1 : slow);
    a.shot = id;
    a.fg = s.fg || 0;
    a.fly = s.fly || 0;
  }

  // ein Schritt: dt (s), now (ms), px (Zustand der Lichtregie), still = Ruhe/weniger Bewegung, mode = Kamera-Art
  function update(dt, now, px, still, mode = "auto") {
    a.t += dt;
    const kind = px?.kind || "";
    const quiet = still || mode === "off" || a.freeze;
    if (quiet) {
      for (let i = 0; i < 4; i++) a.c[i] = 0;
      a.kind = kind;
      a.shot = a.next = "";
      a.fg = a.fly = 0;
      a.heavy = false;
      a.swoop = -1;
    } else {
      // je Abschnitt eine Einstellung; harter Wechsel: erst ein Reißschwenk, dann die Einstellung des Abschnitts
      if (kind !== a.kind && !a.hold) {
        const from = a.kind;
        a.kind = kind;
        const e = px?.energy || 0, id = pickShot(kind, px?.key, e, a.shot, rnd, mode), hv = mode === "auto" && heavyDrop(kind, px?.key, e);
        if (id) {
          if (mode === "auto" && from && hardCut(from, kind, e)) {
            const w = a.c[0] > 0 ? "whipL" : "whipR";
            a.next = id;
            a.nextHeavy = hv;
            start(w);
          } else start(id, mode === "calm" ? 1.25 : 1, hv);
        }
      }
      const p = clamp((a.t - a.t0) / a.dur, 0, 1), e = ease(p);
      for (let i = 0; i < 4; i++) {
        const f = a.f[i], t = a.to[i];
        // auf einem Bogen: quadratische Kurve über v (Bogenfahrt im Refrain, Flug durch die Strahlen)
        a.c[i] = a.v ? (1 - e) * (1 - e) * f + 2 * (1 - e) * e * a.v[i] + e * e * t : f + (t - f) * e;
      }
      if (p >= 1 && a.next) {
        const n = a.next;
        a.next = "";
        start(n, 1, a.nextHeavy);
      }
      // Aufbau: langsam heran (zusätzlich, mit dem Aufbau)
      a.c[2] += 0.25 * clamp(px?.build || 0, 0, 1) * (1 - a.c[2]);
      // Drop ohne eigene Flug-Einstellung: der gewohnte Schwung von oben über die Menge
      if (mode === "auto" && px?.dropHit && a.swoop < 0 && a.shot !== "flyThrough") a.swoop = 0;
    }
    let x = a.c[0], y = a.c[1], z = a.c[2];
    // Song im Raum (nicht bei Ruhe/weniger Bewegung; venue.js zeichnet es): der Drop schickt eine Stoßwelle von der
    // Bühne durch die Reihen bis vor die Kamera (die Reihen springen nacheinander, Licht rollt mit), ein Refrain nach
    // Aufbau oder Break eine kleinere; im Refrain jeden zweiten, im Drop jeden Takt eine leise Lichtwelle von der
    // Bühne nach vorn
    const e0 = px?.energy || 0;
    if (still) {
      song.wv = song.bt = -1;
      song.ws = 0;
    } else {
      if (px?.dropHit && (song.wv < 0 || song.wv > 1.2)) [song.wv, song.ws] = [0, 1];
      else if (kind === "chorus" && song.kind !== kind && /^(pre|break|bridge)$/.test(song.kind) && e0 > 0.5 && song.wv < 0) [song.wv, song.ws] = [0, 0.6];
      const bar = px?.barIdx ?? -1;
      if (bar !== song.bar) {
        if (bar >= 0 && e0 > 0.55 && song.wv < 0 && (kind === "drop" || (kind === "chorus" && bar % 2 === 0))) song.bt = 0;
        song.bar = bar;
      }
      if (song.wv >= 0 && (song.wv += dt) > 2.4) [song.wv, song.ws] = [-1, 0];
      if (song.bt >= 0 && (song.bt += dt) > 1.4) song.bt = -1;
    }
    song.kind = kind;
    // die Kamera spürt die Welle, wenn sie bei ihr ankommt (ein kurzer Stoß nach vorn), und atmet im Break
    song.br += ((kind === "break" && !quiet ? 1 : 0) - song.br) * (1 - Math.exp(-dt * 0.8));
    if (!quiet) {
      if (mode === "auto" && song.wv >= 0) z += 0.09 * song.ws * Math.exp(-(((song.wv - (2 - WAVE_D0) / WAVE_V) / 0.16) ** 2));
      if (song.br > 1e-3) {
        z += 0.05 * song.br * Math.sin((a.t * Math.PI * 2) / 8);
        y += 0.035 * song.br * Math.sin((a.t * Math.PI * 2) / 12 + 1);
      }
    }
    if (song.br < 1e-3 && quiet) song.br = 0;
    // Zeiger: der Blick lehnt sich weich dorthin (nicht beim Ziehen, nicht bei weniger Bewegung)
    const hk = 1 - Math.exp(-dt * 2.4), hon = !still && !u.drag;
    h.x += ((hon ? h.tx : 0) - h.x) * hk;
    h.y += ((hon ? h.ty : 0) - h.y) * hk;
    if (Math.abs(h.x) + Math.abs(h.y) < 1e-4 && !(hon && (h.tx || h.ty))) h.x = h.y = 0;
    x += h.x;
    y += h.y;
    // Klick und Verfolger altern bzw. folgen (der Verfolger mit etwas Verzug, wie von Hand geführt)
    if (tap.age >= 0 && (tap.age += dt) > 3) tap.age = -1;
    spot.a += ((spot.on ? 1 : 0) - spot.a) * (1 - Math.exp(-dt * (spot.on ? 6 : 2.2)));
    if (!spot.on && spot.a < 0.003) spot.a = 0;
    const sk = 1 - Math.exp(-dt * 7);
    spot.x += (spot.tx - spot.x) * sk;
    spot.y += (spot.ty - spot.y) * sk;
    // (einzeln zugewiesen: kein neues Feld je Bild)
    view.hx = h.x;
    view.hy = h.y;
    view.ca = tap.age;
    view.cx = tap.x;
    view.cy = tap.y;
    view.sa = spot.a;
    view.sx = spot.x;
    view.sy = spot.y;
    view.wv = song.wv;
    view.ws = song.ws;
    view.bt = song.bt;
    if (a.swoop >= 0) {
      a.swoop += dt / 5;
      if (a.swoop >= 1) a.swoop = -1;
      else {
        // erst hinauf, dann über die Köpfe nach vorn und hinunter, mit Bogen – am Ende wieder auf der Einstellung
        const sw = ease(a.swoop), arc = Math.sin(sw * Math.PI);
        y += 0.95 * arc * (1 - sw) * 1.6;
        z += 0.5 * arc;
        x += 0.3 * arc;
      }
    }
    // eigene Fahrt mit Schwung; nach 6 s (oder Doppelklick) zurück
    if (!u.drag) {
      u.x = clamp(u.x + u.vx, -LIM.x, LIM.x);
      u.y = clamp(u.y + u.vy, LIM.yLo, LIM.yHi);
      const damp = Math.exp(-dt * 4);
      u.vx *= damp;
      u.vy *= damp;
    }
    if (!userActive(now) || u.home) {
      const k = 1 - Math.exp(-dt * (u.home ? 3 : 1.2));
      u.x -= u.x * k;
      u.y -= u.y * k;
      u.z -= u.z * k;
      if (Math.abs(u.x) + Math.abs(u.y) + Math.abs(u.z) < 1e-3) [u.x, u.y, u.z, u.home] = [0, 0, 0, 0];
    }
    x = clamp(x + u.x, -1.15, 1.15);
    y = clamp(y + u.y, -0.85, 1);
    z = clamp(z + u.z, -0.55, 1);
    // glätten: die Musik weich (ihre Fahrten sind schon weich; der Reißschwenk folgt direkter), eigene Eingabe direkt
    const whip = SHOTS[a.shot]?.whip;
    const k = first ? 1 : 1 - Math.exp(-dt * (u.drag ? 14 : whip ? 16 : userActive(now) ? 7 : 3));
    first = false;
    const ox = view.x;
    view.x += (x - view.x) * k;
    view.y += (y - view.y) * k;
    view.z += (z - view.z) * k;
    // Neigung: Kurvenlage einer Seitfahrt (≤ 1,5°) plus die gekippte Einstellung (zusammen ≤ 4°, im schweren Drop
    // ≤ 7,5°); kein Wackeln
    const vx = dt > 0 ? (view.x - ox) / dt : 0, tl = a.heavy ? LIM.heavy : LIM.tilt;
    const roll = clamp(clamp(-vx * 0.06, -LIM.roll, LIM.roll) * (whip ? 0.4 : 1) + a.c[3], -tl, tl);
    view.r += (roll - view.r) * (1 - Math.exp(-dt * 3));
    if (Math.abs(view.r) < 1e-4 && !roll) view.r = 0;
    // Vordergrund groß und Flug: weich ein- und ausblenden (mit der Fahrt)
    const fgT = quiet ? 0 : a.fg, flyT = quiet ? 0 : a.fly * (a.t - a.t0 < a.dur + 1.5 ? 1 : 0);
    view.fg += (fgT - view.fg) * (1 - Math.exp(-dt * 1.5));
    view.fly += (flyT - view.fly) * (1 - Math.exp(-dt * 2));
    if (view.fg < 1e-3 && !fgT) view.fg = 0;
    if (view.fly < 1e-3 && !flyT) view.fly = 0;
    // ruhige Kamera-Art: auch im Raum dreht sich nichts von selbst (Spiegelkugel, Lichtpunkte)
    view.calm = mode === "calm" ? 1 : 0;
    // (kleinste Reste auf 0: in Ruhe genau das gewohnte Bild)
    if (Math.abs(view.x) + Math.abs(view.y) + Math.abs(view.z) < 2e-3 && !x && !y && !z) view.x = view.y = view.z = 0;
    return view;
  }
  // Prüfung (tests/e2e): eine Einstellung sofort fahren
  function force(id, heavy = false) {
    a.freeze = false;
    a.hold = true;
    a.next = "";
    start(id, 1, heavy);
  }
  return { update, drag, wheel, reset, force, hover, hoverOut, tap: tapAt, spotOn, spotMove, spotOff, user: u, auto: a, view, song, spot, setDrag: (v) => (u.drag = v), userActive };
}

// Eingabe auf dem leeren Hintergrund der Party: nie auf Knöpfen, Cover, Liedtext-Zeilen, Menüs oder Leisten
const UI_SEL = "button, a, input, select, textarea, label, [role=button], [role=slider], [role=tab], [role=switch], [role=menu], [role=listbox], [role=option], [tabindex], .m-im-cover-wrap, .m-im-meta, .m-im-top, .m-im-controls, .m-im-extras, .m-im-line, .m-im-side, .m-im-pop, .m-im-drag, .m-im-livecard, .mirage-settings";
function isBackground(host, t) {
  if (!t || !host.contains(t)) return false;
  if (t === host) return true;
  return !t.closest?.(UI_SEL);
}
// Zeiger an den Hintergrund binden; gibt eine Funktion zum Lösen zurück. on() = ist die Tiefe gerade aktiv?
// Gesten auf dem leeren Hintergrund: ziehen = umsehen, kurzer Klick = die Gäste dort jubeln, still halten (280 ms) =
// ein Verfolger folgt dem Zeiger bis zum Loslassen, Rad = näher/weiter, Doppelklick = zurück. Ohne Taste: der Blick
// lehnt sich ein wenig zum Zeiger (überall im Bild – gelesen wird nur die Stelle, nichts wird abgefangen).
const isMouse = (e) => e.pointerType === "mouse" || !e.pointerType;
function bindRoomInput(host, cam, on) {
  let id = -1, x0 = 0, y0 = 0, lx = 0, ly = 0, moved = false, t0 = 0, held = false, holdT = 0, fx = 0, fy = 0;
  // Stelle als Anteil des Fensters (die Bühne füllt es ganz)
  const at = (e) => {
    const r = host.getBoundingClientRect();
    fx = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
    fy = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
  };
  const endHold = () => {
    clearTimeout(holdT);
    holdT = 0;
  };
  const down = (e) => {
    if (!on() || e.button > 0 || !isBackground(host, e.target)) return;
    // (kein Markieren von Text beginnen: die Maus-Ersatzereignisse entfallen, Klick und Doppelklick bleiben)
    e.preventDefault();
    id = e.pointerId;
    x0 = lx = e.clientX;
    y0 = ly = e.clientY;
    moved = held = false;
    t0 = performance.now();
    at(e);
    endHold();
    holdT = setTimeout(() => {
      holdT = 0;
      if (id < 0 || moved || !on()) return;
      held = true;
      cam.spotOn(fx, fy);
      host.classList.add("m-depth-spot");
      getSelection?.()?.removeAllRanges();
      try { host.setPointerCapture(id); } catch {}
    }, HOLD_MS);
  };
  const move = (e) => {
    if (e.pointerId !== id) {
      // ohne Taste: der Blick folgt ein wenig (nur die Maus – ohne Angabe ebenfalls; Finger und Stift tippen)
      if (id < 0 && isMouse(e) && on()) {
        at(e);
        cam.hover(fx, fy);
      }
      return;
    }
    if (held) {
      at(e);
      cam.spotMove(fx, fy);
      return;
    }
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
    if (!moved) {
      moved = true;
      endHold();
      cam.setDrag(true);
      // (beim Ziehen keinen Text markieren – Liedtext und Titel liegen unter der Hand)
      host.classList.add("m-depth-drag");
      getSelection?.()?.removeAllRanges();
      try { host.setPointerCapture(id); } catch {}
    }
    cam.drag(e.clientX - lx, e.clientY - ly, innerWidth, performance.now());
    lx = e.clientX;
    ly = e.clientY;
  };
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = -1;
    endHold();
    if (held) {
      held = false;
      cam.spotOff();
      host.classList.remove("m-depth-spot");
      getSelection?.()?.removeAllRanges();
      try { host.releasePointerCapture(e.pointerId); } catch {}
      return;
    }
    cam.setDrag(false);
    host.classList.remove("m-depth-drag");
    if (moved) getSelection?.()?.removeAllRanges();
    // kurzer Klick ohne Ziehen: Jubel an dieser Stelle
    else if (e.type === "pointerup" && performance.now() - t0 < 450 && on()) {
      at(e);
      cam.tap(fx, fy);
    }
    try { host.releasePointerCapture(e.pointerId); } catch {}
  };
  const leave = (e) => isMouse(e) && cam.hoverOut();
  const wheel = (e) => {
    if (!on() || !isBackground(host, e.target) || e.ctrlKey) return;
    e.preventDefault();
    cam.wheel(e.deltaY, performance.now());
  };
  const dbl = (e) => {
    if (!on() || !isBackground(host, e.target)) return;
    cam.reset();
    // ein Doppelklick ins Leere markiert sonst den nächstgelegenen Text (Titel, Interpret)
    getSelection?.()?.removeAllRanges();
  };
  // Zweit- und Drittklick auf den Hintergrund: keine Wort-/Zeilenmarkierung beginnen (Doppelklick bleibt erhalten)
  const md = (e) => on() && e.detail > 1 && isBackground(host, e.target) && e.preventDefault();
  host.addEventListener("mousedown", md);
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("pointerleave", leave);
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("dblclick", dbl);
  // (während eine Hand auf dem Hintergrund liegt, beginnt keine Textmarkierung)
  const sel = (e) => id >= 0 && e.preventDefault();
  host.addEventListener("selectstart", sel);
  return () => {
    endHold();
    host.removeEventListener("pointerdown", down);
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerup", up);
    host.removeEventListener("pointercancel", up);
    host.removeEventListener("pointerleave", leave);
    host.removeEventListener("wheel", wheel);
    host.removeEventListener("dblclick", dbl);
    host.removeEventListener("mousedown", md);
    host.removeEventListener("selectstart", sel);
  };
}

export { createRoomCam, bindRoomInput, isBackground, pickShot, familyOf, hardCut, heavyDrop, SHOTS, LIM, HOLD_MS, WAVE_V, SWEEP_V, WAVE_D0 };
