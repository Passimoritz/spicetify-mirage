// Zugangsdaten: Hin- und Rückweg über ein nachgebautes safeStorage (asynchrone Aufrufe wie ab Electron 45),
// Umzug alter Klartext-Dateien und alter, synchron verschlüsselter Blobs, Verhalten ohne Schlüsselbund und mit
// einem Schlüsselbund, der auf sich warten lässt. Aufruf: node tests/unit/lights-secrets.test.js
const assert = require("assert");
const { createSecrets, SECRET } = require("../../overlay/secrets.js");

const enc = (s) => Buffer.from("v10" + [...Buffer.from(s, "utf8")].map((b) => (b ^ 0x5a).toString(16).padStart(2, "0")).join(""));
const dec = (buf) => {
  const s = String(buf);
  if (!s.startsWith("v10")) throw new Error("decrypt");
  return Buffer.from(s.slice(3).match(/../g).map((h) => parseInt(h, 16) ^ 0x5a)).toString("utf8");
};
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
// nachgebautes safeStorage: „verschlüsselt“ erkennbar, aber ohne den Klartext im Ergebnis. Die synchronen Aufrufe
// (bis Electron 44 die einzigen) werfen – secrets.js darf sie nicht mehr anfassen. calls zählt die Aufrufe.
function fakeStorage({ on = true, backend, broken = false, delay = 0, reEncrypt = false } = {}) {
  const calls = { encrypt: 0, decrypt: 0 };
  const old = (name) => () => {
    throw new Error(`deprecated safeStorage.${name} called`);
  };
  return {
    calls,
    isEncryptionAvailable: old("isEncryptionAvailable"),
    encryptString: old("encryptString"),
    decryptString: old("decryptString"),
    isAsyncEncryptionAvailable: async () => on,
    ...(backend ? { getSelectedStorageBackend: () => backend } : {}),
    encryptStringAsync: async (s) => (calls.encrypt++, enc(s)),
    decryptStringAsync: async (buf) => {
      calls.decrypt++;
      if (delay) await tick(delay);
      if (broken) throw new Error("decrypt");
      return { shouldReEncrypt: reEncrypt, result: dec(buf) };
    },
  };
}
const HUE = "abcDEF1234567890-hueuser", KEY = "0123456789ABCDEF0123456789ABCDEF", TOKEN = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.token", NANO = "NanoLeafTok0123456789abcdefABCDE";
const cfg = { hueIp: "192.168.1.20", hueUser: HUE, hueClientKey: KEY, haToken: TOKEN, haUrl: "http://ha.local:8123", nanoleafIp: "192.168.1.60", nanoleafToken: NANO, lightBright: 80 };

(async () => {
  assert.deepStrictEqual(SECRET, ["hueUser", "hueClientKey", "haToken", "nanoleafToken"]);

  // 1) Hin- und Rückweg: in der Datei steht kein Klartext, nach dem Lesen ist alles wieder da
  {
    const s = createSecrets(fakeStorage());
    // vor der ersten Antwort des Schlüsselbunds gilt „nicht verfügbar“
    assert.strictEqual(s.available(), false);
    const disk = await s.seal(cfg), text = JSON.stringify(disk);
    assert.strictEqual(s.available(), true);
    for (const k of SECRET) assert.ok(!(k in disk), `${k} darf nicht als Feld in der Datei stehen`);
    for (const v of [HUE, KEY, TOKEN, NANO]) assert.ok(!text.includes(v), "Klartext in der Datei");
    assert.strictEqual(disk.hueIp, "192.168.1.20");
    assert.strictEqual(disk.lightBright, 80);
    assert.deepStrictEqual(Object.keys(disk.secrets).sort(), [...SECRET].sort());
    const back = await createSecrets(fakeStorage()).open(JSON.parse(text));
    assert.strictEqual(back.migrated, false);
    assert.strictEqual(back.late, null);
    assert.deepStrictEqual(back.cfg, cfg);
    assert.ok(!("secrets" in back.cfg));
    assert.strictEqual(s.plain(cfg), false);
  }

  // 2) Umzug: alte Datei mit Klartext → migrated, nach dem Speichern verschlüsselt und Klartextfeld weg
  {
    const s = createSecrets(fakeStorage());
    const old = { hueUser: HUE, haToken: TOKEN, hueOn: true };
    const opened = await s.open(old);
    assert.strictEqual(opened.migrated, true);
    assert.strictEqual(opened.cfg.hueUser, HUE);
    const disk = await s.seal(opened.cfg);
    assert.ok(!("hueUser" in disk) && !("haToken" in disk));
    assert.ok(!JSON.stringify(disk).includes(HUE) && !JSON.stringify(disk).includes(TOKEN));
    assert.strictEqual(disk.hueOn, true);
    // zweiter Start: nichts mehr umzuziehen
    assert.strictEqual((await createSecrets(fakeStorage()).open(disk)).migrated, false);
  }

  // 2b) Umzug von der alten Fassung: Blobs, die das synchrone encryptString geschrieben hat (dasselbe Format),
  // liest die neue über decryptStringAsync – und schreibt sie unverändert zurück, ohne neu zu verschlüsseln
  {
    const legacy = { hueIp: "192.168.1.20", hueOn: true, secrets: { hueUser: enc(HUE).toString("base64"), hueClientKey: enc(KEY).toString("base64"), haToken: enc(TOKEN).toString("base64") } };
    const st = fakeStorage(), s = createSecrets(st);
    const opened = await s.open(legacy);
    assert.strictEqual(opened.migrated, false);
    assert.deepStrictEqual(opened.cfg, { hueIp: "192.168.1.20", hueOn: true, hueUser: HUE, hueClientKey: KEY, haToken: TOKEN });
    assert.strictEqual(st.calls.decrypt, 3);
    const disk = await s.seal(opened.cfg);
    assert.deepStrictEqual(disk, legacy, "Datei bleibt Byte für Byte, wie sie war");
    assert.strictEqual(st.calls.encrypt, 0, "unveränderte Schlüssel werden nicht neu verschlüsselt");
    // ein neuer Wert wird verschlüsselt, die anderen bleiben
    const disk2 = await s.seal({ ...opened.cfg, haToken: "new-token-new-token-new-token" });
    assert.strictEqual(st.calls.encrypt, 1);
    assert.strictEqual(disk2.secrets.hueUser, legacy.secrets.hueUser);
    assert.notStrictEqual(disk2.secrets.haToken, legacy.secrets.haToken);
    // und die neue Datei liest ein frischer Start wieder
    const again = await createSecrets(fakeStorage()).open(disk2);
    assert.strictEqual(again.cfg.haToken, "new-token-new-token-new-token");
    assert.strictEqual(again.cfg.hueUser, HUE);
  }

  // 2c) der Schlüsselbund meldet „neu verschlüsseln“ (Schlüssel erneuert): migrated, und seal verschlüsselt neu
  {
    const disk = await createSecrets(fakeStorage()).seal(cfg);
    const st = fakeStorage({ reEncrypt: true }), s = createSecrets(st);
    const opened = await s.open(disk);
    assert.strictEqual(opened.migrated, true);
    assert.deepStrictEqual(opened.cfg, cfg);
    await s.seal(opened.cfg);
    assert.strictEqual(st.calls.encrypt, SECRET.length);
  }

  // 3) kein Schlüsselbund: altes Verhalten (Klartext), kein Umzug, Hinweis an
  for (const st of [fakeStorage({ on: false }), fakeStorage({ backend: "basic_text" }), null, {}]) {
    const s = createSecrets(st);
    assert.strictEqual(await s.check(), false);
    assert.strictEqual(s.available(), false);
    const opened = await s.open({ hueUser: HUE });
    assert.strictEqual(opened.migrated, false);
    const disk = await s.seal(opened.cfg);
    assert.strictEqual(disk.hueUser, HUE);
    assert.ok(!("secrets" in disk));
    assert.strictEqual(s.plain(opened.cfg), true);
    assert.strictEqual(s.plain({ hueUser: "", haToken: "" }), false);
  }
  // LINUX mit echtem Schlüsselbund zählt als verfügbar
  assert.strictEqual(await createSecrets(fakeStorage({ backend: "gnome_libsecret" })).check(), true);

  // 4) Blob gerade nicht lesbar (Schlüsselbund gesperrt): Wert leer, Blob bleibt in der Datei erhalten
  {
    const disk = await createSecrets(fakeStorage()).seal(cfg);
    for (const st of [fakeStorage({ broken: true }), fakeStorage({ on: false })]) {
      const s = createSecrets(st);
      const opened = await s.open(disk);
      assert.ok(!opened.cfg.hueUser && !opened.cfg.haToken);
      const again = await s.seal({ ...opened.cfg, hueUser: "", haToken: "" });
      assert.deepStrictEqual(again.secrets, disk.secrets);
    }
    // … außer der Nutzer setzt einen neuen Wert: der gewinnt
    const s = createSecrets(fakeStorage({ broken: true }));
    const opened = await s.open(disk);
    const again = await s.seal({ ...opened.cfg, haToken: "new-token-new-token-new-token" });
    assert.notStrictEqual(again.secrets.haToken, disk.secrets.haToken);
    assert.strictEqual(again.secrets.hueUser, disk.secrets.hueUser);
  }

  // 5) leere Werte und kaputte Dateien
  {
    const s = createSecrets(fakeStorage());
    const disk = await s.seal({ hueUser: "", haToken: "", hueOn: false });
    assert.ok(!("secrets" in disk) && !("hueUser" in disk));
    assert.deepStrictEqual((await s.open({ secrets: "nope", hueOn: true })).cfg, { hueOn: true });
    assert.deepStrictEqual((await s.open({ secrets: { hueUser: 5, haToken: "!!!" } })).cfg, {});
  }

  // 6) der Schlüsselbund braucht länger als die Wartezeit: der Start geht ohne die Schlüssel weiter, die Blobs
  // bleiben erhalten; kommen die Werte doch noch, liefert „late“ sie nach
  {
    const disk = await createSecrets(fakeStorage()).seal(cfg);
    const s = createSecrets(fakeStorage({ delay: 120 }), { wait: 30 });
    const t0 = Date.now();
    const opened = await s.open(disk);
    assert.ok(Date.now() - t0 < 110, "open wartet nicht auf den langsamen Schlüsselbund");
    for (const k of SECRET) assert.ok(!opened.cfg[k], `${k} ist noch nicht da`);
    assert.ok(opened.late, "late angekündigt");
    // in der Zwischenzeit gespeichert: nichts geht verloren
    assert.deepStrictEqual((await s.seal(opened.cfg)).secrets, disk.secrets);
    const vals = await opened.late;
    assert.deepStrictEqual(vals, { hueUser: HUE, hueClientKey: KEY, haToken: TOKEN, nanoleafToken: NANO });
    // übernommen und später vom Nutzer gelöscht: der alte Blob kommt nicht zurück
    const cleared = await s.seal({ ...opened.cfg, ...vals, haToken: "" });
    assert.ok(!("haToken" in cleared.secrets) && cleared.secrets.hueUser);
    // langsam und am Ende doch nicht lesbar: late ist leer, die Blobs bleiben
    const s2 = createSecrets(fakeStorage({ delay: 60, broken: true }), { wait: 20 });
    const o2 = await s2.open(disk);
    assert.deepStrictEqual(await o2.late, {});
    assert.deepStrictEqual((await s2.seal(o2.cfg)).secrets, disk.secrets);
  }
  console.log("lights-secrets: ok");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
