// node tests/unit/localcover.test.js
// Gezeichnetes Cover für lokale Dateien (localcover.js): derselbe Name gibt dasselbe Bild, die Farben liegen so, dass
// der Farbauszug (color.js) zwei klar verschiedene Töne findet, und das Zeichnen läuft für jeden Namen durch –
// leer, Emoji, andere Schriften, sehr lang. Node hat keine Zeichenfläche: gezeichnet wird gegen eine Attrappe,
// die jeden Befehl aufschreibt.
const assert = require("assert");
const { load } = require("./load.js");
const { hashSeed, rng, coverPlan, planQuality, drawCover, initialsOf, MOTIFS, PAIRS } = load("localcover.js");
const { rgb2hsl, contrast } = load("hsl.js");

// Attrappe: schreibt Aufrufe und gesetzte Werte mit; Verläufe sind eigene kleine Objekte
function recCtx() {
  const log = [];
  const grad = (kind, args) => {
    const g = { kind, args, stops: [] };
    g.addColorStop = (o, c) => g.stops.push([o, c]);
    log.push(["gradient", kind, ...args]);
    return g;
  };
  const target = { log, letterSpacing: "0px", roundRect: (...a) => log.push(["roundRect", ...a]) };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "createLinearGradient" || k === "createRadialGradient") return (...a) => grad(k, a);
      return (...a) => void log.push([k, ...a]);
    },
    set(t, k, v) {
      log.push(["set " + String(k), typeof v === "object" ? v.kind + ":" + JSON.stringify(v.stops) : v]);
      t[k] = v;
      return true;
    },
  });
}
const finite = (log) => log.every((e) => e.slice(1).every((v) => typeof v !== "number" || Number.isFinite(v)));
const SCHEME = [[182, 156, 255], [124, 92, 255], [230, 222, 255]];
const hueGap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

// ---- Zahl aus dem Namen, feste Zufallsfolge
assert.strictEqual(hashSeed("regen|diekometen"), hashSeed("regen|diekometen"));
assert.notStrictEqual(hashSeed("regen|diekometen"), hashSeed("regen|diekometem"));
assert.strictEqual(hashSeed(""), 0x811c9dc5);
{
  const a = rng(7), b = rng(7);
  for (let i = 0; i < 20; i++) {
    const v = a();
    assert.strictEqual(v, b());
    assert.ok(v >= 0 && v < 1);
  }
}

// ---- gleicher Name → gleicher Plan und gleiche Zeichenbefehle
const NAMES = [
  ["Regen", "Die Kometen"], ["Kalte Hände", "Nordlicht"], ["Local Song", "Mirage Ensemble"], ["Glashaus", "Mara Lind"], ["Zwischenspiel", ""],
  ["", ""], ["🔥🔥🔥", ""], ["晴天", "周杰"], ["Ночь", "Группа Ветер"], ["مساء الخير", "فرقة"], ["x".repeat(400), "y".repeat(300)], ["A", "B"],
];
for (const [title, artist] of NAMES) {
  const seed = title.toLowerCase() + "|" + artist.toLowerCase();
  const p1 = coverPlan(seed, SCHEME, { title, artist }), p2 = coverPlan(seed, SCHEME, { title, artist });
  assert.deepStrictEqual(p1, p2, "Plan stabil: " + title);
  assert.ok(MOTIFS.includes(p1.motif));
  const c1 = recCtx(), c2 = recCtx();
  drawCover(c1, p1, 640, "Outfit, sans-serif");
  drawCover(c2, p2, 640, "Outfit, sans-serif");
  assert.deepStrictEqual(c1.log, c2.log, "Zeichnung stabil: " + title);
  assert.ok(c1.log.length > 12, "es wird wirklich gezeichnet: " + title);
  assert.ok(finite(c1.log), "keine NaN/Infinity: " + title);
  // auch klein (Listen) und ohne roundRect (ältere Umgebungen)
  const small = recCtx();
  small.roundRect = undefined;
  drawCover(small, p1, 48, "sans-serif");
  assert.ok(finite(small.log));
  // alle Formen liegen im oder am Bild (kein Motiv irgendwo im Nichts)
  for (const s of p1.shapes) {
    const xs = s.pts ? s.pts.map((q) => q[0]) : [s.x], ys = s.pts ? s.pts.map((q) => q[1]) : [s.y];
    assert.ok(Math.min(...xs) >= -0.1 && Math.max(...xs) <= 1.1 && Math.min(...ys) >= -0.1 && Math.max(...ys) <= 1.1, "Form im Bild: " + p1.motif);
  }
  // Beschriftung: höchstens zwei Zeichen als Initialen, gekürzter Titel
  assert.ok(Array.from(p1.initials).length <= 2);
  assert.ok(Array.from(p1.title).length <= 24 && Array.from(p1.artist).length <= 30);
}
// verschiedene Namen → verschiedene Bilder (nicht alle gleich)
{
  const plans = NAMES.map(([t, a]) => coverPlan(t.toLowerCase() + "|" + a.toLowerCase(), SCHEME, { title: t, artist: a }));
  assert.ok(new Set(plans.map((p) => p.colors.mid.join())).size >= 6, "mehrere Farbpaare");
  assert.ok(new Set(plans.map((p) => p.motif)).size >= 4, "mehrere Motive");
}
// Initialen
assert.strictEqual(initialsOf("Mirage Ensemble", "Local Song"), "ME");
assert.strictEqual(initialsOf("", "Kalte Hände"), "KH");
assert.strictEqual(initialsOf("The Lanterns", "x"), "L");
assert.strictEqual(initialsOf("Nordlicht", ""), "N");
assert.strictEqual(initialsOf("周杰", "晴天"), "周");
assert.strictEqual(initialsOf("", "🔥🔥🔥"), "");
assert.strictEqual(initialsOf("", ""), "");
assert.strictEqual(initialsOf("AC/DC", ""), "AD");
assert.strictEqual(initialsOf("élan vital", ""), "ÉV");
// ohne Initialen (nur Emoji): das Motiv rückt in die Mitte, keine Schriftzeile für Initialen
{
  const p = coverPlan("🔥|", SCHEME, { title: "🔥🔥🔥", artist: "" });
  const c = recCtx();
  drawCover(c, p, 640, "sans-serif");
  assert.strictEqual(c.log.filter((e) => e[0] === "fillText").length, 1, "nur die Titelzeile");
}

// ---- Farben: über viele Namen und mehrere Schemata
const SCHEMES = [SCHEME, [[30, 215, 96], [20, 120, 60], [200, 255, 220]], [[240, 240, 240], [120, 120, 120], [255, 255, 255]], [[255, 90, 60], [140, 30, 20], [255, 220, 200]], null];
const motifs = {}, pairs = new Set();
for (let i = 0; i < 600; i++) {
  const p = coverPlan("song " + i + "|artist " + (i % 37), SCHEMES[i % SCHEMES.length], { title: "Song " + i, artist: "Artist" });
  const q = planQuality(p);
  motifs[p.motif] = (motifs[p.motif] || 0) + 1;
  pairs.add(Math.round(rgb2hsl(p.colors.mid)[0] / 20));
  // der Farbauszug verlangt für den Partner mehr als 28° Abstand und etwas Sättigung
  assert.ok(q.hueGap > 30, `Farbabstand ${q.hueGap.toFixed(0)}° (${i})`);
  assert.ok(q.sat.every((s) => s > 0.4), "satt genug für den Farbauszug");
  // weder fast schwarz noch fast weiß: beide Bereiche wertet der Farbauszug ab
  assert.ok(q.light.every((l) => l > 0.14 && l < 0.9), "Helligkeit im brauchbaren Bereich");
  // Schrift lesbar: auf dem dunklen Grund sehr gut, auf dem helleren Verlauf mindestens wie große Schrift (3 : 1)
  assert.ok(q.inkOnDeep >= 7, "Schrift auf dunklem Grund");
  assert.ok(q.inkOnMid >= 3, "Schrift auf dem Verlauf: " + q.inkOnMid.toFixed(2));
  assert.ok(contrast(p.colors.accent, p.colors.deep) >= 3, "Motiv hebt sich vom Grund ab");
  // kein Braun/Oliv als Grund (dunkles Orange bis Gelbgrün)
  const h = rgb2hsl(p.colors.mid)[0];
  assert.ok(!(h > 40 && h < 110), "kein brauner Grund: " + h.toFixed(0));
}
// alle Motive kommen vor, keines beherrscht das Feld
for (const m of MOTIFS) assert.ok(motifs[m] > 600 / MOTIFS.length / 2.5 && motifs[m] < (600 / MOTIFS.length) * 2, `Motiv ${m}: ${motifs[m]}`);
assert.ok(pairs.size >= 8, "viele verschiedene Grundtöne");
// Farbpaare selbst: genug Abstand
for (const [a, b] of PAIRS) assert.ok(hueGap(a, b) >= 34, `Paar ${a}/${b}`);
// „Geschmack“ des Schemas: der Grundton nahe am Akzent des Schemas kommt öfter dran als mit einem fremden Schema
{
  const count = (scheme) => {
    let n = 0;
    for (let i = 0; i < 1500; i++) if (hueGap(rgb2hsl(coverPlan("s" + i, scheme, {}).colors.deep)[0], 162) < 8) n++;
    return n;
  };
  assert.ok(count([[30, 215, 140], [0, 0, 0], [0, 0, 0]]) > count([[255, 60, 200], [0, 0, 0], [0, 0, 0]]) * 1.3, "grünes Schema: mehr grüne Cover");
}
// ein blasses Schema bekommt keine Neonfarben, ein kräftiges kräftige
{
  const sat = (scheme) => rgb2hsl(coverPlan("gleich", scheme, {}).colors.accent)[1];
  assert.ok(sat([[150, 150, 160], [0, 0, 0], [0, 0, 0]]) < sat([[255, 0, 200], [0, 0, 0], [0, 0, 0]]));
}

console.log("localcover ok");
