// node tests/unit/localhints.test.js
// Lokale Dateien ohne Online-Treffer (localhints.js): Genre und Tempo aus Ordnern, Dateinamen, Titel und Album.
// Ein falsches Genre ist schlimmer als keines – darum prüft der Test vor allem auch, was NICHT als Genre gilt.
const assert = require("assert");
const { load } = require("./load.js");
const { localHints, genreOfName, bpmOfText, foldersOf, typicalTempo } = load("localhints.js");
const { familyOf } = load("genres.js");

// ---- Ordnernamen, die ein Genre sind
const yes = {
  Techno: "techno", "Deep House": "deephouse", "Hip-Hop": "bass", "Drum & Bass": "dnb", "drum_and_bass": "dnb", DnB: "dnb", Hardstyle: "hardstyle",
  "Hardstyle Classics": "hardstyle", "Techno 2024": "techno", "Lo-Fi": "lofi", Jazz: "jazz", Klassik: "classical", Reggaeton: "reggaeton",
  "Trance Classics": "trance", Metal: "metal", "Psytrance Sets": "psytrance", Deutschrap: "deutschrap", Schlager: "schlager", Punk: "punk",
};
for (const [n, want] of Object.entries(yes)) {
  const got = genreOfName(n);
  // genaue Spielart oder wenigstens dieselbe Familie
  assert.ok(got === want || (got && familyOf(got) === familyOf(want)), `„${n}“ → ${want}, bekam „${got}“`);
}
// ---- Ordnernamen, die KEIN Genre sind
for (const n of ["Music", "Musik", "Downloads", "Party", "Party Hits", "Hits 2019", "Favoriten", "Various Artists", "2019", "CD1", "Disc 2", "Pasca", "Daft Punk", "Unsorted", "New Folder", "Summer Vibes", "Best Of", "Rock am Ring 2019 Mitschnitt von der Hauptbühne mit allen Bands"])
  assert.strictEqual(genreOfName(n), "", `„${n}“ ist kein Genre, bekam „${genreOfName(n)}“`);

// ---- Pfad: Dateiname und Laufwerk ab, von innen nach außen
assert.deepStrictEqual(foldersOf("C:\\Users\\Pasca\\Music\\Techno\\Artist\\track.mp3"), ["Artist", "Techno", "Music", "Pasca", "Users"]);
assert.deepStrictEqual(foldersOf("/home/x/Music/Jazz/a.flac"), ["Jazz", "Music", "x", "home"]);
assert.deepStrictEqual(foldersOf("track.mp3"), []);

// ---- Tempo
const bpm = {
  "Track Name [128 BPM]": 128, "Track 128bpm": 128, "BPM: 174": 174, "Song (Extended Mix) 8A 128": 128, "Song - 124 - 11B": 124, "Song Am 126": 126,
  "Song 128,5 BPM": 128.5, "01 Track Name": 0, "Track Name 2019": 0, "Song (Remix) 7": 0, "Song 1A 300": 0, "Number 99": 0, "Opus 128": 0,
};
for (const [s, want] of Object.entries(bpm)) assert.strictEqual(bpmOfText(s), want, `Tempo aus „${s}“`);

// ---- alles zusammen
let h = localHints({ path: "D:\\DJ\\Deep House\\2024\\Artist - Song (Original Mix) 6A 122.mp3", file: "Artist - Song (Original Mix) 6A 122.mp3", title: "Song (Original Mix)", album: "" });
assert.strictEqual(h.genre, "deephouse", JSON.stringify(h));
assert.strictEqual(h.bpm, 122, JSON.stringify(h));
assert.ok(/folder/.test(h.genreWhy) && h.bpmWhy === "file", JSON.stringify(h));
// der Titel sagt es genauer als der Ordner
h = localHints({ path: "C:\\Music\\Electronic\\x.mp3", title: "Song [Drum & Bass]" });
assert.strictEqual(familyOf(h.genre), "electronic");
assert.ok(/^(dnb|liquiddnb|neurofunk|jungle)$/.test(h.genre) && h.genreWhy.startsWith("title"), JSON.stringify(h));
// eine Sammlung ohne jeden Hinweis bleibt ohne Genre und Tempo
h = localHints({ path: "C:\\Users\\x\\Music\\Downloads\\01 Song.mp3", file: "01 Song.mp3", title: "Song", album: "Summer 2019" });
assert.deepStrictEqual([h.genre, h.bpm], ["", 0], JSON.stringify(h));
// Künstlerordner mit Genre-Wort im Namen zählt nicht als Genre („Daft Punk“), der Ordner darüber schon
h = localHints({ path: "C:\\Music\\House\\Daft Punk\\x.mp3" });
assert.strictEqual(familyOf(h.genre), "electronic", JSON.stringify(h));

// ---- übliches Tempo je Spielart, sonst Familie, sonst nichts
assert.strictEqual(typicalTempo("techno"), 132);
assert.strictEqual(typicalTempo("detroittechno", "electronic"), 126);
assert.strictEqual(typicalTempo("unbekannt", ""), 0);

console.log("localhints: ok");
