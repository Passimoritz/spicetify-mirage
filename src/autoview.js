/* ---------------------------------------------------------------- Automatische Ansicht */
// Der Immersiv-Modus wählt die passende Ansicht selbst (Einstellung „Automatische Ansicht“, cfg.autoView):
// zeitgenauer Liedtext → Liedtext oder Mix, kein Text → Visualizer, Podcast/Hörbuch → Cover, lange Pause → Uhr.
// Party bleibt Party – sie wird nie von selbst betreten oder verlassen (dort sind Gäste).
// Hier steht nur die Entscheidung als reine Funktion (tests/unit/autoview.test.js); immersive.js ruft sie einmal je
// Song, sobald die Liedtext-Suche fertig ist, und wechselt mit der gewohnten Gleitfahrt.

// Pause, nach der die Uhr übernimmt (nach Augenmaß: lang genug, dass niemand mehr auf den Song wartet)
const PAUSE_CLOCK_MS = 2 * 60e3;
// passt die jetzige Ansicht noch, ist eine andere aber besser: erst wechseln, wenn die bessere so viele Songs
// in Folge dieselbe war – eine gemischte Playlist (Gesang, Instrumental, Gesang …) springt dann nicht bei jedem Titel
const HOLD_SONGS = 2;
// so breit muss das Fenster für die zwei Spalten des Mix sein
const MIX_MIN_W = 1100;

// Art des laufenden Eintrags: Musik oder Gesprochenes (Podcast-Folge, Hörbuch-Kapitel, Werbung, DJ-Ansage)
function itemKind(item) {
  const uri = item?.uri || "", m = item?.metadata || {};
  if (!uri) return "none";
  if (/^spotify:(episode|show|ad|chapter):/.test(uri)) return "talk";
  const yes = (v) => v === true || v === "true";
  if (yes(m.is_podcast) || yes(m.is_audiobook) || yes(m.is_advertisement) || yes(m.is_dj_narration) || yes(m.is_narration)) return "talk";
  return "music";
}
// Stand des Liedtexts: settled = die Suche ist fertig. Zeitgenauer Text zählt sofort (eine bessere Quelle ändert
// daran nichts mehr); alles andere erst, wenn die Suche fertig ist – sonst wechselte die Ansicht zweimal.
function lyricKind(lyr, settled) {
  if (lyr?.synced && lyr.lines?.length) return "synced";
  if (!settled) return "pending";
  return lyr?.lines?.length && !lyr.instrumental ? "plain" : "none";
}

// beste Ansicht für diesen Song
function preferred(s) {
  if (s.kind !== "music") return "cover";
  if (s.lyrics === "synced") return s.analysis && s.wide ? "mix" : "lyrics";
  // kein zeitgenauer Text: mit eingeschaltetem Canvas-Video das Cover (dort läuft das Video), sonst der Visualizer
  return s.canvas ? "cover" : "viz";
}
// zeigt die Ansicht bei diesem Song noch etwas Sinnvolles? (falsch = es MUSS gewechselt werden)
function works(view, s) {
  if (view === "clock") return false;
  if (s.kind !== "music") return view === "cover";
  if (view === "lyrics") return s.lyrics === "synced" || s.lyrics === "plain";
  return true;
}

// s: { on, pinned, current, kind, lyrics, analysis, canvas, wide, pausedMs, first }
//   on: Automatik läuft · pinned: von Hand gewählt (Reiter, Tasten 1–6) · first: frisch geöffnet oder gerade wieder
//   eingeschaltet – dann gleich die beste Ansicht, ohne zu zögern
// mem: Gedächtnis zwischen den Songs { kind, want, n, back } – wird nicht verändert, die Antwort bringt das neue mit
// → { mode, why, mem }; mode === s.current heißt bleiben
function chooseView(s, mem = {}) {
  const stay = (why, m = mem) => ({ mode: s.current, why, mem: m });
  if (!s.on) return stay("off");
  if (s.pinned) return stay("pinned");
  // Party ist eine bewusste Ansicht mit Gästen: nie von selbst hinaus (und unten nie hinein)
  if (s.current === "party") return stay("party");
  // lange Pause: Uhr; die Ansicht davor merken – dorthin geht es beim Weiterspielen zurück
  if (s.pausedMs >= PAUSE_CLOCK_MS) {
    if (s.current === "clock") return stay("paused");
    return { mode: "clock", why: "paused", mem: { ...mem, back: s.current } };
  }
  const kindChanged = !!mem.kind && mem.kind !== s.kind;
  const base = { ...mem, kind: s.kind };
  // Liedtext-Suche läuft noch: nichts entscheiden – außer die Uhr steht noch von der Pause da
  if (s.kind === "music" && s.lyrics === "pending") {
    if (s.current === "clock" && mem.back && mem.back !== "clock") return { mode: mem.back, why: "resume", mem: { ...base, back: null } };
    return stay("pending");
  }
  const want = preferred(s);
  if (want === s.current) return stay("fits", { ...base, want: null, n: 0, back: null });
  const cur = s.current === "clock" && mem.back ? mem.back : s.current;
  // aus der Uhr zurück: passt die Ansicht von vorher noch, dann dorthin (nicht bei jeder Pause neu würfeln)
  if (s.current === "clock" && cur !== "clock" && !s.first && !kindChanged && works(cur, s)) return { mode: cur, why: "resume", mem: { ...base, want: null, n: 0, back: null } };
  if (s.first || kindChanged || !works(s.current, s)) return { mode: want, why: s.first ? "first" : kindChanged ? "kind" : "needs", mem: { ...base, want: null, n: 0, back: null } };
  // die jetzige Ansicht geht noch: erst nach HOLD_SONGS Songs in Folge mit demselben Wunsch wechseln
  const n = mem.want === want ? (mem.n || 0) + 1 : 1;
  if (n >= HOLD_SONGS) return { mode: want, why: "settled", mem: { ...base, want: null, n: 0 } };
  return stay("hold", { ...base, want, n });
}

/* ---- verspielter Liedtext: von selbst nur dort, wo er glänzt */
// Sprachen, die das Wörterbuch der Wortbilder kennt (lexicon/lex-a/b/c.json) – der Test hält die Liste aktuell
const WORD_LANGS = new Set("en de nl sv da no fr es it pt ro ca pl cs sk hr sr ru uk bg lt lv et fi hu el tr ja ko zh vi th id ms tl hi ur bn ta pa ar fa he sw yo".split(" "));
// echte Wortzeiten: die Quelle liefert sie (Netease/AMLL Wort für Wort, Spotify Silben) – nicht bloß geschätzte
function wordTimed(lyr) {
  if (!lyr?.synced || !lyr.lines?.length) return false;
  if (lyr.wordSynced) return true;
  let n = 0, all = 0;
  for (const l of lyr.lines) {
    if (!l.text || l.text === "♪") continue;
    all++;
    if (l.syl?.length || l.words?.length) n++;
  }
  return all > 0 && n / all >= 0.6;
}
// Sprache laut Quelle; ohne Angabe (viele Quellen nennen keine) gilt sie als bekannt
function langKnown(lang) {
  const l = String(lang || "").toLowerCase().split(/[-_]/)[0];
  return !l || WORD_LANGS.has(l);
}
// on: Schalter „Verspielter Stil“ · when: "always" (jeder Song) oder "auto" (nur mit Wortzeiten in bekannter Sprache)
function playfulFor(on, when, lyr) {
  if (!on) return false;
  if (when !== "auto") return true;
  return wordTimed(lyr) && langKnown(lyr.lang);
}

export { PAUSE_CLOCK_MS, HOLD_SONGS, MIX_MIN_W, WORD_LANGS, itemKind, lyricKind, preferred, works, chooseView, wordTimed, langKnown, playfulFor };
