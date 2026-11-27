/* ---------------------------------------------------------------- Automatik: die Entscheidungen */
// „Automatisch“ (cfg.preset === "auto") misst den Rechner, statt zu raten, und stellt danach die Schalter der
// Leistungs-Stufen selbst. Hier steht nur, WAS entschieden wird – reine Funktionen ohne Fenster, Uhr und Speicher,
// damit die Unit-Tests sie mit erfundenen Messwerten und einer falschen Uhr durchspielen können
// (tests/unit/auto.test.js). Messen: autobench.js · verdrahten und anwenden: autorun.js · Dialog: autoui.js.

// Stufen von billig nach teuer – dieselben Namen wie die Presets in perf.js
const TIERS = ["light", "balanced", "full"];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 1 bei „gut“ und besser, 0 bei „schlecht“ und schlechter, dazwischen gerade
const lin = (v, good, bad) => (Number.isFinite(v) ? clamp01((bad - v) / (bad - good)) : 0.5);

/* ---- Messwerte → Punktzahl (0 … 100) */
// blurDrop: Anteil ausgefallener Bilder, während eine fensterfüllende Glas-Fläche über bewegtem Grund liegt
//           (echtes Glas ist das Teuerste am Theme: backdrop-filter über dem ganzen Fenster)
// baseDrop: dasselbe ohne Glas (hält der Rechner die Bildschirmrate überhaupt?)
// canvasMs: ein Bild des Hintergrund-Canvas in echter Fenstergröße, mit Warten auf die Grafikkarte
// styleMs:  eine Stil-Neuberechnung der ganzen Seite (das kostet jeder Farbwechsel beim Songwechsel)
// Grenzen: 45 von 60 Bildern (25 % Ausfall) war schon bisher die Schwelle fürs Herunterstufen (perf.js bis 1.34);
// die Eichung von tools/theme-perf.js liegt auf einem Desktop mit Grafikkarte bei ~2,3 ms je Stil-Durchgang.
// Der Rest ist nach Augenmaß gewählt (siehe Bericht zu 1.35) – darum Hysterese beim Einstufen.
const WEIGHT = { blur: 0.4, base: 0.2, canvas: 0.2, style: 0.2 };
function scoreOf(m) {
  if (!m) return 50;
  const s =
    WEIGHT.blur * lin(m.blurDrop, 0.05, 0.3) +
    WEIGHT.base * lin(m.baseDrop, 0.05, 0.25) +
    WEIGHT.canvas * lin(m.canvasMs, 1.5, 9) +
    WEIGHT.style * lin(m.styleMs, 4, 24);
  let score = Math.round(100 * s);
  // ohne Grafikkarte (Software-Renderer) rechnet der Hauptprozessor jedes Glas und jede Blende: nie mehr als „Leicht“
  if (m.software) score = Math.min(score, 25);
  return score;
}
// Neue Messung am selben Gerät: mit der alten mitteln, solange sie nah beieinander liegen – eine einzelne
// unruhige Messung (Hintergrundlast beim Start) kippt die Stufe dann nicht. Weit auseinander: die neue gilt.
function blendScore(prev, next) {
  if (!Number.isFinite(prev)) return next;
  return Math.abs(prev - next) < 25 ? Math.round((prev + next) / 2) : next;
}

/* ---- Punktzahl → Stufe, mit Hysterese */
// ab CUT.full reicht es für echtes Glas, ab CUT.balanced für Lichtstaub und Bewegung. Die zuletzt gewählte Stufe
// bleibt, solange die Punktzahl die Grenze nicht um HYST überschreitet: zwei Starts mit 70 und 74 Punkten
// landen nicht abwechselnd auf „Ausgewogen“ und „Voll“.
const CUT = { balanced: 38, full: 72 }, HYST = 8;
const cutAbove = (i) => (i === 0 ? CUT.balanced : CUT.full);
function tierFor(score, last) {
  const raw = score >= CUT.full ? "full" : score >= CUT.balanced ? "balanced" : "light";
  const i = TIERS.indexOf(last), j = TIERS.indexOf(raw);
  if (i < 0 || i === j) return raw;
  let k = i;
  if (j > i) while (k < j && score >= cutAbove(k) + HYST) k++;
  else while (k > j && score < cutAbove(k - 1) - HYST) k--;
  return TIERS[k];
}

/* ---- Fenster und Abstand zum Bildschirm */
// compact: kleines Fenster (neben der Arbeit) · tv: Vollbild auf einer großen Fläche mit kleiner System-Skalierung –
// so stehen Fernseher und große Monitore da, vor denen man weiter weg sitzt (Laptops skalieren 125–200 % und
// melden darum weniger als 1900 Punkte Breite). last: bisherige Klasse (Hysterese am Rand von „compact“).
function sizeClass({ w, h, sw, dpr, full }, last) {
  if (full && sw >= 1900 && (dpr || 1) <= 1.25 && w >= sw - 8) return "tv";
  const small = last === "compact" ? w < 960 || h < 640 : w < 900 || h < 600;
  return small ? "compact" : "normal";
}
// Klasse der Fensterfläche für die Geräte-Kennung: gemessen wird in echter Fenstergröße, ein deutlich größeres
// Fenster (anderer Monitor, maximiert statt klein) ist für die Grafikkarte ein anderes Gerät
function areaClass(w, h, dpr) {
  const mp = (w * h * (dpr || 1) * (dpr || 1)) / 1e6;
  return mp < 1.3 ? "s" : mp < 2.6 ? "m" : mp < 5 ? "l" : "xl";
}
// kleine Prüfsumme (FNV-1a) für die Geräte-Kennung: der Name der Grafikkarte steht dann nicht im Klartext im Speicher
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/* ---- was Automatik neben den Preset-Schaltern mitstellt */
// Schlüssel in cfg; jeder davon gehört dem Menschen, sobald er ihn selbst anfasst (siehe applyExtras)
const EXTRA_KEYS = ["vizBars", "canvas", "partyLevel", "lyrSize", "lyrGap", "vizHeight"];
// Obergrenze der Party-Stufe je Leistungs-Stufe (jede Stufe mehr heißt mehr Licht und Effekte je Bild)
const LEVEL_CAP = { light: 2, balanced: 3, full: 5 };
function deriveExtras(tier, size) {
  return {
    // Balken: unter ~7 Fensterpunkten je Balken verschwimmen sie – kleines Fenster und „Leicht“ zeichnen weniger
    vizBars: tier === "light" ? 72 : size === "compact" ? 96 : 120,
    // Canvas-Videos: ein Video-Decoder mehr – auf „Leicht“ aus
    canvas: tier !== "light",
    // am Fernseher (Party im Raum) eine Stufe kräftiger, soweit der Rechner es trägt
    partyLevel: Math.min(size === "tv" ? 3 : 2, LEVEL_CAP[tier] || 2),
    // Liedtext und Visualizer: aus der Ferne größer, im kleinen Fenster dichter
    lyrSize: size === "tv" ? 120 : size === "compact" ? 90 : 100,
    lyrGap: size === "tv" ? 110 : size === "compact" ? 90 : 100,
    vizHeight: size === "tv" ? 120 : size === "compact" ? 80 : 100,
  };
}

/* ---- der Plan: Stufe, Schalter, Werte und die Gründe dafür */
// base: gemessene Stufe · drop: wie viele Stufen die Laufzeit-Regelung gerade darunter liegt · battery: Akkubetrieb
// (und Energiesparen nicht ausdrücklich aus) · saver: "battery" oder "eco" (Energiesparen fest an) – beides spart wie
// der Akkubetrieb · measured: gibt es schon eine Messung · presets: PRESETS aus perf.js
function planLook({ base = "balanced", drop = 0, battery = false, saver = "", measured = true, software = false, size = "normal" }, presets) {
  battery = battery || !!saver;
  const b = Math.max(0, TIERS.indexOf(base));
  let tier = TIERS[Math.max(0, b - Math.max(0, drop))];
  // im Akkubetrieb kein echtes Glas und kein Lichtstaub (beides läuft dauernd über die Grafikkarte)
  const capped = battery && tier === "full";
  if (capped) tier = "balanced";
  const switches = { ...presets[tier] };
  if (battery) switches.particles = false;
  return { tier, base: TIERS[b], switches, extras: deriveExtras(tier, size), why: { base: TIERS[b], drop: Math.min(drop, b), battery, eco: saver === "eco", capped, measured, software, size } };
}
// Gründe als Textschlüssel (i18n-auto.js), der erste ist der Hauptgrund. Der Dialog setzt sie zu einer Zeile zusammen:
// „Ausgewogen – dieser PC schafft echtes Glas · im Akkubetrieb sind Glas und Lichtstaub aus“
function explain(plan) {
  const w = plan.why, out = [];
  if (!w.measured) out.push("autoWhyWait");
  else if (w.software) out.push("autoWhySoft");
  else out.push("autoWhy_" + w.base);
  if (w.drop > 0) out.push("autoWhyDrop");
  if (w.battery) out.push(w.eco ? "autoWhyEco" : w.capped ? "autoWhyBatteryGlass" : "autoWhyBattery");
  if (w.size === "tv") out.push("autoWhyTv");
  else if (w.size === "compact") out.push("autoWhyCompact");
  return out;
}

/* ---- „vom Menschen angefasst“ geht immer vor */
// touched: { key: true } – ausdrücklich selbst gestellt (Dialog) · autoSet: { key: Wert }, den Automatik zuletzt
// geschrieben hat. Steht in cfg inzwischen etwas anderes als autoSet, hat es jemand anders geändert (Fernbedienung
// der Gäste, Tastenkürzel, eingelesene Sicherung): gilt ab da als angefasst. Beim ersten Mal zählt jeder Wert, der
// nicht der Standard ist, als eigene Wahl. Gibt neue Objekte zurück (nichts wird an Ort und Stelle verändert).
function applyExtras(cfg, extras, { touched = {}, autoSet = {}, defaults = {} } = {}) {
  const t = { ...touched }, a = { ...autoSet }, changed = [];
  for (const k of EXTRA_KEYS) {
    if (!(k in extras) || t[k]) continue;
    const mine = k in a ? a[k] : defaults[k];
    if (cfg[k] !== mine) {
      t[k] = true;
      delete a[k];
      continue;
    }
    if (cfg[k] !== extras[k]) {
      cfg[k] = extras[k];
      changed.push(k);
    }
    a[k] = extras[k];
  }
  return { touched: t, autoSet: a, changed };
}
// Automatik verlassen (ein festes Preset gewählt): was Automatik gestellt hat und niemand angefasst hat, geht zurück
// auf den Standard – eigene Werte bleiben
function releaseExtras(cfg, { touched = {}, autoSet = {}, defaults = {} } = {}) {
  const changed = [];
  for (const k of EXTRA_KEYS) {
    if (touched[k] || !(k in autoSet) || cfg[k] !== autoSet[k] || !(k in defaults) || cfg[k] === defaults[k]) continue;
    cfg[k] = defaults[k];
    changed.push(k);
  }
  return changed;
}

/* ---- Regelung im Betrieb: runter bei anhaltend ausgefallenen Bildern, hoch erst nach langer Ruhe */
// Gefüttert mit echten Bildabständen von dort, wo Mirage ohnehin zeichnet (frame), dazu lange Aufgaben im Hauptthread
// (longTask). Ausgewertet wird in Fenstern von windowMs:
//   schlecht = mehr als badRatio der Bilder kamen zu spät (über missFactor × Soll-Abstand) oder der Hauptthread
//              hing mehr als longShare der Zeit in langen Aufgaben
//   runter   = badWindows schlechte Fenster in Folge über mindestens badSpanMs – eine einzelne Spitze reicht nie
//   hoch     = seit calmMs kein schlechtes Fenster und mindestens calmWindows gute (Belege, nicht bloß Stille)
// Ungleiche Zeiten, dazu höchstens eine Änderung je gapMs: so pendelt es nicht. Kippt eine Stufe kurz nach dem
// Hochgehen wieder (die höhere Stufe war selbst der Grund), verdreifacht sich die nötige Ruhe.
// frame/tick geben -1 (eine Stufe runter), +1 (eine hoch) oder 0 zurück; drop zählt die Stufen unter der gemessenen.
const GOV = {
  windowMs: 5000, minFrames: 15, missFactor: 1.6, stallMs: 500, badRatio: 0.25, longShare: 0.2,
  badWindows: 4, badSpanMs: 30000, calmMs: 10 * 60e3, calmWindows: 6, gapMs: 3 * 60e3, backoff: 3, maxCalmMs: 6 * 3600e3,
};
function createGovernor(opt = {}) {
  const o = { ...GOV, ...opt };
  const maxDrop = opt.maxDrop ?? 2, canUp = opt.up !== false;
  let drop = Math.max(0, Math.min(maxDrop, opt.drop || 0));
  let w0 = -1, frames = 0, missed = 0, longMs = 0, paused = false;
  let streak = 0, streakFrom = 0, lastBad = -Infinity, good = 0, lastChange = -Infinity, upAt = -Infinity, calmNeed = o.calmMs;
  const clear = (now) => {
    w0 = now;
    frames = missed = longMs = 0;
  };
  function close(now) {
    const span = now - w0, enough = frames >= o.minFrames;
    const bad = (enough && missed / frames > o.badRatio) || longMs > span * o.longShare;
    const from = w0;
    clear(now);
    // zu wenig Bilder und kein hängender Hauptthread: kein Urteil (Fenster war fast leer)
    if (!enough && !bad) return 0;
    if (bad) {
      if (!streak) streakFrom = from;
      streak++;
      lastBad = now;
      good = 0;
      if (streak >= o.badWindows && now - streakFrom >= o.badSpanMs && drop < maxDrop && now - lastChange >= o.gapMs) {
        drop++;
        // kurz nach dem Hochgehen wieder runter: die höhere Stufe trägt nicht – deutlich länger warten
        if (now - upAt < o.calmMs) calmNeed = Math.min(o.maxCalmMs, calmNeed * o.backoff);
        lastChange = now;
        streak = 0;
        return -1;
      }
      return 0;
    }
    streak = 0;
    good++;
    if (canUp && drop > 0 && good >= o.calmWindows && now - lastBad >= calmNeed && now - lastChange >= calmNeed) {
      drop--;
      lastChange = upAt = now;
      good = 0;
      return 1;
    }
    return 0;
  }
  return {
    // ein gezeichnetes Bild: now (ms), Abstand zum vorigen, Soll-Abstand. Keine Objekte, keine Listen (läuft je Bild).
    frame(now, dt, expected) {
      if (paused || !(expected > 0)) return 0;
      if (w0 < 0) clear(now);
      // lange Lücke: Fenster war verdeckt oder die Schleife ruhte – kein langsamer Rechner; das Fenster beginnt neu
      if (!(dt > 0) || dt >= o.stallMs) return clear(now), 0;
      frames++;
      if (dt > expected * o.missFactor) missed++;
      return now - w0 >= o.windowMs ? close(now) : 0;
    },
    // lange Aufgabe im Hauptthread (PerformanceObserver „longtask“)
    longTask(ms) {
      if (!paused && w0 >= 0) longMs += ms;
    },
    // ohne Bilder (keine Schleife läuft): das Fenster trotzdem irgendwann schließen
    tick(now) {
      if (paused) return 0;
      if (w0 < 0) return clear(now), 0;
      return now - w0 >= o.windowMs ? close(now) : 0;
    },
    // niemand sieht hin (Fenster verdeckt, anderes Programm im Vordergrund): nichts zählen, nichts urteilen
    pause(on, now = 0) {
      paused = !!on;
      w0 = -1;
      streak = 0;
      if (!on && now) clear(now);
    },
    get drop() {
      return drop;
    },
    set drop(v) {
      drop = Math.max(0, Math.min(maxDrop, v | 0));
    },
    get calmNeed() {
      return calmNeed;
    },
  };
}

export { TIERS, CUT, HYST, GOV, EXTRA_KEYS, LEVEL_CAP, scoreOf, blendScore, tierFor, sizeClass, areaClass, hash, deriveExtras, planLook, explain, applyExtras, releaseExtras, createGovernor };
