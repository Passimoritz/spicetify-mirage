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

// ---- Ruhe (Ruhe-Preset/weniger Bewegung) ohne Eingabe: genau 0 – das Bild ist die gewohnte flache Bühne
{
  const cam = createRoomCam();
  const v = run(cam, 30, (t) => ({ kind: t < 10 ? "verse" : "drop", dropHit: Math.abs(t - 10) < 0.02, build: 0.7 }), true);
  assert.deepStrictEqual(v, { x: 0, y: 0, z: 0, r: 0 }, "Ruhe: keine Fahrten");
}
// ---- die Musik bewegt; immer in Grenzen
{
  const cam = createRoomCam();
  const song = (t) => ({ kind: t < 20 ? "verse" : t < 30 ? "pre" : t < 50 ? "chorus" : t < 70 ? "drop" : "outro", build: t >= 20 && t < 30 ? (t - 20) / 10 : 0, dropHit: Math.abs(t - 50) < 0.02 });
  let minX = 9, maxX = -9, maxZ = -9;
  for (let i = 0; i < 90 * 30; i++) {
    const t = i / 30, v = cam.update(1 / 30, t * 1000, song(t), false);
    assert.ok(Math.abs(v.x) <= 1.2 && v.y >= -0.7 && v.y <= 1 && v.z >= -0.6 && v.z <= 1.1, "in Grenzen bei " + t.toFixed(1));
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    maxZ = Math.max(maxZ, v.z);
  }
  assert.ok(maxX - minX > 0.3, "Strophe/Wechsel: der Blick wandert");
  assert.ok(maxZ > 0.3, "Aufbau/Drop: heran");
  const c = createRoomCam();
  run(c, 1, () => ({ kind: "verse" }));
  run(c, 0.2, (t) => ({ kind: "drop", dropHit: t < 0.04 }), false, 1000);
  assert.ok(c.auto.swoop >= 0, "Drop: Schwung über die Menge");
}
// ---- Kamera wie ein Kameramann: je Abschnitt eine weiche Fahrt (kein Zittern, keine Richtungswechsel mitten in
// der Fahrt), Neigung höchstens 1,5°, Handkamera nur ein Hauch
{
  const cam = createRoomCam();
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
  assert.ok(turns === 0, "eine Fahrt je Abschnitt, ohne Hin und Her: " + turns);
  assert.ok(Math.abs(last) > 0.5, "die Strophe fährt deutlich zur Seite: " + last.toFixed(2));
  assert.ok(maxR > 0 && maxR <= (1.5 * Math.PI) / 180 + 1e-9, "Neigung in der Seitfahrt, höchstens 1,5°: " + maxR);
  // nach der Fahrt steht die Kamera still und gerade (kein Wackeln, keine Handkamera)
  const a1 = { ...cam.update(1 / 30, 9500, { kind: "verse" }, false) };
  let moved = 0;
  for (let i = 0; i < 90; i++) {
    const v = cam.update(1 / 30, 9500 + (i * 1000) / 30, { kind: "verse" }, false);
    moved = Math.max(moved, Math.abs(v.x - a1.x), Math.abs(v.y - a1.y), Math.abs(v.r));
  }
  assert.ok(moved < 0.01, "nach der Fahrt: Stillstand ohne Wackeln: " + moved);
  // Fahrten dauern 5–8 s und sind deutlich
  const { MOVES } = load("roomcam.js");
  for (const [k, list] of Object.entries(MOVES)) for (const [to, dur] of list) {
    assert.ok(dur >= 5 && dur <= 8, `${k}: Dauer ${dur}`);
    assert.ok(Math.hypot(...to) >= 0.3, `${k}: deutliche Fahrt`);
  }
}
// ---- eigene Eingabe: begrenzt, mit Schwung, nach 6 s oder Doppelklick zurück; Ruhe erlaubt Umsehen von Hand
{
  const cam = createRoomCam();
  run(cam, 1, () => ({}), true);
  cam.setDrag(true);
  for (let i = 0; i < 400; i++) cam.drag(40, -10, 1280, 1000);
  assert.strictEqual(cam.user.x, -LIM.x, "Blick zur Seite begrenzt");
  assert.ok(cam.user.y >= LIM.yLo && cam.user.y <= LIM.yHi, "Neigen begrenzt");
  cam.setDrag(false);
  for (let i = 0; i < 50; i++) cam.wheel(-100, 1000);
  assert.strictEqual(cam.user.z, LIM.zHi, "Heranfahren begrenzt");
  let v = run(cam, 3, () => ({}), true, 1000);
  assert.ok(len(v) > 0.5, "Ruhe: eigener Blick bleibt innerhalb von 6 s");
  v = run(cam, 14, () => ({}), true, 4000);
  assert.deepStrictEqual(v, { x: 0, y: 0, z: 0, r: 0 }, "nach 6 s zurück, genau auf 0");
  cam.drag(-200, 0, 1280, 30000);
  cam.reset();
  v = run(cam, 4, () => ({}), true, 30000);
  assert.deepStrictEqual(v, { x: 0, y: 0, z: 0, r: 0 }, "Doppelklick: zurück");
}
// ---- Eingabe nur auf dem Hintergrund
{
  const node = (cls, parent, tag = "div") => ({ tag, cls, parent, closest(sel) { for (let n = this; n; n = n.parent) if (sel.split(",").some((x) => n.match(x.trim()))) return n; return null; }, match(x) { return x === this.tag || x === "." + this.cls; } });
  const host = node("host", null);
  host.contains = (t) => { for (let n = t; n; n = n.parent) if (n === host) return true; return false; };
  const bg = node("m-im-bg", host), btn = node("m-im-play", host, "button"), line = node("m-im-line", host), out = node("x", null);
  assert.ok(isBackground(host, host) && isBackground(host, bg), "Hintergrund");
  assert.ok(!isBackground(host, btn) && !isBackground(host, line) && !isBackground(host, out), "Knopf, Liedzeile, fremd: nein");
}
// ---- Einstellung (aus ab Werk), Dialog mit Beta, Kachel im Menü „Mehr“, Ebenen der Bühne
{
  assert.ok(/\bparty3d: false,/.test(read("config.js")), "party3d ist ab Werk aus");
  const st = read("settings.js");
  const party = st.slice(st.indexOf('field(t("partyVenue")'), st.indexOf('subhead(t("ps_light"))'));
  assert.ok(party.includes('toggle("party3d"'), "Schalter in der Party-Gruppe beim Ort");
  assert.ok(/const BETA = new Set\(\["party3d"\]\)/.test(st) && st.includes('el("span", "m-beta", t("betaTag"))'), "Pille „Beta“ im Dialog");
  const im = read("immersive.js");
  const tiles = im.slice(im.indexOf("function quickTiles("), im.indexOf("function lyricOpts("));
  assert.ok(/tile\(t\("party3d"\)[\s\S]*cfg\.party3d = !cfg\.party3d;[\s\S]*save\(\);[\s\S]*m-beta/.test(tiles), "Kachel im Menü „Mehr“ schaltet, speichert und trägt „Beta“");
  assert.ok(/view: depthView\(dt, px\)/.test(im), "die Bühne bekommt den Blick der Kamera");
  const ven = read("venue.js");
  for (const d of ["0.12", "0.35, 1.1", "0.5", "0.62, 0, true", "1.1"]) assert.ok(ven.includes(`layer(ctx, st, ${d})`), "Ebene in Tiefe " + d);
  assert.ok((ven.match(/^ *L\(0\.\d+\);/gm) || []).length >= 20, "Dekor fern/mitte/nah je Ort");
  assert.ok((ven.match(/dfx.drawMotes/g) || []).length === 4 && ven.includes("dfx.drawNear(ctx, st, v, lay, vw, vh, dm)"), "Vordergrund und Teilchen in vier Tiefen");
  assert.ok(/if \(st\.view\) layer\(ctx, st, 0\.6 \+ 0\.45 \*/.test(ven), "jede Reihe der Menge in eigener Tiefe");
  assert.ok(ven.includes("if (!v || (!v.x && !v.y && !v.z && !v.r)) {") && ven.includes("      stageCam(ctx, st);"), "ohne Blick genau die flache Bühne");
}

console.log("roomcam ok");
