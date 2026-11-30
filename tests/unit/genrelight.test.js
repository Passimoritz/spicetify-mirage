// 1.35 Lichtsprache je Genre (src/genrelight.js): Zuordnung der Genres, Lichtermeer-Farbe und das Verhalten je Bild
// (mit einem kleinen DOM-Ersatz: nur Klassen, data-*, style.opacity – mehr braucht das Modul nicht)
const assert = require("assert");
const { load } = require("./load.js");
const G = load("genrelight.js");
const { FAMILIES } = load("genres.js");

// ---- Zuordnung: Schlüssel und Verwandte
const want = { phonk: "phonk", techno: "techno", hardtechno: "techno", melodictechno: "techno", minimal: "techno", amapiano: "afro", gqom: "afro", afrobeat: "afro", afro: "afro", hyperpop: "hyperpop", chiptune: "hyperpop", kpop: "kpop", cpop: "kpop", tpop: "kpop", lofi: "lofi", pop: "", rock: "", house: "", "": "" };
for (const [k, l] of Object.entries(want)) assert.equal(G.langFor(k), l, `${k} → ${l}`);
// jede Lichtsprache hat mindestens einen echten Genre-Schlüssel
const keys = new Set(Object.values(FAMILIES).flat());
assert.ok(keys.size > 100);
for (const l of G.LANGS) assert.ok([...Object.entries(want)].some(([k, v]) => v === l && keys.has(k)), "Schlüssel für " + l);

// ---- Lichtermeer: Farbe des Teils, hell wie ein Display
assert.deepEqual(G.seaColor([[200, 0, 100], [0, 50, 100], [10, 10, 10]], 0), [235, 0, 118]);
assert.deepEqual(G.seaColor([[200, 0, 100], [0, 50, 100], [10, 10, 10]], 4), [0, 118, 235]);
assert.deepEqual(G.seaColor(null, 0), [170, 200, 255].map((v) => Math.round(Math.min(255, (v * 235) / 255))));

// ---- Verhalten je Bild mit DOM-Ersatz
function fakeEl(tag) {
  const cls = new Set();
  const el = {
    tag, children: [], dataset: {}, style: { opacity: "", setProperty() {}, animationDuration: "" }, isConnected: true,
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, on) => (on ?? !cls.has(c) ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) },
    set className(v) { cls.clear(); String(v).split(" ").filter(Boolean).forEach((c) => cls.add(c)); },
    get className() { return [...cls].join(" "); },
    setAttribute() {}, append(...k) { el.children.push(...k); }, prepend(k) { el.children.unshift(k); }, after(k) { el.next = k; },
    querySelector: (s) => (s === ".m-im-venue" ? venue : null),
  };
  return el;
}
const venue = fakeEl("canvas");
const root = fakeEl("div");
global.document = { createElement: fakeEl };
global.localStorage = { getItem: () => null };
global.performance = { now: () => 0 };
let flashes = 0, allow = true;
const gl = G.createGenreLight({ host: () => root, takeFlash: () => (allow ? (flashes++, true) : false) });
const box = () => venue.next;
const kid = (n) => box().children.find((c) => c.className === "m-glx-" + n);
const px = (o) => ({ key: "phonk", fx: true, energy: 0.8, phase: 0, kickHit: false, kickEnv: 0, build: 0, bass: 0, bassPulse: 0, tempo: 140, scene: 0, spin: 0, mt: 0, level: 4, flash: 0.5, flashGo: true, lasers: 6, beamVis: 1, ...o });
const on = { on: true, flash: true, now: 0 };
const pal = [[255, 0, 80], [0, 200, 255], [255, 200, 0]];

// Phonk: Stoß genau beim Überschreiten des Offbeats, mit Freigabe aus dem Budget; danach klingt er ab
gl.frame(px({ phase: 0.4 }), pal, 0.016, on);
assert.equal(gl.lang, "phonk");
assert.equal(box().dataset.lang, "phonk");
assert.ok(box().classList.contains("is-on"));
gl.frame(px({ phase: 0.55 }), pal, 0.016, on);
const s0 = Number(kid("stab").style.opacity);
assert.ok(s0 > 0.4 && flashes === 1, "Stoß auf dem Offbeat " + s0);
for (let k = 0; k < 20; k++) gl.frame(px({ phase: 0.6 + k * 0.01 }), pal, 0.016, on);
assert.ok(Number(kid("stab").style.opacity) < 0.05, "Stoß klingt ab");
assert.ok(Number(kid("haze").style.opacity) > 0.3 && Number(kid("grain").style.opacity) > 0, "Dunst und Korn");
// ohne Blitze: nur ein schwacher Schimmer, kein Budget
flashes = 0;
gl.frame(px({ phase: 0.3 }), pal, 0.016, { ...on, flash: false });
gl.frame(px({ phase: 0.6 }), pal, 0.016, { ...on, flash: false });
assert.ok(flashes === 0 && Number(kid("stab").style.opacity) <= 0.14, "Keine Blitze: kein Stoß");

// Techno: Treffer nur auf der Kick, mit Budget; ohne Freigabe nur ein Heben; im Aufbau ziehen die Köpfe zusammen
const t1 = px({ key: "techno", kickHit: true });
gl.frame(t1, pal, 0.016, on);
assert.ok(Number(kid("hit").style.opacity) >= 0.4, "weißer Treffer");
allow = false;
for (let k = 0; k < 10; k++) gl.frame(px({ key: "techno" }), pal, 0.016, on);
gl.frame(px({ key: "techno", kickHit: true }), pal, 0.016, on);
const lift = Number(kid("hit").style.opacity);
assert.ok(lift > 0.1 && lift < 0.2, "ohne Freigabe nur ein kurzes Heben " + lift);
allow = true;
const b = px({ key: "techno", build: 0.8, conv: 0 });
gl.frame(b, pal, 0.016, on);
assert.ok(b.conv >= 0.7, "Aufbau: Köpfe zur Mitte");

// Afro: Welle folgt dem Bass
gl.frame(px({ key: "amapiano", bass: 0 }), pal, 0.016, on);
const w0 = Number(kid("wave").style.opacity);
gl.frame(px({ key: "amapiano", bass: 0.9 }), pal, 0.016, on);
assert.ok(Number(kid("wave").style.opacity) > w0 + 0.4, "Bass hebt die Welle");

// Hyperpop: RGB-Versatz beim Drop, kurz; ohne Blitze nie
gl.frame(px({ key: "hyperpop", dropHit: true }), pal, 0.016, { ...on, now: 1000 });
assert.ok(root.classList.contains("is-glx-rgb"));
gl.frame(px({ key: "hyperpop" }), pal, 0.016, { ...on, now: 1230 });
assert.ok(!root.classList.contains("is-glx-rgb"), "nach 220 ms vorbei");
gl.frame(px({ key: "hyperpop", dropHit: true }), pal, 0.016, { ...on, flash: false, now: 2000 });
assert.ok(!root.classList.contains("is-glx-rgb"), "Keine Blitze: kein Versatz");

// K-Pop: Lichtermeer im Refrain, Farbe des Teils
const k1 = px({ key: "kpop", kind: "chorus", energy: 0.75, scene: 1 });
gl.frame(k1, pal, 0.016, on);
assert.ok(k1.sea > 0.9 && k1.seaCol[2] === 235, "Lichtermeer in Farbe B " + JSON.stringify(k1.seaCol));
const k2 = px({ key: "kpop", kind: "verse", energy: 0.3 });
gl.frame(k2, pal, 0.016, on);
assert.equal(k2.sea, 0, "leise Strophe: kein Meer");

// Lo-Fi: halbe Geschwindigkeit, keine Stroboskope, keine Laser
let lp = px({ key: "lofi", spin: 0, mt: 0 });
gl.frame(lp, pal, 0.016, on);
let spin = 0, mt = 0, out;
for (let k = 1; k <= 60; k++) {
  spin += 0.02;
  mt += 0.016;
  out = px({ key: "lofi", spin, mt });
  gl.frame(out, pal, 0.016, on);
}
assert.ok(Math.abs(out.spin - spin / 2) < 0.02 && Math.abs(out.mt - mt / 2) < 0.02, "halbes Tempo " + out.spin + " " + out.mt);
assert.ok(out.level <= 3 && !out.flashGo && out.flash === 0 && out.lasers === 0, "keine Stroboskope, keine Laser");

// aus: ohne Bühneneffekte, bei Gesprochenem, fremde Genres
gl.frame(px({ key: "phonk" }), pal, 0.016, { ...on, on: false });
assert.ok(!box().classList.contains("is-on") && gl.lang === "");
gl.frame(px({ key: "pop" }), pal, 0.016, on);
assert.equal(gl.lang, "");
gl.frame(px({ key: "phonk", fx: false }), pal, 0.016, on);
assert.equal(gl.lang, "");
console.log("genrelight: Zuordnung, Lichtermeer, Phonk/Techno/Afro/Hyperpop/K-Pop/Lo-Fi je Bild, Budget und Schalter ok");
