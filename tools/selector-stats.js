// Was kostet Mirages CSS in Spotifys eigener Oberfläche? Misst im kopflosen Electron (Nachbau aus tools/theme-perf.js
// mit Spotifys ECHTEN Stylesheets und dem laufenden Theme) auf großen, realistischen Seiten:
//   1. die Dauer eines vollen Stil-Durchgangs (alle Elemente neu berechnen) – ohne Mirages CSS und mit;
//   2. Chromiums Selektor-Statistik (Trace-Kategorie disabled-by-default-blink.debug, Ereignis „SelectorStats“):
//      je Selektor aus Mirages Stylesheet Zeit, Versuche und Treffer – so sieht man, welche Regeln auf JEDEM Element
//      probiert werden (Sammelbecken: letzter Teil ohne Klasse/ID, z. B. [class*="x"], *, ::selection);
//   3. was man beim Bedienen spürt: rechte Leiste auf/zu, Seitenwechsel, Scrollen einer virtualisierten Liste –
//      Zeit in Stil und Layout (Performance.getMetrics) samt der Übergänge, die dabei starten.
// Alle Varianten laufen im SELBEN Fenster auf demselben DOM (das Stylesheet wird nur über media umgeschaltet) und
// reihum verschachtelt (aus/A/B, B/aus/A, …); berichtet werden Mediane. Einzelne Läufe schwanken um ±40 %.
//   npm run perf:selectors                                   aus (Mirage-CSS ab) gegen Mirage/user.css
//   npm run perf:selectors -- --a alt.css --b Mirage/user.css   zwei Stände vergleichen (A = vorher, B = nachher)
//   … -- --chrome [Pfad]                                     in einem echten Chrome/Edge statt im Electron-Fenster:
//        Spotify 1.3 bringt Chromium 15x mit, Electron 33 nur 130 – und was eine Regel kostet, hängt an der Version
//        (::selection z. B. wird erst ab 134 vererbt und dabei für jedes Element berechnet)
//   … -- --rounds 7 --passes 10 --top 40 --pages home,playlist --only passes,stats,scenarios --out bericht.json
//   … -- --scenarios sidebar,nav --more C=versuch.css        nur diese Szenarien; weitere Stände im selben Lauf
//   … -- --why nav,sidebar                                   WER löst im Szenario die Neuberechnung aus (Chromiums
//        Invalidierungs-Protokoll: geänderte Klasse/Attribut, Grund, „samt Unterbaum“), größte Durchgänge
//   … -- --only diff --a alt.css --b neu.css                 berechnete Stile ALLER Elemente (samt ::before/::after) beider
//        Stände vergleichen, auf allen Seiten und einem Baukasten aus Knöpfen, Chips, Schaltern – für Umbauten,
//        die nichts am Aussehen ändern dürfen (Zustände wie :hover deckt das nicht ab: dafür npm run ui:shots)
//   … -- --bare                                              ganz ohne Mirage (kein theme.js, kein user.css)
// Die Selektor-Statistik bremst den Stil-Durchgang selbst (jede Regel wird gestoppt, im Chromium von Electron 33 mit
// Spotifys 40 000 Selektoren auf Minuten je Durchgang): sie läuft darum mit abgeschalteten Spotify-Stylesheets – an
// Versuchen und Treffern von Mirages Regeln ändert das nichts –, und ihre Zeiten sind nur untereinander vergleichbar.
// Die Dauer eines Durchgangs wird getrennt und ohne Trace gemessen. „aus“ heißt: Mirages Stylesheet ab, theme.js
// läuft weiter (dasselbe DOM, Mirages eigene Ebenen dann ungestaltet); ganz ohne Mirage misst --bare.
const { app, BrowserWindow, session, contentTracing, net } = require("electron");
const fs = require("fs"), path = require("path");
// theme-perf.js bringt den Nachbau der Spotify-Oberfläche mit; der Merker sagt ihm, dass es hier nicht selbst misst
globalThis.__miragePerfLib = true;
const P = require("./theme-perf.js");

const arg = (n, d) => {
  const i = process.argv.indexOf("--" + n);
  return i > 0 ? process.argv[i + 1] : d;
};
const flag = (n) => process.argv.includes("--" + n);
const ROUNDS = Number(arg("rounds", 5)), PASSES = Number(arg("passes", 10)), TOP = Number(arg("top", 40));
const STAT_ROUNDS = Number(arg("stat-rounds", 1)), STAT_PASSES = Number(arg("stat-passes", 2));
const BARE = flag("bare");
const ONLY = new Set((arg("only", "passes,stats,scenarios") || "").split(","));
const OUT_FILE = path.resolve(arg("out", path.join(P.OUT, "selector-stats.json")));
const W = 1600, H = 900, HOST = "app.mirage.test";
// --chrome [Pfad]: statt im Electron-Fenster in einem echten Chromium messen (über Playwright). Ohne Pfad: CHROME_PATH
// oder ein installiertes Chrome/Edge (wie tests/phones), sonst das neueste Chromium aus Playwrights Ablage.
function findChrome() {
  const given = arg("chrome", "");
  if (given && !given.startsWith("--")) return given;
  const installed = require("../tests/phones/chrome.js").findBrowser();
  if (installed) return installed;
  const base = path.join(process.env.LOCALAPPDATA || path.join(require("os").homedir(), process.platform === "darwin" ? "Library/Caches" : ".cache"), "ms-playwright");
  const builds = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => /^chromium-d+$/.test(d)).sort((a, b) => b.split("-")[1] - a.split("-")[1]) : [];
  for (const b of builds) for (const rel of ["chrome-win64/chrome.exe", "chrome-win/chrome.exe", "chrome-linux64/chrome", "chrome-linux/chrome", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]) if (fs.existsSync(path.join(base, b, rel))) return path.join(base, b, rel);
  return "";
}
const CHROME = flag("chrome") ? findChrome() : "";
if (flag("chrome") && !CHROME) { console.log("Kein Chromium gefunden (CHROME_PATH setzen oder --chrome <Pfad>)."); process.exit(2); }
const VARIANTS = BARE ? [{ name: "aus", css: null }] : [{ name: "aus", css: null }, { name: "A", css: path.resolve(arg("a", path.join(P.ROOT, "Mirage", "user.css"))) }];
if (!BARE && arg("b", "")) VARIANTS.push({ name: "B", css: path.resolve(arg("b")) });
// --more C=versuch1.css,D=versuch2.css: weitere Stände im selben Lauf (für Versuche, was eine Regelgruppe kostet)
if (!BARE) for (const m of (arg("more", "") || "").split(",").filter(Boolean)) VARIANTS.push({ name: m.split("=")[0], css: path.resolve(m.split("=").slice(1).join("=")) });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (v) => Math.round(v * 100) / 100;
const median = (a) => {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* ---------------------------------------------------------------- große Seiten */
const { E } = P;
const round = (html) => html.replace(`${E}-card-image"`, `${E}-card-image main-cardImage-circular"`).replace('class="main-image-image"', 'class="main-image-image main-cardImage-circular"');
const shelfRound = (title, from, n) => P.shelf(title, from, n).split('<div class="Card"').map((c, i) => (i ? round(c) : c)).join('<div class="Card"');
const chips = (...names) => `<div style="display:flex;gap:8px;margin-bottom:24px">${names.map((t, i) => P.chip(t, !i)).join("")}</div>`;
const queueRow = (i) => P.row(i, i === 0);
const PAGES = {
  // Startseite: viele Regale (im echten Client rund 7000 Elemente)
  home: `<section data-testid="home-page"><div class="contentSpacing" style="padding-top:64px">${chips("Alle", "Musik", "Podcasts")}${Array.from({ length: 34 }, (_, i) => P.shelf("Regal " + (i + 1), i * 9, 9)).join("")}</div></section>`,
  // Playlist mit 500 Titeln: im DOM stehen nur die Zeilen im Blick (plus Rand), wie bei Spotify
  playlist: `<section data-testid="playlist-page" class="playlist-playlist-playlist">${P.entityHeader("Playlist", "Mirage Mix")}<div class="playlist-playlist-playlistContent contentSpacing" style="padding:0">${P.actionBar()}<div class="contentSpacing">${P.trackList(500)}</div></div></section>`,
  album: `<section data-testid="album-page">${P.entityHeader("Album", "Glass Hours")}<div class="contentSpacing" style="padding:0">${P.actionBar()}<div class="contentSpacing">${P.trackList(18)}</div><div class="contentSpacing">${P.shelf("Mehr von Mirage Ensemble", 60, 8)}${P.shelf("Auch auf", 70, 8)}</div></div></section>`,
  artist: `<section data-testid="artist-page" class="artist-artistOverview-overview">${P.entityHeader("Künstler", "Mirage Ensemble")}<div class="contentSpacing" style="padding:0">${P.actionBar()}<div class="contentSpacing artist-artistOverview-artistOverviewContent"><h2 class="${E}-text-title-small" data-encore-id="text">Beliebt</h2>${P.trackList(10)}</div>
   <div class="contentSpacing">${["Diskografie", "Mit Mirage Ensemble", "Entdeckt auf", "Playlists", "Erscheint auf"].map((t, i) => P.shelf(t, 300 + i * 8, 8)).join("")}${shelfRound("Fans mögen auch", 400, 8)}${shelfRound("Ähnliche Künstler", 410, 8)}</div></div></section>`,
  search: `<div class="contentSpacing" style="padding-top:64px">${chips("Alle", "Songs", "Künstler", "Playlists", "Alben", "Podcasts")}<div class="search-searchResult-tracklist">${P.trackList(4)}</div>${shelfRound("Künstler", 500, 8)}${["Alben", "Playlists", "Podcasts", "Folgen", "Profile", "Genres"].map((t, i) => P.shelf(t, 520 + i * 8, 8)).join("")}</div>`,
};
// Baukasten (nur für den Vergleich --only diff): alle Bausteine des Oberflächen-Prüfstands (tools/ui-harness) und
// Encores Formularteile, wie der Client sie baut (FormToggle, FormCheckbox, FormRadio, alte und neue Chips) –
// damit ein Umbau der Regeln für Knöpfe, Chips und Schalter am berechneten Stil geprüft wird
const form = (kind, i, on, extra = "") => kind === "toggle"
  ? `<label class="${E}-form-toggle" data-encore-id="formToggle"><input type="checkbox" class="${E}-visually-hidden"${on ? " checked" : ""}><span class="${E}-form-toggle__wrapper" style="--encore-form-toggle-semantic-color:var(--essential-bright-accent)"><span class="${E}-form-toggle__indicator"></span></span></label>`
  : `<div class="${kind === "radio" ? E + "-form-radio " : ""}${E}-form-check" data-encore-id="form${kind === "radio" ? "Radio" : "Checkbox"}"><input type="${kind}" id="m-f-${kind}${i}" name="m-f-${kind}"${on ? " checked" : ""}><label for="m-f-${kind}${i}" class="${E}-form-${kind}__label"><span class="${E}-form-${kind}__indicator${kind === "checkbox" ? " " + E + "-form-check-indicator" : ""}${extra}" style="--encore-form-${kind}-semantic-color:var(--essential-bright-accent)"></span><span class="${E}-text-body-small" data-encore-id="text">Auswahl ${i}</span></label></div>`;
const oldChip = (t, on) => `<button class="${E}-legacy-chip ${E}-button-link-reset ${E}-text-body-small${on ? " " + E + "-legacy-chip--selected" : ""}"><span class="${E}-legacy-chip__inner ${E}-overflow-wrap-anywhere${on ? " " + E + "-legacy-chip__inner--selected" : ""}">${t}</span></button>`;
const KIT = `<div class="contentSpacing" style="padding-top:64px"><div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center">${form("toggle", 1, false)}${form("toggle", 2, true)}${form("checkbox", 1, false)}${form("checkbox", 2, true)}${form("checkbox", 3, false, " Encore_indeterminate")}${form("radio", 1, false)}${form("radio", 2, true)}${oldChip("Alt", false)}${oldChip("Alt gewählt", true)}${P.chip("Neu", false)}${P.chip("Neu gewählt", true)}<input type="text" placeholder="Feld"><textarea placeholder="Text"></textarea></div>
 ${require("./ui-harness/fixtures.js").make(E).map((fx) => `<div style="display:flex;flex-wrap:wrap;gap:16px;margin-top:24px">${fx.cells.map(([, h]) => `<div>${h}</div>`).join("")}</div>`).join("")}</div>`;
PAGES.kit = KIT;
// rechte Leiste als Warteschlange (statt „Aktueller Titel“): Titelzeilen in der Seitenleiste
const QUEUE = `<div class="main-buddyFeed-container"><div class="main-buddyFeed-header"><h1 class="${E}-text-body-medium-bold" data-encore-id="text">Warteschlange</h1>${P.tertiary("Schließen")}</div>
 <div class="queue-queuePage-queuePage"><h2 class="${E}-text-body-medium-bold" data-encore-id="text">Aktueller Titel</h2><div role="grid" aria-label="Warteschlange" class="main-trackList-trackList">${queueRow(0)}</div>
 <h2 class="${E}-text-body-medium-bold" data-encore-id="text">Als Nächstes</h2><div role="grid" aria-label="Als Nächstes" class="main-trackList-trackList">${Array.from({ length: 30 }, (_, i) => queueRow(i + 1)).join("")}</div></div></div>`;
const PAGE_LIST = (arg("pages", "") || "home,playlist,album,artist,search,queue").split(",");

// im Fenster: Varianten umschalten, volle Stil-Durchgänge erzwingen, die Szenarien
const INPAGE = `(() => {
  Object.assign(__shell.PAGES, ${JSON.stringify(PAGES)});
  const top = () => document.querySelector(".Root__top-container");
  const aside = document.querySelector("[data-testid=now-playing-view]"), rsb = aside.parentElement, npv = aside.innerHTML;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const X = window.__sel = {};
  X.variant = (v) => {
    document.querySelectorAll("link.m-var").forEach((l) => (l.media = l.dataset.v === v ? "all" : "not all"));
    void document.body.offsetHeight;
  };
  // Spotifys Stylesheets ab/an (nur für die Selektor-Statistik, siehe unten)
  X.spotify = (on) => {
    document.querySelectorAll("link.m-xp").forEach((l) => (l.media = on ? "all" : "not all"));
    void document.body.offsetHeight;
  };
  X.page = (p) => {
    aside.innerHTML = p === "queue" ? ${JSON.stringify(QUEUE)} : npv;
    aside.setAttribute("aria-label", p === "queue" ? "Queue" : "Now playing view");
    __shell.go(p === "queue" ? "playlist" : p);
    void document.body.offsetHeight;
    return document.getElementsByTagName("*").length;
  };
  // voller Stil-Durchgang: eine geerbte Variable an <html> ändern (jedes Element wird neu berechnet, samt
  // Selektor-Suche), dann einen berechneten Wert lesen
  X.pass = (n) => {
    const h = document.documentElement, out = [];
    for (let i = 0; i < n; i++) {
      h.style.setProperty("--m-perf-tick", String(i + Math.random()));
      const t = performance.now();
      void getComputedStyle(document.body).opacity;
      out.push(performance.now() - t);
    }
    return out;
  };
  X.traced = (n) => { console.timeStamp("sel:start"); X.pass(n); console.timeStamp("sel:end"); return 1; };
  // rechte Leiste wie Spotify: Klasse am Container, die Hülle wird aus- und wieder eingehängt
  X.rsb = (open) => {
    top().classList.toggle("Root__top-container--right-sidebar-visible", open);
    if (open) top().insertBefore(rsb, document.querySelector(".Root__now-playing-bar"));
    else rsb.remove();
    void document.body.offsetHeight;
  };
  // berechnete Stile aller Elemente (samt ::before/::after) festhalten und zwei Stände vergleichen
  const snaps = {};
  X.snap = (key) => {
    const out = [];
    for (const el of document.body.querySelectorAll("*")) {
      for (const ps of ["", "::before", "::after"]) {
        const cs = getComputedStyle(el, ps || null);
        if (ps && (cs.content === "none" || cs.content === "normal")) { out.push(null); continue; }
        const o = {};
        for (let i = 0; i < cs.length; i++) o[cs[i]] = cs.getPropertyValue(cs[i]);
        out.push(o);
      }
    }
    snaps[key] = { out, els: [...document.body.querySelectorAll("*")] };
    return out.length;
  };
  const name = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + [...el.classList].slice(0, 3).map((c) => "." + c).join("") + (el.dataset.testid ? "[" + el.dataset.testid + "]" : "");
  X.diff = (a, b, noise) => {
    const A = snaps[a], B = snaps[b], N = noise && snaps[noise], res = [];
    if (A.out.length !== B.out.length) return [{ el: "Anzahl der Elemente verschieden", props: [A.out.length + " / " + B.out.length] }];
    for (let i = 0; i < A.out.length; i++) {
      const x = A.out[i], y = B.out[i], z = N && N.out.length === A.out.length ? N.out[i] : null;
      if (!x && !y) continue;
      const props = [];
      for (const k of new Set([...Object.keys(x || {}), ...Object.keys(y || {})])) {
        if ((x || {})[k] === (y || {})[k]) continue;
        // schwankt derselbe Wert schon zwischen zwei Aufnahmen desselben Stands (laufende Animation), zählt er nicht
        if (z && x && z[k] !== x[k]) continue;
        props.push(k + ": " + String((x || {})[k]).slice(0, 60) + " → " + String((y || {})[k]).slice(0, 60));
      }
      if (props.length) { const el = A.els[(i / 3) | 0]; res.push({ el: name(el.parentElement || el) + " > " + name(el) + ["", "::before", "::after"][i % 3], props: props.slice(0, 6), more: Math.max(0, props.length - 6) }); }
    }
    return res;
  };
  X.scenario = async (name) => {
    if (name === "sidebar") {
      for (let i = 0; i < 3; i++) { X.rsb(false); await sleep(450); X.rsb(true); await sleep(450); }
    } else if (name === "nav") {
      for (const p of ["home", "playlist", "album", "artist", "search", "playlist"]) { __shell.go(p); void document.body.offsetHeight; await sleep(600); }
    } else if (name === "scroll") {
      const v = document.querySelector("#main-view [data-overlayscrollbars-viewport]");
      for (const d of [150, -150]) for (let i = 0; i < 60; i++) { v.scrollTop += d; await frame(); }
      await sleep(300);
    }
    return 1;
  };
})(); 1`;

/* ---------------------------------------------------------------- Lauf */
app.whenReady().then(async () => {
  if (!P.HAS_XPUI) console.log("Hinweis: Spotify nicht gefunden (" + P.XPUI + ") – gemessen wird ohne Spotifys Stylesheets, das sagt wenig.");
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const theme = BARE ? "" : fs.readFileSync(path.join(P.ROOT, "Mirage", "theme.js"), "utf8");
  const fake = fs.readFileSync(path.join(P.ROOT, "tests", "e2e", "fake-spotify.js"), "utf8");
  const SETTINGS = { preset: "balanced", presetBase: "balanced", autoPerf: false, partyOnline: false, onlineLyrics: false, remoteFix: false, libBpm: false, ...JSON.parse(process.env.PERF_SET || "{}") };
  const links = VARIANTS.filter((v) => v.css).map((v, i) => `<link class="m-var" data-v="${v.name}" rel="stylesheet" href="/mirage/${v.name}.css" media="${i ? "not all" : "all"}">`).join("");
  const html = `<!doctype html><html lang="de" dir="ltr" class="encore-dark-theme encore-layout-themes"><head><meta charset="utf-8">
${P.spotifyCss.map((f) => `<link class="m-xp" rel="stylesheet" href="/xpui/${f}">`).join("")}
<style>${P.colorsCss()}</style>${links}
<style>html,body{margin:0;height:100%;overflow:hidden}a{color:inherit;text-decoration:none}#main,.Root{height:100%}</style></head>
<body>${P.shell()}
<script>${P.SLOW_FAKE}<\/script><script>${fake}<\/script><script>${P.FAST_BACK}<\/script><script>${P.SHELL_JS}<\/script>
<script>localStorage.setItem("mirage:settings", ${JSON.stringify(JSON.stringify(SETTINGS))});localStorage.setItem("mirage:welcomed", "1");<\/script>
${BARE ? "" : '<script src="/mirage/theme.js"><\/script>'}</body></html>`;
  const TYPES = { ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml", ".png": "image/png", ".js": "text/javascript" };
  const file = (f, type) => (fs.existsSync(f) ? { status: 200, type: type || TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) } : { status: 404, type: "text/plain", body: "" });
  // was die Seite laden darf: sich selbst, Spotifys Stylesheets und Schriften (lokal), Cover vom „Bildserver“,
  // Mirages Schriften von Google Fonts ("net" = durchlassen) – sonst 404
  const answer = (url) => {
    const u = new URL(url), p = decodeURIComponent(u.pathname);
    if (u.host === HOST) {
      if (p === "/" || p === "/index.html") return { status: 200, type: "text/html; charset=utf-8", body: html };
      const v = /^\/mirage\/(\w+)\.css$/.exec(p);
      if (v) return file(VARIANTS.find((x) => x.name === v[1])?.css || "", "text/css");
      if (p === "/mirage/theme.js") return { status: 200, type: "text/javascript", body: theme };
      if (p.startsWith("/xpui/")) return file(path.join(P.XPUI, path.normalize(p.slice(6)).replace(/^(\.\.[\\/])+/, "")));
    }
    if (u.host === "i.scdn.co") return { status: 200, type: "image/png", body: P.coverPng(u.pathname) };
    if (u.host === "fonts.googleapis.com" || u.host === "fonts.gstatic.com") return "net";
    if (u.host === "encore.scdn.co" && P.HAS_XPUI) return file(path.join(P.XPUI, "fonts", path.basename(u.pathname).replace(/-[0-9a-f]{32}(?=\.woff2?$)/, "")));
    return { status: 404, type: "text/plain", body: "" };
  };
  const errors = [];
  const onConsole = (level, msg) => level >= 3 && !/Failed to load resource|net::ERR/.test(msg) && errors.push(msg.slice(0, 300));
  // Antrieb: das Electron-Fenster (Chromium der Electron-Version) oder – mit --chrome – ein echtes Chromium über
  // Playwright: Spotify bringt ein neueres Chromium mit als Electron, und was eine Regel kostet, hängt an der Version
  let D;
  if (CHROME) {
    const { chromium } = require("playwright");
    const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required", "--force-device-scale-factor=1"] });
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await ctx.route("**/*", (r) => {
      const a = answer(r.request().url());
      return a === "net" ? r.continue() : r.fulfill({ status: a.status, contentType: a.type, body: a.body, headers: { "access-control-allow-origin": "*" } });
    });
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const page = await ctx.newPage();
    page.on("console", (m) => onConsole(m.type() === "error" ? 3 : 0, m.text()));
    const cdp = await ctx.newCDPSession(page);
    await page.goto(`https://${HOST}/index.html`);
    D = {
      engine: "Chromium " + browser.version(),
      eval: (code) => page.evaluate(code),
      cdp: (m, p) => cdp.send(m, p),
      trace: async (cats, body) => {
        await browser.startTracing(page, { categories: ["-*", ...cats] });
        await body();
        return JSON.parse((await browser.stopTracing()).toString()).traceEvents;
      },
      close: () => browser.close(),
    };
  } else {
    const ses = session.fromPartition("selector-stats-" + Date.now());
    const respond = (req) => {
      const a = answer(req.url.replace(/^mui:/, "https:"));
      return a === "net" ? net.fetch(req, { bypassCustomProtocolHandlers: true }) : new Response(a.status === 404 ? "" : a.body, { status: a.status, headers: { "content-type": a.type, "access-control-allow-origin": "*" } });
    };
    ses.protocol.handle("mui", respond);
    ses.protocol.handle("https", respond);
    ses.protocol.handle("http", () => new Response("", { status: 404 }));
    ses.protocol.handle("wss", () => new Response("", { status: 404 }));
    const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false, session: ses, contextIsolation: false } });
    win.webContents.setFrameRate(60);
    win.webContents.setAudioMuted(true);
    win.webContents.on("console-message", (_e, level, msg) => onConsole(level, msg));
    const dbg = win.webContents.debugger;
    dbg.attach("1.3");
    await win.loadURL(`mui://${HOST}/index.html`);
    D = {
      engine: "Electron " + process.versions.electron + " (Chromium " + process.versions.chrome + ")",
      eval: (code) => win.webContents.executeJavaScript(code),
      cdp: (m, p) => dbg.sendCommand(m, p),
      trace: async (cats, body) => {
        const tmp = path.join(path.dirname(OUT_FILE), "selector-stats-trace.json");
        await contentTracing.startRecording({ included_categories: cats, excluded_categories: ["*"] });
        await body();
        await contentTracing.stopRecording(tmp);
        const ev = JSON.parse(fs.readFileSync(tmp, "utf8"));
        fs.rmSync(tmp, { force: true });
        return Array.isArray(ev) ? ev : ev.traceEvents;
      },
      close: () => dbg.detach(),
    };
  }
  // PERF_DEBUG=1: jeden Schritt melden (hängt ein Lauf, sieht man wo)
  const T = (code) => (process.env.PERF_DEBUG && console.log("· " + code.slice(0, 70).replace(/\s+/g, " ")), D.eval(code));
  await T(`window.__focus = true; document.hasFocus = () => window.__focus; dispatchEvent(new Event("focus")); 1`);
  await wait(BARE ? 2000 : 9000);
  await T(INPAGE);


  const report = { when: new Date().toISOString(), engine: D.engine, size: [W, H], statPasses: STAT_PASSES, xpui: P.HAS_XPUI, encore: E, bare: BARE, rounds: ROUNDS, passes: PASSES, variants: VARIANTS.map((v) => ({ name: v.name, css: v.css && path.relative(P.ROOT, v.css) })), pages: {}, scenarios: {} };
  const order = (r) => VARIANTS.map((_, i) => VARIANTS[(i + r) % VARIANTS.length]);
  const use = async (v, settle = 700) => {
    await T(`__sel.variant(${JSON.stringify(v.name)}); 1`);
    await wait(settle);
  };

  /* 1. Dauer eines vollen Stil-Durchgangs */
  if (ONLY.has("passes")) {
    for (let r = 0; r < ROUNDS; r++) {
      for (const page of PAGE_LIST) {
        const pg = (report.pages[page] ||= { elements: 0, passMs: {}, runs: {} });
        pg.elements = await T(`__sel.page(${JSON.stringify(page)})`);
        await wait(1500);
        for (const v of order(r)) {
          await use(v);
          await T(`__sel.pass(3); 1`);
          const ms = await T(`__sel.pass(${PASSES})`);
          (pg.runs[v.name] ||= []).push(r2(median(ms)));
        }
      }
      process.stdout.write(`Durchgänge: Runde ${r + 1}/${ROUNDS}\r`);
    }
    for (const pg of Object.values(report.pages)) for (const [v, runs] of Object.entries(pg.runs)) pg.passMs[v] = r2(median(runs));
  }

  /* 2. Selektor-Statistik */
  if (ONLY.has("stats") && !BARE) {
    const cats = (process.env.SEL_CATS || "disabled-by-default-blink.debug,blink,devtools.timeline,disabled-by-default-devtools.timeline").split(",");
    for (const page of PAGE_LIST) {
      const pg = (report.pages[page] ||= { elements: 0, passMs: {}, runs: {} });
      pg.elements = await T(`__sel.page(${JSON.stringify(page)})`);
      await wait(1500);
      pg.selectors = {};
      await T(`__sel.spotify(false); 1`);
      const acc = {};
      for (let r = 0; r < STAT_ROUNDS; r++) {
        for (const v of order(r)) {
          if (!v.css) continue;
          await use(v);
          const list = await D.trace(cats, async () => {
            await wait(100);
            await T(`__sel.traced(${STAT_PASSES})`);
            await wait(100);
          });
          let t0 = 0, t1 = Infinity;
          for (const e of list) {
            const m = e.name === "TimeStamp" && e.args?.data?.message;
            if (m === "sel:start") t0 = e.ts;
            if (m === "sel:end") t1 = e.ts;
          }
          const a = (acc[v.name] ||= { total: [], attempts: [], sel: new Map(), spotify: [] });
          let total = 0, attempts = 0, spotify = 0;
          // Spotifys Stylesheets sind hier ab: das Stylesheet mit den meisten Selektoren ist Mirages (die Statistik
          // nennt nur eine Kennung; daneben gibt es Chromiums eigenes und ein paar kleine <style>-Blöcke)
          const stats = list.filter((e) => e.name === "SelectorStats" && e.ts >= t0 && e.ts <= t1).flatMap((e) => e.args?.selector_stats?.selector_timings || []);
          const per = {};
          for (const x of stats) (per[x.style_sheet_id] ||= new Set()).add(x.selector);
          const mine = Object.keys(per).sort((x, y) => per[y].size - per[x].size)[0];
          for (const x of stats) {
            const us = x["elapsed (us)"] || 0;
            if (x.style_sheet_id !== mine) { spotify += us; continue; }
            total += us;
            attempts += x.match_attempts || 0;
            let y = a.sel.get(x.selector);
            if (!y) a.sel.set(x.selector, (y = { us: 0, attempts: 0, matches: 0, fast: 0 }));
            y.us += us; y.attempts += x.match_attempts || 0; y.matches += x.match_count || 0; y.fast += x.fast_reject_count || 0;
          }
          a.total.push(total / 1000); a.attempts.push(attempts); a.spotify.push(spotify / 1000);
        }
      }
      for (const [name, a] of Object.entries(acc)) {
        const n = a.total.length;
        const rows = [...a.sel].map(([selector, x]) => ({ selector, ms: r2(x.us / 1000 / n), attempts: Math.round(x.attempts / n), matches: Math.round(x.matches / n), fastReject: Math.round(x.fast / n) })).sort((x, y) => y.ms - x.ms);
        // „auf jedem Element probiert“: Versuche je Durchgang mindestens die halbe Elementzahl
        const everywhere = rows.filter((x) => x.attempts / STAT_PASSES >= pg.elements / 2);
        pg.selectors[name] = { mirageMs: r2(median(a.total)), otherMs: r2(median(a.spotify)), attempts: Math.round(median(a.attempts)), count: rows.length, everywhere: everywhere.length, everywhereMs: r2(everywhere.reduce((s, x) => s + x.ms, 0)), top: rows.slice(0, TOP), all: flag("all") ? rows : undefined, everywhereList: everywhere.map((x) => x.selector) };
      }
      await T(`__sel.spotify(true); 1`);
      process.stdout.write(`Statistik: ${page}            \r`);
    }
  }

  /* 3. Szenarien: Zeit in Stil und Layout */
  if (ONLY.has("scenarios")) {
    await D.cdp("Performance.enable");
    const metrics = async () => Object.fromEntries((await D.cdp("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
    const raw = {};
    for (let r = 0; r < ROUNDS; r++) {
      for (const sc of (arg("scenarios", "") || "sidebar,nav,scroll").split(",")) {
        for (const v of order(r)) {
          // nach dem Seitenwechsel abwarten: Mirages Einblend-Klasse (m-enter) geht erst nach 1,8 s wieder weg
          await T(`__sel.page("playlist")`);
          await use(v, 2300);
          const m0 = await metrics();
          await T(`__sel.scenario(${JSON.stringify(sc)})`);
          const m1 = await metrics();
          const d = (k) => (m1[k] - m0[k]) * 1000;
          ((raw[sc] ||= {})[v.name] ||= []).push({ style: d("RecalcStyleDuration"), layout: d("LayoutDuration"), script: d("ScriptDuration"), task: d("TaskDuration"), styleN: (m1.RecalcStyleCount - m0.RecalcStyleCount), layoutN: (m1.LayoutCount - m0.LayoutCount) });
        }
      }
      process.stdout.write(`Szenarien: Runde ${r + 1}/${ROUNDS}   \r`);
    }
    for (const [sc, by] of Object.entries(raw)) {
      report.scenarios[sc] = {};
      for (const [v, runs] of Object.entries(by)) report.scenarios[sc][v] = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, r2(median(runs.map((x) => x[k])))]));
    }
  }
  /* 3b. --why sidebar,nav,scroll: WER löst in einem Szenario die Stil-Neuberechnung aus? Chromiums
     Invalidierungs-Protokoll, zusammengezählt nach geänderter Klasse/Attribut, Grund und Invalidierungs-Menge */
  const WHY = (arg("why", "") || "").split(",").filter(Boolean);
  if (WHY.length) {
    report.why = {};
    const v = VARIANTS[VARIANTS.length - 1];
    for (const sc of WHY) {
      await T(`__sel.page("playlist")`);
      await use(v, 900);
      const list = await D.trace(["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.invalidationTracking"], () => T(`__sel.scenario(${JSON.stringify(sc)})`));
      const count = {}, add = (k) => (count[k] = (count[k] || 0) + 1);
      let elems = 0, ms = 0, passes = 0;
      const big = [];
      for (const e of list) {
        const d = e.args?.data || {};
        if (e.name === "UpdateLayoutTree") { elems += e.args?.elementCount || 0; ms += (e.dur || 0) / 1000; passes++; big.push([e.args?.elementCount || 0, r2((e.dur || 0) / 1000)]); }
        else if (e.name === "ScheduleStyleInvalidationTracking") add(`geplant: ${d.invalidationSet ? "Menge" : ""} ${d.changedClass ? "." + d.changedClass : d.changedAttribute ? "[" + d.changedAttribute + "]" : d.changedId ? "#" + d.changedId : d.changedPseudo ? ":" + d.changedPseudo : "?"} an ${d.nodeName || "?"}`);
        else if (e.name === "StyleRecalcInvalidationTracking") add(`neu berechnet: ${d.reason || "?"}${d.extraData ? " (" + d.extraData + ")" : ""} ${d.subtree ? "samt Unterbaum " : ""}an ${String(d.nodeName || "?").slice(0, 80)}`);
        else if (e.name === "StyleInvalidatorInvalidationTracking") add(`trifft: ${d.reason || "?"} ${(d.invalidationList || []).map((x) => [...(x.classes || []).map((c) => "." + c), ...(x.ids || []).map((c) => "#" + c), ...(x.attributes || []).map((c) => "[" + c + "]"), ...(x.tagNames || [])].join("")).join(" | ").slice(0, 160)}`);
      }
      const topWhy = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, Number(arg("why-top", 40)));
      big.sort((a, b) => b[1] - a[1]);
      const small = big.filter((x) => x[0] < 200), smallMs = r2(small.reduce((a, x) => a + x[1], 0));
      report.why[sc] = { variant: v.name, passes, elements: elems, styleMs: r2(ms), largest: big.slice(0, 12), smallPasses: small.length, smallMs, top: topWhy };
      console.log(`\nWarum (${sc}, Variante ${v.name}): ${passes} Stil-Durchgänge, ${elems} Elemente, ${r2(ms)} ms`);
      console.log(`  größte Durchgänge (Elemente/ms): ${big.slice(0, 12).map((x) => x.join("/")).join("  ")} · ${small.length} kleine (unter 200 Elemente) zusammen ${smallMs} ms`);
      for (const [k, n] of topWhy) console.log(`  ${String(n).padStart(6)}  ${k.slice(0, 230)}`);
    }
  }
  /* 4. Gleichheit: berechnete Stile von A und B auf jeder Seite (für Umbauten, die nichts am Aussehen ändern dürfen) */
  if (ONLY.has("diff") && VARIANTS.length > 2) {
    report.diff = {};
    for (const page of arg("pages", "") ? PAGE_LIST : [...PAGE_LIST, "kit"]) {
      await T(`__sel.page(${JSON.stringify(page)})`);
      await use(VARIANTS[1], 2500);
      await T(`__sel.snap("a")`);
      await wait(400);
      await T(`__sel.snap("a2")`);
      await use(VARIANTS[2], 2500);
      const n = await T(`__sel.snap("b")`);
      const d = await T(`__sel.diff("a", "b", "a2")`);
      report.diff[page] = d;
      console.log(`Vergleich ${page}: ${n / 3} Elemente, ${d.length} mit anderem berechneten Stil`);
      for (const x of d.slice(0, Number(arg("diff-max", 25)))) console.log(["    " + x.el, ...x.props, ...(x.more ? ["… und " + x.more + " weitere"] : [])].join("\n      "));
    }
  }
  report.errors = errors.slice(0, 10);

  /* Bericht */
  const names = VARIANTS.map((v) => v.name), pad = (s, n) => String(s).padStart(n);
  console.log(`\nSelektor-Messung ${D.engine}, ${W}×${H}, Spotify-CSS ${P.HAS_XPUI ? "ja (" + E + ")" : "nein"}, ${ROUNDS} Runden × ${PASSES} Durchgänge, Mediane`);
  if (ONLY.has("passes")) {
    console.log(`\nVoller Stil-Durchgang (ms)   Elemente ${names.map((n) => pad(n, 8)).join("")}   Mirage-Anteil`);
    for (const [k, pg] of Object.entries(report.pages)) console.log(`  ${k.padEnd(24)} ${pad(pg.elements, 9)} ${names.map((n) => pad(pg.passMs[n] ?? "", 8)).join("")}   ${names.slice(1).map((n) => "+" + r2(pg.passMs[n] - pg.passMs.aus)).join("  ")}`);
  }
  if (ONLY.has("stats") && !BARE) {
    console.log(`\nMirages Selektoren je ${STAT_PASSES} Durchgänge (Zeit mit Statistik gemessen: nur untereinander vergleichbar)`);
    console.log(`  Seite       Variante   Zeit ms   Versuche   Selektoren   davon auf jedem Element (ms)`);
    for (const [k, pg] of Object.entries(report.pages)) for (const [n, s] of Object.entries(pg.selectors || {})) console.log(`  ${k.padEnd(11)} ${n.padEnd(8)} ${pad(s.mirageMs, 9)} ${pad(s.attempts, 10)} ${pad(s.count, 12)}   ${s.everywhere} (${s.everywhereMs})`);
    const last = names[names.length - 1], first = PAGE_LIST[0];
    const top = report.pages[first]?.selectors?.[last]?.top || [];
    console.log(`\nTeuerste ${top.length} Selektoren, Seite ${first}, Variante ${last} (ms je ${STAT_PASSES} Durchgänge · Versuche · Treffer)`);
    for (const x of top) console.log(`  ${pad(x.ms, 7)} ${pad(x.attempts, 8)} ${pad(x.matches, 7)}  ${x.selector.slice(0, 150)}`);
  }
  if (ONLY.has("scenarios")) {
    console.log(`\nSzenarien (ms, Median)        ${names.map((n) => pad(n + " Stil", 10) + pad("Layout", 8) + pad("Skript", 8)).join(" |")}`);
    for (const [k, by] of Object.entries(report.scenarios)) console.log(`  ${k.padEnd(26)} ${names.map((n) => pad(by[n]?.style, 10) + pad(by[n]?.layout, 8) + pad(by[n]?.script, 8)).join(" |")}`);
  }
  if (errors.length) console.log("Fehler im Fenster: " + errors.slice(0, 3).join(" | "));
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 1));
  console.log(`→ ${path.relative(P.ROOT, OUT_FILE)}`);
  await D.close();
  app.exit(0);
});
