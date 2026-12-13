// node tests/unit/autoview.test.js
// Automatische Ansicht (src/autoview.js): der Entscheider als reine Funktion über Liedtext, Analyse, Art des Eintrags,
// Canvas, Pause, Fensterbreite, jetzige Ansicht und „festgelegt“ – und wann der verspielte Stil von selbst gilt.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const { PAUSE_CLOCK_MS, HOLD_SONGS, WORD_LANGS, itemKind, lyricKind, preferred, works, chooseView, wordTimed, langKnown, playfulFor } = load("autoview.js");

const S = (o) => ({ on: true, pinned: false, current: "cover", kind: "music", lyrics: "synced", analysis: true, canvas: false, wide: true, pausedMs: 0, first: false, ...o });
const pick = (o, mem) => chooseView(S(o), mem).mode;

// ---- Art des Eintrags und Stand des Liedtexts
{
  assert.equal(itemKind({ uri: "spotify:track:abc", metadata: {} }), "music");
  assert.equal(itemKind({ uri: "spotify:local:a:b:c:1" }), "music");
  assert.equal(itemKind({ uri: "spotify:episode:e1", metadata: { is_podcast: "true" } }), "talk");
  assert.equal(itemKind({ uri: "spotify:episode:c1", metadata: { is_audiobook: "true" } }), "talk");
  assert.equal(itemKind({ uri: "spotify:ad:1" }), "talk");
  assert.equal(itemKind({ uri: "spotify:track:dj", metadata: { is_narration: "true" } }), "talk");
  assert.equal(itemKind(null), "none");
  const lines = [{ t: 0, text: "a" }];
  assert.equal(lyricKind({ synced: true, lines }, false), "synced", "synced lyrics count right away");
  assert.equal(lyricKind({ synced: false, lines }, false), "pending", "plain lyrics: the search may still find something better");
  assert.equal(lyricKind(null, false), "pending");
  assert.equal(lyricKind({ synced: false, lines }, true), "plain");
  assert.equal(lyricKind(null, true), "none");
  assert.equal(lyricKind({ instrumental: true, lines: [] }, true), "none");
}

// ---- beste Ansicht
{
  assert.equal(preferred(S({})), "mix", "synced lyrics, analysis, wide window: mix");
  assert.equal(preferred(S({ analysis: false })), "lyrics");
  assert.equal(preferred(S({ wide: false })), "lyrics");
  assert.equal(preferred(S({ lyrics: "none" })), "viz");
  assert.equal(preferred(S({ lyrics: "plain" })), "viz");
  assert.equal(preferred(S({ lyrics: "none", canvas: true })), "cover", "no lyrics with Canvas: cover with the video");
  assert.equal(preferred(S({ lyrics: "synced", canvas: true, analysis: false })), "lyrics", "lyrics take priority over Canvas");
  assert.equal(preferred(S({ kind: "talk", lyrics: "none" })), "cover", "podcast/audiobook: cover");
  for (const o of [{}, { lyrics: "none" }, { kind: "talk" }, { canvas: true }, { analysis: false }]) assert.notEqual(preferred(S(o)), "party", "party is never chosen");
}

// ---- wann gewechselt wird
{
  // aus und festgelegt: nie
  assert.equal(pick({ on: false, first: true }), "cover");
  assert.equal(pick({ pinned: true, first: true }), "cover");
  // Party bleibt Party
  for (const o of [{ lyrics: "none" }, { kind: "talk" }, { first: true }, { pausedMs: PAUSE_CLOCK_MS * 3 }]) assert.equal(pick({ current: "party", ...o }), "party");
  // frisch geöffnet: gleich die beste Ansicht
  assert.equal(pick({ first: true }), "mix");
  assert.equal(pick({ first: true, lyrics: "none" }), "viz");
  // Suche läuft noch: nichts
  let r = chooseView(S({ first: true, lyrics: "pending" }));
  assert.deepEqual([r.mode, r.why], ["cover", "pending"]);
  // Liedtext-Ansicht ohne Text: MUSS wechseln, sofort
  r = chooseView(S({ current: "lyrics", lyrics: "none" }));
  assert.deepEqual([r.mode, r.why], ["viz", "needs"]);
  // einfacher (nicht zeitgenauer) Text: die Liedtext-Ansicht zeigt noch etwas – bleiben
  assert.equal(pick({ current: "lyrics", lyrics: "plain" }), "lyrics");
  // Podcast in Visualizer/Liedtext/Mix: sofort zum Cover; danach Musik: sofort zurück zur besten
  r = chooseView(S({ current: "viz", kind: "talk", lyrics: "none" }), { kind: "music" });
  assert.equal(r.mode, "cover");
  r = chooseView(S({ current: "cover", analysis: false }), r.mem);
  assert.deepEqual([r.mode, r.why], ["lyrics", "kind"]);
  // jetzige Ansicht passt noch, eine andere wäre besser: erst nach HOLD_SONGS Songs in Folge
  assert.equal(HOLD_SONGS, 2);
  r = chooseView(S({ current: "viz", analysis: false }), { kind: "music" });
  assert.deepEqual([r.mode, r.why], ["viz", "hold"]);
  r = chooseView(S({ current: "viz", analysis: false }), r.mem);
  assert.deepEqual([r.mode, r.why], ["lyrics", "settled"]);
  // Mix ohne Text bleibt (zeigt Cover und Visualizer); Liedtext ↔ Mix wechselt nicht bei jedem Song
  assert.equal(pick({ current: "mix", lyrics: "none" }, { kind: "music" }), "mix");
  assert.equal(pick({ current: "lyrics" }, { kind: "music" }), "lyrics");
}

// ---- gemischte Playlist: Gesang, Instrumental, Gesang … – kein Hin und Her bei jedem Titel
{
  let cur = "cover", mem = {}, switches = 0, first = true;
  const songs = ["synced", "none", "synced", "none", "synced", "none", "synced", "none", "synced", "none"];
  const seen = [];
  for (const lyrics of songs) {
    const r = chooseView(S({ current: cur, lyrics, analysis: false, first }), mem);
    if (r.mode !== cur) switches++;
    cur = r.mode;
    mem = r.mem;
    first = false;
    seen.push(cur);
  }
  assert.equal(seen.join(), "lyrics,viz,viz,viz,viz,viz,viz,viz,viz,viz");
  assert.equal(switches, 2, "ten alternating songs: two switches (open, first song without lyrics)");
  // danach ein Album mit Gesang: nach dem zweiten Song zurück zum Liedtext
  for (let i = 0; i < 3; i++) {
    const r = chooseView(S({ current: cur, lyrics: "synced", analysis: false }), mem);
    cur = r.mode;
    mem = r.mem;
    seen.push(cur);
  }
  assert.equal(seen.slice(-3).join(), "viz,lyrics,lyrics");
}

// ---- lange Pause: Uhr, beim Weiterspielen zurück
{
  assert.equal(pick({ current: "lyrics", pausedMs: PAUSE_CLOCK_MS - 1000 }, { kind: "music" }), "lyrics");
  let r = chooseView(S({ current: "lyrics", analysis: false, pausedMs: PAUSE_CLOCK_MS }), { kind: "music" });
  assert.deepEqual([r.mode, r.why, r.mem.back], ["clock", "paused", "lyrics"]);
  // weiter pausiert: bleibt
  assert.equal(chooseView(S({ current: "clock", pausedMs: PAUSE_CLOCK_MS * 4 }), r.mem).mode, "clock");
  // weiter gespielt, derselbe Song: zurück zur Ansicht davor (nicht neu würfeln)
  let b = chooseView(S({ current: "clock", analysis: true }), r.mem);
  assert.deepEqual([b.mode, b.why], ["lyrics", "resume"]);
  // neuer Song nach der Pause, Suche läuft noch: erst einmal zurück
  b = chooseView(S({ current: "clock", lyrics: "pending" }), r.mem);
  assert.equal(b.mode, "lyrics");
  // die Ansicht davor passt nicht mehr (Song ohne Text): gleich die beste
  b = chooseView(S({ current: "clock", lyrics: "none" }), r.mem);
  assert.equal(b.mode, "viz");
  // Uhr ohne Vorgeschichte (zuletzt gespeicherte Ansicht): die beste
  assert.equal(pick({ current: "clock", analysis: false }), "lyrics");
}

// ---- das Gedächtnis wird nicht verändert (reine Funktion)
{
  const mem = Object.freeze({ kind: "music", want: "lyrics", n: 1 });
  const s = Object.freeze(S({ current: "viz", analysis: false }));
  chooseView(s, mem);
  assert.equal(works("lyrics", S({ lyrics: "none" })), false);
  assert.equal(works("viz", S({ kind: "talk" })), false);
  assert.equal(works("cover", S({ kind: "talk" })), true);
  assert.equal(works("clock", S({})), false);
}

// ---- verspielter Stil: von selbst nur mit echten Wortzeiten in bekannter Sprache
{
  const line = (o) => ({ t: 0, text: "one two three", ...o });
  const lineOnly = { synced: true, lang: "en", lines: [line(), line(), line()] };
  const syl = { synced: true, lang: "en", lines: [line({ syl: [{ t: 0, n: 3 }] }), line({ syl: [{ t: 1, n: 3 }] }), line()] };
  const yrc = { synced: true, wordSynced: true, lang: "", lines: [line({ words: [{ t: 0, d: 100, text: "one" }] })] };
  assert.equal(wordTimed(lineOnly), false);
  assert.equal(wordTimed(syl), true, "Spotify syllable timings in most lines");
  assert.equal(wordTimed(yrc), true);
  assert.equal(wordTimed({ synced: false, lines: [line()] }), false);
  assert.equal(wordTimed(null), false);
  // „♪“-Zeilen zählen nicht mit
  assert.equal(wordTimed({ synced: true, lines: [line({ syl: [{ t: 0, n: 3 }] }), { t: 5, text: "♪" }, { t: 9, text: "♪" }] }), true);
  assert.equal(langKnown("en"), true);
  assert.equal(langKnown("pt-BR"), true);
  assert.equal(langKnown(""), true, "without a value the language counts as known");
  assert.equal(langKnown("is"), false);
  // drei Zustände: aus · an (jeder Song) · automatisch
  assert.equal(playfulFor(false, "auto", yrc), false);
  assert.equal(playfulFor(false, "always", yrc), false);
  assert.equal(playfulFor(true, "always", lineOnly), true);
  assert.equal(playfulFor(true, "auto", lineOnly), false);
  assert.equal(playfulFor(true, "auto", syl), true);
  assert.equal(playfulFor(true, "auto", yrc), true);
  assert.equal(playfulFor(true, "auto", { ...syl, lang: "is" }), false);
  assert.equal(playfulFor(true, undefined, lineOnly), true, "without a value as before: every song");
  // die Sprachliste ist die des Wörterbuchs
  const dir = path.join(__dirname, "..", "..", "src", "lexicon");
  const langs = ["a", "b", "c"].flatMap((f) => Object.keys(JSON.parse(fs.readFileSync(path.join(dir, `lex-${f}.json`), "utf8"))));
  assert.deepEqual([...WORD_LANGS].sort(), [...new Set(langs)].sort());
}

console.log("autoview: ok");
