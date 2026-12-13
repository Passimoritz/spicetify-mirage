// node tests/unit/adultctx.test.js
// Erwachsenen-Modus, zweite Runde: Zusammenhänge im Song (adultctx.js über adultPlan), neue Arten (Feuer, Auto,
// Schmuck, Herz, Lean), Stärke je Treffer, Nachtstimmung und das Auflösen zensierter Wörter (adultuncensor.js)
const assert = require("assert");
const { load } = require("./load.js");

const { adultPlan, adultHits, adultMaskWords, ADULT_CATS } = load("adultwords.js");
const { uncensor, uncensorCtx } = load("adultuncensor.js");
const { explicitTrack } = load("adultfx.js");

// Arten einer Zeile im Song (i: Zeile, Standard die letzte)
const catsIn = (lines, i = lines.length - 1, hint) => adultPlan(lines, hint).hits[i].map((h) => h.c);
const sameAs = (lines, want, i, hint) => assert.deepStrictEqual(catsIn(lines, i, hint), want, `${JSON.stringify(lines)}[${i ?? lines.length - 1}] → ${want.join(",") || "nothing"} (got ${catsIn(lines, i, hint).join(",") || "nothing"})`);
const has = (lines, c, i, hint) => assert.ok(catsIn(lines, i, hint).includes(c), `${JSON.stringify(lines)} → ${c} (got ${catsIn(lines, i, hint).join(",") || "nothing"})`);
const lacks = (lines, c, i, hint) => assert.ok(!catsIn(lines, i, hint).includes(c), `${JSON.stringify(lines)} → no ${c} (got ${catsIn(lines, i, hint).join(",")})`);
let n = 0;
const fails = [];
const T = (fn) => {
  try {
    fn();
  } catch (e) {
    fails.push(e.message.split("\n")[0]);
  }
  n++;
};

for (const c of ["fire", "car", "ice", "heart", "lean"]) assert.ok(ADULT_CATS.includes(c), c);

// ---- „smoke“: Schießen bei Gegnern und Waffe, Rauchen bei Blunt und Drehen, sonst Rauchen
T(() => sameAs(["Opps on the block, we gon' smoke 'em"], ["gun"]));
T(() => sameAs(["We smoke the opps, glock on my side"], ["gun", "gun"]));
T(() => sameAs(["Roll it up and smoke it slow"], ["smoke"]));
T(() => sameAs(["Smoke a blunt with my friends"], ["smoke", "smoke"]));
T(() => sameAs(["I smoke all day"], ["smoke"]));
T(() => sameAs(["it's all smoke and mirrors"], []));
// Hinweis in der Zeile davor (±1) und im Song (Thema)
T(() => sameAs(["Opps outside with the glock", "Now we smoke"], ["gun"]));
// ---- „pop“: Pille / Schuss / nichts
T(() => sameAs(["Pop a pill, I'm feelin' fine"], ["smoke", "smoke"]));
T(() => sameAs(["Pop a perc and ride the wave"], ["smoke", "smoke"]));
T(() => sameAs(["Pop the glock, now they run"], ["gun", "gun"]));
T(() => sameAs(["We pop off on the dance floor"], []));
T(() => sameAs(["I love pop music"], []));
T(() => sameAs(["Watch me pop, watch me shine"], []));
T(() => has(["Pop a bottle, celebrate"], "drink"));
// ---- „hit“: Geld (Lick, Plug) / Waffe (Strap) / nichts
T(() => sameAs(["Hit a lick with the plug"], ["money"]));
T(() => sameAs(["Hit him with the strap"], ["gun", "gun"]));
T(() => sameAs(["Hit me up when you're home"], []));
T(() => sameAs(["This song is a hit"], []));
T(() => sameAs(["Hit the gas, we gone"], ["car", "car"]));
// ---- „blow“: Geld neben Cash, sonst nichts; „blow up“ bleibt Explosion
T(() => sameAs(["Blow a bag on the jewels"], ["money", "money", "ice"]));
T(() => sameAs(["Blow the cash in the club"], ["money", "money"]));
T(() => sameAs(["Blow out the candles"], []));
T(() => sameAs(["Blow a kiss to me"], ["kiss"]));
T(() => sameAs(["watch it blow up"], ["boom"]));
// ---- „fire“: Lob → nichts, echtes Feuer → Feuer, „open fire“ → Waffe
T(() => sameAs(["This is fire"], []));
T(() => sameAs(["You're fire, girl"], []));
T(() => sameAs(["That beat is straight fire"], []));
T(() => sameAs(["You're on fire tonight"], []));
T(() => sameAs(["I'm on fire"], []));
T(() => sameAs(["The house is on fire"], ["fire"]));
T(() => sameAs(["Set the night on fire"], ["fire"]));
T(() => sameAs(["Fire burning in the city"], ["fire", "fire"]));
T(() => sameAs(["They open fire on the block"], ["gun"]));
T(() => sameAs(["Fire shots at the opps"], ["gun", "gun"]));
T(() => sameAs(["Flames up high"], ["fire"]));
// ---- „ride“ / „drive“: Auto bei Auto-Wörtern
T(() => sameAs(["Ride in the Benz with the top down"], ["car", "car"]));
T(() => sameAs(["Ride with me tonight"], []));
T(() => sameAs(["Ride my whip down the highway"], ["car", "car"]));
T(() => sameAs(["Drive me crazy"], []));
T(() => sameAs(["Drive the Lambo fast"], ["car", "car"]));
T(() => sameAs(["Skrrt skrrt, Rari outside"], ["car", "car", "car"]));
T(() => sameAs(["Drop top on the coast"], ["car"]));
// ---- „bang“: schwach, nur mit Waffen-Thema
T(() => sameAs(["Pull up with the glock and it goes bang"], ["gun", "gun"]));
T(() => sameAs(["Bang bang into the room"], []));
T(() => has(["Glock on me", "Strap on me", "Opps on the block", "It goes bang", "Na na na", "Na na na", "Na na na", "Na na na", "Na na na"], "gun", 3));
T(() => sameAs(["This track is bangin"], []));
// ---- Feuer in anderen Sprachen und „Feuer frei“
T(() => sameAs(["Feuer frei auf die Straße"], ["gun"], 0, "de"));
T(() => sameAs(["Die Stadt in Flammen"], ["fire"], 0, "de"));
T(() => sameAs(["ouvrir le feu sur eux"], ["gun"], 0, "fr"));
T(() => sameAs(["le feu brûle en moi"], ["fire", "fire"], 0, "fr"));
// ---- Schmuck: „ice“ nur mit Thema/Hinweis, Eiscreme nie
T(() => sameAs(["Ice on my wrist, VVS"], ["ice", "ice"]));
T(() => sameAs(["Ice cream on a sunny day"], []));
T(() => sameAs(["Break the ice tonight"], []));
T(() => sameAs(["Cold as ice"], []));
T(() => sameAs(["Iced out chain"], ["ice", "ice"]));
T(() => sameAs(["Bust down Rolex"], ["ice", "ice"]));
T(() => sameAs(["Diamonds on my neck"], ["ice"]));
T(() => sameAs(["Diamanten an der Kette"], ["ice"], 0, "de"));
T(() => sameAs(["Break the chains"], []));
T(() => sameAs(["Whiskey on the rocks"], ["drink", "drink"]));
// ---- Auto in anderen Sprachen, „Karre“ und Wortgrenzen
T(() => sameAs(["Mit der Karre durch die Nacht"], ["car"], 0, "de"));
T(() => sameAs(["Lay on the carpet"], []));
T(() => sameAs(["Scars on my heart, cars on my mind"], ["car"]));
// „car“ ist französisch „denn“
T(() => sameAs(["je reste car je t'aime"], [], 0, "fr"));
// ---- Herz: nur mit Herzschlag-Hinweis oder Thema
T(() => sameAs(["Heart beating fast in my chest"], ["heart"]));
T(() => sameAs(["You have my heart"], []));
T(() => sameAs(["mein Herz schlägt schnell"], ["heart"], 0, "de"));
T(() => sameAs(["Heartbeat in the dark"], ["heart"]));
T(() => sameAs(["mi corazón late por ti"], ["heart"], 0, "es"));
// „die Liebe“: deutscher Artikel, kein Tod
T(() => sameAs(["die Liebe ist so schön"], [], 0, "de"));
// ---- Lean: violetter Dunst bei Becher und Codein, „lean on me“ nie
T(() => sameAs(["Pour the lean in a double cup"], ["lean", "lean", "lean"]));
T(() => sameAs(["Lean on me when you're not strong"], []));
T(() => sameAs(["Sippin' on sizzurp"], ["lean", "lean"]));
T(() => sameAs(["Sipping champagne"], ["drink", "drink"]));
T(() => sameAs(["Purple drank in my cup"], ["lean", "lean"]));
T(() => sameAs(["Coffee cup in the morning"], []));
// ---- „shot“: Trinken neben Tequila, sonst Schuss
T(() => sameAs(["Tequila shot, one more"], ["drink", "drink"]));
T(() => sameAs(["He took a bullet, one shot"], ["gun", "gun"]));
// ---- Bilder ohne Bedeutung: Sternschnuppen, Videos
T(() => sameAs(["Shooting stars across the sky"], []));
T(() => sameAs(["Ice cream and shooting stars"], []));
// ---- „coke“: Getränk neben Rum, Droge neben Line
T(() => sameAs(["Rum and coke tonight"], ["drink", "drink"]));
T(() => sameAs(["Coke on the line, plug on the phone"], ["smoke"]));
// ---- Stärke: ein Wort fein, dichte Stelle stark
{
  const p = adultPlan(["Glock in my hand", "Na na na", "Na na na", "Na na na", "Na na na", "Na na na"]);
  assert.strictEqual(p.hits[0][0].k, 0, "single word: strength 0");
  const q = adultPlan(["Glock in my hand", "Shots at the opps, bullets", "Strap on me, pistol too", "Trigger and the gun"]);
  assert.ok(q.hits[1][0].k >= 0.9, "dense passage: high strength " + q.hits[1][0].k);
  for (const hs of q.hits) for (const h of hs) assert.ok(h.k >= 0 && h.k <= 1);
  n += 2;
}
// ---- Nachtstimmung: viele derbe Stellen, aber nicht Herz/Kuss allein
{
  const heavy = adultPlan(["Glock in my hand", "Smoke a blunt", "Cash on me", "Shots fired", "Na na", "Na na", "Na na", "Na na", "Bitch get out", "Na na"]);
  assert.strictEqual(heavy.heavy, true);
  const soft = adultPlan(["Kiss me slow", "My heartbeat", "Kiss me again", "Heartbeat", "Lips on lips", "Na na", "Na na", "Na na"]);
  assert.strictEqual(soft.heavy, false);
  assert.strictEqual(adultPlan(["la la la", "na na na"]).heavy, false);
  n += 3;
}
// ---- explizit (Spotify-Eintrag): metadata.is_explicit ist ein Text, isExplicit ein Wahrheitswert
assert.strictEqual(explicitTrack({ metadata: { is_explicit: "true" } }), true);
assert.strictEqual(explicitTrack({ isExplicit: true, metadata: {} }), true);
assert.strictEqual(explicitTrack({ metadata: { is_explicit: "false" } }), false);
assert.strictEqual(explicitTrack(null), false);
n += 4;
// ---- Zeilen-Suche allein bleibt wie bisher (adult.test.js) – „smoke“ ohne Song ist Rauchen
assert.deepStrictEqual(adultHits("we gon' smoke 'em").map((h) => h.c), ["smoke"]);
// Leistung: ein langer Song (120 Zeilen) in wenigen Millisekunden
{
  const song = [];
  const pool = ["Opps on the block, we gon' smoke 'em", "Pop a pill, I'm feelin' fine", "Ride in the Benz with the top down", "Ice on my wrist, VVS", "This beat is fire", "Heart beating fast", "Pour the lean in a double cup", "I just want to dance with you tonight", "Hit a lick with the plug", "Na na na na na"];
  for (let i = 0; i < 120; i++) song.push(pool[(i * 7) % pool.length]);
  adultPlan(song);
  const t0 = process.hrtime.bigint();
  for (let k = 0; k < 10; k++) adultPlan(song);
  const ms = Number(process.hrtime.bigint() - t0) / 1e7;
  console.log(`adultctx: plan for 120 lines ${ms.toFixed(1)} ms`);
  assert.ok(ms < 60, "plan too slow: " + ms);
}

// =================================================================== Zensur auflösen
const U = (text, want, ctx) => T(() => {
  assert.strictEqual(uncensor(text, ctx).text, want, `"${text}" → "${want}" (got "${uncensor(text, ctx).text}")`);
});
// eindeutig
U("what the f**k", "what the fuck");
U("f*ck it", "fuck it");
U("sh*t happens", "shit happens");
U("sh!t", "shit");
U("you b***h", "you bitch");
U("motherf***er", "motherfucker");
U("bullsh*t", "bullshit");
U("a**hole", "asshole");
U("kiss my a**", "kiss my ass");
U("f*cking crazy", "fucking crazy");
U("d*mn right", "damn right");
U("s*x on the beach", "sex on the beach");
U("p***y", "pussy");
U("b*tches", "bitches");
U("goddamn, godd*mn", "goddamn, goddamn");
// Groß/klein
U("F**K THIS", "FUCK THIS");
U("F**k it", "Fuck it");
U("F*CK", "FUCK");
U("Sh*t", "Shit");
U("WHAT THE F***", "WHAT THE FUCK");
// Satzzeichen
U("f**k!", "fuck!");
U("(sh*t)", "(shit)");
U("f**k, f**k", "fuck, fuck");
// mehrdeutig: bleibt maskiert …
U("d***", "d***");
U("c***", "c***");
// … außer der Song hat eines davon unzensiert
{
  const ctx = uncensorCtx(["my d*** is big", "say damn, say damn"]);
  U("my d*** is big", "my damn is big", ctx);
  const ctx2 = uncensorCtx(["oh d***", "you are a dick"]);
  U("oh d***", "oh dick", ctx2);
  // … oder wurde im Song an anderer Stelle sicher aufgelöst (f***: Deutsch fick oder englisch fuck)
  const de = uncensorCtx(["fu*k das", "f*** dich nicht", "ich und du und der die das"], "de");
  U("f*** dich nicht", "fuck dich nicht", de);
  const de0 = uncensorCtx(["f*** dich nicht", "ich und du und der die das"], "de");
  U("f*** dich nicht", "f*** dich nicht", de0);
}
// Sprache des Songs: deutsche und spanische Wörter nur dort
{
  const de = uncensorCtx(["So eine Sch***e", "ich und du und der die das nicht"], "de");
  U("So eine Sch***e", "So eine Scheiße", de);
  U("So eine Sch***e", "So eine Sch***e", uncensorCtx(["you and me and the night", "I am on my way to you"]));
  const es = uncensorCtx(["hijo de p*ta", "que tu me quieres yo no sé"], "es");
  U("hijo de p*ta", "hijo de puta", es);
}
// ganz maskiert nie
U("****", "****");
U("[censored]", "[censored]");
U("(bleep)", "(bleep)");
U("what the ****", "what the ****");
// Doppelgänger
U("$100 bills", "$100 bills");
U("#blessed", "#blessed");
U("@name", "@name");
U("C# minor", "C# minor");
U("5* hotel", "5* hotel");
U("4*4", "4*4");
U("*sigh*", "*sigh*");
U("_hello_", "_hello_");
U("yes!!!", "yes!!!");
U("wow!what", "wow!what");
U("snake_case", "snake_case");
U("a*b", "a*b");
// Beleidigungen von Gruppen: nie (die Listen enthalten keine – jede Maske bleibt)
for (const s of ["n***a", "n****r", "n*gga", "n*gger", "f*g", "f****t", "f*ggot", "f@g", "r*tard", "r****d", "c**n", "sp*c", "ch*nk", "k*ke", "tr*nny", "d*ke", "g**k", "w*tb*ck", "sl*nt", "N***A", "N****R"]) U(s, s);
// Kandidaten nur aus Fluch und Sex
assert.ok(adultMaskWords(["en"]).every((x) => x.c === "curse" || x.c === "sex"));
// gleiche Länge, die Stellen stimmen
{
  const r = uncensor("Yeah f**k it, sh*t", null);
  assert.strictEqual(r.text.length, "Yeah f**k it, sh*t".length);
  assert.deepStrictEqual(r.swaps.map((s) => [s.at, s.from, s.to]), [[5, "f**k", "fuck"], [14, "sh*t", "shit"]]);
  n++;
}
assert.ok(!fails.length, fails.length + " failures:\n" + fails.join("\n"));
console.log(`adultctx: ok (${n} cases)`);
