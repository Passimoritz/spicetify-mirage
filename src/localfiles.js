import { S, loadImage } from "./core.js";
import { cfg, schemePalette } from "./config.js";
import { currentItem, toHttp, setLocalHooks } from "./player.js";
import { isLocalUri, identityOf, norm, parseLocalUri } from "./localid.js";
import { localHints } from "./localhints.js";
import { familyOf } from "./genres.js";
import { createLocalStore } from "./localstore.js";
import { createLocalFlow } from "./localflow.js";
import { coverUrl } from "./localcover.js";

/* ---------------------------------------------------------------- Lokale Dateien */
// Spotify spielt eigene Dateien („spotify:local:…“) ohne alles, was Mirage sonst nutzt: keine Taktanalyse, meist
// kein Cover, kein Genre, kein Canvas, kein eigener Liedtext. Dieses Modul gibt ihnen das zurück:
//   - saubere Angaben aus Adresse und Dateiname (localid.js)
//   - eine Zuordnung zum selben Song bei Spotify (Zwilling: Cover, Taktanalyse, Canvas, Liedtext), sonst bei
//     iTunes/Deezer (Cover, Genre, Hörprobe fürs Tempo) – Ablauf in localflow.js, Gedächtnis in localstore.js
//   - sonst ein gezeichnetes Cover (localcover.js), damit Farben, Hintergrund und Visualizer etwas haben
// Die anderen Module merken davon wenig: covers(), titleOf() und artistOf() (player.js) liefern für lokale Dateien
// die ergänzten Werte, sources.js bekommt Genre und Hörprobe, audio.js die Analyse des Zwillings.
// Ändert sich etwas (Zuordnung gefunden, abgelehnt, entfernt), meldet es das Ereignis „mirage:local“.
//
// Was die echte Spotify-App (1.2.x, xpui) dafür hergibt – nachgelesen im Code der App:
//   - Bild: „spotify:localfileimage:<Rest der Adresse>“ (nicht der Dateipfad). Die App setzt diese Adresse für
//     JEDE lokale Datei ein, auch ohne eingebettetes Bild – ob eines kommt, zeigt erst der Ladeversuch.
//   - Dateipfad: LocalFilesAPI._client.getLocalFilePath({ uri }) gibt ihn heraus, aber die Seite (https) darf
//     file:// nicht lesen. Der Ton läuft im nativen Player, nicht in einem <audio> der Seite – einen Abgriff
//     für eine eigene Analyse gibt es also nicht. (Ein Dienst „DesktopMediaFileAccess.ReadFileChunk“ ist im Code
//     beschrieben, wird von der App selbst aber nirgends aufgerufen: nicht prüfbar, darum nicht benutzt.)

const within = (p, ms, fb = null) => Promise.race([Promise.resolve(p).catch(() => fb), new Promise((r) => setTimeout(() => r(fb), ms))]);
const json = (r) => (typeof r === "string" ? JSON.parse(r) : r);

/* ---- Quellen: nur Titel und Künstler gehen raus */
// Bilder nur von diesen Servern (Spotify, Apple, Deezer) – was eine Antwort sonst nennt, wird nicht geladen
const IMG_OK = /^https:\/\/(?:i\.scdn\.co\/image\/[\w]+|[\w-]+\.mzstatic\.com\/[\w\-./%]+|[\w-]+\.dzcdn\.net\/[\w\-./%]+)$/;
const AUDIO_OK = /^https:\/\/[\w.-]+\.(?:dzcdn\.net|apple\.com)\//;
const img = (u) => (IMG_OK.test(String(u || "")) ? u : "");
const audioUrl = (u) => (AUDIO_OK.test(String(u || "")) ? u : "");
// größtes Bild bis 700 px Kante (640er von Spotify)
const bestCover = (list) => {
  const s = (list || []).filter((x) => x?.url).sort((a, b) => (b.width || 0) - (a.width || 0));
  return img((s.find((x) => (x.width || 0) <= 700 && (x.width || 0) >= 300) || s[0])?.url);
};
const fromGql = (d) => ({
  id: d.uri.split(":")[2], uri: d.uri, title: d.name || "",
  artists: (d.artists?.items || []).map((a) => a?.profile?.name || "").filter(Boolean),
  artist: d.artists?.items?.[0]?.profile?.name || "", artistUri: d.artists?.items?.[0]?.uri || "",
  album: d.albumOfTrack?.name || "", sec: Math.round((Number(d.duration?.totalMilliseconds) || 0) / 1000),
  cover: bestCover(d.albumOfTrack?.coverArt?.sources),
});
const fromApi = (t) => ({
  id: t.id || String(t.uri || "").split(":")[2] || "", uri: t.uri || "spotify:track:" + t.id, title: t.name || "",
  artists: (t.artists || []).map((a) => a?.name || "").filter(Boolean), artist: t.artists?.[0]?.name || "", artistUri: t.artists?.[0]?.uri || "",
  album: t.album?.name || "", sec: Math.round((Number(t.duration_ms) || 0) / 1000), cover: bestCover(t.album?.images), year: String(t.album?.release_date || "").slice(0, 4),
});
const SEARCH_VARS = (q) => ({ searchTerm: q, offset: 0, limit: 20, numberOfTopResults: 20, includeAudiobooks: false, includeArtistHasConcertsField: false, includePreReleases: false, includeAlbumPreReleases: false, includeAuthors: false, includeEpisodeContentRatingsV2: false });
// Spotifys eigene Suche (wie bei den Songwünschen, live.js): erst die Schnellsuche über GraphQL, sonst die Web-API.
// → Kandidaten oder null, wenn keine der beiden antwortet
async function searchSpotify(q) {
  let answered = false;
  for (const name of ["searchModalResults", "searchTracks"]) {
    const def = S.GraphQL?.Definitions?.[name];
    if (!def || !S.GraphQL?.Request) continue;
    try {
      const sv = (await within(S.GraphQL.Request(def, SEARCH_VARS(q)), 4000))?.data?.searchV2;
      if (!sv) continue;
      answered = true;
      const list = [...(sv.topResultsV2?.itemsV2 || []), ...(sv.tracksV2?.items || [])].map((x) => x?.item?.data).filter((d) => d?.uri?.startsWith("spotify:track:")).map(fromGql);
      if (list.length) return list;
    } catch {}
  }
  try {
    const r = json(await within(S.CosmosAsync.get(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=10`), 4000));
    if (Array.isArray(r?.tracks?.items)) return r.tracks.items.filter((t) => t && (t.id || t.uri)).map(fromApi);
  } catch {}
  return answered ? [] : null;
}
async function getJson(url, ms = 5000) {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    const res = await fetch(url, { signal: ctl.signal });
    clearTimeout(timer);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}
async function cosmos(url) {
  try {
    return json(await within(S.CosmosAsync.get(url), 5000));
  } catch {
    return null;
  }
}
// iTunes-Suche (erst im eigenen Land, dann in den USA) – wie sources.js
async function searchItunes(title, artist) {
  const region = (navigator.languages || [navigator.language]).map((l) => String(l).split("-")[1]).find((r) => /^[A-Z]{2}$/i.test(r || ""));
  let out = null;
  for (const country of [...new Set([region || "DE", "US"].map((c) => c.toUpperCase()))]) {
    const res = await getJson(`https://itunes.apple.com/search?media=music&entity=song&limit=10&country=${country}&term=${encodeURIComponent((title + " " + artist).trim())}`);
    if (!Array.isArray(res?.results)) continue;
    out = (out || []).concat(res.results.map((r) => ({
      id: r.trackId, title: r.trackName || "", artist: r.artistName || "", album: r.collectionName || "", sec: Math.round((Number(r.trackTimeMillis) || 0) / 1000),
      cover: img(String(r.artworkUrl100 || "").replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, "/600x600bb.jpg")), genre: r.primaryGenreName || "", preview: audioUrl(r.previewUrl), year: String(r.releaseDate || "").slice(0, 4),
    })));
    if (out.length) break;
  }
  return out;
}
// Deezer schickt keine CORS-Kopfzeilen: über Spotifys Proxy (wie sources.js)
async function searchDeezer(title, artist) {
  const res = await cosmos(`https://api.deezer.com/search?q=${encodeURIComponent((artist + " " + title).trim())}&limit=8`);
  if (!Array.isArray(res?.data)) return null;
  return res.data.map((h) => ({ id: h.id, title: h.title || "", artist: h.artist?.name || "", album: h.album?.title || "", albumId: h.album?.id || 0, sec: Number(h.duration) || 0, cover: img(h.album?.cover_xl || h.album?.cover_big), preview: audioUrl(h.preview) }));
}
const ID_OK = (id) => /^\d{1,15}$/.test(String(id));
const net = {
  spotify: searchSpotify,
  itunes: searchItunes,
  deezer: searchDeezer,
  deezerTrack: async (id) => {
    const t = ID_OK(id) ? await cosmos(`https://api.deezer.com/track/${id}`) : null;
    return t ? { ...t, preview: audioUrl(t.preview) } : null;
  },
  deezerAlbum: (id) => (ID_OK(id) ? cosmos(`https://api.deezer.com/album/${id}`) : Promise.resolve(null)),
};
// kleines Vorschaubild (192 px) als data-URL: steht beim nächsten Mal sofort da, auch ohne Netz
async function makeThumb(url) {
  const im = await loadImage(url, true);
  if (!im) return "";
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 192;
    c.getContext("2d").drawImage(im, 0, 0, 192, 192);
    return c.toDataURL("image/jpeg", 0.82);
  } catch {
    return "";
  }
}

let store = null;
try {
  store = createLocalStore(indexedDB);
} catch {}
// ohne IndexedDB: ein Speicher, der nichts behält
store ||= { get: async () => null, put: async () => false, drop: async () => {}, thumb: async () => "", putThumb: async () => {}, all: async () => [], clear: async () => true, prune: async () => {} };
const announce = (uri) => {
  try {
    document.dispatchEvent(new CustomEvent("mirage:local", { detail: { uri } }));
  } catch {}
};
const flow = createLocalFlow({ store, cfg, net, emit: announce, thumb: makeThumb });

/* ---- Cover: eingebettet → zugeordnet → gezeichnet */
// Bild, das Spotify selbst für die Datei nennt (eingebettetes Cover)
const ownImage = (item) => {
  const m = item?.metadata || {};
  return toHttp(m.image_xlarge_url || m.image_large_url || m.image_url || item?.images?.[0]?.url || "");
};
// uri → true (lädt), false (lädt nicht), fehlt = noch nicht probiert. Auch: Cover der Zuordnung, das gerade nicht lädt.
const probed = new Map();
function probe(key, url, uri) {
  if (probed.has(key)) return;
  probed.set(key, undefined);
  if (probed.size > 400) probed.delete(probed.keys().next().value);
  loadImage(url).then((im) => {
    probed.set(key, !!im && (im.naturalWidth || 1) > 1);
    announce(uri);
  });
}
const drawn = (st) => {
  // Schrift des Themes (gilt für ganz Spotify, fonts.js setzt sie am body)
  let font = "sans-serif";
  try {
    font = getComputedStyle(document.body).fontFamily || font;
  } catch {}
  const name = norm(st.id.title) + "|" + norm(st.id.artist);
  // 1.35: Genre-Familie und Tempo aus Ordner und Namen (localhints.js) lenken Stil und Rhythmus des Bildes – nur diese
  // festen Hinweise, nicht die spätere Schätzung: dieselbe Datei behält so immer dasselbe Bild
  const h = hintDone.get(st.uri);
  const text = { title: st.id.show || st.id.title, artist: st.id.artist, family: coverFamily(h?.genre), bpm: h?.bpm || 0 };
  const url = coverUrl(name.length > 1 ? name : st.uri, schemePalette(), text, font);
  return url ? { small: url, big: url } : null;
};
// Für covers() in player.js. null = Spotifys eigenes Bild nehmen (eingebettetes Cover).
function coverOf(item) {
  const uri = item?.uri;
  const st = flow.entry(uri, item);
  if (!st) return null;
  if (!st.job) flow.prepare(item);
  const own = ownImage(item);
  if (own) {
    const ok = probed.get(uri);
    if (ok === undefined) probe(uri, own, uri);
    // lädt (oder wird gerade probiert): das Bild aus der Datei geht vor allem anderen
    if (ok !== false) return null;
  }
  // Gedächtnis noch nicht gelesen (wenige Millisekunden): lieber kurz nichts als ein Bild, das gleich wieder geht
  if (!st.loaded) return { small: "", big: "" };
  // dasselbe für die Hinweise aus Ordner und Namen (höchstens 2 s): sie bestimmen den Stil des gezeichneten Bildes
  if (!hintDone.has(uri)) {
    hints(uri).then(() => announce(uri), () => {});
    if (!st.rec?.m?.cover) return { small: "", big: "" };
  }
  const m = st.rec?.m;
  if (m?.cover) {
    // Schalter aus: kein Bild aus dem Netz – nur, was schon auf dem Gerät liegt
    if (!cfg.localOnline) return st.thumb ? { small: st.thumb, big: st.thumb } : drawn(st);
    const live = probed.get(m.cover);
    if (live === undefined) probe(m.cover, m.cover, uri);
    // ohne Netz: das gemerkte Vorschaubild, sonst das gezeichnete
    if (live === false) return st.thumb ? { small: st.thumb, big: st.thumb } : drawn(st);
    return { small: st.thumb || m.cover, big: m.cover };
  }
  return drawn(st);
}
// Anzeige-Namen: Dateinamen-Reste weg („01 - Künstler - Titel (Official Video).mp3“ → Titel / Künstler)
function namesOf(item) {
  const st = flow.entry(item?.uri, item);
  if (!st) return null;
  return { title: st.id.show || st.id.title, artist: st.id.artist ? st.id.artists.join(", ") : "" };
}
setLocalHooks({ cover: coverOf, names: namesOf });

// Eintrag mit den sauberen Angaben (und dem Künstler des Zwillings) – für Quellen, die nach Titel und Künstler suchen
function effective(item) {
  if (!isLocalUri(item?.uri) || item._local) return item;
  const st = flow.entry(item.uri, item);
  if (!st) return item;
  const m = st.rec?.m;
  return { ...item, _local: true, metadata: { ...(item.metadata || {}), title: st.id.title, artist_name: st.id.artist, album_title: st.id.album || m?.album || "", duration: String((st.id.sec || 0) * 1000), artist_uri: m?.artistUri || "" } };
}
// Hörprobe, Tempo und Genre im Format von sources.js
async function sourceInfo(uri, kind) {
  const x = await flow.extras(uri);
  if (!x) return null;
  if (kind === "itunes") return x.it ? { genre: x.it.genre || "", preview: audioUrl(x.it.preview) } : null;
  return x.dz ? { bpm: x.dz.bpm || 0, gain: x.dz.gain ?? null, preview: audioUrl(x.dz.preview), genres: x.dz.genres || [] } : null;
}
/* ---- 1.35: Genre und Tempo ohne Online-Treffer (localhints.js) */
// Dateipfad von Spotify (nur gelesen, nie geladen – die Seite darf file:// ohnehin nicht öffnen): seine Ordnernamen
// verraten oft das Genre („Musik\Techno\…“). Je Datei einmal gefragt; antwortet die App nicht, gilt der leere Pfad.
const paths = new Map();
function pathOf(uri) {
  if (paths.has(uri)) return paths.get(uri);
  const job = (async () => {
    try {
      const c = S.Platform?.LocalFilesAPI?._client || S.Platform?.LocalFilesAPI;
      const r = await within(Promise.resolve(c?.getLocalFilePath?.({ uri })), 2000, "");
      return String(r?.path || r?.filePath || (typeof r === "string" ? r : "") || "");
    } catch {
      return "";
    }
  })();
  paths.set(uri, job);
  if (paths.size > 200) paths.delete(paths.keys().next().value);
  return job;
}
const hintCache = new Map(), hintDone = new Map();
// Spielart → Bildfamilie von localcover.js (rave, rock, bass, chill, pop); unbekannt: "" (alle Stile)
const COVER_FAMILY = { electronic: "rave", rock: "rock", metal: "rock", urban: "bass", calm: "chill", jazz: "chill", classical: "chill", country: "chill", pop: "pop", latin: "pop", europe: "pop", asia: "pop", africa: "bass" };
const coverFamily = (key) => (key ? COVER_FAMILY[familyOf(key)] || "" : "");
// → { genre, genreWhy, genreName, bpm, bpmWhy } – rein lokal, ohne Netz
function hints(uri) {
  if (!isLocalUri(uri)) return Promise.resolve(null);
  if (hintCache.has(uri)) return hintCache.get(uri);
  const job = pathOf(uri).then((path) => {
    const st = flow.get(uri), id = st?.id || identityOf(uri) || {};
    const raw = parseLocalUri(uri) || {};
    const h = localHints({ path, file: path.split(/[\\/]/).pop() || raw.title || "", title: raw.title || id.title || "", album: id.album || raw.album || "" });
    // der gefundene Name („Deep House“) – Party gibt ihn wie ein Spotify-Genre an die Erkennung (genres.js)
    const out = { ...h, genreName: h.genreWhy ? h.genreWhy.slice(h.genreWhy.indexOf(":") + 1) : "" };
    hintDone.set(uri, out);
    if (hintDone.size > 200) hintDone.delete(hintDone.keys().next().value);
    return out;
  });
  hintCache.set(uri, job);
  if (hintCache.size > 200) hintCache.delete(hintCache.keys().next().value);
  return job;
}
// Keine Zuordnung zum Song, aber der Künstler ist bei Spotify bekannt: seine Genres. Nur mit „Lokale Dateien online
// ergänzen“, nur der Künstlername geht raus (wie bei der Suche nach dem Song), und nur ein Künstler mit GENAU diesem
// Namen zählt, der in den Treffern mindestens zweimal vorkommt und keinen Gleichnamigen neben sich hat.
const artistGenreCache = new Map();
function artistGenres(uri) {
  if (!cfg.localOnline || !isLocalUri(uri)) return Promise.resolve([]);
  const st = flow.get(uri), artist = st?.id?.artist || identityOf(uri)?.artist || "";
  // zugeordnet (Zwilling bei Spotify): dessen Künstler, ohne Suche
  const known = /^spotify:artist:\w+$/.test(st?.rec?.m?.artistUri || "") ? st.rec.m.artistUri : "";
  if (!artist && !known) return Promise.resolve([]);
  const key = known || norm(artist);
  if (artistGenreCache.has(key)) return artistGenreCache.get(key);
  const job = (async () => {
    let auri = known;
    if (!auri) {
      const list = (await searchSpotify(artist)) || [];
      const counts = new Map();
      for (const t of list) if (norm(t.artist) === key && t.artistUri) counts.set(t.artistUri, (counts.get(t.artistUri) || 0) + 1);
      const top = [...counts].sort((a, b) => b[1] - a[1])[0];
      if (!top || top[1] < 2 || counts.size > 1) return [];
      auri = top[0];
    }
    const id = auri.split(":")[2];
    const a = await cosmos(`https://api.spotify.com/v1/artists/${id}`);
    return Array.isArray(a?.genres) ? a.genres.map((g) => String(g).toLowerCase()).slice(0, 4) : [];
  })().catch(() => []);
  artistGenreCache.set(key, job);
  if (artistGenreCache.size > 100) artistGenreCache.delete(artistGenreCache.keys().next().value);
  return job;
}
// Genre-Namen für Party (wie Spotifys Künstler-Genres): erst der Hinweis aus Ordner/Name, dann die Genres des Künstlers
async function genreNames(uri) {
  const [h, ag] = await Promise.all([hints(uri).catch(() => null), within(artistGenres(uri), 6000, [])]);
  return [...new Set([h?.genreName?.toLowerCase(), ...(ag || [])].filter(Boolean))];
}

// Zeile für die Anzeige: Stand der Zuordnung
function status(uri) {
  const s = flow.stateOf(uri);
  if (!s) return null;
  const key = s.state === "matched" ? (s.match?.twin ? "lfTwin" : "lfMatched") : s.state === "searching" || s.state === "new" ? "lfSearching" : s.state === "unlinked" ? "lfUnlinked" : s.state === "local" ? "lfLocalOnly" : s.state === "offline" ? "lfOffline" : "lfNone";
  return { ...s, key };
}
const SRC_NAME = { spotify: "Spotify", itunes: "iTunes", deezer: "Deezer" };

const localFiles = {
  isLocal: isLocalUri,
  prepare: (item) => flow.prepare(item),
  // nächsten Song vorbereiten (song.js): Gedächtnis lesen, Zuordnung suchen, Bilder laden
  warm: (item) => {
    if (!isLocalUri(item?.uri)) return;
    flow.prepare(item).then(() => {
      const c = coverOf(item);
      if (c?.big) loadImage(c.big);
    });
  },
  status,
  effective,
  sourceInfo,
  // Zwilling nur mit eingeschaltetem „online ergänzen“: sonst ginge für Analyse, Canvas und Liedtext doch eine
  // Anfrage zu Spotify raus
  twin: (uri) => (cfg.localOnline ? flow.twin(uri) : Promise.resolve(null)),
  twinNow: (uri) => (cfg.localOnline ? flow.twinNow(uri) : ""),
  // ändert sich nur, wenn sich die Zuordnung ändert (Party plant dann neu – nicht bei jedem Zwischenstand)
  matchKey: (uri) => {
    const m = flow.get(uri)?.rec?.m;
    return m ? m.src + ":" + m.id : "";
  },
  kept: (uri) => flow.kept(uri),
  hints,
  // schon gelesene Hinweise ohne Warten (oder null)
  hintsNow: (uri) => hintDone.get(uri) || null,
  genreNames,
  noteTempo: (uri, est) => flow.noteTempo(uri, est),
  secOf: (uri) => flow.get(uri)?.id.sec || identityOf(uri)?.sec || 0,
  reject: (uri) => flow.reject(uri),
  unlink: (uri) => flow.unlink(uri),
  relink: (uri) => flow.relink(uri),
  count: async () => (await store.all()).length,
  // Schalter umgelegt: laufende Datei neu einordnen (das Gedächtnis auf der Platte bleibt)
  refresh() {
    flow.forget();
    probed.clear();
    const it = currentItem();
    if (isLocalUri(it?.uri)) flow.prepare(it);
    announce(it?.uri || "");
  },
  // „Zuordnungen lokaler Dateien löschen“: alles vergessen, die laufende Datei beginnt von vorn
  async clear() {
    await flow.clearAll();
    probed.clear();
    const it = currentItem();
    if (isLocalUri(it?.uri)) flow.prepare(it);
    announce(it?.uri || "");
  },
  SRC_NAME,
};

export { localFiles, isLocalUri, fromGql, fromApi, IMG_OK };
