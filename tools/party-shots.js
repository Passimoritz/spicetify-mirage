// Bilder der Party-Location zum Ansehen: das echte Theme (Mirage/theme.js) im kopflosen Electron mit dem Test-Spotify,
// je Location und Fenstergröße ein Bild im Drop und eins im Break – dazu auf Wunsch eine Bildfolge über einen
// Songwechsel (für die Übergänge zwischen Songs).
//   electron tools/party-shots.js                       alle Locations, 820×620 und 1600×900 → tests/e2e/out/shots
//   SHOT_VENUES=club,stadium SHOT_SIZES=1600x900 electron tools/party-shots.js
//   SHOT_OUT=<Ordner> SHOT_LEVEL=4 SHOT_SET='{"noFlash":true}' electron tools/party-shots.js
//   SHOT_AT=66,95 Stellen im Song (s) · SHOT_VIEW=cover|mix|lyrics|party · SHOT_SEQ=8 Bildfolge über einen Songwechsel
//   SHOT_SEQ_MS=150 Abstand der Bilder der Folge · SHOT_SEQ_DIR=prev Wechsel rückwärts
const { app, BrowserWindow, session } = require("electron");
const fs = require("fs"), path = require("path"), http = require("http");
const { SHAPES, raw } = require("../tests/unit/songshapes.js");

const ROOT = path.join(__dirname, "..");
const OUT = process.env.SHOT_OUT || path.join(ROOT, "tests", "e2e", "out", "shots");
const ALL = "club festival stadium home warehouse beach rooftop cathedral jazzbar forest hall cellar space neon pub skihut desert".split(" ");
const VENUES = (process.env.SHOT_VENUES || ALL.join(",")).split(",").filter(Boolean);
const SIZES = (process.env.SHOT_SIZES || "820x620,1600x900").split(",").map((s) => s.split("x").map(Number));
const LEVEL = Number(process.env.SHOT_LEVEL) || 3;
const AT = (process.env.SHOT_AT || "66,95").split(",").map(Number);
const VIEW = process.env.SHOT_VIEW || "party";
const SEQ = Number(process.env.SHOT_SEQ) || 0, SEQ_MS = Number(process.env.SHOT_SEQ_MS) || 150;
const SETTINGS = {
  preset: "full", presetBase: "full", glass: true, particles: true, grain: true, beat: true, tilt: true, cascade: true, calm: false, lite: false,
  noFlash: false, partyCrowd: true, lyrPlayful: false, partyLevel: LEVEL, partyLive: false, partyWishes: false,
  partyDirector: true, partyDJ: true, partyBlend: true, partyOnline: false, imMode: VIEW,
  ...JSON.parse(process.env.SHOT_SET || "{}"),
};
SHAPES.perf = { bpm: 128, kick: "four", parts: [["intro", 8, -15], ["break", 8, -14], ["pre", 8, -13, { rise: -9, dip: true }], ["drop", 16, -5], ["break", 8, -15], ["pre", 8, -13, { rise: -9, dip: true }], ["drop", 16, -5], ["break", 8, -14], ["pre", 4, -12, { rise: -9, dip: true }], ["drop", 16, -5], ["outro", 8, -13]] };
const SONGS = [raw("perf"), raw("rock")].map(({ truth, ...d }) => d);

app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("mute-audio");
if (process.env.SHOT_SW) app.commandLine.appendSwitch("disable-gpu");
app.on("window-all-closed", () => {});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const theme = fs.readFileSync(path.join(ROOT, "Mirage", "theme.js"), "utf8"), css = fs.readFileSync(path.join(ROOT, "Mirage", "user.css"), "utf8");
  const fake = fs.readFileSync(path.join(ROOT, "tests", "e2e", "fake-spotify.js"), "utf8");
  const ana = `(() => { const A = ${JSON.stringify(SONGS)}; Spicetify.getAudioData = async (uri) => { await new Promise((r) => setTimeout(r, 200)); const i = parseInt(uri.slice(-6), 10) || 0; return JSON.parse(JSON.stringify(A[i % A.length])); }; __sp.allAnalysis(true); })();`;
  const page = (set) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="Root__main-view" id="main-view" style="position:fixed;inset:0 0 90px 280px;overflow:auto"><div style="height:260px"></div><div role="grid"></div></div>
<footer><div data-testid="volume-bar"><button data-testid="volume-bar-toggle-mute-button"></button></div></footer>
<script>${fake}<\/script><script>${ana}<\/script>
<script>localStorage.setItem("mirage:settings", ${JSON.stringify(JSON.stringify(set))});localStorage.setItem("mirage:welcomed", "1");<\/script>
<script>${theme.replace(/<\/script>/g, "<\\/script>")}<\/script></body></html>`;
  let cur = SETTINGS;
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(page(cur));
  });
  await new Promise((go) => srv.listen(0, "127.0.0.1", go));
  const errors = [];
  for (const [W, H] of SIZES) {
    for (const venue of VIEW === "party" ? VENUES : ["-"]) {
      cur = { ...SETTINGS, partyVenue: venue === "-" ? "auto" : venue };
      const s = session.fromPartition("shots-" + Date.now() + venue + W);
      s.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(http|ws):\/\/(localhost|127\.0\.0\.1)|^data:|^blob:|^devtools:/.test(d.url) }));
      const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: false, contextIsolation: false, session: s } });
      win.webContents.setFrameRate(60);
      win.webContents.setAudioMuted(true);
      win.webContents.on("console-message", (_e, level, msg) => level >= 3 && !/Failed to load resource|net::ERR/.test(msg) && errors.push(venue + ": " + msg.slice(0, 300)));
      const T = (code) => win.webContents.executeJavaScript(code);
      const shot = async (name) => fs.writeFileSync(path.join(OUT, name + ".png"), (await win.webContents.capturePage()).toPNG());
      await win.loadURL(`http://localhost:${srv.address().port}/`);
      await wait(1500);
      await T(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
      await wait(1200);
      await T(`document.querySelector('#mirage-immersive [data-mode="${VIEW}"]')?.click(); 1`);
      await T(`__sp.resetArtists(); 1`);
      await wait(3500);
      const tag = `${VIEW === "party" ? venue : VIEW}-${W}x${H}`;
      for (const at of SEQ ? [] : AT) {
        await T(`Spicetify.Player.seek(${Math.round((at - 2.5) * 1000)}); 1`);
        await wait(2500);
        await shot(`${tag}-${at}s`);
      }
      if (SEQ) {
        // Bildfolge über einen Songwechsel: ein Bild davor, dann SEQ Bilder im Abstand SEQ_MS
        await T(`Spicetify.Player.seek(70000); 1`);
        await wait(2500);
        await shot(`${tag}-seq0`);
        await T(`Spicetify.Player.${process.env.SHOT_SEQ_DIR === "prev" ? "back" : "next"}(); 1`);
        const t0 = Date.now();
        for (let i = 1; i <= SEQ; i++) {
          await wait(Math.max(0, t0 + i * SEQ_MS - Date.now()));
          await shot(`${tag}-seq${i}`);
        }
        await wait(2500);
        await shot(`${tag}-seqEnd`);
      }
      win.destroy();
    }
  }
  if (errors.length) console.log("Fehler im Fenster:\n  " + [...new Set(errors)].slice(0, 8).join("\n  "));
  console.log("Bilder in " + OUT);
  srv.close();
  app.exit(0);
});
