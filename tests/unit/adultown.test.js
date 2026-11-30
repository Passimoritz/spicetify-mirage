// node tests/unit/adultown.test.js
// Erwachsenen-Modus: Wortlisten (adultown.js) – Lesen, Sperre gegen Beleidigungen von Gruppen (adultdeny.js), Einbau in
// den Erkenner (adultwords.js) samt Masken und Auflösen (adultuncensor.js), mitgelieferte Liste, Fehltreffer, Zeit.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const SRC = path.join(__dirname, "..", "..", "src");
// alle Module in EINEM Bündel (die eigene Liste ist ein Zustand in adultwords.js, den adultown.js setzt)
const r = esbuild.buildSync({
  stdin: { contents: 'export * from "./adultwords.js"; export * from "./adultown.js"; export * from "./adultuncensor.js"; export * from "./adultdeny.js";', resolveDir: SRC, loader: "js" },
  bundle: true, format: "cjs", platform: "node", write: false, logLevel: "silent", loader: { ".txt": "text" },
});
const mod = { exports: {} };
new Function("module", "exports", "require", r.outputFiles[0].text)(mod, mod.exports, require);
const { parseOwnWords, useOwnWords, defaultWords, setAdultOwn, adultHits, adultPlan, uncensor, uncensorCtx, isGroupSlur, ADULT_CATS, OWN_MAX } = mod.exports;
const cats = (text, langs = ["en"], main) => adultHits(text, langs, main).map((h) => h.c + ":" + h.raw);
// nur die eigene Liste (ohne die mitgelieferte), für klare Fälle
const own = (text) => setAdultOwn(parseOwnWords(text).entries);

// ---- Lesen
{
  const p = parseOwnWords("# Kommentar\n\nZorblax = GUN\nflimflam wave = money\nblorp\nZÖRBLAX = gun\nfoo = rocket\nbad!word = sex\na b c d e f = sex\nmac-11 = rapid  # Bindestrich\nshootin' = gun\n" + "x".repeat(301));
  assert.deepStrictEqual(p.entries.map((e) => e.words + "=" + e.cat), ["zorblax=gun", "flimflam wave=money", "blorp=sex", "zorblax=gun", "mac-11=rapid"].filter((x, i) => i !== 3), "Einträge");
  assert.deepStrictEqual(p.errors.map((e) => e.line + ":" + e.reason), ["7:cat", "8:format", "9:words", "12:long"], "Fehler mit Zeile und Grund");
  // „shootin'“ steht im Wörterbuch (shootin), Dopplung zählt nur mit
  assert.strictEqual(p.known, 1);
  assert.strictEqual(p.dup, 1);
  // ’ wie ', Akzente und ß gefaltet, mehrere Leerzeichen
  assert.deepStrictEqual(parseOwnWords("Straßenkönig’s   crew = money").entries[0].words, "strassenkonig's crew");
  // Kategorien genau ADULT_CATS
  for (const c of ADULT_CATS) assert.strictEqual(parseOwnWords("qwxz = " + c).entries.length, 1, c);
  // Grenze 20.000
  const many = Array.from({ length: OWN_MAX + 5 }, (_, i) => "w" + i.toString(36) + "q = money").join("\n");
  const pm = parseOwnWords(many);
  assert.strictEqual(pm.entries.length, OWN_MAX);
  assert.deepStrictEqual(pm.errors.map((e) => e.reason), ["limit"]);
  // Abschnitte: Sprache der folgenden Einträge; Kommentare über 300 Zeichen sind kein Fehler
  const s = parseOwnWords("qa1 = gun\n# Deutsch – Waffen\nqa2 = gun\n# English – Money\nqa3 = money\n# Spanisch\nqa4 = car\n# irgendwas\nqa5 = car\n# " + "z".repeat(400));
  assert.deepStrictEqual(s.entries.map((e) => e.words + ":" + e.lang), ["qa1:", "qa2:de", "qa3:en", "qa4:es", "qa5:es"]);
  assert.deepStrictEqual(s.errors, []);
  // Zusammenhang: einzelnes mehrdeutiges Wort nein, Wendung damit ja
  const c = parseOwnWords("smoke = gun\narma de fogo = gun");
  assert.deepStrictEqual(c.errors.map((e) => e.reason), ["ctx"]);
  assert.deepStrictEqual(c.entries.map((e) => e.words), ["arma de fogo"]);
  // alltäglich in der eigenen Sprache: nein; Englisch, alltäglich in einer anderen: Hinweis
  const st = parseOwnWords("# Französisch\nmais = car\n# Englisch\nmais = money\n# English\nrich = money");
  assert.deepStrictEqual(st.errors.map((e) => e.line + ":" + e.reason), ["2:stop", "6:stop"]);
  assert.deepStrictEqual(st.notes, [{ line: 4, lang: "fr" }]);
}

// ---- Sperre: Beleidigungen gegen Gruppen (Schreibweisen), keine Fehltreffer
{
  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  for (const w of ["nigger", "n1gg4", "niggaz", "NIGGAS", "niqqa", "sand-nigger", "f4ggot", "faaaggot", "fags", "tr4nny", "trannies", "retarded", "r3tard", "spast", "spasti", "kike", "k1ke", "chinks", "sp1c", "wetback", "kanacke", "zigeuner", "schwuchtel", "maricón", "pédé", "viado", "frocio", "porch monkey", "towelhead", "mongo", "Neger"])
    assert.ok(isGroupSlur(fold(w)), "gesperrt: Schreibweise Nr. " + w.length);
  for (const w of ["bigger", "snigger", "trigger", "digger", "niger", "nigeria", "niggle", "niggling", "raccoon", "cocoon", "spice", "spicy", "japan", "japanese", "pakistan", "homosexual", "homie", "gay", "queer", "schwul", "trans", "transit", "fagotto", "retardant", "en retardo", "tard", "negro", "negra", "chino", "kraut", "puto", "puta", "bitch", "fuck", "con", "poof", "bicha", "finocchio", "dike", "ak47", "glock", "make it rain", "mongol"])
    assert.ok(!isGroupSlur(fold(w)), "frei: " + w);
  // die abgelehnte Zeile nennt nur Nummer und Grund
  const p = parseOwnWords("zorblax = gun\nf4ggot = curse");
  assert.deepStrictEqual(p.errors, [{ line: 2, reason: "blocked" }]);
  assert.ok(!JSON.stringify(p).includes("f4ggot") && !JSON.stringify(p).includes("faggot"));
}

// ---- Einbau in den Erkenner
{
  own("zorblax = gun\nflimflam wave = money\nqwopp = curse\nblarghs = sex\n# Deutsch\nknallkopp = fight\n# Englisch\nshot = money\ntake a shot = drink");
  assert.deepStrictEqual(cats("zorblax in the night"), ["gun:zorblax"]);
  // englische Endungen
  assert.deepStrictEqual(cats("two zorblaxes"), ["gun:zorblaxes"]);
  // alle Sprachen (ohne Abschnitt bzw. Englisch)
  assert.deepStrictEqual(cats("das zorblax ist hier", ["en", "de"], "de"), ["gun:zorblax"]);
  // Wendung: Treffer auf dem letzten Wort, Bindestrich wie Leerzeichen
  assert.deepStrictEqual(cats("flimflam wave all day"), ["money:wave"]);
  assert.deepStrictEqual(cats("Flimflam-Wave!"), ["money:Wave"]);
  assert.deepStrictEqual(cats("a wave of flimflam"), []);
  // deutscher Abschnitt: nur in deutschen Songs
  assert.deepStrictEqual(cats("du knallkopp", ["en", "de"], "de"), ["fight:knallkopp"]);
  assert.deepStrictEqual(cats("you knallkopp"), []);
  // Wörterbuch und Zusammenhang gehen vor („shot“ bleibt Schuss), Redewendungen sperren auch eigene Wendungen
  assert.deepStrictEqual(cats("shots fired"), ["gun:shots"]);
  assert.deepStrictEqual(cats("take a shot"), []);
  // Masken: eigene Wörter als Kandidaten (z****x → gun, q***p → curse)
  assert.deepStrictEqual(cats("z*****x"), ["gun:z*****x"]);
  assert.deepStrictEqual(adultHits("q***p you").map((h) => h.c), ["curse"]);
  // Auflösen: nur eigene Fluch-/Sex-Wörter, eindeutig
  assert.strictEqual(uncensor("oh q***p", uncensorCtx(["oh q***p", "you and me"])).text, "oh qwopp");
  assert.strictEqual(uncensor("z*****x", uncensorCtx(["z*****x", "you and me"])).text, "z*****x", "Waffen-Wort wird nie ausgeschrieben");
  // die eigenen Wendungen überstehen den Zusammenhang (adultctx.js)
  assert.deepStrictEqual(adultPlan(["flimflam wave all day", "na na"]).hits[0].map((h) => h.c), ["money"]);
  // Liste leer: nichts mehr
  own("");
  assert.deepStrictEqual(cats("zorblax in the night"), []);
  assert.strictEqual(uncensor("oh q***p", uncensorCtx(["oh q***p", "you and me"])).text, "oh q***p");
}

// ---- mitgelieferte Liste
{
  const file = fs.readFileSync(path.join(SRC, "adult-default-words.txt"), "utf8");
  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/[’‘´`]/g, "'");
  const flagged = file.split(/\r?\n/).filter((l) => l.replace(/#.*$/, "").trim() && isGroupSlur(fold(l.replace(/#.*$/, "").split("=")[0]).trim()));
  assert.strictEqual(flagged.length, 0, "mitgelieferte Liste: keine Zeile, die die Sperre findet");
  const d = defaultWords();
  assert.ok(d.entries.length > 3000, "Einträge: " + d.entries.length);
  assert.ok(!d.errors.some((e) => e.reason === "blocked"));
  useOwnWords("");
  const c1 = (t, l = ["en"], m) => adultHits(t, l, m).map((h) => h.c);
  assert.deepStrictEqual(c1("glock lambo racks"), ["gun", "car", "money"]);
  assert.deepStrictEqual(c1("deagle on me"), ["gun"]);
  assert.deepStrictEqual(c1("make it rain"), ["money"]);
  assert.deepStrictEqual(c1("pull up in the chiron"), ["car"]);
  // eigene Wörter gehen der mitgelieferten Liste vor
  useOwnWords("deagle = money");
  assert.deepStrictEqual(c1("deagle on me"), ["money"]);
  useOwnWords("");
  // harmlose Zeilen: mit der Liste nichts Neues
  const corpus = require("./adultown-corpus.js");
  const fp = [];
  for (const [lang, lines] of Object.entries(corpus)) {
    for (const l of lines) {
      const hint = lang === "en" ? "" : lang;
      const withList = adultPlan([l, l, l], hint).hits[0].map((h) => h.c + ":" + h.at);
      setAdultOwn([]);
      const without = adultPlan([l, l, l], hint).hits[0].map((h) => h.c + ":" + h.at);
      useOwnWords("x");
      useOwnWords("");
      const extra = withList.filter((x) => !without.includes(x));
      if (extra.length) fp.push(lang + ": " + l + " → " + extra.join(","));
    }
  }
  assert.deepStrictEqual(fp, [], "Fehltreffer:\n" + fp.join("\n"));
}

// ---- Zeit: 5.000 eigene Einträge bauen, Song mit 100 Zeilen planen
{
  const list = Array.from({ length: 5000 }, (_, i) => (i % 3 ? "zq" + i.toString(36) + "x" : "zq" + i.toString(36) + " flux") + " = " + ADULT_CATS[i % ADULT_CATS.length]).join("\n");
  let t = performance.now();
  useOwnWords(list);
  const build = performance.now() - t;
  const song = Array.from({ length: 100 }, (_, i) => ["Pull up with the glock", "We dance all night long", "zq1x on my mind", "Ich hab dich vermisst", "zq3 flux all day"][i % 5]);
  adultPlan(song);
  t = performance.now();
  for (let k = 0; k < 10; k++) adultPlan(song);
  const plan = (performance.now() - t) / 10;
  assert.ok(build < 400, "Bauen " + build.toFixed(1) + " ms");
  assert.ok(plan < 40, "Planen " + plan.toFixed(1) + " ms");
  // derselbe Text: nichts wird neu gebaut
  t = performance.now();
  for (let k = 0; k < 100; k++) useOwnWords(list);
  assert.ok((performance.now() - t) / 100 < 2, "gleiche Liste kostet nur einen Vergleich");
  assert.deepStrictEqual(adultHits("zq3 flux").map((h) => h.c), [ADULT_CATS[3 % ADULT_CATS.length]]);
  console.log(`  Zeit: 5.000 Einträge (+ mitgelieferte Liste) bauen ${build.toFixed(1)} ms, Song mit 100 Zeilen planen ${plan.toFixed(2)} ms`);
}

// ---- bleibt auf dem Rechner: eigener Speicher, nicht in den Einstellungen (Code, Datei, Handys)
{
  const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
  assert.ok(!/adultOwn/.test(read("config.js")), "keine Einstellung in DEFAULTS – die Liste steht nicht in cfg");
  assert.ok(/const KEY = "mirage:adultOwn"/.test(read("adultownui.js")), "eigener localStorage-Schlüssel");
  for (const f of ["settings.js", "bridge.js", "live.js"]) assert.ok(!/mirage:adultOwn|ownText/.test(read(f)), f + " liest die Liste nicht");
  // die Unter-Zeile ist gesperrt, solange der Modus aus ist (wie sub())
  const ui = read("adultownui.js");
  assert.ok(/is-off/.test(ui) && /aria-disabled/.test(ui) && /needsParent/.test(ui) && /edit\.disabled = true/.test(ui));
}

console.log("adultown: ok");
