// node tests/unit/songshift.test.js
// Übergang zwischen zwei Songs (songshift.js), der Teil ohne Fenster: Farben mischen (Enden exakt, gleichmäßig, Farbton
// auf dem kurzen Weg), der Farbfluss unter schnellem Springen (eine einzige Bildfunktion, nichts bleibt angemeldet, am
// Ende steht die letzte Palette), die Richtung des Wechsels und der Kranz des Visualizers. Uhr und Bildtakt sind falsch.
const assert = require("assert");
const { load } = require("./load.js");
const { mixColor, mixPalette, rgb2oklab, oklab2rgb, createFlow, createTrail, createRing, DUR, REST, GROW, MAX_WAIT } = load("songshift.js");

/* ---- 1) Farbraum: hin und zurück verlustfrei (auf ganze Werte) */
for (const c of [[0, 0, 0], [255, 255, 255], [255, 0, 0], [0, 255, 0], [0, 0, 255], [182, 156, 255], [18, 200, 97], [250, 240, 10], [127, 127, 127]]) {
  assert.deepEqual(oklab2rgb(rgb2oklab(c)), c, "round trip: " + c);
}

/* ---- 2) Mischen: Enden exakt, auch jenseits von 0 und 1; die Eingaben bleiben unberührt */
{
  const a = [255, 80, 120], b = [80, 160, 255];
  assert.deepEqual(mixColor(a, b, 0), a);
  assert.deepEqual(mixColor(a, b, 1), b);
  assert.deepEqual(mixColor(a, b, -0.3), a);
  assert.deepEqual(mixColor(a, b, 1.7), b);
  assert.notStrictEqual(mixColor(a, b, 0), a, "a copy, not the same array");
  assert.deepEqual([a, b], [[255, 80, 120], [80, 160, 255]]);
  // gleiche Farbe bleibt in jedem Schritt dieselbe
  for (let t = 0; t <= 1; t += 0.1) assert.deepEqual(mixColor(a, a, t), a);
}

/* ---- 3) gleichmäßig: Helligkeit und Buntheit laufen monoton von der einen zur anderen Farbe, ohne Sprung */
const hueOf = (c) => {
  const [, x, y] = rgb2oklab(c);
  return (Math.atan2(y, x) * 180) / Math.PI;
};
const chromaOf = (c) => Math.hypot(rgb2oklab(c)[1], rgb2oklab(c)[2]);
const PAIRS = [[[255, 80, 120], [80, 160, 255]], [[20, 30, 90], [250, 230, 120]], [[240, 60, 60], [240, 60, 200]], [[10, 10, 10], [240, 240, 240]], [[60, 200, 90], [200, 60, 220]], [[255, 0, 0], [0, 255, 255]]];
for (const [a, b] of PAIRS) {
  const La = rgb2oklab(a)[0], Lb = rgb2oklab(b)[0], up = Lb >= La;
  let last = La, lastC = null, worst = 0;
  for (let i = 0; i <= 100; i++) {
    const c = mixColor(a, b, i / 100), L = rgb2oklab(c)[0];
    // (Rundung auf ganze Farbwerte: ein Hauch Spiel)
    assert.ok(up ? L >= last - 0.006 : L <= last + 0.006, `lightness monotonic ${a} → ${b} at ${i} %: ${last} → ${L}`);
    last = L;
    if (lastC) worst = Math.max(worst, Math.hypot(...rgb2oklab(c).map((v, k) => v - rgb2oklab(lastC)[k])));
    lastC = c;
  }
  const whole = Math.hypot(...rgb2oklab(a).map((v, k) => v - rgb2oklab(b)[k]));
  assert.ok(worst < Math.max(0.03, whole * 0.06), `no jump ${a} → ${b}: largest step ${worst.toFixed(4)} of ${whole.toFixed(3)}`);
}
// kein grauer Umweg: zwischen zwei kräftigen Farben bleibt die Mitte kräftig (sRGB-Mittel von Rot und Cyan wäre Grau)
{
  const mid = mixColor([255, 0, 0], [0, 255, 255], 0.5);
  assert.ok(chromaOf(mid) > 0.12, "the midpoint stays colourful: " + mid + " (" + chromaOf(mid).toFixed(3) + ")");
}

/* ---- 4) Farbton auf dem kurzen Bogen – auch über die Naht bei ±180° hinweg */
{
  // zwei Farben beiderseits der Naht (Farbton nahe +170° und −170° in OKLab: Türkis-Grün und Blau-Türkis)
  const find = (deg) => {
    let best = null, bd = 1e9;
    for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) {
      const c = [r, g, b];
      if (chromaOf(c) < 0.08) continue;
      const d = Math.abs(hueOf(c) - deg);
      if (d < bd) [bd, best] = [d, c];
    }
    return best;
  };
  const a = find(168), b = find(-168);
  assert.ok(hueOf(a) > 150 && hueOf(b) < -150, "test colours lie on both sides of the seam");
  for (let i = 1; i < 20; i++) {
    const h = hueOf(mixColor(a, b, i / 20));
    assert.ok(Math.abs(h) > 150, `across the seam, not around the whole circle: ${h.toFixed(1)}° at ${i * 5} %`);
  }
  // und der Bogen ist nie länger als ein halber Kreis: Rot (≈29°) → Blau (≈−96°) läuft über Magenta, nicht über Grün
  for (let i = 1; i < 20; i++) {
    const h = hueOf(mixColor([255, 0, 0], [0, 0, 255], i / 20));
    assert.ok(h < 40 && h > -100 && !(h > 60), "short arc red → blue: " + h.toFixed(1));
  }
  // Grau hat keinen Farbton: es übernimmt den der anderen Farbe (kein Abstecher durch fremde Farben)
  const target = [80, 160, 255], ht = hueOf(target);
  for (let i = 2; i < 20; i++) {
    const c = mixColor([128, 128, 128], target, i / 20);
    if (chromaOf(c) > 0.03) assert.ok(Math.abs(hueOf(c) - ht) < 12, "grey → blue stays blue: " + hueOf(c).toFixed(1));
  }
}

/* ---- 5) Farbfluss mit falscher Uhr: eine Bildfunktion, kein Rest, Endstand = letzte Palette */
function rig(dur = DUR) {
  let t = 0, seq = 0;
  const queue = new Map(), applied = [], done = [];
  const flow = createFlow({ now: () => t, raf: (f) => (queue.set(++seq, f), seq), caf: (i) => queue.delete(i), apply: (p) => applied.push(p), done: (p) => done.push(p), dur });
  // ein Bild: Uhr vor, alle angemeldeten Bildfunktionen einmal
  const frame = (ms = 16) => {
    t += ms;
    const run = [...queue.values()];
    queue.clear();
    for (const f of run) f();
  };
  return { flow, frame, queue, applied, done, at: () => t };
}
const A = [[255, 80, 120], [80, 160, 255], [255, 220, 90]], B = [[20, 200, 120], [200, 60, 220], [240, 240, 250]], C = [[250, 120, 20], [30, 30, 160], [200, 255, 200]], D = [[90, 90, 255], [255, 90, 90], [90, 255, 90]];
{
  const r = rig();
  // die erste Palette steht sofort (nichts, wovon sie fließen könnte)
  r.flow.to(A);
  assert.equal(r.queue.size, 0);
  assert.deepEqual(r.done, [A]);
  r.flow.to(B);
  assert.equal(r.queue.size, 1, "one frame callback registered");
  let frames = 0;
  while (r.queue.size) {
    assert.ok(r.queue.size <= 1, "never more than one frame callback");
    r.frame();
    assert.ok(++frames < 200, "the loop ends on its own");
  }
  assert.ok(Math.abs(frames * 16 - DUR) <= 32, "takes DUR: " + frames * 16);
  assert.deepEqual(r.done[r.done.length - 1], B, "exact final state");
  assert.equal(r.flow.busy, false);
  assert.equal(r.flow.pending, false);
  // jeder Zwischenstand liegt zwischen den Enden (Helligkeit der ersten Farbe monoton)
  const Ls = r.applied.map((p) => rgb2oklab(p[0])[0]);
  for (let i = 1; i < Ls.length; i++) assert.ok(Ls[i] <= Ls[i - 1] + 0.006 || Ls[i] >= Ls[i - 1] - 0.006);
  assert.ok(r.applied.length > 40, "an intermediate state in every frame");
  // dieselbe Palette noch einmal: nichts passiert
  const n = r.done.length;
  r.flow.to(B.map((c) => c.slice()));
  assert.equal(r.queue.size, 0);
  assert.equal(r.done.length, n);
}
{
  // drei Sprünge in 300 ms: der letzte gewinnt, jeder startet vom sichtbaren Stand (kein Sprung zurück zur alten Farbe)
  const r = rig();
  r.flow.to(A);
  r.flow.to(B);
  for (let i = 0; i < 6; i++) r.frame();
  const seenB = r.applied[r.applied.length - 1];
  r.flow.to(C);
  assert.equal(r.queue.size, 1, "the old flow is unregistered, only the new one runs");
  r.frame();
  const first = r.applied[r.applied.length - 1];
  const step = Math.hypot(...rgb2oklab(first[0]).map((v, k) => v - rgb2oklab(seenB[0])[k]));
  assert.ok(step < 0.03, "the new flow starts from the visible state: step " + step.toFixed(4));
  for (let i = 0; i < 5; i++) r.frame();
  r.flow.to(D);
  assert.equal(r.queue.size, 1);
  let guard = 0;
  while (r.queue.size) {
    assert.ok(r.queue.size <= 1);
    r.frame();
    assert.ok(++guard < 200);
  }
  assert.deepEqual(r.done[r.done.length - 1], D, "the last song is shown at the end");
  assert.deepEqual(r.flow.shown, D);
  assert.equal(r.done.filter((p) => p !== A && p !== D && JSON.stringify(p) !== JSON.stringify(A) && JSON.stringify(p) !== JSON.stringify(D)).length, 0, "interrupted flows report no end");
  assert.equal(r.flow.pending, false, "no frame callback stays registered");
}
{
  // sehr viele Sprünge, in jedem Bild einer: nie mehr als eine Bildfunktion; danach kommt alles zur Ruhe
  const r = rig();
  const pals = [A, B, C, D];
  r.flow.to(A);
  for (let i = 0; i < 300; i++) {
    r.flow.to(pals[(i * 7 + 1) % 4]);
    assert.ok(r.queue.size <= 1);
    r.frame();
  }
  r.flow.to(C);
  let guard = 0;
  while (r.queue.size) r.frame(), assert.ok(++guard < 200);
  assert.deepEqual(r.flow.shown, C);
  assert.equal(r.queue.size, 0);
}
{
  // sofort (Fenster zu, „ruhig“): kein Fluss, Endstand gleich · settle bricht einen laufenden ab und meldet das Ende
  const r = rig();
  r.flow.to(A);
  r.flow.to(B, { instant: true });
  assert.equal(r.queue.size, 0);
  assert.deepEqual(r.done[r.done.length - 1], B);
  assert.equal(r.applied.length, 0, "no intermediate state");
  r.flow.to(C);
  r.frame();
  r.frame();
  r.flow.settle();
  assert.equal(r.queue.size, 0, "unregistered");
  assert.deepEqual(r.done[r.done.length - 1], C);
  assert.equal(r.flow.busy, false);
  r.flow.settle();
  assert.equal(r.done.filter((p) => JSON.stringify(p) === JSON.stringify(C)).length, 1, "settle without a flow does nothing");
  // danach fließt der nächste wieder von dort
  r.flow.to(D);
  assert.equal(r.queue.size, 1);
}

{
  // mit Mindestabstand (step): weniger Zwischenstände, dieselbe Dauer, derselbe Endstand, weiter nur eine Bildfunktion
  let t = 0, seq = 0;
  const queue = new Map(), applied = [], done = [];
  const flow = createFlow({ now: () => t, raf: (f) => (queue.set(++seq, f), seq), caf: (i) => queue.delete(i), apply: (p) => applied.push(p), done: (p) => done.push(p), step: 45 });
  flow.to(A);
  flow.to(B);
  let frames = 0;
  while (queue.size) {
    assert.ok(queue.size <= 1);
    t += 16;
    const run = [...queue.values()];
    queue.clear();
    run.forEach((f) => f());
    frames++;
  }
  assert.ok(Math.abs(frames * 16 - DUR) <= 32);
  assert.ok(applied.length >= 18 && applied.length <= 24, "about 20 colour steps: " + applied.length);
  assert.deepEqual(done[done.length - 1], B);
}

/* ---- 6) Richtung: weiter, zurück, gleicher Song */
{
  const trail = createTrail();
  assert.equal(trail("a"), 0, "the first song is not a change");
  assert.equal(trail("a"), 0, "same song again: nothing");
  assert.equal(trail("b"), 1);
  assert.equal(trail("c"), 1);
  assert.equal(trail("b"), -1, "back to the previous one");
  assert.equal(trail("a"), -1, "and one more back");
  assert.equal(trail("b"), 1, "forward again");
  assert.equal(trail(""), 0);
  assert.equal(trail("x"), 1);
  assert.equal(trail("b"), -1);
}

/* ---- 7) Kranz: legt sich zum Kreis, wächst wieder; in der Party erst auf der ersten Eins */
{
  const ring = createRing();
  assert.equal(ring.gain(5000), 1, "full swings without a change");
  ring.hit(10000);
  assert.equal(ring.gain(10000), 0);
  assert.equal(ring.gain(10000 + REST - 1), 0, "rests briefly");
  let last = 0;
  for (let t = 10000 + REST; t <= 10000 + REST + GROW; t += 16) {
    const g = ring.gain(t);
    assert.ok(g >= last && g <= 1, "grows monotonically");
    last = g;
  }
  assert.equal(ring.gain(10000 + REST + GROW + 1), 1);
  // Party mit Übergabe: bleibt unten bis zur ersten Eins
  ring.hit(20000, true);
  assert.equal(ring.gain(20000 + 1500), 0, "waits for the downbeat");
  assert.equal(ring.gain(20000 + 1800, true), 0, "the downbeat: grows from here");
  assert.ok(ring.gain(20000 + 1800 + GROW / 2) > 0.3);
  assert.equal(ring.gain(20000 + 1800 + GROW + 1), 1);
  // … höchstens aber MAX_WAIT (kein Taktraster): dann wächst er von selbst
  ring.hit(30000, true);
  assert.equal(ring.gain(30000 + MAX_WAIT - 10), 0);
  ring.gain(30000 + MAX_WAIT + 1);
  assert.equal(ring.gain(30000 + MAX_WAIT + GROW + 20), 1);
  // schnelles Springen: jeder Wechsel setzt neu an, am Ende steht wieder 1
  for (let k = 0; k < 5; k++) ring.hit(40000 + k * 200, k % 2 === 0);
  ring.gain(40000 + 800 + MAX_WAIT + 1);
  assert.equal(ring.gain(40000 + 800 + MAX_WAIT + GROW + 50), 1);
}

assert.deepEqual(mixPalette(A, B, 1), B);
assert.deepEqual(mixPalette(A, B, 0), A);
console.log("songshift: ok");
