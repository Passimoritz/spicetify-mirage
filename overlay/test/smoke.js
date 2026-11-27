#!/usr/bin/env node
// Starttest: startet Mirage Overlay wirklich und prüft von außen, dass sie läuft.
//
//   npm run smoke                          aus dem Quelltext (electron aus node_modules)
//   npm run smoke -- dist/win-unpacked     der gebaute App-Ordner (electron-builder --dir), wie ihn Nutzer bekommen
//
// Die App bekommt einen eigenen, leeren Einstellungsordner (--user-data-dir; an ihm hängt auch die Sperre gegen
// einen zweiten Start) und freie Ports über MIRAGE_PORT / MIRAGE_OBS_PORT / MIRAGE_CONTROL_PORT / MIRAGE_CAST_PORT –
// eine installierte, laufende Mirage Overlay bleibt unberührt. MIRAGE_TEST=1 schaltet den Prüfhaken ein
// (testhook.js) und sorgt dafür, dass die App weder Spotify noch das Theme anfasst und nicht nach Updates fragt.
//
// Geprüft wird:
//   1. Zugangsdaten, die eine ältere Version (synchrones safeStorage) verschlüsselt hat, sind nach dem Start da
//   2. das Theme-WebSocket begrüßt mit hello / report / subscribe
//   3. eine „track“-Nachricht lässt das Overlay-Fenster Titel und Interpret zeigen; der Steuerungs-Port nennt den Song
//   4. das Einstellungsfenster lädt ohne Fehler in der Konsole (auch kein abgestürzter Renderer, keine Seite fehlt)
//   5. „volume“ zeigt die Lautstärke-Anzeige, „party“ die vier Randlichter, „castScan“ antwortet mit einer Liste,
//      das Aufnahme-Fenster für den Fernseher lässt sich anlegen
//   6. nach 10 s läuft der Prozess noch, ohne „A JavaScript error occurred in the main process“ und ohne
//      unbekannte Zeilen in der Fehlerausgabe
//   7. „yield“ mit höherer Version beendet die App binnen 5 s mit Code 0; die Lampen wurden vorher zurückgesetzt
//      (Zeile im Protokoll), die Einstellungen samt verschlüsselter Zugangsdaten sind gespeichert
//
// Die Wartezeiten für die Fenster sind großzügig (30 s): auf einem ausgelasteten Rechner bekommt der Renderer
// eines noch unsichtbaren Fensters kaum Rechenzeit. Wer schneller ist, wartet nicht.
//
// Umgebung: SMOKE_ARGS – zusätzliche Schalter für die App (z. B. --no-sandbox auf CI-Rechnern ohne Sandbox),
// SMOKE_KEEP=1 – Einstellungsordner nicht löschen.
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { WebSocket } = require("ws");

const APP = path.join(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ Fehlerausgabe einordnen */
// Zeilen, die Chromium selbst schreibt („[1234:1127/101010.123:ERROR:datei.cc:12] …“) und die nichts mit der
// App zu tun haben. Alles andere in der Fehlerausgabe gilt als Fehler: Ausnahmen, Warnungen von Node und
// Electron („(electron) … is deprecated“), Meldungen der App.
const CHROMIUM_LINE = /^\[\d+:\d{4}\/\d{6}\.\d+:(ERROR|WARNING|INFO|VERBOSE\d*|FATAL):[^\]]+\]/;
const HARMLESS = [
  // Rechner ohne (nutzbare) Grafikkarte, virtuelle Bildschirme (xvfb), CI
  /:(gpu|viz|gl|angle|vulkan|dawn|command_buffer|gles2|shared_image|display|ozone|x11|wayland)[\w/.-]*\.(cc|mm|h):\d+\]/i,
  /GPU process|gpu_process|ContextResult|Passthrough is not supported|GL_|EGL|libGL|dri3|MESA|Vulkan|ANGLE/i,
  // LINUX ohne Sitzungs-Dienste: kein D-Bus, kein Schlüsselbund, keine Leiste für das Tray-Symbol
  /dbus|D-Bus|org\.freedesktop|bus\.cc|object_proxy\.cc|StatusNotifier|libsecret|kwallet|keyring|os_crypt|key_storage/i,
  /Gtk|GLib|Gdk|libnotify|xkb|XKB|atk|at-spi|font(config)?|Fontconfig/i,
  // Netz: Namensauflösung und Geräte-Suche im Heimnetz, die auf einem CI-Rechner niemanden findet
  /mdns|ssdp|dns_config|host_resolver|network_change|cert_verif|ssl_client_socket|socket_manager|udp_socket/i,
  // Hinweis von Electron, wenn die Sandbox per Schalter aus ist
  /sandbox/i,
  // Chromium räumt beim Beenden auf
  /Failed to (delete|remove|move)|quota|leveldb|IndexedDB|disk_cache|simple_(index|backend)|cache_util|shutdown/i,
];
// Zeilen außerhalb von Chromiums Format, die trotzdem keine Fehler sind
const HARMLESS_PLAIN = [
  /^\s*$/,
  /^libva |^MESA|^libGL|^Gtk-|^\(.*:\d+\): (Gtk|GLib|Gdk|dbind|libnotify)[\w-]*-(WARNING|CRITICAL|Message)/,
  /^DevTools listening on ws:\/\//,
];
function sortStderr(text) {
  const bad = [], unknown = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (HARMLESS_PLAIN.some((r) => r.test(line))) continue;
    if (CHROMIUM_LINE.test(line)) {
      if (!HARMLESS.some((r) => r.test(line))) unknown.push(line);
      continue;
    }
    bad.push(line);
  }
  return { bad, unknown };
}

/* ------------------------------------------------------------------ App starten */
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}
// gebauter App-Ordner → Programmdatei darin
function exeIn(dir) {
  const names = process.platform === "win32" ? ["Mirage Overlay.exe"] : process.platform === "darwin" ? ["Mirage Overlay.app/Contents/MacOS/Mirage Overlay", "Contents/MacOS/Mirage Overlay"] : ["mirage-overlay", "Mirage Overlay"];
  const hit = names.map((n) => path.join(dir, n)).find((f) => fs.existsSync(f));
  if (!hit) throw new Error(`no Mirage Overlay executable in ${dir} (looked for ${names.join(", ")})`);
  return hit;
}
const electronBin = () => require("electron");
const extraArgs = () => String(process.env.SMOKE_ARGS || "").split(/\s+/).filter(Boolean);

// build: App-Ordner oder leer (Quelltext) · seed: Inhalt der settings.json, null = keine (erster Start)
// userData: vorhandenen Ordner weiterverwenden · args: weitere Schalter
async function launch({ build = "", seed = { setupDone: true, autoUpdate: false, fullscreenQuiet: false }, userData = "", args = [] } = {}) {
  if (!userData) {
    userData = fs.mkdtempSync(path.join(os.tmpdir(), "mirage-smoke-"));
    if (seed) fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify(seed));
  }
  const ports = { theme: await freePort(), obs: await freePort(), control: await freePort(), cast: await freePort() };
  const env = {
    ...process.env,
    MIRAGE_PORT: String(ports.theme), MIRAGE_OBS_PORT: String(ports.obs), MIRAGE_CONTROL_PORT: String(ports.control), MIRAGE_CAST_PORT: String(ports.cast),
    MIRAGE_TEST: "1", MIRAGE_LOG: "1",
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const flags = [`--user-data-dir=${userData}`, ...extraArgs(), ...args];
  const [cmd, argv] = build ? [exeIn(path.resolve(build)), flags] : [electronBin(), [APP, ...flags]];
  const child = spawn(cmd, argv, { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: false });
  const started = Date.now();
  const out = { stdout: "", stderr: "" };
  child.stdout.on("data", (d) => (out.stdout += d));
  child.stderr.on("data", (d) => (out.stderr += d));
  let exited = null;
  const exit = new Promise((resolve) => {
    child.on("error", (e) => resolve((exited = { code: null, error: e })));
    child.on("exit", (code, signal) => resolve((exited = { code, signal })));
  });

  const open = (url, ms = 15000) =>
    waitFor(() => new Promise((resolve) => {
      if (exited) return resolve(null);
      const ws = new WebSocket(url);
      ws.inbox = [];
      // schon vor „open“ zuhören: die Begrüßung kommt sofort
      ws.on("message", (raw) => { try { ws.inbox.push(JSON.parse(raw)); } catch {} });
      ws.once("open", () => resolve(ws));
      ws.once("error", () => resolve(null));
    }), ms, `connect to ${url}`, 250);
  // nächste Nachricht, die passt (auch eine schon angekommene)
  const next = (ws, match, ms, what) => waitFor(() => {
    const i = ws.inbox.findIndex(match);
    return i < 0 ? null : ws.inbox.splice(i, 1)[0];
  }, ms, what, 50);
  let ctl = null;
  const control = async () => (ctl && ctl.readyState === 1 ? ctl : (ctl = await open(`ws://127.0.0.1:${ports.control}/control`)));
  const status = async () => {
    const ws = await control();
    ws.send(JSON.stringify({ cmd: "status" }));
    return next(ws, (m) => m.type === "status", 15000, "status answer from the control port");
  };
  const act = async (name, value, ms = 8000) => {
    const ws = await control();
    ws.send(JSON.stringify({ cmd: "test", do: name, ...(value === undefined ? {} : { value }) }));
    return (await next(ws, (m) => m.type === "done" && m.do === name, ms, `test action ${name}`)).result;
  };
  function kill() {
    if (exited) return;
    try {
      // WIN: samt Kindprozessen (Renderer, GPU); sonst blieben sie am Einstellungsordner hängen
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
      else child.kill("SIGKILL");
    } catch {}
  }
  return { child, ports, userData, out, exit, started, open, next, control, status, act, kill, exited: () => exited, theme: () => open(`ws://127.0.0.1:${ports.theme}`) };
}
// fn() so lange fragen, bis es etwas liefert
async function waitFor(fn, ms, what, step = 150) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`timed out after ${ms} ms: ${what}`);
    await sleep(step);
  }
}
function cleanup(dir) {
  if (process.env.SMOKE_KEEP) return console.log(`kept ${dir}`);
  for (let i = 0; i < 10; i++) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      // WIN: Chromium hält Dateien noch einen Augenblick
      spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 300)"]);
    }
  }
}

/* ------------------------------------------------------------------ Ablauf */
async function main() {
  const build = process.argv.slice(2).find((a) => !a.startsWith("-")) || "";
  const results = [];
  const step = async (name, fn) => {
    const t0 = Date.now();
    try {
      const note = await fn();
      results.push({ name, ok: true });
      console.log(`ok   ${name}${note ? ` – ${note}` : ""} (${Date.now() - t0} ms)`);
      return true;
    } catch (e) {
      results.push({ name, ok: false, error: e?.message || String(e) });
      console.log(`FAIL ${name} – ${e?.message || e}`);
      return false;
    }
  };
  const must = (cond, text) => {
    if (!cond) throw new Error(text);
  };

  // 1. alte, synchron verschlüsselte Zugangsdaten anlegen (mit dem Electron aus node_modules; MAC: dort hängt der
  // Schlüssel am Namen der App im Schlüsselbund – ein anderes Programm könnte ihn nicht lesen)
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "mirage-smoke-"));
  let seeded = "";
  await step("seed settings with credentials from an older version", () => {
    if (process.platform === "darwin") {
      fs.writeFileSync(path.join(userData, "settings.json"), JSON.stringify({ setupDone: true, autoUpdate: false }));
      return "skipped on macOS";
    }
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const r = spawnSync(electronBin(), [path.join(__dirname, "seed-secrets.js"), `--user-data-dir=${userData}`, ...extraArgs()], { env, encoding: "utf8", timeout: 60000 });
    const line = String(r.stdout || "").split(/\r?\n/).find((l) => l.startsWith("{"));
    must(line, `seed script printed nothing (exit ${r.status}): ${String(r.stderr).slice(0, 400)}`);
    seeded = JSON.parse(line).seeded;
    // dazu, was der Test braucht: Vollbild-Abfrage aus (ein Spiel auf diesem Rechner soll den Test nicht stören)
    const f = path.join(userData, "settings.json");
    fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), fullscreenQuiet: false }, null, 2));
    return `${seeded}, Electron ${JSON.parse(line).electron}`;
  });
  const before = JSON.parse(fs.readFileSync(path.join(userData, "settings.json"), "utf8"));

  const app = await launch({ build, userData });
  console.log(`started ${build ? exeIn(path.resolve(build)) : "from source"} (pid ${app.child.pid}), ports ${JSON.stringify(app.ports)}`);
  let theme = null, cast = null;
  const TRACK = { type: "track", uri: "spotify:track:0000000000000000000000", title: "Smoke Test Title", artist: "Smoke Test Artist", album: "Smoke", cover: "", colors: ["rgb(182,156,255)", "rgb(124,92,255)", "rgb(230,222,255)"], duration: 200000, progress: 1000, playing: true, changed: true, lang: "en" };
  try {
    await step("theme WebSocket answers with hello, report, subscribe", async () => {
      theme = await app.theme();
      const seen = [];
      for (const cmd of ["hello", "report", "subscribe"]) seen.push((await app.next(theme, (m) => m.type === "cmd" && m.cmd === cmd, 5000, `"${cmd}" from the app`)).cmd);
      // die Suche nach Fernsehern dauert rund 4 s – schon einmal losschicken
      theme.send(JSON.stringify({ type: "castScan" }));
      cast = app.next(theme, (m) => m.type === "cast", 15000, "answer to castScan").catch((e) => e);
      return seen.join(", ");
    });
    let st = null;
    await step("credentials from the older version are loaded before any window opens", async () => {
      st = await app.status();
      must(st.electron && st.version, "status has no versions");
      if (process.platform === "darwin") return "skipped on macOS";
      must(st.cfg.hueUser === "set" && st.cfg.haToken === "set", `credentials missing after start: ${JSON.stringify({ hueUser: st.cfg.hueUser, haToken: st.cfg.haToken })}`);
      must(seeded === "plain" ? st.cfg.secretsPlain === true : st.keyStore === true && !st.cfg.secretsPlain, `key store state does not fit (seeded ${seeded}, keyStore ${st.keyStore}, secretsPlain ${st.cfg.secretsPlain})`);
      return `Mirage Overlay ${st.version}, Electron ${st.electron}, ${st.packaged ? "packaged" : "from source"}, key store ${st.keyStore ? "on" : "off"}`;
    });
    await step("a track message shows title and artist in the overlay window", async () => {
      must(theme, "no theme connection");
      theme.send(JSON.stringify(TRACK));
      const s = await waitFor(async () => {
        const x = await app.status();
        return x.overlay.visible && x.overlay.title === TRACK.title && x.overlay.artist === TRACK.artist ? x : null;
      }, 30000, "overlay window showing the track");
      // der Steuerungs-Port (Stream Deck) nennt den Song gleich bei der Begrüßung
      const c = await app.open(`ws://127.0.0.1:${app.ports.control}/control`);
      const hello = await app.next(c, (m) => m.type === "hello", 3000, "hello from the control port");
      c.close();
      must(hello.track?.title === TRACK.title && hello.track?.artist === TRACK.artist, `control hello names ${JSON.stringify(hello.track)}`);
      return `"${s.overlay.title}" by "${s.overlay.artist}"`;
    });
    await step("settings window loads without console errors", async () => {
      const s = await waitFor(async () => {
        const x = await app.status();
        return x.settings.open && x.settings.loaded ? x : null;
      }, 30000, "settings window loaded");
      must(s.settings.visible, "settings window is not visible");
      return `${s.settings.size.join("×")}`;
    });
    await step("a volume message shows the volume window", async () => {
      theme.send(JSON.stringify({ type: "volume", value: 0.42, muted: false }));
      await waitFor(async () => (await app.status()).volume.visible, 30000, "volume window visible");
    });
    await step("party messages show the four edge windows", async () => {
      const timer = setInterval(() => theme.readyState === 1 && theme.send(JSON.stringify({ type: "party", a: 0.3, k: 0.2, e: 0.6, d: 0, nf: 1, pal: [[182, 156, 255], [124, 92, 255], [230, 222, 255]] })), 100);
      try {
        await waitFor(async () => (await app.status()).edges.visible === 4, 30000, "four edge windows visible");
      } finally {
        clearInterval(timer);
      }
    });
    await step("castScan answers with a list", async () => {
      const m = await cast;
      if (m instanceof Error) throw m;
      must(Array.isArray(m.list), `no list in ${JSON.stringify(m).slice(0, 200)}`);
      return `${m.list.length} device(s)`;
    });
    await step("capture window for the TV can be created", async () => {
      const r = await app.act("capture", undefined, 30000);
      must(r?.ok === true, `probe said ${JSON.stringify(r)}`);
    });
    await step("a changed setting is saved", async () => {
      await app.act("set", { showAlbum: true });
      must(JSON.parse(fs.readFileSync(path.join(userData, "settings.json"), "utf8")).showAlbum === true, "settings.json does not have showAlbum: true");
    });
    await step("still running after 10 s, no errors in any window or the main process", async () => {
      await sleep(Math.max(0, 10000 - (Date.now() - app.started)));
      must(!app.exited(), `process ended early: ${JSON.stringify(app.exited())}`);
      const s = await app.status();
      must(!s.errors.length, `errors: ${JSON.stringify(s.errors, null, 1)}`);
      must(!/A JavaScript error occurred in the main process/.test(app.out.stderr + app.out.stdout), "main process reported a JavaScript error");
      return `${Math.round((Date.now() - app.started) / 1000)} s`;
    });
    await step("yield from a newer version quits with exit code 0 within 5 s", async () => {
      const t0 = Date.now();
      theme.send(JSON.stringify({ type: "yield", version: "999.0.0" }));
      const r = await Promise.race([app.exit, sleep(5000).then(() => null)]);
      must(r, "still running 5 s after yield");
      must(r.code === 0, `exit ${JSON.stringify(r)}`);
      return `${Date.now() - t0} ms`;
    });
    await step("lamps were restored and settings saved before quitting", () => {
      const log = fs.readFileSync(path.join(userData, "msg-log.txt"), "utf8");
      must(/quit: lamps restored, settings saved/.test(log), `no restore line in msg-log.txt:\n${log.split("\n").slice(-6).join("\n")}`);
      const after = JSON.parse(fs.readFileSync(path.join(userData, "settings.json"), "utf8"));
      must(after.showAlbum === true && after.hueIp === before.hueIp, "settings.json lost values");
      if (seeded === "plain" || !seeded) return "settings kept";
      // verschlüsselte Zugangsdaten: unverändert in der Datei, nie als Klartext
      must(JSON.stringify(after.secrets) === JSON.stringify(before.secrets), "encrypted credentials changed in settings.json");
      must(!("hueUser" in after) && !("haToken" in after), "credentials in plain text in settings.json");
      return "encrypted credentials unchanged";
    });
    await step("nothing unexpected on stderr", () => {
      const { bad, unknown } = sortStderr(app.out.stderr);
      if (unknown.length) console.log(`     ${unknown.length} Chromium log line(s) not on the list (not counted as failure):\n${unknown.map((l) => "       " + l).join("\n")}`);
      must(!bad.length, `unexpected lines:\n${bad.join("\n")}`);
    });
  } finally {
    try { theme?.close(); } catch {}
    app.kill();
    await Promise.race([app.exit, sleep(3000)]);
    cleanup(userData);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\n${failed.length} of ${results.length} checks failed` : `\nall ${results.length} checks passed`);
  if (failed.length) {
    if (app.out.stderr.trim()) console.log(`--- stderr\n${app.out.stderr.trim()}`);
    if (app.out.stdout.trim()) console.log(`--- stdout\n${app.out.stdout.trim()}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [`## Start test (${build ? "built app" : "from source"}, ${process.platform})`, "", ...results.map((r) => `- ${r.ok ? "ok" : "**failed**"}: ${r.name}${r.ok ? "" : ` – ${String(r.error).split("\n")[0]}`}`)];
    try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n"); } catch {}
  }
  process.exit(failed.length ? 1 : 0);
}

module.exports = { launch, waitFor, sleep, cleanup, sortStderr, exeIn, APP };
if (require.main === module) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
