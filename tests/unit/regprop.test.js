// node tests/unit/regprop.test.js
// [1.35] Keine Übergänge auf angemeldeten Variablen (@property) im Immersiv-Modus.
// Gefunden über den hängenden e2e-Fall „playful“: der Renderer stürzte bei Größenwechseln des Fensters ab
// (Zugriffsverletzung), sobald dort eine angemeldete Variable per transition glitt und ein Skript sie immer wieder neu
// setzte – die Farbfläche der Party (transition: --m-fc, je Takt neu) und der Schein der Leiste in der ruhigen
// Cover-Ansicht (transition: --m-p, alle 250 ms neu). Party offen, Fenster abwechselnd 1600/820/1280 px: meist nach
// 5–20 Wechseln, Cover nach 60–120; ohne diese beiden Übergänge in 3 × 200 bzw. 2 × 200 Wechseln kein Absturz
// (Electron 33 im Offscreen-Fenster, mit und ohne Grafikkarte). Ein schlichtes Blatt mit demselben Muster stürzte
// nicht ab – die genaue Bedingung in Chromium ist offen, darum hält dieser Test das Muster ganz aus dem Immersiv-Modus
// heraus. Der e2e-Fall „im-resize“ prüft dasselbe im echten Fenster.
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "..", "Mirage", "user.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const reg = new Set([...css.matchAll(/@property\s+(--[\w-]+)/g)].map((m) => m[1]));
assert.ok(reg.size >= 3, "angemeldete Variablen gefunden: " + [...reg]);

// Regeln mit Selektor und Block (verschachtelte @media-Blöcke: der innere Selektor zählt)
const bad = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  // (seit 1.35 im ganzen Stylesheet: dasselbe Muster saß auch an Spotifys Fortschrittsbalken und Play-Knöpfen –
  // Größenwechsel des Fensters gibt es dort genauso)
  const sel = m[1].trim(), body = m[2];
  for (const d of body.matchAll(/(?:^|;)\s*transition(?:-property)?\s*:([^;]*)/g)) {
    for (const p of reg) if (new RegExp(`(^|[\\s,])${p}(?![\\w-])`).test(d[1])) bad.push(`${sel.replace(/\s+/g, " ")}: transition ${p}`);
  }
}
assert.deepStrictEqual(bad, [], "Übergang auf angemeldeter Variable:\n  " + bad.join("\n  "));

// die beiden Stellen von damals: die Farbfläche gleitet als background-color, der Schein der Leiste ohne Übergang
const flash = css.match(/#mirage-immersive \.m-im-flash \{([^}]*)\}/)[1];
assert.match(flash, /transition:\s*background-color/, "Farbfläche: Farbe gleitet als background-color");
assert.match(flash, /background-color:\s*var\(--m-fc/, "Farbfläche: Farbe aus --m-fc");
assert.ok(!reg.has("--m-fc"), "--m-fc ist nicht mehr angemeldet (braucht es ohne Übergang nicht)");
assert.ok(!/\.m-sparse \.m-im-bar\s*\{[^}]*transition/.test(css), "ruhige Cover-Ansicht: kein Übergang am Schein der Leiste");

console.log("regprop: ok –", reg.size, "angemeldete Variablen, keine gleitet");
