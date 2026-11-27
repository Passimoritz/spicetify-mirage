/* ------------------------------------------------------------------ Zugangsdaten sicher ablegen */
// Hue-Schlüssel, Hue-Entertainment-Schlüssel, Nanoleaf-Schlüssel und Home-Assistant-Token liegen nicht im Klartext in der
// Einstellungsdatei, sondern verschlüsselt über Electrons safeStorage (Windows DPAPI, macOS-Schlüsselbund,
// Linux libsecret/kwallet). Im Speicher des Hauptprozesses bleiben sie Klartext – nur dort werden sie gebraucht.
// Eigene Datei ohne Electron-Abhängigkeit, damit sich das mit einem nachgebauten safeStorage testen lässt.
// Seit Electron 45 nur noch über die asynchronen Aufrufe (isAsyncEncryptionAvailable, encryptStringAsync,
// decryptStringAsync) – die synchronen sind abgekündigt und fallen mit Electron 46 weg. Was die synchronen
// verschlüsselt haben, liest decryptStringAsync weiter; das Format der Datei bleibt gleich.
const SECRET = ["hueUser", "hueClientKey", "haToken", "nanoleafToken"];
// Feld in der Einstellungsdatei: { hueUser: "<base64>", … }
const FIELD = "secrets";
// so lange wartet ein Aufruf höchstens auf den Schlüsselbund (LINUX: er kann gesperrt sein und nachfragen)
const WAIT = 8000;

const SLOW = Symbol("slow");
const within = (p, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(SLOW), ms);
    Promise.resolve(p).then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e))
    );
  });

function createSecrets(safeStorage, { wait = WAIT } = {}) {
  // Blobs, die sich gerade nicht entschlüsseln lassen (Schlüsselbund gesperrt, anderer Nutzer): nicht
  // wegwerfen, sondern unverändert zurückschreiben – beim nächsten Start klappt es vielleicht wieder
  let kept = {};
  // zuletzt bekannter Stand von check(); davor gilt „nicht verfügbar“
  let ok = false;
  // Wert → Blob, wie er in der Datei steht: ein unveränderter Schlüssel wird nicht bei jedem Speichern neu verschlüsselt
  let cache = {};
  // LINUX: „basic_text“ heißt, es gibt keinen Schlüsselbund – das wäre nur verschleiert, nicht verschlüsselt.
  // Erst fragen, dann den Speicher lesen: er steht erst fest, wenn die Verschlüsselung eingerichtet ist.
  async function check() {
    try {
      const on = typeof safeStorage?.isAsyncEncryptionAvailable === "function" && !!(await within(safeStorage.isAsyncEncryptionAvailable(), wait));
      ok = on && safeStorage.getSelectedStorageBackend?.() !== "basic_text";
    } catch {
      ok = false;
    }
    return ok;
  }
  const available = () => ok;
  // gelesene Datei → Einstellungen im Speicher (Klartext). migrated: es lagen noch Klartext-Werte in der
  // Datei, die jetzt verschlüsselt werden können (oder der Schlüsselbund will einen Blob neu verschlüsselt
  // haben) – der Aufrufer speichert dann gleich neu.
  // late: nur wenn der Schlüsselbund länger als „wait“ brauchte – Promise mit den Werten, die danach noch
  // kamen ({ hueUser: "…" }); bis dahin gelten sie als nicht lesbar und bleiben als Blob erhalten.
  async function open(saved) {
    const out = { ...saved }, can = await check();
    const blobs = saved && typeof saved[FIELD] === "object" && saved[FIELD] && !Array.isArray(saved[FIELD]) ? saved[FIELD] : {};
    delete out[FIELD];
    kept = {};
    cache = {};
    let migrated = false;
    const slow = [];
    await Promise.all(SECRET.map(async (k) => {
      const plain = typeof out[k] === "string" ? out[k] : "";
      if (plain) {
        // Klartext aus einer älteren Version (oder von einem Rechner ohne Schlüsselbund)
        if (can) migrated = true;
        return;
      }
      const blob = blobs[k];
      if (typeof blob !== "string" || !blob) return;
      kept[k] = blob;
      if (!can) return;
      const value = (r) => (typeof r?.result === "string" ? r.result : "");
      let job;
      try {
        job = Promise.resolve(safeStorage.decryptStringAsync(Buffer.from(blob, "base64")));
        const r = await within(job, wait);
        if (!value(r)) return;
        out[k] = value(r);
        delete kept[k];
        // der Schlüssel dahinter wurde erneuert: gleich mit dem neuen verschlüsseln lassen
        if (r.shouldReEncrypt) migrated = true;
        else cache[k] = { value: out[k], blob };
      } catch (e) {
        if (e !== SLOW) return;
        slow.push(job.then((r) => {
          if (value(r) && kept[k] === blob) delete kept[k];
          return [k, value(r)];
        }, () => [k, ""]));
      }
    }));
    const late = slow.length ? Promise.all(slow).then((list) => Object.fromEntries(list.filter(([, v]) => v))) : null;
    return { cfg: out, migrated, late };
  }
  // Einstellungen im Speicher → Objekt für die Datei. Ohne Verschlüsselung bleibt es beim alten Verhalten
  // (Klartext-Felder), damit die Lampen trotzdem funktionieren; die Einstellungen weisen darauf hin.
  async function seal(cfg) {
    const out = { ...cfg }, can = await check(), blobs = {};
    for (const k of SECRET) {
      const v = typeof out[k] === "string" ? out[k] : "";
      if (v && can) {
        try {
          if (cache[k]?.value !== v) cache[k] = { value: v, blob: Buffer.from(await within(safeStorage.encryptStringAsync(v), wait)).toString("base64") };
          blobs[k] = cache[k].blob;
          delete out[k];
          continue;
        } catch {}
      }
      // kein neuer Wert: einen nicht lesbaren alten Blob behalten
      if (!v && kept[k]) blobs[k] = kept[k];
      if (!v) delete out[k];
    }
    if (Object.keys(blobs).length) out[FIELD] = blobs;
    return out;
  }
  // liegen Zugangsdaten gerade im Klartext in der Datei? (für den Hinweis in den Einstellungen)
  const plain = (cfg) => !ok && SECRET.some((k) => !!cfg[k]);
  return { check, available, open, seal, plain };
}

/* ---- Zugangsdaten gehören zu einer Adresse: der Hue-Schlüssel zu genau dieser Bridge, das Token zu genau
   diesem Home Assistant. Ändert sich die Adresse, ohne dass zugleich neue Zugangsdaten kommen, ginge der alte
   Schlüssel bei der nächsten Party an die neue Adresse – etwa nach dem Import einer fremden Einstellungsdatei. */
const BOUND = { hueIp: ["hueUser", "hueClientKey"], haUrl: ["haToken"], nanoleafIp: ["nanoleafToken"] };
const addr = (v) => String(v ?? "").trim().replace(/\/+$/, "").toLowerCase();
const moved = (patch, cfg, key) => key in patch && addr(patch[key]) !== addr(cfg[key]);

// Import: neue Adresse → die Zugangsdaten dazu leeren. cleared: welche Adressen betroffen sind („hueIp“, „haUrl“),
// damit die Einstellungen sagen können, was neu gekoppelt bzw. eingegeben werden muss
function rebind(patch, cfg) {
  const out = { ...patch }, cleared = [];
  for (const [key, secrets] of Object.entries(BOUND)) {
    if (!moved(out, cfg, key) || secrets.some((s) => s in patch)) continue;
    if (!secrets.some((s) => cfg[s])) continue;
    for (const s of secrets) out[s] = "";
    cleared.push(key);
  }
  return { patch: out, cleared };
}

// Änderung aus einem Fenster („set“): Zugangsdaten setzt dort nur, wer ein neues Home-Assistant-Token eintippt –
// nie der Platzhalter „set“ zurück, nie die Hue- und Nanoleaf-Schlüssel (die kommen nur vom Koppeln). Adressen mit Schlüssel
// dürfen nur aus dem Einstellungsfenster kommen (trusted); von woanders werden sie verworfen. dropped: verworfene
// Adressen (für das Protokoll)
function cleanPatch(patch, cfg, trusted) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { patch: {}, dropped: [] };
  const p = { ...patch }, dropped = [];
  // hueCertPin (Fingerabdruck des Bridge-Zertifikats) merkt sich nur der Hauptprozess selbst
  for (const k of ["hueUser", "hueClientKey", "nanoleafToken", FIELD, "secretsPlain", "hueCertPin"]) delete p[k];
  // die Nanoleaf-Adresse kommt nur zusammen mit ihrem Schlüssel vom Koppeln (nanoleafPair), auch nicht aus den Einstellungen
  if (moved(p, cfg, "nanoleafIp")) dropped.push("nanoleafIp");
  delete p.nanoleafIp;
  if (p.haToken === "set" || (!trusted && "haToken" in p)) delete p.haToken;
  if (!trusted) {
    for (const key of Object.keys(BOUND)) {
      if (moved(p, cfg, key)) dropped.push(key);
      delete p[key];
    }
  }
  return { patch: p, dropped };
}

// Kommt eine IPC-Nachricht (e) aus dem Hauptframe dieses Fensters (win), und zeigt es die erwartete eigene
// Seite (page)? Alle Fenster teilen sich preload.js – erst das Fenster entscheidet, wer was darf.
function senderIs(e, win, page) {
  if (!e || !win || win.isDestroyed() || e.sender !== win.webContents) return false;
  const f = e.senderFrame;
  return !!f && f === e.sender.mainFrame && /^file:\/\//i.test(f.url) && f.url.split(/[?#]/)[0].endsWith("/" + page);
}

module.exports = { createSecrets, SECRET, BOUND, rebind, cleanPatch, senderIs };
