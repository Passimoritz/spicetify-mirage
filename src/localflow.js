import { identityOf, rankMatches, isLocalUri, norm, DUR_TIGHT } from "./localid.js";

/* ---------------------------------------------------------------- Lokale Dateien: Ablauf der Zuordnung */
// Ohne Browser und ohne Spotify (Unit-Tests reichen falsche Quellen herein). Je lokaler Datei EIN Ablauf:
//   Gedächtnis (localstore.js) → Spotify-Zwilling → iTunes / Deezer → nichts (dann zeichnet Mirage ein Cover).
// Der Zwilling ist der wertvollste Treffer: derselbe Song in Spotifys Katalog bringt Cover, Taktanalyse,
// Canvas und Spotifys Liedtext mit. Nur sichere Treffer zählen (localid.js); was die Nutzerin ablehnt, bleibt
// abgelehnt. Ist „Lokale Dateien online ergänzen“ aus, geht keine einzige Anfrage raus.
//
// deps: { store, cfg, net: { spotify(q), itunes(title, artist), deezer(title, artist), deezerTrack(id), deezerAlbum(id) },
//         emit(uri), thumb(url) → data-URL, now() }
// Jede net-Funktion liefert eine Liste von Kandidaten oder null („keine Antwort“ – dann gilt „nichts gefunden“ nicht
// als Ergebnis und wird nicht gemerkt).

const within = (p, ms, fb = null) => Promise.race([Promise.resolve(p).catch(() => fb), new Promise((r) => setTimeout(() => r(fb), ms))]);
const MEM = 300;
// so nah muss die Länge des Zwillings liegen, damit auch sein Taktraster gilt (sonst nur Tempo, Tonart, Cover)
const GRID_TOL = 2;

function createLocalFlow({ store, cfg, net, emit = () => {}, thumb = async () => "", now = Date.now }) {
  const files = new Map();
  const touch = (uri) => {
    const st = files.get(uri);
    if (!st) return null;
    files.delete(uri);
    files.set(uri, st);
    return st;
  };
  // Stand je Datei: id (saubere Angaben), rec (Gedächtnis), state, job (laufender Ablauf)
  function entry(uri, item) {
    let st = touch(uri);
    if (!st) {
      const id = identityOf(uri, item);
      if (!id) return null;
      let done;
      st = { uri, id, rec: null, loaded: false, fresh: false, state: "new", job: null, thumb: "", rev: 0, xJob: null, twinP: null };
      st.twinP = new Promise((r) => (done = r));
      st.twinDone = done;
      files.set(uri, st);
      if (files.size > MEM) files.delete(files.keys().next().value);
    } else if (item?.metadata?.title && !st.loaded && !st.job) {
      // der Player meldet inzwischen mehr als die Adresse hergab
      st.id = identityOf(uri, item) || st.id;
    }
    return st;
  }
  const bump = (st) => {
    st.rev++;
    emit(st.uri);
  };
  const save = (st) => store.put(st.uri, st.rec);
  const rejOf = (st) => st.rec?.rej || [];
  const base = (st) => ({ id: { title: st.id.title, artist: st.id.artist, album: st.id.album, sec: st.id.sec }, rej: rejOf(st), est: st.rec?.est || null, x: st.rec?.x || null, off: false });
  const fromHit = (src, h) => ({ src, id: String(h.id), title: h.title || "", artist: h.artist || h.artists?.[0] || "", album: h.album || "", year: h.year || "", cover: h.cover || "", genre: h.genre || "", preview: h.preview || "", twin: src === "spotify" ? h.uri || "" : "", artistUri: h.artistUri || "", dd: h.dd ?? -1, score: Math.round((h.score || 0) * 100) / 100 });
  const query = (id) => [id.artist, id.title].filter(Boolean).join(" ");

  // iTunes und Deezer: Genre, Hörprobe, Tempo, Lautheit – und ein Cover, falls es keinen Zwilling gibt.
  // Einmal je Datei, das Ergebnis bleibt im Gedächtnis (rec.x). → { x, answered }
  async function lookups(st) {
    const id = st.id, rej = rejOf(st);
    let answered = false, it = null, dz = null;
    const [il, dl] = await Promise.all([within(net.itunes(id.title, id.artist), 9000), within(net.deezer(id.title, id.artist), 9000)]);
    if (il) {
      answered = true;
      const hit = rankMatches(id, il, rej, "itunes")[0];
      if (hit) it = { id: String(hit.id), title: hit.title, artist: hit.artist, album: hit.album || "", year: hit.year || "", cover: hit.cover || "", genre: hit.genre || "", preview: hit.preview || "", dd: hit.dd, score: hit.score };
    }
    if (dl) {
      answered = true;
      const hit = rankMatches(id, dl, rej, "deezer")[0];
      if (hit) {
        const t = await within(net.deezerTrack(hit.id), 5000);
        const albumId = t?.album?.id || hit.albumId;
        const alb = albumId ? await within(net.deezerAlbum(albumId), 5000) : null;
        dz = {
          id: String(hit.id), title: hit.title, artist: hit.artist, album: hit.album || "", cover: hit.cover || "", preview: t?.preview || hit.preview || "",
          bpm: Number(t?.bpm) > 40 ? Number(t.bpm) : 0, gain: t?.gain !== undefined && Number.isFinite(Number(t.gain)) ? Number(t.gain) : null,
          genres: (alb?.genres?.data || []).map((g) => String(g.name || "")).filter(Boolean), isrc: String(t?.isrc || ""), year: String(t?.release_date || "").slice(0, 4), dd: hit.dd, score: hit.score,
        };
      }
    }
    return { x: { it, dz, at: now() }, answered };
  }

  async function run(st, force) {
    // 1. Gedächtnis
    if (!st.loaded) {
      const got = await within(store.get(st.uri), 600);
      st.loaded = true;
      st.rec = got?.v || null;
      st.fresh = !!got?.fresh;
      if (st.rec?.m?.cover) st.thumb = await within(store.thumb(st.uri), 400, "");
    }
    const online = !!cfg.localOnline;
    const settle = (state) => {
      st.state = state;
      st.twinDone();
      bump(st);
      return st;
    };
    if (st.rec?.off) return settle("unlinked");
    // Schalter aus: nur, was schon im Gedächtnis liegt – keine Anfrage
    if (!online) return settle(st.rec?.m ? "matched" : "local");
    if (st.rec?.m && st.fresh && !force) return settle("matched");
    if (st.rec?.none && st.fresh && !force) return settle("none");
    if (norm(st.id.title).length < 2) return settle("none");
    // eine abgelaufene Zuordnung bleibt stehen, während im Hintergrund neu gesucht wird
    if (st.rec?.m) {
      st.state = "matched";
      st.twinDone();
    } else st.state = "searching";
    bump(st);
    let answered = false, m = null;
    const prevCover = st.rec?.m?.cover || "";
    // 2. Spotify-Zwilling
    const sp = await within(net.spotify(query(st.id)), 9000);
    if (sp) {
      answered = true;
      const hit = rankMatches(st.id, sp, rejOf(st), "spotify")[0];
      if (hit) m = fromHit("spotify", hit);
    }
    if (m && !st.rec?.m) {
      // gleich zeigen (Cover, Taktdaten warten darauf), die übrigen Quellen fragt erst, wer sie braucht
      st.rec = { ...base(st), m, none: false, at0: now() };
      st.state = "matched";
      st.twinDone();
      bump(st);
    }
    // 3. iTunes und Deezer – nur mit „Genre online nachschlagen“
    let x = st.rec?.x || null;
    if (!m && cfg.partyOnline) {
      const got = await lookups(st);
      answered ||= got.answered;
      x = got.answered ? got.x : x;
      // Deezer kennt die ISRC der Aufnahme: damit findet Spotifys Suche den Zwilling auch bei anders geschriebenem Titel
      if (x?.dz?.isrc && !m) {
        const byIsrc = await within(net.spotify("isrc:" + x.dz.isrc), 6000);
        const twin = (byIsrc || []).find((c) => !rejOf(st).includes("spotify:" + c.id) && st.id.sec > 0 && Math.abs((c.sec || 0) - st.id.sec) <= DUR_TIGHT);
        if (twin) m = fromHit("spotify", { ...twin, dd: Math.abs(twin.sec - st.id.sec), score: 0.95 });
      }
      if (!m && x?.it?.cover) m = fromHit("itunes", x.it);
      if (!m && x?.dz?.cover) m = fromHit("deezer", x.dz);
    }
    if (m) {
      if (!m.genre) m.genre = x?.it?.genre || x?.dz?.genres?.[0] || "";
      if (!m.year) m.year = x?.it?.year || x?.dz?.year || "";
      const changed = m.cover !== prevCover || !st.thumb;
      st.rec = { ...base(st), x, m, none: false, at0: now() };
      st.fresh = true;
      st.state = "matched";
      save(st);
      if (changed) {
        st.thumb = "";
        // Vorschaubild fürs nächste Mal (und für offline) – im Hintergrund
        if (m.cover) thumb(m.cover).then((d) => {
          if (!d || st.rec?.m?.cover !== m.cover) return;
          st.thumb = d;
          store.putThumb(st.uri, d);
        }).catch(() => {});
      }
    } else if (answered) {
      st.rec = { ...base(st), x, m: null, none: true, at0: now() };
      st.fresh = true;
      st.state = "none";
      st.thumb = "";
      save(st);
      store.putThumb(st.uri, "");
    } else {
      // keine Quelle hat geantwortet (offline): was da war, bleibt; nichts wird als „gibt es nicht“ gemerkt
      st.state = st.rec?.m ? "matched" : "offline";
    }
    st.twinDone();
    bump(st);
    return st;
  }
  // Ablauf starten (oder den laufenden liefern). Blockiert nichts: wer nicht wartet, bekommt später emit(uri).
  function prepare(item, force = false) {
    const uri = item?.uri;
    if (!isLocalUri(uri)) return Promise.resolve(null);
    const st = entry(uri, item);
    if (!st) return Promise.resolve(null);
    if (!st.job || force) {
      const job = (st.job || Promise.resolve()).then(() => run(st, force)).catch(() => {
        st.state = st.rec?.m ? "matched" : "none";
        st.twinDone();
        return st;
      });
      st.job = job;
    }
    return st.job;
  }

  /* ---- Auskunft (sofort, ohne zu warten) */
  const get = (uri) => files.get(uri) || null;
  const stateOf = (uri) => {
    const st = get(uri);
    return st ? { state: st.state, match: st.rec?.m || null, id: st.id, rev: st.rev, loaded: st.loaded, thumb: st.thumb } : null;
  };
  const twinNow = (uri) => get(uri)?.rec?.m?.twin || "";
  // Zwilling abwarten (höchstens ms): { uri, tight } oder null. tight = Länge fast gleich, das Taktraster passt.
  async function twin(uri, ms = 6000) {
    const st = get(uri);
    if (!st) return null;
    await within(st.twinP, ms);
    const m = st.rec?.m;
    return m?.twin ? { uri: m.twin, tight: m.dd >= 0 && m.dd <= GRID_TOL } : null;
  }
  // Genre, Hörprobe, Tempo aus iTunes/Deezer für sources.js: { it, dz } oder null. Fragt nur, wenn beide Schalter an
  // sind, und nur einmal je Datei (danach aus dem Gedächtnis).
  function extras(uri) {
    const st = get(uri);
    if (!st) return Promise.resolve(null);
    if (!st.job) prepare({ uri });
    return (st.xJob ||= (async () => {
      await st.job;
      if (st.rec?.off) return null;
      if (st.rec?.x) return st.rec.x;
      if (!cfg.localOnline || !cfg.partyOnline || norm(st.id.title).length < 2) return null;
      const got = await lookups(st);
      if (!got.answered) {
        // beim nächsten Mal noch einmal versuchen
        st.xJob = null;
        return null;
      }
      st.rec = { ...(st.rec || { ...base(st), m: null, none: false, at0: 0 }), x: got.x };
      if (st.rec.m && !st.rec.m.genre) st.rec.m.genre = got.x.it?.genre || got.x.dz?.genres?.[0] || "";
      if (st.rec.m && !st.rec.m.year) st.rec.m.year = got.x.it?.year || got.x.dz?.year || "";
      save(st);
      bump(st);
      return got.x;
    })());
  }

  /* ---- Eingriffe der Nutzerin */
  // „Falscher Song“: diesen Treffer nie wieder, den nächsten sicheren versuchen (oder keinen)
  function reject(uri) {
    const st = get(uri);
    if (!st?.rec?.m) return Promise.resolve(st);
    const m = st.rec.m, x = st.rec.x;
    const rej = [...new Set([...rejOf(st), m.src + ":" + m.id, x?.it ? "itunes:" + x.it.id : "", x?.dz ? "deezer:" + x.dz.id : ""].filter(Boolean))].slice(-40);
    st.rec = { ...base(st), rej, x: null, m: null, none: false, at0: 0 };
    st.thumb = "";
    st.xJob = null;
    st.fresh = false;
    store.putThumb(uri, "");
    save(st);
    return prepare({ uri }, true);
  }
  // „Zuordnung entfernen“: diese Datei bleibt ohne Treffer (gezeichnetes Cover), bis man wieder sucht
  function unlink(uri) {
    const st = get(uri);
    if (!st) return Promise.resolve(null);
    st.rec = { ...base(st), x: null, m: null, none: false, off: true, at0: now() };
    st.thumb = "";
    st.xJob = null;
    store.putThumb(uri, "");
    save(st);
    return prepare({ uri }, true);
  }
  // „Zuordnung suchen“: Ablehnungen vergessen und von vorn
  function relink(uri) {
    const st = get(uri);
    if (!st) return Promise.resolve(null);
    st.rec = { ...base(st), rej: [], x: null, m: null, none: false, off: false, at0: 0 };
    st.fresh = false;
    st.xJob = null;
    save(st);
    return prepare({ uri }, true);
  }
  // Tempo der Schätzung merken (estimate.js): beim nächsten Mal ohne Hörprobe und ohne Netz sofort da.
  // Ein bloßer Richtwert („120?“) wird nicht gemerkt.
  function noteTempo(uri, est) {
    const st = get(uri);
    if (!st?.loaded || !est?.bpm || !est.bpmSrc || est.bpmSrc === "guess") return;
    const old = st.rec?.est;
    if (old && old.bpm === est.bpm && old.src === est.bpmSrc) return;
    st.rec = { ...(st.rec || { ...base(st), m: null, none: false, at0: 0 }), est: { bpm: est.bpm, src: est.bpmSrc, sound: est.sound || null, feat: est.feat || null, loud: Number.isFinite(est.loud) ? est.loud : null } };
    save(st);
  }
  const kept = (uri) => get(uri)?.rec?.est || null;
  async function clearAll() {
    await store.clear();
    const uris = [...files.keys()];
    files.clear();
    return uris;
  }
  // nur den Arbeitsspeicher leeren (Schalter umgelegt): beim nächsten Mal wird neu entschieden
  const forget = () => files.clear();
  return { forget, prepare, get, stateOf, twin, twinNow, extras, reject, unlink, relink, noteTempo, kept, clearAll, entry };
}

export { createLocalFlow, GRID_TOL };
