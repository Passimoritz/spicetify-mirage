/* ---------------------------------------------------------------- Übergang zwischen zwei Songs */
// Eine gemeinsame Sprache für den Songwechsel im Immersiv-Modus (~1 s, überall dieselbe Kurve):
// · das Cover dreht sich zum nächsten (Richtung: weiter oder zurück) · die Farben fließen von der alten zur neuen
//   Palette (in einem Farbraum, der dem Auge folgt – kein grauer Umweg, der Farbton nimmt den kurzen Weg)
// · Titel und Künstler kreuzen sich als kurzer, maskierter Schub · der Kranz des Visualizers legt sich zum Kreis
//   und wächst mit den ersten Schlägen des neuen Songs wieder (in der Party: auf der ersten Eins nach der Übergabe)
// Schnelles Springen und lückenlose Alben: der letzte Wechsel gewinnt – nichts wird aufgereiht, ein unterbrochener
// Übergang startet vom gerade sichtbaren Stand und endet sauber. „Ruhig“/weniger Bewegung: nur eine Überblendung.
// Der obere Teil ist reine Logik (Uhr und Bildtakt kommen von außen, tests/unit/songshift.test.js), der untere
// fasst die Elemente an.
const DUR = 1000;
// weich an, lang aus: die Bewegung ist über die ganze Dauer zu sehen (die sonst übliche Kurve des Themes ist nach einem
// Drittel der Zeit fast fertig – der Wechsel wirkte wie ein Schnitt mit Nachzittern)
const EASE = "cubic-bezier(0.45, 0, 0.15, 1)";
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// die Farben gleiten ebenso weich an und aus
const easeOut = (x) => {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/* ---- Farben: sRGB ↔ OKLab (Björn Ottosson), gemischt wird in OKLCH */
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const gam = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function rgb2oklab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklab2rgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.round(clamp(gam(clamp(v, 0, 1)), 0, 255)));
}
// eine Farbe zwischen a und b (t = 0..1): Helligkeit und Buntheit gleiten gerade, der Farbton auf dem kürzeren Bogen
// (350° → 10° läuft über 0°, nicht rückwärts durch den ganzen Kreis). Fast graue Farben haben keinen eigenen Farbton
// und übernehmen den der anderen. Die Enden sind exakt die Eingaben.
function mixColor(a, b, t) {
  if (t <= 0) return a.slice(0, 3);
  if (t >= 1) return b.slice(0, 3);
  const A = rgb2oklab(a), B = rgb2oklab(b);
  const ca = Math.hypot(A[1], A[2]), cb = Math.hypot(B[1], B[2]);
  let ha = Math.atan2(A[2], A[1]), hb = Math.atan2(B[2], B[1]);
  if (ca < 0.02) ha = hb;
  if (cb < 0.02) hb = ha;
  let dh = hb - ha;
  if (dh > Math.PI) dh -= 2 * Math.PI;
  else if (dh < -Math.PI) dh += 2 * Math.PI;
  const L = A[0] + (B[0] - A[0]) * t, c = ca + (cb - ca) * t, h = ha + dh * t;
  return oklab2rgb([L, c * Math.cos(h), c * Math.sin(h)]);
}
const mixPalette = (from, to, t) => to.map((c, i) => mixColor(from[i] || c, c, t));
const samePal = (a, b) => !!a && !!b && a.length === b.length && a.every((c, i) => c[0] === b[i][0] && c[1] === b[i][1] && c[2] === b[i][2]);

/* ---- Farbfluss: eine einzige Bildschleife, die von selbst endet */
// to(pal): fließt vom gerade sichtbaren Stand zur neuen Palette. Läuft schon ein Fluss, startet der neue dort, wo der
// alte gerade steht (kein Sprung zurück, keine Warteschlange) – es gibt nie mehr als eine angemeldete Bildfunktion.
// apply(pal) bekommt jeden Zwischenstand, done(pal) den Endstand (dort räumt der Aufrufer auf).
// step: Mindestabstand zweier Zwischenstände in ms – jeder kostet eine Stilberechnung der Ebene (gemessen: ~4 ms in der
// Cover-Ansicht, ~12 ms in der Party mit Liedtext); 45 ms = gut 20 Farbschritte je Übergang, dem Auge reicht das.
function createFlow({ now, raf, caf, apply, done, dur = DUR, step = 0 }) {
  let from = null, target = null, shown = null, t0 = 0, id = 0, pending = false, last = -1e9;
  const stop = () => {
    if (pending) caf(id);
    pending = false;
  };
  const tick = () => {
    pending = false;
    const f = (now() - t0) / dur;
    if (f >= 1) {
      shown = target;
      from = null;
      return void done(target);
    }
    if (now() - last >= step) {
      last = now();
      shown = mixPalette(from, target, easeOut(f));
      apply(shown);
    }
    id = raf(tick);
    pending = true;
  };
  return {
    to(pal, { instant = false } = {}) {
      if (samePal(pal, target)) return;
      const start = shown || target;
      target = pal.map((c) => c.slice(0, 3));
      stop();
      if (instant || !start || samePal(start, target)) {
        from = null;
        shown = target;
        return void done(target);
      }
      from = start;
      t0 = now();
      id = raf(tick);
      pending = true;
    },
    // sofort fertig (Fenster zu, „ruhig“ eingeschaltet): Endstand, keine Bildfunktion mehr
    settle() {
      if (!from) return;
      stop();
      from = null;
      shown = target;
      done(target);
    },
    get busy() { return !!from; },
    get pending() { return pending; },
    get shown() { return shown; },
    get target() { return target; },
  };
}

/* ---- Richtung: vor oder zurück? */
// Der neue Song ist der, der vor dem letzten lief → zurück; sonst weiter. (Spotify sagt nicht, welcher Knopf es war.)
function createTrail() {
  const seen = [];
  return (uri) => {
    if (!uri || uri === seen[seen.length - 1]) return 0;
    if (seen.length > 1 && uri === seen[seen.length - 2]) {
      seen.pop();
      return -1;
    }
    seen.push(uri);
    if (seen.length > 50) seen.shift();
    return seen.length > 1 ? 1 : 0;
  };
}

/* ---- Kranz des Visualizers: legt sich zum Kreis und wächst wieder */
// hit(t, wait): Songwechsel zur Zeit t (ms); wait = auf die erste Eins des neuen Songs warten (Party mit Übergabe).
// gain(t, land): Faktor 0..1 für die Ausschläge – erst 0 (die Balken sinken über ihre eigene Trägheit zum Kreis),
// dann über GROW ms wieder auf 1. Mit wait bleibt er unten, bis land kommt, höchstens aber MAX_WAIT.
const REST = 320, GROW = 900, MAX_WAIT = 2600;
function createRing() {
  let t0 = -1e9, wait = false, grow = -1e9;
  return {
    hit(t, w = false) {
      t0 = t;
      wait = !!w;
      grow = w ? Infinity : t + REST;
    },
    gain(t, land = false) {
      if (wait && (land || t - t0 > MAX_WAIT) && t - t0 >= REST / 2) {
        wait = false;
        grow = t;
      }
      if (t < grow) return t - t0 < 0 ? 1 : 0;
      const f = (t - grow) / GROW;
      return f >= 1 ? 1 : f * f * (3 - 2 * f);
    },
  };
}

/* ---------------------------------------------------------------- Elemente */
// Animationen eines Elements, die dieser Übergang gestartet hat – vor jedem neuen Start abgebrochen (der letzte gewinnt)
const mine = new WeakMap();
function play(node, frames, opt) {
  mine.get(node)?.cancel();
  const a = node.animate(frames, { duration: DUR, easing: EASE, ...opt });
  mine.set(node, a);
  const clear = () => mine.get(node) === a && mine.delete(node);
  a.finished.then(clear, clear);
  return a;
}
const halt = (node) => mine.get(node)?.cancel();

// Cover: das alte dreht sich aus dem Rahmen, das neue herein (dir = 1 weiter: nach links hinaus, von rechts herein;
// −1 zurück: gespiegelt). still: keine Bewegung – die Überblendung der beiden Bilder (CSS) genügt.
// Läuft noch eine Drehung (schnelles Springen), geht das alte Bild von seiner jetzigen Lage aus hinaus, statt erst
// gerade zu springen. Rückgabe: die Animation des neuen Bildes (oder null).
function turnCover(front, back, dir, still) {
  const flat = "perspective(900px) translateX(0) rotateY(0deg) scale(1)";
  let from = { opacity: 1, transform: flat };
  if (!still && dir && mine.get(front)) {
    const cs = getComputedStyle(front);
    from = { opacity: Number(cs.opacity) || 0, transform: cs.transform && cs.transform !== "none" ? cs.transform : flat };
  }
  halt(front);
  halt(back);
  if (still || !dir) return null;
  const pose = (side) => `perspective(900px) translateX(${side * 16}%) rotateY(${-side * 42}deg) scale(0.92)`;
  play(front, [from, { opacity: 0, transform: pose(-dir) }], { duration: DUR * 0.75 });
  return play(back, [{ opacity: 0, transform: pose(dir) }, { opacity: 1, transform: flat }]);
}

// Titel/Künstler: der alte Text gleitet als Abbild hinaus, der neue (steht schon im Element) herein – beide hinter
// einer Kante maskiert. Das Abbild liegt genau über dem Element und entfernt sich selbst; ein neuer Wechsel räumt
// ein noch laufendes sofort weg. still: nur überblenden, nichts bewegt sich.
const ghosts = new WeakMap();
function dropGhost(node) {
  const g = ghosts.get(node);
  if (!g) return;
  ghosts.delete(node);
  halt(g);
  g.remove();
}
// grabText: Text und Lage VOR dem Wechsel festhalten (danach hat der neue Text das Element schon verschoben)
const grabText = (node) => (node.offsetParent ? { text: node.textContent, left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, rect: node.getBoundingClientRect() } : null);
function slideText(node, old, dir, still) {
  dropGhost(node);
  halt(node);
  if (!old?.text || !node.isConnected || !node.offsetParent) return;
  const g = node.cloneNode(false);
  g.textContent = old.text;
  g.removeAttribute("id");
  g.classList.add("m-im-ghost");
  g.setAttribute("aria-hidden", "true");
  Object.assign(g.style, { left: old.left + "px", top: old.top + "px", width: old.width + "px" });
  node.after(g);
  ghosts.set(node, g);
  // Die Ansichten vergrößern ihren Titelblock per CSS-Zoom – dann stimmen die Maße oben nicht ganz (das Abbild bräche
  // anders um und läge versetzt). Einmal nachmessen und Breite und Lage auf das alte Rechteck korrigieren.
  const r = g.getBoundingClientRect();
  if (r.width > 0 && old.rect.width > 0 && (Math.abs(r.width - old.rect.width) > 0.5 || Math.abs(r.left - old.rect.left) > 0.5 || Math.abs(r.top - old.rect.top) > 0.5)) {
    const w = (old.width * old.rect.width) / r.width, u = w / old.rect.width;
    Object.assign(g.style, { width: w + "px", left: old.left + (old.rect.left - r.left) * u + "px", top: old.top + (old.rect.top - r.top) * u + "px" });
  }
  const d = dir < 0 ? -1 : 1, away = `translateY(${-d * 0.55}em)`, near = `translateY(${d * 0.55}em)`;
  const cut = (top) => (top ? "inset(100% 0 0 0)" : "inset(0 0 100% 0)"), open = "inset(-10% -10% -10% -10%)";
  const out = still ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: "none", clipPath: open }, { opacity: 0, transform: away, clipPath: cut(d < 0) }];
  const inn = still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: near, clipPath: cut(d > 0) }, { opacity: 1, transform: "none", clipPath: open }];
  const done = () => ghosts.get(node) === g && dropGhost(node);
  play(g, out, { duration: still ? 320 : DUR * 0.6, fill: "forwards" }).finished.then(done, done);
  play(node, inn, { duration: still ? 320 : DUR * 0.85 });
}

// Farben im Immersiv-Modus: nur dessen eigene Ebene bekommt die Zwischenstände (als Variablen am Element) – ein Wert
// an <html> ließe in jedem Bild ganz Spotify neu rechnen. Am Ende fallen die Variablen weg, dann gilt wieder der
// (längst gesetzte) Endstand von <html>.
const VARS = ["a", "b", "c"];
function paintVars(node, pal) {
  for (let i = 0; i < 3; i++) {
    const v = pal[i].join(",");
    node.style.setProperty(`--m-${VARS[i]}`, `rgb(${v})`);
    node.style.setProperty(`--m-${VARS[i]}-rgb`, v);
  }
}
function clearVars(node) {
  for (const k of VARS) {
    node.style.removeProperty(`--m-${k}`);
    node.style.removeProperty(`--m-${k}-rgb`);
  }
}

export { DUR, EASE, easeOut, rgb2oklab, oklab2rgb, mixColor, mixPalette, samePal, createFlow, createTrail, createRing, REST, GROW, MAX_WAIT, turnCover, grabText, slideText, dropGhost, paintVars, clearVars };
