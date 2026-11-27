/* ---------------------------------------------------------------- Lokale Dateien: Gedächtnis */
// Was Mirage über eine lokale Datei herausgefunden hat, bleibt auf dem Gerät (IndexedDB, neben den Liedtexten und
// Taktdaten): saubere Angaben, die Zuordnung (Cover-Adresse, Genre, Spotify-Zwilling), Tempo und Tonart der
// Schätzung, abgelehnte Treffer – und getrennt davon ein kleines Vorschaubild. Beim zweiten Abspielen steht alles
// sofort da, auch ohne Netz. Höchstens MAX Dateien, die am längsten nicht gespielte fliegt zuerst raus.
// Ohne IndexedDB (gesperrter Speicher) tut der Speicher nichts; dann wird eben jedes Mal neu gesucht.
const NAME = "mirage-local", VERSION = 1, FORMAT = 1, MAX = 2000, DAY = 864e5;
// Eine Zuordnung gilt ein halbes Jahr (danach im Hintergrund auffrischen, die alte bleibt so lange stehen);
// „nichts gefunden“ eine Woche – vielleicht kennt eine Quelle den Song bis dahin.
// Ablehnungen und „keine Zuordnung gewünscht“ laufen nie ab.
const KEEP_MATCH = 180 * DAY, KEEP_NONE = 7 * DAY;
const isFresh = (v, now) => !!v && (v.off || now - (v.at0 || 0) < (v.m ? KEEP_MATCH : KEEP_NONE));
// keys = alle Schlüssel, ältester Zugriff zuerst → die, die über der Grenze liegen
const surplus = (keys, max = MAX) => keys.slice(0, Math.max(0, keys.length - max));

function createLocalStore(idb, { now = Date.now, max = MAX } = {}) {
  const wait = (r) => new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  let db = null, puts = 0;
  // einmal öffnen; geht es nicht, bleibt es für diese Sitzung dabei
  const open = () => (db ||= new Promise((ok) => {
    try {
      const r = idb.open(NAME, VERSION);
      r.onupgradeneeded = () => {
        const d = r.result, has = (n) => !!d.objectStoreNames?.contains?.(n);
        // spätere Fassungen legen hier nur an, was noch fehlt – vorhandene Einträge bleiben
        if (!has("files")) d.createObjectStore("files", { keyPath: "k" }).createIndex("at", "at");
        if (!has("thumbs")) d.createObjectStore("thumbs", { keyPath: "k" });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => ok(null);
    } catch {
      ok(null);
    }
  }));
  const st = async (name, mode) => (await open())?.transaction(name, mode).objectStore(name) || null;
  // → { v, fresh } oder null. Abgelaufenes wird trotzdem geliefert (fresh: false): ohne Netz ist die alte
  // Zuordnung besser als keine. Einträge in einem alten Format gelten als nicht vorhanden und werden entfernt.
  async function get(uri) {
    try {
      const s = await st("files", "readonly");
      const e = s && (await wait(s.get(uri)));
      if (!e?.v) return null;
      if (e.f !== FORMAT) {
        drop(uri);
        return null;
      }
      // Zugriff merken (für „ältester fliegt zuerst“) – höchstens einmal am Tag schreiben
      if (now() - e.at > DAY) (await st("files", "readwrite"))?.put({ ...e, at: now() });
      return { v: e.v, fresh: isFresh(e.v, now()) };
    } catch {
      return null;
    }
  }
  async function put(uri, v) {
    const row = { k: uri, f: FORMAT, v, at: now() };
    try {
      const s = await st("files", "readwrite");
      if (!s) return false;
      await wait(s.put(row));
      // nicht bei jeder Datei aufräumen: alle zwanzig reicht, die Grenze ist weich
      if (puts++ % 20 === 0) await prune();
      return true;
    } catch {
      // Speicher voll: Platz schaffen (halbe Grenze) und es einmal noch versuchen
      try {
        await prune(Math.floor(max / 2));
        const s = await st("files", "readwrite");
        if (s) await wait(s.put(row));
        return !!s;
      } catch {
        return false;
      }
    }
  }
  async function prune(limit = max) {
    const s = await st("files", "readwrite");
    if (!s) return;
    const gone = surplus(await wait(s.index("at").getAllKeys()), limit);
    for (const k of gone) s.delete(k);
    if (gone.length) {
      const t = await st("thumbs", "readwrite");
      for (const k of gone) t?.delete(k);
    }
  }
  async function drop(uri) {
    try {
      (await st("files", "readwrite"))?.delete(uri);
      (await st("thumbs", "readwrite"))?.delete(uri);
    } catch {}
  }
  // kleines Vorschaubild (data-URL) zur Zuordnung: getrennt abgelegt, damit die Liste aller Einträge leicht bleibt
  async function thumb(uri) {
    try {
      const s = await st("thumbs", "readonly");
      return (s && (await wait(s.get(uri)))?.d) || "";
    } catch {
      return "";
    }
  }
  async function putThumb(uri, d) {
    try {
      const s = await st("thumbs", "readwrite");
      if (!s) return;
      if (d) await wait(s.put({ k: uri, d }));
      else s.delete(uri);
    } catch {}
  }
  // alle Einträge (ohne Bilder): für „wie viele?“ und die Namensliste der Bibliothek
  async function all() {
    try {
      const s = await st("files", "readonly");
      const rows = (s && (await wait(s.getAll()))) || [];
      return rows.filter((e) => e?.f === FORMAT && e.v).map((e) => ({ uri: e.k, v: e.v }));
    } catch {
      return [];
    }
  }
  async function clear() {
    try {
      (await st("files", "readwrite"))?.clear();
      (await st("thumbs", "readwrite"))?.clear();
      return true;
    } catch {
      return false;
    }
  }
  return { get, put, drop, prune, thumb, putThumb, all, clear };
}

export { createLocalStore, isFresh, surplus, MAX, FORMAT, KEEP_MATCH, KEEP_NONE };
