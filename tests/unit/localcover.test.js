// node tests/unit/localcover.test.js
// Gezeichnetes Cover für lokale Dateien (localcover.js): derselbe Name gibt dasselbe Bild, die Farben liegen so, dass
// der Farbauszug (color.js) zwei klar verschiedene Töne findet, jedes der zwölf Layouts kommt vor, die Genre-Familie
// lenkt die Wahl (ohne sie festzunageln), das Tempo den Rhythmus, und das Zeichnen läuft für jeden Namen durch –
// leer, Emoji, andere Schriften, sehr lang. Node hat keine Zeichenfläche: gezeichnet wird gegen eine Attrappe,
// die jeden Befehl aufschreibt (wahlweise mit einer messenden measureText, damit Einpassen und Umbruch laufen).
const assert = require("assert");
const { load } = require("./load.js");
const { hashSeed, rng, coverPlan, planQuality, drawCover, initialsOf, splitLines, MOTIFS, LAYOUTS, POOLS, PAIRS } = load("localcover.js");
const { rgb2hsl, contrast } = load("hsl.js");

// Attrappe: schreibt Aufrufe und gesetzte Werte mit; Verläufe sind eigene kleine Objekte.
// measure: measureText liefert eine Breite (Zeichen × 0,6 × Schriftgröße) – sonst undefined wie eine alte Umgebung
function recCtx(measure = false) {
  const log = [];
  const grad = (kind, args) => {
    const g = { kind, args, stops: [] };
    g.addColorStop = (o, c) => g.stops.push([o, c]);
    log.push(["gradient", kind, ...args]);
    return g;
  };
  const target = { log, letterSpacing: "0px", font: "10px x", roundRect: (...a) => log.push(["roundRect", ...a]) };
  if (measure) target.measureText = (s) => ({ width: Array.from(String(s)).length * 0.6 * parseFloat(String(target.font).split(" ")[1]) });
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
const FAMILIES = ["rave", "rock", "bass", "chill", "pop"];
// Lage einer Form prüfen: Mitte im Bild, Ausläufer (Strahlen, Streifen) höchstens etwas darüber hinaus
function shapeOk(s) {
  const pts = s.pts || (s.t === "line" ? [[s.x1, s.y1], [s.x2, s.y2]] : [[s.x, s.y]]);
  for (const [x, y] of pts) if (!(Number.isFinite(x) && Number.isFinite(y) && x >= -0.8 && x <= 2.3 && y >= -0.8 && y <= 2.3)) return false;
  if (s.t === "circle" || s.t === "arc") return s.x >= 0 && s.x <= 1 && s.y >= 0 && s.y <= 1 && s.r > 0;
  return true;
}
// Schrift: Bezugspunkt im Bild, eingepasste Breite bleibt im Bild
function textOk(t) {
  if (!(t.x >= 0 && t.x <= 1 && t.y >= 0 && t.y <= 1 && t.max > 0 && t.max <= 0.9 && t.size > 0)) return false;
  if (t.rot) return true;
  return t.align === "left" ? t.x + t.max <= 1.001 : t.x - t.max / 2 >= -0.001 && t.x + t.max / 2 <= 1.001;
}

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
assert.strictEqual(MOTIFS, LAYOUTS);
assert.strictEqual(LAYOUTS.length, 12);
for (const f of FAMILIES) assert.ok(POOLS[f].length >= 4 && POOLS[f].every((l) => LAYOUTS.includes(l)), "Pool " + f);
// Zeilen fürs Plakat: höchstens n, keine Wörter verloren
assert.deepStrictEqual(splitLines("Sommer in der Stadt", 3).join(" "), "Sommer in der Stadt");
assert.ok(splitLines("Sommer in der Stadt", 3).length === 3);
assert.deepStrictEqual(splitLines("Glashaus", 3), ["Glashaus"]);
assert.ok(splitLines("a b c d e f g h", 2).length === 2);

// ---- gleicher Name → gleicher Plan und gleiche Zeichenbefehle, für jede Familie und mit Tempo
const NAMES = [
  ["Regen", "Die Kometen"], ["Kalte Hände", "Nordlicht"], ["Local Song", "Mirage Ensemble"], ["Glashaus", "Mara Lind"], ["Zwischenspiel", ""],
  ["", ""], ["🔥🔥🔥", ""], ["晴天", "周杰"], ["Ночь", "Группа Ветер"], ["مساء الخير", "فرقة"], ["x".repeat(400), "y".repeat(300)], ["A", "B"],
  ["Supercalifragilisticexpialidocious Remix (Extended Club Mix)", "DJ Nova"], ["ลมหนาว", "วง"],
];
const seen = new Set();
for (const fam of ["", ...FAMILIES]) {
  for (const [i, [title, artist]] of NAMES.entries()) {
    const seed = title.toLowerCase() + "|" + artist.toLowerCase() + "|" + fam;
    const text = { title, artist, family: fam, bpm: [0, 90, 128, 174][i % 4] };
    const p1 = coverPlan(seed, SCHEME, text), p2 = coverPlan(seed, SCHEME, text);
    assert.deepStrictEqual(p1, p2, "Plan stabil: " + title);
    assert.ok(LAYOUTS.includes(p1.layout));
    seen.add(p1.layout);
    for (const measure of [false, true]) {
      const c1 = recCtx(measure), c2 = recCtx(measure);
      drawCover(c1, p1, 640, "Outfit, sans-serif");
      drawCover(c2, p2, 640, "Outfit, sans-serif");
      assert.deepStrictEqual(c1.log, c2.log, "Zeichnung stabil: " + title);
      assert.ok(c1.log.length > 12, "es wird wirklich gezeichnet: " + title);
      assert.ok(finite(c1.log), "keine NaN/Infinity: " + p1.layout + " " + title);
      // jede Schrift endet in einer Zeichnung mit Breitenbegrenzung, und jedes save hat sein restore
      const fills = c1.log.filter((e) => e[0] === "fillText" || e[0] === "strokeText");
      assert.ok(fills.every((e) => Number.isFinite(e[4]) && e[4] > 0), "Breite begrenzt: " + p1.layout);
      assert.strictEqual(c1.log.filter((e) => e[0] === "save").length, c1.log.filter((e) => e[0] === "restore").length);
      // gemessen: keine Schrift breiter als erlaubt (die Attrappe misst Zeichen × 0,6 × Größe)
      if (measure) {
        let font = 0;
        for (const e of c1.log) {
          if (e[0] === "set font") font = parseFloat(String(e[1]).split(" ")[1]);
          if (e[0] === "fillText" || e[0] === "strokeText") assert.ok(Array.from(e[1]).length * 0.6 * font <= e[4] * 1.001 || font <= 1, `Schrift passt: ${p1.layout} „${e[1].slice(0, 20)}“`);
        }
      }
    }
    // klein (Listen) und ohne roundRect (ältere Umgebungen): läuft, ohne Körnung
    const small = recCtx();
    small.roundRect = undefined;
    drawCover(small, p1, 48, "sans-serif");
    assert.ok(finite(small.log));
    assert.ok(!small.log.some((e) => e[0] === "fillRect" && e[3] === 1 && e[4] === 1), "keine Körnung bei 48 px");
    for (const s of p1.shapes) assert.ok(shapeOk(s), "Form im Bild: " + p1.layout + " " + JSON.stringify(s).slice(0, 80));
    for (const t of p1.texts) assert.ok(textOk(t), "Schrift im Bild: " + p1.layout + " " + JSON.stringify(t).slice(0, 100));
    // Beschriftung: höchstens zwei Zeichen als Initialen, gekürzter Titel
    assert.ok(Array.from(p1.initials).length <= 2);
    assert.ok(Array.from(p1.title).length <= 24 && Array.from(p1.artist).length <= 30);
  }
}
assert.ok(seen.size >= 10, "viele Layouts bei den Testnamen: " + [...seen]);
// verschiedene Namen → verschiedene Bilder
{
  const plans = NAMES.map(([t, a]) => coverPlan(t.toLowerCase() + "|" + a.toLowerCase(), SCHEME, { title: t, artist: a }));
  assert.ok(new Set(plans.map((p) => p.colors.mid.join())).size >= 6, "mehrere Farbpaare");
  assert.ok(new Set(plans.map((p) => p.layout)).size >= 5, "mehrere Layouts");
}
// ein langer Titel bricht bei einem Layout mit Umbruch auf zwei Zeilen um, statt winzig zu werden
{
  let p = null;
  for (let i = 0; i < 400 && !p; i++) {
    const q = coverPlan("lang" + i, SCHEME, { title: "Supercalifragilistic Expialidocious Extended", artist: "DJ" });
    if (q.layout === "blobs") p = q;
  }
  assert.ok(p, "Farbwolken gefunden");
  const c = recCtx(true);
  drawCover(c, p, 640, "sans-serif");
  const lines = c.log.filter((e) => e[0] === "fillText").map((e) => e[1]);
  assert.ok(lines.includes("supercalifragilistic expialidocious") === false && lines.length >= 3, "auf zwei Zeilen umgebrochen: " + lines.join(" / "));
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
// ohne jeden Namen (nur Emoji oder leer): nie ein Layout, das von Schrift lebt, und gar keine Schrift
for (let i = 0; i < 200; i++) {
  const p = coverPlan("leer" + i, SCHEME, { title: i % 2 ? "🔥🔥🔥" : "", artist: "", family: FAMILIES[i % 5] });
  assert.ok(!["poster", "echo", "stripes"].includes(p.layout), "kein Schrift-Layout ohne Namen: " + p.layout);
  assert.strictEqual(p.texts.length, 0, "keine Schrift ohne Namen: " + p.layout);
}

// ---- Familie lenkt, legt aber nicht fest; Tempo gibt den Rhythmus
{
  for (const f of FAMILIES) {
    const count = {};
    let inPool = 0;
    for (let i = 0; i < 600; i++) {
      const p = coverPlan("fam " + i, SCHEME, { title: "Song " + i, artist: "Artist", family: f });
      count[p.layout] = (count[p.layout] || 0) + 1;
      if (POOLS[f].includes(p.layout)) inPool++;
      assert.strictEqual(p.family, f);
    }
    assert.ok(inPool / 600 > 0.75 && inPool / 600 < 0.97, `${f}: meist aus dem Pool (${inPool})`);
    for (const l of POOLS[f]) assert.ok(count[l] > 30, `${f}: ${l} kommt vor (${count[l]})`);
    assert.ok(Object.keys(count).length > POOLS[f].length, `${f}: auch Layouts außerhalb des Pools`);
  }
  // unbekannte Familie: wie ohne
  assert.deepStrictEqual(coverPlan("x", SCHEME, { title: "a", family: "jazzpunk" }).layout, coverPlan("x", SCHEME, { title: "a" }).layout);
  // die Familie bevorzugt ihre Farbpaare: Rock bekommt öfter Rot als Chill
  const red = (f) => {
    let n = 0;
    for (let i = 0; i < 800; i++) {
      const h = rgb2hsl(coverPlan("rot " + i, null, { title: "t", family: f }).colors.deep)[0];
      if (h > 320 || h < 30) n++;
    }
    return n;
  };
  assert.ok(red("rock") > red("chill") * 1.5, "Rock: mehr rote Grundtöne");
  // Tempo: dieselbe Datei, langsam und schnell – im Synthwave-Bild andere Zahl von Schlitzen
  let seed = "";
  for (let i = 0; i < 500 && !seed; i++) if (coverPlan("tempo" + i, SCHEME, { title: "t", family: "rave" }).layout === "synth") seed = "tempo" + i;
  assert.ok(seed, "Synthwave gefunden");
  const slow = coverPlan(seed, SCHEME, { title: "t", family: "rave", bpm: 80 }), fast = coverPlan(seed, SCHEME, { title: "t", family: "rave", bpm: 160 });
  assert.strictEqual(slow.layout, "synth");
  assert.ok(fast.shapes.length > slow.shapes.length, "schneller = mehr Schlitze");
  assert.deepStrictEqual(slow.colors, fast.colors, "Tempo ändert die Farben nicht");
}

// ---- Farben: über viele Namen, Schemata und Familien
const SCHEMES = [SCHEME, [[30, 215, 96], [20, 120, 60], [200, 255, 220]], [[240, 240, 240], [120, 120, 120], [255, 255, 255]], [[255, 90, 60], [140, 30, 20], [255, 220, 200]], null];
const layouts = {}, pairs = new Set();
for (let i = 0; i < 600; i++) {
  const p = coverPlan("song " + i + "|artist " + (i % 37), SCHEMES[i % SCHEMES.length], { title: "Song " + i, artist: "Artist", family: i % 7 ? "" : FAMILIES[i % 5] });
  const q = planQuality(p);
  if (!p.family) layouts[p.layout] = (layouts[p.layout] || 0) + 1;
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
  // dunkle Schrift auf Akzent (Etikett der Platte) und auf heller Schrift (Klebeband) lesbar
  assert.ok(contrast(p.colors.night, p.colors.ink) >= 7, "dunkle Schrift auf hellem Band");
  // kein Braun/Oliv als Grund (dunkles Orange bis Gelbgrün)
  const h = rgb2hsl(p.colors.mid)[0];
  assert.ok(!(h > 40 && h < 110), "kein brauner Grund: " + h.toFixed(0));
}
// ohne Familie: alle Layouts kommen vor, keines beherrscht das Feld
{
  const n = Object.values(layouts).reduce((a, b) => a + b, 0);
  for (const m of LAYOUTS) assert.ok(layouts[m] > n / LAYOUTS.length / 2.5 && layouts[m] < (n / LAYOUTS.length) * 2, `Layout ${m}: ${layouts[m]}`);
}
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
