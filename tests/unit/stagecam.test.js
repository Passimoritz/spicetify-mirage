// node tests/unit/stagecam.test.js
// Ruhige Bildausschnitte der Party-Bühne (stagecam.js): die Kamera bewegt sich nur an echten Grenzen zwischen Songteilen,
// klein und langsam, hält danach lange still, holt ausgelassene Grenzen nicht nach, fährt nicht bei schnellem Liedtext
// und in „ruhig“ gar nicht. Reine Logik mit einer Uhr von außen.
const assert = require("assert");
const { load } = require("./load.js");
const { createStageCam, createBusy, HOLD, GLIDE, CLOSE } = load("stagecam.js");

const FPS = 60;
// einen Song abspielen: parts = [[Teil, Dauer in s], …]; Rückgabe: Bilder [{t, s, x, y, moving}] und Zahl der Fahrten
function play(parts, extra = () => ({}), cam = createStageCam()) {
  const frames = [];
  let t = 0, out = null;
  for (const [kind, len] of parts) {
    for (let i = 0; i < len * FPS; i++, t += 1 / FPS) {
      out = cam.step(t, { kind, ...extra(t, kind) });
      frames.push({ t, kind, s: out.s, x: out.x, y: out.y, moving: out.moving });
    }
  }
  return { frames, moves: out.moves, cam };
}
// Zeiten, an denen eine Fahrt beginnt
const starts = (frames) => frames.filter((f, i) => f.moving && !(frames[i - 1]?.moving)).map((f) => f.t);

/* ---- 1) Fahrt nur an einer Grenze: Strophe → Refrain rückt näher, eine einzige weiche Fahrt */
{
  const { frames, moves } = play([["verse", 40], ["chorus", 40]]);
  assert.equal(moves, 1, "eine Fahrt in den Refrain");
  const st = starts(frames);
  assert.equal(st.length, 1);
  assert.ok(Math.abs(st[0] - 40) < 2 / FPS, "die Fahrt beginnt an der Grenze, nicht davor: " + st[0]);
  // bis zur Grenze steht das Bild exakt
  assert.ok(frames.filter((f) => f.t < 40 - 1 / FPS).every((f) => f.s === 1 && f.x === 0 && f.y === 0), "vor der Grenze keine Bewegung");
  // die Fahrt dauert GLIDE, ist monoton und endet exakt im Ziel
  const ride = frames.filter((f) => f.t >= 40 && f.t <= 40 + GLIDE + 0.1);
  for (let i = 1; i < ride.length; i++) assert.ok(ride[i].s >= ride[i - 1].s - 1e-12, "monoton näher");
  const end = frames[frames.length - 1];
  assert.equal(end.s, CLOSE[0]);
  assert.equal(end.moving, false);
  // klein: höchstens 3 % näher, höchstens 1 % verschoben; nie kleiner als 1 (kein Bildrand)
  assert.ok(frames.every((f) => f.s >= 1 && f.s <= 1.03 && Math.abs(f.x) <= 0.01 && Math.abs(f.y) <= 0.01), "klein");
  // langsam und weich: je Bild höchstens 0,03 % Zoom, und sie beginnt aus dem Stand (erstes Bild fast null)
  let top = 0;
  for (let i = 1; i < frames.length; i++) top = Math.max(top, Math.abs(frames[i].s - frames[i - 1].s));
  assert.ok(top < 0.0003, "höchste Geschwindigkeit je Bild: " + top);
  assert.ok(ride[1].s - ride[0].s < 0.00002, "gleitet aus dem Stand an");
}

/* ---- 2) Ruhe danach: Grenzen innerhalb von HOLD werden ausgelassen – und nicht nachgeholt */
{
  const { frames, moves } = play([["verse", 30], ["chorus", 10], ["verse", 10], ["chorus", 10], ["verse", 60]]);
  const st = starts(frames);
  // Fahrt bei 30 (näher); 40, 50 liegen in der Ruhezeit; 60 liegt mit 30 s danach außerhalb → zurück zur Totalen
  assert.deepEqual(st.map((x) => Math.round(x)), [30, 60], "Fahrten nur bei 30 s und 60 s: " + st.map((x) => x.toFixed(1)));
  assert.equal(moves, 2);
  for (let i = 1; i < st.length; i++) assert.ok(st[i] - st[i - 1] >= HOLD, "Abstand der Fahrten mindestens HOLD");
  // zwischen den Fahrten steht das Bild (keine Bewegung ohne Grenze)
  assert.ok(frames.filter((f) => f.t > 30 + GLIDE + 0.1 && f.t < 60 - 0.1).every((f) => f.s === CLOSE[0] && !f.moving), "steht zwischen den Fahrten");
  assert.ok(frames.filter((f) => f.t > 60 + GLIDE + 0.1).every((f) => f.s === 1 && !f.moving), "danach steht die Totale bis zum Ende");
}
{
  // eine ausgelassene Grenze wird nicht nachgeholt: Refrain beginnt 5 s nach einer Fahrt und dauert lange – keine Fahrt mitten im Refrain
  const { frames } = play([["verse", 30], ["chorus", 5], ["verse", 5], ["chorus", 80]]);
  assert.deepEqual(starts(frames).map((x) => Math.round(x)), [30], "keine Fahrt mitten im Teil");
}

/* ---- 3) ohne Grenze nie: ein langer Teil, wechselnde Energie spielt keine Rolle */
{
  const { moves, frames } = play([["verse", 300]]);
  assert.equal(moves, 0);
  assert.ok(frames.every((f) => f.s === 1 && !f.moving));
}

/* ---- 4) nur Refrain und Drop rücken näher; Wechsel zwischen ruhigen Teilen bewegen nichts */
{
  assert.equal(play([["intro", 30], ["verse", 30], ["bridge", 30], ["break", 30], ["outro", 30]]).moves, 0);
  assert.equal(play([["break", 30], ["drop", 30]]).moves, 1);
  // Refrain → Drop: beide „nah“ – keine Fahrt
  assert.equal(play([["verse", 30], ["chorus", 30], ["drop", 30]]).moves, 1);
}

/* ---- 5) schneller Liedtext: keine Fahrt; die Grenze verfällt */
{
  const { moves } = play([["verse", 40], ["chorus", 40]], (t) => ({ busy: t > 38 && t < 44 }));
  assert.equal(moves, 0, "bei schnellem Liedtext keine Fahrt");
  const busy = createBusy();
  // eine Zeile alle 4 s: ruhig · eine Zeile je Sekunde: schnell · danach wieder ruhig
  let fast = false;
  for (let t = 0; t < 20; t += 0.1) fast ||= busy(t, Math.floor(t / 4));
  assert.equal(fast, false, "langsame Zeilen sind nicht „schnell“");
  for (let t = 20; t < 26; t += 0.1) fast = busy(t, 100 + Math.floor(t));
  assert.equal(fast, true, "eine Zeile je Sekunde ist „schnell“");
  for (let t = 26; t < 40; t += 0.1) fast = busy(t, 105);
  assert.equal(fast, false, "steht die Zeile, ist es wieder ruhig");
}

/* ---- 6) „ruhig“ / weniger Bewegung: gar keine Bewegung, auch nicht an Grenzen und bei der Landung */
{
  const { frames, moves } = play([["verse", 40], ["chorus", 40], ["verse", 40]], (t) => ({ calm: true, land: Math.abs(t - 90) < 0.01 }));
  assert.equal(moves, 0);
  assert.ok(frames.every((f) => f.s === 1 && f.x === 0 && f.y === 0 && !f.moving), "in „ruhig“ steht das Bild");
  // wird „ruhig“ mitten im nahen Ausschnitt eingeschaltet, steht sofort die Totale (keine Fahrt)
  const cam = createStageCam();
  play([["verse", 30], ["chorus", 10]], undefined, cam);
  const o = cam.step(41, { kind: "chorus", calm: true });
  assert.deepEqual([o.s, o.x, o.y, o.moving], [1, 0, 0, false]);
}

/* ---- 7) abgeschaltet (Qualität fällt, Bühneneffekte aus): eine weiche Fahrt zurück, dann Ruhe; keine neuen Fahrten */
{
  const { frames } = play([["verse", 30], ["chorus", 60], ["verse", 40], ["chorus", 40]], (t) => ({ off: t > 50 }));
  const st = starts(frames).map((x) => Math.round(x));
  assert.deepEqual(st, [30, 50], "näher bei 30 s, zurück beim Abschalten: " + st);
  assert.ok(frames.filter((f) => f.t > 50 + GLIDE).every((f) => f.s === 1 && !f.moving), "abgeschaltet bleibt die Totale");
  for (let i = 1; i < frames.length; i++) assert.ok(Math.abs(frames[i].s - frames[i - 1].s) < 0.0006, "auch die Rückfahrt springt nicht");
}

/* ---- 8) DJ-Übergabe: die Landung im neuen Song ist eine Grenze (zurück zur Totalen bzw. näher, wenn er im Refrain landet) */
{
  // Song A endet im Refrain (nah), Song B beginnt mit einer Strophe – die Teil-Kennung wechselt erst mit der Landung
  const { frames, moves } = play([["verse", 30], ["chorus", 40], ["verse", 30]], (t) => ({ land: Math.abs(t - 70) < 0.6 / FPS }));
  assert.equal(moves, 2);
  assert.deepEqual(starts(frames).map((x) => Math.round(x)), [30, 70]);
}

/* ---- 9) viele Songs hintereinander: nie mehr als eine Fahrt je HOLD, Zustand bleibt endlich und im Rahmen */
{
  const parts = [];
  const kinds = ["intro", "verse", "pre", "chorus", "verse", "chorus", "bridge", "drop", "outro"];
  for (let i = 0; i < 120; i++) parts.push([kinds[i % kinds.length], 4 + ((i * 7) % 13)]);
  const { frames } = play(parts);
  const st = starts(frames);
  for (let i = 1; i < st.length; i++) assert.ok(st[i] - st[i - 1] >= HOLD - 1e-9, "Mindestabstand: " + (st[i] - st[i - 1]));
  assert.ok(st.length > 3, "es gibt Fahrten");
  assert.ok(frames.every((f) => Number.isFinite(f.s) && f.s >= 1 && f.s <= CLOSE[0] + 1e-9));
}

console.log("stagecam: ok");
