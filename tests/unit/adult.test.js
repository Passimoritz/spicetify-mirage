// node tests/unit/adult.test.js
// Erwachsenen-Modus: Wörter → Kategorien (adultwords.js), Standard aus und Bestätigung (config.js, adultui.js),
// Texte in allen Sprachen (i18n-adult.js)
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");

const { adultHits, adultLangs, adultPlan, ADULT_CATS } = load("adultwords.js");
const cats = (text, langs = ["en"], main) => adultHits(text, langs, main).map((h) => h.c);
const one = (text, c, langs, main) => assert.deepStrictEqual(cats(text, langs, main), [c], `„${text}“ → ${c} (war ${cats(text, langs, main).join(",") || "nichts"})`);
const none = (text, langs, main) => assert.deepStrictEqual(cats(text, langs, main), [], `„${text}“ → nichts (war ${cats(text, langs, main).join(",")})`);

// ---- Waffen
for (const t of ["I keep a glock on me", "pull up with the strap", "got the blicky in my coat", "pew", "he fired a shot at me", "bullets in the chamber", "shootin' at the opps", "my nine is a pistol", "revolver spinning"]) assert.ok(cats(t).includes("gun"), t);
// Salven: Maschinengewehr, Slang, Laut
for (const t of ["machine gun funk", "the draco on the seat", "choppa sing", "brrrt", "rat-a-tat-tat", "AK-47 in the trunk", "tommy gun"]) assert.ok(cats(t).includes("rapid"), t);
// Wortgruppe zählt als ein Treffer
assert.deepStrictEqual(cats("machine gun"), ["rapid"]);
// ---- Wortgrenzen und Redewendungen
none("take a screenshot");
none("shoot your shot");
none("we're shooting a video tonight");
none("you're killing it");
none("dressed to kill");
none("you are the bomb");
none("this is a photoshoot");
none("I'm fed up");
none("hell yeah");
none("shooting stars");
none("big bang theory");
none("fighters");
// „shots of tequila“: Trinken, nicht Schießen (auf „shots“)
{
  const h = adultHits("two shots of tequila");
  assert.deepStrictEqual(h.map((x) => x.c), ["drink", "drink"]);
  assert.strictEqual(h[0].raw, "shots");
}
// ---- weitere Kategorien
one("bomb went off", "boom");
one("kaboom", "boom");
assert.ok(cats("switchblade").includes("knife"));
one("throw a punch", "fight");
one("sirens in the night", "police");
one("the feds are watching", "police");
one("bleeding", "blood");
one("blood on the floor", "blood");
one("skull and crossbones", "death");
one("she's so sexy", "sex");
one("make love", "sex");
one("kiss me slow", "kiss");
one("lipstick on the glass", "kiss");
one("roll a blunt", "smoke");
one("we got drunk", "drink");
one("cash rain", "money");
assert.deepStrictEqual(cats("racks on racks"), ["money", "money"]);
one("devil in a red dress", "devil");
one("what the fuck", "curse");
// 1.35 (Wunsch: nicht zensieren, auch Zensiertes erkennen): Masken gegen die Wörterbücher, Fluch und Sex gehen vor
one("what the f**k", "curse");
one("f*ck it", "curse");
one("you b***h", "curse");
one("sh!t", "curse");
one("motherf***er", "curse");
one("****", "curse");
one("[censored]", "curse");
one("s*x on the beach", "sex");
one("p***y", "sex");
none("$100 bills");
none("#blessed");
// explizit: Einzelwörter und Wendungen (Treffer auf dem Verb)
assert.deepStrictEqual(adultHits("suck my cock", ["en"], "en").map((h) => h.c + ":" + h.raw), ["sex:suck", "sex:cock"]);
for (const t of ["ride it", "bend over", "lick it", "give me head", "fuck me all night", "nice booty", "she twerking"]) assert.ok(cats(t).includes("sex"), t);
// Beleidigung bleibt Fluch, Einladung ist Sex
one("fuck you", "curse");
one("Fick mich", "sex", ["en", "de"], "de");
one("du Arschloch", "curse", ["en", "de"], "de");
assert.ok(cats("lutsch meinen Schwanz", ["en", "de"], "de").every((c) => c === "sex"));
// englische Endungen
one("bombs", "boom");
one("kissed", "kiss");
one("stabbing", "knife");
// Akzente und Großschreibung
one("¡Bésame!", "kiss", ["en", "es"], "es");
one("Die Knarre im Handschuhfach", "gun", ["en", "de"], "de");
one("SCHÜSSE in der Nacht", "gun", ["en", "de"], "de");
one("Wir ballern los", "gun", ["en", "de"], "de");
assert.deepStrictEqual(cats("plata o plomo", ["en", "es"], "es"), ["money", "gun"]);
one("sortez les flingues", "gun", ["en", "fr"], "fr");
one("j'ai pas d'oseille", "money", ["en", "fr"], "fr");
one("dinheiro na mão", "money", ["en", "pt"], "pt");
one("pistola nella giacca", "gun", ["en", "it"], "it");
one("il diavolo", "devil", ["en", "it"], "it");
// „die“ ist im Deutschen ein Artikel (nur englische Songs: Tod)
none("die Nacht ist lang", ["en", "de"], "de");
one("I don't wanna die", "death", ["en"], "en");
// Stellen im Originaltext
{
  const h = adultHits("Yeah, BANG bang!");
  assert.deepStrictEqual(h.map((x) => [x.at, x.raw]), [[6, "BANG"], [11, "bang"]]);
}

// ---- Sprache des Songs
{
  const de = adultLangs(["ich bin nicht der, die das weiß", "ich und du mit dein Herz", "wir sind auf der Straße"]);
  assert.strictEqual(de.main, "de");
  assert.ok(de.known);
  assert.deepStrictEqual(de.langs, ["en", "de"]);
  const en = adultLangs(["you and me", "the night is yours", "I'm on my way"]);
  assert.strictEqual(en.main, "en");
  // andere Schrift: unbekannt (die englische Übersetzung hilft)
  const ja = adultLangs(["君の名前を呼んでいる夜の中で", "銃声が鳴り響く街の中で私は歩く", "愛してるよずっと"], "ja");
  assert.strictEqual(ja.known, false);
  // Hinweis von Spotify: Spanisch
  assert.strictEqual(adultLangs(["que tu me quieres", "yo no sé"], "es").main, "es");
  const p = adultPlan([{ text: "pistola en la mano" }, { text: "y nada más" }], "es");
  assert.deepStrictEqual(p.hits.map((h) => h.map((x) => x.c)), [["gun"], []]);
}
assert.ok(ADULT_CATS.length >= 14);

// ---- Standard aus, Einstellung mit Bestätigung, nicht im Schnellmenü
const SRC = path.join(__dirname, "..", "..", "src");
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8");
const cfgSrc = read("config.js");
assert.ok(/^ {2}adultMode: false,/m.test(cfgSrc), "adultMode: false in DEFAULTS");
const st = read("settings.js");
assert.ok(/adultRow\(/.test(st), "Erwachsenen-Modus im Einstellungs-Dialog");
const im = read("immersive.js");
assert.ok(!/adultMode\s*=/.test(im), "kein Schalter im Schnellmenü (immersive.js schreibt adultMode nie)");
{
  const ui = read("adultui.js");
  // Einschalten nur über die Bestätigung, Ausschalten sofort
  assert.ok(/cfg\.adultMode = true/.test(ui) && ui.indexOf("cfg.adultMode = true") > ui.indexOf("adultYes"), "an erst nach „Ich bin 18+“");
  assert.ok(/cfg\.adultMode = false/.test(ui), "aus sofort");
}

// ---- Texte in allen Sprachen
Object.assign(globalThis, { window: { Spicetify: {} }, document: { documentElement: {} }, addEventListener: () => {} });
if (!globalThis.navigator) globalThis.navigator = { language: "en", languages: ["en"] };
const { ADULT_TEXT } = load("i18n-adult.js");
const keys = Object.keys(ADULT_TEXT.en);
assert.strictEqual(Object.keys(ADULT_TEXT).length, 14, "14 Sprachen");
for (const [l, v] of Object.entries(ADULT_TEXT)) for (const k of keys) assert.ok(v[k] && v[k].length > 1, `${l}.${k}`);
for (const [l, v] of Object.entries(ADULT_TEXT)) assert.ok(/18/.test(v.adultMode + v.adultModeHint), `${l}: 18+ steht dabei`);

console.log(`adult: ok (${ADULT_CATS.length} Kategorien)`);
