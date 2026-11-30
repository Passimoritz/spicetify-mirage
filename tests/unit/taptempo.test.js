// node tests/unit/taptempo.test.js
// Tempo antippen (taptempo.js): Tempo aus gleichmäßigen Taps, ungleichmäßige zählen nicht, Speicher je Song begrenzt.
const assert = require("assert");
const { load } = require("./load.js");
const { tempoFromTaps, differs, tapBpmOf, setTapBpm, TAP_MAX } = load("taptempo.js");

const taps = (bpm, n, jitter = 0, seed = 1) => {
  let s = seed, t = 1000;
  const out = [];
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    out.push(t + ((s / 2147483647) - 0.5) * 2 * jitter);
    t += 60000 / bpm;
  }
  return out;
};

// zu wenige Taps: noch kein Tempo
assert.deepStrictEqual(tempoFromTaps(taps(128, 4)), { bpm: 0, steady: false, n: 4 });
// gleichmäßig: genau
for (const b of [72, 90, 128, 140, 160]) {
  const r = tempoFromTaps(taps(b, 9));
  assert.ok(r.steady && Math.abs(r.bpm - b) < 0.2, `${b} BPM: ${JSON.stringify(r)}`);
}
// menschlich (±15 ms): noch gleichmäßig und auf ±1 BPM
const human = tempoFromTaps(taps(124, 9, 15, 7));
assert.ok(human.steady && Math.abs(human.bpm - 124) < 1.5, JSON.stringify(human));
// unruhig (±80 ms bei 120 BPM): zählt nicht
assert.strictEqual(tempoFromTaps(taps(120, 9, 80, 3)).steady, false);
// halbes/doppeltes Tempo wird gefaltet (auf Halbe getippte 174er Drum & Bass → 87)
assert.ok(Math.abs(tempoFromTaps(taps(43.5, 9)).bpm - 87) < 0.2);
assert.ok(Math.abs(tempoFromTaps(taps(240, 9)).bpm - 120) < 0.2);
// nur die letzten 9 Taps zählen: ein Tempowechsel beim Tippen setzt sich durch
const mixed = [...taps(100, 6), ...taps(130, 9).map((x) => x + 10000)];
assert.ok(Math.abs(tempoFromTaps(mixed).bpm - 130) < 0.3, JSON.stringify(tempoFromTaps(mixed)));

// abweichend: mehr als 2 %
assert.strictEqual(differs(128, 120), true);
assert.strictEqual(differs(120.5, 120), false);
assert.strictEqual(differs(120, 0), true);

// Speicher je Song
const cfg = {};
setTapBpm(cfg, "spotify:local:a", 128.04);
assert.strictEqual(tapBpmOf(cfg, "spotify:local:a"), 128);
assert.strictEqual(tapBpmOf(cfg, "spotify:local:b"), 0);
setTapBpm(cfg, "spotify:local:a", 0);
assert.strictEqual("spotify:local:a" in cfg.tapBpm, false);
cfg.tapBpm = { x: 9999 };
assert.strictEqual(tapBpmOf(cfg, "x"), 0, "unsinnige Werte zählen nicht");
for (let i = 0; i < TAP_MAX + 20; i++) setTapBpm(cfg, "u" + i, 100);
assert.strictEqual(Object.keys(cfg.tapBpm).length, TAP_MAX);
assert.strictEqual(tapBpmOf(cfg, "u0"), 0, "die ältesten fallen heraus");
assert.strictEqual(tapBpmOf(cfg, "u" + (TAP_MAX + 19)), 100);

console.log("taptempo: ok");
