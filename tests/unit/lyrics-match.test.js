// node tests/unit/lyrics-match.test.js
// Knifflige Titel/Künstler/Längen, wie sie zwischen Spotify und den Liedtext-Sammlungen wirklich vorkommen.
const assert = require("assert");
const { load } = require("./load.js");
const { rankLyrics, instrumentalMeta, instrumentalText, cleanCredits, sameLyrics, tierOf, versionTags } = load("lyricmatch.js");

// c(id, Titel, Künstler, Sekunden, zeitgenau?, Album)
const c = (id, title, artist, sec, synced = true, album = "") => ({ id, title, artist, sec, synced, album });
// want: id des besten Treffers (null = keiner passt); plain: true = nur als Text (Zeiten passen nicht)
const CASES = [
  // ---- Zusätze im Titel
  ["Remaster after a dash", { title: "Bohemian Rhapsody - Remastered 2011", artist: "Queen", sec: 354 }, [c(1, "Bohemian Rhapsody", "Queen", 355)], 1],
  ["Remaster in parentheses, The missing", { title: "Come Together (Remastered 2009)", artist: "The Beatles", sec: 259 }, [c(1, "Come Together", "Beatles", 259)], 1],
  ["Year remaster", { title: "Dreams - 2004 Remaster", artist: "Fleetwood Mac", sec: 257 }, [c(1, "Dreams", "Fleetwood Mac", 257)], 1],
  ["with in parentheses", { title: "Stay (with Justin Bieber)", artist: "The Kid LAROI", sec: 141 }, [c(1, "Stay", "The Kid LAROI & Justin Bieber", 141)], 1],
  ["feat. without parentheses", { title: "Lean On feat. MØ", artist: "Major Lazer", sec: 176 }, [c(1, "Lean On", "Major Lazer & DJ Snake", 176)], 1],
  ["ft. vs (feat.)", { title: "Cheap Thrills ft. Sean Paul", artist: "Sia", sec: 224 }, [c(1, "Cheap Thrills (feat. Sean Paul)", "Sia", 224)], 1],
  ["From-film suffix", { title: 'Let It Go - From "Frozen"/Soundtrack Version', artist: "Idina Menzel", sec: 224 }, [c(1, "Let It Go", "Idina Menzel", 224)], 1],
  ["Anime OP suffix", { title: "紅蓮華", artist: "LiSA", sec: 239 }, [c(1, "紅蓮華 (TVアニメ「鬼滅の刃」OP)", "LiSA", 239)], 1],
  ["Translation in parentheses", { title: "Lemon", artist: "Kenshi Yonezu", sec: 255 }, [c(1, "Lemon (柠檬)", "Kenshi Yonezu", 255)], 1],
  ["Single Version", { title: "Heroes - Single Version", artist: "David Bowie", sec: 211 }, [c(1, "Heroes", "David Bowie", 211)], 1],
  ["Taylor's Version", { title: "Love Story (Taylor's Version)", artist: "Taylor Swift", sec: 235 }, [c(1, "Love Story", "Taylor Swift", 236)], 1],
  ["Leading parenthesis stays in the title", { title: "(I Can't Get No) Satisfaction - Mono", artist: "The Rolling Stones", sec: 223 }, [c(1, "(I Can't Get No) Satisfaction", "The Rolling Stones", 223)], 1],
  ["Leading parenthesis missing", { title: "(Don't Fear) The Reaper", artist: "Blue Öyster Cult", sec: 308 }, [c(1, "Don't Fear the Reaper", "Blue Oyster Cult", 308)], 1],
  ["Pt. vs Part", { title: "Another Brick in the Wall, Pt. 2", artist: "Pink Floyd", sec: 239 }, [c(1, "Another Brick in the Wall (Part 2)", "Pink Floyd", 239)], 1],
  ["Part 1 is not Part 2", { title: "Another Brick in the Wall, Pt. 1", artist: "Pink Floyd", sec: 191 }, [c(1, "Another Brick in the Wall (Part 2)", "Pink Floyd", 191)], null],
  ["Number in the title", { title: "Bound 2", artist: "Kanye West", sec: 229 }, [c(1, "Bound", "Kanye West", 229)], null],
  ["& vs and in the title", { title: "Me and Mrs. Jones", artist: "Michael Bublé", sec: 273 }, [c(1, "Me & Mrs. Jones", "Michael Buble", 273)], 1],
  ["Apostrophe missing", { title: "Don't Stop Me Now", artist: "Queen", sec: 209 }, [c(1, "Dont Stop Me Now", "Queen", 209)], 1],
  ["typographic apostrophe", { title: "Don’t Start Now", artist: "Dua Lipa", sec: 183 }, [c(1, "Don't Start Now", "Dua Lipa", 183)], 1],
  ["Accents in the title", { title: "Café del Mar", artist: "Energy 52", sec: 446 }, [c(1, "Cafe Del Mar", "Energy 52", 446)], 1],
  ["Typo spelling", { title: "Rock and Roll All Nite", artist: "KISS", sec: 168 }, [c(1, "Rock and Roll All Night", "Kiss", 168)], 1],
  ["Hey is not Hey Jude", { title: "Hey", artist: "The Beatles", sec: 431 }, [c(1, "Hey Jude", "The Beatles", 431)], null],
  ["Mellow Yellow is not Yellow", { title: "Yellow", artist: "Donovan", sec: 220 }, [c(1, "Mellow Yellow", "Donovan", 220)], null],
  ["Title part with subtitle", { title: "Sign of the Times", artist: "Harry Styles", sec: 341 }, [c(1, "Sign of the Times (Harry)", "Harry Styles", 341)], 1],
  ["exact title before partial title", { title: "Dancing Queen", artist: "ABBA", sec: 231 }, [c(1, "Dancing Queen Medley Part", "ABBA", 231), c(2, "Dancing Queen", "ABBA", 231)], 2],
  ["Colon in the title", { title: "Star Wars: Main Title", artist: "John Williams", sec: 330 }, [c(1, "Star Wars - Main Title", "John Williams", 330)], 1],
  // ---- Künstler
  ["& vs and in the artist", { title: "The Sound of Silence", artist: "Simon & Garfunkel", sec: 185 }, [c(1, "The Sound of Silence", "Simon and Garfunkel", 185)], 1],
  ["The missing", { title: "Blinding Lights", artist: "The Weeknd", sec: 200 }, [c(1, "Blinding Lights", "Weeknd", 200)], 1],
  ["second artist", { title: "One Kiss", artist: "Calvin Harris", artists: ["Calvin Harris", "Dua Lipa"], sec: 214 }, [c(1, "One Kiss", "Dua Lipa", 214)], 1],
  ["artists reversed", { title: "One Kiss", artist: "Calvin Harris", sec: 214 }, [c(1, "One Kiss", "Dua Lipa & Calvin Harris", 214)], 1],
  ["Comma in the name", { title: "EARFQUAKE", artist: "Tyler, The Creator", sec: 190 }, [c(1, "EARFQUAKE", "Tyler, The Creator", 190)], 1],
  ["Earth, Wind & Fire", { title: "September", artist: "Earth, Wind & Fire", sec: 215 }, [c(1, "September", "Earth Wind and Fire", 215)], 1],
  ["AC/DC", { title: "Thunderstruck", artist: "AC/DC", sec: 292 }, [c(1, "Thunderstruck", "ACDC", 292)], 1],
  ["P!nk", { title: "So What", artist: "P!nk", sec: 215 }, [c(1, "So What", "Pink", 215)], 1],
  ["Ke$ha", { title: "TiK ToK", artist: "Ke$ha", sec: 200 }, [c(1, "Tik Tok", "Kesha", 200)], 1],
  ["JAY-Z", { title: "Empire State Of Mind", artist: "JAY-Z", sec: 276 }, [c(1, "Empire State of Mind", "Jay Z", 276)], 1],
  ["Umlauts in the artist", { title: "Kickstart My Heart", artist: "Mötley Crüe", sec: 282 }, [c(1, "Kickstart My Heart", "Motley Crue", 282)], 1],
  ["Full-width letters", { title: "crossing field", artist: "ＬｉＳＡ", sec: 248 }, [c(1, "crossing field", "LiSA", 248)], 1],
  ["different artist, same length", { title: "Hello", artist: "Adele", sec: 295 }, [c(1, "Hello", "Lionel Richie", 295)], null],
  ["Cover by a different artist", { title: "Hallelujah", artist: "Jeff Buckley", sec: 413 }, [c(1, "Hallelujah", "Leonard Cohen", 413), c(2, "Hallelujah", "Jeff Buckley", 414)], 2],
  // ---- andere Schriften
  ["Title in another script", { title: "Gurenge", artist: "LiSA", sec: 239 }, [c(1, "紅蓮華", "LiSA", 239)], 1],
  ["other script, length off", { title: "Gurenge", artist: "LiSA", sec: 239 }, [c(1, "紅蓮華", "LiSA", 245)], null],
  ["Artist in kanji", { title: "Lemon", artist: "Kenshi Yonezu", sec: 255 }, [c(1, "Lemon", "米津玄師", 255)], 1],
  ["Artist in kanji, length off", { title: "Lemon", artist: "Kenshi Yonezu", sec: 255 }, [c(1, "Lemon", "米津玄師", 262)], null],
  ["Title AND artist foreign", { title: "Lemon", artist: "Kenshi Yonezu", sec: 255 }, [c(1, "レモン", "米津玄師", 255)], null],
  ["Cyrillic transliterated", { title: "Gruppa krovi", artist: "Kino", sec: 287 }, [c(1, "Группа крови", "Кино", 287)], 1],
  ["Ёлка/Yolka", { title: "Provans", artist: "Yolka", sec: 214 }, [c(1, "Прованс", "Ёлка", 214)], 1],
  ["Hangul artist", { title: "Dynamite", artist: "BTS", sec: 199 }, [c(1, "Dynamite", "방탄소년단", 199)], 1],
  ["Hangul title", { title: "Spring Day", artist: "BTS", sec: 274 }, [c(1, "봄날", "BTS", 274)], 1],
  ["Simplified and traditional characters", { title: "江南", artist: "林俊杰", sec: 268 }, [c(1, "江南", "林俊傑", 268)], 1],
  // ---- Fassungen
  ["Live version wins", { title: "Yellow - Live in Buenos Aires", artist: "Coldplay", sec: 290 }, [c(1, "Yellow", "Coldplay", 266), c(2, "Yellow (Live in Buenos Aires)", "Coldplay", 291)], 2],
  ["Live album without suffix", { title: "Bohemian Rhapsody", artist: "Queen", album: "Live at Wembley Stadium", sec: 361 }, [c(1, "Bohemian Rhapsody", "Queen", 354), c(2, "Bohemian Rhapsody - Live at Wembley Stadium", "Queen", 361, true, "Live at Wembley Stadium")], 2],
  ["Remix of same length only as text", { title: "Blinding Lights", artist: "The Weeknd", sec: 200 }, [c(1, "Blinding Lights (Chromatics Remix)", "The Weeknd", 200)], 1, true],
  ["Original before remix", { title: "Blinding Lights", artist: "The Weeknd", sec: 200 }, [c(1, "Blinding Lights (Chromatics Remix)", "The Weeknd", 200), c(2, "Blinding Lights", "The Weeknd", 200)], 2],
  ["Remix looks for remix", { title: "Physical (Mark Ronson Remix)", artist: "Dua Lipa", sec: 230 }, [c(1, "Physical", "Dua Lipa", 194), c(2, "Physical - Mark Ronson Remix", "Dua Lipa", 231)], 2],
  ["Radio edit of same length", { title: "Levels - Radio Edit", artist: "Avicii", sec: 199 }, [c(1, "Levels", "Avicii", 199)], 1, false],
  ["Radio edit vs album version", { title: "Animals - Radio Edit", artist: "Martin Garrix", sec: 175 }, [c(1, "Animals", "Martin Garrix", 304), c(2, "Animals (Radio Edit)", "Martin Garrix", 175)], 2],
  ["Sped up of same length only text", { title: "Die For You (Sped Up)", artist: "The Weeknd", sec: 200 }, [c(1, "Die For You", "The Weeknd", 200)], 1, true],
  ["Acoustic vs studio", { title: "Wonderwall - Acoustic", artist: "Oasis", sec: 259 }, [c(1, "Wonderwall", "Oasis", 258)], 1, true],
  ["Instrumental vs vocals", { title: "Viva La Vida", artist: "Coldplay", sec: 242 }, [c(1, "Viva La Vida (Instrumental)", "Coldplay", 242)], null],
  ["Off vocal vs vocals", { title: "Idol", artist: "YOASOBI", sec: 213 }, [c(1, "アイドル (Off Vocal)", "YOASOBI", 213), c(2, "Idol", "YOASOBI", 213)], 2],
  ["Language version rejected", { title: "Kiss Me (Japanese Ver.)", artist: "Band", sec: 200 }, [c(1, "Kiss Me", "Band", 200)], null],
  ["Language version found", { title: "Kiss Me (Japanese Ver.)", artist: "Band", sec: 200 }, [c(1, "Kiss Me", "Band", 200), c(2, "Kiss Me - Japanese Version", "Band", 201)], 2],
  ["Language written differently", { title: "Bailando - Spanish Version", artist: "Enrique Iglesias", sec: 243 }, [c(1, "Bailando (Versión en español)", "Enrique Iglesias", 243)], 1],
  ["English version not for the original", { title: "Despacito", artist: "Luis Fonsi", sec: 229 }, [c(1, "Despacito (English Version)", "Luis Fonsi", 229), c(2, "Despacito", "Luis Fonsi", 229)], 2],
  // ---- Länge
  ["3 s off stays synced", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 203)], 1, false],
  ["7 s off only as text", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 207)], 1, true],
  ["long track: 7 s still synced", { title: "Echoes", artist: "Pink Floyd", sec: 1412 }, [c(1, "Echoes", "Pink Floyd", 1405)], 1, false],
  ["20 s off not at all", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 220)], null],
  ["closer length wins", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 203), c(2, "Song", "Band", 200)], 2],
  ["synced before plain text", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 200, false), c(2, "Song", "Band", 201)], 2],
  ["unknown length allowed", { title: "Song", artist: "Band", sec: 200 }, [c(1, "Song", "Band", 0)], 1],
];

let n = 0;
for (const [name, meta, cands, want, plain] of CASES) {
  const r = rankLyrics(meta, cands);
  const got = r[0]?.id ?? null;
  assert.equal(got, want, `${name}: expected ${want}, got ${got} (${JSON.stringify(r.map((x) => [x.id, x.score, x.plainOnly]))})`);
  if (plain !== undefined && want !== null) assert.equal(r[0].plainOnly, plain, `${name}: plainOnly`);
  n++;
}
assert.ok(n >= 60, "at least 60 cases");

// ---- Instrumental
assert.equal(instrumentalMeta({ title: "Viva La Vida - Instrumental" }), true);
assert.equal(instrumentalMeta({ title: "アイドル (Off Vocal)" }), true);
assert.equal(instrumentalMeta({ title: "晴天 (伴奏)" }), true);
assert.equal(instrumentalMeta({ title: "Song (Karaoke Version)" }), true);
assert.equal(instrumentalMeta({ title: "Instrumental" }), false, "the title itself is not a suffix");
assert.equal(instrumentalMeta({ title: "Song (Live)" }), false);
assert.equal(instrumentalText([{ text: "纯音乐，请欣赏" }]), true);
assert.equal(instrumentalText([{ text: "此歌曲为没有填词的纯音乐，请您欣赏" }]), true);
assert.equal(instrumentalText([{ text: "[Instrumental]" }]), true);
assert.equal(instrumentalText([{ text: "♪" }, { text: "(Instrumental)" }]), true);
assert.equal(instrumentalText([{ text: "Instrumental break" }, { text: "we go on" }]), false);
assert.equal(instrumentalText([]), false);

// ---- Mitwirkende und Kopfzeile (Kugou, NetEase)
const kg = cleanCredits(
  [{ t: 0, text: "Yellow - Coldplay (酷玩乐队)" }, { t: 8390, text: "Lyrics by：Guy Berryman/Chris Martin" }, { t: 16790, text: "Composed by：Coldplay" }, { t: 33580, text: "Look at the stars" }],
  { title: "Yellow" }
);
assert.deepEqual(kg.map((l) => l.text), ["Look at the stars"]);
assert.deepEqual(cleanCredits([{ text: "作词 : 方文山" }, { text: "作曲 : 周杰伦" }, { text: "故事的小黄花" }], { title: "晴天" }).map((l) => l.text), ["故事的小黄花"]);
assert.deepEqual(cleanCredits([{ text: "Up - down - all around" }, { text: "x" }], { title: "Something" }).map((l) => l.text), ["Up - down - all around", "x"], "dash in the text stays");

// ---- Gleicher Text? (Sprachfassung erkennen)
const L = (...a) => ({ lines: a.map((text, i) => ({ t: i * 1000, text })) });
const en = L("Look at the stars", "Look how they shine for you", "And everything you do", "Yeah they were all yellow");
const en2 = L("Look at the stars", "Look how they shine for you", "And all the things that you do", "Yeah, they were all yellow");
const es = L("Mira las estrellas", "Mira cómo brillan para ti", "Y todo lo que haces", "Sí, eran todas amarillas");
assert.equal(sameLyrics(en, en2), true);
assert.equal(sameLyrics(en, es, 0.4), false);
const zh1 = L("故事的小黄花", "从出生那年就飘着"), zh2 = L("故事的小黄花", "从出生那年就飘着");
assert.equal(sameLyrics(zh1, zh2), true, "Chinese without spaces");

// ---- Stufen
assert.equal(tierOf(null, true), 0);
assert.equal(tierOf({ lines: [{ t: 0, text: "x" }], synced: false }, true), 1);
assert.equal(tierOf({ lines: [{ t: 0, text: "x" }], synced: true }, true), 2);
assert.equal(tierOf({ lines: [{ t: 0, text: "x", words: [{ t: 0, d: 100, text: "x" }] }], synced: true }, true), 3);
assert.equal(tierOf({ lines: [{ t: 0, text: "x", words: [{ t: 0, d: 100, text: "x" }] }], synced: true }, false), 2, "word times only count with karaoke");
assert.equal(tierOf({ instrumental: true, lines: [] }, true), 2);
assert.equal([...versionTags("Song (Versión en español)")].join(), "lang:es");

console.log(`lyrics-match: ok (${n} cases)`);
