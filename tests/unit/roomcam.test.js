// node tests/unit/roomcam.test.js
// Kamera der 3D-Tiefe (roomcam.js): in Ruhe genau das gewohnte Bild, die Musik führt (Schweben, heran im Aufbau,
// Schwung auf dem Drop, Kran im Outro), eigene Eingabe mit Grenzen und Rückkehr, Ruhe ohne Fahrten; Eingabe nur auf
// dem leeren Hintergrund; Einstellung, Dialog, Menü und Ebenen der Bühne.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const { createRoomCam, isBackground, LIM } = load("roomcam.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", "..", "src", f), "utf8");
const run = (cam, secs, pxAt, still = false, t0 = 0) => {
  let v;
  for (let i = 0; i < secs * 30; i++) v = cam.update(1 / 30, t0 + (i * 1000) / 30, pxAt(i / 30), still);
  return { ...v };
};
const len = (v) => Math.hypot(v.x, v.y, v.z);
// Ruhe: kein Blick, kein Jubel, kein Verfolger, keine Welle
const REST = { x: 0, y: 0, z: 0, r: 0, fg: 0, fly: 0, calm: 0, hx: 0, hy: 0, ca: -1, cx: 0, cy: 0, sa: 0, sx: 0, sy: 0, wv: -1, ws: 0, bt: -1 };

// ---- Ruhe (Ruhe-Preset/weniger Bewegung) ohne Eingabe: genau 0 – das Bild ist die gewohnte flache Bühne
{
  const cam = createRoomCam();
  const v = run(cam, 30, (t) => ({ kind: t < 10 ? "verse" : "drop", dropHit: Math.abs(t - 10) < 0.02, build: 0.7 }), true);
  assert.deepStrictEqual(v, { ...REST }, "rest: no moves");
}
// ---- die Musik bewegt; immer in Grenzen
{
  const cam = createRoomCam();
  const song = (t) => ({ kind: t < 20 ? "verse" : t < 30 ? "pre" : t < 50 ? "chorus" : t < 70 ? "drop" : "outro", build: t >= 20 && t < 30 ? (t - 20) / 10 : 0, dropHit: Math.abs(t - 50) < 0.02 });
  let minX = 9, maxX = -9, maxZ = -9;
  for (let i = 0; i < 90 * 30; i++) {
    const t = i / 30, v = cam.update(1 / 30, t * 1000, song(t), false);
    assert.ok(Math.abs(v.x) <= 1.15 && v.y >= -0.85 && v.y <= 1 && v.z >= -0.55 && v.z <= 1 && Math.abs(v.r) <= (4 * Math.PI) / 180 + 1e-9, "within limits at " + t.toFixed(1) + " " + JSON.stringify(v));
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    maxZ = Math.max(maxZ, v.z);
  }
  assert.ok(maxX - minX > 0.3, "verse/change: the view wanders");
  assert.ok(maxZ > 0.3, "build/drop: moves in");
  const c = createRoomCam();
  run(c, 1, () => ({ kind: "verse" }));
  run(c, 0.2, (t) => ({ kind: "drop", dropHit: t < 0.04 }), false, 1000);
  assert.ok(c.auto.swoop >= 0, "drop: swoop over the crowd");
}
// ---- Kamera wie ein Kameramann: je Abschnitt eine weiche Fahrt (kein Zittern, keine Richtungswechsel mitten in
// der Fahrt), Neigung höchstens 1,5°, Handkamera nur ein Hauch
{
  // (fester Zufall: die erste passende Einstellung – für die Strophe die Seitfahrt von links)
  const cam = createRoomCam(() => 0);
  let last = null, turns = 0, maxR = 0;
  for (let i = 0; i < 9 * 30; i++) {
    const v = cam.update(1 / 30, (i * 1000) / 30, { kind: "verse" }, false);
    if (last != null && i > 3) {
      const dx = v.x - last;
      if (Math.sign(dx) && Math.sign(dx) !== Math.sign(cam._dir || dx) && Math.abs(dx) > 1e-4) turns++;
      if (Math.abs(dx) > 1e-4) cam._dir = dx;
    }
    last = v.x;
    maxR = Math.max(maxR, Math.abs(v.r));
  }
  assert.ok(turns === 0, "one move per section, no back and forth: " + turns);
  assert.ok(Math.abs(last) > 0.5, "the verse moves clearly sideways: " + last.toFixed(2));
  assert.ok(maxR > 0 && maxR <= (1.5 * Math.PI) / 180 + 1e-9, "tilt in the side move, at most 1.5°: " + maxR);
  // nach der Fahrt steht die Kamera still und gerade (kein Wackeln, keine Handkamera)
  const a1 = { ...cam.update(1 / 30, 9500, { kind: "verse" }, false) };
  let moved = 0;
  for (let i = 0; i < 90; i++) {
    const v = cam.update(1 / 30, 9500 + (i * 1000) / 30, { kind: "verse" }, false);
    moved = Math.max(moved, Math.abs(v.x - a1.x), Math.abs(v.y - a1.y), Math.abs(v.r));
  }
  assert.ok(moved < 0.01, "after the move: still, no wobble: " + moved);
}
// ---- Bibliothek der Einstellungen: Dauer 5–8 s (Reißschwenk ≤ 0,6 s), deutlich, gekippt höchstens 4°
const { SHOTS, pickShot, familyOf, hardCut } = load("roomcam.js");
for (const [k, sh] of Object.entries(SHOTS)) {
  if (sh.whip) assert.ok(sh.dur <= 0.6, k + ": whip pan short");
  else assert.ok(sh.dur >= 5 && sh.dur <= 8, `${k}: duration ${sh.dur}`);
  assert.ok(Math.hypot(sh.p[0], sh.p[1], sh.p[2]) >= 0.3, k + ": clear move");
  assert.ok(Math.abs(sh.p[3]) <= (4 * Math.PI) / 180 + 1e-9, k + ": tilted at most 4°");
}
// ---- Auswahl: nach Abschnitt und Genre, nie zweimal dieselbe hintereinander, „calm“ nur ruhige
{
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const kinds = ["intro", "verse", "pre", "chorus", "drop", "break", "bridge", "outro"];
  for (const key of ["techno", "trap", "rock", "ballad", "pop", undefined]) {
    let last = "";
    for (let i = 0; i < 300; i++) {
      const kind = kinds[i % kinds.length], id = pickShot(kind, key, i % 2 ? 0.9 : 0.4, last, rnd);
      assert.ok(id && SHOTS[id], `${key}/${kind}: a shot`);
      assert.ok(id !== last, `${key}/${kind}: not ${id} twice`);
      last = id;
      const c = pickShot(kind, key, 0.9, last, rnd, "calm");
      assert.ok(!c || SHOTS[c].calm, `calm: ${c} is calm`);
    }
  }
  const set = (kind, key, e) => { const out = new Set(); let l = ""; for (let i = 0; i < 200; i++) out.add((l = pickShot(kind, key, e, l, rnd))); return out; };
  assert.ok(set("drop", "techno", 0.9).has("flyThrough"), "techno, big drop: flight through the beams");
  assert.ok([...set("drop", "metal", 0.9)].every((s) => /^(dutch|side)/.test(s)) && set("drop", "rock", 0.9).has("dutchL"), "rock/metal: tilted and sideways");
  assert.ok(set("verse", "trap", 0.6).has("lowHero") && set("verse", "trap", 0.6).has("shoulder"), "hip-hop: low and over the shoulder");
  assert.ok([...set("outro", "ballad", 0.3)].every((s) => s === "pullBack" || s === "highWide"), "ballad: pulls back at the end");
  assert.ok(set("chorus", "pop", 0.8).has("orbit"), "chorus: orbit");
  assert.ok(set("pre", "pop", 0.8).has("hookIn"), "build: in on the hook");
  assert.strictEqual(familyOf("techhouse"), "techno");
  assert.ok(hardCut("pre", "drop", 0.9) && !hardCut("verse", "chorus", 0.9), "hard cut");
}
// ---- harter Wechsel: erst ein Reißschwenk (≤ 0,6 s), dann die Einstellung des Abschnitts
{
  const cam = createRoomCam(() => 0);
  run(cam, 2, () => ({ kind: "pre", key: "techno", energy: 0.9 }));
  cam.update(1 / 30, 3000, { kind: "drop", key: "techno", energy: 0.9 }, false);
  assert.ok(/^whip/.test(cam.auto.shot) && cam.auto.next, "whip pan first: " + cam.auto.shot);
  run(cam, 0.7, () => ({ kind: "drop", key: "techno", energy: 0.9 }), false, 3100);
  assert.strictEqual(cam.auto.shot, "flyThrough", "then the flight through the beams");
  // schwerer Drop (Rock): deutlich gekippt (6–7,5°), weich; ein Drop in Pop bleibt ≤ 4°
  for (const [key, lo, hi] of [["metal", 6, 7.5], ["pop", 0, 4]]) {
    const hc = createRoomCam(() => 0);
    run(hc, 2, () => ({ kind: "verse", key, energy: 0.9 }));
    let mr = 0, jump = 0, pr = 0;
    for (let i = 0; i < 300; i++) {
      const w = hc.update(1 / 30, 5000 + i * 33, { kind: i < 2 ? "chorus" : "drop", key, energy: 0.9 }, false);
      mr = Math.max(mr, Math.abs(w.r));
      jump = Math.max(jump, Math.abs(w.r - pr));
      pr = w.r;
    }
    const deg = (mr * 180) / Math.PI;
    assert.ok(deg >= lo && deg <= hi + 1e-6, `${key}: drop tilted ${deg.toFixed(2)}° (expected ${lo}–${hi})`);
    assert.ok((jump * 180) / Math.PI < 0.6, `${key}: tilt smooth (${((jump * 180) / Math.PI).toFixed(2)}° per frame)`);
  }
  // Kamera-Art „off“: keine Fahrten der Musik
  const off2 = createRoomCam();
  let mx = 0;
  for (let i = 0; i < 600; i++) { const w = off2.update(1 / 30, i * 33, { kind: i < 300 ? "verse" : "drop", key: "rock" }, false, "off"); mx = Math.max(mx, Math.abs(w.x) + Math.abs(w.y) + Math.abs(w.z) + Math.abs(w.r)); }
  assert.strictEqual(mx, 0, "camera mode off: no moves");
}
// ---- eigene Eingabe: begrenzt, mit Schwung, nach 6 s oder Doppelklick zurück; Ruhe erlaubt Umsehen von Hand
{
  const cam = createRoomCam();
  run(cam, 1, () => ({}), true);
  cam.setDrag(true);
  for (let i = 0; i < 400; i++) cam.drag(40, -10, 1280, 1000);
  assert.strictEqual(cam.user.x, -LIM.x, "sideways look limited");
  assert.ok(cam.user.y >= LIM.yLo && cam.user.y <= LIM.yHi, "tilt limited");
  cam.setDrag(false);
  for (let i = 0; i < 50; i++) cam.wheel(-100, 1000);
  assert.strictEqual(cam.user.z, LIM.zHi, "zoom-in limited");
  let v = run(cam, 3, () => ({}), true, 1000);
  assert.ok(len(v) > 0.5, "rest: own view stays within 6 s");
  v = run(cam, 14, () => ({}), true, 4000);
  assert.deepStrictEqual(v, { ...REST }, "back after 6 s, exactly to 0");
  cam.drag(-200, 0, 1280, 30000);
  cam.reset();
  v = run(cam, 4, () => ({}), true, 30000);
  assert.deepStrictEqual(v, { ...REST }, "double-click: back");
}
// ---- Spiel mit dem Raum: Zeiger (Blick lehnt sich ein wenig hin, weg = zurück), Klick (Jubel), Halten (Verfolger)
{
  const cam = createRoomCam(() => 0);
  cam.hover(1, 0);
  let v = run(cam, 3, () => ({ kind: "" }), false);
  assert.ok(v.x > 0.08 && v.x <= 0.13 && v.y > 0.04 && v.y <= 0.08, "pointer top right: view to the top right, only a little: " + JSON.stringify(v));
  cam.hoverOut();
  v = run(cam, 6, () => ({ kind: "" }), false);
  assert.ok(v.x === 0 && v.y === 0, "pointer gone: exactly back");
  const still = createRoomCam();
  still.hover(1, 1);
  assert.deepStrictEqual(run(still, 3, () => ({ kind: "verse" }), true), REST, "reduced motion: the pointer moves nothing");
  cam.tap(0.3, 0.8);
  v = run(cam, 0.5, () => ({ kind: "" }), false);
  assert.ok(v.ca > 0.4 && v.ca < 0.6 && v.cx === 0.3 && v.cy === 0.8, "click: cheer at that spot");
  cam.tap(0.9, 0.9);
  run(cam, 0.05, () => ({ kind: "" }), false);
  assert.ok(cam.view.cx === 0.9, "next click: new spot");
  cam.tap(0.1, 0.1);
  run(cam, 0.1, () => ({ kind: "" }), false);
  assert.ok(cam.view.cx === 0.9, "double-click: no second cheer");
  v = run(cam, 3.5, () => ({ kind: "" }), false);
  assert.ok(v.ca === -1, "cheer fades");
  cam.spotOn(0.2, 0.6);
  v = run(cam, 0.6, () => ({ kind: "" }), false);
  assert.ok(v.sa > 0.9 && Math.abs(v.sx - 0.2) < 1e-6, "hold: follow spot on");
  cam.spotMove(0.8, 0.7);
  v = run(cam, 0.15, () => ({ kind: "" }), false);
  assert.ok(v.sx > 0.3 && v.sx < 0.75, "follow spot trails with a delay: " + v.sx);
  cam.spotOff();
  v = run(cam, 4, () => ({ kind: "" }), false);
  assert.ok(v.sa === 0 && v.sx > 0.79, "release: follow spot fades out");
}
// ---- Song im Raum: Drop = Stoßwelle (stark), Refrain nach Aufbau = kleinere, Takt-Lichtwellen; Ruhe: nichts
{
  const cam = createRoomCam(() => 0);
  run(cam, 2, () => ({ kind: "pre", energy: 0.7 }));
  let v = run(cam, 0.3, (t) => ({ kind: "drop", energy: 0.9, dropHit: t < 0.04, barIdx: 8 }), false, 2000);
  assert.ok(v.wv > 0.2 && v.wv < 0.4 && v.ws === 1, "drop: shockwave running: " + JSON.stringify(v));
  v = run(cam, 2.5, (t) => ({ kind: "drop", energy: 0.9, barIdx: 8 }), false, 2300);
  assert.ok(v.wv === -1, "shockwave over");
  v = run(cam, 0.2, () => ({ kind: "drop", energy: 0.9, barIdx: 9 }), false, 5000);
  assert.ok(v.bt > 0.1 && v.bt < 0.3, "new bar in the drop: light wave");
  const c2 = createRoomCam(() => 0);
  run(c2, 2, () => ({ kind: "pre", energy: 0.7 }));
  v = run(c2, 0.2, () => ({ kind: "chorus", energy: 0.7, barIdx: 3 }), false, 2000);
  assert.ok(v.wv > 0 && v.ws === 0.6, "chorus after the build: smaller wave");
  const calm = createRoomCam(() => 0);
  run(calm, 1, () => ({ kind: "pre", energy: 0.7 }), true);
  v = run(calm, 1, (t) => ({ kind: "drop", energy: 0.9, dropHit: t < 0.04, barIdx: 4 + Math.floor(t * 4) }), true, 1000);
  assert.deepStrictEqual(v, REST, "rest/reduced motion: no wave");
  // Break: die Kamera atmet (langsam, klein), nicht in der Kamera-Art „Von Hand“
  const br = createRoomCam(() => 0);
  let zs = [];
  for (let i = 0; i < 20 * 30; i++) zs.push(br.update(1 / 30, (i * 1000) / 30, { kind: "break" }, false, "off").z);
  assert.ok(zs.every((z) => z === 0), "manual: no breathing");
}
// ---- Eingabe nur auf dem Hintergrund
{
  const node = (cls, parent, tag = "div") => ({ tag, cls, parent, closest(sel) { for (let n = this; n; n = n.parent) if (sel.split(",").some((x) => n.match(x.trim()))) return n; return null; }, match(x) { return x === this.tag || x === "." + this.cls; } });
  const host = node("host", null);
  host.contains = (t) => { for (let n = t; n; n = n.parent) if (n === host) return true; return false; };
  const bg = node("m-im-bg", host), btn = node("m-im-play", host, "button"), line = node("m-im-line", host), out = node("x", null);
  assert.ok(isBackground(host, host) && isBackground(host, bg), "background");
  assert.ok(!isBackground(host, btn) && !isBackground(host, line) && !isBackground(host, out), "button, lyric line, foreign: no");
}
// ---- Einstellung (aus ab Werk), Dialog mit Beta, Kachel im Menü „Mehr“, Ebenen der Bühne
{
  assert.ok(/\bparty3d: false,/.test(read("config.js")), "party3d is off by default");
  const st = read("settings.js");
  const party = st.slice(st.indexOf('field(t("partyVenue")'), st.indexOf('subhead(t("ps_light"))'));
  assert.ok(party.includes('toggle("party3d"'), "switch in the party group next to the venue");
  assert.ok(/const BETA = new Set\(\["party3d"\]\)/.test(st) && st.includes('el("span", "m-beta", t("betaTag"))'), "'Beta' pill in the dialog");
  const im = read("immersive.js");
  const tiles = im.slice(im.indexOf("function quickTiles("), im.indexOf("function lyricOpts("));
  assert.ok(/tile\(t\("party3d"\)[\s\S]*cfg\.party3d = !cfg\.party3d;[\s\S]*save\(\);[\s\S]*m-beta/.test(tiles), "tile in the 'More' menu toggles, saves and carries 'Beta'");
  assert.ok(/view: depthView\(dt, px\)/.test(im), "the stage gets the camera view");
  const ven = read("venue.js");
  for (const d of ["0.12", "0.35, 1.1", "0.5", "0.62, 0, true", "1.1"]) assert.ok(ven.includes(`layer(ctx, st, ${d})`), "layer at depth " + d);
  assert.ok((ven.match(/^ *L\(0\.\d+\);/gm) || []).length >= 20, "decor far/mid/near per venue");
  assert.ok((ven.match(/dfx.drawMotes/g) || []).length === 4 && ven.includes("dfx.drawNear(ctx, st, v, lay, vw, vh, dm)"), "foreground and particles at four depths");
  assert.ok(/if \(st\.view\) layer\(ctx, st, 0\.6 \+ 0\.45 \*/.test(ven), "each crowd row at its own depth");
  // in Ruhe fasst layer() die Abbildung nicht an (die flache Bühne zeichnet genau wie ohne Tiefe; der Bildvergleich
  // im e2e-Fall party-3d prüft das am echten Bild)
  const rest = ven.slice(ven.indexOf("if (!v || (!v.x && !v.y && !v.z && !v.r)) {"), ven.indexOf("return;", ven.indexOf("if (!v || (!v.x && !v.y && !v.z && !v.r)) {")));
  assert.ok(rest && !/setTransform|stageCam\(/.test(rest), "without a view exactly the flat stage");
}

console.log("roomcam ok");
