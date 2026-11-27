// node tests/unit/singalong.test.js
// Mitsing-Hilfe (src/singalong.js): Pausen erkennen (Intro, Zwischenspiel), Einzähler-Marken genau auf den Schlägen
// vor dem ersten Wort (aus einem künstlichen Schlagraster), ohne bekannte Phase keiner, ohne Schlagliste aus dem
// Tempo; die nächste Zeile hellt früher auf; gehaltene Wörter; und der Läufer setzt Klassen nur beim Überschreiten
// der Schwellen.
const assert = require("assert");
const { load } = require("./load.js");
const { planSing, countMarks, heldAt, createSing, GAP_MS, READ_MS, FAST_MS, HELD_MS } = load("singalong.js");
const { buildHand } = require("./fixtures/hand-songs.js");

const grid = (bpm, to, phase = 0) => {
  const out = [];
  for (let t = phase; t <= to; t += 60000 / bpm) out.push({ t: t / 1000 });
  return out;
};

/* ---- Marken: auf den Schlägen vor dem Einsatz */
{
  // 120 BPM (500 ms), Einsatz genau auf einem Schlag (10 s): vier Marken auf den vier Schlägen davor
  const d = { beats: grid(120, 30000) };
  const m = countMarks(10000, 2000, d);
  assert.deepEqual(m.at, [8000, 8500, 9000, 9500]);
  assert.equal(m.per, 500);
  assert.equal(m.src, "beats");
  // Auftakt zwischen zwei Schlägen (10,2 s): die letzte Marke ist der Schlag direkt davor
  assert.deepEqual(countMarks(10200, 2000, d).at, [8500, 9000, 9500, 10000]);
  // ein Schlag knapp vor dem Einsatz (60 ms) gehört zum Einsatz selbst
  assert.deepEqual(countMarks(10060, 2000, d).at, [8000, 8500, 9000, 9500]);
  // Raster mit Versatz: die Marken liegen auf dem Raster, nicht auf runden Zeiten
  assert.deepEqual(countMarks(10130, 2000, { beats: grid(120, 30000, 130) }).at, [8130, 8630, 9130, 9630]);
  // langsam (60 BPM): vier Schläge passen nicht in eine Pause von 4,2 s – drei Marken
  const slow = countMarks(10000, 5800, { beats: grid(60, 30000) });
  assert.deepEqual(slow.at, [7000, 8000, 9000]);
  // sehr schnell (200 BPM, 300 ms): jeder zweite Schlag
  const fast = countMarks(12000, 2000, { beats: grid(200, 30000) });
  assert.equal(fast.per, 600);
  assert.deepEqual(fast.at, [9600, 10200, 10800, 11400]);
  for (const x of [m, slow, fast]) {
    assert.ok(x.at.length === 3 || x.at.length === 4);
    for (let k = 1; k < x.at.length; k++) assert.ok(x.at[k] > x.at[k - 1]);
  }
  // Pause zu kurz: kein Einzähler
  assert.equal(countMarks(10000, 10000 - GAP_MS + 1, d), null);
  // geschätztes Raster ohne bekannte Phase: keiner; mit bekannter Phase: ja
  assert.equal(countMarks(10000, 2000, { beats: grid(120, 30000), synthetic: true, phaseKnown: false, bpm: 120 }), null);
  assert.equal(countMarks(10000, 2000, { beats: grid(120, 30000), synthetic: true, phaseKnown: false }, { bpm: 120 }), null, "auch nicht aus dem Tempo");
  assert.ok(countMarks(10000, 2000, { beats: grid(120, 30000), synthetic: true, phaseKnown: true }));
  // ohne Schlagliste: aus dem Tempo, vom Einsatz zurückgezählt
  const tm = countMarks(10000, 2000, null, { bpm: 100 });
  assert.equal(tm.src, "tempo");
  assert.deepEqual(tm.at, [7600, 8200, 8800, 9400]);
  assert.equal(countMarks(10000, 2000, null), null, "weder Schläge noch Tempo");
  assert.equal(countMarks(10000, 2000, { beats: [] }, { bpm: 0 }), null);
  // Raster mit Loch vor dem Einsatz (Tempowechsel, Stille): lieber nichts als falsche Marken
  const holes = grid(120, 30000).filter((b) => b.t < 8.2 || b.t > 9.3);
  assert.equal(countMarks(10000, 2000, { beats: holes }), null);
  // unbrauchbare Schlagabstände
  assert.equal(countMarks(10000, 2000, { beats: grid(20, 30000) }), null);
}

/* ---- Plan: Pausen, Vorlesen, Reihenfolge */
{
  const s = buildHand("countin");
  const d = { beats: s.beats };
  const plan = planSing(s.lines, s.words, d);
  // sortiert, jede Zeile höchstens einmal
  for (let k = 1; k < plan.length; k++) assert.ok(plan[k].onset > plan[k - 1].onset);
  const long = plan.filter((e) => e.long);
  // Intro (16 s) und das lange Zwischenspiel vor dem letzten Refrain
  assert.equal(long.length, 2, "zwei lange Pausen: " + long.map((e) => e.i));
  assert.equal(long[0].i, 0);
  assert.equal(s.kinds[long[1].i], "chorus");
  assert.equal(s.kinds[long[1].i - 1], "verse");
  for (const e of long) {
    assert.ok(e.marks, "Einzähler in der langen Pause");
    assert.equal(e.marks.at.length, 4);
    // jede Marke liegt auf einem Schlag des Rasters, die letzte genau einen Schlag vor dem ersten Wort
    for (const t of e.marks.at) assert.ok(s.beats.some((b) => Math.abs(b.t * 1000 - t) < 1), "Marke neben dem Raster: " + t);
    assert.ok(Math.abs(e.onset - e.marks.at[3] - 500) <= 1, "letzte Marke einen Schlag vor dem Einsatz");
    assert.ok(e.from < e.marks.at[0] && e.from < e.onset - GAP_MS + 1000, "die Zeile ist die ganze Pause über die nächste");
  }
  // die übrigen Zeilen hellen READ_MS vorher auf (nie vor dem Ende der Zeile davor), ohne Marken
  const read = plan.filter((e) => !e.long);
  assert.ok(read.length >= 8);
  for (const e of read) {
    assert.equal(e.marks, null);
    assert.ok(e.onset - e.from <= READ_MS && e.onset - e.from > 0);
  }
  // ohne Phase: Pausen bleiben erkannt (Vorlesen), aber kein Einzähler
  const noPhase = planSing(s.lines, s.words, { beats: s.beats, synthetic: true, phaseKnown: false });
  assert.equal(noPhase.filter((e) => e.long).length, 2);
  assert.ok(noPhase.every((e) => !e.marks));
  // ohne Wortzeiten (nur Zeilenzeiten) und ohne Analyse: Pausen aus den Zeilen, kein Einzähler; mit Tempo doch
  const bare = planSing(s.lines, [], null);
  assert.equal(bare.filter((e) => e.long).length, 2);
  assert.ok(bare.every((e) => !e.marks));
  assert.equal(planSing(s.lines, [], null, { bpm: 120 }).filter((e) => e.marks?.src === "tempo").length, 2);
  // ♪-Zeilen, leere Zeilen und Hintergrundgesang sind kein Einsatz
  const L = [{ t: 0, text: "♪" }, { t: 9000, text: "First line here" }, { t: 11000, text: "(ooh)", bg: true }, { t: 12000, text: "" }, { t: 20000, text: "After the break" }];
  const p2 = planSing(L, [], { beats: grid(120, 40000) });
  assert.deepEqual(p2.map((e) => e.i), [1, 4]);
  assert.ok(p2[0].long && p2[1].long && p2[1].marks);
  // schneller Rap: Zeilen dichter als FAST_MS hellen nicht eigens auf
  const rap = Array.from({ length: 10 }, (_, k) => ({ t: 1000 + k * (FAST_MS - 600), text: "fast line number " + k }));
  assert.equal(planSing(rap, [], null).length, 0);
  assert.deepEqual(planSing([], [], null), []);
  assert.deepEqual(planSing(null, null, null), []);
}

/* ---- Gehaltene Wörter (normaler Stil): nur mit echten Wortzeiten, ab HELD_MS */
{
  const ws = [{ text: "Hold", a: 0, b: 300 }, { text: "me", a: 350, b: 600 }, { text: "close", a: 650, b: 2400 }];
  assert.deepEqual(heldAt(ws), [2]);
  const est = ws.map((w) => ({ ...w, est: true }));
  est.est = true;
  assert.deepEqual(heldAt(est), [], "geschätzte Wortzeiten wissen nichts von gehaltenen Tönen");
  assert.deepEqual(heldAt([{ text: "a", a: 0, b: 300 }, { text: "b", a: 350, b: 600 }, { text: "c", a: 650, b: 650 + HELD_MS - 200 }]), [], "zu kurz für den Strich");
  assert.deepEqual(heldAt([]), []);
  assert.deepEqual(heldAt(null), []);
}

/* ---- Läufer: Klassen nur beim Überschreiten, Marken füllen sich auf den Schlägen, aus = alles weg */
{
  let made = 0, writes = 0;
  const mk = () => {
    const set = new Set(), kids = [];
    const e = {
      set, kids, removed: false,
      classList: {
        add: (...c) => c.forEach((x) => (writes++, set.add(x))), remove: (...c) => c.forEach((x) => (writes++, set.delete(x))), contains: (c) => set.has(c),
        toggle: (c, on) => (writes++, on ? set.add(c) : set.delete(c)),
      },
      setAttribute: () => {}, append: (k) => kids.push(k), appendChild: (k) => (kids.push(k), k), remove: () => (e.removed = true),
    };
    e.ownerDocument = { createElement: () => (made++, mk()) };
    return e;
  };
  const s = buildHand("countin");
  const plan = planSing(s.lines, s.words, { beats: s.beats });
  const lines = s.lines.map(mk), root = mk();
  const sing = createSing();
  sing.set(plan);
  const e0 = plan[0], M = e0.marks.at;
  // aus: nichts
  sing.tick(M[0], lines, false, root);
  assert.ok(!root.set.has("is-sing") && !lines[0].set.has("is-sa-next") && made === 0);
  // an, früh im Intro: die erste Zeile ist „die nächste“, die Marken stehen bereit, aber noch unsichtbar
  sing.tick(e0.from + 10, lines, true, root);
  assert.ok(root.set.has("is-sing") && lines[0].set.has("is-sa-next") && lines[0].set.has("is-sa-long"));
  const box = lines[0].kids[0];
  assert.ok(box && box.kids.length === 4 && !box.set.has("is-in"));
  // dieselbe Stelle noch einmal (nächstes Bild): kein einziger Klassenwechsel, kein neues Element
  const w0 = writes, m0 = made;
  for (let k = 0; k < 50; k++) sing.tick(e0.from + 10 + k, lines, true, root);
  assert.equal(writes, w0, "Klassen ohne Schwelle geschrieben");
  assert.equal(made, m0);
  // zwei Schläge vor der ersten Marke: sichtbar, noch leer
  sing.tick(M[0] - 2 * e0.marks.per + 5, lines, true, root);
  assert.ok(box.set.has("is-in") && box.kids.every((d) => !d.set.has("is-on")));
  // je Schlag füllt sich eine Marke – genau ab dem Schlag
  for (let k = 0; k < 4; k++) {
    sing.tick(M[k] - 1, lines, true, root);
    assert.equal(box.kids.filter((d) => d.set.has("is-on")).length, k, "vor Schlag " + k);
    sing.tick(M[k], lines, true, root);
    assert.equal(box.kids.filter((d) => d.set.has("is-on")).length, k + 1, "auf Schlag " + k);
    assert.ok(box.kids[k].set.has("is-on"));
  }
  // kurz nach dem Einsatz: Marken blenden aus, dann räumt der Läufer auf und nimmt die nächste Zeile
  sing.tick(e0.onset + 150, lines, true, root);
  assert.ok(!box.set.has("is-in"));
  sing.tick(plan[1].from + 1, lines, true, root);
  assert.ok(box.removed && !lines[0].set.has("is-sa-next") && lines[plan[1].i].set.has("is-sa-next") && !lines[plan[1].i].set.has("is-sa-long"));
  // Rücksprung ins Intro: wieder die erste Zeile, Marken wieder leer
  sing.tick(M[0] - 100, lines, true, root);
  assert.ok(lines[0].set.has("is-sa-next") && !lines[plan[1].i].set.has("is-sa-next"));
  assert.ok(lines[0].kids[1].kids.every((d) => !d.set.has("is-on")));
  // ausgeschaltet mitten im Einzähler: alles weg
  sing.tick(M[1], lines, false, root);
  assert.ok(!root.set.has("is-sing") && !lines[0].set.has("is-sa-next") && lines[0].kids[1].removed);
  // neuer Plan (neuer Song): nichts bleibt hängen
  sing.tick(M[1], lines, true, root);
  sing.set(null);
  assert.ok(!lines[0].set.has("is-sa-next"));
  sing.tick(M[1], lines, true, root);
  assert.ok(!lines.some((l) => l.set.has("is-sa-next")));
}

console.log("singalong: Pausen, Marken auf den Schlägen, ohne Phase keiner, Läufer, ok");
