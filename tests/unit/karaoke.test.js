// node tests/unit/karaoke.test.js
// Karaoke-Wertung mit künstlichen Signalen: eine Stimme aus Grundton und Obertönen, die die Einsätze und Töne
// trifft (oder eben nicht), Stille und ein lauter Raum ohne Stimme. Echte Mikrofone und echte Räume prüft das nicht.
const assert = require("assert");
const { load } = require("./load.js");
const K = load("karaoke.js");

const SR = 48000;
// Songstelle: 6 Zeilen à 3 s ab 20 s, je 4 Silben (0 / 0,5 / 1 / 1,5 s nach Zeilenanfang)
const START = 20000;
const lines = [];
for (let k = 0; k < 12; k++) {
  const t = 8000 + k * 3000;
  lines.push({ t, text: k % 4 === 2 ? "Forever singing in the light" : `Line number ${k} goes here`, syl: [0, 500, 1000, 1500].map((d) => ({ t: t + d, n: 3 })) });
}
// Analyse: alle 0,5 s ein Abschnitt, Akkord wechselt alle 3 s (Grundton, große Terz, Quinte)
const ROOTS = [0, 5, 7, 9];
const rootAt = (ms) => ROOTS[Math.floor(ms / 3000) % 4];
const segs = [];
for (let t = 0; t < 80; t += 0.5) {
  const r = rootAt(t * 1000), p = Array.from({ length: 12 }, (_, i) => 0.05 + ((i * 7) % 5) * 0.01);
  p[r] = 1;
  p[(r + 4) % 12] = 0.7;
  p[(r + 7) % 12] = 0.6;
  segs.push({ t, p, l: -12 });
}

/* ---- Theme: Stelle wählen und verpacken */
const part = K.pickPart(lines, { pos: 0, min: 12000, max: 20000 });
assert.ok(part, "a passage is found");
assert.ok(part.end - part.start >= 12000 && part.end - part.start <= 20000, "length fits: " + (part.end - part.start));
assert.ok(lines[part.i0].t >= 8000, "not right at the start");
assert.equal(lines[part.i0].text, "Forever singing in the light", "the chorus (repeated line) takes priority");
assert.equal(K.pickPart([{ t: 9000, text: "only" }, { t: 12000, text: "two" }], { min: 12000, max: 20000 }), null, "too little text: no passage");
assert.equal(K.pickPart(lines, { min: 12000, max: 20000, used: new Set(lines.map((_, i) => i)) }), null, "all used up: no passage");
// lange Pause in der Stelle: nicht nehmen
const holey = [{ t: 9000, text: "a line here" }, { t: 10000, text: "b line here" }, { t: 21000, text: "c line here" }, { t: 22000, text: "d line here" }, { t: 24000, text: "e line here" }];
assert.equal(K.pickPart(holey, { min: 12000, max: 20000 }), null, "instrumental break in the middle of the passage");

const P = K.partData(lines, { i0: 4, i1: 9, start: START, end: START + 18000 }, segs);
assert.equal(P.len, 18000);
assert.equal(P.ln.length, 6);
assert.equal(P.on.length, 24, "syllable timings become onsets");
assert.deepEqual(P.on.slice(0, 4), [0, 500, 1000, 1500]);
assert.equal(P.ch.length, ((18000 - K.CH_FROM) / K.CH_STEP) * 3, "three characters per 250 ms");
assert.deepEqual(K.chromaAt(P, 100), [rootAt(START + 100), (rootAt(START + 100) + 4) % 12, (rootAt(START + 100) + 7) % 12], "strongest class first");
assert.deepEqual(K.chromaAt(P, -3000).length, 3, "also before the passage (baseline)");
// nur Zeilenzeiten: ein Einsatz je Zeile
const plain = K.partData(lines.map(({ t, text }) => ({ t, text })), { i0: 4, i1: 9, start: START, end: START + 18000 }, []);
assert.deepEqual(plain.on, [0, 3000, 6000, 9000, 12000, 15000]);
assert.equal(plain.ch, "", "no analysis, no pitches");
// Silbenzeiten relativ zum Zeilenanfang werden erkannt
const rel = K.partData([{ t: 30000, text: "rel one", syl: [{ t: 0, n: 2 }, { t: 400, n: 2 }] }, { t: 33000, text: "rel two" }], { i0: 0, i1: 1, start: 30000, end: 36000 }, []);
assert.deepEqual(rel.on, [0, 400, 3000]);

/* ---- Grundton */
const sine = (f, n, a = 0.3) => Float32Array.from({ length: n }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / SR));
for (const f of [110, 196, 261.63, 440, 659.25, 880]) {
  const got = K.yin(sine(f, K.WIN), SR).f;
  assert.ok(Math.abs(got / f - 1) < 0.01, `YIN finds ${f} Hz (${got.toFixed(1)})`);
}
const pcDist = (a, b) => Math.min(Math.abs(a - b), 12 - Math.abs(a - b));
assert.ok(pcDist(K.pitchClass(440), 9) < 1e-9 && pcDist(K.pitchClass(261.63), 0) < 0.01 && pcDist(K.pitchClass(130.81), 0) < 0.01, "pitch class is octave-independent");
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
assert.equal(K.yin(Float32Array.from({ length: K.WIN }, () => 0.3 * rnd()), SR).f, 0, "noise has no fundamental");
assert.equal(K.toneMatch(0, [0, 4, 7]), 1, "root note scores fully");
assert.equal(K.toneMatch(6, [0, 4, 7]), 0, "tritone does not score");
assert.ok(K.toneMatch(0.5, [0, 4, 7]) > 0.6 && K.toneMatch(0.5, [0, 4, 7]) < 0.8, "a quarter tone off counts half");

/* ---- künstliche Aufnahmen */
// Signal ab 4 s vor der Stelle bis kurz danach
const T0 = -4000, N = Math.round(((P.len + 600 - T0) / 1000) * SR);
const at = (ms) => Math.round(((ms - T0) / 1000) * SR);
// Stimme: Grundton mit drei Obertönen, weicher Einsatz, je Silbe ein Ton aus dem Akkord (Grundton, Terz, Quinte, Grundton)
function voice(buf, { late = 0, wrong = false, amp = 0.25, octave = 0 } = {}) {
  P.on.forEach((on, i) => {
    const song = START + on, r = rootAt(song), step = [0, 4, 7, 0][i % 4] + (wrong ? 6 : 0);
    const f = 261.63 * Math.pow(2, (r + step) / 12 + octave);
    const a0 = at(on + late), n = Math.round(0.42 * SR);
    for (let k = 0; k < n && a0 + k < buf.length; k++) {
      const t = k / SR, env = Math.min(1, t / 0.025) * Math.min(1, (0.42 - t) / 0.04);
      const ph = 2 * Math.PI * f * t + 0.3 * Math.sin(2 * Math.PI * 5.5 * t);
      buf[a0 + k] += amp * env * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph) + 0.15 * Math.sin(4 * ph)) / 1.95;
    }
  });
  return buf;
}
// leiser Raum: etwas Rauschen
const quiet = () => Float32Array.from({ length: N }, () => 0.002 * rnd());
// lauter Raum: der Song selbst aus den Lautsprechern (Akkordtöne, Bass, Schlagzeug, Rauschen), auch vor der Stelle
function loudRoom(gain = () => 1) {
  const b = Float32Array.from({ length: N }, () => 0.02 * rnd());
  for (let i = 0; i < N; i++) {
    const ms = T0 + (i / SR) * 1000, r = rootAt(START + ms), t = i / SR, g = gain(ms);
    b[i] *= g;
    for (const [st, a] of [[0, 0.06], [4, 0.045], [7, 0.045], [-12, 0.08]]) b[i] += g * a * Math.sin(2 * Math.PI * 261.63 * Math.pow(2, (r + st) / 12) * t);
    const beat = ((ms % 500) + 500) % 500;
    if (beat < 120) b[i] += g * 0.25 * Math.exp(-beat / 30) * Math.sin(2 * Math.PI * 55 * (beat / 1000));
  }
  return b;
}
const take = (sig) => K.scoreTake(K.featsOf(sig, SR, T0), P);

const good = take(voice(quiet()));
console.log("good:", JSON.stringify(good));
assert.ok(good.s >= 75, "hits onsets and notes: high score " + good.s);
assert.ok(good.t >= 70 && good.p >= 70 && good.d >= 90, "all three parts high: " + JSON.stringify(good));
assert.equal(good.loud, false, "quiet room");

const low = take(voice(quiet(), { octave: -1 }));
assert.ok(Math.abs(low.p - good.p) <= 15, `an octave lower counts the same: ${low.p} / ${good.p}`);

const late = take(voice(quiet(), { late: 300 }));
console.log("300 ms late:", JSON.stringify(late));
assert.ok(late.t <= good.t - 15, `300 ms late: worse timing (${late.t} vs ${good.t})`);
assert.ok(late.d >= 80, "singing late still counts as taking part");

const off = take(voice(quiet(), { late: 80 }));
assert.ok(off.t >= good.t - 10, `80 ms delay (speakers) is forgiven: ${off.t} / ${good.t}`);

const wrong = take(voice(quiet(), { wrong: true }));
console.log("wrong notes:", JSON.stringify(wrong));
assert.ok(wrong.p <= 30 && wrong.p <= good.p - 40, `wrong notes: worse pitch (${wrong.p} vs ${good.p})`);
assert.ok(wrong.t >= good.t - 15, "timing stays good with wrong notes");

const silent = take(new Float32Array(N));
console.log("silence:", JSON.stringify(silent));
assert.ok(silent.s <= 5 && silent.d === 0, "silence: no score " + JSON.stringify(silent));
const hiss = take(quiet());
assert.ok(hiss.s <= 5, "noise only: no score " + JSON.stringify(hiss));

const room = take(loudRoom());
console.log("loud room, no voice:", JSON.stringify(room));
assert.ok(room.s <= 20, "loud room without a voice gets no high score: " + JSON.stringify(room));

const both = take(voice(loudRoom(), { amp: 0.5 }));
console.log("loud room with voice:", JSON.stringify(both));
assert.ok(both.s >= room.s + 30, `with a voice clearly more than without (${both.s} vs ${room.s})`);
assert.ok(both.t >= 50, "in a loud room timing carries: " + both.t);
// der Refrain ist 5 dB lauter als die Strophe davor (dort wurde der Raum gemessen): die Lautheit der Analyse
// hebt den Raumpegel mit, sonst hielte das Handy die lauteren Lautsprecher für Gesang
const segsUp = segs.map((x) => ({ ...x, l: x.t * 1000 < START ? -14 : -9 }));
const PUp = K.partData(lines, { i0: 4, i1: 9, start: START, end: START + 18000 }, segsUp);
assert.equal(PUp.lo.length, (18000 - K.CH_FROM) / K.CH_STEP, "one digit per 250 ms");
assert.equal(K.loudAt(PUp, -2000), -13.5, "loudness before the passage (1.5 dB steps)");
assert.equal(K.loudAt(PUp, 2000), -9, "loudness within the passage");
const louder = (ms) => (ms < 0 ? 1 : Math.pow(10, 5 / 20));
const chorus = K.scoreTake(K.featsOf(loudRoom(louder), SR, T0), PUp);
console.log("room getting louder, no voice:", JSON.stringify(chorus));
assert.ok(chorus.s <= 20, "louder chorus without a voice gets no high score: " + JSON.stringify(chorus));
// Gegenprobe: ohne die Lautheit der Analyse hielte das Handy den lauteren Refrain für Gesang
const blind = K.scoreTake(K.featsOf(loudRoom(louder), SR, T0), { ...PUp, lo: "" });
assert.ok(blind.s > chorus.s + 15, "loudness makes the difference: " + JSON.stringify(blind));
const chorusSung = K.scoreTake(K.featsOf(voice(loudRoom(louder), { amp: 0.8 }), SR, T0), PUp);
console.log("room getting louder, with voice:", JSON.stringify(chorusSung));
assert.ok(chorusSung.s >= chorus.s + 30, "with a voice clearly more: " + JSON.stringify(chorusSung));
// die Stimme nur gut 5 dB über dem Raum: weniger sicher, aber nicht besser als klar gesungen
const faint = take(voice(loudRoom(), { amp: 0.3 }));
console.log("loud room, quiet voice:", JSON.stringify(faint));
assert.ok(faint.s <= both.s && faint.s >= room.s + 30, "quiet in a loud room lands in between: " + JSON.stringify(faint));
// kaum lauter als der Raum (gut 2 dB): nicht vom Raum zu trennen, dann lieber keine Wertung als eine geratene
assert.ok(take(voice(loudRoom(), { amp: 0.2 })).s <= faint.s, "a drowned-out voice counts no more than an audible one");

// Klatschen und Reden ohne Ton im leisen Raum: Geräusche, aber kein Gesang
const claps = quiet();
for (let ms = 0; ms < P.len; ms += 350) {
  const a0 = at(ms + 37 * (Math.floor(ms / 350) % 5));
  for (let k = 0; k < 1800 && a0 + k < claps.length; k++) claps[a0 + k] += 0.4 * Math.exp(-k / 300) * rnd();
}
const clap = take(claps);
console.log("clapping:", JSON.stringify(clap));
assert.ok(clap.s <= 25, "clapping is not singing: " + JSON.stringify(clap));
// ein einziger langer Summton über die ganze Stelle: dabei, aber ohne Einsätze und meist neben den Tönen
const hum = quiet();
for (let i = at(0); i < at(P.len); i++) hum[i] += 0.2 * Math.sin((2 * Math.PI * 233.08 * (i - at(0))) / SR);
const humm = take(hum);
console.log("humming:", JSON.stringify(humm));
assert.ok(humm.s <= good.s - 30 && humm.t <= 30, "sustained tone: weak timing " + JSON.stringify(humm));

// Mikro erst nach dem Grundpegel an: trotzdem eine Wertung
const lateMic = K.scoreTake(K.featsOf(voice(quiet()), SR, T0).filter((x) => x.t > -200), P);
assert.ok(lateMic.s >= 60, "without a baseline it works with a fixed value: " + JSON.stringify(lateMic));
// ohne Tonhöhen der Analyse: Töne nicht messbar, Wertung aus Timing und Dabei
const noCh = K.scoreTake(K.featsOf(voice(quiet()), SR, T0), { ...P, ch: "" });
assert.equal(noCh.p, -1, "pitch not measurable");
assert.ok(noCh.s >= 70, "without analysis, timing and participation count: " + JSON.stringify(noCh));
// nur Zeilenzeiten: gröber, aber auch da trifft die Stimme
const coarse = K.scoreTake(K.featsOf(voice(quiet()), SR, T0), { ...P, on: P.ln.map((l) => l[0]) });
assert.ok(coarse.t >= 70, "line starts are hit: " + JSON.stringify(coarse));
// halb gesungen: Dabei etwa die Hälfte
const halfSig = voice(quiet());
halfSig.fill(0, at(9000 - 100));
const half = take(halfSig);
assert.ok(half.d >= 35 && half.d <= 65, "half sung: participation about half " + JSON.stringify(half));
assert.ok(half.s < good.s - 20, "half sung: less than fully sung");
// Rechenzeit: ein Fenster muss am Handy weit unter seinen 21 ms bleiben
const sig = voice(quiet()), t1 = process.hrtime.bigint();
const fs = K.featsOf(sig, SR, T0);
const perFrame = Number(process.hrtime.bigint() - t1) / 1e6 / fs.length;
console.log(`compute time: ${perFrame.toFixed(3)} ms per window`);
assert.ok(perFrame < 3, "cheap enough: " + perFrame);
console.log("karaoke: ok");
