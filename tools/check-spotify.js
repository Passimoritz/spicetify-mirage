// Compares the tests' Spotify fake (tests/e2e/fake-spotify.js) with the installed Spotify and Spicetify versions.
// Only reads files. Run it after a Spotify update: npm run check:spotify
//   node tools/check-spotify.js --xpui <folder>   a freshly unpacked client without Spicetify (nightly check on GitHub):
//                                                 then only the checks on the client; those on the Spicetify wrapper are skipped
//   node tools/check-spotify.js --port 9222       port of the live check (Spotify started with --remote-debugging-port)
// Plus a report that does not affect the result: which keys of the product state
// (Spicetify.Platform.ProductStateAPI.getValues()) might belong to the explicit content filter – in the client
// (all keys containing "explicit" that sit next to the product state) and, when Spotify runs with an open debug
// port, live from getValues() itself.
const fs = require("fs"), path = require("path"), http = require("http");

const arg = (name) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : "";
};
const wrapperPath = path.join(process.env.LOCALAPPDATA || "", "spicetify", "jsHelper", "spicetifyWrapper.js");
const xpuiDir = arg("xpui") || path.join(process.env.APPDATA || "", "Spotify", "Apps", "xpui");
const hasWrapper = !arg("xpui") && fs.existsSync(wrapperPath);
if (arg("xpui") && !fs.existsSync(xpuiDir)) {
  // an explicitly given folder is missing: that is an error (CI), not "nothing to check"
  console.error("Folder from --xpui not found: " + xpuiDir);
  process.exit(2);
}
if (!fs.existsSync(xpuiDir) || (!arg("xpui") && !hasWrapper)) {
  console.log("Spotify or Spicetify not found, nothing to check.");
  process.exit(0);
}
const wrapper = hasWrapper ? fs.readFileSync(wrapperPath, "utf8") : "";
const files = fs.readdirSync(xpuiDir).filter((f) => /\.(js|css)$/.test(f));
const texts = new Map();
const read = (f) => {
  if (!texts.has(f)) texts.set(f, fs.readFileSync(path.join(xpuiDir, f), "utf8"));
  return texts.get(f);
};
const inClient = (text) => files.some((f) => read(f).includes(text));
// the exact version is in the client itself (since 1.3 in xpui-modules.js)
const version = files.filter((f) => f.endsWith(".js")).map((f) => /clientVersion:"(\d+\.\d+\.\d+\.\d+\.g[0-9a-f]+)"/.exec(read(f))).find(Boolean)?.[1];
console.log(`Spotify ${version || "(version unknown)"}${hasWrapper ? "" : " – without Spicetify, client checks only"}\n`);

// this is how the fake behaves (as of Spotify 1.3.10.2586, Spicetify 2.46.7); if anything here changes, the fake must be updated.
// A leading "W:" means: checks the Spicetify wrapper (skipped with --xpui)
const CHECKS = [
  ["W:setMute clicks .volume-bar__icon-button", () => wrapper.includes('setMute:e=>{e!==Spicetify.Player.getMute()&&document.querySelector(".volume-bar__icon-button")?.click()}')],
  ["the client has no such button (hence volume instead of setMute)", () => !inClient("volume-bar__icon-button")],
  ["W:getMute reads the volume", () => wrapper.includes("getMute:()=>Spicetify.Player.getVolume()===0")],
  ["W:getVolume reads PlaybackAPI._volume", () => wrapper.includes("getVolume:()=>Spicetify.Platform.PlaybackAPI._volume")],
  ["W:setVolume goes to PlaybackAPI.setVolume", () => wrapper.includes("setVolume:e=>{Spicetify.Platform.PlaybackAPI.setVolume(e)}")],
  // since 1.3.10: setVolume only sends to the service (with source and connectLoggingParams), the new value only comes
  // back via subVolume; _volume is a getter/setter around __volume, the setter notifies the MuteHelper
  ["PlaybackAPI.setVolume only sends to the service", () => inClient("async setVolume(e){this._playbackService.setVolume({source:") && inClient("volume:e,connectLoggingParams:void 0})}")],
  ["PlaybackAPI._volume is a getter/setter around __volume", () => inClient("get _volume(){return this.__volume}set _volume(e){this._muteHelper.onVolumeChange(e),this.__volume=e}")],
  ["the new value comes via subVolume", () => inClient("this._playbackService.subVolume({},") && inClient("this._isVolumeAdjustable&&(this._volume=t)")],
  ["MuteHelper: volume 0 means muted, remembers the last one", () => inClient("onVolumeChange(e){0!==e&&(this._volumeBehindMute=e),this.setMuted(0===e)}")],
  ["PlaybackAPI's getVolume() is async and returns -1 without an adjustable device", () => inClient("async getVolume(){return this.getVolumeInternal()}") && inClient("getVolumeInternal(){return this._isAvailable&&this._isVolumeAdjustable?this._volume:-1}")],
  ["W:Queue is origin._queue._state ?? _queue._queue", () => wrapper.includes("Spicetify.Player.origin?._queue?._state??Spicetify.Player.origin?._queue?._queue")],
  ["the queue has _queue and no _state", () => inClient("_queue=null;_queueState;") && !inClient("_queue=null;_queueState;_state")],
  ["W:next calls skipToNext", () => wrapper.includes("next:()=>{Spicetify.Player.origin.skipToNext()}")],
  ["W:seek treats fractions from 0 to 1 as a share", () => wrapper.includes("!Number.isInteger(e)&&e>=0&&e<=1?Math.round(e*Spicetify.Player.origin._state.duration):e")],
  ["W:play calls resume, pause calls pause", () => wrapper.includes("play:()=>{Spicetify.Player.origin.resume()}") && wrapper.includes("pause:()=>{Spicetify.Player.origin.pause()}")],
  ["W:getProgress computes from timestamp and positionAsOfTimestamp", () => wrapper.includes("(e.isPaused?0:Date.now()-e.timestamp)+e.positionAsOfTimestamp")],
];
// places that use the background color for text: transparent in Mirage, so handled one by one in user.css
const HANDLED = [".Psc6sReKFsPXwnz1kvAR", ".MhQ4IslqUKbPFP5sNq10", ".POWlFlLUUtmA_JBtM3Wo", "._ZnH9lmh923t4tl8cMA3", ".lZy6JZ8BZVFg6777c7tA", ".Ft36YPR1lXFmnL4mDPp3",
  // 1.3.13 snapshot divider marker: --background-tinted-base is a faint white in Mirage, so it stays as subtle as intended
  ".DDSqWx_w9NPxYFTktDIq .f66tsKGSDyllM8qPmSZ1"];
const usesBg = new Set();
for (const f of files.filter((x) => x.endsWith(".css"))) {
  // Spicetify adds user.css and colors.css, they don't belong to Spotify
  if (/^(user|colors)\.css$/.test(f)) continue;
  for (const m of read(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    // all Encore surface colors that Mirage makes transparent or nearly transparent (user.css, .encore-dark-theme)
    if (/(^|;)color:var\(--background-(base|press|highlight|tinted-base|tinted-highlight)\)/.test(m[2])) m[1].split(",").forEach((x) => usesBg.add(x.trim()));
  }
}
const fresh = [...usesBg].filter((x) => !HANDLED.includes(x));
CHECKS.push([`no new text in a background color${fresh.length ? ": " + fresh.join(", ") : ""}`, () => !fresh.length]);
let bad = 0;
for (const [label, test] of CHECKS) {
  const name = label.replace(/^W:/, "");
  if (name !== label && !hasWrapper) {
    console.log(`-      ${name} (needs Spicetify)`);
    continue;
  }
  const pass = !!test();
  if (!pass) bad++;
  console.log(`${pass ? "ok    " : "DIFFER"} ${name}`);
}
console.log(bad ? `\n${bad} difference(s): check tests/e2e/fake-spotify.js and the games.` : "\nThe fake matches this version.");

/* ---- Explicit content filter: keys in the product state (report only, does not change the result) */
// In the client: strings containing "explicit" that look like a key (no translation keys with a dot)
// and sit next to the product state (productState, ProductState, getValues, the settings' "static identifier=")
const PS_NEAR = /productState|ProductState|product_state|getValues|static identifier=/;
function explicitInClient() {
  const keys = new Map();
  for (const f of files.filter((x) => x.endsWith(".js"))) {
    const text = read(f);
    for (const m of text.matchAll(/["']([a-z0-9_-]*explicit[a-z0-9_-]*)["']/gi)) {
      const k = m[1];
      if (k.toLowerCase() === "explicit") continue;
      const near = PS_NEAR.test(text.slice(Math.max(0, m.index - 200), m.index + 200));
      const e = keys.get(k) || { n: 0, near: false };
      keys.set(k, { n: e.n + 1, near: e.near || near });
    }
  }
  return keys;
}
// Live: Spotify with --remote-debugging-port, getValues() over the DevTools protocol (read only)
function getJson(url, ms) {
  return new Promise((ok) => {
    const req = http.get(url, { timeout: ms }, (res) => {
      let s = "";
      res.on("data", (d) => (s += d));
      res.on("end", () => {
        try {
          ok(JSON.parse(s));
        } catch {
          ok(null);
        }
      });
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => ok(null));
  });
}
async function explicitLive(port) {
  const pages = await getJson(`http://127.0.0.1:${port}/json`, 800);
  const page = (pages || []).find((p) => p.type === "page" && /xpui/.test(p.url || "") && p.webSocketDebuggerUrl);
  if (!page) return null;
  const WS = globalThis.WebSocket || require("ws");
  const ws = new WS(page.webSocketDebuggerUrl);
  const expr = `(async () => {
    const api = window.Spicetify?.Platform?.ProductStateAPI;
    if (!api?.getValues) return { missing: true };
    const v = (await api.getValues()) || {};
    return { total: Object.keys(v).length, hits: Object.fromEntries(Object.entries(v).filter(([k]) => /explicit/i.test(k))) };
  })()`;
  return new Promise((ok) => {
    const t = setTimeout(() => (ws.close(), ok({ error: "no answer" })), 5000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true, returnByValue: true } }));
    ws.onerror = () => (clearTimeout(t), ok({ error: "connection failed" }));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id !== 1) return;
      clearTimeout(t);
      ws.close();
      ok(msg.result?.exceptionDetails ? { error: msg.result.exceptionDetails.text } : msg.result?.result?.value || { error: "empty" });
    };
  });
}
(async () => {
  console.log("\nExplicit content filter (ProductStateAPI.getValues()) – report only:");
  const found = [...explicitInClient()].sort((a, b) => b[1].near - a[1].near || a[0].localeCompare(b[0]));
  const near = found.filter(([, e]) => e.near);
  console.log(near.length ? `  in the client next to the product state: ${near.map(([k]) => k).join(", ")}` : "  in the client: NO key containing 'explicit' next to the product state");
  const other = found.filter(([, e]) => !e.near).map(([k]) => k);
  if (other.length) console.log(`  other candidates containing 'explicit': ${other.join(", ")}`);
  if (arg("xpui")) return;
  const port = Number(arg("port")) || 9222;
  const live = await explicitLive(port);
  if (!live) console.log(`  live: not checked (start Spotify with --remote-debugging-port=${port})`);
  else if (live.error) console.log(`  live: not checked (${live.error})`);
  else if (live.missing) console.log("  live: Spicetify.Platform.ProductStateAPI.getValues is missing");
  else {
    const hits = Object.entries(live.hits);
    console.log(hits.length ? `  live in getValues() (${live.total} keys): ${hits.map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(", ")}` : `  live: getValues() (${live.total} keys) has NO key containing 'explicit'`);
  }
})().finally(() => process.exit(bad ? 1 : 0));
