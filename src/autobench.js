import { areaClass, hash } from "./auto.js";

/* ---------------------------------------------------------------- Automatik: den Rechner vermessen */
// Eine kurze, unsichtbare Messung dessen, was Mirage wirklich tut – in echter Fenstergröße:
//   1. Bildabstände ohne Zutun (hält der Rechner die Bildschirmrate?)                       ~0,35 s
//   2. dieselben mit einer fensterfüllenden Glas-Fläche über bewegtem Grund (backdrop-filter) ~0,6 s
//   3. ein paar Bilder des Hintergrund-Canvas, mit Warten auf die Grafikkarte                 < 60 ms
//   4. Stil-Neuberechnung der ganzen Seite (wie bei jedem Farbwechsel)                        < 60 ms
// Schritt 1 und 2 sehen nur zu (ein Bildaufruf je Bild, keine Arbeit), 3 und 4 rechnen kurz und laufen je in einer
// eigenen Leerlaufzeit – die Musik spielt in einem anderen Prozess und merkt davon nichts. Verdecktes Fenster oder
// eine Bildlücke über 0,5 s (Fenster war zwischendurch weg): Abbruch, autorun.js versucht es später noch einmal.

// Geräte-Kennung: Grafikkarte, Bildschirm, Skalierung und Größenklasse des Fensters – ändert sich eins davon
// (Dock, anderer Monitor, externe Grafikkarte), wird neu gemessen. Nur als Prüfsumme gespeichert.
function deviceInfo() {
  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    gpu = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl?.getParameter(gl.RENDERER) || "");
    // den Probe-Kontext gleich wieder freigeben
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {}
  const dpr = devicePixelRatio || 1;
  const parts = [gpu, `${screen.width}x${screen.height}`, dpr, areaClass(innerWidth, innerHeight, dpr), navigator.hardwareConcurrency || 0];
  return {
    key: hash(parts.join("|")),
    // ohne Grafikkarte zeichnet Chromium in Software (SwiftShader, llvmpipe, Microsofts Basistreiber)
    software: !gpu || /swiftshader|llvmpipe|software|basic render/i.test(gpu),
  };
}

const idle = (ms = 2000) => new Promise((go) => (window.requestIdleCallback ? requestIdleCallback(() => go(), { timeout: ms }) : setTimeout(go, 50)));
// Bildabstände über ms Millisekunden; null = abgebrochen (verdeckt oder Lücke)
function frames(ms) {
  return new Promise((done) => {
    const d = [];
    let t0 = 0, last = 0;
    const f = (now) => {
      if (document.hidden) return done(null);
      if (last) {
        if (now - last > 500) return done(null);
        d.push(now - last);
      } else t0 = now;
      last = now;
      if (now - t0 < ms) requestAnimationFrame(f);
      else done(d);
    };
    requestAnimationFrame(f);
  });
}
// Bildschirmtakt: die schnellen Abstände (15. Perzentil) – der Median läge bei einem Rechner, der jedes zweite Bild
// auslässt, schon beim doppelten Abstand
function period(d) {
  const s = d.filter((x) => x > 2).sort((a, b) => a - b);
  return s.length >= 8 ? s[Math.floor(s.length * 0.15)] : 0;
}
// Anteil ausgefallener Bilder gegenüber dem Takt
const dropOf = (d, p) => {
  const sum = d.reduce((a, b) => a + b, 0);
  return sum > 0 && p > 0 ? Math.max(0, 1 - (d.length * p) / sum) : 0;
};
// Glas-Probe: eine fensterfüllende Fläche mit backdrop-filter über einer Fläche, die sich in jedem Bild bewegt – so
// muss die Grafikkarte den Weichzeichner wirklich je Bild neu rechnen. Beide fast durchsichtig (unter einer
// Helligkeitsstufe), ohne Mausereignisse, nach der Messung wieder weg.
function glassProbe() {
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none;contain:strict;opacity:0.012";
  const move = document.createElement("i");
  move.style.cssText = "position:absolute;inset:-8px;background:linear-gradient(90deg,#fff,#000,#fff);will-change:transform";
  const glass = document.createElement("i");
  glass.style.cssText = "position:absolute;inset:0";
  glass.style.backdropFilter = "blur(28px)";
  box.append(move, glass);
  document.body.append(box);
  let anim = null;
  try {
    anim = move.animate([{ transform: "translateX(-8px)" }, { transform: "translateX(8px)" }], { duration: 240, iterations: Infinity, direction: "alternate" });
  } catch {}
  return () => {
    anim?.cancel();
    box.remove();
  };
}
// Stil der ganzen Seite neu berechnen: eine geerbte Variable am <html> ändern und das Ergebnis abfragen
function stylePass() {
  const root = document.documentElement, t0 = performance.now();
  root.style.setProperty("--m-bench", String(t0));
  void document.body.offsetHeight;
  const ms = performance.now() - t0;
  return ms;
}
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

// drawAmbient(n): n Bilder des Hintergrund-Canvas zeichnen und die Dauer je Bild liefern (dust.bench)
// → { hz, baseDrop, blurDrop, canvasMs, styleMs } oder null (abgebrochen)
async function runBench(drawAmbient) {
  await idle();
  if (document.hidden) return null;
  const base = await frames(350);
  if (!base || base.length < 8) return null;
  const p = period(base);
  if (!p) return null;
  const off = glassProbe();
  let blur;
  try {
    // zwei Bilder Vorlauf: die Ebenen der Probe müssen erst angelegt sein
    await frames(40);
    blur = await frames(600);
  } finally {
    off();
  }
  if (!blur || blur.length < 8) return null;
  await idle();
  if (document.hidden) return null;
  let canvasMs = NaN;
  try {
    canvasMs = drawAmbient ? drawAmbient(5) : NaN;
  } catch {}
  await idle();
  const styles = [];
  for (let i = 0; i < 3; i++) {
    styles.push(stylePass());
    await idle(300);
  }
  document.documentElement.style.removeProperty("--m-bench");
  const r2 = (v) => Math.round(v * 100) / 100;
  return { hz: Math.round(1000 / p), baseDrop: r2(dropOf(base, p)), blurDrop: r2(dropOf(blur, p)), canvasMs: r2(canvasMs), styleMs: r2(median(styles)) };
}

export { deviceInfo, runBench };
