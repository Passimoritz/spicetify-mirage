// node tests/unit/auto.test.js
// Automatik (src/auto.js): Punktzahl und Stufe mit Hysterese, Plan mit Gründen, „vom Menschen angefasst“ geht vor,
// und die Regelung im Betrieb mit erfundenen Bildabständen und einer falschen Uhr.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const A = load("auto.js");
const { TIERS, CUT, HYST, GOV, EXTRA_KEYS, scoreOf, blendScore, tierFor, sizeClass, areaClass, hash, deriveExtras, planLook, explain, applyExtras, releaseExtras, createGovernor } = A;

const PRESETS = {
  full: { glass: true, particles: true, grain: true, beat: true, tilt: true, cascade: true, calm: false, lite: false },
  balanced: { glass: false, particles: true, grain: true, beat: true, tilt: true, cascade: true, calm: false, lite: false },
  light: { glass: false, particles: false, grain: false, beat: true, tilt: false, cascade: true, calm: false, lite: true },
};
// dieselben Werte wie die Presets in perf.js (dort die Quelle)
{
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "src", "perf.js"), "utf8");
  for (const [k, p] of Object.entries(PRESETS)) {
    const line = src.split(/\r?\n/).find((l) => l.trim().startsWith(k + ": {"));
    for (const [s, v] of Object.entries(p)) assert.ok(line.includes(`${s}: ${v}`), `perf.js ${k}.${s} = ${v}`);
  }
}

// ---- Punktzahl: gute Messung hoch, schlechte niedrig, Software-Renderer nie über „Leicht“
{
  const good = { blurDrop: 0.01, baseDrop: 0, canvasMs: 0.8, styleMs: 2.5 };
  const mid = { blurDrop: 0.3, baseDrop: 0.02, canvasMs: 2, styleMs: 8 };
  const bad = { blurDrop: 0.5, baseDrop: 0.3, canvasMs: 12, styleMs: 30 };
  assert.equal(scoreOf(good), 100);
  assert.equal(scoreOf(bad), 0);
  const m = scoreOf(mid);
  assert.ok(m >= CUT.balanced && m < CUT.full, "Glas fällt aus, sonst flott: Ausgewogen (" + m + ")");
  assert.ok(scoreOf({ ...good, software: true }) < CUT.balanced, "ohne Grafikkarte: Leicht");
  // fehlende Einzelwerte (Canvas ließ sich nicht messen) zählen neutral, nicht als 0
  assert.ok(scoreOf({ ...good, canvasMs: NaN }) >= 85);
  assert.equal(scoreOf(null), 50);
  // nah beieinander: Mittel · weit auseinander: die neue Messung
  assert.equal(blendScore(70, 80), 75);
  assert.equal(blendScore(70, 20), 20);
  assert.equal(blendScore(undefined, 64), 64);
}

// ---- Stufe mit Hysterese: bleibt, solange die Grenze nicht klar überschritten ist
{
  assert.equal(tierFor(80), "full");
  assert.equal(tierFor(50), "balanced");
  assert.equal(tierFor(10), "light");
  // knapp über der Grenze: von unten kommend bleibt es, frisch gemessen gilt es
  assert.equal(tierFor(CUT.full + 2, "balanced"), "balanced");
  assert.equal(tierFor(CUT.full + HYST, "balanced"), "full");
  assert.equal(tierFor(CUT.full - 2, "full"), "full");
  assert.equal(tierFor(CUT.full - HYST - 1, "full"), "balanced");
  assert.equal(tierFor(CUT.balanced - 3, "balanced"), "balanced");
  assert.equal(tierFor(CUT.balanced - HYST - 1, "balanced"), "light");
  assert.equal(tierFor(CUT.balanced + 3, "light"), "light");
  // klar bewegt: auch über zwei Stufen
  assert.equal(tierFor(95, "light"), "full");
  assert.equal(tierFor(5, "full"), "light");
  // zwei Stufen, aber nur die erste Grenze klar: eine Stufe
  assert.equal(tierFor(CUT.full + 2, "light"), "balanced");
  // schwankende Starts um die Grenze kippen nicht hin und her
  let t = "balanced", flips = 0;
  for (const s of [70, 74, 69, 75, 71, 73, 68, 76, 70, 74]) {
    const n = tierFor(s, t);
    if (n !== t) flips++;
    t = n;
  }
  assert.equal(flips, 0, "Punktzahlen 68–76 um die Grenze 72: keine Wechsel");
  assert.equal(tierFor(60, "unbekannt"), "balanced");
}

// ---- Fenster und Abstand
{
  const scr = { sw: 1920, dpr: 1 };
  assert.equal(sizeClass({ ...scr, w: 1920, h: 1080, full: true }), "tv");
  assert.equal(sizeClass({ ...scr, w: 1920, h: 1040, full: false }), "normal", "maximiert ist kein Vollbild");
  assert.equal(sizeClass({ sw: 1536, dpr: 1.25, w: 1536, h: 864, full: true }), "normal", "Laptop mit 125 %: kein Fernseher");
  assert.equal(sizeClass({ sw: 2560, dpr: 2, w: 2560, h: 1440, full: true }), "normal", "hohe Skalierung: das System vergrößert schon");
  assert.equal(sizeClass({ ...scr, w: 820, h: 620, full: false }), "compact");
  assert.equal(sizeClass({ ...scr, w: 1280, h: 560, full: false }), "compact");
  // Hysterese am Rand
  assert.equal(sizeClass({ ...scr, w: 920, h: 700, full: false }, "compact"), "compact");
  assert.equal(sizeClass({ ...scr, w: 920, h: 700, full: false }, "normal"), "normal");
  assert.equal(sizeClass({ ...scr, w: 980, h: 700, full: false }, "compact"), "normal");
  assert.deepEqual([areaClass(1000, 700, 1), areaClass(1600, 900, 1), areaClass(1920, 1080, 1.5), areaClass(3840, 2160, 1)], ["s", "m", "l", "xl"]);
  assert.equal(hash("a|b"), hash("a|b"));
  assert.notEqual(hash("NVIDIA|1920x1080"), hash("Intel|1920x1080"));
}

// ---- Plan: Stufe, Schalter, Werte, Gründe
{
  let p = planLook({ base: "full" }, PRESETS);
  assert.equal(p.tier, "full");
  assert.deepEqual(p.switches, PRESETS.full);
  assert.deepEqual(explain(p), ["autoWhy_full"]);
  // Akku: kein Glas, kein Lichtstaub – das Beispiel aus der Aufgabe („Ausgewogen – dieser PC schafft Glas, im Akkubetrieb …“)
  p = planLook({ base: "full", battery: true }, PRESETS);
  assert.equal(p.tier, "balanced");
  assert.equal(p.switches.glass, false);
  assert.equal(p.switches.particles, false);
  assert.deepEqual(explain(p), ["autoWhy_full", "autoWhyBatteryGlass"]);
  p = planLook({ base: "balanced", saver: "battery" }, PRESETS);
  assert.deepEqual([p.tier, p.switches.particles, explain(p)[1]], ["balanced", false, "autoWhyBattery"]);
  p = planLook({ base: "full", saver: "eco" }, PRESETS);
  assert.deepEqual(explain(p), ["autoWhy_full", "autoWhyEco"]);
  // Regelung im Betrieb: eine Stufe darunter, nie unter „Leicht“
  p = planLook({ base: "full", drop: 1 }, PRESETS);
  assert.deepEqual([p.tier, explain(p).join()], ["balanced", "autoWhy_full,autoWhyDrop"]);
  p = planLook({ base: "balanced", drop: 5 }, PRESETS);
  assert.deepEqual([p.tier, p.why.drop], ["light", 1]);
  // noch nicht gemessen: sichere Mitte mit dem passenden Grund
  p = planLook({ measured: false }, PRESETS);
  assert.deepEqual([p.tier, explain(p)[0]], ["balanced", "autoWhyWait"]);
  assert.equal(explain(planLook({ base: "light", software: true }, PRESETS))[0], "autoWhySoft");
  // Sicherheit: der Plan stellt „Ruhig“ nie an und kennt „Keine Blitze“ gar nicht
  for (const base of TIERS) for (const battery of [false, true]) {
    const q = planLook({ base, battery }, PRESETS);
    assert.equal(q.switches.calm, false);
    assert.ok(!("noFlash" in q.switches) && !("noFlash" in q.extras));
  }
  // Werte: Fernseher größer, kleines Fenster dichter, „Leicht“ ohne Canvas und mit Deckel für die Party-Stufe
  assert.deepEqual(deriveExtras("full", "tv"), { vizBars: 120, canvas: true, partyLevel: 3, lyrSize: 120, lyrGap: 110, vizHeight: 120 });
  assert.deepEqual(deriveExtras("balanced", "normal"), { vizBars: 120, canvas: true, partyLevel: 2, lyrSize: 100, lyrGap: 100, vizHeight: 100 });
  assert.deepEqual(deriveExtras("balanced", "compact"), { vizBars: 96, canvas: true, partyLevel: 2, lyrSize: 90, lyrGap: 90, vizHeight: 80 });
  assert.deepEqual(deriveExtras("light", "tv"), { vizBars: 72, canvas: false, partyLevel: 2, lyrSize: 120, lyrGap: 110, vizHeight: 120 });
  assert.deepEqual(Object.keys(deriveExtras("full", "tv")).sort(), [...EXTRA_KEYS].sort());
  assert.ok(explain(planLook({ base: "full", size: "tv" }, PRESETS)).includes("autoWhyTv"));
  // jeder Grund hat seinen Text in allen 14 Sprachen
  const { AUTO_TEXT } = load("i18n-auto.js");
  assert.equal(Object.keys(AUTO_TEXT).length, 14);
  const reasons = ["autoWhyWait", "autoWhySoft", "autoWhy_full", "autoWhy_balanced", "autoWhy_light", "autoWhyDrop", "autoWhyBattery", "autoWhyBatteryGlass", "autoWhyEco", "autoWhyTv", "autoWhyCompact", "preset_auto"];
  for (const [l, tx] of Object.entries(AUTO_TEXT)) for (const k of reasons) assert.ok(tx[k], `${l}.${k}`);
  // die Werte liegen im Raster der Regler des Dialogs
  const st = fs.readFileSync(path.join(__dirname, "..", "..", "src", "settings.js"), "utf8");
  for (const k of ["vizBars", "lyrSize", "lyrGap", "vizHeight"]) {
    const [, min, max, step] = st.match(new RegExp(`range\\("${k}", (\\d+), (\\d+), (\\d+)`)).map(Number);
    for (const tier of TIERS) for (const size of ["tv", "normal", "compact"]) {
      const v = deriveExtras(tier, size)[k];
      assert.ok(v >= min && v <= max && (v - min) % step === 0, `${k} = ${v} passt zum Regler ${min}–${max}/${step}`);
    }
  }
}

// ---- „vom Menschen angefasst“ geht vor
{
  const defaults = { vizBars: 120, canvas: true, partyLevel: 2, lyrSize: 100, lyrGap: 100, vizHeight: 100 };
  const tv = deriveExtras("full", "tv");
  // frisch: alles Standard → Automatik stellt
  let cfg = { ...defaults };
  let r = applyExtras(cfg, tv, { defaults });
  assert.deepEqual(r.changed.sort(), ["lyrGap", "lyrSize", "partyLevel", "vizHeight"]);
  assert.equal(cfg.lyrSize, 120);
  assert.deepEqual(r.touched, {});
  // ausdrücklich angefasst: bleibt, egal was der Plan will
  cfg.lyrSize = 85;
  r = applyExtras(cfg, deriveExtras("full", "normal"), { touched: { lyrSize: true }, autoSet: r.autoSet, defaults });
  assert.equal(cfg.lyrSize, 85);
  assert.equal(cfg.lyrGap, 100, "die anderen folgen weiter dem Plan");
  // von woanders geändert (Fernbedienung stellt die Party-Stufe): gilt ab da als angefasst
  cfg.partyLevel = 5;
  r = applyExtras(cfg, tv, { touched: r.touched, autoSet: r.autoSet, defaults });
  assert.equal(cfg.partyLevel, 5);
  assert.equal(r.touched.partyLevel, true);
  assert.ok(!("partyLevel" in r.autoSet));
  // erster Lauf mit eigenen Werten (Bestandsnutzer stellt auf Automatisch um): eigener Wert ≠ Standard bleibt
  cfg = { ...defaults, vizBars: 180, lyrSize: 130 };
  r = applyExtras(cfg, deriveExtras("light", "compact"), { defaults });
  assert.deepEqual([cfg.vizBars, cfg.lyrSize, cfg.canvas, cfg.lyrGap], [180, 130, false, 90]);
  assert.deepEqual(r.touched, { vizBars: true, lyrSize: true });
  // Eingaben werden nicht verändert (neue Objekte)
  const touched = Object.freeze({}), autoSet = Object.freeze({});
  applyExtras({ ...defaults }, tv, { touched, autoSet, defaults });
  // Automatik verlassen: zurück auf Standard, was sie gestellt hat – Eigenes bleibt
  cfg = { ...defaults };
  r = applyExtras(cfg, tv, { defaults });
  cfg.vizHeight = 150;
  const back = releaseExtras(cfg, { touched: { lyrGap: true }, autoSet: r.autoSet, defaults });
  assert.deepEqual(back.sort(), ["lyrSize", "partyLevel"]);
  assert.deepEqual([cfg.lyrSize, cfg.partyLevel, cfg.lyrGap, cfg.vizHeight], [100, 2, 110, 150]);
}

// ---- Regelung im Betrieb
// Bilder mit 60 Hz über „ms“; jank: Anteil der Bilder, die doppelt so lange brauchen
function run(g, clock, ms, jank = 0, seed = 1) {
  const changes = [];
  const end = clock.t + ms;
  let k = seed;
  while (clock.t < end) {
    k = (k * 1103515245 + 12345) & 0x7fffffff;
    const slow = k / 0x7fffffff < jank;
    const dt = slow ? 50 : 16.7;
    clock.t += dt;
    const c = g.frame(clock.t, dt, 16.7);
    if (c) changes.push({ at: clock.t, c });
  }
  return changes;
}
const MIN = 60e3;
{
  // flüssig: nichts passiert
  let clock = { t: 1000 }, g = createGovernor();
  assert.deepEqual(run(g, clock, 10 * MIN), []);
  assert.equal(g.drop, 0);

  // anhaltend ausgefallene Bilder: genau einmal runter, frühestens nach badSpanMs
  clock = { t: 1000 };
  g = createGovernor();
  let ch = run(g, clock, 90e3, 0.5);
  assert.equal(ch.length, 1, "90 s Ruckeln: ein Schritt");
  assert.equal(ch[0].c, -1);
  assert.ok(ch[0].at - 1000 >= GOV.badSpanMs && ch[0].at - 1000 < GOV.badSpanMs + 3 * GOV.windowMs, "nach gut 30 s: " + ch[0].at);
  assert.equal(g.drop, 1);

  // eine einzelne Spitze (2 s Ruckeln, auch ein ganzes schlechtes Fenster von 5 s): kein Schritt
  clock = { t: 1000 };
  g = createGovernor();
  ch = [...run(g, clock, 60e3), ...run(g, clock, 2000, 0.9), ...run(g, clock, 60e3), ...run(g, clock, 6000, 0.9), ...run(g, clock, 60e3)];
  assert.deepEqual(ch, [], "Spitzen stufen nicht herunter");
  // 20 s Ruckeln reichen nicht (unter badSpanMs)
  ch = [...run(g, clock, 20e3, 0.6), ...run(g, clock, 60e3)];
  assert.deepEqual(ch, []);

  // Erholung: hoch erst nach der Ruhezeit
  clock = { t: 1000 };
  g = createGovernor();
  run(g, clock, 60e3, 0.5);
  assert.equal(g.drop, 1);
  const calmFrom = clock.t;
  ch = run(g, clock, GOV.calmMs - 30e3);
  assert.deepEqual(ch, [], "vor Ablauf der Ruhezeit kein Schritt hoch");
  ch = run(g, clock, 2 * MIN);
  assert.equal(ch.length, 1);
  assert.equal(ch[0].c, 1);
  assert.ok(ch[0].at - calmFrom >= GOV.calmMs - 15e3, "hoch nach rund 10 min Ruhe");
  assert.equal(g.drop, 0);

  // höchstens eine Änderung je gapMs: Dauer-Ruckeln stuft frühestens nach 3 min ein zweites Mal
  clock = { t: 1000 };
  g = createGovernor();
  ch = run(g, clock, 5 * MIN, 0.5);
  assert.equal(ch.length, 2);
  assert.ok(ch[1].at - ch[0].at >= GOV.gapMs, "Abstand der Schritte: " + (ch[1].at - ch[0].at));
  assert.equal(g.drop, 2);
  ch = run(g, clock, 10 * MIN, 0.5);
  assert.deepEqual(ch, [], "nie unter die letzte Stufe");

  // 30 Minuten, in denen nur die höhere Stufe ruckelt (das Glas selbst ist der Grund): kein Pendeln
  clock = { t: 1000 };
  g = createGovernor();
  const trace = [];
  while (clock.t < 30 * MIN) trace.push(...run(g, clock, 5000, g.drop === 0 ? 0.5 : 0, trace.length + 7));
  const dirs = trace.map((x) => x.c).join();
  assert.equal(dirs, "-1,1,-1", "runter, einmal hoch versucht, wieder runter – dann Ruhe: " + dirs);
  for (let i = 1; i < trace.length; i++) assert.ok(trace[i].at - trace[i - 1].at >= GOV.gapMs);
  assert.ok(g.calmNeed >= GOV.calmMs * GOV.backoff, "nach dem Fehlversuch dauert die Ruhezeit deutlich länger");
  // … und auch in der folgenden Stunde höchstens ein weiterer Versuch
  const more = [];
  while (clock.t < 90 * MIN) more.push(...run(g, clock, 5000, g.drop === 0 ? 0.5 : 0, more.length + 3));
  assert.ok(more.length <= 2, "nächste Stunde: " + more.map((x) => x.c).join());

  // Lücken (Fenster verdeckt, Schleife ruhte) sind kein Ruckeln
  clock = { t: 1000 };
  g = createGovernor();
  for (let i = 0; i < 200; i++) {
    run(g, clock, 1000);
    clock.t += 4000;
    assert.equal(g.frame(clock.t, 4000, 16.7), 0);
  }
  assert.equal(g.drop, 0);

  // verdeckt/im Hintergrund: nichts zählt
  clock = { t: 1000 };
  g = createGovernor();
  g.pause(true);
  assert.deepEqual(run(g, clock, 3 * MIN, 0.8), []);
  g.pause(false, clock.t);
  assert.equal(run(g, clock, 90e3, 0.8).length, 1);

  // lange Aufgaben: hängt der Hauptthread anhaltend über ein Fünftel der Zeit, zählt das Fenster als schlecht
  clock = { t: 1000 };
  g = createGovernor();
  ch = [];
  for (let i = 0; i < 12; i++) {
    g.longTask(1500);
    ch.push(...run(g, clock, 5000));
  }
  assert.equal(ch.length, 1);
  assert.equal(ch[0].c, -1);
  // eine einzelne lange Aufgabe (Seitenwechsel) nicht
  clock = { t: 1000 };
  g = createGovernor();
  g.frame(clock.t, 16.7, 16.7);
  g.longTask(1800);
  assert.deepEqual(run(g, clock, 2 * MIN), []);

  // nur abwärts (festes Preset): kein Schritt hoch, auch nach langer Ruhe
  clock = { t: 1000 };
  g = createGovernor({ up: false });
  run(g, clock, 60e3, 0.5);
  assert.deepEqual(run(g, clock, 30 * MIN), []);
  assert.equal(g.drop, 1);

  // Hintergrund-Canvas mit 15 Bildern/s: derselbe Maßstab über den Soll-Abstand
  clock = { t: 1000 };
  g = createGovernor();
  ch = [];
  for (let i = 0; i < 15 * 90; i++) {
    const dt = i % 2 ? 140 : 66.7;
    clock.t += dt;
    const c = g.frame(clock.t, dt, 66.7);
    if (c) ch.push(c);
  }
  assert.deepEqual(ch, [-1]);
  // gestartet mit gemerktem Stand
  assert.equal(createGovernor({ drop: 1 }).drop, 1);
}

console.log("auto: ok");
