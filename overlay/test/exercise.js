#!/usr/bin/env node
// Bedient die Fenster der App wirklich (über Chromiums Fernsteuerung, --remote-debugging-port) – gedacht für den
// Rechner eines Entwicklers nach einem Electron-Sprung, nicht für CI:
//
//   npm run exercise                       aus dem Quelltext
//   npm run exercise -- dist/win-unpacked  der gebaute App-Ordner
//   EXERCISE_SHOTS=<Ordner>                Bildschirmfotos der Fenster dorthin
//
// Einstellungsfenster: Kopfzeile neben den Fensterknöpfen (titlebar-area), Schalter, Raster, Bildschirmwahl,
// Größe ändern, Statuszeile für Hinweise. Assistent: erster Start, alle vier Schritte, „Fertig“.
// Wie smoke.js mit eigenem Einstellungsordner und eigenen Ports; eine laufende Installation bleibt unberührt.
const fs = require("fs");
const path = require("path");
const http = require("http");
const net = require("net");
const { WebSocket } = require("ws");
const { launch, waitFor, sleep, cleanup } = require("./smoke.js");

const SHOTS = process.env.EXERCISE_SHOTS || "";
const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, "127.0.0.1", () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});
const getJson = (url) => new Promise((resolve) => {
  http.get(url, (res) => {
    let s = "";
    res.on("data", (c) => (s += c));
    res.on("end", () => { try { resolve(JSON.parse(s)); } catch { resolve(null); } });
  }).on("error", () => resolve(null));
});
// Seite (z. B. settings.html) → kleine Fernbedienung: js(ausdruck) wertet in der Seite aus
async function attach(port, page) {
  const target = await waitFor(async () => ((await getJson(`http://127.0.0.1:${port}/json/list`)) || []).find((x) => x.type === "page" && x.url.split(/[?#]/)[0].endsWith("/" + page)), 15000, `window ${page}`);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => (ws.once("open", resolve), ws.once("error", reject)));
  let id = 0;
  const wait = new Map();
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    if (m.id && wait.has(m.id)) (wait.get(m.id)(m), wait.delete(m.id));
  });
  const send = (method, params = {}) => new Promise((resolve) => (wait.set(++id, resolve), ws.send(JSON.stringify({ id, method, params }))));
  const js = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(`${page}: ${r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text}`);
    return r.result?.result?.value;
  };
  const shot = async (name) => {
    if (!SHOTS) return;
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.mkdirSync(SHOTS, { recursive: true });
    if (r.result?.data) fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64"));
  };
  return { js, shot, close: () => ws.close() };
}
// Kopfzeile: liegt alles im freien Teil der Titelleiste, und passt die Seite in die Breite?
const HEAD = `(() => {
  const o = navigator.windowControlsOverlay, r = o?.getTitlebarAreaRect?.();
  const h = document.querySelector("header"), kids = [...h.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width);
  const cs = getComputedStyle(h);
  return { overlay: !!o?.visible, area: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null, padLeft: parseFloat(cs.paddingLeft), padRight: parseFloat(cs.paddingRight),
    left: Math.min(...kids.map((b) => b.left)), right: Math.max(...kids.map((b) => b.right)), inner: innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth };
})()`;
function checkHead(h, what) {
  if (h.scroll > h.client) throw new Error(`${what}: page is wider than the window (${h.scroll} > ${h.client})`);
  if (!h.overlay || !h.area) return `${what}: no window controls overlay here (${JSON.stringify(h)})`;
  if (h.left < h.area.x || h.right > h.area.x + h.area.width + 0.5) throw new Error(`${what}: header content ${h.left}…${h.right} leaves the free title bar area ${h.area.x}…${h.area.x + h.area.width}`);
  return `${what}: content ${Math.round(h.left)}…${Math.round(h.right)} inside free area ${h.area.x}…${h.area.x + h.area.width} of ${h.inner} (padding ${h.padLeft}/${h.padRight})`;
}

async function main() {
  const build = process.argv.slice(2).find((a) => !a.startsWith("-")) || "";
  const log = [];
  let failed = 0;
  const step = async (name, fn) => {
    try {
      const note = await fn();
      console.log(`ok   ${name}${note ? ` – ${note}` : ""}`);
      log.push(name);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name} – ${e?.message || e}`);
    }
  };
  const must = (c, text) => { if (!c) throw new Error(text); };

  /* ---- 1) Einstellungsfenster */
  {
    const port = await freePort();
    const app = await launch({ build, args: [`--remote-debugging-port=${port}`] });
    try {
      const page = await attach(port, "settings.html");
      await waitFor(() => page.js(`!!document.querySelector("#grid9 button") && (document.querySelector("[data-t]")?.textContent.length || 0) > 0`), 8000, "settings rendered");
      await step("settings: header keeps clear of the window buttons (860 wide)", async () => checkHead(await page.js(HEAD), "860"));
      await page.shot("settings-860");
      await step("settings: switches change the stored settings", async () => {
        const before = (await app.status()).cfg;
        await page.js(`["showAlbum", "progress", "volumeOsd"].forEach((k) => document.querySelector('input[data-key="' + k + '"]').click())`);
        const s = await waitFor(async () => {
          const c = (await app.status()).cfg;
          return c.showAlbum === !before.showAlbum && c.progress === !before.progress && c.volumeOsd === !before.volumeOsd ? c : null;
        }, 4000, "three switches stored");
        return `showAlbum ${s.showAlbum}, progress ${s.progress}, volumeOsd ${s.volumeOsd}`;
      });
      await step("settings: position grid, style and screen choice", async () => {
        const n = await page.js(`(() => { document.querySelector('#grid9 button[data-v="bottom-right"]').click(); document.querySelector('.styles button[data-v="card"]').click(); const s = document.querySelectorAll(".screen"); s[s.length - 1].click(); return s.length; })()`);
        must(n >= 1, "no screens drawn");
        const want = await page.js(`(() => { const s = document.querySelectorAll(".screen"); return s[s.length - 1].dataset.id; })()`);
        const c = await waitFor(async () => {
          const x = (await app.status()).cfg;
          return x.anchor === "bottom-right" && x.style === "card" && x.display === want ? x : null;
        }, 4000, "anchor, style and display stored");
        must((await page.js(`document.querySelector('.screen[aria-pressed="true"]')?.dataset.id`)) === want, "chosen screen is not marked");
        return `${n} screen(s), display ${c.display}`;
      });
      await step("settings: a preview appears in the overlay window after a change", async () => {
        const s = await waitFor(async () => {
          const x = await app.status();
          return x.overlay.visible && x.overlay.title ? x : null;
        }, 6000, "overlay preview visible");
        return `"${s.overlay.title}"`;
      });
      for (const [w, h] of [[640, 560], [1400, 900], [860, 760]]) {
        await step(`settings: resize to ${w}×${h}`, async () => {
          await app.act("resize", [w, h]);
          await waitFor(async () => (await page.js("innerWidth")) === w, 4000, `window ${w} wide`);
          await sleep(200);
          must((await page.js(`document.querySelectorAll(".screen").length`)) >= 1, "screen map is empty after resize");
          await page.shot(`settings-${w}`);
          return checkHead(await page.js(HEAD), String(w));
        });
      }
      await step("settings: a note that no notification could show appears as status line and tray badge", async () => {
        await app.act("note");
        const text = await waitFor(() => page.js(`document.querySelector("#note").hidden ? "" : document.querySelector("#noteText").textContent`), 3000, "status line visible");
        const s = await app.status();
        must(s.trayBadge === true && s.notes.length === 1, `tray badge ${s.trayBadge}, notes ${s.notes.length}`);
        must(await page.js(`!document.querySelector("#noteBtn").hidden && document.querySelector("#noteBtn").textContent.length > 0 && !!document.querySelector("#noteX").getAttribute("aria-label")`), "button or dismiss name missing");
        await page.js(`scrollTo(0, 0)`);
        await page.shot("settings-note");
        await page.js(`document.querySelector("#noteX").click()`);
        await waitFor(() => page.js(`document.querySelector("#note").hidden`), 3000, "status line gone after dismiss");
        const s2 = await app.status();
        must(s2.trayBadge === false && s2.notes.length === 0, "note still there after dismiss");
        return `"${text}"`;
      });
      await step("settings: no errors in any window", async () => {
        const s = await app.status();
        must(!s.errors.length, JSON.stringify(s.errors, null, 1));
      });
      page.close();
    } finally {
      app.kill();
      await Promise.race([app.exit, sleep(3000)]);
      cleanup(app.userData);
    }
  }

  /* ---- 2) Assistent: erster Start ohne Einstellungsdatei */
  {
    const port = await freePort();
    const app = await launch({ build, seed: null, args: [`--remote-debugging-port=${port}`] });
    try {
      const page = await attach(port, "setup.html");
      await waitFor(() => page.js(`(document.querySelector("#next")?.textContent.length || 0) > 0`), 8000, "wizard rendered");
      await step("wizard: opens on first start, settings window does not", async () => {
        const s = await app.status();
        must(s.setup.visible && !s.settings.open, `setup ${JSON.stringify(s.setup)}, settings ${JSON.stringify(s.settings)}`);
        must(s.cfg.setupDone === false, "setupDone already set");
        return checkHead(await page.js(HEAD), "wizard");
      });
      for (let n = 1; n <= 4; n++) {
        await step(`wizard: step ${n}`, async () => {
          const seen = await page.js(`(() => { const s = [...document.querySelectorAll(".step")].filter((x) => !x.inert); return { n: s.length, step: s[0]?.dataset.step, text: document.querySelector("#stepText").textContent, fields: s[0]?.querySelectorAll("button, input, select").length }; })()`);
          must(seen.n === 1 && seen.step === String(n), `visible step ${JSON.stringify(seen)}`);
          // im ersten Schritt eine Wahl treffen: sie gilt sofort
          if (n === 1) await page.js(`document.querySelector('.step:not([inert]) button[data-v]')?.click()`);
          await page.shot(`wizard-${n}`);
          if (n < 4) await page.js(`document.querySelector("#next").click()`);
          return `${seen.text}, ${seen.fields} controls`;
        });
      }
      await step("wizard: back and forth, then finish closes it and remembers", async () => {
        await page.js(`document.querySelector("#back").click()`);
        must((await page.js(`[...document.querySelectorAll(".step")].find((x) => !x.inert).dataset.step`)) === "3", "back did not go to step 3");
        await page.js(`document.querySelector("#next").click(); document.querySelector("#next").click()`);
        await waitFor(async () => !(await app.status()).setup.open, 4000, "wizard closed");
        const s = await app.status();
        must(s.cfg.setupDone === true, "setupDone not stored");
        must(JSON.parse(fs.readFileSync(path.join(app.userData, "settings.json"), "utf8")).setupDone === true, "setupDone not in settings.json");
        must(!s.errors.length, JSON.stringify(s.errors, null, 1));
      });
    } finally {
      app.kill();
      await Promise.race([app.exit, sleep(3000)]);
      cleanup(app.userData);
    }
  }
  console.log(failed ? `\n${failed} step(s) failed` : `\nall ${log.length} steps passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
