// node tests/unit/localid.test.js
// Lokale Dateien (localid.js): Adresse zerlegen, Dateinamen-Reste abstreifen, Suchtreffer streng vergleichen.
// Alle Namen sind erfunden.
const assert = require("assert");
const { load } = require("./load.js");
const { isLocalUri, parseLocalUri, cleanIdentity, identityOf, splitTitle, scoreMatch, rankMatches, dice, norm } = load("localid.js");

const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+");
const uri = (artist, album, title, sec) => `spotify:local:${enc(artist)}:${enc(album)}:${enc(title)}:${sec}`;
const idOf = (artist, album, title, sec, item) => identityOf(uri(artist, album, title, sec), item);

// ---- Adresse
assert.strictEqual(isLocalUri("spotify:local:a:b:c:1"), true);
assert.strictEqual(isLocalUri("spotify:track:abc"), false);
assert.strictEqual(isLocalUri(null), false);
assert.strictEqual(parseLocalUri("spotify:track:abc"), null);
assert.deepStrictEqual(parseLocalUri("spotify:local:Mirage+Ensemble:Glass+Hours:Local+Song:215"), { artist: "Mirage Ensemble", album: "Glass Hours", title: "Local Song", sec: 215 });
// leere Teile
assert.deepStrictEqual(parseLocalUri("spotify:local:::Nur+Titel:90"), { artist: "", album: "", title: "Nur Titel", sec: 90 });
assert.deepStrictEqual(parseLocalUri("spotify:local::::0"), { artist: "", album: "", title: "", sec: 0 });
// kodierter Doppelpunkt und Sonderzeichen
assert.strictEqual(parseLocalUri(uri("Die Kometen", "Sternstaub", "Ebbe: Flut & Wind", 254)).title, "Ebbe: Flut & Wind");
assert.strictEqual(parseLocalUri(uri("周杰", "", "晴天", 269)).artist, "周杰");
// unkodierte Doppelpunkte: überzählige Teile gehören zum Titel
assert.deepStrictEqual(parseLocalUri("spotify:local:A:B:C:D:E:12"), { artist: "A", album: "B", title: "C:D:E", sec: 12 });
// kaputte %-Folge bleibt stehen statt zu werfen
assert.strictEqual(parseLocalUri("spotify:local:Bad%ZZ::Titel:9").artist, "Bad%ZZ");
assert.strictEqual(parseLocalUri("spotify:local:Caf%C3%A9+%ZZ::Titel:9").title, "Titel");
// ohne Sekunden am Ende
assert.strictEqual(parseLocalUri("spotify:local:A:B:Titel").title, "Titel");
assert.strictEqual(parseLocalUri("spotify:local:A:B:Titel").sec, 0);

// ---- Dateinamen-Reste
const cases = [
  // [Künstler, Album, Titel-Feld] → [Titel, Künstler, Fassungen]
  [["", "", "01 - Nordlicht - Kalte Hände (Official Video) [HQ].mp3"], ["Kalte Hände", "Nordlicht", []]],
  [["", "", "Nordlicht_-_Kalte_Haende_(Lyrics).mp3"], ["Kalte Haende", "Nordlicht", []]],
  [["", "", "Nordlicht - Kalte Hände [dQw4w9WgXcQ].m4a"], ["Kalte Hände", "Nordlicht", []]],
  [["", "", "Nordlicht - Kalte Hände | Official Music Video"], ["Kalte Hände", "Nordlicht", []]],
  [["", "", "Nordlicht – Kalte Hände (Offizielles Video) (4K)"], ["Kalte Hände", "Nordlicht", []]],
  [["", "", "07. Glashaus.flac"], ["Glashaus", "", []]],
  [["", "", "07 Glashaus"], ["Glashaus", "", []]],
  [["", "", "1-03 Zwischenspiel - Remastered 2011"], ["Zwischenspiel", "", []]],
  [["", "", "A2 - Mondfahrt.wav"], ["Mondfahrt", "", []]],
  [["Unknown Artist", "Unknown Album", "Track 05"], ["Track 05", "", []]],
  [["Die Kometen", "", "Die Kometen - Regen"], ["Regen", "Die Kometen", []]],
  [["Die Kometen", "", "Regen (Live in Hamburg)"], ["Regen", "Die Kometen", ["live"]]],
  [["Die Kometen", "", "Regen - Live at Rockpalast 1999"], ["Regen", "Die Kometen", ["live"]]],
  [["", "", "Die Kometen - Regen - Live at Rockpalast 1999"], ["Regen", "Die Kometen", ["live"]]],
  [["Die Kometen", "", "Regen (Paul K Remix)"], ["Regen", "Die Kometen", ["remix"]]],
  [["Die Kometen", "", "Regen (Acoustic)"], ["Regen", "Die Kometen", ["acoustic"]]],
  [["Die Kometen", "", "Regen (Karaoke Version)"], ["Regen", "Die Kometen", ["instrumental"]]],
  [["Die Kometen", "", "Regen (Sped Up)"], ["Regen", "Die Kometen", ["speed"]]],
  [["Die Kometen", "", "Regen (Radio Edit)"], ["Regen", "Die Kometen", []]],
  [["Die Kometen", "", "Regen (2011 Remaster)"], ["Regen", "Die Kometen", []]],
  [["Die Kometen - Topic", "", "Regen"], ["Regen", "Die Kometen", []]],
  [["DieKometenVEVO", "", "Regen (Official Audio)"], ["Regen", "DieKometen", []]],
  [["", "", "www.beispiel-musik.com Die Kometen - Regen"], ["Regen", "Die Kometen", []]],
  [["", "", "Die Kometen - Regen (320kbps)"], ["Regen", "Die Kometen", []]],
  // Zahlen, die zum Titel gehören, bleiben
  [["", "", "99 Luftballons im Wind"], ["99 Luftballons im Wind", "", []]],
  [["Nordlicht", "", "7 Jahre"], ["7 Jahre", "Nordlicht", []]],
  [["Nordlicht", "", "1979"], ["1979", "Nordlicht", []]],
  [["Nordlicht", "", "21 Gramm"], ["21 Gramm", "Nordlicht", []]],
  // ein Anhängsel ist kein Künstler
  [["", "", "Regen - Live"], ["Regen", "", ["live"]]],
  // Klammern, die zum Titel gehören, bleiben
  [["Nordlicht", "", "Hände (Teil 2)"], ["Hände (Teil 2)", "Nordlicht", []]],
  // andere Schriften
  [["周杰", "", "晴天 (Official MV)"], ["晴天", "周杰", []]],
  [["Группа Ветер", "", "02 - Ночь.mp3"], ["Ночь", "Группа Ветер", []]],
];
for (const [[a, al, t], [title, artist, ver]] of cases) {
  const id = idOf(a, al, t, 200);
  assert.strictEqual(id.title, title, `title from "${t}"`);
  assert.strictEqual(id.artist, artist, `artist from "${a}" / "${t}"`);
  assert.deepStrictEqual(id.ver, ver, `version from "${t}"`);
}
// Gäste: aus dem Titel in die Künstlerliste
{
  const id = idOf("Die Kometen", "", "Regen (feat. Mara Lind & Tom K)", 200);
  assert.strictEqual(id.title, "Regen");
  assert.deepStrictEqual(id.artists, ["Die Kometen", "Mara Lind", "Tom K"]);
  assert.strictEqual(idOf("Die Kometen", "", "Regen ft. Mara Lind", 200).title, "Regen");
  assert.deepStrictEqual(idOf("Die Kometen; Mara Lind", "", "Regen", 200).artists, ["Die Kometen", "Mara Lind"]);
}
// Anzeige-Titel: Müll weg, Fassung bleibt
assert.strictEqual(idOf("", "", "01 - Nordlicht - Kalte Hände (Official Video) [HQ].mp3", 1).show, "Kalte Hände");
assert.strictEqual(idOf("Die Kometen", "", "Regen (Live in Hamburg) [HD]", 1).show, "Regen (Live in Hamburg)");
assert.strictEqual(idOf("Die Kometen", "", "Regen (Paul K Remix)", 1).show, "Regen (Paul K Remix)");
// Album: Platzhalter sind kein Album
assert.strictEqual(idOf("A", "Unknown Album", "T", 1).album, "");
assert.strictEqual(idOf("A", "Sternstaub", "T", 1).album, "Sternstaub");
// Länge aus der Adresse, sonst aus dem Player (genauer)
assert.strictEqual(idOf("A", "", "T", 215).sec, 215);
assert.strictEqual(identityOf(uri("A", "", "T", 215), { metadata: { duration: "216400" } }).sec, 216);
// Angaben des Players gehen vor (gefüllte Felder)
{
  const id = identityOf(uri("", "", "datei_17.mp3", 100), { metadata: { title: "Kalte Hände", artist_name: "Nordlicht", album_title: "Winter" } });
  assert.deepStrictEqual([id.title, id.artist, id.album], ["Kalte Hände", "Nordlicht", "Winter"]);
}
// rein und stabil: gleiche Eingabe, gleiches Ergebnis; leere Eingaben werfen nicht
assert.deepStrictEqual(idOf("", "", "01 - A - B.mp3", 1), idOf("", "", "01 - A - B.mp3", 1));
assert.strictEqual(cleanIdentity({}).title, "");
assert.strictEqual(cleanIdentity(null).artist, "");
assert.strictEqual(identityOf("spotify:track:x"), null);
assert.strictEqual(idOf("", "", "🔥🔥🔥", 10).title, "🔥🔥🔥");
assert.ok(idOf("", "", "x".repeat(600) + ".mp3", 10).title.length === 600);

// ---- Zerlegen von Titeln (auch für Suchtreffer)
assert.deepStrictEqual(splitTitle("Regen - Remastered 2011").base, "Regen");
assert.deepStrictEqual(splitTitle("Regen (Live)").ver, ["live"]);
assert.deepStrictEqual(splitTitle("Live Forever").ver, [], "\"Live\" in the title itself is not a version");
assert.strictEqual(splitTitle("Regen (Paul K Remix)").mixer, "paulk");
assert.strictEqual(dice("regen", "regen"), 1);
assert.ok(dice(norm("Hello"), norm("Hello Kitty")) < 0.9);

// ---- Treffer bewerten
const me = idOf("Die Kometen", "Sternstaub", "Regen", 240);
const yes = (c, why) => assert.strictEqual(scoreMatch(me, c).ok, true, why + ": " + scoreMatch(me, c).why);
const no = (c, why) => assert.strictEqual(scoreMatch(me, c).ok, false, why);
// echte Treffer
yes({ title: "Regen", artist: "Die Kometen", sec: 240 }, "exactly equal");
yes({ title: "Regen", artist: "Die Kometen", sec: 242 }, "two seconds off");
yes({ title: "Regen - Remastered 2011", artist: "Die Kometen", sec: 241 }, "remaster is the same recording");
yes({ title: "Regen (feat. Mara Lind)", artists: ["Die Kometen", "Mara Lind"], sec: 240 }, "guest in parentheses");
yes({ title: "Regen", artist: "Kometen", sec: 240 }, "article in the name");
yes({ title: "Regen", artist: "Die Kométen", sec: 240 }, "accent");
yes({ title: "Regen", artist: "Die Kometen", sec: 246 }, "six seconds: still the same recording, with exactly the same title");
// knapp daneben
no({ title: "Regen (Live)", artist: "Die Kometen", sec: 240 }, "live version");
no({ title: "Regen - Live at Rockpalast", artist: "Die Kometen", sec: 240 }, "live version without parentheses");
no({ title: "Regen (Paul K Remix)", artist: "Die Kometen", sec: 240 }, "remix");
no({ title: "Regen (Acoustic)", artist: "Die Kometen", sec: 240 }, "acoustic version");
no({ title: "Regen (Instrumental)", artist: "Die Kometen", sec: 240 }, "instrumental");
no({ title: "Regen (Sped Up)", artist: "Die Kometen", sec: 200 }, "sped up");
no({ title: "Regen", artist: "Mara Lind", sec: 240 }, "same title, other artist (cover)");
no({ title: "Regen", artist: "Karaoke Stars", album: "Karaoke Hits", sec: 240 }, "karaoke album");
no({ title: "Regen", artist: "Die Kometen Tribute Band", sec: 240 }, "tribute band");
no({ title: "Regenbogen", artist: "Die Kometen", sec: 240 }, "different, longer title");
no({ title: "Regen", artist: "Die Kometen", sec: 251 }, "eleven seconds off: different version");
no({ title: "Regen", artist: "Die Kometen", sec: 120 }, "half the length");
no({ title: "", artist: "Die Kometen", sec: 240 }, "empty");
// Tippfehler im Titel nur mit passender Länge
assert.strictEqual(scoreMatch(idOf("Nordlicht", "", "Kalte Haende im Winter", 200), { title: "Kalte Hände im Winter", artist: "Nordlicht", sec: 201 }).ok, true);
assert.strictEqual(scoreMatch(idOf("Nordlicht", "", "Kalte Haende im Winter", 200), { title: "Kalte Hände im Winter", artist: "Nordlicht", sec: 206 }).ok, false);
// unbekannte Länge: nur genau gleicher Titel und Künstler
assert.strictEqual(scoreMatch(idOf("Nordlicht", "", "Kalte Hände", 0), { title: "Kalte Hände", artist: "Nordlicht", sec: 200 }).ok, true);
assert.strictEqual(scoreMatch(idOf("Nordlicht", "", "Kalte Haende", 0), { title: "Kalte Hände", artist: "Nordlicht", sec: 200 }).ok, false);
// eigene Datei ist ein Remix: nur derselbe Remix passt
{
  const rx = idOf("Die Kometen", "", "Regen (Paul K Remix)", 300);
  assert.strictEqual(scoreMatch(rx, { title: "Regen - Paul K Remix", artist: "Die Kometen", sec: 300 }).ok, true);
  assert.strictEqual(scoreMatch(rx, { title: "Regen (Nachtfalter Remix)", artist: "Die Kometen", sec: 300 }).ok, false);
  assert.strictEqual(scoreMatch(rx, { title: "Regen", artist: "Die Kometen", sec: 300 }).ok, false);
}
// ohne Künstler: nur genau gleicher Titel mit fast gleicher Länge – und nur, wenn alle Treffer denselben Künstler nennen
{
  const anon = idOf("", "", "Kalte Hände", 200);
  assert.strictEqual(scoreMatch(anon, { title: "Kalte Hände", artist: "Nordlicht", sec: 201 }).ok, true);
  assert.strictEqual(scoreMatch(anon, { title: "Kalte Hände", artist: "Nordlicht", sec: 204 }).ok, false);
  assert.strictEqual(rankMatches(anon, [{ id: 1, title: "Kalte Hände", artist: "Nordlicht", sec: 200 }], [], "itunes").length, 1);
  assert.strictEqual(rankMatches(anon, [{ id: 1, title: "Kalte Hände", artist: "Nordlicht", sec: 200 }, { id: 2, title: "Kalte Hände", artist: "Südwind", sec: 200 }], [], "itunes").length, 0, "two artists: ambiguous");
  assert.strictEqual(scoreMatch(idOf("", "", "Regen", 200), { title: "Regen", artist: "X", sec: 200 }).ok, false, "short generic title without artist");
}
// Reihenfolge und Ablehnungen
{
  const list = [
    { id: "a", title: "Regen (Live)", artist: "Die Kometen", sec: 240 },
    { id: "b", title: "Regen", artist: "Die Kometen", sec: 244 },
    { id: "c", title: "Regen", artist: "Die Kometen", album: "Sternstaub", sec: 240 },
  ];
  assert.deepStrictEqual(rankMatches(me, list, [], "spotify").map((x) => x.id), ["c", "b"]);
  assert.deepStrictEqual(rankMatches(me, list, ["spotify:c"], "spotify").map((x) => x.id), ["b"]);
  assert.deepStrictEqual(rankMatches(me, list, ["spotify:c", "spotify:b"], "spotify"), []);
  // eine Ablehnung gilt nur für ihre Quelle
  assert.deepStrictEqual(rankMatches(me, list, ["itunes:c"], "spotify").map((x) => x.id), ["c", "b"]);
  assert.strictEqual(rankMatches(me, list, [], "spotify")[0].dd, 0);
  assert.deepStrictEqual(rankMatches(me, null), []);
}

console.log("localid ok");
