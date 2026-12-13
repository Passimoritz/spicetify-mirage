// node tests/unit/director.test.js
// Lichtregie auf künstlichen Songs mit bekanntem Aufbau (songshapes.js): erkennt sie die Teile, liegen alle
// Wechsel auf einer Eins und der Drop auf seinem Schlag, sind Breaks ruhiger, stimmt das Zeitgefühl
// (halbes Tempo im Trap-Break, doppeltes im Drum-&-Bass-Drop) – und nimmt „Keine Blitze“ alles Blitzende heraus?
const assert = require("assert");
const { load } = require("./load.js");
const { planSong, cue, grade, avoidOf, STYLE, LOOK, RIG_P, COL_P } = load("director.js");
const { songMap } = load("songmap.js");
const { DROP_PAL } = load("scenarios.js");
const { createShow } = load("show.js");
const { createFlashCap } = load("flashcap.js");
const { shaped } = require("./songshapes.js");

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const SONGS = [["edm", "edm"], ["rock", "rock"], ["ballad", "ballad"], ["trap", "trap"], ["dnb", "dnb"]];
const kinds = (p) => p.parts.map((x) => x.kind);
const partAt = (p, kind, n = 0) => p.parts.filter((x) => x.kind === kind)[n];
const mid = (x) => (x.t0 + x.t1) / 2 + 0.01;

for (const [name, key] of SONGS) {
  const d = shaped(name), M = songMap(d), plan = planSong(d, key);
  assert.ok(plan, name + ": no plan");
  // ---- erkannte Teile = gebauter Aufbau (bis auf Aufbau-Takte, die die Regie von langen Strophen abteilt)
  for (const t of d.truth) {
    const c = cue(plan, (t.t0 + t.t1) / 2, {});
    const ok = c.kind === t.kind || (t.kind === "verse" && c.kind === "pre") || (t.kind === "drop" && c.kind === "chorus");
    assert.ok(ok, `${name}: expected ${t.kind} at ${t.t0.toFixed(1)} s, planned ${c.kind}`);
  }
  // ---- jeder Wechsel auf einer Eins; ein Drop genau auf seinem Schlag
  const bars = d.bars.map((b) => b.t), beats = d.beats.map((b) => b.t);
  for (const p of plan.parts.slice(1)) {
    if (p.drop) {
      assert.ok(beats.some((b) => near(b, p.t0)), `${name}: drop at ${p.t0} is not on a beat`);
      assert.ok(M.drops.some((t) => near(t, p.t0)), `${name}: part at ${p.t0} is not a detected drop`);
    } else assert.ok(bars.some((b) => near(b, p.t0)), `${name}: change at ${p.t0.toFixed(3)} is not on a downbeat`);
  }
  // die erkannten Drops liegen auf der Eins des gebauten Höhepunkts (nicht einen Schlag früher)
  for (const t of M.drops) assert.ok(d.truth.some((x) => near(x.t0, t, 0.01)), `${name}: drop at ${t.toFixed(2)} s is off the part start`);
  // ---- Bewegungsuhren springen nie (das Licht wird nur langsamer oder schneller), Zeitgefühl hält die Richtung
  let last = cue(plan, 0, {});
  for (let t = 0.01; t < plan.end; t += 0.01) {
    const c = cue(plan, t, {});
    assert.ok(c.mt - last.mt > -1e-9 && c.mt - last.mt < 0.02, `${name}: motion clock jumps at ${t.toFixed(2)} s`);
    assert.ok(c.mb - last.mb > -1e-6 && c.mb - last.mb < 0.1, `${name}: beat clock jumps at ${t.toFixed(2)} s`);
    last = c;
  }
  // ---- „Keine Blitze“: keine Farbflächen, keine Lichtwand, Riser glüht ruhig statt zu pulsen
  for (let t = 0; t < plan.end; t += 0.05) {
    const c = cue(plan, t, { noFlash: true });
    assert.equal(c.flash, 0, `${name}: color flash despite "No flashes" at ${t.toFixed(2)}`);
    assert.equal(c.wall, 0, `${name}: light wall despite "No flashes"`);
    assert.ok(near(c.pulse, c.riser), `${name}: riser pulses despite "No flashes"`);
  }
  // ---- der Riser pulst höchstens sechsmal pro Sekunde
  let peaks = [], prev = 0, rising = false;
  for (let t = 0; t < plan.end; t += 0.005) {
    const v = cue(plan, t, {}).pulse;
    if (v < prev - 1e-4 && rising) peaks.push(t);
    rising = v > prev + 1e-4;
    prev = v;
  }
  for (const p of peaks) assert.ok(peaks.filter((x) => x >= p && x < p + 1).length <= 7, `${name}: riser pulses faster than 6/s`);
}

// ---- EDM: Aufbau → dunkler Schlag → Drop schlägt genau auf seinem Schlag ein; Break ruhiger als der Drop
{
  const d = shaped("edm"), plan = planSong(d, "edm"), drop = partAt(plan, "drop"), brk = partAt(plan, "break", 1);
  assert.deepEqual(kinds(plan), ["intro", "break", "pre", "drop", "break", "pre", "drop", "outro"]);
  const before = cue(plan, drop.t0 - 0.05, {}), on = cue(plan, drop.t0 + 0.001, {}), b = cue(plan, mid(brk), {});
  assert.equal(before.kind, "pre");
  assert.equal(before.dim, 1, "the last beat before the drop is dark");
  assert.ok(before.riser > 0.9, "the riser is almost full at the end of the build-up");
  assert.equal(cue(plan, drop.t0 - plan.beat * 1.5, {}).dim, 0, "only the last beat is dark");
  assert.equal(on.kind, "drop");
  assert.ok(on.I > 1.25 && on.speed > 1.25, "the drop hits immediately – no crossfade");
  assert.equal(on.dim, 0);
  assert.ok(on.wipe >= 0 && on.wipe < 0.01, "light wipe starts on the drop");
  assert.ok(on.lift > 0.99, "first drop lifts fully");
  assert.ok(cue(plan, partAt(plan, "drop", 1).t0 + 0.001, {}).lift < 0.7, "second drop lifts less");
  assert.ok(b.I < on.I * 0.6 && b.speed < on.speed * 0.5 && b.beams < on.beams * 0.4, "break much calmer than the drop");
  assert.equal(b.flash, 0, "no color flashes in the break");
  assert.ok(b.grade.sat < 1 && b.grade.warm < 0, "break: desaturated and cooler");
  // in den letzten Takten wird der Riser dichter: Viertel, dann Achtel, dann Sechzehntel (≤ 6/s)
  const pre = partAt(plan, "pre");
  const count = (a, b2) => {
    let n = 0, p0 = 0, up = false;
    for (let t = a; t < b2; t += 0.002) {
      const v = cue(plan, t, {}).pulse;
      if (v < p0 - 1e-4 && up) n++;
      up = v > p0 + 1e-4;
      p0 = v;
    }
    return n;
  };
  const early = count(pre.t0 + plan.bar, pre.t0 + plan.bar * 2), late = count(pre.t1 - plan.bar, pre.t1 - 0.01);
  assert.ok(late > early, `riser gets denser (${early} → ${late} pulses per bar)`);
}

// ---- Rock: Strophe → Pre → Refrain mit Lichtwand; Bridge in einer anderen Farbwelt
{
  const plan = planSong(shaped("rock"), "rock");
  assert.deepEqual(kinds(plan), ["intro", "verse", "pre", "chorus", "verse", "pre", "chorus", "bridge", "chorus", "chorus", "outro"]);
  const v = cue(plan, mid(partAt(plan, "verse")), {}), ch = partAt(plan, "chorus"), c = cue(plan, mid(ch), {});
  assert.ok(c.I > v.I * 1.2 && c.beams > v.beams, "chorus bigger than the verse");
  assert.ok(v.flash === 0.5 && c.flash === 1, "verse only downbeats, chorus all color flashes");
  const w = cue(plan, ch.t0 + 0.01, {});
  assert.ok(w.wall > 0.9, "light wall on the chorus downbeat");
  assert.ok(cue(plan, ch.t0 + plan.beat * 2, {}).wall < 0.05, "light wall fades within two beats");
  assert.equal(cue(plan, ch.t0 + 0.01, { lite: true }).wall, 0, "\"Light\": no light wall");
  assert.equal(cue(plan, ch.t0 + 0.01, { lite: true }).wipe, -1, "\"Light\": no light wipe");
  const br = cue(plan, mid(partAt(plan, "bridge")), {});
  assert.equal(br.grade.hue, 120, "bridge turns to a different color world");
  // Farbwechsel auf der Eins: einen Schlag nach dem Refrain-Start ist die neue Farbe da, davor die alte
  assert.ok(cue(plan, ch.t0 - 0.01, {}).grade.sat < cue(plan, ch.t0 + plan.beat, {}).grade.sat);
  // Stärke-Stufen: „Wahnsinn“ spreizt die Teile weiter als „Sanft“
  const soft = cue(plan, mid(ch), { level: 1 }), mad = cue(plan, mid(ch), { level: 5 });
  assert.ok(mad.I > soft.I, "Insane lifts the chorus more");
}

// ---- Ballade: warm, langsam, Spot auf den gehaltenen Tönen im Refrain, atmet über zwei Takte
{
  const d = shaped("ballad"), plan = planSong(d, "ballad"), M = songMap(d);
  assert.ok(M.holds.length >= 6, "held notes detected");
  const h = M.holds[0], c = cue(plan, (h[0] + h[1]) / 2 + 0.6, {});
  assert.ok(c.vox > 0.5, "spot on the held note");
  assert.equal(cue(plan, (h[0] + h[1]) / 2 + 0.6, { lite: true }).vox, 0, "\"Light\": no spot");
  assert.ok(c.grade.warm > 0.3 && c.speed < 1, "ballad warm and calm");
  const sw = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => cue(plan, d.beats[16 + k].t + 0.001, {}).swell);
  assert.ok(Math.max(...sw) > 0.9 && Math.min(...sw) < 0.1, "breathing over two bars");
  assert.equal(cue(plan, 20, {}).wall, 0, "ballads have no light wall");
}

// ---- Trap: Break im halben Tempo und ruhiger; Refrain mit 808 und halbem Zeitgefühl
{
  const plan = planSong(shaped("trap"), "trap"), b = cue(plan, mid(partAt(plan, "break")), {}), c = cue(plan, mid(partAt(plan, "chorus", 1)), {});
  assert.equal(b.tf, 0.5, "break at half tempo");
  assert.ok(b.I < c.I && b.speed < c.speed, "break calmer than the chorus");
  assert.ok(c.boom > 0.5 && c.tf === 0.5, "trap: 808 and half-time feel");
}

// ---- Drum & Bass: Drop im doppelten Zeitgefühl, Break normal
{
  const plan = planSong(shaped("dnb"), "dnb");
  assert.equal(cue(plan, mid(partAt(plan, "drop")), {}).tf, 2, "drop at double tempo");
  assert.equal(cue(plan, mid(partAt(plan, "break")), {}).tf, 1);
}

// ---- Schätzung ohne Abschnitte (estimate.js liefert nur einen): Teile aus der Energie, trotzdem auf der Eins
{
  const d = shaped("rock");
  d.sections = [d.sections[0]];
  const plan = planSong(d, "rock"), bars = d.bars.map((b) => b.t);
  assert.ok(plan.parts.length >= 5, "parts from the energy curve");
  for (const p of plan.parts.slice(1)) assert.ok(p.drop || bars.some((b) => near(b, p.t0)), "changes on the downbeat");
  assert.ok(kinds(plan).includes("chorus") && kinds(plan).includes("verse"));
}

// ---- Lichtprogramme nach dem Aufbau des Songs: ruhige Teile stehen oder wiegen, Höhepunkte gehen weit auf und sehen
// anders aus als der Aufbau davor; gleiche Teile bekommen dasselbe Programm (der zweite Refrain erkennt man wieder)
const CALM_P = new Set(["still", "wave", "mirror", "point"]), BIG_P = new Set(["fan", "ballyhoo", "cross", "tilt", "wave"]);
for (const [name, key] of SONGS) {
  const plan = planSong(shaped(name), key);
  for (const p of plan.parts) {
    assert.ok(RIG_P[p.kind].includes(p.rigP) && COL_P[p.kind].includes(p.colP), `${name}: ${p.kind} has program ${p.rigP}/${p.colP}`);
    if (["intro", "break", "outro"].includes(p.kind)) assert.ok(CALM_P.has(p.rigP), `${name}: ${p.kind} calm (${p.rigP})`);
    if (p.kind === "drop" || p.kind === "chorus") assert.ok(BIG_P.has(p.rigP), `${name}: peak wide (${p.rigP})`);
  }
  for (const k of new Set(kinds(plan))) assert.equal(new Set(plan.parts.filter((p) => p.kind === k).map((p) => p.rigP + p.colP)).size, 1, `${name}: all ${k} the same`);
  const pre = plan.parts.find((p) => p.kind === "pre"), peak = plan.parts.find((p) => p.kind === "drop") || plan.parts.find((p) => p.kind === "chorus");
  if (pre) assert.notEqual(pre.rigP, peak.rigP, `${name}: peak differs from the build-up`);
  // ruhige Stile: keine schnellen Programme
  if (key === "ballad") for (const p of plan.parts) assert.ok(!["chase", "ballyhoo", "cross"].includes(p.rigP), "ballad: no " + p.rigP);
}

// ---- Aufbau → Drop: die Köpfe ziehen sich stetig zusammen, die Lichtrampe steigt, auf dem Drop EIN Leitbild
{
  const plan = planSong(shaped("edm"), "edm"), drop = partAt(plan, "drop"), pre = plan.parts[plan.parts.indexOf(drop) - 1];
  let last = -1;
  for (let t = pre.t0; t < pre.t1 - plan.beat; t += 0.05) {
    const c = cue(plan, t, {});
    assert.ok(c.conv >= last - 1e-9, "converging only increases");
    assert.ok(c.ramp <= c.conv + 1e-9 && c.ramp >= 0, "ramp follows the build-up");
    last = c.conv;
  }
  assert.ok(last > 0.85, "almost fully converged at the end of the build-up: " + last);
  assert.equal(cue(plan, drop.t0 - plan.beat * 0.5, {}).ramp, 0, "no ramp on the dark beat");
  const on = cue(plan, drop.t0 + 0.01, {}), later = cue(plan, drop.t0 + plan.bar * 1.5, {}), mid2 = cue(plan, mid(drop), {});
  assert.ok(on.lead > 0.95 && on.conv > 0.9, "drop: lead look full, heads still in the center");
  assert.ok(cue(plan, drop.t0 + plan.beat * 2, {}).conv === 0, "fully apart after one and a half beats");
  assert.ok(cue(plan, drop.t0 + plan.beat * 2, { noFlash: true }).conv > 0.3, "without flashes they drift apart more slowly");
  assert.ok(later.lead < 0.1 && mid2.lead === 0 && mid2.conv === 0 && mid2.ramp === 0, "after that the drop program carries");
  assert.equal(mid2.rigP, drop.rigP);
  assert.ok(cue(plan, mid(partAt(plan, "break", 1)), {}).lead === 0, "break without lead look");
  assert.equal(cue(plan, pre.t1 - plan.bar, { lite: true }).ramp, cue(plan, pre.t1 - plan.bar, {}).ramp * 0.5, "\"Light\": half ramp");
}

// ---- ein Abend mit vielen Songs: Höhepunkte wiederholen weder Drop-Bild noch Lichtprogramm der letzten drei Songs
{
  const set = [];
  const keys = ["house", "house", "house", "house", "edm", "edm", "edm", "techno", "techno", "house", "pop", "pop"];
  const names = { house: "edm", edm: "edm", techno: "dnb", pop: "rock" };
  keys.forEach((key, i) => {
    const d = shaped(names[key]);
    // jeder Song etwas anders (sonst wäre es derselbe Song mit demselben festen Zufall)
    d.segs = d.segs.map((x, k) => (k === 3 ? { ...x, l: x.l + i * 0.37 } : x));
    const uri = "spotify:track:" + i;
    const plan = planSong(d, key, { avoid: avoidOf(set, uri) });
    // nie dasselbe wie der Song davor …
    const prev = set[set.length - 1];
    if (prev) {
      for (const dl of plan.mark.dl) assert.ok(!prev.mark.dl.includes(dl), `song ${i} (${key}): drop look ${dl} same as the previous song`);
      for (const r of plan.mark.rig) assert.ok(!prev.mark.rig.includes(r), `song ${i} (${key}): program ${r} same as the previous song`);
    }
    // … und über drei Songs nur dann etwas doppelt, wenn die Palette des Stils schon ganz gezeigt wurde
    const win = [...set.slice(-2).map((x) => x.mark), plan.mark];
    for (const k of ["dl", "rig"]) {
      const all = win.flatMap((m) => m[k]), uniq = new Set(all).size;
      const room = k === "dl" ? DROP_PAL[plan.sig.name].length : new Set([...RIG_P.chorus, ...RIG_P.drop]).size - 1;
      assert.ok(uniq === all.length || uniq >= room - 1, `song ${i} (${key}): ${k} in three songs ${all.join(",")} – palette has ${room}`);
    }
    set.push({ uri, mark: plan.mark });
  });
  // ohne Setliste: derselbe Song plant immer gleich (fester Zufall aus der Analyse)
  const a = planSong(shaped("edm"), "edm"), b = planSong(shaped("edm"), "edm");
  assert.deepEqual(a.mark, b.mark);
  // derselbe Song noch einmal: die Setliste zählt ihn selbst nicht
  assert.deepEqual(avoidOf([{ uri: "x", mark: a.mark }], "x"), { dl: [], rig: [], scene: [] });
}

// ---- jede Spielart hat eine Signatur, jeder Teil einen Look
const all = Object.values(STYLE).flat();
assert.equal(new Set(all).size, all.length, "style assigned twice");
for (const k of ["intro", "verse", "pre", "chorus", "drop", "break", "bridge", "outro"]) assert.ok(LOOK[k]);

// ---- Farbkorrektur: neutral = dieselbe Palette, sonst gemerkt (gleiche Eingabe → dasselbe Objekt)
const pal = [[255, 80, 120], [80, 160, 255], [255, 220, 90]];
assert.equal(grade(pal, { sat: 1, con: 1, warm: 0, hue: 0 }), pal);
const g = { sat: 0.6, con: 0.9, warm: -0.3, hue: 0 };
assert.equal(grade(pal, g), grade(pal, { ...g }));
assert.ok(grade(pal, g).every((c) => Math.max(...c) - Math.min(...c) < 200), "desaturated");

// ---- Bühne: Lichtwand nur mit Blitzen und Freigabe, Wisch/Spot/Pumpen/808 laufen ohne Fehler
function wallCount(st) {
  const show = createShow((c) => c.join(","), createFlashCap());
  let n = 0;
  const grad = { addColorStop() {} };
  const own = { globalAlpha: 1, createRadialGradient: () => grad, createLinearGradient: () => grad, drawImage: (img) => img === "255,240,215" && own.globalAlpha > 0.05 && n++ };
  const ctx = new Proxy(own, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  for (let i = 0; i < 120; i++) {
    const t = i / 60;
    show.drawRig(ctx, { t, dt: 1 / 60, vw: 1920, vh: 1080, cx: 960, cy: 480, bpm: 120, rig: true, flash: true, flashGo: true, noFlash: false, ...st }, { decor: "stands" },
      { key: "rock", beatIdx: Math.floor(t * 2), phase: (t * 2) % 1, low: 0, I: 1, kickEnv: 0.5, snareEnv: 0, hatEnv: 0, energy: 0.9, build: 0, drop: 0, scene: 0,
        wall: Math.exp(-t * 4), wipe: t < 0.5 ? t * 2 : -1, wdir: 1, vox: 0.8, pump: 1, boom: 0.6, swell: 0.5, pulse: 0.5, lift: 1, mb: t * 2, mt: t }, pal, 1);
  }
  return n;
}
assert.ok(wallCount({}) > 0, "light wall fires");
assert.equal(wallCount({ noFlash: true }), 0, "no light wall with \"No flashes\"");
assert.equal(wallCount({ flash: false }), 0, "no light wall without flashes");

console.log("director: ok");
