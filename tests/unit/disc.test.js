// node tests/unit/disc.test.js
// „Cover als“ CD oder Platte (src/disc.js): die Drehung läuft weich an und aus, steht bei „Ruhig“ sofort still, behält
// beim Tempowechsel (CD ↔ Platte) ihren Winkel und räumt sich beim Zurück zum Cover ganz weg.
const assert = require("assert");
const { load } = require("./load.js");
const { PERIOD, RAMP_UP, RAMP_DOWN, styleOf, createSpin } = load("disc.js");

// Nachbau einer Web-Animation: Zeit läuft mit playbackRate, solange sie läuft
let clock = 0;
const frames = [];
const env = { now: () => clock, raf: (f) => (frames.push(f), frames.length), caf: () => { frames.length = 0; } };
function fakeNode() {
  const node = { made: 0, anim: null };
  node.animate = (keys, opts) => {
    node.made++;
    const a = { keys, opts, playState: "running", playbackRate: 1, currentTime: 0, cancelled: false,
      pause() { this.playState = "paused"; }, play() { this.playState = "running"; }, cancel() { this.cancelled = true; this.playState = "idle"; } };
    node.anim = a;
    return a;
  };
  return node;
}
// dt ms weiter: Animationszeit vorrücken, dann ein Bild zeichnen
function tick(node, dt) {
  clock += dt;
  const a = node.anim;
  if (a && a.playState === "running") a.currentTime += dt * a.playbackRate;
  const f = frames.splice(0);
  f.forEach((x) => x());
}

assert.strictEqual(styleOf("cd"), "cd");
assert.strictEqual(styleOf("vinyl"), "vinyl");
assert.strictEqual(styleOf("cover"), "");
assert.strictEqual(styleOf(undefined), "");
assert.strictEqual(PERIOD.vinyl, 1800, "record: 33⅓ rpm");
assert.ok(PERIOD.cd > PERIOD.vinyl, "CD spins more leisurely");

// nur transform, endlos
const n = fakeNode(), spin = createSpin(n, env);
spin.set(PERIOD.vinyl, false, false);
assert.strictEqual(n.made, 1);
assert.deepStrictEqual(n.anim.keys.map((k) => Object.keys(k)), [["transform"], ["transform"]], "transform only (GPU)");
assert.strictEqual(n.anim.opts.iterations, Infinity);
assert.strictEqual(n.anim.playState, "paused", "paused: stands still");

// Abspielen: läuft weich an, nach RAMP_UP volles Tempo
spin.set(PERIOD.vinyl, true, false);
assert.strictEqual(n.anim.playState, "running");
tick(n, RAMP_UP / 2);
const half = spin.state().rate;
assert.ok(half > 0.2 && half < 0.8, "spin-up: speed in between " + half);
for (let i = 0; i < 40; i++) tick(n, 50);
assert.strictEqual(spin.state().rate, 1);
assert.strictEqual(n.anim.playbackRate, 1);
assert.strictEqual(frames.length, 0, "full speed: no more frame loop");

// Pause: läuft weich aus, ohne Sprung (der Winkel wächst weiter, immer langsamer), dann steht sie
spin.set(PERIOD.vinyl, false, false);
let last = n.anim.currentTime, lastStep = Infinity;
for (let t = 0; t < RAMP_DOWN; t += 100) {
  tick(n, 100);
  const stepNow = n.anim.currentTime - last;
  assert.ok(stepNow <= lastStep + 1e-6, "spin-down: each step slower");
  last = n.anim.currentTime;
  lastStep = stepNow;
}
tick(n, 100);
assert.strictEqual(n.anim.playState, "paused", "paused after spin-down");
assert.strictEqual(spin.state().rate, 0);

// dasselbe noch einmal setzen: nichts Neues
spin.set(PERIOD.vinyl, false, false);
assert.strictEqual(n.made, 1);
assert.strictEqual(frames.length, 0);

// „Ruhig“ / reduzierte Bewegung: sofort still, wo sie gerade ist
spin.set(PERIOD.vinyl, true, false);
for (let i = 0; i < 40; i++) tick(n, 50);
const at = n.anim.currentTime;
spin.set(PERIOD.vinyl, true, true);
assert.strictEqual(n.anim.playState, "paused", "calm: stops immediately");
assert.strictEqual(frames.length, 0);
tick(n, 500);
assert.strictEqual(n.anim.currentTime, at, "calm: no further spinning");

// CD ↔ Platte: neue Animation, derselbe Winkel
n.anim.currentTime = PERIOD.vinyl * 2.25;
const old = n.anim;
spin.set(PERIOD.cd, false, true);
assert.strictEqual(n.made, 2);
assert.ok(old.cancelled, "old animation gone");
assert.ok(Math.abs(n.anim.currentTime / PERIOD.cd - 0.25) < 1e-9, "angle is kept (a quarter turn)");

// zurück zum Cover: alles weg
spin.set(0, true, false);
assert.ok(n.anim.cancelled);
assert.deepStrictEqual(spin.state(), { rate: 0, goal: 0, period: 0, turn: 0, play: "" });

console.log("disc: ok");
