// Visual check against a (new) Spotify: renders whole pages – home, playlist, album, artist, search with
// suggestions; each with top bar, library, right sidebar and player bar – with Spotify's REAL stylesheets
// plus Mirage/user.css in a hidden, muted Electron window, saves pictures and checks what actually breaks
// after Spotify updates:
//   layout    panels are missing, collapsed, overlapping or outside the window
//   plate     a panel has lost its glass plate (content floats over the stage) or Spotify covers it
//   overflow  buttons, cells, headings are cut off sideways or stick out of a bar
//   contrast  text below 3 : 1 on its real background (measured on the screenshot, with the text hidden)
//   dropdown  the search suggestions' plate is shorter than its list or see-through
//   selector  an entry from src/selectors.js matches nothing on a page whose fake contains it
//
//   npm run check:visual                                   installed Spotify → %TEMP%\mirage-visual
//   npm run check:visual -- --xpui <folder> --cssmap <css-map.json> --out <folder>     freshly unpacked xpui.spa
//   … --pages home,search --sizes 1600x900 --modes dark --css <user.css> --known <known.json> --strict
// Output: <out>/report.json, <out>/summary.md, <out>/<page>-<size>-<scheme>.png
// Exit: 0 clean (or only known findings from tests/visual/known.json), 1 new findings, 2 input missing,
//       3 Spicetify's name list does not fit this Spotify version (no verdict possible).
// No network except Google Fonts (Outfit, as user.css loads it); Spotify's fonts come from xpui/fonts.
const { app, BrowserWindow, protocol, session, net } = require("electron");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { loadXpui } = require("./xpui.js");
const { build: buildPages } = require("./pages.js");
const { build: buildPalettes } = require("./palettes.js");
const { measure } = require("./measure.js");

const REPO = path.join(__dirname, "..", "..");
const arg = (name, def) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const XPUI = arg("xpui", path.join(process.env.APPDATA || "", "Spotify", "Apps", "xpui"));
const CSSMAP = arg("cssmap", "");
const CSS = path.resolve(arg("css", path.join(REPO, "Mirage", "user.css")));
const OUT = path.resolve(arg("out", path.join(os.tmpdir(), "mirage-visual")));
const KNOWN_FILE = path.resolve(arg("known", path.join(REPO, "tests", "visual", "known.json")));
const ONLY = (arg("pages", "") || "").split(",").filter(Boolean);
const SIZES = arg("sizes", "1600x900,1000x700").split(",").map((s) => s.split("x").map(Number));
const MODES = arg("modes", "dark,light").split(",");
const PAL = arg("pal", "warm");
const STRICT = process.argv.includes("--strict");
const NEED = 3;
// panels that carry a glass plate (the main panels that user.css turns into floating glass plates, and the player bar)
const EXPECT_PLATE = ["left-sidebar", "main-view", "right-sidebar", "now-playing-bar"];

if (!fs.existsSync(XPUI) || !fs.readdirSync(XPUI).some((f) => f.endsWith(".css"))) {
  // an explicitly given folder is missing: that is an error (CI), not "nothing to check"
  if (arg("xpui", "")) {
    console.error("Folder from --xpui not found or without stylesheets: " + XPUI);
    process.exit(2);
  }
  console.log("Spotify not found (" + XPUI + "), nothing to render.");
  process.exit(0);
}
if (CSSMAP && !fs.existsSync(CSSMAP)) {
  console.error("Name list from --cssmap not found: " + CSSMAP);
  process.exit(2);
}

app.commandLine.appendSwitch("mute-audio");
app.commandLine.appendSwitch("autoplay-policy", "user-gesture-required");
app.commandLine.appendSwitch("force-device-scale-factor", "1");
// the same colors in every picture (contrast is measured on the pixels)
app.commandLine.appendSwitch("force-color-profile", "srgb");
protocol.registerSchemesAsPrivileged([{ scheme: "mui", privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// errors end the run instead of hanging behind an invisible error window
for (const ev of ["uncaughtException", "unhandledRejection"]) {
  process.on(ev, (e) => {
    console.error(e);
    app.exit(2);
  });
}
setTimeout(() => {
  console.error("Timed out");
  app.exit(2);
}, 8 * 60e3).unref();

const xp = loadXpui(XPUI, CSSMAP);
if (CSSMAP) {
  console.log(`Name list: ${xp.mapped} of ${xp.mapTotal} names appear in this version's stylesheets`);
  // like check-selectors.js: if hardly anything matches, the list belongs to another Spotify version – then the
  // panels in the fake would have other names than in the stylesheets and every picture would be "broken"
  if (xp.mapped < 250) {
    console.log("The name list does not fit this Spotify version, so nothing is said about the look.");
    process.exit(3);
  }
}
const E = xp.encore;
const dd = xp.dropdown();
const P = buildPages(E, dd, xp.has);
const SEL = vm.runInNewContext("(" + /const SEL = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(path.join(REPO, "src", "selectors.js"), "utf8"))[1] + ")");
const pageIds = Object.keys(P.PAGES).filter((p) => !ONLY.length || ONLY.includes(p));

const TYPES = { ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".png": "image/png" };
const serve = (file) => (fs.existsSync(file) ? new Response(fs.readFileSync(file), { headers: { "content-type": TYPES[path.extname(file)] || "application/octet-stream" } }) : new Response("", { status: 404 }));
const pages = new Map();

// stage behind it as in the theme: base color with soft lights in the three key colors
const HARNESS = `html,body{margin:0;height:100%;overflow:hidden}a{color:inherit;text-decoration:none}#main,.Root{height:100%}
#mirage-stage>i{position:absolute;inset:0;background:
 radial-gradient(45% 60% at 12% 10%,rgba(var(--m-a-rgb),var(--h-haze)),transparent 70%),
 radial-gradient(40% 60% at 85% 30%,rgba(var(--m-b-rgb),var(--h-haze)),transparent 70%),
 radial-gradient(50% 60% at 50% 110%,rgba(var(--m-c-rgb),calc(var(--h-haze) * .7)),transparent 70%)}`;
const NO_TEXT = `*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;transition:none!important}::placeholder{color:transparent!important}`;

function pageHtml(id, side, mode, data) {
  const sc = data.schemes[mode];
  const pal = data.palettes[mode].find((p) => p.name === PAL) || data.palettes[mode][0];
  const links = xp.files.map((f) => `<link rel="stylesheet" href="/xpui/${f}">`).join("");
  // order as in the client: Spotify in head, scheme + Mirage in body (Spicetify appends them there)
  return `<!doctype html><html lang="de" dir="ltr" class="encore-dark-theme encore-layout-themes mirage-vinyl mirage-glass mirage-playing${sc.light ? " mirage-light" : ""}" data-m-page="${P.PAGES[id].mPage}" data-m-scheme="${sc.name}" style="${pal.vars}--h-haze:${mode === "light" ? 0.35 : 0.5}">
<head><meta charset="utf-8">${links}<style id="mirage-scheme">html:root{${sc.vars}}</style><style>${HARNESS}</style></head>
<body><link rel="stylesheet" href="/mirage/user.css"><div id="mirage-stage"><i></i></div>${P.shell(id, { side })}</body></html>`;
}

/* ---- Contrast on the picture */
const lum = ([r, g, b]) => {
  const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (x, y) => {
  const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};
const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
// 12 points per text inside its visible box; the lower quartile counts (a single outlier at the edge does not)
function contrastOf(t, bmp, W, H) {
  const [x, y, w, h] = t.box, vals = [];
  let bgSum = [0, 0, 0];
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 3; k++) {
      const sx = Math.min(W - 1, Math.max(0, Math.round(x + 1 + ((w - 2) * (i + 0.5)) / 4)));
      const sy = Math.min(H - 1, Math.max(0, Math.round(y + 1 + ((h - 2) * (k + 0.5)) / 3)));
      const o = (sy * W + sx) * 4;
      // toBitmap(): BGRA
      const bg = [bmp[o + 2], bmp[o + 1], bmp[o]];
      const a = t.color[3];
      const fg = [0, 1, 2].map((c) => t.color[c] * a + bg[c] * (1 - a));
      vals.push(ratio(fg, bg));
      bgSum = bgSum.map((v, c) => v + bg[c]);
    }
  }
  vals.sort((p, q) => p - q);
  return { ratio: vals[Math.floor(vals.length * 0.25)], bg: bgSum.map((v) => v / vals.length) };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const ses = session.fromPartition("mirage-visual");
  ses.protocol.handle("mui", (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    if (p.startsWith("/page/")) return new Response(pages.get(p.slice(6)) || "", { headers: { "content-type": "text/html" } });
    if (p === "/mirage/user.css") return serve(CSS);
    if (p.startsWith("/xpui/")) {
      const name = path.basename(p);
      const css = name.endsWith(".css") ? xp.css(name) : null;
      return css === null ? new Response("", { status: 404 }) : new Response(css, { headers: { "content-type": "text/css" } });
    }
    if (p.startsWith("/fonts/")) return serve(path.join(XPUI, "fonts", path.basename(p)));
    return new Response("", { status: 404 });
  });
  // Spotify's fonts are local (without a checksum in the name); nothing but Google Fonts goes to the network
  ses.protocol.handle("https", (req) => {
    const u = new URL(req.url);
    if (u.host === "encore.scdn.co" && u.pathname.startsWith("/fonts/")) return serve(path.join(XPUI, "fonts", path.basename(u.pathname).replace(/-[0-9a-f]{32}(?=\.woff2?$)/, "")));
    if (u.host === "fonts.googleapis.com" || u.host === "fonts.gstatic.com") return net.fetch(req, { bypassCustomProtocolHandlers: true }).catch(() => new Response("", { status: 404 }));
    return new Response("", { status: 404 });
  });

  const data = await buildPalettes(REPO);
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({ width: 1600, height: 900, useContentSize: true, show: false, webPreferences: { offscreen: true, partition: "mirage-visual", backgroundThrottling: false, contextIsolation: true } });
  win.webContents.setAudioMuted(true);
  const wc = win.webContents;

  const findings = [], shots = [], runs = [];
  for (const id of pageIds) {
    // search also in a tall window: only from 1200 px height does Spotify's list get taller than its box
    const sizes = P.PAGES[id].dropdown ? [...SIZES, [1600, 1300]] : SIZES;
    for (const [w, h] of sizes) {
      const side = w >= 1200;
      for (const mode of MODES) {
        const name = `${id}-${w}x${h}-${mode}`;
        pages.set(name + ".html", pageHtml(id, side, mode, data));
        win.setContentSize(w, h);
        await win.loadURL(`mui://app/page/${name}.html`);
        await wc.executeJavaScript("document.fonts.ready.then(() => 1)");
        // let transitions (up to 0.6 s) finish
        await wait(900);
        const m = await wc.executeJavaScript(`(${measure.toString()})(${JSON.stringify(SEL)}, ${JSON.stringify(EXPECT_PLATE)})`);
        const file = path.join(OUT, name + ".png");
        fs.writeFileSync(file, (await wc.capturePage()).toPNG());
        shots.push(name + ".png");
        // the same picture without text: the real background behind every line
        await wc.insertCSS(NO_TEXT, { cssOrigin: "user" });
        await wc.executeJavaScript("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120))))");
        const img = await wc.capturePage();
        const { width: W, height: H } = img.getSize();
        const bmp = img.toBitmap();
        const where = { page: id, size: `${w}x${h}`, mode };
        for (const f of m.findings) findings.push({ ...f, ...where });
        // contrast: the worst text per spot (panel · element)
        const low = new Map();
        for (const t of m.texts) {
          const c = contrastOf(t, bmp, W, H);
          if (c.ratio >= NEED) continue;
          const key = `${t.region} · ${t.sig}`;
          const cur = low.get(key);
          if (!cur || c.ratio < cur.ratio) low.set(key, { ratio: c.ratio, n: (cur?.n || 0) + 1, text: t.text, fg: hex(t.color), a: t.color[3], bg: hex(c.bg) });
          else cur.n++;
        }
        for (const [key, c] of low) findings.push({ check: "contrast", key, msg: `${key}: ${c.ratio.toFixed(2)} : 1 – "${c.text}" ${c.fg}${c.a < 1 ? ` at ${Math.round(c.a * 100)} %` : ""} on ${c.bg} (${c.n} text${c.n > 1 ? "s" : ""})`, value: +c.ratio.toFixed(2), ...where });
        // selectors: only where the fake contains the spot
        for (const [k, where2] of Object.entries(P.EXPECT)) {
          if (where2.includes(id) && !(m.selectors[k] > 0)) findings.push({ check: "selector", key: `SEL.${k}`, msg: `SEL.${k} matches nothing on the ${id} page (${m.selectors[k] === -1 ? "invalid selector" : "0 elements"})`, ...where });
        }
        runs.push({ ...where, panels: m.panels, dropdown: m.dropdown, selectors: m.selectors, texts: m.texts.length });
        console.log(`${name}: ${m.texts.length} texts, ${findings.filter((f) => f.page === id && f.size === where.size && f.mode === mode).length} findings`);
      }
    }
  }

  /* ---- Names in the fake that this Spotify version no longer has (note: the picture is no longer faithful there) */
  const html = pageIds.map((id) => P.shell(id)).join("\n");
  const tokens = new Set();
  for (const m of html.matchAll(/class="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) if (/^(main-|Root__|LayoutResizer__|playlist-|search-|playback-|player-controls|progress-bar|x-progressBar|standalone-|e-\d)/.test(c)) tokens.add(c);
  const drift = [...tokens].filter((c) => !xp.has(c) && !(/^e-\d+-text-/.test(c) && xp.has(c.replace(/^e-\d+-/, "encore-")))).sort();
  if (!dd) drift.push("(search dropdown: its markup was not found in the client's scripts – built without Spotify's classes)");

  /* ---- Subtract known findings, summarize */
  const known = fs.existsSync(KNOWN_FILE) ? JSON.parse(fs.readFileSync(KNOWN_FILE, "utf8")).known || [] : [];
  const used = new Set();
  const isKnown = (f) => {
    if (STRICT) return null;
    const k = known.find((x) => x.check === f.check && f.key.includes(x.key) && (!x.pages || x.pages.includes(f.page)) && (!x.modes || x.modes.includes(f.mode)) && (!x.sizes || x.sizes.includes(f.size)) && (x.min === undefined || f.value === undefined || f.value >= x.min - 0.005));
    if (k) used.add(k);
    return k || null;
  };
  // same spot on several pages: one entry with all places it was found
  const group = (list) => {
    const g = new Map();
    for (const f of list) {
      const key = `${f.check}|${f.key}`;
      const e = g.get(key) || { check: f.check, key: f.key, msg: f.msg, value: f.value, where: [] };
      if (f.value !== undefined && (e.value === undefined || f.value < e.value)) {
        e.value = f.value;
        e.msg = f.msg;
      }
      e.where.push(`${f.page} ${f.size} ${f.mode}`);
      g.set(key, e);
    }
    return [...g.values()].sort((a, b) => a.check.localeCompare(b.check) || a.key.localeCompare(b.key));
  };
  const fresh = group(findings.filter((f) => !isKnown(f)));
  const old = group(findings.filter((f) => isKnown(f)));
  const stale = known.filter((k) => !used.has(k) && !STRICT);
  // the fresh package does not always show the version readably: the nightly run passes it in (--spotify)
  const version = arg("spotify", "") || xp.version();
  const report = { spotify: version, encore: E, xpui: XPUI, cssmap: CSSMAP ? { mapped: xp.mapped, total: xp.mapTotal } : null, stylesheets: xp.files.length, pages: pageIds, sizes: SIZES.map((s) => s.join("x")), modes: MODES, need: NEED, failures: fresh, known: old, staleKnown: stale, fixtureDrift: drift, shots, runs };
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));

  const md = [`### Visual check${version ? " – Spotify " + version : ""}`, "", `${runs.length} pages rendered (${pageIds.join(", ")} · ${report.sizes.join(", ")}${pageIds.includes("search") ? ", search also 1600x1300" : ""} · ${MODES.join(", ")}), ${xp.files.length} Spotify stylesheets, Encore ${E}.`, ""];
  if (fresh.length) {
    md.push(`**${fresh.length} new finding${fresh.length > 1 ? "s" : ""}**`, "");
    for (const f of fresh) md.push(`- \`${f.check}\` ${f.msg} — ${f.where.length > 3 ? f.where.slice(0, 3).join(", ") + ` and ${f.where.length - 3} more` : f.where.join(", ")}`);
  } else md.push("No new findings.");
  if (old.length) md.push("", `<details><summary>${old.length} known (tests/visual/known.json)</summary>`, "", ...old.map((f) => `- \`${f.check}\` ${f.msg}`), "", "</details>");
  if (stale.length) md.push("", `No longer found – can be removed from tests/visual/known.json: ${stale.map((k) => `\`${k.check}: ${k.key}\``).join(", ")}`);
  if (drift.length) md.push("", `<details><summary>${drift.length} names in the test pages that this Spotify version no longer has (pictures are less faithful there)</summary>`, "", drift.map((d) => `\`${d}\``).join(", "), "", "</details>");
  fs.writeFileSync(path.join(OUT, "summary.md"), md.join("\n") + "\n");

  console.log(`\nSpotify ${version || "?"} · Encore ${E} · ${xp.files.length} stylesheets · ${runs.length} pages → ${OUT}`);
  if (drift.length) console.log(`Note: ${drift.length} names of the fake no longer exist in this version: ${drift.slice(0, 12).join(", ")}${drift.length > 12 ? " …" : ""}`);
  if (old.length) console.log(`Known (${old.length}, tests/visual/known.json):\n` + old.map((f) => `  [${f.check}] ${f.msg}`).join("\n"));
  if (stale.length) console.log(`No longer found – please remove from tests/visual/known.json: ${stale.map((k) => k.check + ": " + k.key).join("; ")}`);
  if (fresh.length) {
    console.log(`\nNEW FINDINGS (${fresh.length}):\n` + fresh.map((f) => `  [${f.check}] ${f.msg}\n      ${f.where.join(", ")}`).join("\n"));
    app.exit(1);
  } else {
    console.log("No new findings.");
    app.exit(0);
  }
});
