import { S, clamp } from "./core.js";
import { getLyrics } from "./lyrics.js";
import { currentItem, PLR } from "./player.js";
import { deezer, previewSound } from "./sources.js";
import { foldBpm } from "./tempo.js";
import { runSync, runIdle } from "./idlework.js";
import { localFiles, isLocalUri } from "./localfiles.js";
import { cfg } from "./config.js";
import { typicalTempo } from "./localhints.js";
import { familyOf } from "./genres.js";
import { tapBpmOf } from "./taptempo.js";

/* ---------------------------------------------------------------- Ersatz-Taktanalyse */
// Für viele (gerade neuere) Songs liefert Spotify keine Taktanalyse mehr. Ohne sie hätte der Visualizer
// keinen Schlag und Party kein Feeling. Dann baut Mirage eine Schätzung im selben Format:
//  1. Tempo: Spotifys Audio-Merkmale (gibt es oft noch, wenn die Analyse fehlt), sonst Deezer, sonst selbst aus der
//     30-s-Hörprobe von Deezer/iTunes gerechnet (tempo.js) – und wenn gar nichts geht, ein ehrlich markierter Richtwert
//  2. Tempo/Schlag aus dem Liedtext: gesungene Zeilen und Wörter beginnen auf dem Schlag –
//     das passendste Tempo zwischen 60 und 190 BPM und die Lage der Eins ergeben das Raster
//  3. Aufbau aus dem Liedtext: Refrain (wiederholte Zeilen) lauter, Instrumental-Lücken leiser;
//     Kick auf 1 und 3, Snare auf 2 und 4, Hi-Hats auf den Achteln
// Ist die echte Analyse später doch da, ersetzt sie die Schätzung.

// ab dieser Länge (Sekunden) baut die Schätzung kein Raster mehr
const LONG = 20 * 60;
const within = (p, ms) => Promise.race([p.catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);
async function cosmos(url) {
  try {
    const r = await S.CosmosAsync.get(url);
    return typeof r === "string" ? JSON.parse(r) : r;
  } catch {
    return null;
  }
}
// Spotifys Audio-Merkmale: Tempo, Lautheit, Energie, Tonart, Dur/Moll
async function spotifyFeatures(id) {
  for (const url of [`https://spclient.wg.spotify.com/audio-attributes/v1/audio-features/${id}`, `https://api.spotify.com/v1/audio-features/${id}`]) {
    const f = await within(cosmos(url), 4000);
    // (Valenz und Tanzbarkeit kommen in derselben Antwort mit – die Lichtregie schätzt daraus die Stimmung)
    if (Number(f?.tempo) > 40) return { bpm: Number(f.tempo), loud: Number(f.loudness) || -8, energy: Number(f.energy) || 0.6, key: Number.isFinite(f.key) ? f.key : -1, mode: Number.isFinite(f.mode) ? f.mode : 1, valence: Number.isFinite(f.valence) ? f.valence : null, dance: Number.isFinite(f.danceability) ? f.danceability : null };
  }
  return null;
}
// Wie gut liegen die Einsätze auf einem Raster mit Periode P? (Länge des mittleren Phasen-Vektors, 0..1)
function fitGrid(on, P) {
  let x = 0, y = 0;
  for (const t of on) {
    const a = ((t % P) / P) * Math.PI * 2;
    x += Math.cos(a);
    y += Math.sin(a);
  }
  const R = Math.hypot(x, y) / on.length;
  return { R, phase: ((Math.atan2(y, x) / (Math.PI * 2) + 1) % 1) * P };
}
// Die Suchen unten sind Generatoren: alle CHUNK Einsatz-Prüfungen geben sie Luft (`yield`). runIdle verteilt sie
// auf Leerlaufzeiten (früher bis ~2 000 Perioden über alle Zeilen am Stück – ein Ruckler im Party-Bild),
// runSync rechnet am Stück (Tests).
const CHUNK = 12000;
// Tempo aus den Einsätzen: Wörter (genau) oder Zeilenanfänge (gröber, liegen auf Takt oder Halbtakt)
function* onsetSearch(on, hint) {
  let best = null, work = 0;
  for (let bpm = 60; bpm <= 190; bpm += 0.5) {
    const P = 60 / bpm;
    const { R, phase } = fitGrid(on, P);
    // leichte Vorliebe für übliche Tempi und – falls bekannt – für das Tempo aus Spotify/Deezer
    const prior = Math.exp(-(((bpm - 118) / 45) ** 2) * 0.5) * (hint ? Math.max(0.35, Math.exp(-(((bpm - hint) / 4) ** 2))) : 1);
    const score = R * (0.6 + 0.4 * prior);
    if (!best || score > best.score) best = { bpm, phase, R, score };
    if ((work += on.length) >= CHUNK) {
      work = 0;
      yield;
    }
  }
  return best;
}
const tempoFromOnsets = (on, hint) => runSync(onsetSearch(on, hint));

// Nur Zeilenanfänge (keine Wortzeiten): Zeilen kommen fast immer im Abstand von 2, 4, 8 oder 16 Schlägen.
// Erst den Zeilen-Takt L finden, dann nur Tempi aus seiner Zweierpotenz-Familie erlauben (60·2ⁿ/L) – sonst
// passen auch „schiefe“ Tempi (z. B. 115 statt 92 BPM, weil 10 solcher Schläge auch auf die Zeilen fallen).
function* lineSearch(on, hint) {
  // Teiler des Zeilen-Takts (L/2, L/3 …) passen genauso gut – darum den GRÖSSTEN Abstand nehmen, der
  // fast so gut passt wie der beste
  const fits = [];
  let top = 0, work = 0;
  for (let L = 1.2; L <= 12; L += 0.005) {
    const { R } = fitGrid(on, L);
    fits.push([L, R]);
    top = Math.max(top, R);
    if ((work += on.length) >= CHUNK) {
      work = 0;
      yield;
    }
  }
  if (!top) return null;
  const L = fits.filter(([, R]) => R >= top * 0.97).pop()[0];
  // eine Zeile dauert meist 8 Schläge (2 Takte), sonst 4 oder 16
  const family = [8, 4, 16, 2, 32].map((k) => (60 * k) / L).filter((b) => b >= 70 && b <= 170);
  if (!family.length) return null;
  // bekanntes Tempo aus Spotify/Deezer gewinnt, wenn es in die Familie passt (±4 %), sonst bei unsicherem Raster
  const near = hint && family.find((b) => Math.abs(b / hint - 1) < 0.04);
  const bpm = near || (hint && top < 0.6 ? hint : family[0]);
  const best = { R: top };
  return { bpm, R: best.R, phase: fitGrid(on, 60 / bpm).phase };
}

// onDraft(est): eine erste Schätzung ohne Liedtext, sobald das Tempo bekannt ist (Merkmale, Deezer, Hörprobe) –
// früher wartete alles bis zu 9 s auf den Liedtext, und Party lief so lange ohne Schlag. Kommt der zeitgenaue
// Text danach, verfeinert er die Schätzung (Rückgabewert); sonst ist der Entwurf schon das Ergebnis.
// alive(): läuft der Song noch? (sonst wird nichts mehr gerechnet)
async function estimateAnalysis(uri, onDraft, alive) {
  // Song-ID nur bei echten Spotify-Songs. Früher war das einfach das dritte Feld der Adresse – bei einer lokalen
  // Datei der Künstlername, und Mirage fragte „audio-features/<Künstler>“ ab. Lokale Datei mit Spotify-Zwilling
  // (localfiles.js): dessen Merkmale gelten (Tempo, Tonart, Energie).
  const local = isLocalUri(uri);
  const id = local ? (localFiles.twinNow(uri).split(":")[2] || "") : uri.startsWith("spotify:track:") ? uri.split(":")[2] : "";
  const raw = currentItem()?.uri === uri ? currentItem() : null;
  // lokale Datei: mit sauberem Titel und Künstler suchen (sources.js), nicht mit dem Dateinamen
  const item = local ? localFiles.effective(raw || { uri }) : raw;
  const dur = Number(raw?.metadata?.duration || raw?.duration?.milliseconds || (local && localFiles.secOf(uri) * 1000) || PLR.getDuration() || 0) / 1000 || 210;
  // Stundenlange Stücke (DJ-Sets, Hörspiele als Datei): ein gleichmäßiges Raster über die ganze Länge wäre geraten
  // und falsch – lieber kein Takt als Zehntausende erfundene Schläge
  if (dur > LONG) return null;
  // Liedtext gleich mit anfragen (meist vorgeladen), aber nicht darauf warten
  let lyrNow;
  const lyrP = within(getLyrics(uri), 30000).then((v) => (lyrNow = v || null));
  // schon einmal geschätzt (lokale Datei, gemerkt in localstore.js): ohne Netz und ohne Hörprobe sofort wieder da
  const kept = local ? localFiles.kept(uri) : null;
  let feat = null, dz = null, pv = null, hint = 0, src = "";
  if (kept?.bpm) {
    [hint, src] = [kept.bpm, kept.src];
    feat = kept.feat ? { bpm: kept.bpm, loud: Number.isFinite(kept.loud) ? kept.loud : -8, energy: kept.feat.energy ?? 0.6, key: -1, mode: 1, valence: kept.feat.valence ?? null, dance: kept.feat.dance ?? null } : null;
    dz = Number.isFinite(kept.loud) ? { gain: kept.loud } : null;
    pv = kept.sound ? { feats: kept.sound, bpm: kept.sound.bpm, conf: kept.sound.conf } : null;
  } else {
    feat = id ? await spotifyFeatures(id) : null;
    dz = feat ? null : await within(deezer(item || { uri }), 12000);
    // Deezers Tempo liegt oft eine Oktave daneben (Testlabor, 665 Hits mit Harmonix-Tempo: 26 % doppelt/halb) –
    // auf 75–150 BPM gefaltet stimmen 84 % statt 79 % (mit der Faltung unten auf 70–165)
    hint = feat?.bpm || (dz?.bpm ? foldBpm(dz.bpm, 75, 150) : 0);
    // Woher das Tempo kommt (Anzeige „≈“, Richtwert „?“): features, deezer, preview, lyrics, guess
    src = feat?.bpm ? "features" : hint ? "deezer" : "";
    // Hörprobe: rechnet das Tempo selbst (mit Deezers Tempo als Hinweis gegen Oktavfehler) – Testlabor Runde 9
    pv = feat ? null : await within(previewSound(item || { uri }, dz?.bpm || 0), 20000);
    if (pv?.bpm && pv.conf >= 0.25) {
      hint = foldBpm(pv.bpm, 75, 150);
      src = "preview";
    }
  }
  // 1.35: lokale Datei – Tempo aus dem Namen („128 BPM“, „8A 128“, localhints.js); es schlägt eine Schätzung aus dem
  // Liedtext, nicht aber Messungen. Kennt der Ordner oder Name nur das Genre, ersetzt dessen übliches Tempo den
  // pauschalen Richtwert von 120 (bleibt als Richtwert markiert).
  let typical = 0;
  if (local) {
    const h = await within(localFiles.hints(uri), 2500);
    if (h?.bpm && (!hint || src === "lyrics")) [hint, src] = [h.bpm, "name"];
    if (h?.genre) typical = typicalTempo(h.genre, familyOf(h.genre));
  }
  // 1.35: selbst angetipptes Tempo (Taste T, taptempo.js) gilt vor allem anderen
  const tapped = tapBpmOf(cfg, uri);
  if (tapped) [hint, src] = [tapped, "tap"];
  // gar kein Tempo bekannt: dem Liedtext noch kurz Zeit geben, statt erst „120?“ und gleich danach sein Tempo zu zeigen
  if (lyrNow === undefined && !hint) await within(lyrP, 2000);
  // inzwischen übersprungen: nicht mehr rechnen
  if (alive && !alive()) return null;
  const base = { dur, feat, dz, pv, hint, src, typical };
  if (lyrNow !== undefined) return build(base, lyrNow);
  const draft = await build(base, null);
  if (draft) onDraft?.(draft);
  const lyr = await lyrP;
  if (alive && !alive()) return null;
  // ohne zeitgenauen Text bringt er nichts Neues: der Entwurf bleibt (dasselbe Objekt – nichts wird neu geplant)
  if (!lyr?.synced) return draft;
  return (await build(base, lyr)) || draft;
}
async function build({ dur, feat, dz, pv, hint, src, typical = 0 }, lyr) {
  // Einsätze aus dem Liedtext: Wortanfänge, sonst Zeilenanfänge
  const lines = lyr?.synced ? lyr.lines.filter((l) => l.text && l.text !== "♪") : [];
  const words = lines.flatMap((l) => (l.words || []).map((w) => w.t / 1000));
  const on = words.length > 30 ? words : lines.map((l) => l.t / 1000);
  let bpm = hint, phase = 0, conf = 0.5, phaseKnown = false;
  // 1.35: angetippt oder aus dem Dateinamen – das Tempo steht fest, der Liedtext liefert nur noch die Lage des Schlags
  if (hint && (src === "tap" || src === "name") && on.length >= 8) [phase, phaseKnown, conf] = [fitGrid(on, 60 / hint).phase, true, 0.7];
  else if (on.length >= 8 && on !== words) {
    const fit = await runIdle(lineSearch(on, hint));
    if (fit) [bpm, phase, conf, phaseKnown] = [fit.bpm, fit.phase, clamp(fit.R * 1.2, 0.3, 0.9), fit.R > 0.3];
  } else if (on.length >= 8) {
    const fit = await runIdle(onsetSearch(on, hint));
    // nur übernehmen, wenn der Text wirklich ein Raster zeigt – sonst lieber das bekannte Tempo
    const use = hint && fit.R < 0.4 ? hint : fit.bpm;
    if (fit.R > 0.25 || !hint) [bpm, phase, conf, phaseKnown] = [use, fitGrid(on, 60 / use).phase, clamp(fit.R * 1.4, 0.3, 0.95), fit.R > 0.25];
    else [phase, phaseKnown] = [fitGrid(on, 60 / hint).phase, true];
  }
  if (bpm && !hint) src = "lyrics";
  // nichts gefunden (offline, kein Liedtext): Richtwert 120 BPM, als Richtwert markiert – Party zeigt „120? BPM“
  // und schlägt weicher, weil weder Tempo noch Lage des Schlags bekannt sind
  if (!bpm) [bpm, src, conf] = [typical || 120, "guess", 0.3];
  while (bpm > 165) bpm /= 2;
  while (bpm < 70) bpm *= 2;
  const P = 60 / bpm;
  const beats = [];
  for (let t = phase; t < dur; t += P) beats.push({ t, c: conf });
  if (beats.length < 8) return null;
  // die Eins: der Schlag im 4er-Takt, auf dem die meisten Zeilen beginnen
  const votes = [0, 0, 0, 0];
  for (const l of lines) votes[Math.round((l.t / 1000 - phase) / P) & 3]++;
  const one = votes.indexOf(Math.max(...votes));
  const bars = beats.filter((_, i) => (i - one) % 4 === 0).map((b) => ({ t: b.t }));
  // Energie über die Zeit: Refrain = wiederholte Zeilen, lange Textlücken = ruhig (Intro, Break, Outro)
  const key = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const seen = new Map();
  for (const l of lines) seen.set(key(l.text), (seen.get(key(l.text)) || 0) + 1);
  const hook = lines.filter((l) => seen.get(key(l.text)) >= 2).map((l) => l.t / 1000);
  const sung = lines.map((l) => l.t / 1000);
  const near = (arr, t, r) => arr.some((x) => Math.abs(x - t) < r);
  // Lautheit: Spotify, sonst Deezers „gain“ (Wiedergabe-Angleichung, ≈ Lautheit), sonst die Hörprobe
  const base = feat?.loud ?? (Number.isFinite(dz?.gain) ? dz.gain : null) ?? (pv?.feats ? clamp(pv.feats.loud + 4, -20, -3) : -8);
  // Energie: Spotify, sonst aus der Hörprobe (dichte, laute Einsätze = viel Energie)
  const energy = feat?.energy ?? (pv?.feats ? clamp(0.25 + (pv.feats.loud + 20) / 25 + pv.feats.density / 12, 0.2, 0.95) : 0.65);
  const chroma = Array.from({ length: 12 }, (_, k) => {
    if (!feat || feat.key < 0) return 0.3 + 0.2 * Math.sin(k);
    // Tonart: Grundton, Terz (Dur/Moll) und Quinte klingen am meisten
    const d = (k - feat.key + 12) % 12;
    return d === 0 ? 1 : d === 7 ? 0.8 : d === (feat.mode ? 4 : 3) ? 0.7 : 0.15;
  });
  const segs = [];
  for (let i = 0; i < beats.length * 2; i++) {
    const t = phase + i * (P / 2), beatI = i >> 1, inBar = (((beatI - one) % 4) + 4) % 4, off = i & 1;
    if (t >= dur) break;
    const lyrical = near(sung, t, 6), chorus = near(hook, t, 5);
    const lvl = base - (lyrical ? 0 : sung.length ? 7 : 2) + (chorus ? 2.5 : 0) - (t < 4 || t > dur - 6 ? 6 : 0);
    // Kick auf 1 und 3 (hart, dunkel), Snare auf 2 und 4 (hart, rauschig), Hi-Hat auf den Achteln (hell)
    const kick = !off && (inBar === 0 || inBar === 2), snare = !off && (inBar === 1 || inBar === 3);
    segs.push({
      t, l: lvl + (kick ? 1.5 : snare ? 1 : -3) * energy,
      p: chroma.map((v, k) => clamp(v * (0.75 + 0.25 * Math.sin(i * 0.7 + k)), 0, 1)),
      b: off ? 95 : kick ? 25 : 60, f: snare ? 60 : off ? 35 : 10, k: kick ? 95 : snare ? 80 : 15,
    });
  }
  const avg = segs.reduce((n, s) => n + s.l, 0) / segs.length;
  return {
    beats, bars, segs, avg, bpm: Math.round(bpm), loud: base, bpmSrc: src, phaseKnown,
    // Klangzahlen der Hörprobe für die Genre-Schätzung (party.js → genres.js)
    sound: pv ? { ...pv.feats, bpm: pv.bpm, conf: pv.conf } : null,
    sections: [{ t: 0, mode: feat?.mode ?? 1, l: base }],
    feat: feat ? { energy: feat.energy, valence: feat.valence, dance: feat.dance } : null,
    synthetic: true,
  };
}

const tempoFromLines = (on, hint) => runSync(lineSearch(on, hint));

export { estimateAnalysis, tempoFromOnsets, tempoFromLines };
