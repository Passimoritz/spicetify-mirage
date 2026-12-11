/* ---------------------------------------------------------------- Party-Spiele */
// Dreiundzwanzig Spiele für den Party-Modus. Der PC führt Regie und zeigt alles groß, die Handys der Gäste sind die
// Controller (verschlüsselt über den Live-Link, wie die Songwünsche). Die Songs kommen aus der Spotify-
// Warteschlange, die Zeilen aus dem zeitgenauen Liedtext des laufenden Songs.
// Musik-Quiz:      Wer singt hier? · Wie heißt der Song? · Intro-Blitz · Liedtext-Lücken · Nächste Zeile · Echt oder Fake? · Beat-Treffer
//                  Älter oder jünger? · Cover-Rätsel · Song-Duell
// Schnelle Finger: Musik-Stopp · Schnellster Finger · Tipp-Rennen · Tanz-Battle · Heiße Kartoffel
// Party:           Wer würde am ehesten …? · Sing weiter · Karaoke · Glücksrad (braucht keine Handys)
// Trinkspiele:     Ich hab noch nie · Schluck-Quiz · Wort-Alarm · Wer würde (Schluck-Ausgabe) · Schluck-Rad
import { S, seek } from "./core.js";
import { cfg, fpsMax } from "./config.js";
import { t } from "./i18n.js";
import { live } from "./live.js";
import { audio } from "./audio.js";
import { lock } from "./lock.js";
import { sfx } from "./sfx.js";
import { readVolume, writeVolume, PLR } from "./player.js";
import { gameCard } from "./share.js";
import { pickPart, partData } from "./karaoke.js";
import { GAME, UI } from "./icons.js";

export const GAME_LIST = [
  { k: "quiz", cat: "gCatMusic", label: "gQuiz", hint: "gQuizHint" },
  { k: "title", cat: "gCatMusic", label: "gTitleQ", hint: "gTitleQHint" },
  { k: "intro", cat: "gCatMusic", label: "gIntro", hint: "gIntroHint" },
  { k: "gap", cat: "gCatMusic", label: "gGap", hint: "gGapHint" },
  { k: "next", cat: "gCatMusic", label: "gNext", hint: "gNextHint" },
  { k: "tf", cat: "gCatMusic", label: "gTf", hint: "gTfHint" },
  { k: "beat", cat: "gCatMusic", label: "gBeat", hint: "gBeatHint" },
  { k: "older", cat: "gCatMusic", label: "gOlder", hint: "gOlderHint" },
  { k: "cover", cat: "gCatMusic", label: "gCover", hint: "gCoverHint" },
  { k: "duel", cat: "gCatMusic", label: "gDuel", hint: "gDuelHint" },
  { k: "stop", cat: "gCatQuick", label: "gStop", hint: "gStopHint" },
  { k: "fast", cat: "gCatQuick", label: "gFast", hint: "gFastHint" },
  { k: "taps", cat: "gCatQuick", label: "gTaps", hint: "gTapsHint" },
  { k: "battle", cat: "gCatQuick", label: "gBattle", hint: "gBattleHint" },
  { k: "bomb", cat: "gCatQuick", label: "gBomb", hint: "gBombHint" },
  { k: "likely", cat: "gCatParty", label: "gLikely", hint: "gLikelyHint" },
  { k: "sing", cat: "gCatParty", label: "gSing", hint: "gSingHint" },
  { k: "karaoke", cat: "gCatParty", label: "gKar", hint: "gKarHint" },
  { k: "tour", cat: "gCatParty", label: "gTour", hint: "gTourHint" },
  { k: "bingo", cat: "gCatParty", label: "gBingo", hint: "gBingoHint" },
  { k: "wheel", cat: "gCatParty", label: "gWheel", hint: "gWheelHint" },
  { k: "never", cat: "gCatDrink", label: "gNever", hint: "gNeverHint" },
  { k: "dquiz", cat: "gCatDrink", label: "gDquiz", hint: "gDquizHint" },
  { k: "alarm", cat: "gCatDrink", label: "gAlarm", hint: "gAlarmHint" },
  { k: "dlikely", cat: "gCatDrink", label: "gDlikely", hint: "gDlikelyHint" },
  { k: "dwheel", cat: "gCatDrink", label: "gDwheel", hint: "gDwheelHint" },
];
const INFO = Object.fromEntries(GAME_LIST.map((g) => [g.k, g]));
export const WHEEL_FIELDS = ["wh1", "wh2", "wh3", "wh4", "wh5", "wh6", "wh7", "wh8"];
const DRINK_FIELDS = ["gD1", "gD2", "gD3", "gD4", "gD5", "gD6", "gD7", "gD8"];
export const WHEELS = new Set(["wheel", "dwheel"]);
// So viele müssen mitmachen, damit das Spiel Sinn ergibt (Quiz geht auch nur für den Raum).
// Wer gegen sich selbst spielen kann, braucht nur ein Handy
const MIN = { stop: 2, battle: 2, bomb: 2, likely: 2, dlikely: 2, fast: 1, beat: 1, taps: 1, never: 1, karaoke: 1 };
// Spiele mit Antwort-Kacheln, und die davon, die enden dürfen, sobald alle geantwortet haben
const ASK_GAMES = new Set(["quiz", "dquiz", "title", "intro", "gap", "next", "tf", "likely", "dlikely", "never", "older", "cover", "duel"]);
const EARLY_END = new Set(["quiz", "dquiz", "title", "intro", "tf", "likely", "dlikely", "never", "older", "cover", "duel"]);
// Diese Spiele führen die Musik: solange sie laufen, ist die Wiedergabe für alle anderen gesperrt
const MUSIC_GAMES = new Set(["quiz", "dquiz", "title", "intro", "gap", "next", "tf", "beat", "stop", "alarm", "sing", "older", "cover", "duel", "bingo", "karaoke"]);
// zwei Ausschnitte je Runde: erst wenn beide gelaufen sind, darf die Runde vorzeitig enden
const PAIR_GAMES = new Set(["older", "duel"]);
const LINE_GAMES = new Set(["gap", "next", "tf"]);
const SONG_FIELD = { quiz: "artist", dquiz: "artist", title: "title", intro: "title" };
const OUT_GAMES = new Set(["stop", "bomb"]);
const TILES = ["A", "B", "C", "D", "E", "F"];

const rounds = () => Number(cfg.gameRounds) || 5;
const askMs = () => (Number(cfg.gameAsk) || 20) * 1000;
const joinMs = () => (Number(cfg.gameJoin) || 120) * 1000;
const clipMs = () => (cfg.gameClip === 0 ? 0 : (Number(cfg.gameClip) || 12) * 1000);
const durMs = () => (Number(cfg.gameDur) || 30) * 1000;
const breakMs = () => (Number(cfg.gameBreak) || 8) * 1000;

let ctx = null, G = null, box = null, ticker = 0, boxKey = "";

const shuffle = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
const clean = (s, n) => String(s ?? "").replace(/\p{Cc}/gu, "").trim().slice(0, n);
const notify = (msg, err) => S.showNotification?.(msg, !!err, 4000);
const coverOf = (m) => {
  const id = String(m?.image_url || m?.image_large_url || m?.image_small_url || "").replace(/^spotify:image:/, "").replace(/^https:[/][/]i[.]scdn[.]co[/]image[/]/, "");
  return /^[A-Za-z0-9]{20,60}$/.test(id) ? "https://i.scdn.co/image/" + id : "";
};
// „Song - Remastered 2011“, „Song (feat. X)“ → „Song“: die Zusätze würden die Lösung verraten oder verwirren
const cleanTitle = (s) => String(s || "").replace(/\s+-\s+.*(remaster|version|edit|live|mix|mono|stereo).*$/i, "").replace(/\s*[([](feat|ft|with|remaster|live)[^)\]]*[)\]]/gi, "").trim();
const songOf = (x) => ({
  uri: x?.uri || "",
  title: cleanTitle(x?.metadata?.title || x?.name),
  artist: String(x?.metadata?.artist_name || x?.artists?.[0]?.name || "").split(",")[0].trim(),
  img: coverOf(x?.metadata) || coverOf({ image_url: x?.album?.images?.[0]?.url }),
});
const queueSongs = (list) => (list || []).map((x) => x.contextTrack || x).filter((x) => x?.uri?.startsWith("spotify:track:") && x.metadata?.title).map(songOf);
// falsche Antworten: was sonst in der gewählten Quelle steht, sonst in der Warteschlange oder gerade lief
const pool = () => G?.src || queueSongs([...(S.Queue?.nextTracks || []), ...(S.Queue?.prevTracks || [])]);

/* ---- Quelle der Quiz-Songs: Warteschlange (Standard), eine Playlist, dazu auf Wunsch nur ein Jahrzehnt */
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
// Alle Playlists der Bibliothek, Ordner aufgeklappt (für die Auswahl in den Spiel-Einstellungen)
async function sources() {
  const out = [];
  const walk = (items) => {
    for (const x of items || []) {
      if (x?.type === "folder") walk(x.items);
      else if (x?.type === "playlist" && x.uri) out.push({ uri: x.uri, name: clean(x.name, 60) });
    }
  };
  try {
    walk((await within(S.Platform.RootlistAPI.getContents(), 6000))?.items);
  } catch {}
  return out;
}
async function playlistSongs(uri) {
  const r = await within(S.Platform.PlaylistAPI.getContents(uri, { offset: 0, limit: 1000 }), 8000);
  return (r?.items || []).filter((x) => x?.uri?.startsWith("spotify:track:") && x.name && x.isPlayable !== false).map(songOf);
}
// Erscheinungsjahr: steht nicht in der Warteschlange. Spotifys Web-API nennt es für 50 Songs auf einmal.
const years = new Map();
async function loadYears(list) {
  const need = list.filter((x) => !years.has(x.uri)).slice(0, 200);
  for (let i = 0; i < need.length; i += 50) {
    const part = need.slice(i, i + 50);
    const r = await within(S.CosmosAsync.get("https://api.spotify.com/v1/tracks?ids=" + part.map((x) => x.uri.split(":")[2]).join(",")), 6000);
    (r?.tracks || []).forEach((tr, k) => {
      const y = Number(String(tr?.album?.release_date || "").slice(0, 4));
      if (part[k] && y > 1900) years.set(part[k].uri, y);
    });
  }
}
// Gibt die Songs zurück, aus denen das Quiz wählt. null: wie bisher einfach der nächste Song der Warteschlange.
async function loadSource() {
  const uri = String(cfg.gameSource || ""), decade = Number(cfg.gameDecade) || 0;
  if (!uri && !decade) return null;
  let list = null;
  if (uri) {
    try {
      list = await playlistSongs(uri);
    } catch {}
    if (!list?.length) {
      notify(t("gSrcEmpty"), true);
      list = null;
    }
  }
  if (!decade) return list;
  const base = list || queueSongs(S.Queue?.nextTracks);
  try {
    await loadYears(base);
  } catch {}
  const fits = base.filter((x) => years.get(x.uri) >= decade && years.get(x.uri) < decade + 10);
  if (fits.length) return fits;
  // Jahre nicht zu bekommen oder nichts aus dem Jahrzehnt dabei: ohne Filter spielen, aber sagen
  notify(t(base.some((x) => years.has(x.uri)) ? "gDecadeNone" : "gDecadeFail"), true);
  return list;
}
// Den nächsten Quiz-Song aus der Quelle nach vorn in die Warteschlange stellen: der Sprung landet dann auf ihm.
// Die Wiedergabe (Playlist, Radio) bleibt, wie sie ist, und geht nach dem Spiel dort weiter.
async function queueNext() {
  const g = G;
  if (g.src === undefined) {
    const list = await loadSource().catch(() => null);
    if (G !== g) return;
    g.src = list;
  }
  if (!g.src) return;
  let left = g.src.filter((x) => !g.played.has(x.uri) && x.uri !== nowUri());
  if (!left.length) {
    g.played.clear();
    left = g.src.filter((x) => x.uri !== nowUri());
  }
  const pick = left[Math.floor(Math.random() * left.length)];
  if (!pick) return;
  g.played.add(pick.uri);
  try {
    await within(S.addToQueue([{ uri: pick.uri }]), 3000);
  } catch {}
}
const nowItem = () => S.Player.data?.item || null;
const nowUri = () => nowItem()?.uri || "";

/* ---- Spielstand */
function player(id, n, c) {
  let p = G.players.get(id);
  if (!p) {
    p = { id, n: "", c: null, p: 0, out: false, team: 0, ans: null, e: 0, early: false };
    G.players.set(id, p);
  }
  const name = clean(n, 20);
  if (name) p.n = name;
  if (c != null) p.c = c;
  return p;
}
// Farben der Gäste: dieselbe Palette wie auf dem Handy. Wer keine gewählt hat, bekommt eine feste aus seiner Kennung.
export const GUEST_COLORS = ["#ff5a6e", "#ff8f4d", "#ffc23d", "#4fd68c", "#2fd0c8", "#4aa8ff", "#7b8cff", "#b583ff", "#ff7ad1", "#c9d2e3"];
const colOf = (p) => p.c ?? [...p.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % GUEST_COLORS.length;
const short = (id) => id.slice(-6);
const nameOf = (p) => p.n || `${t("rankGuest")} ${p.id.slice(-2).toUpperCase()}`;
const all = () => [...G.players.values()];
const alive = () => all().filter((p) => !p.out);
const top = () => all().sort((a, b) => b.p - a.p).slice(0, 5).map((p) => ({ n: nameOf(p), p: Math.round(p.p), c: colOf(p), i: short(p.id) }));

/* ---- Teams: auf Wunsch spielen die Gäste in 2 bis 4 Teams (Battle hat seine eigenen zwei) */
const TEAM_GAMES = new Set(["quiz", "title", "intro", "dquiz", "gap", "next", "tf", "older", "cover", "taps", "fast", "beat"]);
const TEAM_COLS = [0, 5, 2, 3];
// beim Start: reihum verteilt, damit die Teams gleich groß sind
function makeTeams() {
  const n = Math.min(Number(cfg.gameTeams) || 0, all().length);
  if (n < 2 || !TEAM_GAMES.has(G.k)) return;
  G.teams = n;
  shuffle(all()).forEach((p, i) => (p.team = i % n));
}
// spät dazugekommen: ins kleinste Team
function joinTeam(p) {
  const size = Array(G.teams).fill(0);
  for (const x of all()) if (x !== p) size[x.team]++;
  p.team = size.indexOf(Math.min(...size));
}
// Teamstand: der Schnitt je Mitglied, so hat ein größeres Team keinen Vorteil
function teamTop() {
  return Array.from({ length: G.teams || 0 }, (_, i) => {
    const m = all().filter((p) => p.team === i);
    return { i, n: t("gTm" + i), c: TEAM_COLS[i], p: m.length ? Math.round(m.reduce((a, p) => a + p.p, 0) / m.length) : 0, k: m.length };
  }).sort((a, b) => b.p - a.p);
}
// Der Rückruf des zuletzt gestellten Weckers ist zugleich „Runde überspringen“
const after = (ms, fn) => {
  G.lastFn = fn;
  G.timers.push(setTimeout(() => G && fn(), ms));
};
// wie after, aber kein Rundenende: „Runde überspringen“ darf nicht hier landen
const later = (ms, fn) => G.timers.push(setTimeout(() => G && fn(), ms));
function clearTimers() {
  if (!G) return;
  G.timers.forEach(clearTimeout);
  G.timers = [];
  clearInterval(G.tick);
  clearTimeout(G.clipT);
  G.fuse = false;
}
// Stand veröffentlichen: an die Handys (mit dem nächsten Live-Bild) und aufs große Bild
function publish() {
  const sc = {}, out = [];
  for (const p of all().slice(0, 40)) {
    sc[short(p.id)] = Math.round(p.p);
    if (p.out) out.push(short(p.id));
  }
  // das Cover beim Rätsel bleibt auf dem großen Bild
  const pub = { ...G.view };
  delete pub.cov;
  // Schnellster Finger: wer in dieser Runde zu früh getippt hat (das Handy zeigt es an, statt selbst zu urteilen)
  if (G.k === "fast") pub.ea = all().filter((p) => p.early).slice(0, 40).map((p) => short(p.id));
  // Teams: Stand je Team und wer in welchem ist
  if (G.teams) {
    pub.tm = teamTop();
    pub.tms = Object.fromEntries(all().slice(0, 40).map((p) => [short(p.id), p.team]));
  }
  live.setGame({ ...pub, id: G.id, k: G.k, top: top(), sc, out, n: all().length, ans: all().filter((p) => p.ans).length, names: all().slice(0, 16).map(nameOf), pl: all().slice(0, 16).map((p) => ({ i: short(p.id), n: nameOf(p), c: colOf(p) })) });
}
function show(view) {
  if (view.end && !view.dur) view.dur = view.end - Date.now();
  const prev = G.view;
  G.view = view;
  setLock(MUSIC_GAMES.has(G.k) && view.st !== "join" && view.st !== "end");
  publish();
  render();
  if (prev?.st !== view.st || prev?.r !== view.r) cue(view);
}
function setLock(on) {
  lock.on = on;
  ctx.root()?.classList.toggle("is-game-lock", on);
}
// Soundeffekt beim Wechsel in einen neuen Spielabschnitt
function cue(v) {
  const k = G.k, st = v.st;
  if (st === "join" || st === "load") return sfx.whoosh();
  if (st === "end") return sfx.fanfare();
  if (st === "ask") return sfx.go();
  if (st === "rev") {
    if (k === "never" || k === "likely" || k === "dlikely" || k === "duel") return sfx.reveal();
    return all().some((p) => p.ans?.v === v.right) ? sfx.good() : sfx.bad();
  }
  if (k === "stop") return st === "stop" ? sfx.scratch() : st === "res" ? sfx.buzz() : undefined;
  if (k === "fast") return st === "go" ? sfx.horn() : st === "res" ? sfx.reveal() : undefined;
  if (k === "bomb") return st === "res" ? sfx.boom() : undefined;
  if (k === "battle") return st === "go" ? sfx.horn() : sfx.fanfare();
  if (k === "beat" || k === "taps") return st === "go" ? sfx.horn() : undefined;
  if (k === "alarm") return st === "hit" ? sfx.siren() : st === "res" ? sfx.reveal() : undefined;
  if (k === "sing") return st === "go" ? sfx.whoosh() : st === "res" ? sfx.fanfare() : undefined;
  // Karaoke: still, solange das Handy zuhört (ein Effekt landete sonst in der Aufnahme und im Grundpegel)
  if (k === "karaoke") return st === "res" ? sfx.fanfare() : undefined;
  if (WHEELS.has(k)) return st === "spin" ? sfx.wheel() : st === "res" ? sfx.fanfare() : undefined;
  if (k === "duel" && st === "champ") return sfx.fanfare();
}
function hide(on) {
  // verdeckt: Titel, Künstler, Cover und Liedtext dürfen die Lösung nicht verraten
  const q = on === "quiz" || on === "cover";
  ctx.root()?.classList.toggle("is-quiz", q);
  // beim Cover-Rätsel auch das echte Cover, der Hintergrund daraus und das Canvas-Video: sonst ist es gelöst
  ctx.root()?.classList.toggle("is-cover", on === "cover");
  ctx.root()?.classList.toggle("is-gap", on === "gap");
  live.mask(q ? "all" : on === "gap" ? "lyrics" : "");
}

/* ---- Start und Ende */
const FIRST = {
  quiz: () => songRound(),
  title: () => songRound(),
  gap: () => lineRound(),
  next: () => lineRound(),
  stop: () => stopPlay(),
  fast: () => fastRound(),
  battle: () => battleGo(),
  beat: () => beatGo(),
  bomb: () => bombRound(),
  likely: () => likelyRound(),
  dlikely: () => likelyRound(),
  dquiz: () => songRound(),
  intro: () => songRound(),
  tf: () => tfRound(),
  taps: () => tapsGo(),
  never: () => neverRound(),
  older: () => olderRound(),
  cover: () => coverRound(),
  duel: () => duelRound(),
  tour: () => tourBegin(),
  bingo: () => bingoGo(),
  karaoke: () => karRound(),
};
function fresh(kind) {
  G = { k: kind, id: Math.random().toString(36).slice(2, 8), r: 0, players: new Map(), view: null, timers: [], used: new Set(), lastFn: null, src: undefined, played: new Set() };
  boxKey = "";
  clearInterval(ticker);
  ticker = setInterval(() => render(true), 250);
}
// carry: die Gäste des Turniers, sie spielen ohne neuen Warteraum weiter
function start(kind, carry) {
  if (!ctx) return;
  // ein anderes Spiel von Hand gestartet: das Turnier ist vorbei
  if (!carry) TOUR = null;
  stop(true);
  muteBack = 0;
  fresh(kind);
  if (carry) {
    for (const [id, p] of carry) G.players.set(id, { id, n: p.n, c: p.c, p: 0, out: false, team: 0, ans: null, e: 0, early: false });
    G.view = { st: "join" };
    return beginNow();
  }
  if (kind === "tour") G.plan = tourPlan();
  // Bingo: erst prüfen, ob die Quelle genug Songs hat, sonst gar nicht erst anfangen
  if (kind === "bingo") return void bingoCheck();
  if (WHEELS.has(kind)) return wheelIdle();
  // Wort-Alarm läuft ohne Warteraum: niemand muss sich anmelden, um mitzutrinken
  if (kind === "alarm" || kind === "sing") {
    PLR.play();
    if (kind === "alarm") {
      G.r = 1;
      alarmGo(0);
    } else singRound();
    return void ctx.changed?.();
  }
  // Warteraum: alle Spiele beginnen gleich, mit QR-Code und den Namen, die schon da sind
  show({ st: "join", end: Date.now() + joinMs() });
  after(joinMs(), beginNow);
  ctx.changed?.();
}
function beginNow() {
  if (!G || G.view?.st !== "join") return;
  if (all().length < (MIN[G.k] || 0)) {
    notify(t("gNeedPlayers"), true);
    return stop();
  }
  clearTimers();
  makeTeams();
  FIRST[G.k]?.();
  ctx.changed?.();
}
function skip() {
  if (!G) return;
  if (G.view?.st === "join") return beginNow();
  const fn = G.lastFn;
  clearTimers();
  fn?.();
}
function stop(silent) {
  if (!G) {
    // kein Spiel mehr, aber die Siegerehrung steht noch da (das Ergebnisbild hält sie fest): trotzdem schließen
    const left = ctx?.root?.()?.querySelectorAll(".m-im-game") || [];
    if ((box || left.length) && !silent) {
      clearTimers();
      clearInterval(ticker);
      live.setGame(null);
      box?.remove();
      left.forEach((e) => e.remove());
      box = null;
      boxKey = "";
      TOUR = null;
      ctx.changed?.();
    }
    return;
  }
  // im Turnier: bricht ein Spiel ab (zu wenige Gäste, kein Liedtext), geht es mit dem nächsten weiter
  const goOn = !silent && TOUR && G.k !== "tour" ? G.players : null;
  if (goOn && !G.scored) tourScore();
  clearTimers();
  if (G.k === "stop") PLR.play();
  resume();
  muteOff();
  setLock(false);
  hide("");
  live.setGame(null);
  G = null;
  clearInterval(ticker);
  box?.remove();
  // auch ein zweites Spielfeld, das render() anlegt, wenn das gemerkte kurz nicht im Dokument hing
  ctx.root?.()?.querySelectorAll(".m-im-game").forEach((e) => e.remove());
  box = null;
  boxKey = "";
  if (goOn) return void tourNext(goOn);
  if (!silent) {
    TOUR = null;
    ctx.changed?.();
  }
}
// Beenden von Hand (× auf dem großen Bild, Leiste, Spielleitung): auch ein laufendes Turnier ist dann vorbei
function endAll() {
  TOUR = null;
  stop();
}
function finish() {
  clearTimers();
  resume();
  muteOff();
  hide("");
  const list = top();
  // im Turnier: Zwischenstand, dann das nächste Spiel mit denselben Gästen
  if (TOUR && G.k !== "tour") {
    tourScore();
    G.scored = true;
    show({ st: "end", top: list, tour: tourView() });
    if (list.length) ctx.confetti?.();
    after(10000, () => {
      const pl = G.players;
      stop(true);
      tourNext(pl);
    });
    return void ctx.changed?.();
  }
  show({ st: "end", top: list });
  if (list.length) ctx.confetti?.();
  after(14000, () => stop());
  ctx.changed?.();
}

/* ---- Turnier: mehrere Spiele hintereinander, Platzierungspunkte je Spiel, Siegerehrung über alles */
// Spiele, die ohne Extras laufen (keine Trinkspiele, kein Rad, kein Schütteln, kein Abstimmen über Geschmack)
export const TOUR_POOL = ["quiz", "title", "intro", "older", "cover", "gap", "next", "tf", "fast", "taps", "beat"];
// die Punkte je Platz: so zählt ein Sieg im Tipp-Rennen (Hunderte Tipps) so viel wie einer im Quiz
const TOUR_PTS = [10, 7, 5, 3, 2];
let TOUR = null;
function tourPlan() {
  const pick = (cfg.gameTour || []).filter((k) => TOUR_POOL.includes(k));
  if (pick.length >= 3) return pick.slice(0, 6);
  return shuffle(TOUR_POOL).slice(0, Math.max(3, Math.min(6, Number(cfg.gameTourN) || 4)));
}
function tourBegin() {
  // Spiele, für die zu wenige da sind, fallen gleich raus
  const plan = G.plan.filter((k) => (MIN[k] || 0) <= all().length);
  TOUR = { list: plan, i: 0, total: new Map() };
  const pl = G.players;
  stop(true);
  tourNext(pl);
}
function tourNext(players) {
  if (!TOUR) return;
  const k = TOUR.list[TOUR.i++];
  if (k) return start(k, players);
  // fertig: Siegerehrung mit den Turnierpunkten, das Ergebnisbild gibt es wie nach jedem Spiel
  const tot = TOUR.total;
  TOUR = null;
  fresh("tour");
  for (const [id, x] of tot) G.players.set(id, { id, n: x.n, c: x.c, p: x.p, out: false, team: 0, ans: null, e: 0, early: false });
  G.view = { st: "join" };
  finish();
}
function tourScore() {
  const list = all().sort((a, b) => b.p - a.p);
  let rank = 0;
  list.forEach((p, i) => {
    if (i && p.p < list[i - 1].p) rank = i;
    const x = TOUR.total.get(p.id) || { n: "", c: null, p: 0 };
    x.n = p.n || x.n;
    x.c = p.c ?? x.c;
    // wer gar nichts geholt hat, bekommt auch keinen Platz
    x.p += p.p > 0 ? (TOUR_PTS[rank] ?? 1) : 0;
    TOUR.total.set(p.id, x);
  });
}
function tourView() {
  const tot = [...TOUR.total].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.p - a.p).slice(0, 5);
  const next = TOUR.list[TOUR.i];
  return { i: TOUR.i, of: TOUR.list.length, next: next ? t(INFO[next].label) : "", tot: tot.map((p) => ({ n: nameOf(p), p: p.p, c: colOf(p), i: short(p.id) })) };
}

/* ---- Fragen: gemeinsamer Ablauf */
function ask(view, ms, onEnd) {
  for (const p of all()) p.ans = null;
  G.askedAt = Date.now();
  G.onAsked = onEnd;
  show({ st: "ask", r: G.r, of: rounds(), att: G.att || 0, ...view, end: Date.now() + ms });
  after(ms, onEnd);
}
// Punkte: richtig 100, dazu (abschaltbar) bis zu 100 für Schnelligkeit. Gibt zurück, wie oft was gewählt wurde.
function award() {
  const span = G.view?.dur || askMs(), d = (G.view?.o || []).map(() => 0);
  for (const p of all()) {
    if (!p.ans) continue;
    d[p.ans.v]++;
    const early = Math.max(0, 1 - (p.ans.at - G.askedAt) / span);
    // Cover-Rätsel: je unschärfer das Bild noch war, desto mehr (das ist der Kern des Spiels, darum ohne Schalter)
    if (p.ans.v === G.right) p.p += G.k === "cover" ? Math.round(50 + 250 * early) : 100 + (cfg.gameBonus === false ? 0 : Math.round(100 * early));
  }
  return d;
}

// Trinkregel: wer falsch oder gar nicht geantwortet hat, trinkt einen Schluck
function sips() {
  if (G.k !== "dquiz" && !cfg.gameDrink) return {};
  const who = all().filter((p) => !p.ans || p.ans.v !== G.right);
  return { drink: 1, sip: who.slice(0, 8).map(nameOf), sipIds: who.slice(0, 40).map((p) => short(p.id)) };
}

/* ---- Stumm schalten: niemand soll den Anfang eines Songs hören, den wir gleich überspringen */
const MUTE_KEY = "mirage:gameVol";
// Lautstärke vor dem Stummschalten. Spotify bestätigt Änderungen erst nach einem Moment: eine noch nicht bestätigte 0
// darf den gemerkten Wert nicht überschreiben, sonst bliebe die Musik für immer still.
let muteBack = 0;
function muteOn() {
  if (G.muted) return;
  G.muted = true;
  const v = readVolume();
  if (v > 0) muteBack = v;
  // war schon vor dem Spiel still: nichts zu tun und später nichts zurückzustellen
  if (!(muteBack > 0)) return;
  writeVolume(0);
  try {
    localStorage.setItem(MUTE_KEY, String(muteBack));
  } catch {}
}
function muteOff() {
  if (!G?.muted) return;
  G.muted = false;
  if (!(muteBack > 0)) return;
  const v = muteBack;
  writeVolume(v);
  try {
    localStorage.removeItem(MUTE_KEY);
  } catch {}
  // falls der Befehl im Songwechsel untergegangen ist: nachfassen
  setTimeout(() => {
    if (!G?.muted && readVolume() === 0) writeVolume(v);
  }, 700);
}
// Spotify wurde mitten im Wechsel beendet: beim nächsten Mal nicht stumm bleiben
function muteRecover() {
  try {
    const v = Number(localStorage.getItem(MUTE_KEY));
    localStorage.removeItem("mirage:gameMute");
    if (!(v > 0)) return;
    localStorage.removeItem(MUTE_KEY);
    // die Lautstärke meldet Spotify erst kurz nach dem Start
    setTimeout(() => readVolume() === 0 && writeVolume(v), 2000);
  } catch {}
}

/* ---- Musik beim Raten: nicht einfach weiterlaufen lassen */
// Eine markante Stelle statt des Intros: der erste Abschnitt, der fast so laut ist wie der lauteste.
// Am Anfang vieler Songs wird sonst der Künstlername gesungen.
function hookPos() {
  const dur = PLR.getDuration() || 0;
  if (dur < 60000) return 0;
  const secs = audio.uri === nowUri() ? (audio.data?.sections || []).filter((x) => x.t >= 20 && x.t * 1000 < dur - 30000) : [];
  if (secs.length) {
    const most = Math.max(...secs.map((x) => x.l));
    return secs.find((x) => x.l >= most - 1.5).t * 1000;
  }
  return dur * 0.3;
}
// Zum nächsten Song, stumm, bis er an der richtigen Stelle steht. Danach gilt der Song, der WIRKLICH läuft:
// bei Shuffle, Warteschlange oder Autoplay ist das nicht immer der, den die Warteschlange als nächsten nennt.
// stay: der Song läuft schon (Titelverteidiger im Duell), nur stumm an die Stelle zurück
function jumpNext(fromStart, done, stay) {
  const old = nowUri();
  G.switching = true;
  G.paused = false;
  clearTimeout(G.clipT);
  muteOn();
  const ready = (item) => {
    G.switching = false;
    // Cover-Rätsel: bleibt stumm bis zur Auflösung
    if (!G.hold) muteOff();
    done(item);
  };
  // erst weiter, wenn Spotify das Stummschalten bestätigt hat
  const t00 = Date.now();
  const whenSilent = (go) => {
    if (readVolume() === 0 || Date.now() - t00 > 500) return go();
    later(30, () => whenSilent(go));
  };
  whenSilent(() => {
    if (!stay) PLR.next();
    PLR.play();
    const t0 = Date.now();
    let tAudio = 0;
    const landed = () => {
      if (nowUri() && nowUri() !== old) return waitAudio();
      if (Date.now() - t0 > 3500) return ready(null);
      later(60, landed);
    };
    // die Taktdaten sagen, wo die markante Stelle liegt; lange warten wir nicht darauf
    const waitAudio = () => {
      tAudio ||= Date.now();
      const has = audio.uri === nowUri() && audio.data && !audio.data.synthetic;
      if (fromStart || has || Date.now() - tAudio > 1200) return place();
      later(60, waitAudio);
    };
    const place = () => {
      const at = Math.round(fromStart ? 0 : hookPos());
      G.clipAt = at;
      let tries = 0, t2 = 0;
      const aim = () => {
        tries++;
        t2 = Date.now();
        PLR.seek(at);
        settled();
      };
      const settled = () => {
        const p = PLR.getProgress() ?? 0;
        if (Math.abs(p - at) < 1200 && Date.now() - t2 > 150) return later(300, () => ready(nowItem()));
        // ein Springen direkt nach dem Songwechsel kann untergehen: nochmal
        if (Date.now() - t2 > 700) return tries < 4 ? aim() : ready(nowItem());
        later(50, settled);
      };
      aim();
    };
    if (stay) place();
    else landed();
  });
}
function runClip() {
  G.paused = false;
  clearTimeout(G.clipT);
  const clip = G.k === "intro" ? 5000 : clipMs();
  if (!clip || clip >= askMs()) return;
  G.clipT = setTimeout(() => {
    if (!G) return;
    PLR.pause();
    G.paused = true;
    render();
  }, clip);
}
// „Nochmal abspielen“ auf dem großen Bild
function replay() {
  if (!G || !SONG_FIELD[G.k] || G.view?.st !== "ask" || G.switching) return;
  sfx.pop();
  PLR.seek(G.clipAt || 0);
  PLR.play();
  runClip();
  render();
}
function resume() {
  if (!G?.paused) return;
  G.paused = false;
  PLR.play();
}
// Läuft hinter dem Rücken des Spiels etwas anders (Medientaste, Fernbedienung, Song zu Ende): wieder geradeziehen
function guard() {
  if (!G || G.switching) return;
  const v = G.view || {}, now = Date.now();
  if (SONG_FIELD[G.k] && v.st === "ask" && G.uri && nowUri() && nowUri() !== G.uri) {
    // der Song hat gewechselt: dieselbe Runde mit dem Song, der jetzt läuft
    clearTimers();
    G.r--;
    G.att = (G.att || 0) + 1;
    return songRound(true);
  }
  if (LINE_GAMES.has(G.k) && v.st === "ask" && G.lines && ctx.lines() !== G.lines) {
    clearTimers();
    hide("");
    G.r--;
    return G.k === "tf" ? tfRound() : lineRound();
  }
  const playing = PLR.isPlaying();
  const pair = PAIR_GAMES.has(G.k) && v.st === "ask" && G.heard > 0;
  const wantPlay = (SONG_FIELD[G.k] && v.st === "ask" && !G.paused) || (LINE_GAMES.has(G.k) && v.st === "ask" && G.k !== "tf") || ((G.k === "beat" || G.k === "bingo") && v.st === "go") || G.k === "alarm" || G.k === "sing" || G.k === "karaoke" || (G.k === "stop" && v.st === "play") || (pair && !G.paused);
  const wantStop = (SONG_FIELD[G.k] && v.st === "ask" && G.paused) || (G.k === "stop" && v.st === "stop") || (pair && G.paused) || (G.k === "cover" && v.st === "ask");
  if (now - (G.kick || 0) > 1000) {
    if (wantPlay && !playing) {
      G.kick = now;
      PLR.play();
    } else if (wantStop && playing) {
      G.kick = now;
      PLR.pause();
    }
  }
}

/* ---- Wer singt hier? · Wie heißt der Song? · Intro-Blitz · Schluck-Quiz */
const SPARE_ARTISTS = ["Taylor Swift", "The Weeknd", "Drake", "Billie Eilish", "Ed Sheeran", "Dua Lipa", "Rihanna", "Eminem", "Coldplay", "Adele", "Queen", "Bruno Mars"];
const SPARE_TITLES = ["Blinding Lights", "Shape of You", "Bad Guy", "Levitating", "Rolling in the Deep", "Umbrella", "Viva la Vida", "Lose Yourself", "Bohemian Rhapsody", "Uptown Funk", "Anti-Hero", "Stay"];
function songRound(useCurrent) {
  G.r++;
  if (G.r > rounds()) return finish();
  hide("quiz");
  G.uri = "";
  show({ st: "load", r: G.r, of: rounds() });
  const go = (item) => {
    if (!item) {
      notify(t("gNeedQueue"), true);
      return G.r > 1 ? finish() : stop();
    }
    songAsk(songOf(item));
  };
  if (useCurrent) {
    G.clipAt = PLR.getProgress() || 0;
    return go(nowItem());
  }
  const g = G, r = G.r;
  queueNext().then(() => {
    // inzwischen beendet oder übersprungen: nicht mehr springen
    if (G === g && G.r === r && G.view?.st === "load") jumpNext(G.k === "intro", go);
  });
}
// Schwierigkeit: wie ähnlich die falschen Antworten der richtigen sind. Genre-Daten gibt es ohne weitere
// Abfragen nicht; ähnlich heißt hier: derselbe Künstler (beim Titel), gemeinsame Wörter, gleiche Form des Namens.
const wordsOf = (s) => String(s).toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function alike(x, song, field) {
  const a = x[field], b = song[field], wa = wordsOf(a), wb = wordsOf(b);
  let s = 0;
  if (field === "title" && x.artist && x.artist === song.artist) s += 4;
  if (wa.some((w) => w.length > 2 && wb.includes(w))) s += 2;
  if (wa.length === wb.length) s += 1;
  if (Math.abs(a.length - b.length) <= 3) s += 1;
  if (wa[0]?.[0] === wb[0]?.[0]) s += 1;
  return s;
}
function decoys(song, field) {
  const answer = song[field], level = cfg.gameLevel, n = level === "easy" ? 2 : 3;
  const best = new Map();
  for (const x of shuffle(pool())) {
    const v = x[field];
    if (!v || v === answer) continue;
    best.set(v, Math.max(best.get(v) ?? -1, alike(x, song, field)));
  }
  const own = [...best.keys()];
  // die Reihenfolge ist schon gemischt: bei gleicher Ähnlichkeit entscheidet der Zufall
  if (level === "hard") own.sort((a, b) => best.get(b) - best.get(a));
  else if (level === "easy") own.sort((a, b) => best.get(a) - best.get(b));
  // Quelle zu klein oder nur ein Künstler: das Spiel läuft trotzdem, mit bekannten Namen als falschen Antworten
  return [...own, ...shuffle(field === "artist" ? SPARE_ARTISTS : SPARE_TITLES).filter((a) => a !== answer && !own.includes(a))].slice(0, n);
}
function songAsk(song) {
  const field = SONG_FIELD[G.k], answer = song[field];
  const others = answer ? decoys(song, field) : [];
  if (!answer) {
    notify(t("gNeedQueue"), true);
    return G.r > 1 ? finish() : stop();
  }
  G.uri = song.uri;
  const o = shuffle([answer, ...others]);
  G.right = o.indexOf(answer);
  runClip();
  ask({ o }, askMs(), () => {
    const d = award();
    hide("");
    resume();
    show({ st: "rev", r: G.r, of: rounds(), o, d, right: G.right, title: song.title, artist: song.artist, cov: song.img, ...sips() });
    after(breakMs(), () => songRound());
  });
}

/* ---- Liedtext-Lücken · Nächste Zeile */
const WORD = /[\p{L}\p{M}'’]{4,}/gu;
const gapWord = (text) => (text.match(WORD) || []).filter((w) => w.length <= 18).sort((a, b) => b.length - a.length)[0];
function lineRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  askLine(0);
}
// verbrauchte Zeilen gelten nur für diesen Song: im nächsten sind es andere
function freshLines(lines) {
  if (G.usedIn !== lines) {
    G.usedIn = lines;
    G.used = new Set();
  }
}
function askLine(tries) {
  const lines = ctx.lines() || [], pos = ctx.pos(), gap = G.k === "gap";
  freshLines(lines);
  const ahead = Math.max(20000, askMs() + 6000);
  const usable = (l, i) => !G.used.has(i) && (gap ? !!gapWord(l.text || "") : i > 0 && !!lines[i - 1].text?.trim() && (l.text || "").trim().length > 2);
  const fits = (l, i) => l.t > pos + 7000 && l.t < pos + ahead && usable(l, i);
  const i = lines.findIndex(fits), pick = lines[i];
  const retry = (ms = 4000) => {
    // kein Liedtext oder keine passende Zeile: zum nächsten Abschnitt oder Song
    if (tries > 8) {
      notify(t("gNeedLyrics"), true);
      return G.r > 1 ? finish() : stop();
    }
    show({ st: "wait", r: G.r, of: rounds() });
    after(ms, () => askLine(tries + 1));
  };
  if (!pick) {
    const far = lines.find((l, k) => l.t >= pos + ahead && usable(l, k));
    // die nächste brauchbare Zeile liegt weit weg: hinspulen statt die Runde lang zu warten
    if (far) {
      PLR.seek(far.t - 10000);
      return retry(1200);
    }
    // dieser Song ist aufgebraucht oder hat keinen Text
    if (tries === 1 || tries === 4) PLR.next();
    return retry(3000);
  }
  let answer, wrong, line;
  if (gap) {
    const word = gapWord(pick.text);
    answer = word.toLocaleLowerCase();
    wrong = [...new Set(lines.flatMap((l) => l.text?.match(WORD) || []).map((w) => w.toLocaleLowerCase()))].filter((w) => w !== answer && w.length <= 18);
    wrong = shuffle(wrong).sort((a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length));
    line = pick.text.replace(word, "_____");
  } else {
    answer = pick.text.trim().slice(0, 70);
    wrong = shuffle([...new Set(lines.map((l) => (l.text || "").trim().slice(0, 70)))].filter((x) => x.length > 2 && x !== answer));
    line = lines[i - 1].text.trim();
  }
  if (wrong.length < 3) return retry();
  G.used.add(i);
  const o = shuffle([answer, ...wrong.slice(0, 3)]);
  G.right = o.indexOf(answer);
  G.lines = lines;
  hide("gap");
  ask({ o, line }, pick.t - pos, () => {
    const d = award();
    hide("");
    show({ st: "rev", r: G.r, of: rounds(), o, d, right: G.right, line: pick.text, ...sips() });
    after(breakMs(), lineRound);
  });
}

/* ---- Echt oder Fake? */
function tfRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  tfAsk(0);
}
function tfAsk(tries) {
  const lines = ctx.lines() || [];
  freshLines(lines);
  const words = [...new Set(lines.flatMap((l) => l.text?.match(WORD) || []).map((w) => w.toLocaleLowerCase()))].filter((w) => w.length <= 18);
  const cand = lines.map((l, i) => i).filter((i) => !G.used.has(i) && gapWord(lines[i].text || "") && lines[i].text.trim().split(/\s+/).length >= 4);
  if (!cand.length || words.length < 6) {
    if (tries > 4) {
      notify(t("gNeedLyrics"), true);
      return G.r > 1 ? finish() : stop();
    }
    if (tries === 1) PLR.next();
    show({ st: "wait", r: G.r, of: rounds() });
    return after(3000, () => tfAsk(tries + 1));
  }
  const i = cand[Math.floor(Math.random() * cand.length)], real = lines[i].text.trim();
  G.used.add(i);
  const word = gapWord(real), lower = word.toLocaleLowerCase();
  const swap = shuffle(words.filter((w) => w !== lower && !real.toLocaleLowerCase().includes(w) && Math.abs(w.length - word.length) <= 3))[0];
  const fake = !!swap && Math.random() < 0.5;
  const shown = fake ? real.replace(word, word[0] === word[0].toLocaleUpperCase() ? swap[0].toLocaleUpperCase() + swap.slice(1) : swap) : real;
  const o = [t("gTrue"), t("gFalse")];
  G.right = fake ? 1 : 0;
  G.lines = lines;
  hide("gap");
  ask({ o, line: shown }, Math.min(askMs(), 15000), () => {
    const d = award();
    hide("");
    // die Auflösung kommt aus dem Song selbst: er springt zu genau dieser Zeile
    PLR.seek(Math.max(lines[i].t - 400, 2));
    PLR.play();
    show({ st: "rev", r: G.r, of: rounds(), o, d, right: G.right, line: real, ...sips() });
    after(breakMs(), tfRound);
  });
}

/* ---- Tipp-Rennen */
function tapsGo() {
  const end = Date.now() + 15000, tick = () => show({ st: "go", end, dur: 15000 });
  tick();
  G.tick = setInterval(tick, 1000);
  after(16500, finish);
}

/* ---- Ich hab noch nie: wer es schon getan hat, trinkt (und bekommt dafür die Punkte) */
function neverRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  let i = 1 + Math.floor(Math.random() * 16);
  while (G.used.has(i) && G.used.size < 16) i = (i % 16) + 1;
  G.used.add(i);
  const o = [t("gHave"), t("gNeverDid")], q = t("gN" + i);
  G.right = -1;
  ask({ o, q }, askMs(), () => {
    const d = award(), who = all().filter((p) => p.ans?.v === 0);
    who.forEach((p) => (p.p += 1));
    show({ st: "rev", r: G.r, of: rounds(), o, d, right: 0, q, drink: 1, sip: who.slice(0, 8).map(nameOf), sipIds: who.slice(0, 40).map((p) => short(p.id)) });
    after(breakMs(), neverRound);
  });
}

/* ---- Wort-Alarm: ein häufiges Wort aus dem laufenden Song, jedes Mal ein Schluck */
const FILLER = new Set(["that", "your", "with", "this", "have", "when", "what", "just", "like", "from", "they", "will", "there", "about", "yeah", "gonna", "wanna", "dass", "wenn", "aber", "nicht", "eine", "einen", "mich", "dich", "auch", "noch", "sind"]);
function alarmGo(tries) {
  const lines = ctx.lines() || [], pos = ctx.pos(), count = new Map();
  const wordsOf = (l) => new Set((l.text || "").match(WORD)?.map((w) => w.toLocaleLowerCase()) || []);
  for (const l of lines) if (l.t > pos) for (const w of wordsOf(l)) count.set(w, (count.get(w) || 0) + 1);
  const best = [...count].filter(([w, n]) => n >= 2 && !FILLER.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!best.length) {
    if (tries > 4) {
      notify(t("gNeedLyrics"), true);
      return stop();
    }
    if (tries === 1) PLR.next();
    show({ st: "wait" });
    return after(3000, () => alarmGo(tries + 1));
  }
  const word = best[Math.floor(Math.random() * best.length)][0];
  let hits = 0, last = -1;
  const end = () => {
    clearTimers();
    show({ st: "res", word, hits });
    // ein neuer Song, ein neues Wort, bis die Runden voll sind
    after(6000, () => {
      if (++G.r > rounds()) return stop();
      alarmGo(0);
    });
  };
  show({ st: "go", word, hits });
  G.lastFn = end;
  const lastT = lines[lines.length - 1].t;
  G.tick = setInterval(() => {
    // neuer Song: der Alarm gilt nur für diesen einen
    if (ctx.lines() !== lines) return end();
    const p = ctx.pos();
    let i = -1;
    for (let k = 0; k < lines.length && lines[k].t <= p; k++) i = k;
    if (i !== last) {
      last = i;
      if (i >= 0 && wordsOf(lines[i]).has(word)) {
        hits++;
        show({ st: "hit", word, hits });
        ctx.flashStorm?.();
        later(2200, () => G.view?.st === "hit" && show({ st: "go", word, hits }));
      }
    }
    if (p > lastT + 8000) end();
  }, 200);
}

/* ---- Musik-Stopp und Schnellster Finger: faire Zeiten trotz Laufzeit über den Relay */
// Der PC wechselt („Stopp“, „Los“), aber die Handys erfahren es erst mit dem nächsten Live-Bild (bis 125 ms) plus
// Laufzeit über den Relay (meist 50–300 ms, im Mobilfunk bis etwa 500 ms); der Tipp braucht denselben Weg zurück.
// Wer auf die Stille oder das Horn im Raum reagiert, tippt also oft, während sein Handy noch das alte Bild zeigt.
// TAP_GRACE: so lange nach dem Wechsel gilt ein solcher Tipp als gültig (125 + ~300 hin + ~300 zurück, mit etwas
// Luft: 800 ms). Länger nicht – sonst lohnte sich blindes Tippen kurz vor dem Wechsel (die Musik läuft 8–20 s, das
// Signal kommt nach 2,5–8,5 s; ein 800-ms-Fenster trifft man blind nur selten, und daneben heißt raus).
// TAP_MIN: schneller reagiert kein Mensch. TAP_LAT: so viel Laufzeit (hin, zurück, samt der Wiederholungen des
// Handys nach 0,45 und 0,9 s) darf die gemeldete Zeit höchstens unter der am PC gemessenen liegen.
const TAP_GRACE = 800, TAP_MIN = 80, TAP_LAT = 1500;
// Reaktionszeit, wie das Handy sie meldet, in den Grenzen dessen, was nach der Uhr am PC möglich ist: nie länger
// als seit dem Wechsel vergangen ist, höchstens TAP_LAT kürzer, nie unter TAP_MIN. Fehlt sie, zählt die Zeit am PC.
function tapMs(ms, since) {
  const hi = Math.max(TAP_MIN, Math.min(5000, since)), lo = Math.max(TAP_MIN, hi - TAP_LAT), v = Number(ms);
  return Math.round(Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : hi)));
}
function stopPlay() {
  G.r++;
  const left = alive();
  if (left.length <= 1 || G.r > 12) {
    PLR.play();
    left.forEach((p) => (p.p += 100));
    return finish();
  }
  for (const p of left) p.ans = null;
  PLR.play();
  show({ st: "play", r: G.r, left: left.length });
  after(8000 + Math.random() * 12000, () => {
    PLR.pause();
    G.swAt = Date.now();
    show({ st: "stop", r: G.r, left: left.length, end: Date.now() + 4000 });
    after(4000, () => {
      // wer nicht getippt hat, fliegt raus; haben alle getippt, der Langsamste
      const now = alive(), none = now.filter((p) => !p.ans);
      if (none.length < now.length) none.forEach((p) => (p.out = true));
      if (!none.length) now.sort((a, b) => b.ans.ms - a.ans.ms)[0].out = true;
      show({ st: "res", r: G.r, left: alive().length, gone: all().filter((p) => p.out).map(nameOf).slice(-4) });
      after(3000, stopPlay);
    });
  });
}

/* ---- Schnellster Finger */
const FAST_PTS = [100, 70, 50, 30];
function fastRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  for (const p of all()) {
    p.ans = null;
    p.early = false;
  }
  show({ st: "ready", r: G.r, of: rounds() });
  after(2500 + Math.random() * 6000, () => {
    // das Signal fällt auf den nächsten Schlag des Songs
    const beats = audio.data?.beats, p = ctx.pos() / 1000, nb = beats?.find((b) => b.t > p + 0.02);
    const fire = () => {
      G.swAt = Date.now();
      show({ st: "go", r: G.r, of: rounds(), at: Date.now(), end: Date.now() + 3500 });
      after(3500, () => {
        const list = all().filter((x) => x.ans && !x.early).sort((a, b) => a.ans.ms - b.ans.ms);
        list.forEach((x, i) => (x.p += FAST_PTS[i] ?? 10));
        show({ st: "res", r: G.r, of: rounds(), win: list.slice(0, 3).map((x) => ({ n: nameOf(x), ms: x.ans.ms, c: colOf(x) })) });
        after(Math.min(5000, breakMs()), fastRound);
      });
    };
    if (nb && nb.t - p < 1.5) after((nb.t - p) * 1000, fire);
    else fire();
  });
}

/* ---- Tanz-Battle */
function battleGo() {
  // Teams abwechselnd füllen, damit sie gleich groß sind
  shuffle(all()).forEach((p, i) => (p.team = i % 2));
  G.score = [0, 0];
  G.end = Date.now() + durMs();
  const tick = () => {
    // je Team der Durchschnitt: ein größeres Team hat keinen Vorteil
    const size = [0, 0], sum = [0, 0];
    for (const p of all()) {
      size[p.team]++;
      sum[p.team] += p.e;
    }
    G.score = [0, 1].map((k) => (size[k] ? sum[k] / size[k] : 0));
    const teams = {};
    for (const p of all()) teams[short(p.id)] = p.team;
    show({ st: "go", a: Math.round(G.score[0]), b: Math.round(G.score[1]), end: G.end, dur: durMs(), teams });
  };
  tick();
  G.tick = setInterval(tick, 500);
  after(durMs(), () => {
    clearTimers();
    const win = G.score[0] === G.score[1] ? -1 : G.score[0] > G.score[1] ? 0 : 1;
    for (const p of all()) if (p.team === win || win < 0) p.p += 100;
    if (win >= 0) ctx.confetti?.();
    show({ st: "res", a: Math.round(G.score[0]), b: Math.round(G.score[1]), win });
    after(5000, finish);
  });
}

/* ---- Beat-Treffer: das Handy misst, wie gut die Abstände seiner Tipps zum Tempo passen, und meldet seinen Stand */
function beatGo() {
  PLR.play();
  const end = Date.now() + durMs();
  const tick = () => show({ st: "go", end, dur: durMs(), bpm: Math.round(ctx.bpm?.() || 120) });
  tick();
  G.tick = setInterval(tick, 1000);
  // kurz nachlaufen lassen: die letzten Stände sind noch unterwegs
  after(durMs() + 1500, finish);
}

/* ---- Heiße Kartoffel */
function bombRound() {
  const left = alive();
  if (left.length <= 1) {
    left.forEach((p) => (p.p += 100));
    return finish();
  }
  G.r++;
  G.holder = left[Math.floor(Math.random() * left.length)];
  bombShow();
  const span = 12000 + Math.random() * 20000, t0 = Date.now();
  // die Lunte tickt immer schneller, wann es knallt, weiß trotzdem niemand genau
  G.fuse = true;
  const burn = () => {
    if (!G?.fuse) return;
    sfx.fuse();
    later(Math.max(130, 620 * (1 - (Date.now() - t0) / span)), burn);
  };
  burn();
  after(span, () => {
    G.fuse = false;
    const gone = G.holder;
    gone.out = true;
    alive().forEach((p) => (p.p += 20));
    ctx.flashStorm?.();
    show({ st: "res", r: G.r, boom: nameOf(gone), left: alive().length });
    after(3500, bombRound);
  });
}
function bombShow() {
  G.seq = (G.seq || 0) + 1;
  show({ st: "go", r: G.r, h: short(G.holder.id), hn: nameOf(G.holder), x: G.seq, left: alive().length });
}

/* ---- Wer würde am ehesten …? */
function likelyRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  const names = shuffle(all()).slice(0, 6);
  if (names.length < 2) return finish();
  let i = 1 + Math.floor(Math.random() * 20);
  while (G.used.has(i) && G.used.size < 20) i = (i % 20) + 1;
  G.used.add(i);
  const o = names.map(nameOf), q = t("gL" + i), sipGame = G.k === "dlikely";
  G.right = -1;
  ask({ o, q }, askMs(), () => {
    const d = award(), most = Math.max(...d);
    const right = most > 0 ? d.indexOf(most) : -1;
    // wer mit der Mehrheit gestimmt hat, bekommt die Punkte
    for (const p of all()) if (p.ans && right >= 0 && d[p.ans.v] === most) p.p += 50;
    // Schluck-Ausgabe: wer die meisten Stimmen hat, trinkt (bei Gleichstand alle davon)
    const drinkers = sipGame && most > 0 ? names.filter((_, k) => d[k] === most) : [];
    const extra = sipGame ? { drink: 1, sip: drinkers.map(nameOf), sipIds: drinkers.map((p) => short(p.id)) } : sips();
    if (right >= 0) ctx.handsUp?.();
    show({ st: "rev", r: G.r, of: rounds(), o, d, right, q, ...extra });
    after(breakMs(), likelyRound);
  });
}

/* ---- Sing weiter: mitten im Song wird es still, der Raum singt allein weiter */
function singRound() {
  G.r++;
  if (G.r > rounds()) return stop();
  singGo(0);
}
function singGo(tries) {
  const lines = ctx.lines() || [], pos = ctx.pos();
  freshLines(lines);
  const hasText = (l) => l && (l.text || "").trim().length > 3 && l.text !== "♪";
  // drei gesungene Zeilen hintereinander, die zusammen lang genug sind; der Refrain (wiederholte Zeilen) zuerst
  const seen = new Map();
  for (const l of lines) seen.set(l.text, (seen.get(l.text) || 0) + 1);
  const fits = (i) => !G.used.has(i) && lines[i].t > 5000 && hasText(lines[i]) && hasText(lines[i + 1]) && hasText(lines[i + 2]) && lines[i + 3] && lines[i + 3].t - lines[i].t > 5000 && lines[i + 3].t - lines[i].t < 16000;
  const idx = lines.map((_, i) => i).filter(fits);
  const at = idx.find((i) => seen.get(lines[i].text) > 1 && lines[i].t > pos) ?? idx.find((i) => lines[i].t > pos) ?? idx[0];
  if (at == null) {
    if (tries > 4) {
      notify(t("gNeedLyrics"), true);
      return stop();
    }
    if (tries === 1) PLR.next();
    show({ st: "wait", r: G.r, of: rounds() });
    return after(3000, () => singGo(tries + 1));
  }
  for (let k = at; k < at + 3; k++) G.used.add(k);
  const start = lines[at].t, stopAt = lines[at + 3].t;
  // kurz vor der Stelle einsteigen, damit alle drin sind
  if (start - pos > 16000 || start < pos + 3000) PLR.seek(Math.max(start - 9000, 2));
  show({ st: "ready", r: G.r, of: rounds(), line: lines[at].text });
  G.lines = lines;
  G.tick = setInterval(() => {
    if (ctx.lines() !== lines) {
      clearTimers();
      muteOff();
      G.r--;
      return singRound();
    }
    const p = ctx.pos();
    if (G.view.st === "ready" && p >= start - 60) muteOn();
    if (p < start - 60 || p >= stopAt) {
      if (p >= stopAt && G.view.st === "go") {
        clearTimers();
        muteOff();
        ctx.confetti?.();
        show({ st: "res", r: G.r, of: rounds() });
        after(breakMs(), singRound);
      }
      return;
    }
    let i = at;
    while (i + 1 < at + 3 && lines[i + 1].t <= p) i++;
    if (G.view.st !== "go" || G.view.line !== lines[i].text) show({ st: "go", r: G.r, of: rounds(), line: lines[i].text, lyn: i + 1 < at + 3 ? lines[i + 1].text : "" });
  }, 120);
  // Sicherheitsnetz: wird der Song angehalten, nicht ewig stumm bleiben
  later(stopAt - start + 30000, () => {
    clearTimers();
    muteOff();
    after(500, singRound);
  });
}

/* ---- Karaoke: einer singt die Stelle, sein Handy hört zu und wertet */
// Der Ton bleibt auf dem Handy, hierher kommen nur vier Zahlen (gesamt, Timing, Töne, Dabei). Die Musik läuft normal weiter.
// so lange vor der Stelle steigt die Musik ein: Zeit fürs Mikro und für den Grundpegel des Raums (3 s davor)
const KAR_LEAD = 12000;
// wer dran ist: wer am seltensten gesungen hat, in der Reihenfolge des Beitritts; die Tastatur kann nicht singen
function karNext() {
  const list = all().filter((p) => p.id !== KEY_ID);
  return list.reduce((a, p) => ((p.sung || 0) < (a.sung || 0) ? p : a), list[0]) || null;
}
// retry: dieselbe Runde noch einmal (anderer Song); att sagt dem Handy, dass seine Messung nicht mehr gilt
function karRound(retry) {
  G.r++;
  if (G.r > rounds()) return finish();
  G.att = retry ? (G.att || 0) + 1 : 0;
  G.singer = karNext();
  if (!G.singer) {
    notify(t("gNeedPlayers"), true);
    return stop();
  }
  karFind(0, 0);
}
// Tonhöhen und Lautheit der Analyse, wenn sie zum laufenden Song gehören (eine Schätzung hat keine echten)
const karSegs = () => (audio.uri === nowUri() && audio.data && !audio.data.synthetic ? audio.data.segs : null);
// eine Stelle mit zeitgenauem Liedtext suchen; ohne: einmal warten (lädt vielleicht noch), dann bis zu drei Songs weiter
function karFind(tries, skips) {
  const lines = ctx.lines(), pos = ctx.pos();
  if (lines) freshLines(lines);
  const len = Math.min(45, Math.max(12, Number(cfg.gameKarLen) || 30)) * 1000;
  const part = lines ? pickPart(lines, { pos, min: len, max: len + 15000, used: G.used, lead: KAR_LEAD }) : null;
  if (!part) {
    if (skips >= 3) {
      notify(t("gKarNoLyrics"), true);
      return G.r > 1 ? finish() : stop();
    }
    show({ st: "wait", r: G.r, of: rounds(), sn: nameOf(G.singer), si: short(G.singer.id) });
    if (!tries && !lines) return after(2500, () => karFind(1, skips));
    PLR.next();
    return after(3500, () => karFind(1, skips + 1));
  }
  for (let k = part.i0; k <= part.i1; k++) G.used.add(k);
  G.part = { ...part, lines, data: partData(lines, part, karSegs()) };
  G.mic = 0;
  G.score = null;
  G.lines = lines;
  // kurz vor der Stelle einsteigen; läuft der Song schon passend davor, nicht springen. „Bereit“ erst, wenn der
  // Sprung angekommen ist: sonst bekäme das Handy eine falsche Startzeit für seine Messung
  const ahead = part.start - pos;
  G.kSeek = ahead > KAR_LEAD + 6000 || ahead < KAR_LEAD - 2000 ? { to: Math.max(part.start - KAR_LEAD, 2), at: Date.now(), n: 1 } : null;
  if (G.kSeek) {
    PLR.seek(G.kSeek.to);
    show({ st: "wait", r: G.r, of: rounds(), att: G.att, sn: nameOf(G.singer), si: short(G.singer.id) });
  } else karShow("ready");
  G.lastFn = karSkip;
  G.tick = setInterval(karTick, 100);
  // Sicherheitsnetz: wird der Song angehalten, nicht ewig auf die Stelle warten
  later(KAR_LEAD + part.end - part.start + 30000, () => G.view?.st !== "res" && G.view?.st !== "calc" && karSkip());
}
// PC-Zeit, zu der die Stelle beginnt: daran richtet das Handy seine Messung aus
const karAt = () => Math.round(Date.now() + (G.part.start - ctx.pos()));
function karShow(st, extra) {
  const P = G.part, v = { st, r: G.r, of: rounds(), att: G.att, sn: nameOf(G.singer), si: short(G.singer.id), mic: G.mic, at: karAt(), ...extra };
  // die Daten der Stelle nur vor dem Einsatz: das Handy merkt sie sich, danach wären sie nur Ballast
  if (st === "ready") Object.assign(v, { kp: P.data, line: P.data.ln[0]?.[2] || "", sent: Date.now() });
  show(v);
}
function karTick() {
  const P = G.part, v = G.view, p = ctx.pos();
  // anderer Song (Medientaste, Ende): dieselbe Runde mit dem, der jetzt läuft
  if (ctx.lines() !== P.lines) {
    clearTimers();
    G.r--;
    return karRound(true);
  }
  const sk = G.kSeek;
  if (sk) {
    // ein Sprung direkt nach dem Songwechsel kann untergehen: bis zu viermal, dann mit der Stelle, wo es ist
    if (Math.abs(p - sk.to) < 1500 || sk.n >= 4) {
      G.kSeek = null;
      return karShow("ready");
    }
    if (Date.now() - sk.at > 800) {
      sk.n++;
      sk.at = Date.now();
      PLR.seek(sk.to);
    }
    return;
  }
  const at = karAt(), drift = Math.abs(at - (v.at || 0));
  if (v.st === "ready") {
    // die Analyse kam erst nach der Wahl der Stelle: Tonhöhen nachreichen
    if (!P.data.ch && karSegs()?.length) P.data = partData(P.lines, P, karSegs());
    if (p >= P.start - 40) return karShow("go", karLine(p));
    // „bereit“ mit den Daten der Stelle regelmäßig wiederholen: geht die eine Nachricht unterwegs verloren, hätte
    // das Handy sonst nichts, womit es den Gesang bewerten kann
    if (drift > 80 || !v.kp?.ch !== !P.data.ch || Date.now() - (v.sent || 0) > 1500) karShow("ready");
    return;
  }
  if (v.st !== "go") return;
  if (p >= P.end) return karCalc();
  const now = karLine(p);
  if (now.line !== v.line || drift > 150) karShow("go", now);
}
// die Zeile, die gerade dran ist, und die nächste
function karLine(p) {
  const ln = G.part.data.ln, rel = p - G.part.start;
  let i = 0;
  while (i + 1 < ln.length && ln[i + 1][0] <= rel) i++;
  return { line: ln[i]?.[2] || "", lyn: ln[i + 1]?.[2] || "", end: Date.now() + (G.part.end - p), dur: G.part.end - G.part.start };
}
// die Stelle ist vorbei: kurz auf die Zahlen vom Handy warten (das Mikro ist dort schon aus)
function karCalc() {
  clearTimers();
  G.singer.sung = (G.singer.sung || 0) + 1;
  if (G.score) return karRes();
  karShow("calc");
  after(G.mic === 1 ? 8000 : 2500, karRes);
}
// Runde überspringen (Spielleitung): ohne Wertung weiter
function karSkip() {
  clearTimers();
  if (G.view?.st === "ready" || G.view?.st === "go" || G.view?.st === "wait") G.singer.sung = (G.singer.sung || 0) + 1;
  karRes();
}
function karRes() {
  clearTimers();
  const sc = G.score;
  if (sc) G.singer.p += sc.s;
  // „ks“: „sc“ ist schon der Punktestand aller (publish)
  karShow("res", { ks: sc, end: 0 });
  if (sc?.s >= 60) ctx.confetti?.();
  after(breakMs() + 3000, karRound);
}
// die vier Zahlen vom Handy des Singenden: nur Zahlen, nur von ihm, nur für diese Runde
function karScore(p, m) {
  const v = G.view;
  if (p !== G.singer || m.r !== v.r || G.score || (v.st !== "go" && v.st !== "calc")) return;
  const a = Array.isArray(m.v) ? m.v.slice(0, 4).map(Number) : [];
  if (a.length !== 4 || !a.every(Number.isFinite)) return;
  const pc = (x) => Math.max(0, Math.min(100, Math.round(x)));
  G.score = { s: pc(a[0]), t: pc(a[1]), p: a[2] < 0 ? -1 : pc(a[2]), d: pc(a[3]) };
  if (v.st === "calc") karRes();
}

/* ---- Glücksrad */
function wheelFields() {
  if (G.k === "dwheel") return DRINK_FIELDS.map((k) => ({ k: "", text: t(k) }));
  const on = WHEEL_FIELDS.filter((k) => (cfg.gameWheel || WHEEL_FIELDS).includes(k)).map((k) => ({ k, text: t(k) }));
  const own = String(cfg.gameWheelOwn || "").split(",").map((x) => clean(x, 26)).filter(Boolean).slice(0, 8).map((text) => ({ k: "", text }));
  const list = [...on, ...own];
  return list.length >= 2 ? list : WHEEL_FIELDS.map((k) => ({ k, text: t(k) }));
}
function wheelIdle() {
  G.fields = wheelFields();
  show({ st: "idle" });
  ctx.changed?.();
}
function spin() {
  if (!G || !WHEELS.has(G.k) || G.view?.st === "spin") return;
  const n = G.fields.length, i = Math.floor(Math.random() * n), turns = (G.turns || 0) + 5;
  G.turns = turns;
  G.angle = turns * 360 - (i + 0.5) * (360 / n);
  show({ st: "spin" });
  after(5200, () => {
    if (G.k === "dwheel") ctx.flashStorm?.();
    else wheelEffect(G.fields[i].k);
    show({ st: "res", text: G.fields[i].text });
  });
}
function wheelEffect(k) {
  if (k === "wh1") ctx.confetti?.();
  else if (k === "wh2") ctx.handsUp?.();
  else if (k === "wh3") PLR.next();
  else if (k === "wh4") ctx.venue?.();
  else if (k === "wh5") ctx.flashStorm?.();
  else if (k === "wh6") {
    const w = live.wishes().find((x) => x.st === "open");
    if (w) live.accept(w.i);
    else PLR.next();
  }
}

/* ---- Zwei Ausschnitte je Runde: Älter oder jünger? · Song-Duell */
const pairClip = () => Math.min(clipMs() || 10000, 10000);
const pairAsk = () => Math.max(askMs(), 2 * pairClip() + 6000);
const label = (s) => `${s.artist} – ${s.title}`;
const queueSong = (s) => within(S.addToQueue([{ uri: s.uri }]), 3000).catch(() => {});
// Songs für die Paare: die gewählte Quelle, sonst die Warteschlange; ohne den laufenden und schon gespielte
async function pairPool() {
  const g = G;
  if (g.src === undefined) {
    const list = await loadSource().catch(() => null);
    if (G !== g) return [];
    g.src = list;
  }
  const seen = new Set();
  return (g.src || queueSongs(S.Queue?.nextTracks)).filter((x) => x.uri !== nowUri() && !g.played.has(x.uri) && !seen.has(x.uri) && seen.add(x.uri));
}
// A stumm an die markante Stelle und ein Stück hören, dann B genauso, danach Stille bis zur Auflösung.
// onA/onB bekommen den Song, der WIRKLICH läuft (null: Spotify hat nicht gewechselt).
function playPair(pair, onA, onB) {
  const g = G, r = G.r, half = pairClip(), on = () => G === g && G.r === r;
  G.heard = 0;
  // der Titelverteidiger läuft oft noch: kein Wechsel, sonst wartete der Sprung vergeblich auf einen neuen Song
  const stay = pair[0].uri === nowUri();
  (stay ? Promise.resolve() : queueSong(pair[0])).then(() => {
    if (!on()) return;
    jumpNext(false, (a) => {
      if (!on()) return;
      G.heard = 1;
      onA(a ? songOf(a) : null);
      later(half, () => queueSong(pair[1]).then(() => {
        if (!on() || G.view?.st !== "ask") return;
        jumpNext(false, (b) => {
          if (!on() || G.view?.st !== "ask") return;
          onB(b ? songOf(b) : null);
          later(half, () => {
            G.heard = 2;
            PLR.pause();
            G.paused = true;
            render();
            // alle haben schon getippt: nicht auf die Uhr warten
            if (alive().length && alive().every((x) => x.ans)) {
              clearTimers();
              G.onAsked?.();
            }
          });
        });
      }));
    }, stay);
  });
}
// läuft statt des geplanten ein anderer Song (Shuffle, Autoplay): die Kachel zeigt den echten, die Runde fängt neu an
function pairSwap(s, i, real) {
  if (!real?.uri || real.uri === s[i].uri) return false;
  s[i] = real;
  G.played.add(real.uri);
  loadYears([real]).catch(() => {});
  return true;
}
function pairRefresh(s) {
  for (const p of all()) p.ans = null;
  G.att = (G.att || 0) + 1;
  show({ ...G.view, o: s.map(label), att: G.att });
}

/* ---- Älter oder jünger?: welcher der beiden Songs ist zuerst erschienen */
// Paar mit verschiedenen Erscheinungsjahren; die Schwierigkeit bestimmt, wie weit sie auseinanderliegen
async function olderPair() {
  const list = await pairPool();
  try {
    await loadYears(list);
  } catch {}
  const known = shuffle(list.filter((x) => years.get(x.uri)));
  const lv = cfg.gameLevel, fit = (d) => (lv === "easy" ? d >= 10 : lv === "hard" ? d <= 6 : true);
  for (const a of known) {
    const ok = known.filter((b) => b !== a && years.get(b.uri) !== years.get(a.uri));
    const b = ok.find((x) => fit(Math.abs(years.get(x.uri) - years.get(a.uri)))) || ok[0];
    if (b) return [a, b];
  }
  return null;
}
function olderRound() {
  G.r++;
  if (G.r > rounds()) return finish();
  show({ st: "load", r: G.r, of: rounds() });
  const g = G, r = G.r;
  olderPair().then((pair) => {
    if (G !== g || G.r !== r) return;
    if (!pair) {
      notify(t("gOlderNone"), true);
      return G.r > 1 ? finish() : stop();
    }
    pair.forEach((x) => G.played.add(x.uri));
    const s = pair.slice(), q = t("gOlderAsk");
    playPair(pair, (a) => {
      pairSwap(s, 0, a);
      ask({ o: s.map(label), q }, pairAsk(), () => {
        const y = s.map((x) => years.get(x.uri) || 0);
        // gleiches Jahr oder unbekannt: keine richtige Antwort, niemand verliert etwas
        G.right = y[0] && y[1] && y[0] !== y[1] ? (y[0] < y[1] ? 0 : 1) : -1;
        const d = award();
        resume();
        show({ st: "rev", r: G.r, of: rounds(), o: s.map((x, i) => `${label(x)} · ${y[i] || "?"}`), d, right: G.right, q, ...sips() });
        after(breakMs(), olderRound);
      });
    }, (b) => pairSwap(s, 1, b) && pairRefresh(s));
  });
}

/* ---- Song-Duell: zwei Ausschnitte, der Raum stimmt ab, der Sieger trifft auf den nächsten Song */
function duelRound() {
  G.r++;
  if (G.r > rounds()) return duelEnd();
  show({ st: "load", r: G.r, of: rounds() });
  const g = G, r = G.r;
  pairPool().then((list) => {
    if (G !== g || G.r !== r) return;
    const fresh = shuffle(list.filter((x) => x.uri !== G.champ?.uri));
    const pair = G.champ ? [G.champ, fresh[0]] : fresh.slice(0, 2);
    if (!pair[0] || !pair[1]) {
      notify(t("gDuelNone"), true);
      return G.r > 1 ? duelEnd() : stop();
    }
    pair.forEach((x) => G.played.add(x.uri));
    const s = pair.slice(), q = t("gDuelAsk");
    playPair(pair, (a) => {
      pairSwap(s, 0, a);
      G.right = -1;
      ask({ o: s.map(label), q }, pairAsk(), () => {
        const d = award(), most = Math.max(...d);
        // Gleichstand: der Titelverteidiger bleibt
        const win = d[1] > d[0] ? 1 : 0;
        for (const p of all()) if (p.ans && most > 0 && d[p.ans.v] === most) p.p += 50;
        G.wins = G.champ?.uri === s[win].uri ? (G.wins || 1) + 1 : 1;
        G.champ = s[win];
        G.right = win;
        resume();
        show({ st: "rev", r: G.r, of: rounds(), o: s.map(label), d, right: win, q });
        after(breakMs(), duelRound);
      });
    }, (b) => pairSwap(s, 1, b) && pairRefresh(s));
  });
}
function duelEnd() {
  if (!G.champ) return finish();
  show({ st: "champ", t: label(G.champ), cov: G.champ.img, wins: G.wins || 1 });
  ctx.confetti?.();
  after(6000, finish);
}

/* ---- Cover-Rätsel: das Cover des Songs wird von grob verpixelt langsam scharf, die Musik bleibt dabei aus */
// Pixel je Seite über die Fragezeit: am Anfang sind Schrift und Gesichter nicht zu erkennen, ganz scharf wird es erst bei der Auflösung
const COVER_STEPS = [4, 5, 6, 8, 10, 12, 15, 19, 24, 30, 38];
// großes Cover (640 px) für die Auflösung, sonst das, was da ist
const bigCover = (item) => coverOf({ image_url: item?.metadata?.image_large_url || item?.metadata?.image_xlarge_url || item?.metadata?.image_url }) || songOf(item).img;
function coverRound(tries = 0) {
  G.r++;
  if (G.r > rounds()) return finish();
  hide("cover");
  G.hold = true;
  show({ st: "load", r: G.r, of: rounds() });
  const g = G, r = G.r;
  queueNext().then(() => {
    if (G === g && G.r === r && G.view?.st === "load") jumpNext(false, (item) => coverAsk(item, tries));
  });
}
function coverAsk(item, tries) {
  // das Bild ist der Hinweis: der Song steht schon an der richtigen Stelle, bleibt aber still bis zur Auflösung
  PLR.pause();
  G.paused = true;
  const song = item ? songOf(item) : null, src = item ? bigCover(item) : "", g = G, r = G.r;
  const retry = () => {
    if (G !== g || G.r !== r || G.view?.st !== "load") return;
    if (tries >= 2) {
      notify(t("gCoverNone"), true);
      return G.r > 1 ? finish() : stop();
    }
    G.r--;
    coverRound(tries + 1);
  };
  if (!song?.title || !song.artist || !src) return retry();
  // abwechselnd nach Titel und Künstler fragen
  const field = G.r % 2 ? "title" : "artist", answer = song[field], o = shuffle([answer, ...decoys(song, field)]);
  const img = new Image();
  G.pixImg = img;
  img.onerror = retry;
  img.onload = () => {
    if (G !== g || G.r !== r || G.view?.st !== "load") return;
    G.uri = song.uri;
    G.right = o.indexOf(answer);
    ask({ o, q: t(field === "title" ? "gCoverTitle" : "gCoverArtist") }, askMs(), () => {
      const d = award();
      G.hold = false;
      hide("");
      muteOff();
      resume();
      show({ st: "rev", r: G.r, of: rounds(), o, d, right: G.right, title: song.title, artist: song.artist, cov: src, ...sips() });
      after(breakMs(), () => coverRound());
    });
  };
  img.src = src;
  // lädt das Bild nicht: nicht ewig warten
  later(6000, () => !img.naturalWidth && retry());
}
function pixTick() {
  const c = box?.querySelector(".m-g-pix"), img = G.pixImg, v = G.view || {};
  if (!c || v.st !== "ask" || !img?.naturalWidth) return;
  const f = Math.max(0, Math.min(0.999, (Date.now() - G.askedAt) / (v.dur || askMs())));
  const n = COVER_STEPS[Math.floor(f * COVER_STEPS.length)];
  if (c.dataset.n === String(n)) return;
  c.dataset.n = String(n);
  // klein rechnen und ohne Glätten groß ziehen: harte Blöcke statt Weichzeichner, der Umrisse und Schrift durchscheinen lässt
  const s = document.createElement("canvas");
  s.width = s.height = n;
  s.getContext("2d").drawImage(img, 0, 0, n, n);
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = false;
  x.drawImage(s, 0, 0, c.width, c.height);
}

/* ---- Musik-Bingo: jedes Handy hat eine 4×4-Karte mit Songtiteln, die Songs laufen, wer zuerst eine Reihe hat, gewinnt */
const BINGO_N = 24;
// Reihen, Spalten und die beiden Diagonalen
const BINGO_LINES = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]];
// Karte eines Gastes: 16 Felder aus dem Stapel, fest aus Spiel und Kennung gerechnet. Das Handy rechnet genauso,
// so muss keine Karte verschickt werden, und eine Behauptung prüft der PC mit seiner eigenen Rechnung.
function bingoCard(seed, n) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.slice(0, 16);
}
async function bingoCheck() {
  const g = G;
  show({ st: "load" });
  let list = null;
  try {
    list = await loadSource();
  } catch {}
  if (G !== g) return;
  const seen = new Set();
  list = (list || queueSongs(S.Queue?.nextTracks)).filter((x) => x.title && !seen.has(x.uri) && seen.add(x.uri));
  if (list.length < BINGO_N) {
    notify(t("gBingoFew").replace("{n}", list.length), true);
    return stop();
  }
  G.deck = shuffle(list).slice(0, BINGO_N);
  show({ st: "join", end: Date.now() + joinMs() });
  after(joinMs(), beginNow);
  ctx.changed?.();
}
function bingoGo() {
  G.bp = [];
  G.order = shuffle(G.deck.map((_, i) => i));
  bingoTurn();
}
// der nächste Song vom Stapel; Stummschalten braucht es hier nicht, der Titel ist ja kein Geheimnis
function bingoTurn() {
  const i = G.order[G.bp.length];
  if (i == null) return finish();
  G.bp.push(i);
  queueSong(G.deck[i]).then(() => {
    if (G?.k !== "bingo" || G.view?.st !== "go") return;
    PLR.next();
    PLR.play();
  });
  show({ st: "go", deck: G.deck.map((x) => clean(x.title, 32)), bp: G.bp.slice(), end: Date.now() + durMs() });
  after(durMs(), bingoTurn);
}
function bingoClaim(p, v) {
  const line = BINGO_LINES[Number(v)];
  if (!line || !G.deck) return;
  const card = bingoCard(G.id + short(p.id), G.deck.length), played = new Set(G.bp);
  // nur was wirklich gelaufen ist, zählt; wer zuerst eine echte Reihe meldet, gewinnt
  if (!line.every((c) => played.has(card[c]))) return void sfx.buzz();
  p.p += 100;
  clearTimers();
  show({ st: "res", win: nameOf(p), wc: colOf(p), ln: line.map((c) => G.deck[card[c]].title).join(" · ") });
  ctx.confetti?.();
  after(6000, finish);
}

/* ---- Antworten der Handys */
const MAX_PLAYERS = 80;
window.addEventListener("mirage:game", (e) => {
  if (!G) return;
  const m = e.detail, v = G.view;
  if (!m?.id || !v) return;
  // Obergrenze: Kennungen vergibt das Handy selbst – ohne sie ließe sich die Liste beliebig füllen
  if (!G.players.has(m.id) && G.players.size >= MAX_PLAYERS) return;
  const fresh = !G.players.has(m.id), p = player(m.id, m.n, m.c);
  if (fresh && v.st === "join") sfx.pop();
  if (fresh && v.st !== "join") {
    // spät dazugekommen: bei Ausscheide-Spielen nur zuschauen, beim Battle ins kleinere Team
    if (OUT_GAMES.has(G.k)) p.out = true;
    if (G.k === "battle") p.team = all().filter((x) => x.team === 0).length > all().length / 2 ? 1 : 0;
    if (G.teams) joinTeam(p);
  }
  if (m.a === "join") {
    publish();
    return render();
  }
  // Fragen: eine Antwort je Runde (das Handy schickt sie zur Sicherheit mehrmals)
  if (ASK_GAMES.has(G.k) && m.a === "ans" && v.st === "ask" && m.r === v.r && !p.ans) {
    const val = Number(m.v);
    if (val >= 0 && val < v.o.length) {
      p.ans = { v: val, at: Date.now() };
      sfx.pop();
    }
    publish();
    render();
    // alle haben geantwortet: nicht warten (Lücken und Zeilen lösen sich erst beim Singen auf)
    if (EARLY_END.has(G.k) && alive().every((x) => x.ans) && (!PAIR_GAMES.has(G.k) || G.heard >= 2)) {
      clearTimers();
      G.onAsked?.();
    }
    return;
  }
  if (G.k === "stop") {
    if (m.a !== "tap" || m.r !== v.r || p.out) return;
    // zu früh getippt (Musik läuft am PC noch): raus – und gleich melden, das Handy zeigt, was der PC sagt
    if (v.st === "play") {
      sfx.buzz();
      p.out = true;
      publish();
    } else if (v.st === "stop" && !p.ans) {
      // „v: 0“: das Handy zeigte beim Tippen noch „Musik läuft“. Kurz nach dem Anhalten ist das kein Frühstart,
      // sondern ein Bild, das noch unterwegs war: es zählt die Zeit seit dem Anhalten am PC.
      const since = Date.now() - G.swAt;
      p.ans = { ms: m.v === 0 && since <= TAP_GRACE ? Math.max(TAP_MIN, since) : tapMs(m.ms, since) };
    }
    return;
  }
  if (G.k === "fast" && m.r === v.r) {
    const since = Date.now() - G.swAt;
    if (m.a === "early" && !p.ans && !p.early) {
      // „early“: das Handy zeigte beim Tippen noch „bereit“. Ist das Signal am PC gerade erst gefallen, war nur
      // das Bild noch unterwegs: ein gültiger Tipp. Sonst (noch kein Signal, oder längst vorbei) wie bisher zu früh.
      if (v.st === "go" && since <= TAP_GRACE) p.ans = { ms: Math.max(TAP_MIN, since) };
      else if (v.st === "ready" || v.st === "go") {
        p.early = true;
        publish();
      }
    } else if (m.a === "tap" && v.st === "go" && !p.ans && !p.early) p.ans = { ms: tapMs(m.ms, since) };
    return;
  }
  if (G.k === "bingo" && m.a === "bingo" && v.st === "go") return bingoClaim(p, m.v);
  if (G.k === "karaoke") {
    if (m.a === "ksc") return karScore(p, m);
    // Mikro an (1) oder geht nicht (0): das große Bild sagt es, gewertet wird nur mit Mikro
    if (m.a === "kmic" && p === G.singer && m.r === v.r && (v.st === "ready" || v.st === "go")) {
      G.mic = m.v === 1 ? 1 : 2;
      show({ ...v, mic: G.mic });
    }
    return;
  }
  if (G.k === "battle" && m.a === "e" && v.st === "go") p.e += Math.max(0, Math.min(40, Number(m.v) || 0));
  // diese Stände zählt das Handy: lädt es neu, darf ein kleinerer Wert den Stand nicht löschen.
  // Eine Korrektur der Spielleitung (adj) bleibt daneben stehen, sonst würde die nächste Meldung sie überschreiben.
  if ((G.k === "beat" && m.a === "sc" && v.st === "go") || (G.k === "taps" && m.a === "sc")) {
    p.raw = Math.max(p.raw || 0, Math.min(G.k === "beat" ? 9999 : 400, Number(m.v) || 0));
    p.p = Math.max(0, p.raw + (p.adj || 0));
  }
  if (G.k === "bomb" && m.a === "pass" && v.st === "go" && p === G.holder && m.v === G.seq) {
    const rest = alive().filter((x) => x !== p);
    if (rest.length) {
      sfx.whoosh();
      G.holder = rest[Math.floor(Math.random() * rest.length)];
      bombShow();
    }
  }
});

/* ---- Spielen ohne Handys: die Tastatur am PC ist ein Mitspieler */
// Zifferntasten wählen die Antwort, die Leertaste ist der Buzzer. Die Tasten gehen als ganz normaler Mitspieler ins
// Spiel (dieselben Meldungen wie von einem Handy), darum gelten alle Regeln unverändert.
const KEY_ID = "tastatur-pc";
const keySend = (o) => window.dispatchEvent(new CustomEvent("mirage:game", { detail: { id: KEY_ID, n: t("gKeyName"), c: 9, ...o } }));
const keyIn = () => !!G?.players.has(KEY_ID);
// Beat-Treffer an der Tastatur: dieselbe Wertung wie am Handy (Abstand der Tipps im Verhältnis zum Tempo)
function keyBeat() {
  const b = (G.keyBeat ||= { prev: 0, run: 0, score: 0 }), now = performance.now(), period = 60000 / (ctx.bpm?.() || 120), dt = now - b.prev, had = b.prev;
  if (dt < 110) return;
  b.prev = now;
  if (!had || dt > 3000) {
    b.run = 0;
    return keySend({ a: "sc", v: b.score });
  }
  const err = Math.min(...[0.5, 1, 2].map((m) => Math.abs(dt / (period * m) - 1)));
  const base = err < 0.1 ? 10 : err < 0.22 ? 5 : 0;
  b.run = base ? b.run + 1 : 0;
  b.score += base ? base + Math.min(5, Math.floor(b.run / 4)) : 0;
  keySend({ a: "sc", v: b.score });
}
function onKey(e) {
  if (!G || e.ctrlKey || e.altKey || e.metaKey || e.target?.matches?.("input, textarea, [contenteditable]")) return;
  const v = G.view || {}, digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), space = e.code === "Space", enter = e.code === "Enter" && v.st === "join";
  if (!digit && !space && !enter) return;
  // ein Knopf hat den Fokus: Leertaste und Enter drücken ihn, wie überall
  if (!digit && e.target?.closest?.("button")?.getClientRects().length) return;
  // im Spiel gehören diese Tasten dem Spiel: sonst wechselt die 1 die Ansicht und die Leertaste hält die Musik an
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  if (WHEELS.has(G.k)) return void (space && spin());
  if (v.st === "join") return void (enter ? beginNow() : space && keySend({ a: "join" }));
  if (digit) {
    if (ASK_GAMES.has(G.k) && v.st === "ask" && +digit[1] <= v.o.length) keySend({ a: "ans", r: v.r, v: +digit[1] - 1 });
    return;
  }
  if (G.k === "fast") {
    if (v.st === "ready") keySend({ a: "early", r: v.r });
    else if (v.st === "go") keySend({ a: "tap", r: v.r, ms: Date.now() - v.at });
  } else if (G.k === "stop") {
    if (v.st === "play") keySend({ a: "tap", r: v.r });
    else if (v.st === "stop") keySend({ a: "tap", r: v.r, ms: Date.now() - (v.end - 4000) });
  } else if (G.k === "taps") {
    if (v.st === "go") keySend({ a: "sc", v: (G.keyTaps = (G.keyTaps || 0) + 1) });
  } else if (G.k === "beat") {
    if (v.st === "go") keyBeat();
  } else if (G.k === "battle") {
    if (v.st === "go") keySend({ a: "e", v: 3 });
  } else if (G.k === "bomb") {
    if (v.st === "go" && G.holder?.id === KEY_ID) keySend({ a: "pass", v: G.seq });
  }
}
// vor den Tasten der Vollbild-Ansicht (keys.js): dieses Modul wird zuerst geladen
window.addEventListener("keydown", onKey, true);

/* ---- Spielleitung am Handy */
// Die Befehle kommen geprüft aus live.js: nur das Handy mit dem Link der Spielleitung kann sie unterschreiben.
window.addEventListener("mirage:host", (e) => {
  const m = e.detail || {};
  if (!ctx || ctx.party?.() === false) return;
  if (m.a === "open") {
    if (INFO[m.t]) start(m.t);
    return;
  }
  // „Beenden“ wirkt auch, wenn nur noch die Siegerehrung zu sehen ist
  if (m.a === "end") return void endAll();
  if (!G) return;
  if (m.a === "start") return void beginNow();
  if (m.a === "skip") return void skip();
  if (m.a === "spin") return void spin();
  if (m.a === "end") return void endAll();
  if (m.a !== "pts") return;
  const p = all().find((x) => short(x.id) === m.t);
  if (!p) return;
  const d = Math.max(-1000, Math.min(1000, Math.round(m.v) || 0));
  if (G.k === "beat" || G.k === "taps") {
    p.adj = (p.adj || 0) + d;
    p.p = Math.max(0, (p.raw || 0) + p.adj);
  } else p.p = Math.max(0, p.p + d);
  // die Siegerehrung zeigt eine feste Liste: mit dem neuen Stand neu aufbauen
  if (G.view?.st === "end") G.view.top = top();
  publish();
  boxKey = "";
  render();
});

/* ---- Anzeige auf dem großen Bild */
const div = (cls, text) => {
  const d = document.createElement("div");
  d.className = cls;
  if (text != null) d.textContent = text;
  return d;
};
// Linien-Symbol (icons.js) als Knoten; Emojis gibt es auf dem großen Bild nicht. Einmal geparst, danach geklont:
// die Ranglisten der Rennen bauen sich bei jedem Tipp neu
const IC_CACHE = new Map();
const svgIc = (svg, cls = "m-ic is-inline") => {
  let i = IC_CACHE.get(cls + svg);
  if (!i) {
    i = document.createElement("i");
    i.className = cls;
    i.innerHTML = svg;
    IC_CACHE.set(cls + svg, i);
  }
  return i.cloneNode(true);
};
// Zeile aus Symbol und Text (früher Emoji plus Text)
const icDiv = (cls, svg, text) => {
  const d = div(cls);
  d.append(svgIc(svg), String(text ?? ""));
  return d;
};
// großes Symbol in der Mitte (Laden, Applaus, Bombe)
const bigIc = (cls, svg) => {
  const d = div(cls + " m-g-bigic");
  d.innerHTML = svg;
  return d;
};
// Medaille für Platz 1–3 (Vorlesetext „Platz 1“), danach die Zahl
const medalOf = (i) => {
  if (i > 2) return String(i + 1);
  const m = svgIc(UI["medal" + (i + 1)], "m-g-mdl is-" + (i + 1));
  m.setAttribute("role", "img");
  m.setAttribute("aria-label", t("gRank").replace("{n}", i + 1));
  m.dataset.medal = String(i + 1);
  return m;
};
const secs = (end) => {
  const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s + " s";
};
function render(tickOnly) {
  if (!G) return;
  const root = ctx.root();
  if (!root) return;
  if (!box || !box.isConnected) {
    box = div("m-im-game");
    root.append(box);
    boxKey = "";
  }
  box.classList.toggle("is-compact", cfg.gameCard === "small");
  const v = G.view || {};
  // Restzeit und Balken laufen ohne Neuaufbau weiter
  const bar = box.querySelector(".m-g-bar i");
  if (bar) bar.style.width = v.end && v.dur ? Math.max(0, Math.min(100, ((v.end - Date.now()) / v.dur) * 100)) + "%" : "0";
  const c = box.querySelector(".m-g-time");
  if (c) {
    const left = v.end ? Math.ceil((v.end - Date.now()) / 1000) : 99;
    c.textContent = v.end ? secs(v.end) : "";
    // die letzten Sekunden: rot und hörbar
    const low = left <= 5 && v.st === "ask";
    c.classList.toggle("is-low", low);
    if (low && left > 0 && left !== G.tickLeft) {
      G.tickLeft = left;
      sfx.tick();
    }
  }
  if (G.k === "cover") pixTick();
  if (tickOnly) return guard();
  if (WHEELS.has(G.k) && box.querySelector(".m-g-wheel")) return drawWheel(v);
  const key = [G.k, v.st, v.r, v.q, v.h, v.word, G.k === "sing" || G.k === "karaoke" ? "" : v.line, v.att].join("|");
  if (key === boxKey) return update(v);
  boxKey = key;
  box.textContent = "";
  box.dataset.k = G.k;
  box.dataset.st = v.st || "";
  box.append(head(v));
  build(v);
  // Teams: der Stand je Team steht immer unten mit dabei
  if (G.teams && v.st !== "join") box.append(div("m-g-teams"));
  // die Tastatur spielt mit: welche Taste gerade gilt
  if (keyIn() && !WHEELS.has(G.k) && v.st !== "join" && v.st !== "end" && v.st !== "load" && v.st !== "wait") {
    box.append(div("m-g-sub m-g-keyhint", ASK_GAMES.has(G.k) ? (v.st === "ask" ? t("gKeyAsk").replace("{n}", v.o?.length || 4) : "") : t("gKeySpace")));
  }
  update(v);
  if (G.k === "cover") pixTick();
}
function head(v) {
  const h = div("m-g-head");
  h.append(div("m-g-bar"));
  h.firstChild.append(document.createElement("i"));
  // Symbol des Spiels als Linienzeichnung (icons.js) statt Emoji
  const ic = div("m-g-ic");
  ic.innerHTML = GAME[G.k] || "";
  h.append(ic, div("m-g-name", t(INFO[G.k].label)));
  if (v.r && v.of) {
    const dots = div("m-g-dots");
    for (let i = 1; i <= v.of; i++) dots.append(div(i < v.r ? "is-done" : i === v.r ? "is-now" : ""));
    h.append(dots);
  }
  h.append(div("m-g-time", v.end ? secs(v.end) : ""));
  const x = document.createElement("button");
  x.type = "button";
  x.className = "m-g-x";
  x.textContent = "×";
  x.title = x.ariaLabel = t("gEndNow");
  x.onclick = (e) => {
    e.stopPropagation();
    endAll();
  };
  h.append(x);
  return h;
}
function build(v) {
  if (v.st === "end") return buildEnd(v);
  if (WHEELS.has(G.k)) return drawWheel(v, true);
  if (v.st === "join") return buildJoin();
  if (v.st === "wait") return box.append(div("m-g-sub", t("gWaitLine")));
  if (v.st === "load") return box.append(bigIc("m-g-big m-g-pulse", UI.headphones), div("m-g-sub", t("gLoadSong")));
  if (G.k === "duel" && v.st === "champ") return buildChamp(v);
  if (G.k === "bingo") {
    if (v.st === "res") return box.append(div("m-g-big is-hot m-g-pop", t("gBingoWin").replace("{n}", v.win)), div("m-g-sub", v.ln));
    // die gespielten Songs, der neueste oben (die Liste füllt update)
    return box.append(div("m-g-sub m-g-bcount"), div("m-g-board m-g-bplayed"));
  }
  if (G.k === "karaoke") return buildKar(v);
  if (G.k === "sing") {
    if (v.st === "res") return box.append(div("m-g-big m-g-pop", t("gSingBack")));
    if (v.st === "ready") return box.append(div("m-g-big m-g-pulse", t("gSingSoon")));
    box.append(div("m-g-big is-hot m-g-pop", t("gSingNow")), div("m-g-line m-g-sline"), div("m-g-sub m-g-snext"));
    return;
  }
  if (ASK_GAMES.has(G.k)) return buildAsk(v);
  if (G.k === "taps") return box.append(div("m-g-big m-g-pulse", t("gTapsGo")), div("m-g-board"));
  if (G.k === "alarm") {
    if (v.st === "res") return box.append(div("m-g-big", t("gAlarmEnd").replace("{n}", v.hits)));
    box.append(div("m-g-sub", t("gAlarmWord")), div("m-g-big m-g-word" + (v.st === "hit" ? " is-hot m-g-pop" : ""), v.word));
    box.append(v.st === "hit" ? icDiv("m-g-big is-hot m-g-pop", GAME.dquiz, t("gAlarmHit")) : icDiv("m-g-sub", GAME.dquiz, v.hits));
    return;
  }
  if (G.k === "stop") {
    if (v.st === "play") box.append(div("m-g-big m-g-pulse", t("gStopPlay")));
    if (v.st === "stop") box.append(div("m-g-big is-hot m-g-pop", t("gStopNow")));
    if (v.st === "res" && v.gone?.length) box.append(div("m-g-sub is-gone", v.gone.join(" · ")));
    box.append(div("m-g-sub", t("gLeft").replace("{n}", v.left ?? alive().length)));
  } else if (G.k === "fast") {
    if (v.st === "ready") box.append(div("m-g-big m-g-pulse", t("gFastReady")));
    if (v.st === "go") box.append(div("m-g-big is-hot m-g-pop", t("gFastGo")));
    if (v.st === "res") {
      const b = div("m-g-board");
      (v.win || []).forEach((x, i) => b.append(row(medalOf(i), x.n, x.ms + " ms", x.c)));
      box.append(b);
    }
  } else if (G.k === "battle") {
    box.append(div("m-g-big", v.st === "res" ? (v.win < 0 ? t("gDraw") : t("gTeamWin").replace("{t}", v.win ? "B" : "A")) : t("gShake")));
    const bars = div("m-g-battle");
    bars.append(div("m-g-team", "A"), div("m-g-team is-b", "B"));
    box.append(bars);
  } else if (G.k === "beat") {
    // Takt zum Mitsehen: Ring und vier Lichter laufen auf den Schlägen des Songs
    const lights = div("m-g-lights");
    for (let i = 0; i < 4; i++) lights.append(div("m-g-light"));
    box.append(div("m-g-beat"), lights, div("m-g-big", t("gBeatGo")), div("m-g-sub m-g-bpm"), div("m-g-board"));
    beatLoop();
  } else if (G.k === "bomb") {
    if (v.st === "go") box.append(bigIc("m-g-bomb", GAME.bomb), div("m-g-big", t("gBombHolder").replace("{n}", v.hn)));
    if (v.st === "res") box.append(bigIc("m-g-bomb is-boom", UI.boom), div("m-g-big is-hot", t("gBombBoom").replace("{n}", v.boom)));
    box.append(div("m-g-sub", t("gLeft").replace("{n}", v.left ?? 0)));
  }
}
// Farbpunkt eines Gastes: an Namen und Ständen sieht man, wer wer ist
const dot = (c) => {
  const d = div("m-g-dot");
  d.style.background = GUEST_COLORS[c] || "transparent";
  return d;
};
const chip = (p, cls = "") => {
  const c = div("m-g-chip" + cls);
  c.append(dot(colOf(p)), div("m-g-cn", nameOf(p)));
  return c;
};
function row(rk, name, val, col) {
  const r = div("m-g-row"), c = div("m-g-rk");
  c.append(rk);
  r.append(c);
  if (col != null) r.append(dot(col));
  r.append(div("m-g-nm", name), div("m-g-pt", val));
  return r;
}
function board(list) {
  const d = div("m-g-board");
  (list || []).slice(0, 5).forEach((x, i) => d.append(row(medalOf(i), x.n, String(x.p), x.c)));
  return d;
}
function buildJoin() {
  const wrap = div("m-g-join"), txt = div("m-g-jtxt");
  const need = async () => {
    const info = live.info() || (await live.prepare().catch(() => null));
    if (!info || !wrap.isConnected) return;
    const img = new Image();
    img.alt = "";
    img.className = "m-g-qr";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(info.qr);
    wrap.prepend(img);
  };
  // wer schon da ist: Zahl, Namen in ihrer Farbe, und was noch fehlt
  txt.append(div("m-g-big", t("gJoinAny")), div("m-g-sub", G.plan ? G.plan.map((k) => t(INFO[k].label)).join(" · ") : t(INFO[G.k].hint)), div("m-g-sub", t("gJoinScan")), div("m-g-jcount"), div("m-g-chips"));
  const go = document.createElement("button");
  go.type = "button";
  go.className = "m-g-go";
  go.textContent = t("gStartNow");
  go.onclick = (e) => {
    e.stopPropagation();
    beginNow();
  };
  txt.append(go, div("m-g-sub m-g-keyhint", t("gKeyJoin")));
  wrap.append(txt);
  box.append(wrap);
  need();
}
// Karaoke: wer singt, der Text zum Mitlesen, am Ende die Punkte mit ihren drei Teilen
function buildKar(v) {
  if (v.st === "calc") return box.append(bigIc("m-g-big m-g-pulse", UI.headphones), div("m-g-sub", t("gKarCalc")));
  if (v.st === "res") {
    const sc = v.ks;
    if (!sc) return box.append(bigIc("m-g-big m-g-pop", UI.confetti), div("m-g-sub", t("gKarTurn").replace("{n}", v.sn)), div("m-g-sub", t("gKarNoScore")), board(top()));
    const praise = t(sc.s >= 85 ? "gKarP4" : sc.s >= 65 ? "gKarP3" : sc.s >= 40 ? "gKarP2" : "gKarP1");
    box.append(icDiv("m-g-sub", UI.mic, v.sn), div("m-g-big is-hot m-g-pop", String(sc.s)), div("m-g-sub", praise));
    // die drei Teile als Balken: wer wissen will, woran es lag, sieht es
    const b = div("m-g-board m-g-kparts");
    for (const [ic, key, val] of [[UI.timer, "gKarT", sc.t], [UI.music, "gKarP", sc.p], [UI.voice, "gKarD", sc.d]]) {
      const r = row(svgIc(ic, "m-ic"), t(key), val < 0 ? "–" : String(val));
      r.classList.add("has-bar");
      r.style.setProperty("--w", Math.max(0, val) + "%");
      b.append(r);
    }
    box.append(b, board(top()));
    return;
  }
  if (v.st === "ready") box.append(icDiv("m-g-big m-g-pulse", UI.mic, t("gKarTurn").replace("{n}", v.sn)), div("m-g-line m-g-sline"), div("m-g-sub m-g-snext"));
  else box.append(icDiv("m-g-sub", UI.mic, v.sn), div("m-g-line m-g-sline"), div("m-g-sub m-g-snext"));
  box.append(div("m-g-sub m-g-kmic"));
}
function buildChamp(v) {
  if (v.cov) {
    const c = div("m-g-cov"), im = new Image();
    im.alt = "";
    im.src = v.cov;
    c.append(im);
    box.append(c);
  }
  box.append(icDiv("m-g-sub", GAME.tour, t("gDuelChamp")), div("m-g-big m-g-pop", v.t), div("m-g-sub", t("gDuelWins").replace("{n}", v.wins)));
}
function buildAsk(v) {
  if (G.k === "cover" && v.st === "ask") {
    const c = document.createElement("canvas");
    c.className = "m-g-pix";
    c.width = c.height = 320;
    box.append(c);
  }
  if (v.cov && v.st === "rev") {
    const c = div("m-g-cov"), im = new Image();
    im.alt = "";
    im.src = v.cov;
    c.append(im);
    box.append(c);
  }
  if (v.q) box.append(div("m-g-line", v.q));
  else if (v.line) box.append(div("m-g-line", v.line));
  else if (v.st === "rev") box.append(div("m-g-big", `${v.artist} – ${v.title}`));
  else if (SONG_FIELD[G.k]) {
    // was gerade zu hören ist, und der Knopf zum nochmal Hören
    const eq = div("m-g-eq");
    for (let i = 0; i < 4; i++) eq.append(document.createElement("i"));
    const again = document.createElement("button");
    again.type = "button";
    again.className = "m-g-replay";
    again.textContent = "↻ " + t("gReplay");
    again.onclick = (e) => {
      e.stopPropagation();
      replay();
    };
    const listen = div("m-g-listen");
    listen.append(eq, again);
    box.append(listen);
  } else box.append(div("m-g-big m-g-pulse", "?"));
  const opts = div("m-g-opts" + (v.o?.length > 4 ? " is-many" : ""));
  const total = (v.d || []).reduce((a, b) => a + b, 0) || 1;
  v.o?.forEach((o, i) => {
    const tile = div(`m-g-opt is-t${i}` + (v.st === "rev" ? (i === v.right ? " is-right" : " is-dim") : ""));
    if (v.st === "rev") tile.style.setProperty("--w", Math.round(((v.d?.[i] || 0) / total) * 100) + "%");
    tile.append(div("m-g-let", TILES[i]), div("m-g-otx", o));
    if (v.st === "rev") tile.append(div("m-g-cnt", String(v.d?.[i] || 0)));
    opts.append(tile);
  });
  box.append(opts);
  // wer schon geantwortet hat, leuchtet auf
  if (v.st === "ask") box.append(div("m-g-who"));
  if (v.drink && v.sip?.length) box.append(icDiv("m-g-sub is-sip", GAME.dquiz, t("gSipWho").replace("{n}", v.sip.join(", "))));
  if (v.st === "rev" && all().length) box.append(board(top()));
}
let beatRaf = 0;
function beatLoop() {
  cancelAnimationFrame(beatRaf);
  // höchstens so oft wie die Bildraten-Grenze (sonst auf 240 Hz 240 Stil-Änderungen je Sekunde)
  let last = 0;
  const run = (now = 0) => {
    if (!G || G.k !== "beat" || !box?.isConnected) return;
    if (now && now - last < 1000 / fpsMax() - 2) return void (beatRaf = requestAnimationFrame(run));
    last = now;
    const ring = box.querySelector(".m-g-beat"), lights = box.querySelectorAll(".m-g-light");
    if (!ring) return;
    const p = ctx.pos() / 1000, bpm = ctx.bpm?.() || 120, beats = audio.data?.beats;
    let i, f;
    if (beats?.length) {
      i = Math.max(0, seek(beats, p, "t"));
      f = Math.max(0, p - beats[i].t) * (bpm / 60);
    } else {
      const x = p * (bpm / 60);
      i = Math.floor(x);
      f = x - i;
    }
    ring.style.scale = (1 + 0.24 * Math.exp(-f * 5)).toFixed(3);
    lights.forEach((l, k) => l.classList.toggle("is-on", k === i % 4));
    beatRaf = requestAnimationFrame(run);
  };
  run();
}
function buildEnd(v) {
  box.append(div("m-g-big", t("gEnd")));
  // Teams: zuerst das Siegerteam, darunter wie gewohnt die einzelnen
  const tt = G.teams ? teamTop() : [];
  if (tt.length) box.append(div("m-g-sub m-g-twin", tt[0].p > tt[1].p ? t("gTeamWin").replace("{t}", tt[0].n) : t("gDraw")));
  const list = v.top || [];
  const pod = div("m-g-podium");
  for (const i of [1, 0, 2]) {
    const x = list[i];
    if (!x) continue;
    const col = div(`m-g-pod is-p${i}`), name = div("m-g-pname");
    name.append(dot(x.c), div("m-g-cn", x.n));
    const md = div("m-g-medal");
    md.append(medalOf(i));
    col.append(md, name, div("m-g-ppts", String(x.p)), div("m-g-pbar"));
    pod.append(col);
  }
  if (list.length) box.append(pod);
  if (list.length > 3) box.append(board(list.slice(3).map((x) => ({ ...x }))));
  // Turnier: Zwischenstand über alle Spiele und was als Nächstes kommt; das Bild gibt es am Schluss
  if (v.tour) {
    box.append(icDiv("m-g-sub m-g-tour", GAME.tour, t("gTourAfter").replace("{i}", v.tour.i).replace("{n}", v.tour.of)), board(v.tour.tot));
    if (v.tour.next) box.append(div("m-g-sub", t("gTourNext").replace("{g}", v.tour.next)));
    return;
  }
  if (list.length) {
    // Ergebnis zum Teilen: die Rangliste als Bild
    const save = document.createElement("button");
    save.type = "button";
    save.className = "m-g-go m-g-card";
    save.textContent = t("gCardBtn");
    save.onclick = (e) => {
      e.stopPropagation();
      resultCard();
    };
    box.append(save);
  }
}
function resultCard() {
  if (!G) return;
  const list = all().sort((a, b) => b.p - a.p).slice(0, 10).map((p) => ({ n: nameOf(p), p: Math.round(p.p), col: GUEST_COLORS[colOf(p)] }));
  gameCard({ title: t(INFO[G.k].label), list });
  // wer das Bild holt, schaut noch hin: die Siegerehrung bleibt länger stehen
  if (G.view?.st === "end") {
    clearTimers();
    after(30000, () => stop());
  }
}
// was sich laufend ändert, ohne die Karte neu zu bauen
function update(v) {
  if (v.st === "join") {
    const chips = box.querySelector(".m-g-chips");
    if (chips) {
      const list = all(), now = list.map((p) => nameOf(p) + colOf(p)).join("|");
      if (chips.dataset.now !== now) {
        chips.dataset.now = now;
        chips.textContent = "";
        list.slice(0, 24).forEach((p) => chips.append(chip(p)));
        if (list.length > 24) chips.append(div("m-g-more", "+" + (list.length - 24)));
        const need = (MIN[G.k] || 0) - list.length, count = box.querySelector(".m-g-jcount");
        count.textContent = (list.length ? t("gLobbyIn").replace("{n}", list.length) : t("gLobbyNone")) + (need > 0 ? " · " + t("gLobbyNeed").replace("{n}", need) : "");
        count.classList.toggle("is-short", need > 0);
      }
    }
  }
  const who = box.querySelector(".m-g-who");
  if (who) {
    const now = all().map((p) => nameOf(p) + colOf(p) + (p.ans ? "+" : "")).join("|");
    if (who.dataset.now !== now) {
      who.dataset.now = now;
      who.textContent = "";
      all().slice(0, 20).forEach((p) => who.append(chip(p, p.ans ? " is-on" : "")));
    }
  }
  // spielt nur die Tastatur, sieht der Raum die gewählte Antwort (neben Handys bliebe das ein Vorsagen)
  if (v.st === "ask" && keyIn() && all().length === 1) {
    const pick = G.players.get(KEY_ID).ans?.v;
    box.querySelectorAll(".m-g-opt").forEach((o, i) => o.classList.toggle("is-pick", i === pick));
  }
  const bp = box.querySelector(".m-g-bplayed");
  if (bp && v.bp && bp.dataset.n !== String(v.bp.length)) {
    bp.dataset.n = String(v.bp.length);
    box.querySelector(".m-g-bcount").textContent = t("gBingoPlayed").replace("{n}", v.bp.length).replace("{m}", v.deck.length);
    bp.textContent = "";
    v.bp.slice(-8).reverse().forEach((i, k) => bp.append(row(svgIc(k ? UI.music : UI.play, "m-ic"), v.deck[i], "")));
  }
  const tb = box.querySelector(".m-g-teams");
  if (tb) {
    const list = teamTop(), now = list.map((x) => x.n + x.p + "/" + x.k).join("|");
    if (tb.dataset.now !== now) {
      tb.dataset.now = now;
      tb.textContent = "";
      list.forEach((x, i) => {
        const c = div("m-g-chip m-g-tm" + (i === 0 && x.p > 0 ? " is-lead" : ""));
        const tk = icDiv("m-g-tk", UI.user, x.k);
        tk.title = t("gTeamSize").replace("{n}", x.k);
        c.append(dot(x.c), div("m-g-cn", `${x.n} · ${x.p}`), tk);
        tb.append(c);
      });
    }
  }
  const eq = box.querySelector(".m-g-eq");
  if (eq) eq.classList.toggle("is-still", !!G.paused);
  const sl = box.querySelector(".m-g-sline");
  if (sl) {
    sl.textContent = v.line || "";
    box.querySelector(".m-g-snext").textContent = v.lyn || "";
  }
  const km = box.querySelector(".m-g-kmic");
  if (km) km.textContent = t(["gKarMicWait", "gKarMicOn", "gKarMicOff"][v.mic] || "gKarMicWait");
  if (G.k === "battle") {
    const bars = box.querySelectorAll(".m-g-team");
    if (bars.length) {
      const x = v.a || 0, y = v.b || 0, sum = x + y || 1;
      bars[0].textContent = `A · ${x}`;
      bars[1].textContent = `B · ${y}`;
      bars[0].style.flexGrow = String(Math.max(0.15, x / sum));
      bars[1].style.flexGrow = String(Math.max(0.15, y / sum));
    }
  }
  if (G.k === "beat" || G.k === "taps") {
    const b = box.querySelector(".m-g-board");
    if (b) {
      // Rennbahnen: wer vorne liegt, sieht man sofort
      const list = top(), most = Math.max(1, ...list.map((x) => x.p));
      b.textContent = "";
      list.forEach((x, i) => {
        const r = row(medalOf(i), x.n, String(x.p), x.c);
        r.classList.add("has-bar");
        r.style.setProperty("--w", Math.round((x.p / most) * 100) + "%");
        b.append(r);
      });
    }
    const bpm = box.querySelector(".m-g-bpm");
    if (bpm) bpm.textContent = `${v.bpm || 120} BPM`;
  }
}
const WHEEL_COLORS = ["#ff5a6e", "#4aa8ff", "#ffc23d", "#4fd68c", "#b583ff", "#ff8f4d"];
function drawWheel(v, build) {
  if (build) {
    const f = G.fields, n = f.length, w = div("m-g-wheel"), deg = 360 / n;
    w.style.background = `conic-gradient(${f.map((_, i) => `${WHEEL_COLORS[i % (n % 6 === 1 ? 5 : 6)]} ${i * deg}deg ${(i + 1) * deg}deg`).join(",")})`;
    f.forEach((x, i) => {
      const l = div("m-g-seg");
      l.style.rotate = `${(i + 0.5) * deg}deg`;
      l.append(div("m-g-segt", x.text));
      w.append(l);
    });
    const hub = div("m-g-hub");
    hub.innerHTML = GAME.wheel;
    w.onclick = spin;
    const stage = div("m-g-wstage");
    stage.append(div("m-g-pin"), w, hub);
    box.append(stage, div("m-g-big m-g-wres", ""));
  }
  const w = box.querySelector(".m-g-wheel");
  if (w && G.angle != null) w.style.transform = `rotate(${G.angle}deg)`;
  const res = box.querySelector(".m-g-wres");
  if (res) res.textContent = v.st === "res" ? v.text : v.st === "spin" ? "…" : t("gSpin");
}

export const games = {
  init(c) {
    ctx = c;
    muteRecover();
  },
  start,
  stop: endAll,
  spin,
  beginNow,
  skip,
  active: () => G?.k || null,
  waiting: () => G?.view?.st === "join",
  players: () => G?.players.size || 0,
  sources,
};
