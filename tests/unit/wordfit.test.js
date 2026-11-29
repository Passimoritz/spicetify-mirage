// node tests/unit/wordfit.test.js
// Ganze Wörter im Liedtext (src/wordfit.js, 1.35): welche Wörter umbrechen dürfen (CJK, Thai), wann Silben verbunden
// werden, wie stark ein zu breites Wort verkleinert wird (nie unter FLOOR, darunter enger gesetzt), dass fitWords erst
// liest und dann schreibt und eingepasste Zeilen in Ruhe lässt – und dass user.css und immersive.js die Regeln tragen
// (kein Umbruch im Wort, der neue Faktor in jeder Schriftgröße der Wörter). Gemessen wird im e2e-Fall „lyric-words“.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const { BREAKABLE, FLOOR, ATOM_MIN, wordClass, joinAfter, fitFactor, fitWords } = load("wordfit.js");
const ROOT = path.join(__dirname, "..", "..");

/* ---- umbrechbare Schriften */
{
  for (const s of ["君の名前", "ひかり", "カタカナ", "사랑해", "ภาษาไทย"]) assert.equal(wordClass(s), "is-wb", s);
  for (const s of ["(Iridescent)", "Donaudampfschifffahrtsgesellschaft", "Любовь", "αγάπη", "حبيبي", "שלום", "don't", "12"]) assert.equal(wordClass(s), "", s);
  assert.ok(BREAKABLE.test("a漢"));
}

/* ---- Silben ohne Leerzeichen: Verbinder nur zwischen zwei Buchstaben nicht umbrechbarer Schrift */
{
  assert.equal(joinAfter("Iri", "des"), "⁠");
  assert.equal(joinAfter("(Iri", "descent)"), "⁠");
  assert.equal(joinAfter("君", "の"), "", "Japanisch in Silben bricht weiter zwischen den Silben um");
  assert.equal(joinAfter("love", "君"), "");
  assert.equal(joinAfter("word ", "next"), "", "Leerzeichen am Ende: dort darf umbrochen werden");
  assert.equal(joinAfter("", "x"), "");
}

/* ---- Faktor */
{
  assert.equal(fitFactor(400, 300), 1, "passt");
  assert.equal(fitFactor(400, 400), 1, "passt genau");
  const f = fitFactor(400, 500);
  assert.ok(f < 0.8 && f >= 0.78, "knapp unter dem Verhältnis (2 % Luft): " + f);
  assert.ok(500 * f <= 400, "danach passt es");
  assert.equal(fitFactor(100, 1000), FLOOR, "nie unter FLOOR");
  assert.equal(fitFactor(0, 100), 1, "ohne Platz (nicht gelayoutet): nichts tun");
  assert.ok(FLOOR >= 0.4 && FLOOR <= 0.5 && ATOM_MIN >= 5 && ATOM_MIN <= 9);
}

/* ---- fitWords an einer kleinen Nachbildung des DOM: Zeile 300 px Inhalt (20 px Reserve rechts) */
{
  global.getComputedStyle = (c) => ({ paddingLeft: "0px", paddingRight: c.pr + "px" });
  let reads = 0, writes = 0;
  const cls = (list) => ({ s: new Set(list), contains(c) { return this.s.has(c); }, add(c) { writes++; this.s.add(c); }, remove(c) { this.s.delete(c); } });
  const word = (w, list = []) => {
    const o = { classList: cls(["m-w", ...list]), nat: w, __wf: 0, props: {}, nextSibling: null, parentElement: { closest: () => null } };
    o.style = { setProperty: (k, v) => ((o.props[k] = v), writes++), removeProperty: (k) => delete o.props[k], getPropertyValue: (k) => o.props[k] || "" };
    Object.defineProperty(o, "offsetWidth", { get: () => (reads++, Math.round(o.nat * (Number(o.props["--pwfit"]) || 1))) });
    return o;
  };
  const line = (ws, cw = 320) => ({ isConnected: true, clientWidth: cw, pr: 20, querySelectorAll: () => ws, contains: () => true });
  const a = word(200), b = word(450), c = word(1000), d = word(600, ["is-wb"]);
  const s1 = word(160), s2 = word(160);
  s1.nextSibling = { nodeType: 3, data: "⁠", nextSibling: s2 };
  s2.classList.s.add("m-w");
  const L1 = line([a, b, c, d, s1, s2]);
  assert.equal(fitWords([L1], "k1"), true);
  assert.equal(a.props["--pwfit"], undefined, "passendes Wort bleibt");
  assert.ok(Number(b.props["--pwfit"]) < 300 / 450 && Number(b.props["--pwfit"]) > 0.6, "zu breites Wort: " + b.props["--pwfit"]);
  assert.equal(Number(c.props["--pwfit"]), FLOOR, "viel zu breit: FLOOR");
  assert.ok(c.classList.contains("is-wsq") && !b.classList.contains("is-wsq"), "unter FLOOR: enger gesetzt");
  assert.equal(d.props["--pwfit"], undefined, "umbrechbare Schrift wird nicht eingepasst");
  assert.ok(s1.props["--pwfit"] && s1.props["--pwfit"] === s2.props["--pwfit"], "Silben eines Worts: gemeinsam (320 px > 300 px)");
  // gleicher Zustand: nichts gelesen, nichts geschrieben
  reads = writes = 0;
  assert.equal(fitWords([L1], "k1"), false);
  assert.equal(reads + writes, 0, "eingepasste Zeile bleibt unberührt");
  // breiteres Fenster: frei und neu gemessen – b passt jetzt
  L1.clientWidth = 520;
  fitWords([L1], "k2");
  assert.equal(b.props["--pwfit"], undefined, "mehr Platz: Verkleinerung fällt weg");
  assert.ok(!c.classList.contains("is-wsq") || Number(c.props["--pwfit"]) === FLOOR);
  // nicht verbundene Zeile wird übersprungen
  assert.equal(fitWords([{ isConnected: false }], "k3"), false);
}

/* ---- user.css: Wörter unteilbar, der Faktor in jeder Schriftgröße der Wörter, keine Kappung auf 100 % */
{
  const css = fs.readFileSync(path.join(ROOT, "Mirage", "user.css"), "utf8").replace(/\r/g, "");
  const block = css.slice(css.indexOf("/* === 1.35 ganze Wörter === */"), css.indexOf("/* === end ganze Wörter === */"));
  assert.ok(block.length > 100, "Block „1.35 ganze Wörter“ fehlt");
  assert.match(block, /\.m-im-line \.m-w,\n#mirage-immersive \.m-im-line \.m-wl \{[^}]*white-space: nowrap;[^}]*overflow-wrap: normal;[^}]*font-size: calc\(1em \* var\(--pwfit, 1\)\)/);
  assert.match(block, /\.m-w\.is-wb \{[^}]*white-space: normal;[^}]*overflow-wrap: anywhere;/);
  assert.match(block, /is-wsq[^{]*\{[^}]*letter-spacing: -0\.0\d+em/);
  // jede Regel, die die Schriftgröße eines Worts setzt, multipliziert --pwfit hinein
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  let n = 0;
  for (const [, sel, body] of rules) {
    if (!/\.(m-w|is-bg)(?![\w-])/.test(sel)) continue;
    const fsz = /(?:^|[;\n])\s*font-size:\s*([^;]+);/.exec(body);
    if (!fsz) continue;
    n++;
    assert.ok(/var\(--pwfit, 1\)/.test(fsz[1]), "Schriftgröße eines Worts ohne --pwfit: " + sel.trim().split("\n").pop() + " → " + fsz[1]);
  }
  assert.ok(n >= 7, "Wort-Schriftgrößen gefunden: " + n);
  // im verspielten Stil keine Kappung der Wörter auf die Zeilenbreite (sie ließ zu breite Wörter in sich umbrechen)
  const pw = /#mirage-immersive \.m-im-lyrics\.is-playful \.m-w \{([^}]*)\}/.exec(css);
  assert.ok(pw && !/max-width:\s*100%/.test(pw[1]), "verspielte Wörter ohne max-width: 100 %");
  assert.ok(/#mirage-immersive \.m-im-line \{[^}]*overflow-wrap: anywhere;/.test(css), "Zeilen behalten den Not-Umbruch (Übersetzung, CJK, Text ohne Wörter)");
}

/* ---- immersive.js: Klassen, Verbinder und Einfassen beim Aufbau, Einpassen nach dem Zeilenwechsel */
{
  const src = fs.readFileSync(path.join(ROOT, "src", "immersive.js"), "utf8");
  assert.match(src, /import \{ createWordFit, wordClass, joinAfter, atomize \} from "\.\/wordfit\.js";/);
  assert.match(src, /const wb = wordClass\(w\.text\);/);
  assert.match(src, /joinAfter\(w\.text, wt\[k \+ 1\]\.text\)/);
  assert.match(src, /atomize\(d\);/);
  assert.match(src, /const fitted = wfit\.now\(\);/);
  assert.ok((src.match(/wfit\.soon\(\)/g) || []).length >= 2, "nach dem Aufbau einpassen");
}

console.log("wordfit: ok");
