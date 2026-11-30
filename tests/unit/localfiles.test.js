// node tests/unit/localfiles.test.js
// Lokale Dateien: Gedächtnis (localstore.js) und Ablauf der Zuordnung (localflow.js) mit falschen Quellen –
// Reihenfolge (Spotify-Zwilling → iTunes/Deezer → nichts), offline, Schalter aus (keine einzige Anfrage),
// Ablehnungen, „Zuordnung entfernen“, zweites Abspielen ohne Netz. Dazu: welche Adressen localfiles.js überhaupt
// anspricht und welche Bild-Server gelten.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { load } = require("./load.js");
const { createLocalStore, isFresh, surplus, FORMAT, KEEP_MATCH, KEEP_NONE } = load("localstore.js");
const { createLocalFlow } = load("localflow.js");

const DAY = 864e5;
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

// Winzige IndexedDB-Attrappe: zwei Stores („files“ mit Index „at“, „thumbs“), nur was der Speicher benutzt
function fakeIdb({ failPuts = 0 } = {}) {
  const stores = {};
  let fails = failPuts;
  const req = (fn) => {
    const r = {};
    setTimeout(() => {
      try {
        r.result = fn();
        r.onsuccess?.();
      } catch (e) {
        r.error = e;
        r.onerror?.();
      }
    }, 0);
    return r;
  };
  const make = (name) => {
    const rows = new Map();
    return (stores[name] = {
      rows,
      get: (k) => req(() => (rows.has(k) ? structuredClone(rows.get(k)) : undefined)),
      getAll: () => req(() => [...rows.values()].map((v) => structuredClone(v))),
      put: (v) => req(() => {
        if (name === "files" && fails-- > 0) throw new Error("QuotaExceededError");
        rows.set(v.k, structuredClone(v));
      }),
      delete: (k) => req(() => void rows.delete(k)),
      clear: () => req(() => void rows.clear()),
      index: () => ({ getAllKeys: () => req(() => [...rows.values()].sort((a, b) => a.at - b.at).map((x) => x.k)) }),
      createIndex: () => {},
    });
  };
  const db = { transaction: (n) => ({ objectStore: () => stores[n] }), createObjectStore: (n) => make(n), objectStoreNames: { contains: (n) => n in stores } };
  let opens = 0;
  return {
    stores,
    get opens() { return opens; },
    open: () => {
      opens++;
      // wie die echte IndexedDB: erst anlegen lassen, dann „offen“ melden
      const r = {};
      setTimeout(() => {
        r.result = db;
        r.onupgradeneeded?.();
        r.onsuccess?.();
      }, 0);
      return r;
    },
  };
}

const URI = "spotify:local:Die+Kometen:Sternstaub:Regen:240";
const ITEM = { uri: URI, metadata: { title: "Regen", artist_name: "Die Kometen", album_title: "Sternstaub", duration: "240000" } };
const SP_HIT = { id: "tw1", uri: "spotify:track:tw1", title: "Regen", artist: "Die Kometen", artists: ["Die Kometen"], artistUri: "spotify:artist:k1", album: "Sternstaub", sec: 240, cover: "https://i.scdn.co/image/abc" };
const SP_OTHER = { id: "tw2", uri: "spotify:track:tw2", title: "Regen", artist: "Die Kometen", artists: ["Die Kometen"], album: "Best of", sec: 243, cover: "https://i.scdn.co/image/def" };
const SP_LIVE = { id: "tw3", uri: "spotify:track:tw3", title: "Regen (Live)", artist: "Die Kometen", sec: 240, cover: "https://i.scdn.co/image/live" };
const IT_HIT = { id: 77, title: "Regen", artist: "Die Kometen", album: "Sternstaub", sec: 241, cover: "https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg", genre: "Rock", preview: "https://audio-ssl.itunes.apple.com/p.m4a", year: "1999" };
const DZ_HIT = { id: 55, title: "Regen", artist: "Die Kometen", album: "Sternstaub", albumId: 9, sec: 240, cover: "https://cdn-images.dzcdn.net/images/cover/x/1000x1000.jpg", preview: "https://cdnt-preview.dzcdn.net/p.mp3" };

// Aufbau eines Ablaufs mit falschen Quellen; calls = alles, was „ins Netz“ ging, in Reihenfolge
function setup({ idb = fakeIdb(), cfg = { localOnline: true, partyOnline: true }, spotify = () => [], itunes = () => [], deezer = () => [], track = () => null, album = () => null, clock = { t: 1e12 } } = {}) {
  const calls = [], emitted = [], thumbs = [];
  const spy = (name, fn) => async (...a) => {
    calls.push(name + ":" + a.join("|"));
    return fn(...a);
  };
  const store = createLocalStore(idb, { now: () => clock.t });
  const flow = createLocalFlow({
    store, cfg, now: () => clock.t, emit: (u) => emitted.push(u),
    thumb: async (url) => (thumbs.push(url), "data:image/jpeg;base64,THUMB"),
    net: { spotify: spy("spotify", spotify), itunes: spy("itunes", itunes), deezer: spy("deezer", deezer), deezerTrack: spy("dzTrack", track), deezerAlbum: spy("dzAlbum", album) },
  });
  return { flow, store, idb, cfg, calls, emitted, thumbs, clock };
}

(async () => {
  /* ---------------- Gedächtnis */
  assert.equal(isFresh({ m: {}, at0: 0 }, KEEP_MATCH - 1), true);
  assert.equal(isFresh({ m: {}, at0: 0 }, KEEP_MATCH + 1), false);
  assert.equal(isFresh({ m: null, none: true, at0: 0 }, KEEP_NONE - 1), true);
  assert.equal(isFresh({ m: null, none: true, at0: 0 }, KEEP_NONE + 1), false);
  assert.equal(isFresh({ off: true, at0: 0 }, 1e15), true, "„keine Zuordnung gewünscht“ läuft nie ab");
  assert.equal(isFresh(null, 0), false);
  assert.deepEqual(surplus(["a", "b", "c", "d"], 2), ["a", "b"]);
  assert.deepEqual(surplus(["a"], 2), []);
  {
    const idb = fakeIdb(), clock = { t: 1000 };
    const st = createLocalStore(idb, { now: () => clock.t, max: 3 });
    assert.equal(await st.get("x"), null);
    await st.put("a", { m: { cover: "c" }, at0: clock.t });
    assert.deepEqual((await st.get("a")).v.m, { cover: "c" });
    assert.equal((await st.get("a")).fresh, true);
    // abgelaufen: wird trotzdem geliefert, aber als alt
    clock.t += KEEP_MATCH + DAY;
    assert.equal((await st.get("a")).fresh, false);
    assert.ok((await st.get("a")).v.m, "alte Zuordnung bleibt lesbar");
    await tick();
    // Vorschaubild getrennt
    await st.putThumb("a", "data:x");
    assert.equal(await st.thumb("a"), "data:x");
    assert.equal(await st.thumb("fehlt"), "");
    // Grenze: die am längsten nicht gebrauchten fliegen – samt Vorschaubild
    for (const k of ["b", "c", "d", "e"]) {
      clock.t += 1000;
      await st.put(k, { m: null, none: true, at0: clock.t });
    }
    await st.prune();
    await tick();
    assert.deepEqual([...idb.stores.files.rows.keys()].sort(), ["c", "d", "e"]);
    assert.equal(await st.thumb("a"), "", "Vorschaubild geht mit dem Eintrag");
    // Zugriff rückt nach vorn (höchstens einmal am Tag geschrieben)
    clock.t += 2 * DAY;
    await st.get("c");
    await tick();
    clock.t += 1000;
    await st.put("f", { m: null, none: true, at0: clock.t });
    await st.prune();
    await tick();
    assert.deepEqual([...idb.stores.files.rows.keys()].sort(), ["c", "e", "f"], "c wurde gerade gebraucht und bleibt");
    assert.deepEqual((await st.all()).map((x) => x.uri).sort(), ["c", "e", "f"]);
    // anderes Format (spätere oder frühere Fassung): gilt als nicht vorhanden und wird entfernt
    idb.stores.files.rows.set("alt", { k: "alt", f: FORMAT + 1, v: { m: { cover: "x" } }, at: clock.t });
    assert.equal(await st.get("alt"), null);
    await tick();
    assert.equal(idb.stores.files.rows.has("alt"), false);
    assert.ok(!(await st.all()).some((x) => x.uri === "alt"));
    await st.clear();
    await tick();
    assert.equal(idb.stores.files.rows.size, 0);
    assert.equal(idb.stores.thumbs.rows.size, 0);
    assert.equal(idb.opens, 1, "die Datenbank wird einmal geöffnet");
  }
  // Speicher voll: aufräumen und noch einmal versuchen
  {
    const idb = fakeIdb({ failPuts: 1 });
    const st = createLocalStore(idb, { max: 4 });
    assert.equal(await st.put("a", { m: null, none: true, at0: 1 }), true);
    assert.ok(idb.stores.files.rows.has("a"));
  }
  // ohne IndexedDB: nichts wirft, nichts wird behalten
  {
    const st = createLocalStore({ open: () => { throw new Error("gesperrt"); } });
    assert.equal(await st.get("a"), null);
    assert.equal(await st.put("a", { m: null }), false);
    assert.deepEqual(await st.all(), []);
    assert.equal(await st.thumb("a"), "");
  }
  // bestehende Datenbank (spätere Version): vorhandene Stores werden nicht noch einmal angelegt
  {
    const idb = fakeIdb();
    await createLocalStore(idb).put("a", { m: null, none: true, at0: 1 });
    const st2 = createLocalStore(idb);
    assert.ok((await st2.get("a")).v, "Einträge überleben das erneute Öffnen");
  }

  /* ---------------- Ablauf */
  // 1) Spotify-Zwilling: gewinnt, die anderen Quellen werden gar nicht gefragt
  {
    const s = setup({ spotify: () => [SP_LIVE, SP_OTHER, SP_HIT], itunes: () => [IT_HIT], deezer: () => [DZ_HIT] });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "matched");
    assert.equal(st.rec.m.src, "spotify");
    assert.equal(st.rec.m.twin, "spotify:track:tw1", "gleiche Länge und gleiches Album schlägt den Sampler");
    assert.equal(st.rec.m.cover, "https://i.scdn.co/image/abc");
    assert.equal(st.rec.m.artistUri, "spotify:artist:k1");
    assert.deepEqual(s.calls, ["spotify:Die Kometen Regen"], "nur Titel und Künstler gehen raus, nur an Spotify");
    assert.deepEqual(await s.flow.twin(URI), { uri: "spotify:track:tw1", tight: true });
    assert.equal(s.flow.twinNow(URI), "spotify:track:tw1");
    assert.ok(s.emitted.includes(URI));
    await tick();
    assert.deepEqual(s.thumbs, ["https://i.scdn.co/image/abc"], "Vorschaubild fürs nächste Mal");
    assert.equal(await s.store.thumb(URI), "data:image/jpeg;base64,THUMB");
    assert.equal((await s.store.get(URI)).v.m.twin, "spotify:track:tw1");
    // Genre und Hörprobe erst, wenn jemand sie braucht (Party) – dann einmal, danach aus dem Gedächtnis
    const x = await s.flow.extras(URI);
    assert.equal(x.it.genre, "Rock");
    assert.equal(st.rec.m.genre, "Rock", "Genre wandert in die Zuordnung");
    const n = s.calls.length;
    await s.flow.extras(URI);
    assert.equal(s.calls.length, n, "zweite Frage ohne Anfrage");
    // zweites Abspielen (neue Sitzung, gleiches Gedächtnis): sofort da, keine Anfrage
    const again = setup({ idb: s.idb, spotify: () => { throw new Error("darf nicht gefragt werden"); } });
    const st2 = await again.flow.prepare(ITEM);
    assert.equal(st2.state, "matched");
    assert.equal(st2.thumb, "data:image/jpeg;base64,THUMB");
    assert.deepEqual(again.calls, []);
    assert.equal((await again.flow.extras(URI)).it.genre, "Rock");
    assert.deepEqual(again.calls, []);
  }
  // Zwilling mit spürbar anderer Länge: Cover ja, Taktraster nein
  {
    const s = setup({ spotify: () => [{ ...SP_HIT, sec: 245 }] });
    await s.flow.prepare(ITEM);
    assert.deepEqual(await s.flow.twin(URI), { uri: "spotify:track:tw1", tight: false });
  }
  // 2) kein Zwilling → iTunes und Deezer (Cover, Genre, Hörprobe, Tempo)
  {
    const s = setup({ spotify: () => [SP_LIVE], itunes: () => [IT_HIT], deezer: () => [DZ_HIT], track: () => ({ bpm: 128, gain: -9.5, preview: "https://cdnt-preview.dzcdn.net/t.mp3", album: { id: 9 } }), album: () => ({ genres: { data: [{ name: "Rock" }, { name: "Pop" }] } }) });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "matched");
    assert.equal(st.rec.m.src, "itunes");
    assert.equal(st.rec.m.twin, "");
    assert.equal(st.rec.m.genre, "Rock");
    assert.equal(st.rec.m.year, "1999");
    assert.equal(st.rec.x.dz.bpm, 128);
    assert.deepEqual(st.rec.x.dz.genres, ["Rock", "Pop"]);
    assert.equal(s.calls[0], "spotify:Die Kometen Regen", "Spotify zuerst");
    assert.deepEqual(s.calls.slice(1, 3).sort(), ["deezer:Regen|Die Kometen", "itunes:Regen|Die Kometen"]);
    assert.equal(await s.flow.twin(URI), null);
    // extras liefert dasselbe ohne neue Anfrage
    const n = s.calls.length;
    assert.equal((await s.flow.extras(URI)).dz.bpm, 128);
    assert.equal(s.calls.length, n);
  }
  // nur Deezer kennt den Song
  {
    const s = setup({ deezer: () => [DZ_HIT], track: () => ({}) });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.rec.m.src, "deezer");
    assert.equal(st.rec.m.cover, DZ_HIT.cover);
  }
  // ISRC von Deezer führt doch noch zum Zwilling (anders geschriebener Titel bei Spotify)
  {
    const s = setup({
      spotify: (q) => (q.startsWith("isrc:") ? [{ id: "tw9", uri: "spotify:track:tw9", title: "Regen (2004 Mix)", artist: "Die Kometen", sec: 241, cover: "https://i.scdn.co/image/isrc" }] : []),
      deezer: () => [DZ_HIT], track: () => ({ isrc: "DEX990400001" }),
    });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.rec.m.twin, "spotify:track:tw9");
    assert.ok(s.calls.includes("spotify:isrc:DEX990400001"));
    // ISRC-Treffer mit ganz anderer Länge gilt nicht
    const s2 = setup({ spotify: (q) => (q.startsWith("isrc:") ? [{ id: "tw9", uri: "spotify:track:tw9", title: "Regen", artist: "X", sec: 400 }] : []), deezer: () => [DZ_HIT], track: () => ({ isrc: "DEX990400001" }) });
    assert.equal((await s2.flow.prepare(ITEM)).rec.m.src, "deezer");
  }
  // 3) nirgends etwas: gemerkt für eine Woche, danach neu suchen
  {
    const s = setup({ spotify: () => [SP_LIVE] });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "none");
    assert.equal(st.rec.none, true);
    assert.equal(st.rec.m, null);
    assert.equal(await s.flow.twin(URI), null);
    const again = setup({ idb: s.idb, clock: s.clock });
    assert.equal((await again.flow.prepare(ITEM)).state, "none");
    assert.deepEqual(again.calls, [], "eine Woche lang keine neue Suche");
    s.clock.t += KEEP_NONE + DAY;
    const later = setup({ idb: s.idb, clock: s.clock, spotify: () => [SP_HIT] });
    assert.equal((await later.flow.prepare(ITEM)).state, "matched");
    assert.equal(later.calls.length, 1);
  }
  // 4) offline (keine Quelle antwortet): nichts wird als „gibt es nicht“ gemerkt
  {
    const s = setup({ spotify: () => null, itunes: () => null, deezer: () => null });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "offline");
    assert.equal(await s.store.get(URI), null);
    assert.equal(await s.flow.twin(URI), null);
    const again = setup({ idb: s.idb, spotify: () => [SP_HIT] });
    assert.equal((await again.flow.prepare(ITEM)).state, "matched", "beim nächsten Mal wird wieder gesucht");
    // Quellen, die werfen, zählen wie „keine Antwort“
    const bad = setup({ spotify: () => { throw new Error("x"); }, itunes: () => Promise.reject(new Error("y")), deezer: () => null });
    assert.equal((await bad.flow.prepare(ITEM)).state, "offline");
  }
  // offline mit Gedächtnis: die alte Zuordnung bleibt, auch abgelaufen
  {
    const s = setup({ spotify: () => [SP_HIT] });
    await s.flow.prepare(ITEM);
    await tick();
    s.clock.t += KEEP_MATCH + DAY;
    const off = setup({ idb: s.idb, clock: s.clock, spotify: () => null, itunes: () => null, deezer: () => null });
    const st = await off.flow.prepare(ITEM);
    assert.equal(st.state, "matched");
    assert.equal(st.rec.m.twin, "spotify:track:tw1");
    assert.ok(off.calls.length >= 1, "abgelaufen: es wurde nachgefragt");
    // abgelaufen und wieder online: aufgefrischt, die Zuordnung bleibt
    const on = setup({ idb: s.idb, clock: s.clock, spotify: () => [SP_HIT] });
    assert.equal((await on.flow.prepare(ITEM)).fresh, true);
  }
  // 5) Schalter aus: keine einzige Anfrage – weder Suche noch Hörprobe noch Vorschaubild
  {
    const s = setup({ cfg: { localOnline: false, partyOnline: true }, spotify: () => [SP_HIT], itunes: () => [IT_HIT], deezer: () => [DZ_HIT] });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "local");
    assert.equal(await s.flow.extras(URI), null);
    assert.equal(await s.flow.twin(URI), null);
    await tick();
    assert.deepEqual(s.calls, [], "Schalter aus: nichts geht raus");
    assert.deepEqual(s.thumbs, []);
    assert.equal(await s.store.get(URI), null, "und nichts wird als „nicht gefunden“ gemerkt");
    // was schon im Gedächtnis liegt, bleibt nutzbar – weiterhin ohne Anfrage
    const on = setup({ idb: s.idb, spotify: () => [SP_HIT] });
    await on.flow.prepare(ITEM);
    await tick();
    const off = setup({ idb: s.idb, cfg: { localOnline: false, partyOnline: true }, spotify: () => [SP_HIT] });
    const st2 = await off.flow.prepare(ITEM);
    assert.equal(st2.state, "matched");
    assert.equal(st2.thumb, "data:image/jpeg;base64,THUMB");
    assert.deepEqual(off.calls, []);
  }
  // „Genre online nachschlagen“ aus: nur Spotify wird gefragt, iTunes und Deezer nie
  {
    const s = setup({ cfg: { localOnline: true, partyOnline: false }, itunes: () => [IT_HIT], deezer: () => [DZ_HIT] });
    const st = await s.flow.prepare(ITEM);
    assert.equal(st.state, "none");
    assert.equal(await s.flow.extras(URI), null);
    assert.deepEqual(s.calls, ["spotify:Die Kometen Regen"]);
  }
  // 6) Ablehnen: nächster sicherer Treffer, dann die nächste Quelle, dann nichts – und es bleibt gemerkt
  {
    const s = setup({ spotify: () => [SP_HIT, SP_OTHER], itunes: () => [IT_HIT] });
    await s.flow.prepare(ITEM);
    assert.equal(s.flow.twinNow(URI), "spotify:track:tw1");
    let st = await s.flow.reject(URI);
    assert.equal(st.rec.m.twin, "spotify:track:tw2", "zweiter Kandidat");
    assert.deepEqual(st.rec.rej, ["spotify:tw1"]);
    st = await s.flow.reject(URI);
    assert.equal(st.rec.m.src, "itunes", "kein Spotify-Kandidat mehr: iTunes");
    st = await s.flow.reject(URI);
    assert.equal(st.state, "none");
    assert.equal(st.rec.m, null);
    assert.ok(["spotify:tw1", "spotify:tw2", "itunes:77"].every((k) => st.rec.rej.includes(k)));
    await tick();
    assert.equal(await s.store.thumb(URI), "", "Vorschaubild des abgelehnten Treffers ist weg");
    // neue Sitzung: die Ablehnungen gelten weiter
    s.clock.t += KEEP_NONE + DAY;
    const again = setup({ idb: s.idb, clock: s.clock, spotify: () => [SP_HIT, SP_OTHER], itunes: () => [IT_HIT] });
    assert.equal((await again.flow.prepare(ITEM)).state, "none");
    // „Zuordnung suchen“ vergisst sie
    const st3 = await again.flow.relink(URI);
    assert.equal(st3.rec.m.twin, "spotify:track:tw1");
    assert.deepEqual(st3.rec.rej, []);
  }
  // 7) „Zuordnung entfernen“: bleibt ohne Treffer, auch nächstes Mal, ohne Anfrage
  {
    const s = setup({ spotify: () => [SP_HIT] });
    await s.flow.prepare(ITEM);
    const st = await s.flow.unlink(URI);
    assert.equal(st.state, "unlinked");
    assert.equal(st.rec.m, null);
    assert.equal(await s.flow.twin(URI), null);
    assert.equal(await s.flow.extras(URI), null);
    await tick();
    s.clock.t += 400 * DAY;
    const again = setup({ idb: s.idb, clock: s.clock, spotify: () => [SP_HIT] });
    assert.equal((await again.flow.prepare(ITEM)).state, "unlinked");
    assert.deepEqual(again.calls, []);
    assert.equal((await again.flow.relink(URI)).state, "matched");
  }
  // 8) Tempo der Schätzung: gemerkt (nicht der bloße Richtwert), nächstes Mal sofort da
  {
    const s = setup({});
    await s.flow.prepare(ITEM);
    s.flow.noteTempo(URI, { bpm: 120, bpmSrc: "guess" });
    assert.equal(s.flow.kept(URI), null, "ein Richtwert wird nicht gemerkt");
    s.flow.noteTempo(URI, { bpm: 126, bpmSrc: "preview", loud: -7, sound: { loud: -9, density: 4, bpm: 126, conf: 0.6 }, feat: null });
    assert.equal(s.flow.kept(URI).bpm, 126);
    await tick();
    const again = setup({ idb: s.idb, clock: s.clock });
    await again.flow.prepare(ITEM);
    assert.deepEqual([again.flow.kept(URI).bpm, again.flow.kept(URI).src, again.flow.kept(URI).loud], [126, "preview", -7]);
    // Ablehnen und Entfernen behalten das Tempo (es gehört zur Datei, nicht zum Treffer)
    await again.flow.unlink(URI);
    assert.equal(again.flow.kept(URI).bpm, 126);
  }
  // 9) nichts blockiert: ein hängendes Gedächtnis oder eine hängende Quelle hält den Ablauf nicht auf
  {
    const hang = new Promise(() => {});
    const flow = createLocalFlow({ store: { get: () => hang, thumb: () => hang, put: async () => true, putThumb: async () => {}, clear: async () => {} }, cfg: { localOnline: false, partyOnline: true }, net: {}, emit: () => {} });
    const t0 = Date.now();
    const st = await flow.prepare(ITEM);
    assert.equal(st.state, "local");
    assert.ok(Date.now() - t0 < 1500, "wartet höchstens kurz auf das Gedächtnis");
  }
  // 10) kein Titel, keine lokale Datei, doppelte Aufrufe
  {
    const s = setup({ spotify: () => [SP_HIT] });
    assert.equal(await s.flow.prepare({ uri: "spotify:track:abc" }), null);
    assert.equal(await s.flow.prepare(null), null);
    assert.equal((await s.flow.prepare({ uri: "spotify:local::::0" })).state, "none");
    assert.deepEqual(s.calls, [], "ohne Titel wird nicht gesucht");
    const [a, b] = await Promise.all([s.flow.prepare(ITEM), s.flow.prepare(ITEM)]);
    assert.strictEqual(a, b);
    assert.equal(s.calls.length, 1, "gleichzeitig gefragt: eine Suche");
    // „Zuordnungen löschen“
    await tick();
    await s.flow.clearAll();
    await tick();
    assert.equal(await s.store.get(URI), null);
    assert.equal(s.flow.get(URI), null);
  }
  // ohne Künstler in der Datei: Suche nur mit dem Titel, Treffer nur wenn eindeutig
  {
    const anon = { uri: "spotify:local:::Kalte+H%C3%A4nde+im+Winter:200" };
    const s = setup({ spotify: () => [{ id: "a", uri: "spotify:track:a", title: "Kalte Hände im Winter", artist: "Nordlicht", sec: 200, cover: "https://i.scdn.co/image/n" }] });
    const st = await s.flow.prepare(anon);
    assert.deepEqual(s.calls, ["spotify:Kalte Hände im Winter"]);
    assert.equal(st.state, "matched");
    const two = setup({ spotify: () => [{ id: "a", title: "Kalte Hände im Winter", artist: "Nordlicht", sec: 200 }, { id: "b", title: "Kalte Hände im Winter", artist: "Südwind", sec: 200 }] });
    assert.equal((await two.flow.prepare(anon)).state, "none");
  }

  /* ---------------- localfiles.js: welche Adressen, welche Bild-Server */
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "src", "localfiles.js"), "utf8");
  const code = src.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
  const hosts = new Set([...code.matchAll(/https:\/\/([a-z0-9.-]+)\//g)].map((m) => m[1]));
  assert.deepEqual([...hosts].sort(), ["api.deezer.com", "api.spotify.com", "itunes.apple.com"], "nur diese drei Dienste werden gefragt");
  for (const f of ["localflow.js", "localid.js", "localstore.js", "localcover.js", "localhints.js", "taptempo.js"]) {
    assert.ok(!/https?:\/\//.test(fs.readFileSync(path.join(__dirname, "..", "..", "src", f), "utf8")), f + " kennt keine Adressen");
    assert.ok(!/\bfetch\(|CosmosAsync|XMLHttpRequest/.test(fs.readFileSync(path.join(__dirname, "..", "..", "src", f), "utf8")), f + " fragt nichts selbst an");
  }
  // gesucht wird nur mit Titel und Künstler – Album, Dateiname und Länge stehen in keiner Adresse
  {
    const urls = code.split("\n").filter((l) => /`https:\/\//.test(l)).map((l) => l.slice(l.indexOf("`https://"), l.lastIndexOf("`") + 1));
    // (1.35: dazu Spotifys Künstler – seine Genres, wenn der Song selbst nirgends zu finden ist)
    assert.equal(urls.length, 6, "sechs Adressen: Spotify-Suche, iTunes-Suche, Deezer-Suche, Deezer-Song, Deezer-Album, Spotify-Künstler");
    const names = new Set(urls.flatMap((u) => [...u.matchAll(/\$\{([^}]*)\}/g)].flatMap((m) => m[1].replace(/encodeURIComponent|trim/g, "").match(/[A-Za-z_]\w*/g) || [])));
    assert.deepEqual([...names].sort(), ["artist", "country", "id", "q", "title"], "in den Adressen stehen nur Titel, Künstler, Land und die Kennung eines Treffers");
  }
  {
    Object.assign(globalThis, {
      window: { Spicetify: {} },
      document: { documentElement: { classList: { contains: () => false, toggle() {} }, dataset: {} }, createElement: () => ({ style: {}, append() {}, setAttribute() {} }), head: { append() {} }, addEventListener() {}, dispatchEvent() {}, querySelector: () => null },
      addEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      localStorage: { getItem: () => null, setItem() {} },
    });
    if (!globalThis.navigator) globalThis.navigator = { language: "de-DE", languages: ["de-DE"] };
    const { IMG_OK, fromGql, fromApi, localFiles } = load("localfiles.js");
    for (const ok of ["https://i.scdn.co/image/ab67616d0000b273abcdef", "https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/x.jpg/600x600bb.jpg", "https://cdn-images.dzcdn.net/images/cover/abc/1000x1000-000000-80-0-0.jpg"]) assert.ok(IMG_OK.test(ok), ok);
    for (const bad of ["http://i.scdn.co/image/abc", "https://i.scdn.co.evil.example/image/abc", "https://evil.example/x.jpg", "https://mzstatic.com.evil.example/a.jpg", "javascript:alert(1)", "https://i.scdn.co/image/abc?x=1", "data:image/png;base64,AAAA", ""]) assert.ok(!IMG_OK.test(bad), "abgelehnt: " + bad);
    // Spotifys Antworten → Kandidaten
    const g = fromGql({ uri: "spotify:track:abc", name: "Regen", artists: { items: [{ uri: "spotify:artist:k", profile: { name: "Die Kometen" } }, { profile: { name: "Mara Lind" } }] }, albumOfTrack: { name: "Sternstaub", coverArt: { sources: [{ url: "https://i.scdn.co/image/s", width: 64 }, { url: "https://i.scdn.co/image/l", width: 640 }, { url: "https://evil.example/x", width: 300 }] } }, duration: { totalMilliseconds: 240400 } });
    assert.deepEqual([g.id, g.title, g.artist, g.artists.length, g.artistUri, g.album, g.sec, g.cover], ["abc", "Regen", "Die Kometen", 2, "spotify:artist:k", "Sternstaub", 240, "https://i.scdn.co/image/l"]);
    const a = fromApi({ id: "abc", uri: "spotify:track:abc", name: "Regen", artists: [{ name: "Die Kometen", uri: "spotify:artist:k" }], album: { name: "Sternstaub", release_date: "1999-03-01", images: [{ url: "https://evil.example/x.jpg", width: 640 }] }, duration_ms: 239600 });
    assert.deepEqual([a.sec, a.year, a.cover], [240, "1999", ""], "Bild von fremdem Server wird nicht übernommen");
    assert.equal(localFiles.isLocal(URI), true);
    assert.equal(localFiles.status("spotify:track:x"), null);

    /* ---------------- Schätzung (estimate.js) und Taktdaten (audio.js): die alten Fehler bleiben weg */
    // stundenlange Datei (DJ-Set): kein geratenes Raster – und dafür geht auch keine Anfrage raus
    const asked = [];
    Object.assign(globalThis.window.Spicetify, { Player: { data: null }, CosmosAsync: { get: async (u) => (asked.push(String(u)), {}) } });
    globalThis.fetch = async (u) => (asked.push(String(u)), { ok: false, json: async () => ({}) });
    const { estimateAnalysis } = load("estimate.js");
    assert.equal(await estimateAnalysis("spotify:local:DJ+Beispiel::Sommer-Set+2019:7200", null, () => true), null);
    assert.deepEqual(asked, [], "für ein Zwei-Stunden-Set wird nichts gefragt und nichts geraten");
    const est = fs.readFileSync(path.join(__dirname, "..", "..", "src", "estimate.js"), "utf8");
    // die Song-ID kommt nur noch aus „spotify:track:…“ (oder vom Zwilling), nie blind aus dem dritten Feld der Adresse
    assert.ok(/uri\.startsWith\("spotify:track:"\) \? uri\.split\(":"\)\[2\] : ""/.test(est), "Song-ID nur für Spotify-Songs");
    assert.ok(/const feat = |feat = id \? await spotifyFeatures\(id\) : null/.test(est) && !/await spotifyFeatures\(id\);/.test(est.replace(/id \? await spotifyFeatures\(id\) : null;/, "")), "audio-features nur mit echter ID");
    const au = fs.readFileSync(path.join(__dirname, "..", "..", "src", "audio.js"), "utf8");
    assert.ok(/if \(!audio\.data && uri\.startsWith\("spotify:track:"\)\) fallback\(uri\);/.test(au), "geschätzt wird nur für Songs (und lokale Dateien über loadLocal)");
    assert.ok(/if \(isLocalUri\(uri\)\) return loadLocal\(uri\);/.test(au));
  }

  console.log("localfiles ok");
  // (ein mit Absicht hängendes Versprechen und die Module des Themes halten Node sonst offen)
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
