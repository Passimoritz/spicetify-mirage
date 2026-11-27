// node tests/unit/visualcheck.test.js
// Bausteine der nächtlichen Sichtprüfung (tools/ui-harness): das Lesen eines frisch entpackten Spotify mit
// Spicetifys Namensliste (xpui.js), der Seiten-Nachbau (pages.js) und die Endcodes von watch.js bei fehlendem Eingang.
// Das Rendern selbst braucht Electron und läuft mit „npm run check:visual“.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { spawnSync } = require("child_process");
const { loadXpui } = require("../../tools/ui-harness/xpui.js");
const { build } = require("../../tools/ui-harness/pages.js");

const ROOT = path.join(__dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mirage-visual-test-"));
const put = (f, s) => fs.writeFileSync(path.join(dir, f), s);

/* ---- 1) frisches Paket: Zufallsnamen werden lesbar, feste Farben zu Schema-Variablen */
put("xpui-snapshot.css", ".AbCdEfGhIjKlMnOpQrSt{color:#fff;background:#121212;border:1px solid #ffffff1a}.e-101234-button-primary__inner{color:#000}.Zz9Zz9Zz9Zz9Zz9Zz9Zz{color:#b3b3b3;box-shadow:0 2px #0000004d;fill:#abcdef}");
put("xpui-routes-search.css", ".QqQqQqQqQqQqQqQqQqQq{height:398px}.AbCdEfGhIjKlMnOpQrSt .x{color:#FFF6}");
put("user.css", ".mirage{color:red}");
put("spicetify-routes-x.css", ".x{}");
put("xpui-pip-mini-player.css", ".pip{}");
put("xpui.js", 'let p$=({children:e,shouldShowDropdown:t,id:i})=>(0,v.jsx)("div",{className:nJ()("QqQqQqQqQqQqQqQqQqQq",{WwWwWwWwWwWwWwWwWwWw:t}),id:i,role:"listbox",children:(0,v.jsx)(pq.a,{className:"LlLlLlLlLlLlLlLlLlLl",tabIndex:-1,children:e})});const a={clientVersion:"1.2.99.111.gabcdef12"};const k="main-onlyInScript"');
const map = path.join(dir, "css-map.json");
fs.writeFileSync(map, JSON.stringify({ AbCdEfGhIjKlMnOpQrSt: "main-trackList-trackListRow", Zz9Zz9Zz9Zz9Zz9Zz9Zz: "Root__main-view", NichtInDieserVersion1: "main-gone-gone" }));
{
  const xp = loadXpui(dir, map);
  assert.deepStrictEqual(xp.files, ["xpui-snapshot.css", "xpui-routes-search.css"], "Spicetifys eigene Dateien und andere Fenster bleiben draußen, der Schnappschuss zuerst");
  assert.strictEqual(xp.mapped, 2);
  assert.strictEqual(xp.mapTotal, 3);
  const css = xp.css("xpui-snapshot.css");
  assert.ok(css.startsWith(".main-trackList-trackListRow{color:var(--spice-text);background:var(--spice-main);border:1px solid rgba(var(--spice-rgb-text),0.102)}"), css);
  assert.ok(css.includes(".Root__main-view{color:var(--spice-subtext);box-shadow:0 2px #0000004d;fill:#abcdef}"), "Schwarz mit Deckkraft und unbekannte Farben bleiben");
  assert.ok(css.includes(".e-101234-button-primary__inner{color:var(--spice-sidebar)}"));
  assert.ok(xp.css("xpui-routes-search.css").includes(".main-trackList-trackListRow .x{color:rgba(var(--spice-rgb-text),0.4)}"), "kurze Schreibweise mit Deckkraft");
  assert.strictEqual(xp.css("user.css"), null);
  assert.strictEqual(xp.encore, "e-101234");
  assert.deepStrictEqual(xp.dropdown(), { box: "QqQqQqQqQqQqQqQqQqQq", open: "WwWwWwWwWwWwWwWwWwWw", list: "LlLlLlLlLlLlLlLlLlLl" });
  assert.strictEqual(xp.version(), "1.2.99.111.gabcdef12");
  assert.ok(xp.has("main-trackList-trackListRow") && xp.has("main-onlyInScript") && !xp.has("main-gone-gone"));
}
/* ---- 2) installiertes Spotify (ohne Namensliste): nichts wird umgeschrieben */
{
  const xp = loadXpui(dir, "");
  assert.ok(xp.css("xpui-snapshot.css").startsWith(".AbCdEfGhIjKlMnOpQrSt{color:#fff;"));
  assert.strictEqual(xp.mapped, 0);
}

/* ---- 3) Seiten-Nachbau */
{
  const P = build("e-101234", { box: "BOX", open: "OPEN", list: "LIST" }, (n) => n === "encore-text-body-medium");
  assert.deepStrictEqual(Object.keys(P.PAGES), ["home", "playlist", "album", "artist", "search"]);
  const SEL = vm.runInNewContext("(" + /const SEL = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(path.join(ROOT, "src", "selectors.js"), "utf8"))[1] + ")");
  for (const k of Object.keys(P.EXPECT)) assert.ok(k in SEL, `EXPECT.${k} gibt es in src/selectors.js`);
  for (const id of Object.keys(P.PAGES)) {
    const html = P.shell(id);
    for (const cls of ["Root__top-container", "Root__globalNav", "Root__nav-bar", "Root__main-view", "Root__right-sidebar", "Root__right-sidebar-peekContent", "Root__now-playing-bar", "LayoutResizer__inline-start"]) assert.ok(html.includes(cls), `${id}: ${cls}`);
    assert.ok(!P.shell(id, { side: false }).includes('class="Root__right-sidebar"'), "schmales Fenster: ohne rechte Leiste");
    // neue und alte Schreibweise der Textstile nebeneinander, wenn die Version die neue kennt
    assert.ok(html.includes("e-101234-text-body-medium encore-text-body-medium") && !html.includes("encore-text-body-small"));
    // jedes Element geschlossen: gleich viele öffnende wie schließende div
    assert.strictEqual((html.match(/<div[\s>]/g) || []).length, (html.match(/<\/div>/g) || []).length, `${id}: div-Paare`);
  }
  const search = P.shell("search");
  assert.ok(/class="BOX OPEN" id="recent-searches-dropdown-traits" role="listbox" data-h-dropdown><div class="LIST"/.test(search), "Suchvorschläge mit Spotifys Klassen");
  assert.ok(!P.shell("home").includes("data-h-dropdown"));
  // ohne gefundene Klassen: trotzdem ein Kasten, den Mirages Regeln über id und role treffen
  assert.ok(/class="" id="recent-searches-dropdown-traits" role="listbox"/.test(build("e-1", null).shell("search")));
}

/* ---- 4) watch.js: ein ausdrücklich genannter, fehlender Eingang ist ein Fehler (Code 2), kein „nichts zu prüfen“ */
{
  const src = fs.readFileSync(path.join(ROOT, "tools", "ui-harness", "watch.js"), "utf8");
  assert.ok(/if \(arg\("xpui", ""\)\) \{[\s\S]{0,160}process\.exit\(2\)/.test(src) && /--cssmap nicht gefunden[\s\S]{0,60}process\.exit\(2\)/.test(src));
  assert.ok(/xp\.mapped < 250[\s\S]{0,260}process\.exit\(3\)/.test(src), "unpassende Namensliste: Code 3, keine Aussage");
  assert.ok(/fresh\.length\) \{[\s\S]{0,260}app\.exit\(1\)/.test(src), "neue Befunde: Code 1");
  const known = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "visual", "known.json"), "utf8"));
  assert.ok(Array.isArray(known.known));
  for (const k of known.known) assert.ok(k.check && k.key && k.note, "jeder bekannte Befund hat check, key und note");
  // der nächtliche Lauf reicht Werte anderer Schritte nur über env: weiter, nie in den Text von run:
  const yml = fs.readFileSync(path.join(ROOT, ".github", "workflows", "spotify-watch.yml"), "utf8");
  for (const block of yml.split(/\n {6}- /).filter((b) => /\n {8}run: /.test(b))) {
    const run = block.slice(block.indexOf("\n        run: "));
    assert.ok(!/\$\{\{/.test(run.split(/\n {6}\S/)[0]), "kein ${{ … }} im Text eines run-Schritts: " + block.slice(0, 60));
  }
  assert.ok(/check:visual/.test(yml) && /xvfb-run/.test(yml), "Sichtprüfung läuft im nächtlichen Lauf unter xvfb");
  assert.ok(/"check:visual": "electron tools\/ui-harness\/watch\.js"/.test(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")));
  // Electron ist nicht nötig, um den fehlenden Ordner zu melden – aber der Aufruf läuft über Electron: nur wenn es da ist
  const electron = path.join(ROOT, "node_modules", "electron", "cli.js");
  if (fs.existsSync(electron) && !process.env.CI) {
    const r = spawnSync(process.execPath, [electron, "tools/ui-harness/watch.js", "--xpui", "./gibt-es-nicht"], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
    assert.strictEqual(r.status, 2, "fehlender --xpui-Ordner: " + r.stderr);
  }
}

fs.rmSync(dir, { recursive: true, force: true });
console.log("visualcheck: ok (Namensliste und Farben, Suchvorschlag-Klassen, Seiten-Nachbau, Endcodes, Workflow)");
