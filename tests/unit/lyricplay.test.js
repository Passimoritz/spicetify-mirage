// 1.35 Verspielter Stil: Reime, Echos, Zurufe, Atem, Hook (src/lyricplay.js) und ihr Weg in den Plan (lyricstyle.js)
const assert = require("assert");
const { load } = require("./load.js");
const P = load("lyricplay.js");
const { planPlayful } = load("lyricstyle.js");
const { meaningColors, contrast, lyricGrounds } = load("lyriccolor.js");

// ---- Reimschlüssel: echte Zeilenenden aus Liedern (Rap, Pop, Schlager, Reggaeton, Chanson)
const pairs = {
  en: [["night", "light"], ["fire", "desire"], ["time", "rhyme"], ["day", "away"], ["me", "free"], ["sky", "high"], ["flow", "go"], ["money", "honey"], ["stack", "back"], ["pain", "rain"], ["heart", "apart"], ["love", "above"], ["mind", "find"], ["real", "feel"], ["true", "you"], ["dream", "team"], ["alone", "phone"], ["gun", "one"], ["tonight", "right"]],
  de: [["Herz", "Schmerz"], ["Nacht", "lacht"], ["Liebe", "Triebe"], ["Zeit", "weit"], ["sagen", "fragen"], ["mir", "dir"], ["Feuer", "teuer"], ["Hand", "Land"], ["Leben", "geben"], ["Welt", "Geld"]],
  es: [["corazón", "canción"], ["fuego", "luego"], ["noche", "coche"], ["amor", "dolor"], ["vida", "salida"], ["bailar", "mar"], ["hoy", "voy"]],
  fr: [["amour", "toujours"], ["cœur", "peur"], ["nuit", "lui"], ["moi", "toi"], ["vent", "temps"], ["aimer", "parler"], ["beau", "eau"], ["main", "chemin"], ["monde", "seconde"]],
};
for (const [lang, list] of Object.entries(pairs))
  for (const [a, b] of list) {
    const ka = P.rhymeKey(a, lang), kb = P.rhymeKey(b, lang);
    assert.ok(ka && ka === kb, `${lang}: „${a}“ (${ka}) reimt sich auf „${b}“ (${kb})`);
  }
const apart = { en: [["night", "time"], ["fire", "fly"], ["love", "move"], ["day", "me"], ["home", "gone"], ["him", "time"]], de: [["Herz", "Nacht"], ["Liebe", "Leben"]], es: [["amor", "vida"], ["fuego", "noche"]], fr: [["amour", "cœur"], ["nuit", "moi"]] };
for (const [lang, list] of Object.entries(apart))
  for (const [a, b] of list) assert.notEqual(P.rhymeKey(a, lang), P.rhymeKey(b, lang), `${lang}: „${a}“ und „${b}“ reimen sich nicht`);
// Füllwörter tragen keinen Reim, Zahlen und fremde Schriften auch nicht
for (const w of ["yeah", "oh", "uh", "skrrt", "ayy", "baby", "42", "愛"]) assert.equal(P.rhymeKey(w, "en"), "", w);

// ---- Sprache
assert.equal(P.langOf(["Ich liebe dich so sehr", "Und du bist nicht hier"]), "de");
assert.equal(P.langOf(["Mi corazón es tuyo", "Quiero bailar contigo"]), "es");
assert.equal(P.langOf(["Je t'aime mon amour", "C'est pour toi"]), "fr");
assert.equal(P.langOf(["I love you baby", "Don't let me go"]), "en");

// ---- Reimgruppen: ein Rap-Vers (AABB, mit Zurufen am Ende), ein Refrain, eine Strophe ohne Reim
const sp = (s) => s.split(" ");
const verse = ["I been running through the night", "Every corner full of light, yeah", "Stacking paper to the sky", "Never asking for the why", "Mama told me keep it real", "Now I'm living how I feel, skrrt"];
const chorus = ["We go up, we go up", "Never gonna stop"];
const lines = [...verse.map((t) => ({ texts: sp(t), set: "is-p-verse" })), ...chorus.map((t) => ({ texts: sp(t), set: "is-p-chorus" }))];
const g = P.rhymeGroups(lines, "en");
assert.deepEqual(g.slice(0, 6).map((x) => x && x.c), [0, 0, 1, 1, 2, 2], "drei Reimpaare, drei Farben: " + JSON.stringify(g));
assert.equal(g[1].k, 4, "„light“, nicht „yeah“ trägt den Reim");
assert.equal(g[5].k, 5, "„feel“, nicht „skrrt“");
assert.equal(g[6], null, "der Refrain ist ein eigener Block (up/stop reimen sich nicht)");
// dasselbe Wort am Ende ist kein Reim; weit auseinander (mehr als vier Zeilen) auch nicht
const same = P.rhymeGroups(["Hold me tonight", "Love me tonight"].map((t) => ({ texts: sp(t), set: "v" })), "en");
assert.deepEqual(same, [null, null]);
const far = P.rhymeGroups(["one night", "a", "b", "c", "d", "e", "the light"].map((t) => ({ texts: sp(t), set: "v" })), "en");
assert.ok(!far[0] && !far[6], "sechs Zeilen auseinander: kein sichtbarer Reim");
// Deutsch und Spanisch im selben Block
const de = P.rhymeGroups(["Du bist mein Herz", "Und mein Schmerz", "Die ganze Nacht", "Hab ich gelacht"].map((t) => ({ texts: sp(t), set: "v" })), "de");
// (Herz/Schmerz eine Farbe, Nacht/gelacht – Schlüssel „acht“ – die zweite; streng verglichen: das lockere deepEqual
// ließ unter Node 24 eine falsche Erwartung durch, CI unter einer anderen Node-Version nicht)
assert.deepStrictEqual(de.map((x) => x && x.c), [0, 0, 1, 1], "Herz/Schmerz und Nacht/gelacht: " + JSON.stringify(de));

// ---- Echo
assert.deepEqual(P.echoSteps(sp("baby baby baby come back")), [0, 1, 2, 0, 0]);
assert.deepEqual(P.echoSteps(sp("no no no no no")), [0, 1, 2, 3, 3]);
assert.deepEqual(P.echoSteps(sp("la la la la")), [0, 1, 2, 3]);
assert.deepEqual(P.echoSteps(sp("Boom boom boom here we come")), [0, 0, 0, 0, 0, 0], "Inhaltswörter steigern sich weiter (lyricstyle wordRepeats)");
assert.deepEqual(P.echoSteps(sp("baby I love you baby")), [0, 0, 0, 0, 0], "nur direkt hintereinander");

// ---- Zurufe am Ende
assert.deepEqual([...P.trailingAdlibs(sp("Ride all night long, skrrt"))], [4]);
assert.deepEqual([...P.trailingAdlibs(sp("We came to win it all yeah uh"))].sort(), [6, 7]);
assert.equal(P.trailingAdlibs(sp("oh yeah")).size, 0, "ganze Zeile aus Zurufen: das ist die Zeile");
assert.equal(P.trailingAdlibs(sp("I said yeah")).size, 0, "zu kurz davor");
assert.equal(P.trailingAdlibs(sp("Take me higher (yeah)"), [false, false, false, true]).size, 0, "Klammern sind schon Hintergrundgesang");

// ---- Atem
const ws = [{ a: 0, b: 300 }, { a: 350, b: 700 }, { a: 750, b: 2400 }, { a: 2600, b: 2900 }];
const br = P.breaths(ws, 4000);
assert.ok(br[2] >= 1600 && br[0] === 0 && br[1] === 0, "das lange Wort atmet bis zum nächsten Einsatz " + br);
assert.equal(P.breaths([{ a: 0, b: 200 }, { a: 1500, b: 1700 }], 3000)[0], 0, "verstummt früh: eine Pause, kein Ton");
assert.equal(P.breaths([{ a: 0, b: 1500, est: true }, { a: 1600, b: 1700 }], 3000)[0], 0, "geschätzte Zeiten wissen nichts");

// ---- Hook
assert.equal(P.hookText([{ text: "Verse line" }, { text: "Light me up (hey), light me up" }, { text: "Light me up (hey), light me up" }], ["is-p-verse", "is-p-chorus", "is-p-chorus"], [false, true, true]), "Light me up, light me up");
assert.equal(P.hookText([{ text: "We are the champions of the world tonight" }], ["is-p-chorus"], [true]), "We are the champions");
assert.equal(P.hookText([{ text: "Only once" }], ["is-p-chorus"], [false]), "");

// ---- Im Plan: Klassen kommen an
{
  const T = ["Running through the night yeah", "Chasing all the light, skrrt", "Baby baby baby come home", "Hold this note for me", "Running through the night yeah", "Chasing all the light, skrrt"];
  const L = T.map((text, i) => ({ t: i * 4000, text }));
  const W = T.map((text, i) => {
    const ws = text.split(" ");
    return ws.map((w, k) => {
      // „note“ in Zeile 3 klingt lange (bis kurz vor „for“)
      const a = i * 4000 + k * 380 + (i === 3 && k > 2 ? 1500 : 0);
      return { text: w, a, b: a + (i === 3 && k === 2 ? 1700 : 330) };
    });
  });
  const parts = [{ t0: 0, t1: 8, kind: "verse" }, { t0: 8, t1: 16, kind: "chorus" }, { t0: 16, t1: 30, kind: "verse" }];
  const plan = planPlayful(L, W, null, { level: "playful", seed: "t", parts });
  const cls = (i, k) => plan[i].words[k].cls;
  assert.ok(cls(0, 3).some((c) => c.startsWith("is-k-rh")) && cls(1, 3).some((c) => c.startsWith("is-k-rh")), "night/light in derselben Reimfarbe " + cls(0, 3) + " | " + cls(1, 3));
  assert.ok(cls(1, 4).includes("is-p-al"), "„skrrt“ ist eine zweite Stimme");
  assert.ok(cls(2, 1).includes("is-p-ech") && cls(2, 2).includes("is-p-ech") && !cls(2, 0).includes("is-p-ech"), "baby baby baby klingt aus");
  const z = [0, 1, 2].map((k) => Number(plan[2].words[k].vars["--pz"] || 1));
  assert.ok(z[1] < z[0] && z[2] < z[1] && z[2] >= 0.84, "Echo wird kleiner: " + z);
  assert.ok(cls(3, 2).includes("is-p-br") && cls(3, 2).includes("is-p-brg") && parseInt(plan[3].words[2].vars["--pbr"]) >= 1200, "„note“ atmet " + JSON.stringify(plan[3].words[2]));
  assert.equal(plan.hook, "Running through the night", "die wiederholte Zeile (in der Strophe: die Hook), ohne Zuruf am Ende");
  const sub = planPlayful(L, W, null, { level: "subtle", seed: "t", parts });
  assert.ok(!sub[0].words[3].cls.some((c) => c.startsWith("is-k-rh")), "Dezent: keine Reimfarben");
  assert.ok(sub[3].words[2].cls.includes("is-p-br") && !sub[3].words[2].cls.includes("is-p-brg"), "Dezent: atmen ja, Schein nein");
  const still = planPlayful(L, W, null, { level: "playful", seed: "t", parts, still: true });
  assert.ok(!still[3].words[2].cls.includes("is-p-br"), "ohne Bewegung kein Atem");
  // Hook: wiederholte Zeile im Refrain
  const L2 = ["Walking down the road", "Thinking of you", "Light me up (hey), light me up", "Light me up (hey), light me up"].map((text, i) => ({ t: i * 4000, text }));
  const p2 = planPlayful(L2, [[], [], [], []], null, { level: "playful", seed: "t", parts: [{ t0: 0, t1: 8, kind: "verse" }, { t0: 8, t1: 20, kind: "chorus" }] });
  assert.equal(p2.hook, "Light me up, light me up");
}

// ---- Reimfarben lesbar und unterscheidbar
{
  const pals = [[[255, 40, 40], [250, 60, 50], [240, 50, 60]], [[30, 30, 30], [60, 60, 60], [200, 200, 200]], [[20, 120, 255], [255, 200, 0], [0, 200, 120]]];
  for (const pal of pals) {
    const cols = meaningColors(pal);
    const g = lyricGrounds(pal);
    for (const k of ["rh0", "rh1", "rh2"]) for (const bg of g) assert.ok(contrast(cols[k], bg) >= 4.5, k + " lesbar");
    const hue = (c) => load("lyriccolor.js").rgb2hsl(c)[0];
    const h = ["rh0", "rh1", "rh2"].map((k) => hue(cols[k]));
    const dist = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    // (graue Cover: Farbton ohne Bedeutung – dort reicht die Lesbarkeit)
    if (pal !== pals[1]) assert.ok(dist(h[0], h[1]) >= 30 && dist(h[0], h[2]) >= 30 && dist(h[1], h[2]) >= 30, "drei unterscheidbare Reimfarben " + h.map(Math.round));
  }
}
console.log("lyricplay: Reime (en/de/es/fr), Gruppen, Echo, Zurufe, Atem, Hook, Plan, Farben ok");
