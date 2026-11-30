import { S, root, clamp, seek, lru } from "./core.js";
import { cfg, calmNow, motionMq } from "./config.js";
import { estimateAnalysis } from "./estimate.js";
import { PLR } from "./player.js";
import { analysisDb } from "./analysis-db.js";
import { localFiles, isLocalUri } from "./localfiles.js";

/* ---------------------------------------------------------------- Taktdaten */
const audio = { uri: "", data: null };
// Taktdaten der letzten 8 Songs im Arbeitsspeicher (je Song einige hundert KB Segmente). Früher 50 – ältere
// liegen ohnehin auf der Platte (analysis-db.js) und sind beim Zurückspringen ohne Anfrage gleich wieder da.
const audioCache = lru(8);
async function loadAudio(uri) {
  if (!uri || audio.uri === uri) return;
  audio.uri = uri;
  audio.data = audioCache.get(uri) || null;
  // nicht im Arbeitsspeicher: vielleicht von früher auf der Platte (analysis-db.js) – dann ohne Anfrage sofort da
  if (!audio.data && uri.startsWith("spotify:track:")) {
    const kept = await analysisDb.get(uri);
    if (audio.uri !== uri) return;
    if (kept && !audio.data) {
      audio.data = kept;
      audioCache.set(uri, kept);
      announce();
    }
  }
  // eine gemerkte Schätzung reicht nicht: Spotify trotzdem noch einmal fragen
  if ((audio.data && !audio.data.synthetic) || !uri.startsWith("spotify:track:") || typeof S.getAudioData !== "function") {
    beat.sync();
    // keine Spotify-Analyse möglich (neueres Spicetify ohne getAudioData, lokale Datei): sofort schätzen –
    // früher blieb der Song dann ganz ohne Takt und Tempo („BPM fehlt“)
    // lokale Datei: erst den Spotify-Zwilling fragen (localfiles.js), dann schätzen
    if (isLocalUri(uri)) return loadLocal(uri);
    // Geschätzt wird nur für Songs. Podcast-Folgen, Hörbücher, Werbung und alles, was Spotify sonst noch meldet,
    // haben keinen Takt: kein geratenes Raster über Stunden (früher war nur „episode|ad|show“ ausgenommen)
    if (!audio.data && uri.startsWith("spotify:track:")) fallback(uri);
    return;
  }
  await fetchAnalysis(uri, audio.data ? RETRY.length : 0);
}
// Lokale Datei: Spotify hat dafür keine Analyse. Gibt es denselben Song im Katalog (Zwilling) und ist er gleich lang,
// gilt dessen Analyse – echte Takte, Abschnitte und Klangfarben statt einer Schätzung. Sie liegt unter der Adresse
// des Zwillings auf der Platte (analysis-db.js): beim zweiten Abspielen ohne Anfrage und ohne Netz sofort da.
// Sonst die Schätzung (estimate.js) – mit der Hörprobe des zugeordneten Songs, wenn es eine gibt.
const localSeen = { uri: "", twin: "" };
async function loadLocal(uri) {
  const it = S.Player?.data?.item;
  localFiles.prepare(it?.uri === uri ? it : { uri });
  const tw = await localFiles.twin(uri);
  if (audio.uri !== uri) return;
  Object.assign(localSeen, { uri, twin: tw?.uri || "" });
  if (audio.data && !audio.data.synthetic && audio.data.twin === (tw?.uri || "")) return;
  if (tw?.tight) {
    let data = await analysisDb.get(tw.uri);
    if (!data && typeof S.getAudioData === "function") {
      try {
        data = shape(await Promise.race([S.getAudioData(tw.uri), new Promise((_, rej) => setTimeout(rej, 8000))]));
        if (data) analysisDb.put(tw.uri, data);
      } catch {}
    }
    if (audio.uri !== uri) return;
    if (data) {
      audio.data = { ...data, twin: tw.uri };
      audioCache.set(uri, audio.data);
      beat.sync();
      announce();
      return;
    }
  }
  // die Analyse eines inzwischen abgelehnten Zwillings gilt nicht mehr
  if (audio.data?.twin) {
    audio.data = null;
    audioCache.delete(uri);
    beat.sync();
    announce();
  }
  if (!audio.data) fallback(uri);
}
// Zuordnung kam später oder wurde geändert (abgelehnt, entfernt, neu gesucht): Taktdaten nachziehen
try {
  document.addEventListener("mirage:local", (e) => {
    const uri = e.detail?.uri;
    if (!uri || uri !== audio.uri || localSeen.uri !== uri || localSeen.twin === localFiles.twinNow(uri)) return;
    loadLocal(uri);
  });
} catch {}
// Nächsten Song vorbereiten (prefetch.js): Analyse holen und merken, ohne die Anzeige anzufassen.
// Ein Versuch, keine Schätzung – klappt es nicht, lädt der Songwechsel wie bisher.
const warming = new Set();
async function warmAudio(uri) {
  if (!uri?.startsWith("spotify:track:") || uri === audio.uri || warming.has(uri)) return;
  const have = audioCache.get(uri);
  if (have && !have.synthetic) return;
  warming.add(uri);
  try {
    let data = await analysisDb.get(uri);
    if (!data && typeof S.getAudioData === "function") {
      data = shape(await Promise.race([S.getAudioData(uri), new Promise((_, rej) => setTimeout(rej, 8000))]));
      if (data) analysisDb.put(uri, data);
    }
    // läuft der Song inzwischen selbst, hat loadAudio das Sagen
    if (data && audio.uri !== uri) audioCache.set(uri, data);
  } catch {}
  warming.delete(uri);
}
// neue Taktdaten da (echt oder geschätzt): Anzeige und Party nachziehen
const announce = () => document.dispatchEvent(new Event("mirage:audio"));
// Spotify hat keine Analyse: Ersatz aus Tempo-Quellen und Liedtext bauen (siehe estimate.js)
// Erst ein Entwurf ohne Liedtext (sobald das Tempo da ist), dann – falls der zeitgenaue Text noch etwas
// verbessert – die verfeinerte Schätzung. Party gleitet dabei weich hinüber (planswap.js).
async function fallback(uri) {
  const use = (est) => {
    if (!est || est === audio.data || audio.uri !== uri || (audio.data && !audio.data.synthetic)) return;
    audio.data = est;
    audioCache.set(uri, est);
    // lokale Datei: Tempo merken – beim nächsten Mal ohne Hörprobe und ohne Netz (localstore.js)
    if (isLocalUri(uri)) localFiles.noteTempo(uri, est);
    beat.sync();
    announce();
  };
  use(await estimateAnalysis(uri, use, () => audio.uri === uri).catch(() => null));
}
// 1.35: Tempo angetippt (clock.js → taptempo.js): die Schätzung des laufenden Songs mit dem neuen Tempo neu bauen.
// Nur bei geschätzten Takten – eine echte Analyse von Spotify bleibt unangetastet.
function reestimate() {
  if (audio.uri && audio.data?.synthetic) fallback(audio.uri);
}
// Spotify liefert die Analyse manchmal nicht (Zeitüberschreitung, Anfragelimit). Früher blieb der Song
// dann ganz ohne Taktdaten und die Welle lief „ins Blaue“ – jetzt noch dreimal nachfragen, solange er läuft.
const RETRY = [3000, 8000, 20000];
// Analysedaten sind nicht immer vollständig: fehlende oder kaputte Werte ersetzen, sonst
// schleicht sich NaN in den Visualizer und er bleibt bis zum Neuladen leer
function shape(d) {
  const num = (v, fb) => (Number.isFinite(v) ? v : fb);
  const ok = (x) => Number.isFinite(x?.start);
  const beats = (d?.beats || []).filter(ok);
  if (!beats.length) return null;
  const segs = (d.segments || []).filter(ok).map((s) => ({
    t: s.start,
    l: num(s.loudness_max, -20),
    p: s.pitches?.length === 12 && s.pitches.every(Number.isFinite) ? s.pitches : [],
    // Klangfarbe: timbre[1] = Helligkeit (Höhen, Becken, Synth-Leads) – der Party-Modus macht daraus Lichtschärfe
    b: num(s.timbre?.[1], 0),
    // timbre[2] = Flachheit (rauschig wie Snare/Clap/Becken), timbre[3] = Anschlag (hart wie Kick/Snare)
    f: num(s.timbre?.[2], 0),
    k: num(s.timbre?.[3], 0),
  }));
  // Tempo (Spotify-Analyse, sonst aus den Schlagabständen) und mittlere Lautheit des Songs –
  // der Party-Modus wählt daraus Stärke und Takt seiner Effekte und erkennt laute „Drops“
  const gaps = beats.slice(1, 200).map((b, i) => b.start - beats[i].start).filter((g) => g > 0.2 && g < 2).sort((a, b) => a - b);
  const bpm = Number(d.track?.tempo) || (gaps.length ? 60 / gaps[gaps.length >> 1] : 0);
  const avg = segs.length ? segs.reduce((n, s) => n + s.l, 0) / segs.length : -12;
  return {
    beats: beats.map((b) => ({ t: b.start, c: num(b.confidence, 1) })),
    bars: (d.bars || []).filter(ok).map((b) => ({ t: b.start })),
    // Abschnitte (Strophe, Refrain …) mit Tonart-Geschlecht: mode 1 = Dur, 0 = Moll
    sections: (d.sections || []).filter(ok).map((s) => ({ t: s.start, mode: num(s.mode, 1), l: num(s.loudness, -12), key: num(s.key, -1), tempo: num(s.tempo, 0), tc: num(s.tempo_confidence, 0) })),
    segs,
    bpm: Math.round(bpm),
    loud: Number(d.track?.loudness) || avg,
    avg,
  };
}
async function fetchAnalysis(uri, attempt) {
  let got = false;
  try {
    const data = shape(await Promise.race([S.getAudioData(uri), new Promise((_, rej) => setTimeout(rej, 8000))]));
    if (data) analysisDb.put(uri, data);
    if (data && audio.uri === uri) {
      audio.data = data;
      audioCache.set(uri, data);
      got = true;
      announce();
    }
  } catch {}
  beat.sync();
  // gleich beim ersten Fehlschlag die Schätzung starten – die Wiederholungen laufen weiter und ersetzen sie
  if (!got && audio.uri === uri && attempt === 0) fallback(uri);
  if (!got && audio.uri === uri && attempt < RETRY.length) {
    setTimeout(() => audio.uri === uri && (!audio.data || audio.data.synthetic) && fetchAnalysis(uri, attempt + 1), RETRY[attempt]);
  }
}

// 8 Bänder 0..1 für die Overlay-App (Tonhöhen-Verteilung × Lautstärke + Schlag)
function bands(sec) {
  const segs = audio.data?.segs;
  if (!segs?.length) return null;
  const s = segs[Math.max(seek(segs, sec, "t"), 0)];
  if (!s || s.p.length !== 12) return null;
  const loud = clamp((s.l + 38) / 38, 0, 1);
  const b = beat.read(sec);
  const out = [];
  for (let i = 0; i < 8; i++) {
    const f = (i / 7) * 11, lo = Math.floor(f), hi = Math.min(11, lo + 1);
    const p = s.p[lo] + (s.p[hi] - s.p[lo]) * (f - lo);
    out.push(Number(clamp((0.1 + p * 0.9) * (0.35 + loud * 0.65) + b * 0.2, 0, 1).toFixed(3)));
  }
  return out;
}

// 0..1: wie stark gerade ein Schlag nachklingt. Wird pro Bild direkt aus den Taktdaten gelesen
// (dust.js zeichnet den Puls im Hintergrund-Canvas) – keine eigene Schleife, keine Timer.
const beat = (() => {
  let on = false;
  function read(sec) {
    const bs = audio.data?.beats;
    if (!bs) return 0;
    const i = seek(bs, sec, "t");
    if (i < 0) return 0;
    const since = sec - bs[i].t;
    return Math.pow(clamp(1 - since / 0.32, 0, 1), 2) * clamp(0.4 + bs[i].c, 0, 1);
  }
  const now = () => (PLR.getProgress() || 0) / 1000;
  function sync() {
    on = cfg.beat && !calmNow() && !!audio.data && root.classList.contains("mirage-playing");
    root.classList.toggle("mirage-beat", on);
  }
  return { sync, read, get level() { return on ? read(now()) : 0; } };
})();
// „Bewegung reduzieren“ im System umgeschaltet: der Puls im Takt folgt sofort
motionMq?.addEventListener?.("change", () => beat.sync());

export { audio, loadAudio, warmAudio, beat, bands, shape, reestimate };
