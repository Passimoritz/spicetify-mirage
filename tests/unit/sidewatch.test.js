// node tests/unit/sidewatch.test.js
// Wächter für die rechte Seitenleiste (src/sidewatch.js): die Entscheidung „ist etwas zu sehen?“, der Umriss des
// Aufbaus, die Größenbegrenzung des Speichers und der Diagnosetext – mit kleinen DOM-Attrappen, ohne Browser.
// Dazu: immersive.js stellt den Abschluss des Schließens, bevor irgendetwas werfen kann.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");

Object.assign(globalThis, {
  window: { Spicetify: { Platform: { version: "1.2.99.111.gabc" } } },
  document: { documentElement: { dataset: {}, className: "", classList: { contains: () => false, remove() {} } }, addEventListener() {}, querySelector: () => null, getElementById: () => null },
  localStorage: { getItem: () => null, setItem() {} },
  addEventListener() {},
});
const { hasVisibleContent, outline, trimStore, formatSnapshots } = load("sidewatch.js");

/* ---- DOM-Attrappe: el(tag, { Stil und Maße }, Kinder oder Text …) */
const styles = new Map(), rects = new Map();
function el(tag, o = {}, ...kids) {
  const n = { tagName: tag.toUpperCase(), className: o.cls || "", children: [], childNodes: [] };
  for (const k of kids) {
    if (typeof k === "string") n.childNodes.push({ nodeType: 3, nodeValue: k });
    else {
      n.children.push(k);
      n.childNodes.push(k);
    }
  }
  const [x = 0, y = 0, w = 300, h = 40] = o.box || [];
  rects.set(n, { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
  styles.set(n, { display: "block", visibility: "visible", opacity: "1", overflow: "visible", position: "static", transform: "none", animationName: "none", animationPlayState: "running", ...o.css });
  return n;
}
const env = { style: (n) => styles.get(n), rect: (n) => rects.get(n) };
const BOUNDS = { left: 1000, top: 60, right: 1300, bottom: 800 };
const box = (y, h = 40) => [1000, y, 300, h];

/* ---- 1) hasVisibleContent */
{
  // leere Glasplatte: Hüllen mit Fläche, aber weder Text noch Bild
  const empty = el("div", { box: box(60, 740) }, el("div", { box: box(60, 740) }, el("aside", { box: box(60, 740) }, el("div", { box: box(60, 0) }))));
  assert.strictEqual(hasVisibleContent(empty, env, BOUNDS), false, "nur Hüllen: leer");
  assert.strictEqual(hasVisibleContent(null, env, BOUNDS), false);

  // Kopf mit Text
  const text = el("div", { box: box(60, 740) }, el("header", { box: box(60) }, el("span", { box: box(70, 20) }, "Friend Activity")));
  assert.strictEqual(hasVisibleContent(text, env, BOUNDS), true, "Text zählt");
  // nur Leerraum ist kein Text
  assert.strictEqual(hasVisibleContent(el("div", { box: box(60) }, el("span", { box: box(60) }, "  \n ")), env, BOUNDS), false);
  // ein Bild zählt auch ohne Text
  assert.strictEqual(hasVisibleContent(el("div", { box: box(60) }, el("img", { box: box(60, 300) })), env, BOUNDS), true, "Bild zählt");

  // alles da, aber versteckt: display none, Deckkraft 0, visibility hidden, keine Fläche
  const hidden = (css, b) => el("div", { box: box(60, 740) }, el("section", { box: b || box(60, 700), css }, el("span", { box: b || box(70, 20) }, "Text"), el("img", { box: b || box(100, 200) })));
  assert.strictEqual(hasVisibleContent(hidden({ display: "none" }), env, BOUNDS), false, "display none");
  assert.strictEqual(hasVisibleContent(hidden({ opacity: "0" }), env, BOUNDS), false, "Deckkraft 0 gilt für alles darunter");
  assert.strictEqual(hasVisibleContent(hidden({}, [1000, 60, 300, 0]), env, BOUNDS), false, "keine Höhe");
  // visibility: hidden am Elternteil – die Kinder erben es (ihr berechneter Stil sagt es selbst)
  const vh = el("div", { box: box(60, 740), css: { visibility: "hidden" } }, el("span", { box: box(70, 20), css: { visibility: "hidden" } }, "Text"));
  assert.strictEqual(hasVisibleContent(vh, env, BOUNDS), false, "visibility hidden");
  // … ein Kind darf sie wieder einschalten (Spotifys Hinweise unter html.mirage-im-open)
  const back = el("div", { box: box(60, 740), css: { visibility: "hidden" } }, el("span", { box: box(70, 20), css: { visibility: "visible" } }, "Text"));
  assert.strictEqual(hasVisibleContent(back, env, BOUNDS), true, "Kind mit visibility visible zählt");
  // Elternteil ohne Höhe, aber nicht abgeschnitten: das Kind ragt heraus und ist zu sehen
  const spill = el("div", { box: [1000, 60, 300, 0] }, el("span", { box: box(60, 20) }, "Text"));
  assert.strictEqual(hasVisibleContent(spill, env, BOUNDS), true);
  // … abgeschnitten nicht
  const clip = el("div", { box: [1000, 60, 300, 0], css: { overflow: "hidden" } }, el("span", { box: box(60, 20) }, "Text"));
  assert.strictEqual(hasVisibleContent(clip, env, BOUNDS), false, "Höhe 0 mit overflow hidden");
  // Inhalt hinausgeschoben (z. B. angehaltene Einfahr-Animation): außerhalb der Leiste zählt nicht
  const away = el("div", { box: box(60, 740) }, el("div", { box: [1300, 60, 300, 740] }, el("span", { box: [1320, 70, 100, 20] }, "Text")));
  assert.strictEqual(hasVisibleContent(away, env, BOUNDS), false, "außerhalb der Leiste");
  assert.strictEqual(hasVisibleContent(away, env, null), true, "ohne Grenzen zählt es");
  // nur ein Griff am Rand ohne Text
  assert.strictEqual(hasVisibleContent(el("div", { box: box(60, 740) }, el("div", { cls: "LayoutResizer__resize-bar", box: [1000, 60, 4, 740] })), env, BOUNDS), false);
}

/* ---- 2) outline */
{
  const tree = el("div", { cls: "Root__right-sidebar", box: box(60, 740) },
    el("div", { cls: "Root__right-sidebar-peek Root__right-sidebar-expanded a b", box: box(60, 740) },
      el("div", { cls: "Root__right-sidebar-peekContent", box: box(60, 740), css: { position: "absolute", transform: "matrix(1, 0, 0, 1, 248, 0)" } },
        el("aside", { box: box(60, 740), css: { opacity: "0", animationName: "fadeIn", animationPlayState: "paused" } },
          el("span", { box: box(70, 20), css: { visibility: "hidden" } }, "Geheimer Name")),
        el("div", { box: box(60, 0), css: { display: "none" } }, el("span", {}, "nie gezeigt")))));
  const lines = outline(tree, env);
  assert.strictEqual(lines[0], "div.Root__right-sidebar 300x740");
  assert.strictEqual(lines[1], " div.Root__right-sidebar-peek.Root__right-sidebar-expanded.a 300x740", "höchstens drei Klassen, eingerückt nach Tiefe");
  assert.strictEqual(lines[2], "  div.Root__right-sidebar-peekContent 300x740 p:a tf:matrix(1,0,0,1,248,0)");
  assert.strictEqual(lines[3], "   aside 300x740 o:0 anim:fadeIn/paused");
  assert.strictEqual(lines[4], "    span 300x20 v:hidden text:13", "Textlänge, nie der Text selbst");
  assert.strictEqual(lines[5], "   div 300x0 d:none");
  assert.strictEqual(lines.length, 6, "unter display none wird nicht weitergegangen");
  assert.ok(!lines.join("\n").includes("Geheimer"), "kein Text aus der Leiste");

  // Tiefe und Breite begrenzt
  let deep = el("p", {}, "x");
  for (let i = 0; i < 20; i++) deep = el("div", {}, deep);
  const dl = outline(deep, env, { depth: 8 });
  assert.strictEqual(dl.length, 9);
  assert.strictEqual(dl[8].trim(), "… 1 below");
  const wideTree = el("ul", {}, ...Array.from({ length: 30 }, () => el("li", {}, "a")));
  const wl = outline(wideTree, env);
  assert.strictEqual(wl.length, 8, "sechs Kinder und ein Hinweis auf den Rest");
  assert.strictEqual(wl[7], " … +24 more");
  const huge = el("div", {}, ...Array.from({ length: 6 }, () => el("div", {}, ...Array.from({ length: 6 }, () => el("div", {}, ...Array.from({ length: 6 }, () => el("i", {})))))));
  assert.ok(outline(huge, env).length <= 72, "höchstens 70 Zeilen (plus Hinweise)");
}

/* ---- 3) Speicher: die letzten drei, zusammen begrenzt */
{
  const snap = (id, n = 10) => ({ id, at: "2026-01-0" + id, outline: Array.from({ length: n }, (_, i) => "div.zeile-" + i + " 300x40") });
  assert.deepStrictEqual(trimStore([snap(1), snap(2), snap(3), snap(4)]).map((s) => s.id), [2, 3, 4]);
  assert.deepStrictEqual(trimStore("kaputt"), []);
  assert.deepStrictEqual(trimStore([null, 5, snap(1)]).map((s) => s.id), [1]);
  // zu groß: alte fliegen zuerst
  const big = trimStore([snap(1, 300), snap(2, 300), snap(3, 300)], 14000);
  assert.ok(JSON.stringify(big).length <= 14000 && big[big.length - 1].id === 3, "die neueste bleibt");
  // eine einzelne zu große wird am Umriss gekürzt, nicht verworfen
  const one = trimStore([snap(9, 5000)], 14000);
  assert.strictEqual(one.length, 1);
  assert.ok(JSON.stringify(one).length <= 14000 && one[0].outline.length >= 4);
}

/* ---- 4) Diagnosetext */
{
  assert.strictEqual(formatSnapshots([]), "sidebar watch: nothing recorded");
  assert.strictEqual(formatSnapshots(null, false), "sidebar watch: nothing recorded");
  const s = {
    id: 1, at: "2026-11-27T10:00:00.000Z", spotify: "1.2.99.111", mirage: "1.35.0", size: "420x900", page: "home", opens: 1, up: 600000,
    html: "mirage-glass mirage-playing", im: { now: false, recent: true, closedAgo: 12000, leftover: false },
    heal: { step: "none helped", anims: 2, paused: 1, late: true }, css: ["xpui-routes-buddy-feed.css (loaded)"], res: ["xpui-routes-buddy-feed.js 120 ms 34000 B 200"],
    errors: ["-3 s ChunkLoadError"], outline: ["div.Root__right-sidebar 420x900"],
  };
  const short = formatSnapshots([s], false);
  assert.ok(!short.includes("\n") && /1 empty sidebar recorded/.test(short) && /none helped/.test(short), "Kurzform: eine Zeile");
  const full = formatSnapshots([s, { ...s, id: 2 }]);
  assert.ok(/2 empty sidebars recorded/.test(full));
  for (const part of ["Spotify 1.2.99.111", "Mirage 1.35.0", "sidebar 420x900", "open in the last 60 s: yes", "last closed 12 s ago", "paused animations: 1 of 2", "content came later by itself: yes", "xpui-routes-buddy-feed.css (loaded)", "ChunkLoadError", "div.Root__right-sidebar 420x900", "html: mirage-glass mirage-playing"]) {
    assert.ok(full.includes(part), "im Diagnosetext: " + part);
  }
}

/* ---- 5) Quelltext: Schließen des Immersiv-Modus und Einbindung */
{
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
  const im = read("src/immersive.js");
  const close = /function close\(\) \{([\s\S]*?)\n {2}\}/.exec(im)[1];
  // gleich nach dem Entfernen der Klasse: Wecker aus open() löschen und den Abschluss stellen – vor allem, was werfen kann
  assert.ok(/root\.classList\.remove\("mirage-im-open"\);[^;]*?fadingOut = true;\s*clearTimeout\(fadeT\);\s*fadeT = setTimeout\(closed, FADE_MS\);\s*dust\.pause\(false\)/.test(close.replace(/\/\/[^\n]*\n/g, "")), "close(): Abschluss wird sofort gestellt");
  const closed = /function closed\(\) \{([\s\S]*?)\n {2}\}/.exec(im)[1];
  assert.ok(/finally \{\s*document\.dispatchEvent\(new Event\("mirage:im-close"\)\)/.test(closed), "mirage:im-close kommt auch, wenn das Aufräumen wirft");
  // die Klasse wird nur in open() gesetzt, und nur wenn die Ebene dann noch offen ist
  assert.strictEqual((im.match(/classList\.add\("mirage-im-open"\)/g) || []).length, 1);
  assert.ok(/if \(!isOpen\(\)\) return;\s*root\.classList\.add\("mirage-im-open"\)/.test(im));
  assert.ok(/import\("\.\/sidewatch\.js"\)\.then\(\(m\) => m\.start\(\)\)/.test(read("src/app.js")), "app.js startet den Wächter");
  const sel = read("src/selectors.js");
  assert.ok(/sideReport\(full\)/.test(sel) && /diagnostics: diagnostics\(false\)/.test(sel), "Diagnose enthält die Aufnahmen; die Melde-Adresse nur die Kurzform");
  // der Wächter beobachtet nie die ganze Seite mit subtree und fragt nichts im Takt ab
  const sw = read("src/sidewatch.js");
  assert.ok(!/subtree: true \}\)|setInterval|requestAnimationFrame\(function|document\.body/.test(sw.replace(/getAnimations\?\.\(\{ subtree: true \}\)/g, "")), "kein subtree-Beobachter, kein Takt");
}

console.log("sidewatch: ok (sichtbarer Inhalt, Umriss, Speicher, Diagnosetext, Schließen des Immersiv-Modus)");
