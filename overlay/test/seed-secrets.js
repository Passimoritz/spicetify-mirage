// Hilfsskript für den Starttest (smoke.js): legt in einem leeren Einstellungsordner eine settings.json an, wie sie
// eine ältere Mirage Overlay hinterlassen hat – Zugangsdaten mit dem alten, synchronen safeStorage verschlüsselt.
// Die App muss sie danach über die asynchronen Aufrufe lesen können.
// Aufruf: electron test/seed-secrets.js --user-data-dir=<Ordner>   (Ergebnis als eine Zeile JSON auf stdout)
const { app, safeStorage } = require("electron");
const fs = require("fs");
const path = require("path");

// keine echten Zugangsdaten – nur der Form nach gültig
const VALUES = { hueUser: "smoke-hue-user-0123456789", haToken: "smoke.token.0123456789-abcdefghij" };

app.whenReady().then(async () => {
  const out = { setupDone: true, autoUpdate: false, hueIp: "192.0.2.10", haUrl: "http://192.0.2.11:8123" };
  let how = "plain";
  try {
    // LINUX ohne Schlüsselbund („basic_text“): dort bleibt es wie in der App bei Klartext
    const backend = safeStorage.getSelectedStorageBackend?.();
    const legacy = typeof safeStorage.encryptString === "function" && typeof safeStorage.isEncryptionAvailable === "function";
    const can = legacy ? safeStorage.isEncryptionAvailable() : await safeStorage.isAsyncEncryptionAvailable();
    if (can && backend !== "basic_text") {
      out.secrets = {};
      for (const [k, v] of Object.entries(VALUES)) {
        // ab Electron 46 gibt es die synchronen Aufrufe nicht mehr – dann eben mit den neuen
        const buf = legacy ? safeStorage.encryptString(v) : await safeStorage.encryptStringAsync(v);
        out.secrets[k] = Buffer.from(buf).toString("base64");
      }
      how = legacy ? "sync" : "async";
    }
  } catch (e) {
    how = "plain";
    delete out.secrets;
    process.stderr.write(`seed: ${e?.message || e}\n`);
  }
  if (how === "plain") Object.assign(out, VALUES);
  const dir = app.getPath("userData");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify(out, null, 2));
  process.stdout.write(JSON.stringify({ seeded: how, dir, electron: process.versions.electron }) + "\n");
  // quit, nicht exit: erst beim ordentlichen Beenden schreibt Chromium den Schlüssel („Local State“) in den
  // Ordner – ohne ihn könnte der nächste Start die Blobs nicht lesen
  app.quit();
});
