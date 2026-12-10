// End-to-End-Test aller Party-Spiele: das echte Theme (Mirage/theme.js) und die echte Handy-Seite (docs/live) reden über
// einen echten MQTT-Relay miteinander. Drei Gäste treten über den gescannten QR-Code bei und spielen mit echten
// Mausklicks: ist ein Knopf verdeckt oder liegt er außerhalb des Bildes, schlägt der Test fehl.
//   npm run test:games                     alles
//   E2E_ONLY=quiz,bomb npm run test:games  nur diese
//   E2E_PART=2 npm run test:games          nur der zweite von fünf Teilen (so teilt CI die Fälle auf)
//   E2E_RELAY=public npm run test:games    über die echten öffentlichen Relays statt lokal
//   E2E_LANG=en npm run test:games         die Handys auf Englisch
//   E2E_THROTTLE=4 E2E_SLOW=2 npm run test:games   wie auf einem langsamen GitHub-Rechner (siehe THROTTLE unten)
const { app, BrowserWindow, session } = require("electron");
const fs = require("fs"), path = require("path"), http = require("http");
const { startBroker } = require("./broker.js");

const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(__dirname, "out");
const LIVE = path.join(ROOT, "docs", "live");
const PUBLIC = process.env.E2E_RELAY === "public";
// E2E_LANG=en npm run test:games: die Handys auf Englisch (wie auf GitHub), das große Bild bleibt deutsch
const PHONE_LANG = process.env.E2E_LANG || "";
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);
// Sichtprüfung: E2E_SHOTS=<Ordner> speichert an markanten Stellen Bilder vom großen Bild und den Handys,
// E2E_PHONE=390x844 setzt die Größe der Handys, E2E_SCHEME=Pearl das Farbschema (hell) am PC
const SHOTS = process.env.E2E_SHOTS || "";
const [PHONE_W, PHONE_H] = (process.env.E2E_PHONE || "412x860").split("x").map(Number);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Cover: sonst verlässt nichts den Rechner und kein Cover lädt. Die Fälle zum Songwechsel (shift-…) schalten für ihre
// Dauer farbige Test-Cover ein: Anfragen an i.scdn.co beantwortet dann der eigene Server (/__cover/<Nummer>).
let COVERS = false;
const coverSvg = (id) => {
  const n = parseInt(id.slice(-6), 10) || 0, h = (n * 97 + 200) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},85%,58%)"/><stop offset="1" stop-color="hsl(${(h + 70) % 360},80%,32%)"/></linearGradient></defs><rect width="640" height="640" fill="url(#g)"/><circle cx="${180 + (n % 5) * 60}" cy="250" r="150" fill="hsl(${(h + 300) % 360},90%,70%)" opacity="0.85"/><rect x="60" y="430" width="${300 + (n % 4) * 60}" height="60" rx="30" fill="#fff" opacity="0.9"/></svg>`;
};
// Spiele, nach deren Fall afterGame aufräumt (früher eine Emoji-Tabelle; die Symbole sind jetzt SVG)
const ICON = Object.fromEntries("quiz title intro gap next tf beat stop fast taps battle bomb likely sing wheel never dquiz alarm dlikely dwheel".split(" ").map((k) => [k, 1]));
const SETTINGS = { ...(process.env.E2E_SCHEME ? { scheme: process.env.E2E_SCHEME } : {}), gameRounds: 2, gameAsk: 14, gameBreak: 2, gameDur: 10, gameClip: 6, gameJoin: 120, gameSfx: 0.7, partyLive: true, partyWishes: true, gameKarLen: 12,
  // 1.35: das große Bild ist ein Bestandsnutzer, der die Notiz zur Automatik schon beantwortet hat
  autoIntro: "no" };

app.on("window-all-closed", () => {});
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-gpu");
// Tests sind immer lautlos: kein Ton aus den Lautsprechern, auch nicht von den Soundeffekten
app.commandLine.appendSwitch("mute-audio");
// Karaoke: ein falsches Mikrofon, das eine WAV-Datei abspielt (nur in die Seite, nie in die Lautsprecher). Der Fall
// schreibt sie passend zur Stelle, Chromium liest sie beim Öffnen des Mikros; ohne Nachfrage nach der Erlaubnis.
const MIC_WAV = path.join(OUT, "karaoke-mic.wav");
app.commandLine.appendSwitch("use-fake-ui-for-media-stream");
app.commandLine.appendSwitch("use-fake-device-for-media-stream");
app.commandLine.appendSwitch("use-file-for-fake-audio-capture", MIC_WAV + "%noloop");

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
// Tempo des Rechners: alle Zeitlimits von until() (und das Warten auf klickbare Ziele) werden mit SLOW gestreckt.
// GitHub-Rechner sind deutlich langsamer als ein Desktop und schwanken: darum misst der Lauf beim Start, wie lange
// eine feste Rechenaufgabe in Node und im großen Fenster dauert (measureSpeed), und nimmt das Verhältnis zu einem
// schnellen Desktop als Faktor – auf CI mindestens 2 (früherer fester Wert), höchstens 5. E2E_SLOW setzt ihn fest.
// E2E_RETRY=0 schaltet den zweiten Versuch je Fall ab.
const SLOW_FIXED = Number(process.env.E2E_SLOW) || 0;
let SLOW = SLOW_FIXED || (process.env.CI ? 2 : 1);
const RETRY = process.env.E2E_RETRY !== "0";
// Bezug: Dauer der Aufgaben auf einem Desktop, auf dem die Fälle zuverlässig laufen (Windows 11, 2026; ms)
const SPEED_REF = { node: 110, page: 80 };
async function measureSpeed() {
  const cpu = () => {
    const t = process.hrtime.bigint();
    let x = 0;
    for (let i = 0; i < 3e7; i++) x = (x * 31 + i) | 0;
    return Number(process.hrtime.bigint() - t) / 1e6 + (x & 0);
  };
  // im großen Fenster: Rechnen, Layout und Stil-Berechnung – wie die Seite selbst arbeitet
  const page = () => T.js(`(() => {
    const t = performance.now();
    let x = 0;
    for (let i = 0; i < 1e7; i++) x = (x * 31 + i) | 0;
    const box = document.createElement("div");
    box.style.cssText = "position:absolute;left:-9999px;top:0;width:400px";
    document.body.append(box);
    for (let i = 0; i < 400; i++) {
      const d = document.createElement("div");
      d.textContent = "Zeile " + i + " " + x;
      d.style.cssText = "display:inline-block;padding:" + (i % 7) + "px;font-size:" + (10 + (i % 9)) + "px";
      box.append(d);
      if (i % 20 === 0) void box.offsetHeight;
    }
    box.remove();
    return performance.now() - t;
  })()`);
  const node = Math.min(cpu(), cpu(), cpu());
  let pg = Infinity;
  for (let i = 0; i < 3; i++) pg = Math.min(pg, await page());
  const f = Math.max(node / SPEED_REF.node, pg / SPEED_REF.page);
  if (!SLOW_FIXED) SLOW = Math.round(Math.min(5, Math.max(process.env.CI ? 2 : 1, f)) * 10) / 10;
  console.log(`Tempo: Node ${node.toFixed(0)} ms, Seite ${pg.toFixed(0)} ms → Faktor ${f.toFixed(2)}, Zeitlimits × ${SLOW}${SLOW_FIXED ? " (E2E_SLOW)" : ""}`);
}
// Langsame Rechner nachstellen: E2E_THROTTLE=4 bremst jedes Fenster per DevTools (Emulation.setCPUThrottlingRate)
// auf ein Viertel, E2E_THROTTLE=6,2 das große Bild sechsfach und die Handys doppelt. Zusammen mit E2E_SLOW=2 kommen
// so die Wackler zum Vorschein, die sonst nur auf GitHub auftreten (zwei langsame Kerne, xvfb).
const [THROTTLE_BIG, THROTTLE_PHONE] = (() => {
  const [b, p = b] = String(process.env.E2E_THROTTLE || "").split(",").map(Number);
  return [b > 1 ? b : 0, p > 1 ? p : 0];
})();
// E2E_THROTTLE: gleich und nach jedem Laden (ein neuer Renderer vergisst die Bremse) wieder setzen
function brake(wc, rate, name) {
  if (!rate) return;
  const set = () => {
    if (!wc.debugger.isAttached()) wc.debugger.attach("1.3");
    wc.debugger.sendCommand("Emulation.setCPUThrottlingRate", { rate }).catch((e) => console.log(`E2E_THROTTLE (${name}): ${e.message}`));
  };
  set();
  wc.on("did-finish-load", set);
}
async function until(fn, ms, what) {
  const t0 = Date.now(), lim = ms * SLOW;
  let last;
  while (Date.now() - t0 < lim) {
    last = await fn();
    if (last) return last;
    await wait(80);
  }
  throw new Error(`Zeitüberschreitung (${ms} ms${SLOW !== 1 ? " × " + SLOW : ""}): ${what}`);
}

// Zustand lesen, bis er passt (oder die Zeit um ist): liefert den letzten Stand – die Prüfung danach meldet ihn
async function settle(read, good, ms) {
  const end = Date.now() + ms * SLOW;
  let s = await read();
  while (!good(s) && Date.now() < end) {
    await wait(100);
    s = await read();
  }
  return s;
}

class Win {
  constructor(name, win) {
    this.name = name;
    this.win = win;
    this.wc = win.webContents;
    this.wc.setAudioMuted(true);
    this.errors = [];
    this.wc.on("console-message", (_e, level, msg) => {
      if (level >= 3 && !/Failed to load resource|net::ERR|Autofill|ResizeObserver/.test(msg)) this.errors.push(msg.slice(0, 400));
    });
    // Renderer abgestürzt: jeder weitere Aufruf schlägt sofort fehl (statt je 20 s × SLOW zu warten), der laufende Fall
    // bricht über onGone ab, und vor dem nächsten Versuch lädt der Lauf die Seite neu (main: openParty)
    this.gone = "";
    this.onGone = null;
    this.wc.on("render-process-gone", (_e, d) => {
      this.errors.push("Renderer weg: " + d.reason);
      this.gone = `${d.reason}, Code ${d.exitCode}`;
      console.log(`  ${name}: Renderer abgestürzt (${this.gone})`);
      this.onGone?.(this.gone);
    });
  }
  // Skript in der Seite; antwortet die Seite nicht (Renderer hängt, Seite wurde mitten im Aufruf ersetzt: „Render frame
  // was disposed“), schlägt der Aufruf nach 20 s × SLOW fehl, statt den ganzen Lauf bis zum Gesamt-Zeitlimit zu blockieren
  js(code) {
    if (this.gone) return Promise.reject(new Error(`${this.name}: Renderer abgestürzt (${this.gone})`));
    let t;
    const limit = new Promise((_, no) => (t = setTimeout(async () => {
      // hängt die Seite, einmal anhalten und den laufenden JS-Stapel ausgeben: so zeigt der Lauf, wo sie festsitzt
      if (!this.__dumped) {
        this.__dumped = true;
        try {
          const d = this.wc.debugger;
          if (!d.isAttached()) d.attach("1.3");
          const got = new Promise((ok) => d.on("message", (_e, m, p) => m === "Debugger.paused" && ok(p)));
          await d.sendCommand("Debugger.enable");
          await d.sendCommand("Debugger.pause");
          const p = await Promise.race([got, new Promise((r) => setTimeout(() => r(null), 5000))]);
          console.log("HANGDUMP", p ? p.callFrames.map((f) => f.functionName + " @" + f.location.lineNumber + ":" + f.location.columnNumber).join(" < ") : "kein Halt");
          await d.sendCommand("Debugger.resume").catch(() => {});
        } catch (e) { console.log("HANGDUMP Fehler", e.message); }
      }
      no(new Error(`${this.name}: Seite antwortet nicht (Skript-Aufruf nach ${Math.round(20 * SLOW)} s abgebrochen)`));
    }, 20000 * SLOW)));
    // Electron sagt bei einem Fehler in der Seite nur „Script failed to execute“ – den Anfang des Skripts dazuschreiben,
    // damit der Lauf zeigt, welcher Aufruf es war
    const named = (e) => {
      if (/Script failed to execute/.test(e?.message)) e.message += ` [${this.name}: ${String(code).replace(/\s+/g, " ").slice(0, 140)}]`;
      throw e;
    };
    return Promise.race([this.wc.executeJavaScript(code).catch(named), limit]).finally(() => clearTimeout(t));
  }
  // Echter Klick: das Element muss an dieser Stelle wirklich oben liegen. Wie ein Mensch wartet der Klick, bis das
  // Ziel bedienbar ist (sichtbar, still, nicht verdeckt) – höchstens 3 s × SLOW, dann schlägt er mit dem letzten
  // Grund fehl. Im großen Bild weckt eine Mausbewegung über dem Ziel die ausgeblendete Steuerung (Party-Ruhemodus:
  // die Kopfzeile ist dann unsichtbar und ein Verschiebe-Streifen liegt darüber).
  async click(sel, opts = {}) {
    const spec = JSON.stringify({ sel, ...opts });
    const look = () => this.js(`(() => {
      const o = ${spec};
      let list = [...document.querySelectorAll(o.sel)].filter((e) => e.getClientRects().length);
      if (o.text) list = list.filter((e) => e.textContent.includes(o.text));
      const el = list[o.index || 0];
      if (!el) return { miss: true };
      // ein Mensch klickt erst, wenn es stillsteht: solange das Element oder eine Hülle darum noch auf- oder
      // zugleitet (Menüs federn aus der Ecke), läge der Klick sonst neben dem Ziel
      // nur im Theme (Menüs, Seitenleiste) – auf den Handyseiten pulsieren Knöpfe absichtlich, dort zählt der Zeitpunkt
      // des Tippens (Karaoke: Mikro an)
      if (el.closest("#mirage-immersive") && document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity && a.effect?.target?.contains?.(el))) return { moving: true };
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect(), x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
      const hit = document.elementFromPoint(x, y);
      const name = (e) => e ? (e.tagName + "." + String(e.className).slice(0, 60)) : "nichts";
      const idle = !!document.getElementById("mirage-immersive")?.classList.contains("is-idle");
      return { x, y, on: !!hit && (hit === el || el.contains(hit)), hit: name(hit), off: x < 0 || y < 0 || x > innerWidth || y > innerHeight, idle };
    })()`);
    const until0 = Date.now() + 3000 * SLOW;
    let p = await look(), woke = 0;
    // bedienbar: sichtbar, im Bild, still und oben – oder die Zeit ist um
    while (!(!p.miss && !p.moving && !p.off && p.on) && Date.now() < until0) {
      if (!p.miss && !p.moving && !p.on && this.name === "Big" && (p.idle || /m-im-drag/.test(p.hit)) && woke < 30) {
        // Steuerung wecken: echte Mausbewegung genau über dem Ziel (zweimal, damit es als Bewegung zählt)
        woke++;
        this.wc.sendInputEvent({ type: "mouseMove", x: p.x + (woke % 2 ? 1 : -1), y: p.y });
        await wait(30);
        this.wc.sendInputEvent({ type: "mouseMove", x: p.x, y: p.y });
      }
      await wait(p.moving ? 50 : 100);
      p = await look();
    }
    ok(!p.miss, `${this.name}: „${sel}${opts.text ? " " + opts.text : ""}“ nicht sichtbar`);
    ok(!p.moving, `${this.name}: „${sel}“ kommt nicht zur Ruhe`);
    ok(!p.off, `${this.name}: „${sel}“ liegt außerhalb des Bildes`);
    ok(p.on, `${this.name}: „${sel}“ ist verdeckt von ${p.hit}`);
    // opts.at: genau zu dieser Zeit tippen (Takt) – die Prüfung oben braucht unter Last unterschiedlich lange
    if (opts.at) await wait(opts.at - Date.now());
    this.wc.sendInputEvent({ type: "mouseMove", x: p.x, y: p.y });
    await wait(15);
    this.wc.sendInputEvent({ type: "mouseDown", x: p.x, y: p.y, button: "left", clickCount: 1 });
    await wait(15);
    this.wc.sendInputEvent({ type: "mouseUp", x: p.x, y: p.y, button: "left", clickCount: 1 });
    await wait(30);
  }
  // neu laden und warten, bis die Seite wirklich da ist (location.reload() per Skript kehrt sofort zurück; unter
  // Last lief der Test dann schon gegen die alte oder eine halb geladene Seite)
  async reload() {
    const done = new Promise((r) => this.wc.once("did-finish-load", r));
    this.wc.reload();
    await done;
  }
  async shot(file) {
    if (this.gone) return;
    try {
      fs.writeFileSync(file, (await this.wc.capturePage()).toPNG());
    } catch {}
  }
}

// große Leinwand
const big = {
  state: () => T.js(`(() => {
    const g = document.querySelector("#mirage-immersive .m-im-game"), im = document.getElementById("mirage-immersive");
    return { ...__sp.now(), open: !!g, k: g?.dataset.k, st: g?.dataset.st, text: g?.innerText.replace(/\\s+/g, " ").slice(0, 300) || "", lock: im.classList.contains("is-game-lock"),
      opts: [...(g?.querySelectorAll(".m-g-otx") || [])].map((x) => x.textContent), right: g?.querySelector(".m-g-opt.is-right .m-g-otx")?.textContent,
      chips: g?.querySelectorAll(".m-g-chip").length || 0, replay: !!g?.querySelector(".m-g-replay"),
      // je Medaille die Zeile (Podest oder Rangliste), in der sie steht – die Medaillen sind SVG, keine Emojis
      medals: [1, 2, 3].map((m) => [...(g?.querySelectorAll('[data-medal="' + m + '"]') || [])].map((x) => (x.closest(".m-g-row, .m-g-pod")?.innerText || "").replace(/\\s+/g, " ").trim())),
      emoji: /\\p{Extended_Pictographic}/u.test(g?.innerText || "") };
  })()`),
  hover: async () => {
    T.wc.sendInputEvent({ type: "mouseMove", x: 640, y: 300 + Math.floor(Math.random() * 40) });
    await wait(60);
    // die Bewegung weckt die Bedienung aus dem Ruhemodus (Party): auf einem langsamen Rechner kommt sie erst einen
    // Moment später an, bis dahin liegt nur der Verschiebe-Streifen oben
    await until(() => T.js(`!document.getElementById("mirage-immersive")?.classList.contains("is-idle")`), 1500, "die Maus weckt die Bedienung");
  },
};
// Text der Zeile mit der goldenen Medaille (auf dem Podest oder in der Rangliste)
const gold = (st) => st.medals?.[0]?.[0] || "";
async function snap(name, phones = P) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await wait(450);
  await T.shot(path.join(SHOTS, name + "-big.png"));
  await Promise.all(phones.map((ph) => ph.shot(path.join(SHOTS, `${name}-${ph.name}.png`))));
}
const phoneState = (ph) => ph.js(`(() => {
  const g = document.getElementById("game"), tiles = [...g.querySelectorAll(".tile")];
  return { hidden: g.hidden, k: g.dataset.k, st: g.dataset.st, round: g.querySelector(".grd")?.textContent || "", text: g.innerText.replace(/\\s+/g, " ").slice(0, 300),
    tiles: tiles.map((t) => t.querySelector("span").textContent), right: tiles.findIndex((t) => t.classList.contains("right")), verdict: g.querySelector(".gverdict")?.className || "",
    h2: g.querySelector("h2")?.textContent || "", big: g.querySelector(".gbigic use")?.getAttribute("href") || "",
    lock: !!g.querySelector('.gpriv use[href="#i-lock"]') && !!g.querySelector(".gpriv")?.textContent.trim(), emoji: /\\p{Extended_Pictographic}/u.test(g.innerText) };
})()`);
const allPhones = (fn, ms, what) => until(async () => {
  const s = await Promise.all(P.map(phoneState));
  return s.every(fn) && s;
}, ms, what);

let T, P = [], brokers = [], hash = "";

/* ---------------------------------------------------------------- Ablauf */
async function openGame(k) {
  await big.hover();
  await T.click(".m-im-gamebtn");
  await until(() => T.js(`!document.querySelector(".m-im-side").hidden`), 2000, "Spiele-Liste geht auf");
  await snap("list-" + k, []);
  await T.click(`.m-im-side-body .m-im-side-item[data-game="${k}"]`);
}
async function joinAll(k, who = P) {
  await until(async () => (await big.state()).st === "join", 4000, "Warteraum auf dem großen Bild");
  if (!hash) await connectPhones();
  await until(async () => (await Promise.all(who.map(phoneState))).every((s) => !s.hidden && s.k === k && s.st === "join"), 12000, "Handys zeigen den Warteraum");
  for (const ph of who) await ph.click("#game button.go");
  await until(async () => (await big.state()).chips === who.length, 6000, `${who.length} Gäste auf dem großen Bild`);
  await big.hover();
  await T.click(".m-g-go");
}
// Gäste scannen den QR-Code vom großen Bild
async function connectPhones() {
  await until(() => T.js(`!!document.querySelector(".m-g-qr")?.naturalWidth`), 8000, "QR-Code im Warteraum");
  await T.js(fs.readFileSync(path.join(LIVE, "qr.js"), "utf8") + ";1");
  const url = await T.js(`(async () => {
    const im = document.querySelector(".m-g-qr"), c = document.createElement("canvas");
    c.width = c.height = 640;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 640, 640);
    x.drawImage(im, 0, 0, 640, 640);
    return jsQR(x.getImageData(0, 0, 640, 640).data, 640, 640)?.data || "";
  })()`);
  ok(url.includes("#c=") && url.includes("&k="), "QR-Code enthält keinen Mirage-Link: " + url.slice(0, 80));
  // der Schlüssel, mit dem die Handys die Unterschrift des PCs prüfen (33 Bytes, gepackt)
  ok(/&p=[\w-]{44}(&|$)/.test(url), "QR-Code ohne Schlüssel für die Unterschrift des PCs: " + url.slice(0, 160));
  hash = url.slice(url.indexOf("#"));
  await Promise.all(P.map(async (ph) => {
    await ph.win.loadURL(PAGE + hash);
    await ph.js(`localStorage.setItem("mlName", ${JSON.stringify(ph.name)}); localStorage.setItem("mlSfx", "0"); 1`);
    await ph.wc.executeJavaScript("window.__e2eOld = 1; location.reload(); 1").catch(() => {});
  }));
  // statt fester 800 ms: bis alle Handyseiten wirklich neu geladen sind (die alte Seite trug __e2eOld)
  await until(async () => (await Promise.all(P.map((ph) => ph.js(`!window.__e2eOld && document.readyState === "complete" && !!document.getElementById("game")`).catch(() => false)))).every(Boolean), 8000, "Handyseiten neu geladen");
}
async function close() {
  await big.hover();
  if ((await big.state()).open) await T.click(".m-g-x");
}
const tileOf = (s, want) => s.tiles.findIndex((x) => x === want);
const tile = (i) => [".tile", { index: i }];

/* ---- Prüfungen nach jedem Spiel */
async function afterGame(k) {
  await until(async () => {
    const s = await big.state();
    return !s.open && !s.lock && s.vol === 0.7;
  }, 4000, `${k}: Spiel ist zu, Sperre aus, Lautstärke zurück`);
  await allPhones((s) => s.hidden, 3000, `${k}: Handys zeigen kein Spiel mehr`);
  const errs = [T, ...P].flatMap((w) => w.errors.splice(0).map((e) => w.name + ": " + e));
  ok(!errs.length, "Fehler in der Konsole:\n  " + errs.slice(0, 5).join("\n  "));
  await T.js(`__sp.reset(); __sp.log.notes.length = 0; 1`);
  await wait(400);
}
const noBadNotes = async (k) => {
  const notes = await T.js(`__sp.log.notes.filter((n) => n.err)`);
  ok(!notes.length, `${k}: Fehlermeldung auf dem großen Bild: ${notes.map((n) => n.msg).join("; ")}`);
};

/* ---- Lied erraten: Wer singt hier? · Wie heißt der Song? · Intro-Blitz · Schluck-Quiz */
const cleanTitle = (s) => s.replace(/\s+-\s+.*(remaster|version|edit|live|mix|mono|stereo).*$/i, "").replace(/\s*[([](feat|ft|with|remaster|live)[^)\]]*[)\]]/gi, "").trim();
async function songGame(k) {
  const field = k === "quiz" || k === "dquiz" ? "artist" : "title";
  await T.js(`__sp.setShuffleJump(2); __sp.log.audible = {}; 1`);
  await openGame(k);
  await joinAll(k);
  let first = true;
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === k && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 4, 15000, `${k}: Frage ${r} auf allen Handys`);
    const b = await big.state(), want = field === "artist" ? b.artist : cleanTitle(b.title);
    ok(b.st === "ask" && b.opts.length === 4, `${k}: großes Bild zeigt die Frage (${b.st})`);
    ok(b.opts.join() === ps[0].tiles.join(), `${k}: großes Bild und Handy zeigen dieselben Antworten`);
    ok(ps[0].tiles.includes(want), `${k}: die richtige Antwort „${want}“ (läuft gerade) steht zur Auswahl: ${ps[0].tiles.join(" | ")}`);
    ok(b.lock, `${k}: Wiedergabe ist gesperrt`);
    ok(b.replay, `${k}: Knopf „Nochmal abspielen“ ist da`);
    ok(b.playing && b.vol === 0.7, `${k}: Musik läuft und ist nicht stumm (spielt=${b.playing}, Lautstärke=${b.vol})`);
    const heard = await T.js(`__sp.log.audible[${JSON.stringify(b.uri)}]`);
    ok(heard, `${k}: Song war hörbar`);
    if (k === "intro") ok(heard.min < 2500, `${k}: Intro beginnt am Anfang, hörbar ab ${heard.min} ms`);
    else ok(heard.min > 15000, `${k}: vom Songanfang darf nichts zu hören sein, hörbar ab ${heard.min} ms`);
    if (first) {
      // Sperre: echter Klick auf Weiter und die Taste N ändern nichts
      const n0 = await T.js(`__sp.log.next`);
      await big.hover();
      await T.click(".m-im-next");
      await T.js(`__sp.press("KeyN"); 1`);
      await wait(400);
      ok((await T.js(`__sp.log.next`)) === n0, `${k}: Weiter ist während des Spiels gesperrt`);
      // Ausschnitt endet, Nochmal abspielen startet ihn wieder
      const clip = k === "intro" ? 5000 : 6000;
      await until(async () => !(await big.state()).playing, clip + 3000, `${k}: Ausschnitt stoppt`);
      await big.hover();
      await T.click(".m-g-replay");
      const again = await until(async () => {
        const s = await big.state();
        // beim Intro auch auf den Sprung an den Anfang warten: der kommt auf langsamen Rechnern einen Moment nach „spielt“
        return s.playing && (k !== "intro" || s.pos < 2000) && s;
      }, 1500, `${k}: Nochmal abspielen startet die Musik`);
      if (k === "intro") ok(again.pos < 2000, `${k}: Nochmal beginnt von vorn (${again.pos})`);
      first = false;
    }
    const right = tileOf(ps[0], want), wrong = (right + 1) % 4;
    await P[0].click(...tile(right));
    await P[1].click(...tile(wrong));
    await P[2].click(...tile(r === 1 ? wrong : right));
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 6000, `${k}: Auflösung, sobald alle geantwortet haben`);
    ok(rev[0].right === right, `${k}: Handy löst richtig auf`);
    ok(/hit/.test(rev[0].verdict), `${k}: Alpha hat richtig: ${rev[0].verdict}`);
    if (k === "dquiz") ok(/sip/.test(rev[1].verdict), `${k}: Beta muss trinken: ${rev[1].verdict}`);
    else ok(/miss/.test(rev[1].verdict), `${k}: Beta hat falsch: ${rev[1].verdict}`);
    await snap(`${k}-rev${r}`);
    const after = await big.state();
    ok(after.right === want, `${k}: großes Bild löst auf „${want}“ auf (${after.right})`);
    await until(async () => (await big.state()).playing, 1500, `${k}: Musik läuft bei der Auflösung`);
  }
  await allPhones((s) => s.st === "end", 12000, `${k}: Siegerehrung`);
  await snap(`${k}-end`);
  const end = await big.state();
  ok(/Alpha/.test(gold(end)), `${k}: Alpha gewinnt: ${end.text}`);
  ok(!end.emoji && !(await phoneState(P[0])).emoji, `${k}: keine Emojis auf dem großen Bild und am Handy`);
  ok(end.vol === 0.7 && !end.lock, `${k}: am Ende nicht stumm, nicht gesperrt`);
  await noBadNotes(k);
  await close();
}

/* ---- Liedtext: Lücken, nächste Zeile, Echt oder Fake */
async function lineGame(k) {
  await openGame(k);
  await joinAll(k);
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === k && s.st === "ask" && s.round === `${r}/2` && s.tiles.length >= 2, 45000, `${k}: Frage ${r} auf allen Handys`);
    const shown = ps[0].h2, b = await big.state(), lyrics = await T.js(`__sp.lyrics(${JSON.stringify(b.uri)})`);
    ok(lyrics.length, `${k}: läuft nur bei Songs mit Liedtext (${b.title})`);
    ok(shown, `${k}: Handy zeigt eine Zeile`);
    if (k === "gap") ok(shown.includes("_____"), `${k}: Zeile hat eine Lücke: ${shown}`);
    if (k === "next") ok(lyrics.includes(shown), `${k}: gezeigte Zeile stammt aus dem Song: ${shown}`);
    ok(b.playing, `${k}: Musik läuft bei der Frage`);
    for (let i = 0; i < 3; i++) await P[i].click(...tile(Math.min(i, ps[0].tiles.length - 1)));
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 32000, `${k}: Auflösung`);
    const right = rev[0].right;
    ok(right >= 0, `${k}: Handy zeigt die richtige Antwort`);
    const answer = rev[0].tiles[right];
    if (k === "gap") ok(lyrics.some((l) => l.toLowerCase() === shown.replace("_____", answer).toLowerCase()), `${k}: Lücke „${answer}“ ergibt die echte Zeile`);
    if (k === "next") ok(lyrics[lyrics.indexOf(shown) + 1]?.startsWith(answer) || lyrics.some((l, i) => l === shown && lyrics[i + 1]?.startsWith(answer)), `${k}: „${answer}“ folgt wirklich auf „${shown}“`);
    if (k === "tf") ok(lyrics.includes(shown) === (right === 0), `${k}: Echt/Fake stimmt für „${shown}“`);
    for (let i = 0; i < 3; i++) {
      const pick = Math.min(i, rev[i].tiles.length - 1);
      ok(new RegExp(pick === right ? "hit" : "miss").test(rev[i].verdict), `${k}: Rückmeldung für ${P[i].name} passt (${rev[i].verdict}, gewählt ${pick}, richtig ${right})`);
    }
  }
  await allPhones((s) => s.st === "end", 14000, `${k}: Siegerehrung`);
  await noBadNotes(k);
  await close();
}

/* ---- Beat-Treffer */
async function beatGame() {
  await openGame("beat");
  await joinAll("beat");
  await allPhones((s) => s.k === "beat" && s.st === "go", 5000, "beat: läuft auf den Handys");
  const look = await T.js(`(async () => {
    const g = document.querySelector(".m-im-game"), seen = new Set();
    // höchstens ~3 s hinsehen, aufhören, sobald die Lichter wandern: das Spiel dauert nur 10 s, getippt wird danach
    for (let i = 0; i < 40 && seen.size < 2; i++) { seen.add(g.querySelector(".m-g-light.is-on") ? [...g.querySelectorAll(".m-g-light")].findIndex((l) => l.classList.contains("is-on")) : -1); await new Promise((r) => setTimeout(r, 70)); }
    return { lights: [...seen].length, ring: !!g.querySelector(".m-g-beat"), scale: g.querySelector(".m-g-beat")?.style.scale, bpm: g.querySelector(".m-g-bpm")?.textContent };
  })()`);
  ok(look.ring && look.lights >= 2, `beat: Ring und Lichter laufen auf dem großen Bild: ${JSON.stringify(look)}`);
  ok(/\d+ BPM/.test(look.bpm), `beat: Tempo wird angezeigt: ${look.bpm}`);
  const ms = 60000 / Number(look.bpm.split(" ")[0]);
  // im Takt: jeder Tipp zu seiner festen Zeit (früher Pause nach jedem Klick – dauerte der Klick selbst unter Last
  // länger, lagen die Abstände neben dem Takt)
  const t0 = Date.now() + 200;
  for (let i = 0; i < 6; i++) await P[0].click(".gring", { at: t0 + i * ms });
  const score = await until(() => P[0].js(`Number(document.getElementById("gBeatN")?.textContent || 0)`), 1500, "beat: Tippen im Takt bringt Punkte").catch(() => 0);
  ok(score > 0, `beat: Tippen im Takt bringt Punkte (${score})`);
  await until(async () => /Alpha/.test((await big.state()).text), 3000, "beat: Alpha erscheint im Rennen");
  await allPhones((s) => s.st === "end", 14000, "beat: Siegerehrung");
  await close();
}

// Laufzeit über den Relay nachstellen: das Handy tippt auf den Knopf des alten Bilds („Musik läuft“ / „bereit“) genau
// in dem Moment, in dem der neue Stand („stop“ / „go“) bei ihm ankommt – am PC ist der Wechsel da schon geschehen.
// So tippt, wer auf die Stille oder das Horn im Raum reagiert, bevor sein Handy das neue Bild zeigt.
const lagTap = (ph, k, st, tag) => ph.js(`(() => {
  const d0 = drawGame;
  drawGame = (g) => {
    if (g && g.k === "${k}" && g.st === "${st}" && !window.${tag}) {
      const b = document.querySelector("#game button.calm:not(.dead)");
      window.${tag} = b ? 2 : 1;
      b?.click();
    }
    return d0(g);
  };
  return 1;
})()`);

/* ---- Musik-Stopp */
async function stopGame() {
  await openGame("stop");
  await joinAll("stop");
  // Alpha tippt im Bild „Musik läuft“, gleich nachdem der PC angehalten hat: das zählt als gültiger, schneller Tipp
  await allPhones((s) => s.k === "stop" && s.st === "play", 8000, "stop: Musik läuft");
  await lagTap(P[0], "stop", "stop", "__lagStop");
  await allPhones((s) => s.k === "stop" && s.st === "stop", 26000, "stop: Musik stoppt");
  await until(async () => !(await big.state()).playing, 1500, "stop: Musik ist wirklich aus");
  ok((await P[0].js("window.__lagStop")) === 2, "stop: Alpha hat im alten Bild getippt");
  ok(await P[0].js(`!!document.querySelector("#game button.safe")`), "stop: Alphas Tipp im alten Bild gilt – sein Handy zeigt „geschafft“, nicht „raus“: " + (await phoneState(P[0])).text);
  // alle drei haben getippt: die Langsamste fliegt raus – das ist Gamma, nicht Alpha (dessen Zeit zählt ab dem Anhalten am PC)
  await P[1].click("#game button.hot");
  await wait(900);
  await P[2].click("#game button.hot");
  const r1 = await allPhones((s) => s.st === "res", 7000, "stop: Ergebnis Runde 1");
  ok(/Gamma/.test((await big.state()).text), "stop: Gamma tippt als Letzte und fliegt raus: " + (await big.state()).text);
  ok(r1[0].h2 === (await P[0].js("T.gSafe")) && r1[1].h2 === r1[0].h2, `stop: Alpha und Beta sind weiter: ${r1[0].text} / ${r1[1].text}`);
  ok(r1[2].big === "#i-moon" && r1[2].h2 === (await P[2].js("T.gOut")), `stop: Gamma sieht, dass Gamma raus ist: ${r1[2].text} ${r1[2].big}`);
  await allPhones((s) => s.st === "play", 6000, "stop: nächste Runde");
  await until(async () => (await big.state()).playing, 1500, "stop: Musik läuft wieder");
  await P[1].click("#game button.calm");
  await allPhones((s) => s.st === "end", 34000, "stop: Siegerehrung");
  ok(/Alpha/.test(gold(await big.state())), "stop: Alpha gewinnt");
  await close();
}

/* ---- Schnellster Finger */
async function fastGame() {
  await openGame("fast");
  await joinAll("fast");
  await allPhones((s) => s.k === "fast" && s.st === "go" && s.round === "1/2", 14000, "fast: Signal Runde 1");
  await P[1].click("#game button.hot");
  await P[0].click("#game button.hot");
  await allPhones((s) => s.st === "res" && s.round === "1/2", 7000, "fast: Ergebnis Runde 1");
  let b = await big.state();
  ok(/Beta.*Alpha/.test(b.text), `fast: Beta vor Alpha: ${b.text}`);
  await allPhones((s) => s.st === "ready" && s.round === "2/2", 9000, "fast: Runde 2 bereit");
  await P[2].click("#game button.calm");
  // der PC meldet es, das Handy zeigt es (nicht umgekehrt)
  await until(async () => (await phoneState(P[2])).h2 === (await P[2].js("T.gFastEarly")), 3000, "fast: Gammas Handy zeigt „zu früh“, sobald der PC es meldet");
  // Beta tippt im Bild „bereit“, gleich nachdem das Signal am PC gefallen ist: das zählt als gültiger Tipp
  await lagTap(P[1], "fast", "go", "__lagFast");
  await allPhones((s) => s.st === "go" && s.round === "2/2", 14000, "fast: Signal Runde 2");
  ok((await P[1].js("window.__lagFast")) === 2, "fast: Beta hat im alten Bild getippt");
  await wait(1000);
  await P[0].click("#game button.hot");
  ok(await P[1].js(`!!document.querySelector("#game button.safe")`), "fast: Betas Tipp im alten Bild gilt – sein Handy zeigt ihn als gewertet: " + (await phoneState(P[1])).text);
  await allPhones((s) => s.st === "res" && s.round === "2/2", 7000, "fast: Ergebnis Runde 2");
  b = await big.state();
  ok(/Beta.*Alpha/.test(b.text) && !/Gamma/.test(b.text), `fast: Beta (im alten Bild, direkt nach dem Signal) vor Alpha, Gamma tippte zu früh und zählt nicht: ${b.text}`);
  const ms = Number(/Beta\D*(\d+) ms/.exec(b.text)?.[1]);
  ok(ms >= 80 && ms <= 800, `fast: Betas Zeit zählt ab dem Signal am PC (80–800 ms): ${ms} – ${b.text}`);
  await allPhones((s) => s.st === "end", 9000, "fast: Siegerehrung");
  await close();
}

/* ---- Tipp-Rennen */
async function tapsGame() {
  await openGame("taps");
  await joinAll("taps");
  await allPhones((s) => s.k === "taps" && s.st === "go", 5000, "taps: läuft");
  for (let i = 0; i < 14; i++) await P[0].click(".gring");
  for (let i = 0; i < 5; i++) await P[1].click(".gring");
  await until(async () => /Alpha\s*14/.test((await big.state()).text), 3000, "taps: 14 Tipps von Alpha auf dem großen Bild");
  await allPhones((s) => s.st === "end", 18000, "taps: Siegerehrung");
  ok(/Alpha/.test(gold(await big.state())), "taps: Alpha gewinnt");
  await close();
}

/* ---- Tanz-Battle */
async function battleGame() {
  await openGame("battle");
  await joinAll("battle");
  const ps = await allPhones((s) => s.k === "battle" && s.st === "go", 5000, "battle: läuft");
  ok(ps.every((s) => /team [AB]/i.test(s.text)), `battle: jeder hat ein Team: ${ps[0].text}`);
  for (let i = 0; i < 8; i++) {
    await P[0].click("#game .gbody > button");
    await P[1].click("#game .gbody > button");
    await wait(120);
  }
  await until(async () => /[AB] · [1-9]/.test((await big.state()).text), 3000, "battle: Balken bewegen sich");
  await allPhones((s) => s.st === "res", 12000, "battle: Ergebnis");
  await allPhones((s) => s.st === "end", 9000, "battle: Siegerehrung");
  await close();
}

/* ---- Heiße Kartoffel */
async function bombGame() {
  await openGame("bomb");
  await joinAll("bomb");
  await allPhones((s) => s.k === "bomb" && s.st === "go", 5000, "bomb: läuft");
  let passes = 0, booms = 0, inRes = false;
  await until(async () => {
    const s = await Promise.all(P.map(phoneState));
    if (s.every((x) => x.st === "end")) return true;
    if (s[0].st === "res" && !inRes) booms++;
    inRes = s[0].st === "res";
    for (const ph of P) {
      if (await ph.js(`!!document.querySelector("#game .gbombbtn")`)) {
        const b = await big.state();
        // schon explodiert, das Handy weiß es nur noch nicht
        if (b.st !== "go") break;
        // das Handy zeigt noch die Bombe, der PC hat sie aber schon weitergegeben (der neue Stand ist unterwegs):
        // ein Tipp darauf zählt zu Recht nicht – auf das Handy warten, das sie wirklich hat
        if (!b.text.includes(ph.name + " hat")) continue;
        await ph.click("#game .gbombbtn");
        passes++;
        await until(async () => {
          const n = await big.state();
          return n.text !== b.text || n.st !== "go";
        }, 2500, "bomb: Bombe wandert weiter");
        await wait(500);
        break;
      }
    }
    return false;
  }, 100000, "bomb: Spiel endet");
  ok(passes >= 2 && booms >= 2, `bomb: ${passes}x weitergegeben, ${booms}x explodiert`);
  await close();
}

/* ---- Abstimmungen */
async function voteGame(k) {
  await openGame(k);
  await joinAll(k);
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === k && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 3, 8000, `${k}: Frage ${r}`);
    ok(ps[0].h2.length > 8, `${k}: Frage wird angezeigt: ${ps[0].h2}`);
    for (const ph of P) await ph.click(...tile(tileOf(ps[0], "Alpha")));
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 6000, `${k}: Auflösung`);
    ok(rev[0].tiles[rev[0].right] === "Alpha", `${k}: Alpha hat die meisten Stimmen`);
    if (k === "dlikely") {
      ok(/sip/.test(rev[0].verdict), `${k}: Alpha trinkt: ${rev[0].verdict}`);
      ok(!/sip/.test(rev[1].verdict), `${k}: Beta trinkt nicht: ${rev[1].verdict}`);
    }
  }
  await allPhones((s) => s.st === "end", 8000, `${k}: Siegerehrung`);
  await close();
}
async function neverGame() {
  await openGame("never");
  await joinAll("never");
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === "never" && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 2, 8000, `never: Frage ${r}`);
    ok(ps[0].h2.startsWith("…"), `never: Aussage wird angezeigt: ${ps[0].h2}`);
    await P[0].click(...tile(0));
    await P[1].click(...tile(1));
    await P[2].click(...tile(1));
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 6000, "never: Auflösung");
    ok(/sip/.test(rev[0].verdict), `never: Alpha trinkt: ${rev[0].verdict}`);
    ok(!/sip/.test(rev[1].verdict), `never: Beta trinkt nicht: ${rev[1].verdict}`);
    ok(/Alpha/.test((await big.state()).text), "never: großes Bild nennt Alpha");
  }
  await allPhones((s) => s.st === "end", 8000, "never: Siegerehrung");
  await close();
}

/* ---- Sing weiter und Wort-Alarm: ohne Warteraum */
async function ensurePhones(k) {
  if (hash) return;
  throw new Error(`${k} braucht verbundene Handys: vorher ein Spiel mit Warteraum starten`);
}
async function singGame() {
  await ensurePhones("sing");
  await openGame("sing");
  await until(async () => (await big.state()).st === "ready", 40000, "sing: Stelle gefunden");
  const b = await until(async () => {
    const s = await big.state();
    return s.st === "go" && s;
  }, 30000, "sing: Musik geht aus");
  await wait(250);
  const uri = b.uri;
  await T.js(`__sp.log.audible = {}; 1`);
  await allPhones((s) => s.k === "sing" && s.st === "go", 2500, "sing: Handys zeigen die Zeile");
  await wait(1200);
  const inSilence = await T.js(`__sp.log.audible[${JSON.stringify(uri)}] || null`);
  const s1 = await big.state();
  if (s1.st === "go") ok(!inSilence, `sing: in der stillen Stelle darf nichts zu hören sein: ${JSON.stringify(inSilence)}`);
  ok(s1.playing, "sing: Song läuft im Stillen weiter");
  await until(async () => (await big.state()).st === "res", 20000, "sing: Musik kommt zurück");
  await until(async () => (await big.state()).vol === 0.7, 1500, "sing: wieder laut");
  await close();
}
async function alarmGame() {
  await ensurePhones("alarm");
  await openGame("alarm");
  const b = await until(async () => {
    const s = await big.state();
    return s.st === "go" && s;
  }, 30000, "alarm: Wort gewählt");
  const lyrics = await T.js(`__sp.lyrics(${JSON.stringify(b.uri)})`);
  ok(lyrics.length, "alarm: Song hat Liedtext");
  await allPhones((s) => s.k === "alarm" && s.st === "go", 3000, "alarm: Handys zeigen das Wort");
  await until(async () => (await big.state()).st === "hit", 45000, "alarm: Wort wird gesungen");
  await allPhones((s) => s.st === "hit", 2000, "alarm: Handys melden den Schluck");
  await close();
}

/* ---- Glücksräder */
async function wheelGame(k) {
  await ensurePhones(k);
  await openGame(k);
  await until(() => T.js(`!!document.querySelector(".m-g-wheel")`), 3000, `${k}: Rad ist da`);
  await T.click(".m-g-wheel");
  await until(() => T.js(`document.querySelector(".m-g-wres")?.textContent === "…"`), 1500, `${k}: Klick mitten aufs Rad dreht es`);
  const res = await until(async () => {
    const t = await T.js(`document.querySelector(".m-g-wres")?.textContent`);
    return t && t !== "…" && t;
  }, 7000, `${k}: Rad bleibt stehen`);
  const ps = await until(async () => {
    const s = await Promise.all(P.map(phoneState));
    return s.every((x) => !x.hidden && x.h2 === res) && s;
  }, 3000, `${k}: Handys zeigen das Ergebnis „${res}“`);
  ok(ps.length === 3, k);
  await close();
}

/* ---- Besondere Lagen */
async function pauseScreen() {
  await T.js(`Spicetify.Player.pause(); 1`);
  await wait(4500);
  const seen = await T.js(`({ el: !!document.querySelector("#mirage-immersive .m-im-pause"), text: /Kurze Pause|Short break/.test(document.getElementById("mirage-immersive").innerText), qr: !!document.querySelector("#mirage-immersive .m-g-qr") })`);
  ok(!seen.el && !seen.text && !seen.qr, "Pausenbildschirm ist zurück: " + JSON.stringify(seen));
  await T.js(`Spicetify.Player.play(); 1`);
  await wait(200);
}
// Spotifys Tonart-Abzeichen: Schrift in --background-base, das bei Mirage durchsichtig ist
async function keyBadge() {
  const c = await T.js(`(() => {
    const st = document.createElement("style");
    st.textContent = ".Psc6sReKFsPXwnz1kvAR{color:var(--background-base)} .e2e-other{color:var(--background-base)}";
    document.head.append(st);
    const w = document.createElement("div");
    w.className = "encore-dark-theme";
    w.innerHTML = '<span id="e2eTag" data-encore-id="tag" class="e2e-other" style="background-color:#f7a8d8">8A</span>';
    document.body.append(w);
    const color = getComputedStyle(w.firstChild).color;
    w.remove();
    st.remove();
    return color;
  })()`);
  ok(!/rgba\(.*, 0\)|transparent/.test(c), "Tonart-Abzeichen hat unsichtbare Schrift: " + c);
}
async function muteButton() {
  // der Knopf sitzt in der Leiste der anderen Ansichten
  await big.hover();
  await T.click('#mirage-immersive [data-mode="lyrics"]');
  await until(() => T.js(`document.getElementById("mirage-immersive").dataset.mode === "lyrics" && !!document.querySelector(".m-im-mute")`), 3000, "Liedtext-Ansicht mit Stumm-Knopf");
  // die Leiste blendet nach dem Ansichtswechsel erst ein: ein Klick kann ins Leere gehen, darum bis zu dreimal
  const press = async (want, what) => {
    for (let i = 0; i < 3; i++) {
      await big.hover();
      await wait(250);
      await T.click(".m-im-mute");
      try {
        return await until(async () => (await big.state()).vol === want, 1200, what);
      } catch (e) {
        // ein Klick, der doch ankam, darf nicht doppelt zählen
        if (i === 2 || (await big.state()).vol !== (want === 0 ? 0.7 : 0)) throw e;
      }
    }
  };
  await until(async () => (await big.state()).vol === 0.7, 3000, "Lautstärke ist vor dem Stumm-Test zurück");
  await press(0, "Stumm-Knopf schaltet wirklich stumm");
  await press(0.7, "Stumm-Knopf stellt die Lautstärke wieder her");
  await big.hover();
  await T.click('#mirage-immersive [data-mode="party"]');
  await until(() => T.js(`document.getElementById("mirage-immersive").dataset.mode === "party"`), 3000, "zurück in der Party-Ansicht");
  await wait(500);
}
// Medientaste mitten in der Frage: Pause läuft weiter, Sprung startet dieselbe Runde mit dem neuen Song
async function mediaKeys() {
  await T.js(`__sp.setShuffleJump(0); 1`);
  await openGame("quiz");
  await joinAll("quiz");
  const a = await allPhones((s) => s.st === "ask" && s.round === "1/2", 15000, "Frage 1");
  await P[0].click(...tile(0));
  await until(() => P[0].js(`!!document.querySelector("#game .tile.pick")`), 1500, "Antwort gemerkt");
  await T.js(`Spicetify.Player.pause(); 1`);
  await wait(200);
  await until(async () => (await big.state()).playing, 2500, "externe Pause wird korrigiert");
  const before = (await big.state()).uri;
  await T.js(`Spicetify.Player.next(); 1`);
  await until(async () => {
    const s = await big.state();
    return s.st === "ask" && s.uri !== before;
  }, 5000, "Runde läuft mit dem neuen Song weiter");
  const now = await until(async () => {
    const x = await big.state();
    return x.st === "ask" && x.opts.includes(x.artist) && x.opts.join() !== a[0].tiles.join() && x;
  }, 4000, "großes Bild zeigt die neuen Antworten");
  const b = await allPhones((s) => s.st === "ask" && s.round === "1/2" && s.tiles.join() === now.opts.join(), 3000, "gleiche Rundenzahl, neue Antworten auf den Handys");
  ok(b[0].tiles.includes(now.artist), `neuer Künstler „${now.artist}“ steht zur Auswahl: ${b[0].tiles}`);
  ok(a[0].tiles.join() !== b[0].tiles.join(), "Handy zeigt die neuen Antworten");
  const picked = await P[0].js(`document.querySelectorAll("#game .tile.pick").length`);
  ok(picked === 0, "nach dem Songwechsel darf Alpha neu antworten");
  await close();
}
// eine Playlist von nur einem Künstler: das Quiz bricht nicht ab
async function oneArtist() {
  await T.js(`__sp.useArtists(Array(12).fill("Solo Artist")); 1`);
  await wait(500);
  await openGame("quiz");
  await joinAll("quiz");
  const ps = await allPhones((s) => s.st === "ask" && s.tiles.length === 4, 15000, "Frage trotz nur einem Künstler");
  ok(ps[0].tiles.includes("Solo Artist"), "richtige Antwort steht zur Auswahl");
  await noBadNotes("oneArtist");
  await close();
  await T.js(`__sp.resetArtists(); 1`);
  await wait(500);
}
// Handy lädt mitten in der Runde neu: die Antwort bleibt
async function phoneReload() {
  await openGame("never");
  await joinAll("never");
  await allPhones((s) => s.k === "never" && s.st === "ask" && s.round === "1/2", 8000, "Frage");
  await P[0].click(...tile(0));
  await until(() => P[0].js(`!!document.querySelector("#game .tile.pick")`), 1500, "Antwort gemerkt");
  await P[0].js("location.reload(); 1").catch(() => {});
  await wait(600);
  await until(async () => {
    const s = await phoneState(P[0]).catch(() => null);
    return s && s.st === "ask";
  }, 8000, "Handy ist wieder da");
  ok(await P[0].js(`!!document.querySelector("#game .tile.pick")`), "nach dem Neuladen bleibt die Antwort markiert");
  await close();
}
// Funkloch: das Handy zeigt es an, verbindet sich von selbst neu, und der Gast spielt mit seinen Punkten weiter
async function offline() {
  const net = () => P[0].js(`({ lost: document.body.classList.contains("lost"), text: document.getElementById("net").textContent })`);
  await openGame("never");
  await joinAll("never");
  await allPhones((s) => s.k === "never" && s.st === "ask" && s.round === "1/2", 8000, "offline: Frage 1");
  await P[0].click(...tile(0));
  // erst ins Funkloch, wenn Alphas Antwort auf dem großen Bild angekommen ist (statt fester 700 ms)
  await until(() => T.js(`[...document.querySelectorAll("#mirage-immersive .m-g-chip.is-on")].some((c) => /Alpha/.test(c.textContent))`), 4000, "offline: Alphas Antwort ist vor dem Funkloch angekommen");
  let n = await net();
  ok(!n.lost && !n.text, `offline: verbunden zeigt keinen Hinweis: ${JSON.stringify(n)}`);
  await P[0].js(`__e2eNet.cut(5000); 1`);
  n = await until(async () => (await net()).lost && (await net()), 2000, "offline: der Punkt zeigt die Unterbrechung sofort");
  ok(!n.text, `offline: ein kurzer Aussetzer bleibt ohne Text: ${n.text}`);
  await until(async () => /Offline/.test((await net()).text), 7000, "offline: nach ein paar Sekunden steht es da");
  await P[1].click(...tile(1));
  await P[2].click(...tile(1));
  await until(async () => /Alpha/.test((await big.state()).text) && (await big.state()).st === "rev", 6000, "offline: Alphas Antwort von vor dem Funkloch zählt");
  await until(async () => !(await net()).lost, 20000, "offline: das Handy verbindet sich von selbst neu");
  // der Hinweis folgt dem Punkt einen Moment später (auf langsamen Rechnern sichtbar): kurz darauf warten
  await until(async () => /verbunden|Connected/.test((await net()).text), 3000, "offline: sagt, dass es wieder verbunden ist");
  await allPhones((s) => s.k === "never" && s.st === "ask" && s.round === "2/2", 12000, "offline: Alpha spielt nach dem Funkloch weiter");
  for (const ph of P) await ph.click(...tile(0));
  const end = await allPhones((s) => s.st === "end", 8000, "offline: Siegerehrung");
  ok(/ 2 (Punkte|points)/.test(end[0].text), `offline: Alpha hat die Punkte aus beiden Runden: ${end[0].text}`);
  await until(async () => !(await net()).text, 4000, "offline: der Hinweis verschwindet wieder");
  await close();
}
// Name und Farbe: einmal gefragt, auf dem großen Bild im Warteraum, an Ständen und Wünschen zu sehen, später änderbar
const BLUE = "rgb(74, 168, 255)", RED = "rgb(255, 90, 110)";
const bigGuest = (sel, name) => T.js(`(() => {
  const c = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.textContent.includes(${JSON.stringify(name)}));
  return c ? { dot: c.querySelector(".m-g-dot")?.style.background || "" } : null;
})()`);
// wieder Gamma, für die Fälle danach – auch wenn der Fall unterwegs scheitert (sonst scheitern late-join & Co. mit)
async function guestProfile() {
  try {
    await guestProfileSteps();
  } finally {
    await P[2].js(`localStorage.setItem("mlName", "Gamma"); localStorage.setItem("mlProf", "1"); localStorage.removeItem("mlCol"); 1`).catch(() => {});
    await P[2].reload();
    await until(() => P[2].js(`document.body.classList.contains("on")`).catch(() => false), 10000, "profil: Gamma ist wieder verbunden").catch(() => {});
  }
}
async function guestProfileSteps() {
  const Z = P[2];
  await ensurePhones("guest-profile");
  await Z.js(`for (const k of ["mlName", "mlCol", "mlProf"]) localStorage.removeItem(k); 1`);
  await Z.reload();
  await until(() => Z.js(`!document.getElementById("prof").hidden`).catch(() => false), 10000, "profil: beim ersten Mal wird nach Name und Farbe gefragt");
  await Z.click("#pName");
  // erst tippen, wenn das Feld den Fokus hat, und weiter, wenn der Name drinsteht (ein langsames Handy hängt hinterher)
  await until(() => Z.js(`document.activeElement?.id === "pName"`), 2000, "profil: das Namensfeld hat den Fokus");
  await Z.wc.insertText("Zoë");
  await until(() => Z.js(`document.getElementById("pName").value === "Zoë"`), 2000, "profil: der Name steht im Feld");
  await Z.click("#pSw .swb", { index: 5 });
  await Z.click("#pOk");
  const me = await Z.js(`({ n: localStorage.getItem("mlName"), c: localStorage.getItem("mlCol"), asked: localStorage.getItem("mlProf"), btn: document.getElementById("bMe").textContent, bg: document.getElementById("bMe").style.background, open: !document.getElementById("prof").hidden })`);
  ok(me.n === "Zoë" && me.c === "5" && me.asked === "1" && me.btn === "Z" && me.bg === BLUE && !me.open, "profil: Name und Farbe sind gemerkt: " + JSON.stringify(me));
  // Warteraum: wer da ist, mit Namen und Farbe, und was noch fehlt
  await openGame("stop");
  await until(async () => (await big.state()).st === "join", 4000, "profil: Warteraum");
  const count = () => T.js(`document.querySelector(".m-g-jcount")?.textContent || ""`);
  await until(async () => /niemand|Nobody/.test(await count()) && /2/.test(await count()), 3000, "warteraum: leer, zwei Gäste nötig");
  await until(async () => (await phoneState(Z)).st === "join", 8000, "profil: Handy zeigt den Warteraum");
  await Z.click("#game button.go");
  await until(async () => (await bigGuest(".m-g-chips .m-g-chip", "Zoë"))?.dot === BLUE, 5000, "warteraum: Zoë steht mit ihrer Farbe auf dem großen Bild");
  ok(/1 (dabei|in the game).*1/.test(await count()), "warteraum: einer da, einer fehlt noch: " + (await count()));
  await P[0].click("#game button.go");
  await until(async () => /^2 (dabei|in the game)$/.test(await count()), 5000, "warteraum: zwei da, niemand fehlt mehr");
  const chip = await until(() => P[0].js(`(() => {
    const c = [...document.querySelectorAll("#game .gchips span")].find((x) => x.textContent === "Zoë");
    return c ? c.querySelector(".gdot")?.style.background : "";
  })()`), 4000, "warteraum: auch das Handy zeigt Zoë mit Farbe");
  ok(chip === BLUE, "warteraum: Farbe auf dem Handy: " + chip);
  await close();
  await afterGame("profil");
  // Stände: wessen sie sind
  await openGame("never");
  await joinAll("never");
  await allPhones((s) => s.st === "ask" && s.round === "1/2", 8000, "profil: Frage 1");
  for (const ph of P) await ph.click(...tile(0));
  await allPhones((s) => s.st === "rev" && s.round === "1/2", 6000, "profil: Auflösung");
  ok((await bigGuest(".m-g-board .m-g-row", "Zoë"))?.dot === BLUE, "profil: Stand auf dem großen Bild trägt Zoës Farbe");
  const mine = await Z.js(`document.querySelector("#game .grow.me")?.textContent || ""`);
  ok(mine.includes("Zoë"), "profil: der eigene Stand ist auf dem Handy hervorgehoben: " + mine);
  // später ändern: der Knopf oben rechts
  await allPhones((s) => s.st === "ask" && s.round === "2/2", 8000, "profil: Frage 2");
  await Z.click("#bMe");
  await Z.click("#pSw .swb", { index: 0 });
  await Z.click("#pOk");
  await until(async () => (await bigGuest(".m-g-who .m-g-chip", "Zoë"))?.dot === RED, 5000, "profil: die neue Farbe kommt auf dem großen Bild an");
  await close();
  await afterGame("profil");
  // Wunsch: von wem er ist
  await Z.click("#bWish");
  await wait(700);
  await Z.js(`(() => { const i = document.getElementById("wSong"); i.value = "song"; i.dispatchEvent(new Event("input")); })(); 1`);
  await until(() => Z.js(`document.querySelectorAll("#wRes li").length > 0`), 9000, "wunsch: Treffer");
  await Z.click("#wRes li button.go");
  const by = await until(() => P[0].js(`(() => {
    const s = [...document.querySelectorAll("#wList small")].find((x) => x.textContent.includes("Zoë"));
    return s ? s.querySelector(".gdot")?.style.background || "ohne" : "";
  })()`), 6000, "wunsch: die anderen sehen, von wem er ist");
  ok(by === RED, "wunsch: mit Zoës Farbe: " + by);
  const toast = await until(() => T.js(`(() => {
    const s = document.querySelector(".m-im-wishtoast small");
    return s && s.textContent.includes("Zoë") ? s.querySelector(".m-im-who")?.style.background || "ohne" : "";
  })()`), 6000, "wunsch: das große Bild nennt Zoë");
  ok(toast === RED, "wunsch: mit Farbe auf dem großen Bild: " + toast);
  await Z.click("#wClose");
  await T.js(`document.querySelector(".m-im-wishtoast .m-im-wish-all")?.click(); 1`);
  await wait(400);
  await T.js(`document.querySelector(".m-im-wish-no")?.click(); document.querySelector(".m-im-side-x")?.click(); 1`);
}
// Später einsteigen: ein Gast scannt mitten im Spiel, spielt ab sofort mit und behält seine Punkte auch nach dem Neuladen
async function lateJoin() {
  const L = P[2];
  await ensurePhones("late-join");
  await L.js(`sessionStorage.clear(); 1`);
  await L.win.loadURL(PAGE);
  await T.js(`__sp.setShuffleJump(0); 1`);
  await openGame("quiz");
  await joinAll("quiz", [P[0], P[1]]);
  await until(async () => (await phoneState(P[0])).st === "ask" && (await phoneState(P[0])).tiles.length === 4, 15000, "spät: Frage 1 läuft");
  await L.win.loadURL(PAGE + "?late=1" + hash);
  const late = await until(async () => {
    const s = await phoneState(L).catch(() => null);
    return s && !s.hidden && s.k === "quiz" && s;
  }, 10000, "spät: der neue Gast sieht das laufende Spiel");
  ok(late.tiles.length === 0 && (await L.js(`document.getElementById("game").dataset.late`)) === "1", "spät: erst einsteigen, dann antworten: " + late.text);
  await L.click("#game button.go");
  const now = await until(async () => {
    const s = await phoneState(L);
    return s.st === "ask" && s.tiles.length === 4 && s;
  }, 4000, "spät: nach dem Einsteigen ist die Frage da");
  await until(() => T.js(`document.querySelectorAll(".m-g-who .m-g-chip").length === 3`), 4000, "spät: das große Bild zeigt den dritten Gast");
  const b = await big.state(), right = tileOf(now, b.artist);
  ok(right >= 0, "spät: die richtige Antwort steht zur Auswahl");
  await P[0].click(...tile((right + 1) % 4));
  await P[1].click(...tile((right + 1) % 4));
  await L.click(...tile(right));
  const rev = await allPhones((s) => s.st === "rev" && s.round === "1/2", 6000, "spät: Auflösung");
  ok(/hit/.test(rev[2].verdict), "spät: die Antwort des neuen Gastes zählt: " + rev[2].verdict);
  ok(/Gamma/.test(gold(await big.state())), "spät: Gamma führt: " + (await big.state()).text);
  // Neuladen in einem frischen Tab: der PC kennt den Gast noch, die Punkte bleiben
  await allPhones((s) => s.st === "ask" && s.round === "2/2" && s.tiles.length === 4, 15000, "spät: Frage 2");
  await L.js(`sessionStorage.clear(); location.reload(); 1`).catch(() => {});
  await wait(600);
  const back = await until(async () => {
    const s = await phoneState(L).catch(() => null);
    return s && s.st === "ask" && s.round === "2/2" && s.tiles.length === 4 && s;
  }, 9000, "spät: nach dem Neuladen direkt wieder im Spiel");
  ok((await L.js(`document.getElementById("game").dataset.late`)) === "", "spät: kein zweites Einsteigen nötig");
  const b2 = await big.state();
  for (const ph of P) await ph.click(...tile(tileOf(back, b2.artist)));
  const end = await allPhones((s) => s.st === "end", 14000, "spät: Siegerehrung");
  const pts = Number((/(\d+) (Punkte|points)/.exec(end[2].text) || [])[1] || 0);
  ok(pts > 200, "spät: Gamma hat die Punkte aus beiden Runden: " + end[2].text);
  await close();
}
// Spielleitung am Handy: eigener QR-Code hinter einem Knopf, und nur das Handy mit diesem Link darf steuern
async function hostGame() {
  const H = P[2];
  await ensurePhones("host");
  const sideOpen = () => until(() => T.js(`!document.querySelector(".m-im-side").hidden`), 2000, "host: Spiele-Leiste geht auf");
  await big.hover();
  await T.click(".m-im-gamebtn");
  await sideOpen();
  ok(!(await T.js(`!!document.querySelector(".m-g-hostqr")`)), "host: der QR-Code der Spielleitung ist nicht von selbst zu sehen");
  await T.click(".m-im-side-body .m-g-hostbtn");
  await until(() => T.js(`!!document.querySelector(".m-g-hostqr img")?.naturalWidth`), 6000, "host: QR-Code nach dem Knopf");
  const url = await T.js(`(async () => {
    const im = document.querySelector(".m-g-hostqr img"), c = document.createElement("canvas");
    c.width = c.height = 760;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 760, 760);
    x.drawImage(im, 20, 20, 720, 720);
    return jsQR(x.getImageData(0, 0, 760, 760).data, 760, 760)?.data || "";
  })()`);
  const hostHash = url.slice(url.indexOf("#"));
  ok(hostHash.startsWith(hash + "&h=") && hostHash.length > hash.length + 20, "host: der Link trägt einen eigenen Schlüssel: " + url.slice(0, 60));
  await T.click(".m-im-side-x");
  await big.hover();
  await T.click(".m-im-gamebtn");
  await sideOpen();
  ok(!(await T.js(`!!document.querySelector(".m-g-hostqr")`)), "host: nach dem Schließen ist der QR-Code wieder weg");
  await T.click(".m-im-side-x");
  await H.win.loadURL(PAGE + "?host=1" + hostHash);
  await until(() => H.js(`document.body.classList.contains("on") && !document.getElementById("bHost").hidden`).catch(() => false), 10000, "host: das Handy der Spielleitung hat den Knopf");
  ok(await P[0].js(`document.getElementById("bHost").hidden`), "host: Gäste haben den Knopf nicht");
  // ein Spiel vom Handy aus starten
  await H.click("#bHost");
  await H.click('#hBody .hgames button[data-k="never"]');
  await until(async () => (await big.state()).st === "join" && (await big.state()).k === "never", 5000, "host: das Spiel geht auf dem großen Bild auf");
  for (const ph of [P[0], P[1]]) {
    await until(async () => (await phoneState(ph)).st === "join", 8000, "host: Warteraum auf den Handys");
    await ph.click("#game button.go");
  }
  await until(async () => (await big.state()).chips === 2, 6000, "host: zwei Gäste im Warteraum");
  // ein Gast ohne den Schlüssel kann nichts steuern
  await P[0].js(`sendSure({ k: "host", hd: [myId, "start", "", 0, Date.now(), "abcdefgh12"].join("|"), sig: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }); 1`);
  await wait(1200);
  ok((await big.state()).st === "join", "host: ein gefälschter Befehl eines Gastes wirkt nicht");
  await H.click("#hBody .hacts button.go");
  await until(async () => (await phoneState(P[0])).st === "ask" && (await phoneState(P[0])).round === "1/2", 6000, "host: Start vom Handy");
  await until(() => H.js(`document.querySelectorAll("#hBody .hacts button").length === 2 && !document.querySelector("#hBody .hacts button.go")`), 3000, "host: jetzt gibt es Überspringen");
  await H.click("#hBody .hacts button", { index: 0 });
  await until(async () => (await phoneState(P[0])).st === "ask" && (await phoneState(P[0])).round === "2/2", 9000, "host: Runde übersprungen");
  await P[0].click(...tile(0));
  await P[1].click(...tile(1));
  // Punkte korrigieren: Alpha bekommt 100 dazu
  await H.click("#hBody .hsteps button", { index: 2 });
  const row = await H.js(`[...document.querySelectorAll("#hBody .hrow")].findIndex((r) => r.textContent.includes("Alpha"))`);
  ok(row >= 0, "host: Alpha steht in der Liste der Spielleitung");
  await until(() => H.js(`document.querySelectorAll("#hBody .hrow b")[${row}]?.textContent === "1"`), 5000, "host: die Spielleitung sieht Alphas Stand");
  await H.click("#hBody .hrow button", { index: row * 2 + 1 });
  await until(async () => /Alpha 101/.test((await big.state()).text), 6000, "host: der korrigierte Stand steht auf dem großen Bild");
  await until(async () => / 101 (Punkte|points)/.test((await phoneState(P[0])).text), 12000, "host: und bei Alpha auf dem Handy");
  // dieselbe Nachricht noch einmal (mitgelesen und wieder abgespielt) zählt nicht doppelt: sendSure schickt jede dreimal
  await wait(1200);
  ok(/Alpha 101/.test((await big.state()).text), "host: ein Befehl gilt genau einmal: " + (await big.state()).text);
  // Beenden während der Siegerehrung: das große Bild ist sofort zu
  ok((await big.state()).st === "end", "host: die Siegerehrung läuft");
  await H.click("#hBody .hacts button.end");
  await until(async () => !(await big.state()).open, 2000, "host: Ende vom Handy schließt die Siegerehrung sofort");
  await until(() => H.js(`!!document.querySelector("#hBody .hgames")`), 4000, "host: danach steht wieder die Spieleliste da");
  await H.win.loadURL(PAGE + "?guest=1" + hash);
  await until(() => H.js(`document.body.classList.contains("on") && document.getElementById("bHost").hidden`).catch(() => false), 10000, "host: wieder als Gast verbunden");
}
// Spiel-Einstellungen über die echte Leiste setzen
async function openGameSettings() {
  await big.hover();
  await T.click(".m-im-gamebtn");
  await until(() => T.js(`!document.querySelector(".m-im-side").hidden`), 2000, "Spiele-Leiste geht auf");
  if (!(await T.js(`!!document.querySelector(".m-g-cfg")`))) await T.click(".m-im-side-body .m-g-setbtn");
  await until(() => T.js(`!!document.querySelector(".m-g-cfg")`), 2000, "Spiel-Einstellungen gehen auf");
}
async function gameSetting(key, index) {
  await openGameSettings();
  await T.click(`.m-g-cfg[data-key="${key}"] button`, { index });
  await until(() => T.js(`document.querySelectorAll('.m-g-cfg[data-key="${key}"] button')[${index}]?.getAttribute("aria-pressed") === "true"`), 2000, `Einstellung ${key} ist gesetzt`);
  await T.click(".m-im-side-x");
}
async function gameSource(name) {
  await openGameSettings();
  await T.click(".m-g-src");
  await until(() => T.js(`document.querySelectorAll(".m-g-srclist .m-im-side-item").length > 1`), 4000, "Playlists der Bibliothek stehen zur Wahl");
  await T.click(".m-g-srclist .m-im-side-item", name ? { text: name } : { index: 0 });
  await until(() => T.js(`!document.querySelector(".m-g-srclist") && (document.querySelector(".m-g-src")?.textContent || "")`), 2000, "Quelle ist gewählt");
  await T.click(".m-im-side-x");
}
const firstSong = async () => {
  await T.js(`__sp.resetArtists(); __sp.setShuffleJump(0); 1`);
  await wait(500);
};
// Schwierigkeit: leicht hat drei Antworten, schwer die ähnlichsten falschen
async function quizLevel() {
  await ensurePhones("quiz-level");
  await firstSong();
  await gameSetting("gameLevel", 0);
  await openGame("quiz");
  await joinAll("quiz");
  let ps = await allPhones((s) => s.st === "ask" && s.tiles.length >= 3, 15000, "leicht: Frage");
  let b = await big.state();
  ok(ps[0].tiles.length === 3 && ps[0].tiles.includes(b.artist), "leicht: drei Antworten, die richtige dabei: " + ps[0].tiles.join(" | "));
  await close();
  await afterGame("quiz");
  await firstSong();
  await gameSetting("gameLevel", 2);
  await openGame("quiz");
  await joinAll("quiz");
  ps = await allPhones((s) => s.st === "ask" && s.tiles.length >= 3, 15000, "schwer: Frage");
  b = await big.state();
  ok(b.artist === "Blue Lake" && ps[0].tiles.length === 4 && ps[0].tiles.includes(b.artist), "schwer: vier Antworten zu Blue Lake: " + b.artist + " / " + ps[0].tiles.join(" | "));
  // ähnlich heißt hier: Namen derselben Form. In der Warteschlange stehen genau drei weitere aus zwei Wörtern.
  ok(ps[0].tiles.every((x) => x.split(" ").length === 2), "schwer: die falschen Antworten sind die ähnlichsten: " + ps[0].tiles.join(" | "));
  await close();
  await afterGame("quiz");
  await gameSetting("gameLevel", 1);
}
// Quelle und Jahrzehnt: Songs aus einer gewählten Playlist statt aus der Warteschlange, auf Wunsch nur ein Jahrzehnt
async function quizSource() {
  await ensurePhones("quiz-source");
  await firstSong();
  const yearOf = (uri) => T.js(`__sp.yearOf(${JSON.stringify(uri)})`);
  await gameSource("Quiz Mix");
  await gameSetting("gameDecade", 4);
  const calls = await T.js(`__sp.log.yearCalls`);
  await openGame("quiz");
  await joinAll("quiz");
  const seen = new Set();
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 4, 15000, `quelle: Frage ${r}`);
    const b = await big.state();
    ok(b.uri.startsWith("spotify:track:p"), "quelle: der Song kommt aus der gewählten Playlist: " + b.title);
    ok((await yearOf(b.uri)) === 2015, "quelle: nur Songs aus den 2010ern: " + (await yearOf(b.uri)));
    ok(ps[0].tiles.includes(b.artist) && ps[0].tiles.every((x) => x.startsWith("Mix Artist")), "quelle: auch die falschen Antworten kommen aus der Playlist: " + ps[0].tiles.join(" | "));
    ok(b.playing && b.vol === 0.7, "quelle: der Song ist zu hören");
    seen.add(b.uri);
    for (const ph of P) await ph.click(...tile(tileOf(ps[0], b.artist)));
    await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 6000, "quelle: Auflösung");
  }
  ok(seen.size === 2, "quelle: zwei Runden, zwei verschiedene Songs");
  await allPhones((s) => s.st === "end", 12000, "quelle: Siegerehrung");
  await noBadNotes("quelle");
  await close();
  await afterGame("quiz");
  ok((await T.js(`__sp.log.yearCalls`)) - calls === 1, "quelle: ein einziger Abruf für alle Erscheinungsjahre");
  // Jahrzehnt ohne Playlist: Songs aus der Warteschlange, aber nur die passenden
  await gameSource("");
  await gameSetting("gameDecade", 1);
  await openGame("title");
  await joinAll("title");
  await allPhones((s) => s.st === "ask" && s.tiles.length === 4, 15000, "jahrzehnt: Frage");
  let b = await big.state();
  ok(!b.uri.startsWith("spotify:track:p") && (await yearOf(b.uri)) === 1985, "jahrzehnt: Song aus der Warteschlange, aus den 80ern: " + b.title + " " + (await yearOf(b.uri)));
  await close();
  await afterGame("title");
  await gameSetting("gameDecade", 0);
  // leere Playlist: Hinweis, und das Spiel läuft mit der Warteschlange
  await gameSource("Leer");
  await openGame("quiz");
  await joinAll("quiz");
  const ps = await allPhones((s) => s.st === "ask" && s.tiles.length === 4, 15000, "leer: Frage trotz leerer Playlist");
  b = await big.state();
  ok(ps[0].tiles.includes(b.artist), "leer: es läuft mit der Warteschlange weiter");
  ok((await T.js(`__sp.log.notes.filter((n) => n.err).length`)) === 1, "leer: ein Hinweis, dass die Playlist nichts hergibt");
  await close();
  await afterGame("quiz");
  await gameSource("");
}
// Spielen ohne Handys: die Tastatur am PC ist ein Mitspieler (Ziffern antworten, Leertaste ist der Buzzer)
async function keyboardPlay() {
  const press = (code) => T.js(`__sp.press(${JSON.stringify(code)}); 1`);
  const mode = () => T.js(`document.getElementById("mirage-immersive").dataset.mode`);
  await firstSong();
  await openGame("quiz");
  await until(async () => (await big.state()).st === "join", 4000, "tastatur: Warteraum");
  ok(/Leertaste|Space/.test((await big.state()).text), "tastatur: der Warteraum sagt, wie es ohne Handy geht");
  // im Spiel wechseln die Ziffern nicht die Ansicht, und die Leertaste hält die Musik nicht an
  await press("Digit2");
  await wait(300);
  ok((await mode()) === "party" && (await big.state()).st === "join", "tastatur: die Zifferntaste lässt das Spiel offen");
  await press("Space");
  await until(async () => (await big.state()).chips === 1 && /Tastatur|Keyboard/.test((await big.state()).text), 3000, "tastatur: Leertaste meldet die Tastatur an");
  ok((await big.state()).playing, "tastatur: die Musik läuft weiter");
  await press("Enter");
  let last = "";
  for (const r of [1, 2]) {
    const b = await until(async () => {
      const s = await big.state();
      return s.st === "ask" && s.uri !== last && s.opts.length === 4 && s.opts.includes(s.artist) && s;
    }, 15000, `tastatur: Frage ${r}`);
    last = b.uri;
    ok(/1 (bis|to) 4/.test(b.text), "tastatur: die Frage nennt die Tasten: " + b.text);
    await press("Digit" + (b.opts.indexOf(b.artist) + 1));
    const rev = await until(async () => {
      const s = await big.state();
      return s.st === "rev" && s;
    }, 3000, "tastatur: die Antwort per Taste löst sofort auf");
    ok(rev.right === b.artist && rev.playing, "tastatur: richtig aufgelöst, Musik läuft");
  }
  const end = await until(async () => {
    const s = await big.state();
    return s.st === "end" && s;
  }, 12000, "tastatur: Siegerehrung");
  const pts = Number((/(?:Tastatur|Keyboard) (\d+)/.exec(end.text) || [])[1] || 0);
  ok(pts >= 200, "tastatur: zwei richtige Antworten zählen: " + end.text);
  await close();
  await afterGame("quiz");
  // Leertaste als Buzzer
  await openGame("fast");
  await until(async () => (await big.state()).st === "join", 4000, "tastatur: Warteraum Schnellster Finger");
  await press("Space");
  await until(async () => (await big.state()).chips === 1, 3000, "tastatur: angemeldet");
  await press("Enter");
  await until(async () => (await big.state()).st === "go", 14000, "tastatur: Signal");
  await press("Space");
  const res = await until(async () => {
    const s = await big.state();
    return s.st === "res" && s;
  }, 7000, "tastatur: Ergebnis");
  ok(/(Tastatur|Keyboard) \d+ ms/.test(res.text), "tastatur: die Leertaste zählt als Buzzer: " + res.text);
  await close();
}
// Ergebnis-Karte: nach dem Spiel entsteht auf Knopfdruck ein Bild mit der Rangliste
async function resultCard() {
  await ensurePhones("result-card");
  const file = path.join(OUT, "mirage-game.png");
  fs.rmSync(file, { force: true });
  await openGame("never");
  await joinAll("never");
  for (const r of [1, 2]) {
    await allPhones((s) => s.st === "ask" && s.round === `${r}/2`, 8000, `karte: Frage ${r}`);
    await P[0].click(...tile(0));
    await P[1].click(...tile(r === 1 ? 0 : 1));
    await P[2].click(...tile(1));
  }
  await until(async () => (await big.state()).st === "end", 8000, "karte: Siegerehrung");
  // mitschreiben, was auf die Karte gezeichnet wird
  await T.js(`(() => {
    const real = CanvasRenderingContext2D.prototype.fillText;
    window.__drawn = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      if (this.canvas.width === 1080 && this.canvas.height === 1350) window.__drawn.push(String(text));
      return real.call(this, text, ...rest);
    };
    window.__undraw = () => (CanvasRenderingContext2D.prototype.fillText = real);
  })(); 1`);
  await big.hover();
  await T.click(".m-g-card");
  await until(() => fs.existsSync(file) && fs.statSync(file).size > 20000, 8000, "karte: das Bild wird gespeichert");
  const png = fs.readFileSync(file);
  ok(png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1350, "karte: Hochformat 1080 × 1350");
  const drawn = await T.js(`(() => { window.__undraw(); return window.__drawn; })()`);
  const at = (name) => drawn.indexOf(name);
  ok(at("Alpha") >= 0 && at("Alpha") < at("Beta") && at("Beta") < at("Gamma"), "karte: alle drei in der Reihenfolge der Rangliste: " + drawn.join(" | "));
  ok(drawn[at("Alpha") + 1] === "2" && drawn[at("Beta") + 1] === "1" && drawn[at("Gamma") + 1] === "0", "karte: mit ihren Punkten: " + drawn.join(" | "));
  // ohne Mirages Schrift (CI) bricht die Ersatzschrift den Titel um: darum über alle gezeichneten Texte hinweg suchen
  const all = drawn.join(" ").replace(/\s+/g, " ");
  ok(all.includes("Ich hab noch nie") || all.includes("Never have I ever"), "karte: nennt das Spiel: " + drawn.join(" | "));
  await wait(600);
  ok((await big.state()).st === "end", "karte: die Siegerehrung bleibt stehen");
  await close();
}

/* ---- Zwei Ausschnitte je Runde: Älter oder jünger? · Song-Duell */
// wartet, bis ein anderer Song als „not“ hörbar läuft (stumm gesprungen, an der richtigen Stelle wieder laut)
const audibleSong = (not, ms, what) => until(async () => {
  const s = await big.state();
  return s.uri !== not && s.playing && s.vol === 0.7 && s;
}, ms, what);
const fromHook = async (k, uri) => {
  const heard = await T.js(`__sp.log.audible[${JSON.stringify(uri)}]`);
  ok(heard && heard.min > 15000, `${k}: vom Songanfang darf nichts zu hören sein (${uri.slice(-4)} hörbar ab ${heard?.min} ms)`);
};
async function olderGame() {
  await firstSong();
  await T.js(`__sp.log.audible = {}; 1`);
  await openGame("older");
  await joinAll("older");
  let last = "";
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === "older" && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 2, 20000, `älter: Frage ${r} auf allen Handys`);
    const a = await audibleSong(last, 5000, "älter: der erste Ausschnitt ist zu hören");
    const b0 = await big.state();
    ok(b0.lock && b0.opts.join() === ps[0].tiles.join(), "älter: großes Bild und Handys zeigen dieselben zwei Songs, Wiedergabe gesperrt");
    ok(ps[0].tiles[0].startsWith(a.artist + " – "), `älter: die erste Kachel ist der Song, der zuerst läuft: ${ps[0].tiles[0]} / ${a.artist}`);
    const b = await audibleSong(a.uri, 12000, "älter: der zweite Ausschnitt ist zu hören");
    ok(ps[0].tiles[1].startsWith(b.artist + " – "), `älter: die zweite Kachel ist der zweite Song: ${ps[0].tiles[1]} / ${b.artist}`);
    last = b.uri;
    const ya = await T.js(`__sp.yearOf(${JSON.stringify(a.uri)})`), yb = await T.js(`__sp.yearOf(${JSON.stringify(b.uri)})`);
    ok(ya && yb && ya !== yb, `älter: zwei verschiedene Jahre (${ya}, ${yb})`);
    const right = ya < yb ? 0 : 1;
    await P[0].click(...tile(right));
    await P[1].click(...tile(1 - right));
    await P[2].click(...tile(r === 1 ? right : 1 - right));
    // die Runde endet erst, wenn auch der zweite Ausschnitt gelaufen ist
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 12000, `älter: Auflösung ${r}`);
    ok(rev[0].right === right, `älter: richtig ist der ältere Song (${ya} gegen ${yb})`);
    ok(rev[0].tiles[0].endsWith(" · " + ya) && rev[0].tiles[1].endsWith(" · " + yb), "älter: die Auflösung nennt beide Jahre: " + rev[0].tiles.join(" | "));
    ok(/hit/.test(rev[0].verdict) && /miss/.test(rev[1].verdict), `älter: Rückmeldungen passen (${rev[0].verdict}, ${rev[1].verdict})`);
    await fromHook("älter", a.uri);
    await fromHook("älter", b.uri);
    await until(async () => (await big.state()).playing, 1500, "älter: Musik läuft bei der Auflösung");
  }
  await allPhones((s) => s.st === "end", 12000, "älter: Siegerehrung");
  ok(/Alpha/.test(gold(await big.state())), "älter: Alpha gewinnt");
  await noBadNotes("older");
  await close();
}
async function duelGame() {
  const press = (code) => T.js(`__sp.press(${JSON.stringify(code)}); 1`);
  await firstSong();
  await T.js(`__sp.log.audible = {}; 1`);
  await openGame("duel");
  await until(async () => (await big.state()).st === "join", 4000, "duell: Warteraum");
  if (!hash) await connectPhones();
  await until(async () => (await Promise.all(P.map(phoneState))).every((s) => !s.hidden && s.k === "duel" && s.st === "join"), 12000, "duell: Handys zeigen den Warteraum");
  for (const ph of P) await ph.click("#game button.go");
  // die Tastatur stimmt als vierte mit
  await press("Space");
  await until(async () => (await big.state()).chips === 4, 6000, "duell: drei Handys und die Tastatur im Warteraum");
  await big.hover();
  await T.click(".m-g-go");
  let champ = "";
  for (const r of [1, 2]) {
    const ps = await allPhones((s) => s.k === "duel" && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 2, 20000, `duell: Duell ${r} auf allen Handys`);
    if (r === 2) ok(ps[0].tiles[0] === champ, `duell: der Sieger tritt wieder an: ${ps[0].tiles[0]} / ${champ}`);
    const a = await audibleSong("", 5000, "duell: erster Ausschnitt");
    const b = await audibleSong(a.uri, 12000, "duell: zweiter Ausschnitt");
    // Runde 1: B gewinnt 3:1, Runde 2: alle für den Titelverteidiger
    await P[0].click(...tile(0));
    await P[1].click(...tile(r === 1 ? 1 : 0));
    await P[2].click(...tile(r === 1 ? 1 : 0));
    await press(r === 1 ? "Digit2" : "Digit1");
    const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 12000, `duell: Ergebnis ${r}`);
    ok(rev[0].right === (r === 1 ? 1 : 0), `duell: die Mehrheit entscheidet (${rev[0].right})`);
    champ = rev[0].tiles[rev[0].right];
    ok((await big.state()).right === champ, "duell: das große Bild zeigt denselben Sieger");
    await fromHook("duell", a.uri);
    await fromHook("duell", b.uri);
  }
  const fin = await allPhones((s) => s.st === "champ", 12000, "duell: der Sieger des Abends");
  ok(fin.every((s) => s.h2 === champ), `duell: alle Handys zeigen den Sieger ${champ}: ${fin[0].h2}`);
  ok((await big.state()).text.includes(champ), "duell: das große Bild zeigt den Sieger");
  const end = await allPhones((s) => s.st === "end", 12000, "duell: Siegerehrung");
  // wer mit der Mehrheit stimmt, bekommt 50: Beta, Gamma und die Tastatur zweimal, Alpha einmal
  ok(/\b100 (Punkte|points)/.test(end[1].text) && /\b50 (Punkte|points)/.test(end[0].text), `duell: Punkte für die Mehrheit: ${end[0].text} / ${end[1].text}`);
  await noBadNotes("duel");
  await close();
}

/* ---- Cover-Rätsel */
// Spotifys Bildserver ist im Test gesperrt: jede Cover-Adresse bekommt ein gezeichnetes Bild
const fakeCovers = (on) => T.js(on ? `(() => {
  if (window.__coverOff) return 1;
  const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src"), made = new Map();
  Object.defineProperty(HTMLImageElement.prototype, "src", { configurable: true, get() { return d.get.call(this); }, set(v) {
    if (/^https:[/][/]i[.]scdn[.]co[/]/.test(String(v))) {
      if (!made.has(v)) {
        const c = document.createElement("canvas"), x = c.getContext("2d");
        c.width = c.height = 64;
        x.fillStyle = "#" + String(v).slice(-6);
        x.fillRect(0, 0, 64, 64);
        x.fillStyle = "#fff";
        x.fillRect(8, 8, 20, 48);
        made.set(v, c.toDataURL());
      }
      v = made.get(v);
    }
    d.set.call(this, v);
  } });
  window.__coverOff = () => { Object.defineProperty(HTMLImageElement.prototype, "src", d); delete window.__coverOff; };
  return 1;
})()` : `window.__coverOff?.(); 1`);
async function coverGame() {
  await firstSong();
  await fakeCovers(true);
  await T.js(`__sp.log.audible = {}; 1`);
  try {
    await openGame("cover");
    await joinAll("cover");
    for (const r of [1, 2]) {
      const ps = await allPhones((s) => s.k === "cover" && s.st === "ask" && s.round === `${r}/2` && s.tiles.length === 4, 20000, `cover: Frage ${r} auf allen Handys`);
      const b = await until(async () => {
        const s = await big.state();
        return !s.playing && s.vol === 0 && s;
      }, 3000, "cover: beim Raten ist die Musik aus und stumm");
      const want = r === 1 ? cleanTitle(b.title) : b.artist;
      ok(ps[0].tiles.includes(want), `cover: die richtige Antwort „${want}“ steht zur Auswahl: ${ps[0].tiles.join(" | ")}`);
      ok(b.lock && b.opts.join() === ps[0].tiles.join(), "cover: großes Bild und Handys zeigen dieselben Antworten");
      const look = () => T.js(`(() => {
        const im = document.getElementById("mirage-immersive"), c = im.querySelector(".m-g-pix");
        return { n: Number(c?.dataset.n || 0), cov: !!im.querySelector(".m-g-cov"), hid: im.classList.contains("is-cover") && getComputedStyle(im.querySelector(".m-im-cover-wrap")).visibility === "hidden" };
      })()`);
      const first = await until(async () => {
        const l = await look();
        return l.n && l;
      }, 3000, "cover: das verpixelte Cover ist zu sehen");
      ok(first.n <= 6 && !first.cov && first.hid, `cover: am Anfang grob verpixelt, kein scharfes Cover, das echte Cover verdeckt: ${JSON.stringify(first)}`);
      // nichts auf den Handys verrät das Bild oder den Song
      const leak = await P[0].js(`JSON.stringify({ g: cur.g, t: cur.t, a: cur.a, img: cur.img })`), sent = JSON.parse(leak);
      ok(!/scdn|data:image/.test(leak) && sent.t === "?" && !sent.a && !sent.img, "cover: die Handys bekommen weder Cover noch Titel: " + leak.slice(0, 200));
      const right = tileOf(ps[0], want);
      await P[0].click(...tile(right));
      await P[1].click(...tile((right + 1) % 4));
      // später richtig: weniger Punkte, und das Bild ist inzwischen schärfer
      await wait(4000);
      // die nächste Stufe setzt erst das nächste Zeichnen des großen Bilds: auf einem langsamen Rechner einen Moment später
      await until(async () => (await look()).n > first.n, 1500, "cover: das Bild wird mit der Zeit schärfer");
      await P[2].click(...tile(right));
      const rev = await allPhones((s) => s.st === "rev" && s.round === `${r}/2`, 6000, `cover: Auflösung ${r}`);
      const plus = (s) => Number((/\+(\d+)/.exec(s.text) || [])[1] || 0);
      ok(/hit/.test(rev[0].verdict) && /miss/.test(rev[1].verdict) && /hit/.test(rev[2].verdict), "cover: Rückmeldungen passen");
      ok(plus(rev[0]) > plus(rev[2]) + 40, `cover: wer früher richtig liegt, bekommt mehr (${plus(rev[0])} gegen ${plus(rev[2])})`);
      ok(rev[0].h2.includes(b.artist), "cover: die Auflösung nennt den Song: " + rev[0].h2);
      // erst das Cover prüfen: die Auflösung dauert nur wenige Sekunden, das Warten auf die Musik kann sie unter Last aufbrauchen
      await until(async () => (await look()).cov, 2000, "cover: die Auflösung zeigt das scharfe Cover");
      await until(async () => {
        const s = await big.state();
        return s.playing && s.vol === 0.7;
      }, 2000, "cover: bei der Auflösung kommt die Musik");
      await fromHook("cover", b.uri);
    }
    await allPhones((s) => s.st === "end", 12000, "cover: Siegerehrung");
    ok(/Alpha/.test(gold(await big.state())), "cover: Alpha gewinnt");
    await noBadNotes("cover");
    await close();
  } finally {
    await fakeCovers(false);
  }
}

/* ---- Teams: reihum verteilt, Stand je Team (Schnitt je Mitglied), wer spät kommt, landet im kleineren Team */
const gameOn = async (ph) => JSON.parse(await ph.js(`JSON.stringify(cur?.g || null)`));
function teamsFit(g, what) {
  ok(Array.isArray(g.tm) && g.tms, `${what}: die Handys bekommen den Teamstand`);
  for (const x of g.tm) {
    const m = Object.entries(g.tms).filter(([, k]) => k === x.i).map(([id]) => g.sc[id] || 0);
    ok(x.k === m.length && x.p === Math.round(m.reduce((a, b) => a + b, 0) / (m.length || 1)), `${what}: Team ${x.n} hat den Schnitt seiner Mitglieder: ${JSON.stringify(x)} / ${m.join(",")}`);
  }
}
async function teamsGame() {
  const press = (code) => T.js(`__sp.press(${JSON.stringify(code)}); 1`);
  await firstSong();
  await gameSetting("gameTeams", 1);
  await openGame("quiz");
  await joinAll("quiz");
  const ps = await allPhones((s) => s.st === "ask" && s.round === "1/2" && s.tiles.length === 4, 15000, "teams: Frage 1");
  let g = await gameOn(P[0]);
  const sizes = [0, 1].map((k) => Object.values(g.tms).filter((x) => x === k).length).sort();
  ok(g.tm.length === 2 && sizes.join() === "1,2", "teams: drei Gäste, zwei Teams mit 2 und 1: " + JSON.stringify(g.tms));
  for (const ph of P) {
    const mine = await ph.js(`document.querySelector("#game .gteamb")?.textContent || ""`), id = await ph.js(`me`);
    ok(mine && mine === g.tm.find((x) => x.i === g.tms[id]).n, `teams: ${ph.name} sieht sein Team (${mine})`);
  }
  ok((await T.js(`document.querySelectorAll(".m-g-teams .m-g-tm").length`)) === 2, "teams: das große Bild zeigt beide Teams");
  // die Tastatur steigt mit ihrer ersten Antwort ein und kommt ins kleinere Team
  const small = [0, 1].find((k) => Object.values(g.tms).filter((x) => x === k).length === 1);
  const b = await big.state(), right = tileOf(ps[0], b.artist);
  await press("Digit" + (right + 1));
  g = await until(async () => {
    const x = await gameOn(P[0]);
    return x && x.tms && "tur-pc" in x.tms && x;
  }, 4000, "teams: die Tastatur ist im Spiel");
  ok(g.tms["tur-pc"] === small, `teams: spät dazugekommen, ins kleinere Team (${g.tms["tur-pc"]}, erwartet ${small})`);
  await P[0].click(...tile(right));
  await P[1].click(...tile((right + 1) % 4));
  await P[2].click(...tile(right));
  await allPhones((s) => s.st === "rev" && s.round === "1/2", 6000, "teams: Auflösung 1");
  teamsFit(await gameOn(P[0]), "teams: Runde 1");
  ok((await P[0].js(`document.querySelectorAll("#game .gteams .grow").length`)) === 2, "teams: das Handy zeigt den Teamstand bei der Auflösung");
  const ps2 = await allPhones((s) => s.st === "ask" && s.round === "2/2" && s.tiles.length === 4, 15000, "teams: Frage 2");
  const b2 = await big.state(), r2 = tileOf(ps2[0], b2.artist);
  await press("Digit" + (r2 + 1));
  for (const ph of P) await ph.click(...tile(r2));
  await allPhones((s) => s.st === "end", 14000, "teams: Siegerehrung");
  const end = await gameOn(P[0]);
  teamsFit(end, "teams: Ende");
  const want = end.tm[0].p > end.tm[1].p ? `Team ${end.tm[0].n}` : "Unentschieden";
  ok((await big.state()).text.includes(want), `teams: das große Bild nennt das Siegerteam (${want}): ${(await big.state()).text}`);
  await noBadNotes("teams");
  await close();
  await afterGame("quiz");
  await gameSetting("gameTeams", 0);
}

/* ---- Turnier: drei Spiele hintereinander, gestartet und gesteuert vom Handy der Spielleitung */
async function hostLink() {
  await big.hover();
  await T.click(".m-im-gamebtn");
  await until(() => T.js(`!document.querySelector(".m-im-side").hidden`), 2000, "Spiele-Leiste geht auf");
  await T.click(".m-im-side-body .m-g-hostbtn");
  await until(() => T.js(`!!document.querySelector(".m-g-hostqr img")?.naturalWidth`), 6000, "QR-Code der Spielleitung");
  await T.js(fs.readFileSync(path.join(LIVE, "qr.js"), "utf8") + ";1");
  const url = await T.js(`(async () => {
    const im = document.querySelector(".m-g-hostqr img"), c = document.createElement("canvas");
    c.width = c.height = 760;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 760, 760);
    x.drawImage(im, 20, 20, 720, 720);
    return jsQR(x.getImageData(0, 0, 760, 760).data, 760, 760)?.data || "";
  })()`);
  await T.click(".m-im-side-x");
  return url.slice(url.indexOf("#"));
}
async function tourGame() {
  const press = (code) => T.js(`__sp.press(${JSON.stringify(code)}); 1`);
  const H = P[2], two = [P[0], P[1]];
  const both = (fn, ms, what) => until(async () => {
    const s = await Promise.all(two.map(phoneState));
    return s.every(fn) && s;
  }, ms, what);
  await firstSong();
  // Spiele fürs Turnier: in dieser Reihenfolge angetippt
  await openGameSettings();
  for (const k of ["quiz", "taps", "fast"]) await T.click(`.m-g-tourpick button[data-game="${k}"]`);
  ok((await T.js(`document.querySelectorAll('.m-g-tourpick button[aria-pressed="true"]').length`)) === 3, "turnier: drei Spiele gewählt");
  await T.click(".m-im-side-x");
  // Gäste verbinden (über ein normales Spiel mit Warteraum), dann das Handy der Spielleitung
  if (!hash) {
    await openGame("quiz");
    await until(async () => (await big.state()).st === "join", 4000, "turnier: Warteraum zum Verbinden");
    await connectPhones();
    await close();
    await afterGame("quiz");
  }
  const hostHash = await hostLink();
  ok(hostHash.startsWith(hash + "&h="), "turnier: Link der Spielleitung");
  await H.win.loadURL(PAGE + "?host=1" + hostHash);
  await until(() => H.js(`document.body.classList.contains("on") && !document.getElementById("bHost").hidden`).catch(() => false), 10000, "turnier: Handy der Spielleitung ist verbunden");
  try {
    await H.click("#bHost");
    await H.click('#hBody .hgames button[data-k="tour"]');
    await until(async () => (await big.state()).k === "tour" && (await big.state()).st === "join", 5000, "turnier: Warteraum auf dem großen Bild");
    const lobby = (await big.state()).text;
    ok(/Wer singt hier\?.*Tipp-Rennen.*Schnellster Finger/.test(lobby), "turnier: der Warteraum nennt die drei Spiele in Reihenfolge: " + lobby);
    for (const ph of two) {
      await until(async () => {
        const s = await phoneState(ph);
        return !s.hidden && s.k === "tour" && s.st === "join";
      }, 8000, "turnier: Warteraum auf den Handys");
      await ph.click("#game button.go");
    }
    await press("Space");
    await until(async () => (await big.state()).chips === 3, 6000, "turnier: zwei Handys und die Tastatur");
    if (PHONE_LANG) ok((await H.js(`LANG`)) === PHONE_LANG.slice(0, 2), "turnier: die Handys laufen in der Sprache aus E2E_LANG");
    // Start drücken, während ein Gast dazukommt: die Liste der Spielleitung ändert sich zwischen Drücken und Loslassen.
    // Früher saß die Leiste der Spielleitung mittig: eine Zeile mehr schob den Knopf weg, und er wurde neu gebaut.
    // Der Tipp ging verloren, das Turnier blieb im Warteraum (auf Englisch öfter, die Texte sind dort kürzer).
    const at = await H.js(`(() => {
      const b = document.querySelector("#hBody .hacts button.go");
      b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    H.wc.sendInputEvent({ type: "mouseMove", ...at });
    await wait(15);
    H.wc.sendInputEvent({ type: "mouseDown", ...at, button: "left", clickCount: 1 });
    await wait(15);
    await H.js(`cur.g = { ...cur.g, pl: [...(cur.g.pl || []), { i: "zz9999", n: "Neu", c: 1 }] }; drawHost(); 1`);
    await wait(15);
    ok(await H.js(`!!document.elementFromPoint(${at.x}, ${at.y})?.closest("#hBody .hacts button.go")`), "turnier: der Start-Knopf bleibt unter dem Finger, auch wenn die Gästeliste wächst");
    H.wc.sendInputEvent({ type: "mouseUp", ...at, button: "left", clickCount: 1 });
    // Spiel 1, Quiz: ohne neuen Warteraum gleich die Frage; die Spielleitung überspringt Runde 1
    await both((s) => s.k === "quiz" && s.st === "ask" && s.round === "1/2" && s.tiles.length === 4, 25000, "turnier: Spiel 1 beginnt ohne Warteraum");
    await until(() => H.js(`!!document.querySelector("#hBody .hacts button:not(.go):not(.end)")`), 4000, "turnier: die Spielleitung kann überspringen");
    await H.click("#hBody .hacts button", { index: 0 });
    const ps = await both((s) => s.st === "ask" && s.round === "2/2" && s.tiles.length === 4, 12000, "turnier: Runde übersprungen");
    const b = await big.state(), right = tileOf(ps[0], b.artist);
    await P[0].click(...tile(right));
    await P[1].click(...tile((right + 1) % 4));
    await press("Digit" + (((right + 1) % 4) + 1));
    const e1 = await both((s) => s.k === "quiz" && s.st === "end", 10000, "turnier: Zwischenstand nach Spiel 1");
    ok(/nach Spiel 1 von 3/.test((await big.state()).text) && /Tipp-Rennen/.test((await big.state()).text), "turnier: großes Bild zeigt Zwischenstand und nächstes Spiel: " + (await big.state()).text);
    ok(/(nach Spiel|after game) 1 (von|of) 3/i.test(e1[0].text) && /Alpha\s*10\b/.test(e1[0].text), "turnier: Handy zeigt den Zwischenstand, Alpha hat 10: " + e1[0].text);
    ok(!(await T.js(`!!document.querySelector(".m-g-card")`)), "turnier: das Ergebnisbild gibt es erst am Schluss");
    // Spiel 2, Tipp-Rennen: dieselben Gäste, Beta tippt am meisten
    await both((s) => s.k === "taps" && s.st === "go", 14000, "turnier: Spiel 2 beginnt von selbst");
    for (let i = 0; i < 9; i++) await P[1].click(".gring");
    for (let i = 0; i < 3; i++) await P[0].click(".gring");
    await both((s) => s.k === "taps" && s.st === "end", 20000, "turnier: Zwischenstand nach Spiel 2");
    // Spiel 3, Schnellster Finger: Alpha zweimal vorn
    for (const r of ["1/2", "2/2"]) {
      await both((s) => s.k === "fast" && s.st === "go" && s.round === r, 26000, "turnier: Signal " + r);
      await P[0].click("#game button.hot");
      await both((s) => s.k === "fast" && s.st === "res" && s.round === r, 7000, "turnier: Ergebnis " + r);
    }
    // Schluss: Platzierungspunkte über alle drei Spiele (Alpha 10 + 7 + 10, Beta 0 + 10 + 0)
    const fin = await until(async () => {
      const s = await big.state();
      return s.k === "tour" && s.st === "end" && s;
    }, 20000, "turnier: Siegerehrung über alle Spiele");
    ok(fin.medals[0].some((r) => /^Alpha\s*27\b/.test(r)) && /Beta\s*10\b/.test(fin.text), "turnier: Gesamtwertung stimmt: " + fin.text + " " + JSON.stringify(fin.medals));
    ok(await T.js(`!!document.querySelector(".m-g-card")`), "turnier: am Schluss gibt es das Ergebnisbild");
    // das Ergebnisbild hält die Siegerehrung länger fest; Beenden muss trotzdem sofort wirken
    await big.hover();
    await T.click(".m-g-card");
    // Beenden, während das Handy der Spielleitung noch den Stand des letzten Spiels zeigt und genau jetzt der der
    // Siegerehrung eintrifft: früher wurde der Knopf dabei neu gebaut und der Tipp ging verloren
    const endAt = await H.js(`(() => {
      const b = document.querySelector("#hBody .hacts button.end");
      b.scrollIntoView({ block: "center" });
      window.__endBtn = b;
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    H.wc.sendInputEvent({ type: "mouseMove", ...endAt });
    await wait(15);
    H.wc.sendInputEvent({ type: "mouseDown", ...endAt, button: "left", clickCount: 1 });
    await wait(15);
    await H.js(`const real = cur.g; cur.g = { ...real, k: "fast", st: "res", r: 2, of: 2 }; drawHost(); cur.g = real; drawHost(); 1`);
    ok(await H.js(`document.elementFromPoint(${endAt.x}, ${endAt.y}) === window.__endBtn`), "turnier: „Beenden“ bleibt derselbe Knopf am selben Platz, auch wenn sich der Stand ändert");
    H.wc.sendInputEvent({ type: "mouseUp", ...endAt, button: "left", clickCount: 1 });
    await until(async () => !(await big.state()).open, 2000, "turnier: Ende vom Handy schließt die Siegerehrung sofort");
  } finally {
    // aufräumen, ohne einen Fehler von oben zu verdecken
    await T.js(`document.querySelector(".m-g-x")?.click(); 1`).catch(() => {});
    await H.win.loadURL(PAGE + "?guest=1" + hash).catch(() => {});
    await until(() => H.js(`document.body.classList.contains("on") && document.getElementById("bHost").hidden`).catch(() => false), 10000, "turnier: wieder als Gast verbunden").catch(() => {});
    await gameReset().catch(() => {});
  }
}
/* ---- Musik-Bingo: zu wenige Songs → gar nicht erst anfangen; sonst Karte, falsche Meldung, echte Reihe gewinnt */
// eine Playlist mit 26 Songs (die Warteschlange des Nachbaus hat nur 12): die Songs des Nachbaus, damit sie auch spielen
const bingoList = (on) => T.js(on ? `(() => {
  const api = Spicetify.Platform.PlaylistAPI;
  window.__plOrig = api.getContents;
  const items = Array.from({ length: 26 }, (_, i) => ({ uri: "spotify:track:t" + String(i).padStart(21, "0"), name: "Bingo Song " + i, isPlayable: true, artists: [{ name: "Bingo Artist " + i }], album: { images: [] } }));
  api.getContents = async (uri) => (uri === "spotify:playlist:quizmix" ? { items, totalLength: items.length } : window.__plOrig(uri));
  return 1;
})()` : `(() => { if (window.__plOrig) Spicetify.Platform.PlaylistAPI.getContents = window.__plOrig; return 1; })()`);
async function bingoGame() {
  await firstSong();
  await openGame("bingo");
  await until(() => T.js(`__sp.log.notes.some((n) => n.err && /24/.test(n.msg))`), 4000, "bingo: Hinweis, dass 24 Songs nötig sind");
  await until(async () => !(await big.state()).open, 3000, "bingo: mit 12 Songs in der Warteschlange startet es nicht");
  await T.js(`__sp.log.notes.length = 0; 1`);
  await bingoList(true);
  try {
    await gameSource("Quiz Mix");
    await openGame("bingo");
    await joinAll("bingo");
    await allPhones((s) => s.k === "bingo" && s.st === "go", 8000, "bingo: läuft auf allen Handys");
    const cells = await P[0].js(`[...document.querySelectorAll("#game .bcell")].map((b) => b.textContent)`);
    ok(cells.length === 16 && new Set(cells).size === 16, "bingo: 4×4-Karte mit 16 verschiedenen Songs: " + cells.join(" | "));
    ok((await P[1].js(`[...document.querySelectorAll("#game .bcell")].map((b) => b.textContent).join()`)) !== cells.join(), "bingo: jedes Handy hat seine eigene Karte");
    // ein Gast meldet Bingo, ohne eine Reihe zu haben: zählt nicht
    await P[1].js(`gSure({ a: "bingo", v: 0 }); 1`);
    await wait(1500);
    ok((await big.state()).st === "go", "bingo: eine falsche Meldung gewinnt nicht");
    // Alpha markiert die erste Reihe sofort: das Handy prüft selbst und meldet noch nichts
    for (let i = 0; i < 4; i++) await P[0].click("#game .bcell", { index: i });
    await P[0].click("#game .gbclaim");
    ok(/Noch nicht gelaufen|Not played yet/.test(await P[0].js(`document.querySelector("#game .gbmsg").textContent`)), "bingo: das Handy sagt, was noch nicht gelaufen ist");
    // weiter, bis die vier Songs der Reihe gelaufen sind (Überspringen in der Leiste)
    const row = cells.slice(0, 4);
    await big.hover();
    await T.click(".m-im-gamebtn");
    for (let n = 0; n < 26; n++) {
      const g = await gameOn(P[0]), played = (g.bp || []).map((i) => g.deck[i]);
      const now = await big.state(), last = played[played.length - 1];
      if (last) ok(now.uri === "spotify:track:t" + last.split(" ").pop().padStart(21, "0"), `bingo: der Song „${last}“ läuft wirklich (${now.uri})`);
      if (row.every((x) => played.includes(x))) break;
      // die Spielkarte liegt bei 1280 px über dem unteren Teil der Leiste: der Knopf wird direkt ausgelöst
      await T.js(`[...document.querySelectorAll(".m-im-side-item")].find((e) => e.textContent.includes("Runde überspringen")).click(); 1`);
      await until(async () => ((await gameOn(P[0])).bp || []).length > played.length, 4000, "bingo: nächster Song");
      await wait(500);
    }
    await T.click(".m-im-side-x");
    await P[0].click("#game .gbclaim");
    const res = await allPhones((s) => s.st === "res", 6000, "bingo: Alpha hat Bingo");
    ok(res[1].h2 === "Alpha", "bingo: alle sehen den Gewinner: " + res[1].text);
    ok(/BINGO! Alpha/.test((await big.state()).text), "bingo: das große Bild zeigt den Gewinner");
    await allPhones((s) => s.st === "end", 10000, "bingo: Siegerehrung");
    await noBadNotes("bingo");
    await close();
    await afterGame("bingo");
    await gameSource("");
  } finally {
    await bingoList(false);
  }
}
/* ---- Karaoke: das falsche Mikro spielt eine Stimme, die der Fall passend zur Stelle erzeugt */
// 16-Bit-Mono-WAV aus fn(t in s)
function writeWav(file, sr, secs, fn) {
  const n = Math.round(sr * secs), b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(fn(i / sr) * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}
// Stimme zur Stelle: je Zeile ab ihrem Anfang alle 400 ms ein Ton (Grundton + Obertöne) in der stärksten Tonklasse
// der Analyse, dazu leises Rauschen. open: PC-Zeit, zu der das Mikro die Datei zu lesen beginnt.
function karaokeVoice(kp, at, open) {
  const notes = [];
  for (const [a, b] of kp.ln) {
    for (let s = a; s < Math.min(b - 300, a + 2400); s += 400) {
      const bin = Math.floor((s + 50 - kp.c0) / kp.cs), pc = parseInt(kp.ch[bin * 3], 16);
      notes.push({ from: (at + s - open) / 1000, f: 261.63 * Math.pow(2, (Number.isFinite(pc) ? pc : 0) / 12) });
    }
  }
  let seed = 3;
  const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296 - 0.5) * 0.006;
  return (t) => {
    let v = noise();
    for (const nt of notes) {
      const x = t - nt.from;
      if (x < 0 || x > 0.34) continue;
      const env = Math.min(1, x / 0.02) * Math.min(1, (0.34 - x) / 0.04), ph = 2 * Math.PI * nt.f * x;
      v += 0.3 * env * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)) / 1.8;
    }
    return v;
  };
}
async function karaokeGame() {
  // was die Handys schicken: es dürfen nur Zahlen sein
  await T.js(`window.__kar = []; addEventListener("mirage:game", (e) => e.detail.a === "ksc" && __kar.push(e.detail)); 1`);
  // die Wertung der Töne braucht Spotifys Analyse: auf einen Song mit Analyse und Liedtext gehen. Welcher Song nach den
  // Spielen davor läuft, hängt von deren Ablauf ab (fake-spotify: jeder 5. ohne Analyse, jeder 7. ohne Liedtext)
  for (let n = 0; n < 8; n++) {
    const i = await T.js(`__sp.now().i`);
    if (i % 5 !== 2 && i % 7 !== 3) break;
    await T.js(`Spicetify.Player.next(); 1`);
    await wait(700);
  }
  await openGame("karaoke");
  await joinAll("karaoke");
  // auch das Spiel selbst wechselt beim Start den Song, wenn die Stelle nicht passt: landet es auf einem Song ohne
  // Analyse, weiterspringen – das Spiel nimmt dann dieselbe Runde mit dem neuen Song (karTick → karRound(true))
  for (let n = 0; n < 6; n++) {
    await wait(900);
    const i = await T.js(`__sp.now().i`);
    if (i % 5 !== 2 && i % 7 !== 3) break;
    await T.js(`Spicetify.Player.next(); 1`);
  }
  const who = () => Promise.all(P.map((ph) => ph.js(`(() => { const g = cur?.g; return g ? { st: g.st, r: g.r, kp: !!g.kp, mine: g.si === me } : null; })()`)));
  const s1 = await until(async () => {
    const w = await who();
    return w.every((x) => x?.st === "ready" && x.r === 1 && x.kp) && w;
  }, 25000, "karaoke: Stelle gefunden, alle Handys bereit");
  const si = s1.findIndex((x) => x.mine), S = P[si];
  ok(si >= 0 && s1.filter((x) => x.mine).length === 1, "karaoke: genau ein Handy ist dran");
  ok(await S.js(`!!document.querySelector("#game .gkmic")`), "karaoke: wer dran ist, bekommt den Knopf fürs Mikro");
  ok(await P[(si + 1) % 3].js(`!document.querySelector("#game .gkmic")`), "karaoke: die anderen nicht");
  ok((await phoneState(S)).lock, "karaoke: der Hinweis, dass die Aufnahme auf dem Handy bleibt, steht da (mit Schloss-Symbol)");
  ok(!(await phoneState(S)).emoji, "karaoke: keine Emojis am Handy");
  const b0 = await big.state();
  ok(b0.lock && b0.playing && b0.vol === 0.7, `karaoke: Musik läuft normal und ist gesperrt (${JSON.stringify({ lock: b0.lock, playing: b0.playing, vol: b0.vol })})`);
  // die Datei passend zur Stelle, ab dem Klick gerechnet (PC-Uhr wie das Handy sie kennt)
  // die Stelle (Einsätze, Tonhöhen) kommt mit dem „ready“-Stand; unter Last (CI) einen Moment später – erst danach
  // lesen, sonst singt die Testdatei nach einem halbfertigen Stand
  await until(() => S.js(`!!(kPart?.d?.ch?.length && kPart.d.on?.length >= 3)`), 8000, "karaoke: das Handy hat Einsätze und Tonhöhen der Stelle");
  const info = await S.js(`({ at: cur.g.at, kp: kPart.d, pc: Date.now() - skew })`);
  ok(info.at - info.pc > 4000 && info.at - info.pc < 13000, `karaoke: Vorlauf vor der Stelle reicht fürs Mikro und den Grundpegel (${info.at - info.pc} ms)`);
  console.log(`    karaoke: Song ${await T.js(`__sp.now().i`)}, Stelle ${info.kp.ln.length} Zeilen (${info.kp.ln.map((l) => l[0] + "–" + l[1]).join(", ")}), ${info.kp.on.length} Einsätze, Länge ${info.kp.len} ms`);
  const open = info.pc + 120;
  writeWav(MIC_WAV, 48000, (info.at + info.kp.len + 1500 - open) / 1000, karaokeVoice(info.kp, info.at, open));
  // Mitschrift fürs Protokoll: wie viel Ton in wie viel Zeit ankam (fehlende Blöcke) und ob der PC die Startzeit verschob
  await S.js(`(() => { window.__kd = { at0: cur.g.at, ats: [], n: 0, w0: 0, w1: 0, sr: 0 }; const kh = kHop; kHop = (r, b) => { const d = __kd; if (!d.w0) d.w0 = Date.now(); d.w1 = Date.now(); d.n += b.length; d.sr = r.sr; if (r.at !== d.ats[d.ats.length - 1]) d.ats.push(r.at); return kh(r, b); }; })(); 1`);
  await S.click("#game .gkmic");
  const rec = await until(() => S.js(`kRec && kRec.t0 ? { t0: kRec.t0, worklet: !!kRec.node?.port } : null`), 5000, "karaoke: Mikro ist an");
  console.log(`    karaoke: Mikro liest ab ${Math.round(rec.t0 - open)} ms nach der angenommenen Zeit, AudioWorklet: ${rec.worklet}`);
  // Sonst liegt das fast immer bei 0–50 ms. Öffnet das Mikro unter Last viel später, ist die ganze Stimme in der Datei
  // gegen den Song verschoben und die Wertung sagt nichts über Mirage (einmal auf CI: 894 ms → Töne 31). Dann lieber
  // ehrlich abbrechen: der zweite Versuch des Falls (run.js, unten) singt mit frisch geöffnetem Mikro.
  ok(rec.t0 - open < 400, `karaoke: Mikro öffnete ${Math.round(rec.t0 - open)} ms zu spät – die Testdatei passt nicht mehr zur Stelle`);
  await until(async () => /Mikro an/.test((await big.state()).text), 4000, "karaoke: das große Bild zeigt, dass das Mikro an ist");
  await until(async () => (await big.state()).st === "go", 16000, "karaoke: die Stelle beginnt");
  const g1 = await big.state();
  ok(g1.playing && g1.vol === 0.7, "karaoke: beim Singen läuft die Musik laut weiter");
  ok(await S.js(`!!document.querySelector("#game .gkmeter")`), "karaoke: der Singende sieht seinen Pegel");
  const res = await until(async () => {
    const s = await big.state();
    return s.st === "res" && s;
  }, 50000, "karaoke: Wertung auf dem großen Bild");
  const sent = await T.js(`__kar.map((m) => m.v)`);
  ok(sent.length >= 1 && sent.every((v) => Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === "number")), "karaoke: vom Handy kommen nur vier Zahlen: " + JSON.stringify(sent));
  const [s, t, p, d] = sent[0];
  console.log(`    karaoke: gesamt ${s}, Timing ${t}, Töne ${p}, Dabei ${d}`);
  const kd = await S.js(`(() => { const d = __kd; return { at: d.ats.map((x) => x - d.at0), ton: Math.round(d.n / d.sr * 1000), zeit: d.w1 - d.w0 }; })()`);
  console.log(`    karaoke: ${kd.ton} ms Ton in ${kd.zeit} ms, Startzeit vom PC verschoben um ${kd.at.join("/")} ms`);
  // Chromium beginnt die Datei beim Öffnen des Geräts, das Handy zählt ab dem ersten Block, der bei ihm ankommt: unter
  // Last liegen dazwischen bis zu einige hundert Millisekunden, die nur hier im Test als Verspätung zählen. Darum ist
  // die Grenze fürs Timing weit; wie fein es unterscheidet, prüfen die Unit-Tests (tests/unit/karaoke.test.js).
  ok(s >= 45 && t >= 30 && p >= 40 && d >= 60, `karaoke: die passende Stimme bekommt eine ordentliche Wertung (${sent[0].join(" / ")})`);
  ok(res.text.includes(String(s)), "karaoke: das große Bild zeigt die Punkte: " + res.text);
  // die drei Teile als Zeilen aus Symbol (SVG), Name und Wert – keine Emoji-Zeichenkette
  const parts = await T.js(`[...document.querySelectorAll("#mirage-immersive .m-g-kparts .m-g-row")].map((r) => ({ svg: !!r.querySelector(".m-g-rk svg"), name: r.querySelector(".m-g-nm")?.textContent, val: r.querySelector(".m-g-pt")?.textContent }))`);
  ok(parts.length === 3 && parts.every((x) => x.svg && x.name && /^(\d+|–)$/.test(x.val)) && parts[0].val === String(t), "karaoke: Timing, Töne, Dabei mit Symbol und Wert: " + JSON.stringify(parts));
  ok(!res.emoji, "karaoke: keine Emojis im Ergebnis: " + res.text);
  const mic = await S.js(`({ on: !!kRec, tracks: kTracks.map((x) => x.readyState) })`);
  ok(!mic.on && mic.tracks.length && mic.tracks.every((x) => x === "ended"), "karaoke: das Mikro ist wieder frei: " + JSON.stringify(mic));
  const ps = await until(async () => {
    const x = await phoneState(S);
    return x.st === "res" && x;
  }, 3000, "karaoke: Wertung auf dem Handy");
  ok(ps.text.includes(String(s)) && ps.text.includes(String(t)) && !/undefined/.test(ps.text), "karaoke: der Singende sieht seine Wertung mit den drei Teilen: " + ps.text);
  ok(!ps.emoji && (await S.js(`document.querySelectorAll("#game .gkparts .grow i svg use").length`)) === 3, "karaoke: am Handy die drei Teile mit Symbol, ohne Emojis");
  await snap("karaoke-res", [S]);
  // Runde 2: jemand anderes ist dran, der Browser verweigert das Mikro: das Handy erklärt es, die Runde läuft ohne Wertung
  const s2 = await until(async () => {
    const w = await who();
    return w.every((x) => x?.st === "ready" && x.r === 2) && w;
  }, 25000, "karaoke: Runde 2 bereit");
  const si2 = s2.findIndex((x) => x.mine), S2 = P[si2];
  ok(si2 >= 0 && si2 !== si, "karaoke: in Runde 2 singt jemand anderes");
  for (let i = 0; i < 3; i++) if (i !== si && i !== si2) ok((await P[i].js(`kTracks.length`)) === 0, "karaoke: ohne Tippen öffnet niemand ein Mikro");
  // „Nicht erlauben“ nachgestellt: mit dem falschen Bedienfeld fragt Chromium nie, darum lehnt die Seite selbst ab, wie ein Browser es täte
  await S2.js(`window.__gum = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")); 1`);
  try {
    await S2.click("#game .gkmic");
    await until(() => S2.js(`!!document.querySelector("#game .gkerr")`), 5000, "karaoke: das Handy erklärt, warum das Mikro nicht geht");
    ok(/Einstellungen|settings/.test(await S2.js(`document.querySelector("#game .gkerr").textContent`)), "karaoke: die Erklärung sagt, wo man es erlaubt");
  } finally {
    await S2.js(`navigator.mediaDevices.getUserMedia = window.__gum; 1`);
  }
  ok((await S2.js(`kTracks.length`)) === 0, "karaoke: verweigert heißt: kein Mikro offen");
  await until(async () => /Ohne Mikro/.test((await big.state()).text), 4000, "karaoke: das große Bild sagt, dass es ohne Mikro weitergeht");
  const r2 = await until(async () => {
    const x = await big.state();
    return x.st === "res" && x;
  }, 55000, "karaoke: Runde 2 vorbei");
  ok(/ohne Wertung/.test(r2.text), "karaoke: ohne Mikro keine Wertung: " + r2.text);
  // (die Zahlen aus Runde 1 kommen zur Sicherheit mehrfach, gezählt werden sie einmal)
  ok((await T.js(`__kar.filter((m) => m.r === 2).length`)) === 0, "karaoke: ohne Mikro kommen auch keine Zahlen");
  await allPhones((x) => x.st === "end", 20000, "karaoke: Siegerehrung");
  const end = await big.state();
  ok(new RegExp(S.name).test(gold(end)), `karaoke: ${S.name} gewinnt: ${end.text}`);
  await noBadNotes("karaoke");
  await close();
}
// Turnier-Auswahl leeren, damit spätere Fälle nichts davon merken
async function gameReset() {
  await openGameSettings();
  const n = await T.js(`document.querySelectorAll('.m-g-tourpick button[aria-pressed="true"]').length`);
  for (let i = 0; i < n; i++) await T.click('.m-g-tourpick button[aria-pressed="true"]');
  await T.click(".m-im-side-x");
}

/* ---------------------------------------------------------------- Gäste und Handys */
// Wunsch per Spotify-Link: ein Song-Link wird direkt aufgelöst, andere Links freundlich abgelehnt
async function linkWish() {
  const B = P[1], msg = () => B.js(`document.getElementById("wMsg").textContent`);
  await ensurePhones("link-wish");
  const type = (v) => B.js(`(() => { const i = document.getElementById("wSong"); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input")); })(); 1`);
  await B.click("#bWish");
  await wait(700);
  await type("https://open.spotify.com/intl-de/track/t000000000000000000005?si=0123456789abcdef");
  const hit = await until(() => B.js(`[...document.querySelectorAll("#wRes li b")].map((b) => b.textContent)`).then((l) => l.length && l), 9000, "link: der Song aus dem Link erscheint");
  ok(hit.length === 1 && /Fable/.test(hit[0]), "link: genau der verlinkte Song: " + hit.join(" | "));
  // Album-Link: schon auf dem Handy abgelehnt, ohne Anfrage
  const other = await B.js("T.wLinkOther");
  await type("https://open.spotify.com/album/1A2B3C4D5E6F7G8H9I0J1K");
  await until(async () => (await msg()) === other, 2000, "link: ein Album-Link bekommt einen Hinweis");
  ok(!(await B.js(`document.querySelectorAll("#wRes li").length`)), "link: zum Album-Link gibt es keine Treffer");
  // ältere Handyseiten schicken den Link einfach als Suche: Mirage sagt, dass es kein Song ist
  await B.js(`rid++; ask("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M", 0); 1`);
  await until(async () => (await msg()) === other, 9000, "link: Mirage lehnt einen Playlist-Link ab");
  await type("spotify:track:t000000000000000000005");
  await until(() => B.js(`document.querySelectorAll("#wRes li").length === 1`), 9000, "link: auch als spotify:track:-Adresse");
  await B.click("#wRes li button.go");
  await until(() => P[0].js(`[...document.querySelectorAll("#wList b")].some((b) => /Fable/.test(b.textContent))`), 8000, "link: der Wunsch steht bei allen in der Liste");
  await B.click("#wClose");
  await T.js(`document.querySelector(".m-im-wishtoast .m-im-wish-all")?.click(); 1`);
  await wait(400);
  await T.js(`document.querySelector(".m-im-wish-no")?.click(); document.querySelector(".m-im-side-x")?.click(); 1`);
}
// Regeln für Songwünsche: in den echten Einstellungen gesetzt, auf den Handys wirksam
async function setRule(key, value) {
  await T.js(`(() => {
    if (!document.querySelector(".mirage-settings")) __menu.brightness();
    const i = document.querySelector('.mirage-settings [data-key="${key}"]');
    if (i.type === "checkbox") { if (i.checked !== ${JSON.stringify(!!value)}) i.click(); }
    else { i.value = ${JSON.stringify(String(value))}; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); }
    return 1;
  })()`);
}
async function wishRules() {
  const [A, B] = P, msg = (ph) => ph.js(`document.getElementById("wMsg").textContent`);
  const type = (ph, v) => ph.js(`(() => { const i = document.getElementById("wSong"); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("input")); })(); 1`);
  const hits = (ph) => ph.js(`[...document.querySelectorAll("#wRes li b")].map((b) => b.textContent).join(" | ")`);
  await ensurePhones("wish-rules");
  await setRule("wishMax", 1);
  await setRule("wishBlock", "cinder, nothing");
  await setRule("wishClean", true);
  await setRule("wishAuto", 2);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  // Suche: der gesperrte (Cinder) und der „Explicit“-Song (Blue Lake) erscheinen gar nicht
  for (const ph of [A, B]) await ph.click("#bWish");
  // statt fester 700 ms: bis bei beiden die Wunschliste offen ist
  await until(async () => (await Promise.all([A, B].map((ph) => ph.js(`document.body.classList.contains("wish") && !!document.getElementById("wSong")`)))).every(Boolean), 3000, "regeln: Wunschliste offen");
  await type(A, "song");
  const list = await until(async () => (await hits(A)) || "", 9000, "regeln: Treffer");
  ok(list === "Song of Aurora", "regeln: nur der erlaubte Song steht in der Liste: " + list);
  await A.click("#wRes li button.go");
  await until(() => B.js(`[...document.querySelectorAll("#wList b")].some((b) => /Aurora/.test(b.textContent))`), 8000, "regeln: Auroras Wunsch ist da");
  // ein zweiter offener Wunsch desselben Gastes: abgelehnt, mit Grund
  await A.js(`lastWish = 0; 1`);
  await wait(1000);
  await type(A, "spotify:track:t000000000000000000005");
  await until(() => A.js(`document.querySelectorAll("#wRes li").length === 1`), 9000, "regeln: Link-Treffer");
  await A.click("#wRes li button.go");
  const max = (await A.js("T.wrMax")).replace("{n}", 1);
  await until(async () => (await msg(A)) === max, 10000, "regeln: zu viele offene Wünsche – das Handy sagt es");
  // gesperrter Song per Link: Grund statt „nichts gefunden“
  await type(B, "https://open.spotify.com/track/t000000000000000000002");
  const block = await B.js("T.wrBlock");
  await until(async () => (await msg(B)) === block, 9000, "regeln: gesperrter Song per Link");
  // zwei Stimmen: der Wunsch geht von selbst in die Warteschlange
  await B.click('#wList button:has(use[href="#i-thumb"])');
  await until(() => T.js(`__sp.log.queued.includes("spotify:track:t000000000000000000000")`), 6000, "regeln: ab zwei Stimmen automatisch in der Warteschlange");
  await until(() => A.js(`/✓/.test(document.getElementById("wList").textContent)`), 6000, "regeln: die Handys zeigen ihn als angenommen");
  for (const ph of [A, B]) await ph.click("#wClose");
  for (const [k, v] of [["wishMax", 0], ["wishBlock", ""], ["wishClean", false], ["wishAuto", 0]]) await setRule(k, v);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
}
// Reaktionen: nur am Rand, insgesamt gedrosselt, abschaltbar
async function reactions() {
  await ensurePhones("reactions");
  // ein offenes Wunschfenster aus dem Fall davor (Suchfeld) deckt sonst die Reaktionsknöpfe ab
  await Promise.all(P.map((ph) => ph.js(`document.body.classList.contains("wish") && document.getElementById("wClose").click(); 1`).catch(() => {})));
  await wait(400);
  // Wellen, die die Bühne (Location) bekommt
  await T.js(`(() => {
    window.__rw = [];
    if (!window.__rwOn) window.__rwOn = addEventListener("mirage:reactwave", (e) => __rw.push(e.detail)) || 1;
    return 1;
  })()`);
  // vier Knöpfe mit SVG-Zeichen, ohne Emoji
  const bar = await P[0].js(`[...document.querySelectorAll("#reacts button")].map((b) => ({ r: b.dataset.r, svg: !!b.querySelector("svg path, svg ellipse"), text: b.textContent.trim(), label: b.ariaLabel || "" }))`);
  ok(bar.map((b) => b.r).join() === "heart,fire,clap,wow", "reaktion: Herz, Feuer, Applaus, Wow: " + JSON.stringify(bar.map((b) => b.r)));
  ok(bar.every((b) => b.svg && !b.text && b.label.length > 3), "reaktion: SVG-Zeichen mit Namen, kein Text: " + JSON.stringify(bar));
  ok(!(await T.js(`!!document.querySelector(".m-im-react")`)), "reaktion: keine Emoji-Zeichen mehr im Bild");
  await P[0].click("#reacts button", { index: 0 });
  const w1 = await until(() => T.js(`__rw[0] || null`), 5000, "reaktion: das Herz erreicht die Bühne");
  ok(w1.n === 1 && w1.top === "heart", "reaktion: eine Welle aus einem Herz: " + JSON.stringify(w1));
  // dasselbe Handy tippt zehnmal schnell hintereinander: höchstens eine Reaktion je 0,7 s kommt an
  await wait(1000);
  await T.js(`__rw.length = 0; 1`);
  await P[1].js(`window.__rt = []; for (let i = 0; i < 10; i++) setTimeout(() => (__rt.push(Date.now()), sendUp({ k: "react", r: "fire" })), i * 60); 1`);
  await wait(2200);
  const same = await T.js(`__rw.reduce((a, w) => a + w.n, 0)`);
  // ein langsames Handy verschleppt die Zeitgeber: liegen die zehn Taps doch über 0,7 s auseinander, darf je
  // angefangene 0,7 s eine durch
  const span = await P[1].js(`__rt[__rt.length - 1] - __rt[0]`), most = span < 600 ? 1 : 1 + Math.ceil(span / 700);
  ok(same >= 1 && same <= most, `reaktion: ein Handy, zehn Taps in ${span} ms – angekommen: ${same} (höchstens ${most})`);
  // 30 Gäste auf einmal: eine große Welle (höchstens zwei) statt 30 einzelner Zeichen
  await T.js(`__rw.length = 0; 1`);
  await P[2].js(`for (let i = 0; i < 30; i++) sendUp({ k: "react", r: ["heart", "fire", "clap", "wow"][i % 4], id: "crowd-" + i + "-abcdef" }); 1`);
  await wait(2000);
  const rw = await T.js(`__rw`);
  const total = rw.reduce((a, w) => a + w.n, 0), biggest = Math.max(0, ...rw.map((w) => w.n));
  ok(rw.length >= 1 && rw.length <= 2, "reaktion: 30 Gäste werden ein bis zwei Wellen: " + rw.length);
  // (der Test-Relay verliert absichtlich einzelne Nachrichten, wie ein echtes Netz)
  ok(total >= 24 && total <= 30 && biggest >= 15, `reaktion: (fast) alle 30 zählen, die Welle wird groß (${total} / größte ${biggest})`);
  ok(rw.some((w) => w.g >= 15), "reaktion: die Welle kennt die Zahl der Gäste: " + JSON.stringify(rw.map((w) => w.g)));
  // ältere Handyseite (schickt ein Emoji-Zeichen statt der Art): kommt als Feuer an; Unbekanntes gar nicht
  await T.js(`__rw.length = 0; 1`);
  await P[2].js(`sendUp({ k: "react", e: "\\ud83d\\udd25", id: "old-page-abcdef" }); sendUp({ k: "react", r: "poop", id: "bad-kind-abcdef" }); 1`);
  const old = await until(() => T.js(`__rw[0] || null`), 4000, "reaktion: Reaktion einer älteren Handyseite");
  ok(old.top === "fire" && old.n === 1, "reaktion: ältere Seite → Feuer, Unbekanntes verworfen: " + JSON.stringify(old));
  // ausgeschaltet: die Handys blenden die Leiste aus, und es kommt nichts mehr an
  await setRule("partyReacts", false);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  await until(() => P[0].js(`getComputedStyle(document.getElementById("reacts")).display === "none"`), 4000, "reaktion: aus – die Handys zeigen keine Reaktionsleiste");
  await T.js(`__rw.length = 0; 1`);
  await wait(1000);
  await P[2].js(`sendUp({ k: "react", r: "fire" }); 1`);
  await wait(1500);
  ok(!(await T.js(`__rw.length`)), "reaktion: aus – nichts erreicht die Bühne");
  await setRule("partyReacts", true);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  await until(() => P[0].js(`getComputedStyle(document.getElementById("reacts")).display !== "none"`), 4000, "reaktion: wieder an");
}
// AI-DJ (Spotify 1.3.10): die Ansage („is_narration“ im DJ-Kontext) zeigt „Party · DJ“; die Songs, die der DJ
// spielt, sind Musik und bekommen die volle Show (Genre und Tempo im Kicker)
async function djTalk() {
  const kicker = () => T.js(`document.querySelector("#mirage-immersive .m-im-kicker")?.textContent || ""`);
  await T.js(`__sp.setContext("spotify:playlist:37i9dQZF1EYkqdzj48dyYq", { lexicon_set_type: "your_dj" }); __sp.playSpecial("djNarration"); 1`);
  await until(async () => /^Party · DJ$/.test(await kicker()), 5000, "dj: Ansage zeigt „Party · DJ“");
  await T.js(`__sp.playSpecial("djSong"); 1`);
  await until(async () => / BPM$/.test(await kicker()), 8000, "dj: Song im DJ-Kontext bekommt die Show (Genre und Tempo)");
  ok(!/DJ$/.test(await kicker()), "dj: der Song gilt nicht als Ansage: " + (await kicker()));
  await T.js(`__sp.setContext("spotify:playlist:test"); __sp.resetArtists(); 1`);
}
// Fernbedienung: eigener QR-Code nur auf Knopfdruck, Befehle nur mit der Unterschrift aus diesem Link
async function remoteControl() {
  const H = P[2], now = () => T.js(`__sp.now()`);
  await ensurePhones("remote");
  await T.js(`__menu.brightness(); 1`);
  ok(!(await T.js(`!!document.querySelector(".mirage-settings .m-rc-qr")`)), "fernbedienung: der QR-Code ist nicht von selbst zu sehen");
  await T.js(`document.querySelector(".mirage-settings .m-rc-btn").click(); 1`);
  await until(() => T.js(`!!document.querySelector(".mirage-settings .m-rc-qr img")?.naturalWidth`), 6000, "fernbedienung: QR-Code nach dem Knopf");
  const url = await T.js(`(async () => {
    const im = document.querySelector(".mirage-settings .m-rc-qr img"), c = document.createElement("canvas");
    c.width = c.height = 760;
    const x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 760, 760);
    x.drawImage(im, 20, 20, 720, 720);
    return jsQR(x.getImageData(0, 0, 760, 760).data, 760, 760)?.data || "";
  })()`);
  const rcHash = url.slice(url.indexOf("#"));
  ok(rcHash.startsWith(hash + "&h=") && /&r=[\w-]{20,}$/.test(rcHash), "fernbedienung: der Link trägt einen eigenen Schlüssel: " + url.slice(0, 60));
  await T.js(`document.querySelector(".mirage-settings .m-rc-btn").click(); 1`);
  ok(!(await T.js(`!!document.querySelector(".mirage-settings .m-rc-qr")`)), "fernbedienung: zweiter Druck verbirgt den Code wieder");
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  await H.win.loadURL(PAGE + "?rc=1" + rcHash);
  await until(() => H.js(`document.body.classList.contains("on") && !document.getElementById("bRc").hidden`).catch(() => false), 10000, "fernbedienung: das Handy hat den Knopf");
  ok(await P[0].js(`document.getElementById("bRc").hidden`), "fernbedienung: Gäste haben den Knopf nicht");
  await H.click("#bRc");
  await until(() => H.js(`document.querySelectorAll("#rcBody .rclv button").length === 5`), 6000, "fernbedienung: der Stand vom PC ist da");
  // ein Gast ohne den Schlüssel: nichts passiert
  const vol0 = (await now()).vol;
  await P[0].js(`sendSure({ k: "rc", hd: [myId, "vol", "", 5, Date.now(), "abcdefgh12"].join("|"), sig: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }); 1`);
  await wait(1200);
  ok((await now()).vol === vol0, "fernbedienung: ein gefälschter Befehl wirkt nicht");
  // Lautstärke, nächster Song, Stärke, Location
  await H.click("#rcBody .rcrow button", { index: 4 });
  await until(async () => Math.abs((await now()).vol - (vol0 + 0.1)) < 0.011, 5000, "fernbedienung: lauter");
  const before = (await now()).uri;
  await H.click("#rcBody .rcrow button", { index: 2 });
  await until(async () => (await now()).uri !== before, 5000, "fernbedienung: nächster Song");
  await H.click("#rcBody .rclv button", { index: 4 });
  await until(() => H.js(`document.querySelectorAll("#rcBody .rclv button")[4]?.getAttribute("aria-pressed") === "true"`), 5000, "fernbedienung: Stärke 5 kommt am PC an");
  await H.js(`(() => { const s = document.querySelector("#rcBody .rcsel"); s.value = "beach"; s.dispatchEvent(new Event("change")); })(); 1`);
  await until(() => H.js(`rcS?.vn === "beach"`), 5000, "fernbedienung: Location kommt am PC an");
  // zurück: Stärke 2, Location automatisch, Lautstärke wie vorher, wieder als Gast
  await H.click("#rcBody .rclv button", { index: 1 });
  // ein Befehl nach dem anderen: erst wenn die Stärke am PC angekommen ist, die Location zurückstellen
  await until(() => H.js(`rcS?.lv === 2`), 5000, "fernbedienung: Stärke 2 kommt am PC an");
  await H.js(`(() => { const s = document.querySelector("#rcBody .rcsel"); s.value = "auto"; s.dispatchEvent(new Event("change")); })(); 1`);
  await until(() => H.js(`rcS?.vn === "auto" && rcS?.lv === 2`), 5000, "fernbedienung: zurückgestellt");
  await T.js(`__sp.reset(); 1`);
  await H.win.loadURL(PAGE + "?guest=1" + hash);
  await until(() => H.js(`document.body.classList.contains("on") && document.getElementById("bRc").hidden`).catch(() => false), 10000, "fernbedienung: wieder als Gast verbunden");
}

// Verdecktes Fenster (minimiert, ganz verdeckt): Mirage fordert keine Bilder mehr an – auch wenn der Browser (wie
// manches CEF) rAF weiterlaufen ließe. Simuliert über document.hidden; rAF läuft dabei weiter, gezählt wird, wer es
// anfordert. Wieder sichtbar: die Party läuft sofort weiter.
async function idleHidden() {
  await T.js(`(() => {
    if (!window.__rafN) {
      const R = window.requestAnimationFrame.bind(window);
      window.__rafN = 0;
      window.requestAnimationFrame = (cb) => (window.__rafN++, R(cb));
    }
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    return 1;
  })()`);
  try {
    // ein schon angefordertes Bild darf noch kommen
    await wait(400);
    const n0 = await T.js("__rafN");
    await wait(1500);
    const n1 = await T.js("__rafN");
    ok(n1 - n0 === 0, `verdeckt: keine Bilder mehr angefordert (${n1 - n0} in 1,5 s)`);
  } finally {
    await T.js(`delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event("visibilitychange")); 1`);
  }
  // mehr als 10 Bilder in der ersten Sekunde (auf langsamen Rechnern, E2E_SLOW, entsprechend länger: dort malt das
  // Fenster weniger Bilder je Sekunde, gemeint ist nur, dass die Bildschleife sofort wieder läuft)
  const n2 = await T.js("__rafN"), t2 = Date.now();
  await until(async () => (await T.js("__rafN")) - n2 > 10, 1000, `wieder sichtbar: die Party zeichnet sofort weiter (mehr als 10 Bilder in ${SLOW} s)`).catch(async (e) => {
    throw new Error(`${e.message}: ${(await T.js("__rafN")) - n2} Bilder in ${Date.now() - t2} ms`);
  });
}
// Dauerlauf im Kleinen (1.27 perf): viele Songwechsel, Einstellungen auf und zu, Verdecken – danach dürfen Listener an
// window/document, DOM-Knoten (auch abgehängte, die noch jemand festhält) und offene Objekt-URLs nicht mitwachsen.
// Früher hielt jedes Öffnen der Einstellungen den alten Einstellungsbaum (~2 400 Knoten) über einen Listener fest.
async function soakLite() {
  const dbg = T.wc.debugger;
  if (!dbg.isAttached()) dbg.attach("1.3");
  await dbg.sendCommand("Performance.enable").catch(() => {});
  const listeners = async (expr) => {
    const { result } = await dbg.sendCommand("Runtime.evaluate", { expression: expr });
    const { listeners: l } = await dbg.sendCommand("DOMDebugger.getEventListeners", { objectId: result.objectId });
    await dbg.sendCommand("Runtime.releaseObject", { objectId: result.objectId });
    return l.length;
  };
  const snap = async () => {
    for (let i = 0; i < 3; i++) await dbg.sendCommand("HeapProfiler.collectGarbage");
    const m = Object.fromEntries((await dbg.sendCommand("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
    return { win: await listeners("window"), doc: await listeners("document"), nodes: m.Nodes, jsl: m.JSEventListeners, urls: await T.js("__soakUrls.size") };
  };
  await T.js(`(() => {
    if (!window.__soakUrls) {
      window.__soakUrls = new Set();
      const cu = URL.createObjectURL, ru = URL.revokeObjectURL;
      URL.createObjectURL = (o) => { const u = cu(o); __soakUrls.add(u); return u; };
      URL.revokeObjectURL = (u) => { __soakUrls.delete(u); return ru(u); };
    }
    return 1;
  })()`);
  const cycle = async (i) => {
    await T.js(`Spicetify.Player.next(); 1`);
    await wait(450);
    if (i % 3 === 0) {
      await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
      await until(() => T.js(`!!document.querySelector(".mirage-settings")`), 2000, "soak: Einstellungen gehen auf");
      await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
    }
    if (i % 4 === 0) {
      await T.js(`Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); 1`);
      await wait(300);
      await T.js(`delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); 1`);
    }
  };
  // einmal durchspielen (Zwischenspeicher füllen sich, einmalige Dinge entstehen), dann messen
  for (let i = 0; i < 6; i++) await cycle(i);
  await wait(1500);
  const a = await snap();
  for (let i = 0; i < 12; i++) await cycle(i);
  await wait(1500);
  let b = await snap();
  // auf einem langsamen Rechner ist der letzte Songwechsel (Liedtext, Überblendung) nach 1,5 s noch nicht fertig:
  // was dann noch hängt, ist unterwegs und keine Lücke – ein echtes Leck bleibt auch nach weiteren Sekunden
  for (let i = 0; i < 4 && (b.nodes - a.nodes >= 2000 || b.win - a.win > 1 || b.doc - a.doc > 1); i++) {
    console.log(`    soak: nach dem letzten Songwechsel noch +${b.nodes - a.nodes} Knoten, Listener +${b.win - a.win}/+${b.doc - a.doc} – noch einmal messen`);
    await wait(1500);
    b = await snap();
  }
  const d = { win: b.win - a.win, doc: b.doc - a.doc, nodes: b.nodes - a.nodes, jsl: b.jsl - a.jsl, urls: b.urls - a.urls };
  ok(d.win <= 1 && d.doc <= 1, `soak: Listener an window/document wachsen nicht (${JSON.stringify(a)} -> ${JSON.stringify(b)})`);
  ok(d.nodes < 2000, `soak: keine festgehaltenen DOM-Bäume (+${d.nodes} Knoten nach 12 Songs und 4× Einstellungen)`);
  ok(d.jsl < 200, `soak: Event-Listener insgesamt wachsen nicht (+${d.jsl})`);
  ok(d.urls <= 4, `soak: Objekt-URLs werden wieder freigegeben (+${d.urls} offen)`);
}
// Schnellmenü „Aussehen & Leistung“ im Immersiv-Modus: Presets und Schalter wirken sofort, landen in cfg,
// und der Einstellungs-Dialog zeigt denselben Stand (auch umgekehrt). Taste O öffnet es mit Fokus auf dem Preset.
async function perfMenu() {
  const stored = () => T.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
  const menu = () => T.js(`(() => {
    const s = document.querySelector("#mirage-immersive .m-im-side");
    const on = (sel) => [...s.querySelectorAll(sel)].filter((b) => b.getAttribute("aria-pressed") === "true");
    return { open: !s.hidden && s.dataset.kind === "perf", presets: s.querySelectorAll(".m-im-perf button").length,
      preset: on(".m-im-perf button").map((b) => b.dataset.preset).join(), flags: on(".m-im-perf-flag").map((b) => b.querySelector("b").textContent),
      focus: document.activeElement?.dataset?.preset || "", lite: document.documentElement.classList.contains("mirage-lite"), noflash: document.documentElement.classList.contains("mirage-noflash") };
  })()`);
  const before = await stored();
  await big.hover();
  await T.click(".m-im-menubtn");
  // 1.33: „Aussehen & Leistung“ ist eine Unterseite von „Mehr“ (Taste O öffnet sie direkt)
  await T.click(".m-im-toperf");
  await until(async () => (await menu()).open, 2000, "leistung: Menü „Mehr“ → Aussehen & Leistung geht auf");
  let m = await menu();
  ok(m.presets === 4, "leistung: vier Presets im Menü: " + m.presets);
  // jede Preset-Karte zeigt ihren Leistungsbedarf (Balken) und sagt ihn auch vor
  const cards = await T.js(`[...document.querySelectorAll("#mirage-immersive .m-im-perf button")].map((b) => [b.dataset.preset, b.querySelector(".m-meter")?.dataset.cost, /: /.test(b.getAttribute("aria-label") || "")].join())`);
  ok(cards.join(" ") === "full,3,true balanced,2,true light,1,true calm,1,true", "leistung: Karten mit Leistungsbalken und Ansage: " + cards.join(" "));
  ok(m.preset === (before.preset || "balanced"), `leistung: markiert ist das aktuelle Preset (${before.preset}): ${m.preset}`);
  await T.click('.m-im-perf button[data-preset="light"]');
  await until(async () => (await stored()).preset === "light" && (await menu()).preset === "light", 2000, "leistung: „Leicht“ gewählt und gespeichert");
  m = await menu();
  ok(m.lite && (await stored()).lite === true, "leistung: „Leicht“ wirkt sofort (mirage-lite)");
  const flashOn = !!before.noFlash;
  await T.click(".m-im-perf-flag", { index: 0 });
  await until(async () => (await stored()).noFlash === !flashOn && (await menu()).noflash === !flashOn, 2000, "leistung: „Keine Blitze“ umgeschaltet");
  // Energiesparen: dieselben drei Stufen wie im Dialog (Im Akkubetrieb · Immer · Aus)
  ok((await T.js(`document.querySelectorAll("#mirage-immersive .m-im-eco button").length`)) === 3, "leistung: Energiesparen mit drei Stufen");
  await T.click(".m-im-eco button", { index: 1 });
  await until(async () => (await stored()).eco === "on", 2000, "leistung: Energiesparen an");
  // derselbe Stand im Einstellungs-Dialog (im Nachbau landet er direkt im body)
  const dlg = () => T.js(`(() => {
    const b = document.querySelector(".mirage-settings");
    const seg = b?.querySelector(".m-seg");
    return b && { preset: [...seg.querySelectorAll("button")].findIndex((x) => x.getAttribute("aria-pressed") === "true"), noFlash: b.querySelector('input[data-key="noFlash"]')?.checked };
  })()`);
  await T.js(`__menu.brightness(); 1`);
  const d = await until(dlg, 2000, "leistung: Einstellungen gehen auf");
  ok(d.preset === 2 && d.noFlash === !flashOn, "leistung: der Dialog zeigt dasselbe: " + JSON.stringify(d));
  // umgekehrt: im Dialog umstellen – das Schnellmenü zeigt es beim nächsten Öffnen (Prüfung mit Taste O unten)
  await T.js(`document.querySelector(".mirage-settings .m-seg button:nth-child(2)").click(); 1`);
  await until(async () => (await stored()).preset === "balanced" && (await dlg()).preset === 1, 2000, "leistung: Dialog stellt auf „Ausgewogen“");
  // ein einzelner Schalter macht „Eigene“, der Kostenrahmen bleibt „Ausgewogen“ (presetBase) – nie teurer als gewählt
  await T.js(`document.querySelector('.mirage-settings input[data-key="tilt"]').click(); 1`);
  await until(async () => (await stored()).preset === "custom", 2000, "leistung: einzelner Schalter → Eigene");
  ok((await stored()).presetBase === "balanced", "leistung: Eigene bleibt im Rahmen von „Ausgewogen“: " + (await stored()).presetBase);
  await T.js(`document.querySelector('.mirage-settings input[data-key="tilt"]').click(); 1`);
  await until(async () => (await stored()).preset === "balanced", 2000, "leistung: Schalter zurück → wieder Ausgewogen");
  // Regler: beim Ziehen nur die Anzeige (Wert, Füllung, Ansage), gespeichert wird beim Loslassen,
  // die Wirkung am Dokument kommt sofort beim ersten Schritt und danach höchstens alle 100 ms
  const sl = await T.js(`(() => {
    const r = document.querySelector('.mirage-settings input[data-key="bright"]'), row = r.closest(".m-range");
    const fire = (type) => r.dispatchEvent(new Event(type, { bubbles: true }));
    const css = () => document.documentElement.style.getPropertyValue("--m-bright");
    const before = localStorage.getItem("mirage:settings"), old = r.value;
    for (const v of [90, 95, 110, 120]) { r.value = v; fire("input"); }
    const mid = { same: localStorage.getItem("mirage:settings") === before, css: css(), val: row.querySelector(".m-range-val").textContent, fill: (+r.style.getPropertyValue("--p")).toFixed(2), vt: r.getAttribute("aria-valuetext") };
    fire("change");
    const end = { stored: JSON.parse(localStorage.getItem("mirage:settings")).bright, css: css() };
    r.value = old; fire("input"); fire("change");
    return { mid, end, name: r.getAttribute("aria-label"), desc: document.getElementById(r.getAttribute("aria-describedby"))?.textContent || "", scale: !!row.querySelector(".m-range-scale[data-lo]") };
  })()`);
  ok(sl.mid.same && sl.mid.css === "0.9" && sl.mid.val === "120 %" && sl.mid.fill === "0.67" && sl.mid.vt === "120 %", "regler: beim Ziehen nur Anzeige, nichts gespeichert: " + JSON.stringify(sl.mid));
  ok(sl.end.stored === 120 && sl.end.css === "1.2", "regler: beim Loslassen gespeichert und angewendet: " + JSON.stringify(sl.end));
  ok(sl.name && sl.desc && sl.scale, "regler: Name, Kosten-Hinweis und Skala: " + JSON.stringify({ name: sl.name, desc: sl.desc, scale: sl.scale }));
  ok((await stored()).bright === 100 || (await stored()).bright === before.bright, "regler: alter Wert zurück");
  await T.js(`document.querySelector(".mirage-settings").remove(); 1`);
  // Taste O: zu, wieder auf, Fokus auf dem gewählten Preset
  await T.js(`__sp.press("KeyO"); 1`);
  await until(async () => !(await menu()).open, 2000, "leistung: O schließt das Menü");
  await T.js(`__sp.press("KeyO"); 1`);
  m = await until(async () => {
    const x = await menu();
    return x.open && x.focus && x;
  }, 2000, "leistung: O öffnet das Menü mit Fokus");
  ok(m.preset === "balanced" && m.focus === "balanced", "leistung: Fokus und Markierung auf „Ausgewogen“: " + JSON.stringify(m));
  // Esc schließt das Menü, nicht den Immersiv-Modus
  const imOn = () => T.js(`document.getElementById("mirage-immersive").classList.contains("is-on")`);
  await T.js(`__sp.press("Escape"); 1`);
  await until(async () => !(await menu()).open && (await imOn()), 2000, "leistung: Esc schließt nur das Menü");
  // die Tastenhilfe (?) nennt die Taste O
  await T.js(`__sp.press("Slash", { key: "?" }); 1`);
  const keys = await until(() => T.js(`(() => { const k = document.querySelector("#mirage-immersive .m-im-keys"); return !k.hidden && [...k.querySelectorAll("kbd")].map((x) => x.textContent); })()`), 2000, "leistung: Tastenhilfe geht auf");
  ok(keys.includes("O"), "leistung: O steht in der Tastenhilfe: " + keys.join(" "));
  await T.js(`__sp.press("Escape"); 1`);
  await until(async () => (await T.js(`document.querySelector("#mirage-immersive .m-im-keys").hidden`)) && (await imOn()), 2000, "leistung: Tastenhilfe zu");
  // zurück auf den Stand von vorher, damit die folgenden Fälle unverändert laufen
  await big.hover();
  await T.click(".m-im-menubtn");
  await T.click(".m-im-toperf");
  await until(async () => (await menu()).open, 2000, "leistung: Menü wieder auf");
  if (!!(await stored()).noFlash !== flashOn) await T.click(".m-im-perf-flag", { index: 0 });
  if ((await stored()).eco !== (before.eco || "auto")) await T.click(".m-im-eco button", { index: ["auto", "on", "off"].indexOf(before.eco || "auto") });
  await T.click(`.m-im-perf button[data-preset="${before.preset || "balanced"}"]`);
  await until(async () => (await stored()).preset === (before.preset || "balanced") && !!(await stored()).noFlash === flashOn, 2000, "leistung: alter Stand zurück");
  await T.click(".m-im-side-x");
}

// Foto-Wand: ein Gast wählt ein Foto aus (echte Dateiauswahl über DataTransfer), es wartet in der Seitenleiste
// und nie auf der Bühne; nach der Freigabe schwebt es am Rand ein, immer nur eins zugleich. Ein abgelehntes
// erscheint nie, die Grenzen halten, nichts landet in localStorage oder IndexedDB, und ohne „pw“ (älteres
// Theme) zeigt das Handy keinen Knopf.
const { MAKE_PHOTO } = require("../phones/party.js");
async function photoWall() {
  const [A, B, C] = P, im = "#mirage-immersive";
  const msg = (ph) => ph.js(`document.getElementById("phMsg").textContent`);
  const said = (ph, k) => until(async () => (await msg(ph)) === (await ph.js(`T.${k}`)), 12000, `foto: ${ph.name} zeigt ${k}`);
  const stored = (w) => w.js(`(async () => ({ ls: Object.values(localStorage).filter((v) => /\\/9j\\/|blob:/.test(v)).length, size: Object.values(localStorage).join("").length, db: (await indexedDB.databases()).map((d) => d.name).sort().join() }))()`);
  await ensurePhones("photo-wall");
  await Promise.all(P.map((ph) => ph.js(`document.body.classList.contains("wish") && document.getElementById("wClose").click(); 1`).catch(() => {})));
  // aus (Standard): kein Knopf auf den Handys, nichts am PC
  await until(() => A.js(`document.getElementById("bPhoto").hidden`), 4000, "foto: aus – kein Knopf");
  ok(await T.js(`document.querySelector("${im} .m-im-photobtn").hidden`), "foto: aus – kein Foto-Knopf am PC");
  const before = await Promise.all([T, ...P].map(stored));
  // jedes Polaroid mitschreiben, das je auf der Bühne erscheint
  await T.js(`(() => {
    const el = document.getElementById("mirage-immersive");
    window.__pola = { seen: [], max: 0 };
    new MutationObserver(() => {
      const l = el.querySelectorAll(".m-im-polaroid");
      __pola.max = Math.max(__pola.max, l.length);
      for (const n of l) if (!__pola.seen.includes(n.dataset.p)) __pola.seen.push(n.dataset.p);
    }).observe(el, { childList: true });
    return 1;
  })()`);
  await setRule("partyPhotos", true);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  for (const ph of P) await until(() => ph.js(`!document.getElementById("bPhoto").hidden`), 5000, `foto: an – ${ph.name} hat den Knopf`);
  // ein Foto wählen wie ein Gast: Knopf, Fenster, Dateiauswahl
  const pick = async (ph, w, h) => {
    await ph.js(MAKE_PHOTO(w, h));
    await ph.click("#bPhoto");
    await until(() => ph.js(`!document.getElementById("pho").hidden`), 2000, `foto: ${ph.name} sieht das Fenster`);
    ok(/\S/.test(await ph.js(`document.getElementById("phHint").textContent`)), "foto: Datenschutz-Hinweis steht da");
    await ph.js(`(() => { const dt = new DataTransfer(); dt.items.add(window.__photo); const i = document.getElementById("phFile"); i.files = dt.files; i.dispatchEvent(new Event("change")); return 1; })()`);
  };
  await pick(A, 1200, 900);
  await said(A, "phWait");
  await pick(C, 900, 1200);
  await said(C, "phWait");
  const [pa, pc] = [await A.js("phCur.p"), await C.js("phCur.p")];
  // am PC: zwei warten, die Zahl steht am Knopf, auf der Bühne nichts
  await until(() => T.js(`document.querySelector("${im} .m-im-photobtn").dataset.n === "2"`), 6000, "foto: der Knopf zeigt 2 wartende");
  ok(!(await T.js(`document.querySelectorAll("${im} .m-im-polaroid").length`)), "foto: vor der Freigabe nichts auf der Bühne");
  ok(!(await T.js(`[...document.querySelectorAll("${im} img")].filter((i) => i.src.startsWith("blob:") && !i.closest(".m-im-side")).length`)), "foto: kein Foto außerhalb der Seitenleiste");
  await big.hover();
  await T.click(".m-im-photobtn");
  await until(() => T.js(`document.querySelectorAll(".m-im-side .m-im-photorow").length === 2`), 3000, "foto: zwei Fotos in der Warteschlange");
  // was ankam: das gedrehte, verkleinerte JPEG ohne Metadaten
  const got = await T.js(`(async () => {
    const i = document.querySelector('.m-im-photorow[data-p="${pa}"] img');
    await i.decode();
    // fetch ist im Test-Spotify ersetzt: die blob:-Adresse über XHR lesen
    const b = await new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open("GET", i.src); x.responseType = "arraybuffer"; x.onload = () => ok(new Uint8Array(x.response)); x.onerror = no; x.send(); });
    const s = new TextDecoder("latin1").decode(b);
    return { n: b.length, soi: b[0] === 0xff && b[1] === 0xd8, meta: /Exif|GPS-SECRET/.test(s), w: i.naturalWidth, h: i.naturalHeight, who: i.closest(".m-im-photorow").textContent };
  })()`);
  ok(got.soi && got.n <= 60000 && !got.meta, `foto: JPEG unter 60 KB ohne Metadaten: ${JSON.stringify(got)}`);
  ok(got.w === 480 && got.h === 640, `foto: nach EXIF gedreht, höchstens 640 px: ${got.w}×${got.h}`);
  ok(got.who.includes("Alpha"), "foto: der Name des Gastes steht dabei: " + got.who);
  ok(!(await T.js(`document.querySelectorAll("${im} .m-im-polaroid").length`)), "foto: offene Warteschlange zeigt nichts auf der Bühne");
  // beide freigeben: sie kommen nacheinander, nie zwei zugleich, nur am Rand
  await T.click(`.m-im-photorow[data-p="${pa}"] .m-im-photo-ok`);
  await until(() => T.js(`document.querySelectorAll(".m-im-side .m-im-photorow").length === 1`), 3000, "foto: eins bleibt in der Warteschlange");
  await T.click(`.m-im-photorow[data-p="${pc}"] .m-im-photo-ok`);
  await until(() => T.js(`__pola.seen.length >= 1`), 4000, "foto: das erste Polaroid schwebt ein");
  await wait(1400);
  const pos = await T.js(`(() => { const n = document.querySelector("${im} .m-im-polaroid"), r = n.getBoundingClientRect(), sd = document.querySelector("${im} .m-im-side"), q = sd.hidden ? null : sd.getBoundingClientRect(); return { p: n.dataset.p, l: r.left / innerWidth, r: r.right / innerWidth, t: r.top / innerHeight, b: r.bottom / innerHeight, side: !!q && r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom }; })()`);
  ok(pos.p === pa, "foto: zuerst das zuerst freigegebene");
  ok(pos.r < 0.2 || pos.l > 0.8, `foto: am Rand, nie über der Mitte: ${JSON.stringify(pos)}`);
  ok(!pos.side, "foto: das Polaroid liegt nicht über der offenen Seitenleiste");
  await said(A, "phOk");
  await until(() => T.js(`__pola.seen.length === 2`), 15000, "foto: das zweite folgt danach");
  ok((await T.js(`__pola.max`)) === 1, "foto: nie zwei Polaroids zugleich");
  ok((await T.js(`__pola.seen.join()`)) === [pa, pc].join(), "foto: genau die beiden freigegebenen, in dieser Reihenfolge");
  await said(C, "phOk");
  // abgelehnt: erscheint nie, ist weg
  await pick(B, 1000, 1000);
  await said(B, "phWait");
  const pb = await B.js("phCur.p");
  await until(() => T.js(`!!document.querySelector('.m-im-photorow[data-p="${pb}"]')`), 4000, "foto: Betas Foto wartet");
  await T.click(`.m-im-photorow[data-p="${pb}"] .m-im-photo-no`);
  await said(B, "phNo");
  await wait(1500);
  ok(!(await T.js(`__pola.seen.includes("${pb}") || !!document.querySelector('${im} [data-p="${pb}"]')`)), "foto: das abgelehnte erscheint nirgends");
  ok((await T.js(`document.querySelectorAll(".m-im-side .m-im-photogrid img").length`)) === 2, "foto: in der Galerie die zwei freigegebenen");
  ok((await T.js(`document.querySelector("${im} .m-im-photobtn").dataset.n`)) === "", "foto: keine wartenden mehr am Knopf");
  // Grenzen: das Handy bremst selbst, und auch an ihm vorbei sagt Mirage „warte“
  await A.js(`photoGo(window.__photo).then(() => 1)`);
  const slow = (await A.js(`T.phSlow`)).split("{n}")[0];
  ok((await msg(A)).startsWith(slow), "foto: zweites Foto sofort – das Handy sagt warten: " + (await msg(A)));
  await A.js(`phLast = 0; photoPrep(window.__photo).then((b) => photoPush(b)).then(() => 1)`);
  await until(async () => (await A.js(`phMine.get(phCur.p)`)) === "slow", 15000, "foto: Mirage lehnt das zweite Foto in 30 s ab");
  // kaputte Daten: falsche Prüfsumme wird verworfen, nichts kommt in die Warteschlange
  await A.js(`phMine.set("forged01", ""); sendSure({ k: "photo", p: "forged01", i: 0, n: 1, h: "A".repeat(43), d: "/9j/2wBD" }); 1`);
  await until(async () => (await A.js(`phMine.get("forged01")`)) === "bad", 6000, "foto: kaputtes Foto wird abgelehnt");
  ok(!(await T.js(`document.querySelectorAll(".m-im-side .m-im-photorow").length`)), "foto: nichts Kaputtes in der Warteschlange");
  // ein Handy ohne „pw“ (wie mit einem älteren Theme): kein Knopf
  await C.js(`window.__a0 = apply; apply = (s) => __a0({ ...s, pw: undefined }); document.getElementById("phClose").click(); 1`);
  await until(() => C.js(`document.getElementById("bPhoto").hidden`), 4000, "foto: ohne pw kein Knopf");
  ok(!(await A.js(`document.getElementById("bPhoto").hidden`)), "foto: die anderen haben ihn weiter");
  await C.js(`apply = __a0; 1`);
  // nichts in localStorage oder IndexedDB, weder am PC noch auf den Handys
  const after = await Promise.all([T, ...P].map(stored));
  after.forEach((s, i) => {
    const w = [T, ...P][i].name;
    ok(!s.ls, `foto: ${w} hat ein Bild in localStorage`);
    ok(s.db === before[i].db, `foto: ${w} hat eine neue IndexedDB: ${s.db}`);
    ok(s.size - before[i].size < 2000, `foto: ${w} localStorage wuchs um ${s.size - before[i].size} Zeichen`);
  });
  // ausgeschaltet: Knopf weg, alle Fotos vergessen
  await setRule("partyPhotos", false);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  for (const ph of P) await until(() => ph.js(`document.getElementById("bPhoto").hidden && document.getElementById("pho").hidden`), 5000, `foto: aus – ${ph.name} ohne Knopf und Fenster`);
  await until(() => T.js(`document.querySelector("${im} .m-im-photobtn").hidden && !document.querySelector("${im} .m-im-photogrid")`), 3000, "foto: aus – am PC alles weg");
  await T.js(`document.querySelector(".m-im-side-x")?.click(); 1`);
}

// Suche in den Einstellungen: filtert live über alle Gruppen (auch mit englischem Wort im deutschen Nachbau),
// freundlicher Leerzustand, Esc leert und stellt die Gruppen wieder her, Strg + F springt ins Feld
// Abhängigkeiten im Dialog (settingsdeps.js): „Keine Blitze“ graut die Blitz-Schalter aus, der Hinweis springt
// zur Ursache; „Ruhig“ unter „Sicherheit & Komfort“ wählt das Preset und führt zurück zum Preset davor
async function settingsDeps() {
  const stored = () => T.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
  const before = await stored();
  await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
  await until(() => T.js(`!!document.querySelector(".mirage-settings .m-search")`), 2000, "abhängig: Einstellungen gehen auf");
  // Schalter (input) oder zusammengelegte Auswahl (Knopfreihe mit data-key, z. B. „Blitze“ = partyFlash + Strobe + Blitzlichtgewitter)
  const row = (k) => T.js(`(() => { const i = document.querySelector('.mirage-settings [data-key="${k}"]'), r = i?.closest(".m-row");
    const dis = i && (i.matches("input") ? i.disabled : [...i.querySelectorAll("button")].every((b) => b.disabled));
    return i && { disabled: dis, blocked: r.classList.contains("is-blocked"), why: r.querySelector(".m-blocked")?.textContent || "" }; })()`);
  const click = (sel) => T.js(`(() => { const x = document.querySelector(${JSON.stringify(".mirage-settings " + sel)}); x?.click(); return !!x; })()`);
  ok((await T.js(`[...document.querySelectorAll(".mirage-settings details.m-group")].map((d) => d.dataset.group).join()`)).startsWith("perf,comfort,"), "abhängig: Aussehen & Leistung und Sicherheit & Komfort zuerst");
  if (before.noFlash) {
    await click('input[data-key="noFlash"]');
    await until(async () => !(await stored()).noFlash, 2000, "abhängig: Blitze erst erlaubt");
  }
  // 1.36: Blitz, Stroboskop und Blitzlichtgewitter sind eine Auswahl „Blitze“ (data-key = partyFlash)
  let r = await row("partyFlash");
  ok(r && !r.disabled && !r.blocked, "abhängig: ohne „Keine Blitze“ ist „Blitze“ frei: " + JSON.stringify(r));
  await click('input[data-key="noFlash"]');
  r = await until(async () => { const x = await row("partyFlash"); return x?.blocked && x; }, 2000, "abhängig: „Blitze“ ausgegraut");
  ok(r.disabled && r.why.length > 3, "abhängig: gesperrt mit Hinweis: " + JSON.stringify(r));
  // Bühnenlicht (Moving Heads, Spots, Laser) hängt nicht an „Keine Blitze“; „Drama am Drop“ nur zum Teil – bleibt frei
  ok(!(await row("partyRig")).blocked, "abhängig: Bühnenlicht bleibt frei");
  ok(!(await row("partyDirector")).blocked, "abhängig: Drama am Drop (nur ein Teil gesperrt) bleibt frei");
  await click('.m-row:has([data-key="partyFlash"]) .m-blocked');
  const j = await until(() => T.js(`(() => { const a = document.activeElement; return a?.dataset?.key === "noFlash" && a.closest(".m-row").classList.contains("is-jump"); })()`), 2000, "abhängig: Hinweis springt zu „Keine Blitze“");
  ok(j, "abhängig: Fokus auf „Keine Blitze“");
  await click('input[data-key="noFlash"]');
  await until(async () => !(await row("partyFlash")).blocked, 2000, "abhängig: wieder frei");
  // Ruhig als Schalter = Preset „Ruhig“
  const from = before.preset && before.preset !== "custom" && before.preset !== "calm" ? before.preset : "balanced";
  if ((await stored()).preset !== from) {
    await click(`.m-presets [data-preset="${from}"]`);
    await until(async () => (await stored()).preset === from, 2000, "abhängig: Ausgangs-Preset");
  }
  await click("input[data-calm]");
  await until(async () => (await stored()).preset === "calm" && (await stored()).calm === true, 2000, "abhängig: Ruhig-Schalter wählt das Preset");
  ok((await row("burst")).blocked, "abhängig: Ruhig graut die Herz-Explosion aus");
  ok(await T.js(`document.querySelector('.mirage-settings .m-presets [data-preset="calm"]').getAttribute("aria-pressed") === "true"`), "abhängig: Preset „Ruhig“ markiert");
  await click("input[data-calm]");
  await until(async () => (await stored()).preset === from && (await stored()).calm === false, 2000, "abhängig: aus = zurück zum Preset davor");
  if (before.noFlash) await click('input[data-key="noFlash"]');
  if ((before.preset || "balanced") !== from) await click(`.m-presets [data-preset="${before.preset || "balanced"}"]`);
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
}
// 1.36: zusammengelegte Bedienelemente (settings.js: multi, choice, chips) schreiben mehrere bestehende Schlüssel.
// Gemischter Stand (aus einer Sicherung) bleibt beim Zeichnen erhalten und wird erst beim Klick vereinheitlicht;
// „Keine Blitze“ sperrt „Blitze“ (alle drei Schlüssel), die Automatik-Marke hängt weiter an ihren Schlüsseln
async function settingsMerged() {
  const stored = () => T.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
  const KEYS = ["partyRig", "partyLasers", "partyMelody", "partyFlash", "partyStrobe", "partyFlashStorm", "partyFraming", "partyZoom", "partyInstruments", "instrSound", "vizSpin", "noFlash"];
  const before = await stored();
  const open = async () => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector(".mirage-settings .m-search")`), 2000, "zusammen: Einstellungen gehen auf");
  };
  // Sicherung einlesen wie von Hand (Code ins Feld unter „Teilen, sichern & Hilfe“, dann „Einstellungen laden“)
  const load = (obj) => T.js(`(() => { const i = document.querySelector('.mirage-settings details[data-group="more"] input.m-text');
    i.value = "MIRAGE-SETTINGS:" + btoa(unescape(encodeURIComponent(JSON.stringify(${JSON.stringify(obj)})))); i.previousElementSibling.children[1].click(); return 1; })()`);
  const q = (sel, fn) => T.js(`(() => { const x = document.querySelector(${JSON.stringify(".mirage-settings " + sel)}); return x ? (${fn})(x) : null; })()`);
  const click = (sel) => q(sel, "(x) => (x.click(), true)");
  const pressed = (k) => q(`[data-key="${k}"]`, `(s) => [...s.querySelectorAll("button")].map((b) => b.getAttribute("aria-pressed") === "true" ? 1 : 0).join("")`);
  const has = (cfg, want) => Object.entries(want).every(([k, v]) => cfg[k] === v);
  try {
    await open();
    // gemischter Stand aus einer älteren Sicherung, dazu ein abgeschalteter Menü-Eintrag, den es als Schalter nicht mehr gibt
    await load({ partyRig: true, partyLasers: false, partyMelody: true, partyFlash: true, partyStrobe: true, partyFlashStorm: false, partyFraming: true, partyZoom: false, noFlash: false, partyScreen: false, partyRecap: false });
    await until(async () => (await stored()).partyLasers === false, 2000, "zusammen: Sicherung geladen");
    await open();
    let s = await stored();
    ok(s.partyScreen === true && s.partyRecap === true, "zusammen: Bildschirm und Rückblick bleiben im Menü „Mehr“ (fest an)");
    ok(!(await T.js(`!!document.querySelector('.mirage-settings [data-key="partyScreen"], .mirage-settings [data-key="partyRecap"], .mirage-settings [data-key="instrSound"]')`)), "zusammen: alte Einzelschalter sind weg");
    const lights = 'input[data-key="partyRig"]';
    let st = await q(lights, `(i) => ({ on: i.checked, keys: i.dataset.keys, mixed: !!i.closest(".m-row").querySelector(".m-mixed") })`);
    ok(st && st.on && st.mixed && st.keys === "partyRig partyLasers partyMelody", "zusammen: Bühnenlicht gemischt = an mit Hinweis: " + JSON.stringify(st));
    ok(has(await stored(), { partyLasers: false }), "zusammen: Zeichnen ändert nichts am gemischten Stand");
    ok((await pressed("partyFlash")) === "000" && (await q('[data-key="partyFlash"]', `(s) => !!s.closest(".m-row").querySelector(".m-mixed")`)), "zusammen: „Blitze“ ohne passende Wahl: keine gedrückt, mit Hinweis");
    // erster Klick auf gemischt: alles an
    await click(lights);
    await until(async () => has(await stored(), { partyRig: true, partyLasers: true, partyMelody: true }), 2000, "zusammen: erster Klick schaltet alle drei an");
    ok(await q(lights, `(i) => i.checked && !i.closest(".m-row").querySelector(".m-mixed")`), "zusammen: danach an ohne Hinweis");
    await click(lights);
    await until(async () => has(await stored(), { partyRig: false, partyLasers: false, partyMelody: false }), 2000, "zusammen: zweiter Klick schaltet alle drei aus");
    await click(lights);
    await until(async () => has(await stored(), { partyRig: true, partyLasers: true, partyMelody: true }), 2000, "zusammen: wieder an");
    // Auswahl „Blitze“: Aus · Sanft · Voll
    const FL = { 0: [false, false, false], 1: [true, false, false], 2: [true, true, true] };
    for (const i of [1, 0, 2]) {
      await click(`[data-key="partyFlash"] button:nth-child(${i + 1})`);
      const [a, b, c] = FL[i];
      await until(async () => has(await stored(), { partyFlash: a, partyStrobe: b, partyFlashStorm: c }), 2000, "zusammen: Blitze Wahl " + i);
      ok((await pressed("partyFlash")) === ["100", "010", "001"][i], "zusammen: Blitze Wahl " + i + " gedrückt");
    }
    // Kamera: Still · Ruhig · Lebhaft
    await click('[data-key="partyFraming"] button:nth-child(3)');
    await until(async () => has(await stored(), { partyFraming: true, partyZoom: true }), 2000, "zusammen: Kamera lebhaft");
    await click('[data-key="partyFraming"] button:nth-child(1)');
    await until(async () => has(await stored(), { partyFraming: false, partyZoom: false }), 2000, "zusammen: Kamera still");
    // Instrumente: ein Schalter für Erkennung und Klang-Raten (der erste Schlüssel zeigt den Stand)
    const inst = await q('input[data-key="partyInstruments"]', "(i) => i.checked");
    await click('input[data-key="partyInstruments"]');
    await until(async () => has(await stored(), { partyInstruments: !inst, instrSound: !inst }), 2000, "zusammen: Instrumente schreibt beide");
    // Visualizer-Effekte: jeder Knopf sein eigener Schlüssel
    const spin = !!(await stored()).vizSpin;
    await click('.m-chips [data-key="vizSpin"]');
    await until(async () => (await stored()).vizSpin === !spin, 2000, "zusammen: Knopf „Langsame Drehung“ schreibt vizSpin");
    ok((await q('.m-chips [data-key="vizSpin"]', `(b) => b.getAttribute("aria-pressed")`)) === String(!spin), "zusammen: Knopf zeigt seinen Stand");
    ok(!!(await stored()).vizGlow === ((await q('.m-chips [data-key="vizGlow"]', `(b) => b.getAttribute("aria-pressed")`)) === "true"), "zusammen: andere Knöpfe unberührt");
    // gesperrt nur, wenn alle Schlüssel gesperrt sind
    await click('input[data-key="noFlash"]');
    await until(() => q('[data-key="partyFlash"]', `(s) => s.closest(".m-row").classList.contains("is-blocked") && [...s.querySelectorAll("button")].every((b) => b.disabled)`), 2000, "zusammen: „Keine Blitze“ sperrt „Blitze“");
    ok(!(await q('input[data-key="partyDirector"]', `(i) => i.disabled`)), "zusammen: „Drama am Drop“ (nur ein Teil gesperrt) bleibt frei");
    await click('input[data-key="noFlash"]');
    await until(() => q('[data-key="partyFlash"]', `(s) => !s.closest(".m-row").classList.contains("is-blocked")`), 2000, "zusammen: wieder frei");
    // Automatik: die Marke hängt weiter an ihren Schlüsseln (Canvas), die zusammengelegten Party-Schalter stellt sie nicht
    const pre = (await stored()).preset;
    if (pre !== "auto") await click("input[data-auto]");
    await until(() => q('input[data-key="canvas"]', `(i) => !!i.closest(".m-row").querySelector(".m-auto-tag")`), 4000, "zusammen: Auto-Marke an Canvas");
    ok(!(await T.js(`!!document.querySelector('.mirage-settings [data-keys] ~ * .m-auto-tag, .mirage-settings .m-row:has([data-keys]) .m-auto-tag')`)), "zusammen: keine Auto-Marke an zusammengelegten Party-Schaltern");
    if (pre !== "auto") await click(`.m-presets [data-preset="${pre && pre !== "custom" ? pre : "balanced"}"]`);
  } finally {
    // alter Stand der berührten Schlüssel
    await open();
    await load(Object.fromEntries(KEYS.map((k) => [k, k in before ? before[k] : k === "partyZoom" || k === "instrSound" || k === "vizSpin" || k === "noFlash" ? false : true])));
    await wait(300);
    await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
  }
}
async function settingsSearch() {
  await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
  await until(() => T.js(`!!document.querySelector(".mirage-settings .m-search")`), 2000, "suche: Einstellungen gehen auf");
  // Suche eines abgebrochenen Laufs leeren (der Text überlebt das Fenster)
  await T.js(`(() => { const s = document.querySelector(".mirage-settings .m-search"); s.value = ""; s.dispatchEvent(new Event("input")); return 1; })()`);
  await wait(300);
  // die Suche läuft höchstens einmal pro Bild: kurz warten, bis das Getippte angewendet ist
  const type = async (q) => (await T.js(`(() => { const s = document.querySelector(".mirage-settings .m-search"); s.value = ${JSON.stringify(q)}; s.dispatchEvent(new Event("input")); return 1; })()`), await wait(300));
  const state = () => T.js(`(() => {
    const b = document.querySelector(".mirage-settings"), vis = (e) => !e.closest(".m-hide") && e.getClientRects().length > 0;
    const rows = [...b.querySelectorAll(".m-row")].filter(vis);
    const groups = [...b.querySelectorAll("details.m-group")];
    return { rows: rows.length, all: b.querySelectorAll(".m-row").length, texts: rows.map((r) => r.textContent.toLowerCase()), groups: groups.length, shown: groups.filter((d) => !d.classList.contains("m-hide")).length,
      open: groups.filter((d) => d.open).length, none: vis(b.querySelector(".m-search-none")), count: b.querySelector(".m-search-count").textContent,
      hl: CSS.highlights?.get("mirage-hit")?.size ?? -1, value: b.querySelector(".m-search").value, focus: document.activeElement === b.querySelector(".m-search") };
  })()`);
  const start = await state();
  // 1.36.3: ohne Suche zeigt das Fenster nur seine aktuelle Seite (Start) – alle Gruppen sind trotzdem da
  ok(start.rows > 3 && start.all > 60 && start.shown === start.groups && !start.none, "suche: ohne Suche ist alles da: " + JSON.stringify({ ...start, texts: 0 }));
  // „Glas“ steht im deutschen Text: nur passende Zeilen, nur ihre Gruppen, Fundstellen markiert
  await type("glas");
  let s = await until(async () => { const x = await state(); return x.count && x; }, 2000, "suche: Treffer für „glas“");
  ok(s.rows > 0 && s.rows < start.all / 3 && s.texts.some((x) => x.includes("glas")), "suche: nur Zeilen mit „glas“: " + s.texts.join(" | ").slice(0, 300));
  ok(s.shown < s.groups && s.shown > 0, `suche: nur Gruppen mit Treffern (${s.shown} von ${s.groups})`);
  ok(s.hl !== 0, "suche: Fundstellen markiert: " + s.hl);
  // englisches Wort im deutschen Dialog: „color“ findet „Farben“ (über den englischen Text und colour)
  await type("color");
  s = await until(async () => { const x = await state(); return x.count && x; }, 2000, "suche: Treffer für „color“");
  ok(s.rows > 0 && s.texts.some((x) => x.includes("farb")), "suche: „color“ findet deutsche Farb-Einstellungen: " + s.texts.join(" | ").slice(0, 200));
  // nichts passt: Leerzustand mit Knopf, keine Zeile, keine Gruppe
  await type("qqxyzzy");
  s = await until(async () => { const x = await state(); return x.none && x; }, 2000, "suche: Leerzustand erscheint");
  ok(s.rows === 0 && s.shown === 0, "suche: im Leerzustand nichts anderes sichtbar: " + JSON.stringify({ rows: s.rows, shown: s.shown }));
  // Esc im Feld: Suche leer, alles wieder da, Gruppen so offen wie vorher
  await T.js(`document.querySelector(".mirage-settings .m-search").focus(); 1`);
  T.wc.sendInputEvent({ type: "keyDown", keyCode: "Escape" });
  T.wc.sendInputEvent({ type: "keyUp", keyCode: "Escape" });
  s = await until(async () => { const x = await state(); return !x.value && !x.none && x; }, 2000, "suche: Esc leert");
  ok(s.rows === start.rows && s.shown === s.groups && s.open === start.open, "suche: nach Esc wie vorher: " + JSON.stringify({ rows: s.rows, start: start.rows, open: s.open, openBefore: start.open }));
  ok(!!(await T.js(`!!document.querySelector(".mirage-settings")`)), "suche: das erste Esc schließt das Fenster nicht");
  // Strg + F aus dem Dialog heraus springt ins Suchfeld
  await T.js(`document.querySelector(".mirage-settings .m-search").blur(); document.querySelector(".mirage-settings summary").focus(); 1`);
  T.wc.sendInputEvent({ type: "keyDown", keyCode: "F", modifiers: ["control"] });
  T.wc.sendInputEvent({ type: "keyUp", keyCode: "F", modifiers: ["control"] });
  await until(async () => (await state()).focus, 2000, "suche: Strg + F setzt den Fokus ins Suchfeld");
  await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
}
// Aufbau des Einstellungs-Dialogs im kleinen Fenster (820 × 620) im echten Spicetify-Fenster (PopupModal wie in
// spicetifyWrapper.js, isLarge): in keiner Gruppe ein waagrechter Überlauf, jedes Bedienelement innerhalb seiner Zeile,
// Unter-Einstellungen gesperrt, solange ihr Schalter aus ist, sichtbarer Fokus mit der Tastatur
async function settingsLayout() {
  const [w0, h0] = T.win.getContentSize();
  T.win.setContentSize(820, 620);
  // Spicetifys Fenster-Aufbau und Grundstile (nur für diesen Fall; danach wieder der einfache Nachbau)
  await T.js(`(() => {
    const css = document.createElement("style");
    css.id = "e2e-popup";
    css.textContent = "generic-modal .GenericModal__overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(0,0,0,.7);z-index:100}" +
      "generic-modal .spicetify-popup{display:flex;max-height:calc(100vh - 64px);border-radius:8px;overflow:hidden}" +
      "generic-modal :where(.spicetify-popup-container){display:flex;flex-direction:column;width:524px;max-width:100%;min-height:0}" +
      "generic-modal .spicetify-popup-container-large{width:664px;min-width:0;max-width:calc(100vw - 64px);max-height:calc(100vh - 64px)}" +
      "generic-modal .spicetify-popup-header{display:flex;align-items:center;justify-content:space-between;padding:24px}" +
      "generic-modal :where(.spicetify-popup-content){flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 24px 24px}";
    document.head.append(css);
    window.__e2ePopup = Spicetify.PopupModal.display;
    Spicetify.PopupModal.display = ({ title, content }) => {
      document.querySelector("generic-modal")?.remove();
      const m = document.createElement("generic-modal");
      m.innerHTML = '<div class="GenericModal__overlay"><div class="GenericModal spicetify-popup" role="dialog" aria-modal="true"><div class="spicetify-popup-container spicetify-popup-container-large main-embedWidgetGenerator-container"><div class="spicetify-popup-header"><h1></h1><button aria-label="Close">×</button></div><div class="spicetify-popup-content main-trackCreditsModal-mainSection"><main></main></div></div></div></div>';
      m.querySelector("h1").textContent = title;
      m.querySelector("main").append(content);
      document.body.append(m);
    };
    return 1;
  })()`);
  const stored = () => T.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
  const open = async () => {
    await T.js(`document.querySelectorAll(".mirage-settings, generic-modal").forEach((x) => x.remove()); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector("generic-modal .mirage-settings .m-search")`), 2000, "aufbau: Einstellungen gehen im Spicetify-Fenster auf");
  };
  try {
    await open();
    // jede Gruppe einzeln aufgeklappt messen (so sieht man, in welcher es klemmt)
    const groups = await T.js(`[...document.querySelectorAll(".mirage-settings details.m-group")].map((d) => d.dataset.group)`);
    ok(groups.length >= 12, "aufbau: alle Gruppen da: " + groups.join());
    for (const g of groups) {
      const bad = await T.js(`(() => {
        const box = document.querySelector(".mirage-settings"), sc = box.closest(".spicetify-popup-content");
        box.querySelectorAll("details.m-group").forEach((d) => (d.open = d.dataset.group === ${JSON.stringify(g)}));
        const d = box.querySelector('details[data-group=${JSON.stringify(g)}]');
        // 1.36.3: Gruppen liegen auf Seiten – erst die Seite der Gruppe zeigen
        const pg = d.closest(".m-page");
        if (pg) box.querySelector('.m-nav-btn[data-page="' + pg.dataset.page + '"]')?.click();
        const barTop0 = box.querySelector(".m-search").getBoundingClientRect().top;
        d.scrollIntoView({ block: "start" });
        const out = [], br = box.getBoundingClientRect();
        for (const s of [sc, box.querySelector(".m-scroll")]) if (s.scrollWidth > s.clientWidth + 1) out.push("Überlauf " + s.className + " " + s.scrollWidth + " > " + s.clientWidth);
        // die Suchleiste malt keine eigene Fläche (kein Kasten mit Ecken über dem Fenster-Hintergrund) und ist bündig
        const bar = box.querySelector(".m-search-bar"), bs = getComputedStyle(bar), pill = bar.querySelector(".m-search").getBoundingClientRect(), gr = d.getBoundingClientRect();
        if (bs.backgroundImage !== "none" || !/rgba\\(0, 0, 0, 0\\)|transparent/.test(bs.backgroundColor)) out.push("Suchleiste mit eigener Fläche: " + bs.backgroundColor + " " + bs.backgroundImage.slice(0, 40));
        if (Math.abs(pill.left - gr.left) > 2 || Math.abs(pill.right - gr.right) > 2) out.push("Suchfeld nicht bündig mit den Gruppen");
        // die Suchleiste bleibt beim Bildlauf stehen
        if (Math.abs(pill.top - barTop0) > 1) out.push("Suchleiste läuft mit: " + Math.round(barTop0) + " → " + Math.round(pill.top));
        if (document.documentElement.scrollWidth > innerWidth + 1) out.push("Seite breiter als das Fenster");
        const vis = (e) => e.getClientRects().length && !e.closest(".m-hide, [hidden]");
        const name = (e) => (e.dataset?.key || e.closest("[data-key]")?.dataset.key || e.closest(".m-row")?.querySelector("b")?.textContent || e.className || e.tagName).toString().slice(0, 40);
        for (const e of d.querySelectorAll("*")) {
          if (!vis(e)) continue;
          const r = e.getBoundingClientRect();
          if (r.width && (r.right > br.right + 1 || r.left < br.left - 1)) out.push("ragt heraus: " + name(e));
        }
        for (const row of d.querySelectorAll(".m-row")) {
          if (!vis(row)) continue;
          const rr = row.getBoundingClientRect();
          for (const c of row.querySelectorAll("input, select, button, .m-seg")) {
            if (!vis(c)) continue;
            const r = c.getBoundingClientRect();
            if (r.right > rr.right + 1 || r.left < rr.left - 1 || r.bottom > rr.bottom + 1 || r.top < rr.top - 1) out.push("außerhalb der Zeile: " + name(c));
          }
        }
        return [...new Set(out)].slice(0, 6);
      })()`);
      ok(!bad.length, `aufbau: Gruppe „${g}“ bei 820 px: ${bad.join(" | ")}`);
    }
    // Unter-Einstellung „Verspieltheit“: gesperrt, solange „Verspielter Stil“ aus ist – und frei, sobald er an ist
    const before = !!(await stored()).lyrPlayful;
    const subState = () => T.js(`(() => { const s = document.querySelector('.mirage-settings .m-sub[data-parent="lyrPlayful"]'), bs = [...(s?.querySelectorAll('[data-key="lyrPlayLevel"] button') || [])];
      return s && { off: s.classList.contains("is-off"), aria: s.getAttribute("aria-disabled"), dis: bs.length && bs.every((b) => b.disabled), on: bs.length && bs.every((b) => !b.disabled), note: !!s.querySelector(".m-sub-off") }; })()`);
    const flip = () => T.js(`document.querySelector('.mirage-settings input[data-key="lyrPlayful"]').click(); 1`);
    if (before) {
      await flip();
      await until(async () => (await stored()).lyrPlayful === false, 2000, "aufbau: verspielter Stil aus");
    }
    let s = await until(subState, 2000, "aufbau: Unter-Einstellung da");
    ok(s.off && s.aria === "true" && s.dis && s.note, "aufbau: bei ausgeschaltetem Stil gesperrt mit Hinweis: " + JSON.stringify(s));
    await flip();
    s = await until(async () => { const x = await subState(); return x && !x.off && x; }, 2000, "aufbau: Unter-Einstellung frei");
    ok(s.on && !s.note, "aufbau: bei eingeschaltetem Stil bedienbar: " + JSON.stringify(s));
    // 1.36.3: Unter-Einstellungen stehen bündig unter ihrem Schalter (keine Einrückung)
    const indent = await T.js(`(() => { const s = document.querySelector('.mirage-settings .m-sub[data-parent="lyrPlayful"]'), p = document.querySelector('.mirage-settings input[data-key="lyrPlayful"]').closest(".m-row");
      s.closest("details").open = true; s.closest(".mirage-settings").querySelector('.m-nav-btn[data-page="lyrics"]').click(); return Math.round(s.querySelector(".m-row").getBoundingClientRect().left - p.getBoundingClientRect().left); })()`);
    ok(Math.abs(indent) <= 1, "aufbau: Unter-Einstellung bündig: " + indent + " px");
    if (!before) await flip();
    await until(async () => !!(await stored()).lyrPlayful === before, 2000, "aufbau: verspielter Stil wie vorher");
    // lange Hinweise: zwei Zeilen und „mehr“; ein Klick klappt auf
    const more = await T.js(`(() => { const m = [...document.querySelectorAll(".mirage-settings .m-more")].find((x) => x.getClientRects().length); if (!m) return null;
      const h = m.previousElementSibling, lh = parseFloat(getComputedStyle(h).lineHeight), before = h.clientHeight; m.click();
      return { two: before <= lh * 2 + 2, grew: h.clientHeight > before, exp: m.getAttribute("aria-expanded") }; })()`);
    ok(more && more.two && more.grew && more.exp === "true", "aufbau: langer Hinweis mit „mehr“: " + JSON.stringify(more));
    // sichtbarer Fokus: mit Tab vom Suchfeld aus landet der Fokus auf dem ersten Gruppenkopf, mit Ring
    await T.js(`document.querySelector(".mirage-settings .m-search").focus(); 1`);
    T.wc.sendInputEvent({ type: "keyDown", keyCode: "Tab" });
    T.wc.sendInputEvent({ type: "keyUp", keyCode: "Tab" });
    const tag = await until(() => T.js(`(() => { const a = document.activeElement; return a && a.closest(".mirage-settings") && !a.classList.contains("m-search") && a.tagName; })()`), 2000, "aufbau: Tab verlässt das Suchfeld");
    // das unsichtbare Testfenster hat nie den Fenster-Fokus, :focus-visible greift dort nicht von selbst: der Zustand
    // wird über die DevTools erzwungen (wie im Oberflächen-Prüfstand) und dann der Ring gemessen –
    // Gruppenkopf, Schalter, Knopfreihe, Knopf, Suchfeld
    const SEL = ["summary", 'input[data-key="autoPerf"]', '[data-key="eco"] button', ".m-section-reset .m-btn", ".m-search"];
    const dbg = T.wc.debugger, mine = !dbg.isAttached();
    if (mine) dbg.attach("1.3");
    const forced = [];
    try {
      await dbg.sendCommand("DOM.enable");
      await dbg.sendCommand("CSS.enable");
      const { root } = await dbg.sendCommand("DOM.getDocument", { depth: 0 });
      for (const sel of SEL) {
        const { nodeId } = await dbg.sendCommand("DOM.querySelector", { nodeId: root.nodeId, selector: ".mirage-settings " + sel });
        ok(nodeId, "aufbau: Element für den Fokus-Test: " + sel);
        await dbg.sendCommand("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["focus", "focus-visible"] });
        forced.push(nodeId);
      }
      const rings = await T.js(`${JSON.stringify(SEL)}.map((sel) => {
        const cs = getComputedStyle(document.querySelector(".mirage-settings " + sel));
        return { sel, ring: (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== "none" };
      })`);
      ok(tag && rings.every((r) => r.ring), "aufbau: Fokus überall sichtbar: " + tag + " " + JSON.stringify(rings));
    } finally {
      for (const nodeId of forced) await dbg.sendCommand("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] }).catch(() => {});
      if (mine) dbg.detach();
    }
  } finally {
    await T.js(`document.querySelectorAll(".mirage-settings, generic-modal, #e2e-popup").forEach((x) => x.remove()); if (window.__e2ePopup) Spicetify.PopupModal.display = window.__e2ePopup; 1`);
    T.win.setContentSize(w0, h0);
  }
}
// Wegweiser nach der Einführung: erscheint einmal (erst wenn der Immersiv-Modus zu ist), überspringen geht, danach nie wieder
async function coachOnce() {
  const coach = () => T.js(`(() => { const c = document.querySelector(".mirage-coach"); return c ? { kick: c.querySelector(".m-kick").textContent, b: c.querySelector("b").textContent } : null; })()`);
  const introAgain = async () => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector(".mirage-settings")`), 2000, "wegweiser: Einstellungen gehen auf");
    // „Einführung noch einmal zeigen“ in „Teilen, sichern & Hilfe“
    await T.js(`(() => { [...document.querySelectorAll(".mirage-settings .m-btn")].find((b) => b.textContent === "Einführung noch einmal zeigen").click(); document.querySelector(".mirage-settings")?.remove(); return 1; })()`);
    await until(() => T.js(`!!document.querySelector(".mirage-welcome .m-close")`), 2000, "wegweiser: Einführung erscheint");
    await T.js(`document.querySelector(".mirage-welcome .m-close").click(); 1`);
  };
  await T.js(`localStorage.removeItem("mirage:coach"); 1`);
  await introAgain();
  // solange der Immersiv-Modus offen ist, wartet der Wegweiser
  await wait(1800);
  ok(!(await coach()), "wegweiser: nicht über dem offenen Immersiv-Modus");
  await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  let c = await until(coach, 5000, "wegweiser: erscheint, sobald der Immersiv-Modus zu ist");
  ok(c.kick === "1 / 3", "wegweiser: drei Schritte: " + c.kick);
  await T.click(".mirage-coach .is-primary");
  c = await until(async () => { const x = await coach(); return x?.kick === "2 / 3" && x; }, 2000, "wegweiser: Weiter");
  await T.click(".mirage-coach .m-coach-skip");
  await until(async () => !(await coach()) && !(await T.js(`!!document.querySelector(".m-coach-ring")`)), 2000, "wegweiser: Überspringen schließt");
  ok(!!(await T.js(`localStorage.getItem("mirage:coach")`)), "wegweiser: gemerkt");
  // Einführung noch einmal: danach kein Wegweiser mehr
  await introAgain();
  await wait(2500);
  ok(!(await coach()), "wegweiser: kommt nur einmal");
  // Party wieder an für die übrigen Fälle
  await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await until(() => T.js(`!!document.querySelector('#mirage-immersive [data-mode="party"]')`), 4000, "wegweiser: Immersiv wieder auf");
  await wait(600);
  await T.click('#mirage-immersive [data-mode="party"]');
  await wait(800);
}
/* ---- 1.27 views: neue Visualizer-Stile, Album-Reise, Uhr-Ansicht (ohne Handys) */
const IM = "#mirage-immersive";
const storedSettings = () => T.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
async function toMode(m) {
  await big.hover();
  // im Party-Ruhemodus ist die Kopfzeile ausgeblendet (pointer-events: none) – ein Klick träfe den Verschiebe-Streifen
  // darunter. Erst klicken, wenn die Bewegung die Steuerung wieder geweckt hat (auf langsamen Rechnern dauert das).
  await until(() => T.js(`!document.getElementById("mirage-immersive")?.classList.contains("is-idle")`), 2000, "Kopfzeile wach").catch(() => {});
  await T.click(`${IM} .m-im-tabs [data-mode="${m}"]`);
  await until(() => T.js(`document.getElementById("mirage-immersive").dataset.mode === "${m}"`), 2000, `Ansicht „${m}“`);
  await wait(800);
}
// Visualizer-Stil über den Einstellungs-Dialog wählen (wie ein Mensch), danach den Dialog wieder schließen
async function pickViz(label) {
  await T.js(`__menu.brightness(); 1`);
  await until(() => T.js(`!![...document.querySelectorAll(".mirage-settings .m-seg button")].find((b) => b.textContent === ${JSON.stringify(label)})`), 2000, `Stil „${label}“ in den Einstellungen`);
  await T.js(`[...document.querySelectorAll(".mirage-settings .m-seg button")].find((b) => b.textContent === ${JSON.stringify(label)}).click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
}
// kleiner Abdruck des Visualizer-Canvas: ändert er sich, zeichnet die Bildschleife. Hat die Party-Ansicht ein Cover
// von einem fremden Server gezeichnet (die Songwechsel-Fälle laden Cover wie Spotify von i.scdn.co), ist das Canvas für
// immer „tainted“ und lässt sich nicht mehr auslesen – dann zählt der Abdruck stattdessen die Zeichenbefehle
// (gesamt:seit dem letzten Abdruck), auch das zeigt: es wird gezeichnet, und es kommen neue Bilder.
const vizPrint = () => T.js(`(async () => {
  const v = document.querySelector("${IM} .m-im-viz");
  if (!v.width) return "";
  if (!v.__ops) {
    try {
      const c = document.createElement("canvas");
      c.width = 64; c.height = 40;
      const x = c.getContext("2d");
      x.drawImage(v, 0, 0, 64, 40);
      const d = x.getImageData(0, 0, 64, 40).data;
      let h = 0, lit = 0;
      for (let i = 0; i < d.length; i += 4) { h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13 + d[i + 3]) >>> 0; if (d[i + 3] > 8) lit++; }
      return h + ":" + lit;
    } catch (e) {
      if (e.name !== "SecurityError") throw e;
      const ctx = v.getContext("2d");
      v.__ops = { n: 0, last: 0 };
      for (const k of ["drawImage", "fill", "stroke", "fillRect", "fillText", "arc", "lineTo", "quadraticCurveTo", "roundRect", "rect"]) {
        const f = ctx[k];
        ctx[k] = function (...a) { v.__ops.n++; return f.apply(this, a); };
      }
      // einen Moment mitzählen, damit schon der erste Abdruck etwas zeigt
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  const o = v.__ops, since = o.n - o.last;
  o.last = o.n;
  return o.n + ":" + since;
})()`);
async function vizStyles() {
  // nicht darauf bauen, dass ein Fall davor die Ebene offen gelassen hat (in CI laufen die Fälle in Teilen)
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await until(() => T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`), 4000, "viz: Ebene offen");
  await toMode("viz");
  for (const [key, label] of [["wavefield", "Wellenfeld"], ["coverdust", "Cover-Partikel"]]) {
    await pickViz(label);
    await until(async () => (await storedSettings()).vizStyle === key, 2000, `viz: „${label}“ gewählt und gespeichert`);
    await wait(700);
    const a = await vizPrint();
    await wait(400);
    const b = await vizPrint();
    ok(a && b && +a.split(":")[1] > 50, `viz ${key}: der Visualizer zeichnet etwas: ${a}`);
    ok(a !== b, `viz ${key}: neue Bilder kommen (Abdruck ändert sich): ${a} → ${b}`);
    const own = await T.js(`document.getElementById("mirage-immersive").classList.contains("is-shatter")`);
    ok(own === (key === "coverdust"), `viz ${key}: Cover-Partikel zeichnen das Cover selbst (is-shatter: ${own})`);
  }
  // der Stil gilt auch im Mix
  await toMode("mix");
  const m1 = await vizPrint();
  await wait(400);
  ok(m1 && m1 !== (await vizPrint()), "viz: Cover-Partikel laufen auch im Mix");
  await pickViz("Balken");
  await until(async () => (await storedSettings()).vizStyle === "bars", 2000, "viz: zurück auf Balken");
  await toMode("party");
}
async function albumView() {
  const st = () => T.js(`(() => {
    const p = document.querySelector("${IM} .m-im-album"), now = p.querySelector('.m-al-row[data-st="now"]');
    return { shown: !!p.getClientRects().length && p.getBoundingClientRect().width > 200, rows: p.querySelectorAll(".m-al-row").length, now: now?.querySelector(".m-al-t span")?.textContent || "",
      past: p.querySelectorAll('.m-al-row[data-st="past"]').length, left: p.querySelector(".m-al-left").textContent,
      title: __sp.now().title, grid: getComputedStyle(document.getElementById("mirage-immersive")).gridTemplateAreas };
  })()`);
  await T.js(`__sp.setContext("spotify:album:glass0000000000000000"); Spicetify.Player.next(); 1`);
  await toMode("cover");
  let s = await until(async () => { const x = await st(); return x.shown && x.now && x; }, 4000, "album: Spalte erscheint in der Cover-Ansicht");
  ok(s.rows === 32 && /album/.test(s.grid), "album: 32 Titel in einer eigenen Spalte: " + JSON.stringify(s));
  ok(s.now === s.title, `album: der laufende Titel ist markiert: „${s.now}“ / „${s.title}“`);
  ok(/noch .*Min/.test(s.left), "album: Restzeit des Albums: " + s.left);
  const before = s;
  await T.js(`Spicetify.Player.next(); 1`);
  s = await until(async () => { const x = await st(); return x.now === x.title && x.title !== before.title && x; }, 3000, "album: nach next() ist der neue Titel markiert");
  ok(s.past === before.past + 1 && s.rows === 32, "album: der vorige Titel zählt als gehört: " + JSON.stringify({ past: s.past, before: before.past }));
  // Schalter im Menü „Mehr“: ausblenden (gemerkt), wieder einblenden
  const viaMenu = async (label) => {
    await big.hover();
    await T.click(`${IM} .m-im-menubtn`);
    await T.click(`${IM} .m-im-side .m-im-albtoggle`, { text: label });
  };
  await viaMenu("Albumliste ausblenden");
  await until(async () => !(await st()).shown && (await storedSettings()).albumPanel === false, 2500, "album: Menü blendet die Spalte aus und merkt es");
  await viaMenu("Albumliste zeigen");
  await until(async () => (await st()).shown && (await storedSettings()).albumPanel === true, 2500, "album: Menü blendet sie wieder ein");
  // kein Album mehr: Spalte und Menüzeile verschwinden
  await T.js(`__sp.setContext("spotify:playlist:test"); Spicetify.Player.next(); 1`);
  await until(async () => !(await st()).shown, 3000, "album: ohne Album-Kontext keine Spalte");
  await big.hover();
  await T.click(`${IM} .m-im-menubtn`);
  await until(() => T.js(`document.querySelector("${IM} .m-im-side").dataset.kind === "menu"`), 2000, "album: Menü offen");
  ok(!(await T.js(`!!document.querySelector("${IM} .m-im-side .m-im-albtoggle")`)), "album: ohne Album keine Menüzeile");
  await T.js(`document.querySelector("${IM} .m-im-side-x").click(); 1`);
  await toMode("party");
}
async function clockView() {
  const st = () => T.js(`(() => {
    const im = document.getElementById("mirage-immersive"), c = im.querySelector(".m-im-clock");
    return { mode: im.dataset.mode, time: c.dataset.time || "", vis: getComputedStyle(c).visibility, song: c.querySelector(".m-ck-txt b").textContent, title: __sp.now().title };
  })()`);
  await toMode("clock");
  let s = await st();
  ok(s.vis === "visible" && /^\d{1,2}:\d{2}/.test(s.time) && s.song === s.title, "uhr: über den Umschalter, zeigt Zeit und Song: " + JSON.stringify(s));
  const now = await T.js(`new Intl.DateTimeFormat("de", { hour: "numeric", minute: "2-digit" }).format(new Date())`);
  ok(s.time === now, `uhr: richtige Uhrzeit (${s.time} / ${now})`);
  // steht still: keine Bildschleife (rAF zählen, die Maus ruht)
  await wait(1200);
  const n = await T.js(`new Promise((done) => { let n = 0; const o = window.requestAnimationFrame; window.requestAnimationFrame = (cb) => (n++, o.call(window, cb)); setTimeout(() => { window.requestAnimationFrame = o; done(n); }, 1500); })`);
  ok(n <= 1, "uhr: keine Bildschleife, solange sie steht – rAF-Aufrufe in 1,5 s: " + n);
  // Tasten: 1 = Cover, 6 = Uhr
  await T.js(`__sp.press("Digit1"); 1`);
  await until(async () => (await st()).mode === "cover", 2000, "uhr: Taste 1 → Cover");
  await T.js(`__sp.press("Digit6"); 1`);
  await until(async () => (await st()).mode === "clock", 2000, "uhr: Taste 6 → Uhr");
  // Songwechsel kommt auch in der Uhr an
  await T.js(`Spicetify.Player.next(); 1`);
  await until(async () => { const x = await st(); return x.song === x.title && x; }, 3000, "uhr: neuer Song in der Uhr");
  await toMode("party");
}

const CASES = [
  // der erste verbindet die Handys
  ["never", neverGame],
  ["quiz", () => songGame("quiz")], ["title", () => songGame("title")], ["intro", () => songGame("intro")], ["dquiz", () => songGame("dquiz")],
  ["gap", () => lineGame("gap")], ["next", () => lineGame("next")], ["tf", () => lineGame("tf")],
  ["beat", beatGame], ["stop", stopGame], ["fast", fastGame], ["taps", tapsGame], ["battle", battleGame], ["bomb", bombGame],
  ["likely", () => voteGame("likely")], ["dlikely", () => voteGame("dlikely")],
  ["sing", singGame], ["alarm", alarmGame], ["wheel", () => wheelGame("wheel")], ["dwheel", () => wheelGame("dwheel")],
  ["key-badge", keyBadge], ["pause-screen", pauseScreen], ["mute-button", muteButton], ["media-keys", mediaKeys], ["one-artist", oneArtist], ["phone-reload", phoneReload], ["offline", offline], ["guest-profile", guestProfile], ["late-join", lateJoin], ["host", hostGame], ["quiz-level", quizLevel], ["quiz-source", quizSource], ["keyboard", keyboardPlay], ["result-card", resultCard],
  ["link-wish", linkWish], ["wish-rules", wishRules], ["reactions", reactions], ["dj-talk", djTalk], ["remote", remoteControl],
];
// neuere Spiele
Object.assign(ICON, { older: 1, cover: 1, duel: 1, bingo: 1 });
CASES.push(["older", olderGame], ["cover", coverGame], ["duel", duelGame], ["teams", teamsGame], ["tour", tourGame], ["bingo", bingoGame]);
Object.assign(ICON, { karaoke: 1 });
// Karaoke prüft die Wertung, die braucht Spotifys Analyse: währenddessen haben alle Songs eine (sonst landet das
// Spiel auf langsamen Rechnern schon mal auf einem Song ohne, bevor die Sprung-Schleifen greifen)
CASES.push(["karaoke", async () => {
  await T.js(`__sp.allAnalysis(true); 1`);
  try {
    await karaokeGame();
  } finally {
    await T.js(`__sp.allAnalysis(false); 1`).catch(() => {});
  }
}]);
// 1.35 Songwechsel (songshift.js) in einer Ansicht: weiter, zurück, dreimal schnell weiter, nächster Song desselben Albums.
// Geprüft wird der Endzustand – Cover, Farben, Titel – und dass nach zwei Sekunden nichts vom Übergang übrig ist
// (kein Abbild des alten Titels, keine laufende Animation an Cover und Titel, keine Farb-Variablen am Element).
// Mit E2E_SHOTS: eine Bildfolge mitten im Übergang.
async function songShift(mode) {
  const hex = (i) => String(i).padStart(24, "0");
  const st = () => T.js(`(() => {
    const el = document.getElementById("mirage-immersive"), q = (s) => el.querySelector(s), on = el.querySelectorAll(".m-im-cover img.is-on");
    const run = (n) => n.getAnimations().filter((a) => a.playState === "running").length;
    const imgs = [...el.querySelectorAll(".m-im-cover img")];
    return { title: q(".m-im-title").textContent, artist: q(".m-im-artist").textContent, now: __sp.now(), src: on[0]?.src || "", onN: on.length,
      a: getComputedStyle(el).getPropertyValue("--m-a-rgb").trim(), root: getComputedStyle(document.documentElement).getPropertyValue("--m-a-rgb").trim(),
      inline: el.style.getPropertyValue("--m-a") + el.style.getPropertyValue("--m-b-rgb"), ghosts: el.querySelectorAll(".m-im-ghost").length,
      coverAnims: imgs.reduce((s, i) => s + run(i), 0), textAnims: run(q(".m-im-title")) + run(q(".m-im-artist")),
      all: el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length };
  })()`);
  // warten, bis der neue Titel im Bild steht – der Zustand in genau diesem Augenblick ist „mitten im Übergang“
  const changed = (from, what) => until(async () => { const x = await st(); return x.title !== from.title && x.title === x.now.title && x; }, 5000, `shift-${mode}: ${what} – neuer Titel im Bild`);
  const settled = async (what, i, prev) => {
    await wait(2200);
    const s = await until(async () => { const x = await st(); return x.src.endsWith(hex(base + x.now.i - (pair ? x.now.i % 2 : 0))) && !x.coverAnims && x; }, 4000, `shift-${mode}: ${what} – Cover des laufenden Songs`);
    if (i != null) ok(s.now.i === i, `shift-${mode}: ${what} – es läuft Song ${i}: ${s.now.i}`);
    ok(s.title === s.now.title && s.artist === s.now.artist, `shift-${mode}: ${what} – Titel und Künstler: „${s.title}“ / „${s.artist}“ statt „${s.now.title}“ / „${s.now.artist}“`);
    ok(s.onN === 1, `shift-${mode}: ${what} – genau ein Cover-Bild sichtbar: ${s.onN}`);
    ok(s.ghosts === 0 && s.coverAnims === 0 && s.textAnims === 0, `shift-${mode}: ${what} – nichts vom Übergang übrig: ${JSON.stringify({ ghosts: s.ghosts, cover: s.coverAnims, text: s.textAnims })}`);
    ok(s.inline === "", `shift-${mode}: ${what} – keine Farb-Variablen mehr am Element: ${s.inline}`);
    ok(s.a === s.root && /^\d+,\s*\d+,\s*\d+$/.test(s.a), `shift-${mode}: ${what} – die Farben des Immersiv-Modus sind die des Themes: ${s.a} / ${s.root}`);
    if (prev) ok(s.a !== prev.a, `shift-${mode}: ${what} – neue Farben aus dem neuen Cover: ${s.a}`);
    if (mode === "cover") ok(s.all <= idle, `shift-${mode}: ${what} – so viele laufende Animationen wie in Ruhe (${idle}): ${s.all}`);
    return s;
  };
  // frische Bildnummern: die Cover der ersten Songs hat das Theme schon ohne Bild gesehen und sich das gemerkt
  let pair = false, idle = 0, base = 500;
  COVERS = true;
  try {
    await T.js(`__sp.pairAlbums(false, 500); 1`);
    await toMode(mode);
    await wait(3000);
    idle = (await st()).all;
    let s0 = await until(async () => { const x = await st(); return x.src.endsWith(hex(base)) && x; }, 6000, `shift-${mode}: das Cover des ersten Songs lädt`);
    // weiter – das Kreuzen wird in der Seite selbst aufgezeichnet, im Augenblick des Wechsels (das Abbild lebt nur
    // 0,6 s; abgefragt von außen kam die erste Antwort in CI unter xvfb oft erst danach)
    // Beim ersten Wechsel des Titeltextes hält der Mitschnitt außerdem fest, was das Theme in dem Moment sah (verdeckt?
    // offen? Titel im Layout?) – schlägt die Prüfung fehl, steht der Grund in der Meldung.
    await T.js(`(() => {
      const el = document.getElementById("mirage-immersive"), q = (s) => el.querySelector(s), t0 = q(".m-im-title").textContent;
      const rec = (window.__shiftRec = { ghosts: 0, moving: false, text: 0 });
      const moves = (a) => a.effect?.getKeyframes?.().some((k) => k.transform && k.transform !== "none");
      const mo = new MutationObserver(() => {
        const g = el.querySelectorAll(".m-im-ghost");
        if (!rec.at && q(".m-im-title").textContent !== t0) {
          rec.at = { hidden: document.hidden, vis: document.visibilityState, on: el.classList.contains("is-on"), still: matchMedia("(prefers-reduced-motion: reduce)").matches,
            calm: document.documentElement.classList.contains("mirage-calm"), titleBox: !!q(".m-im-title").offsetParent, artistBox: !!q(".m-im-artist").offsetParent, ghosts: g.length };
        }
        if (!g.length) return;
        rec.ghosts = Math.max(rec.ghosts, g.length);
        for (const n of g) if (n.getAnimations().some(moves)) rec.moving = true;
        rec.text = Math.max(rec.text, [".m-im-title", ".m-im-artist"].reduce((s, k) => s + q(k).getAnimations().length, 0));
      });
      mo.observe(el, { childList: true, subtree: true, characterData: true });
      setTimeout(() => mo.disconnect(), 6000);
      Spicetify.Player.next();
      return 1;
    })()`);
    let mid = await changed(s0, "weiter");
    const rec = await T.js(`window.__shiftRec`);
    ok(rec.ghosts > 0 && rec.text > 0 && rec.moving, `shift-${mode}: weiter – Titel und Künstler kreuzen sich (Abbild + Animation mit Bewegung): ${JSON.stringify(rec)}`);
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      for (let k = 1; k <= 7; k++) {
        await T.shot(path.join(SHOTS, `shift-${mode}-f${k}-big.png`));
        await wait(90);
      }
    }
    const s1 = await settled("weiter", 1, s0);
    await snap(`shift-${mode}-next`, []);
    // zurück
    await T.js(`Spicetify.Player.back(); 1`);
    mid = await changed(s1, "zurück");
    const s2 = await settled("zurück", 0, s1);
    ok(s2.a === s0.a, `shift-${mode}: zurück – wieder die Farben des ersten Songs: ${s2.a} / ${s0.a}`);
    // dreimal schnell weiter: nichts reiht sich auf, am Ende steht der letzte Song
    for (let k = 0; k < 3; k++) {
      await T.js(`Spicetify.Player.next(); 1`);
      await wait(140);
    }
    // (das Test-Spotify verschluckt wie das echte einen Sprung, der zu dicht auf den vorigen folgt – mindestens zwei kommen an)
    const s3 = await settled("dreimal schnell weiter", null, s2);
    ok(s3.now.i >= 2, `shift-${mode}: dreimal schnell weiter – mindestens zwei Sprünge kamen an: Song ${s3.now.i}`);
    await snap(`shift-${mode}-skips`, []);
    // nächster Song desselben Albums: der Titel wechselt, das Cover rührt sich nicht
    [pair, base] = [true, 600];
    await T.js(`__sp.pairAlbums(true, 600); 1`);
    const p0 = await settled("Album, erster Song", 0, null);
    await T.js(`Spicetify.Player.next(); 1`);
    mid = await changed(p0, "Album weiter");
    ok(mid.coverAnims === 0 && mid.src === p0.src, `shift-${mode}: selbes Album – das Cover bewegt sich nicht: ${JSON.stringify({ anims: mid.coverAnims, same: mid.src === p0.src })}`);
    await wait(300);
    const later = await st();
    ok(later.coverAnims === 0 && later.src === p0.src && later.onN === 1, `shift-${mode}: selbes Album – auch 0,3 s später ruht das Cover: ${JSON.stringify({ anims: later.coverAnims, same: later.src === p0.src })}`);
    const p1 = await settled("Album, zweiter Song", 1, null);
    ok(p1.src === p0.src && p1.a === p0.a, `shift-${mode}: selbes Album – Cover und Farben bleiben: ${p1.a} / ${p0.a}`);
  } finally {
    COVERS = false;
    await T.js(`__sp.pairAlbums(false); 1`).catch(() => {});
  }
}
CASES.push(["shift-cover", () => songShift("cover")], ["shift-mix", () => songShift("mix")], ["shift-party", () => songShift("party")]);
// 1.36 „Cover als“ CD oder Platte (disc.js, Issue #6; bis 1.35 der Schalter „Vinyl-Cover“ nur für das kleine Cover) mit
// „Auch im Immersiv-Modus“, über den Einstellungs-Dialog. Ab Werk dreht sich nur das kleine Cover als Platte, das große
// bleibt ein Bild. Geprüft wird, dass die Scheibe da ist und das echte Cover ihr Etikett ist, dass sie sich beim
// Abspielen dreht, nach der Pause weich ausläuft und dann steht, und dass die Farben weiter vom Cover kommen (dieselben
// wie mit dem normalen Cover). Mit E2E_SHOTS: CD und Platte in Cover- und Liedtext-Ansicht bei 1600 × 900.
async function discCover() {
  const hex = (i) => String(i).padStart(24, "0");
  const st = () => T.js(`(() => {
    const el = document.getElementById("mirage-immersive"), cover = el.querySelector(".m-im-cover"), spin = el.querySelector(".m-im-spin"), label = el.querySelector(".m-im-label");
    const m = getComputedStyle(spin).transform, k = m.startsWith("matrix(") ? m.slice(7, -1).split(",").map(Number) : [1, 0];
    const a = spin.getAnimations()[0], cr = cover.getBoundingClientRect(), lr = label.getBoundingClientRect();
    return { disc: el.dataset.disc || "", angle: (Math.atan2(k[1], k[0]) * 180) / Math.PI, play: a?.playState || "", rate: a ? a.playbackRate : 0, anims: spin.getAnimations().length,
      ratio: cr.width ? lr.width / cr.width : 0, radius: getComputedStyle(cover).borderRadius, body: getComputedStyle(spin, "::before").backgroundImage,
      src: label.querySelector("img.is-on")?.src || "", rgb: getComputedStyle(el).getPropertyValue("--m-a-rgb").trim(), playing: Spicetify.Player.isPlaying(), now: __sp.now() };
  })()`);
  // im Dialog: Stil wählen (cover · cd · vinyl), dann „Auch im Immersiv-Modus“ wie gewünscht (gesperrt, solange „Cover“)
  const IMSW = `.mirage-settings input[data-key="coverImmersive"]`;
  const pick = async (k, im) => {
    await T.js(`__menu.brightness(); 1`);
    const sel = `.mirage-settings .m-seg[data-key="coverStyle"] button`;
    await until(() => T.js(`document.querySelectorAll(${JSON.stringify(sel)}).length === 3`), 2000, "disc: Auswahl „Cover als“ in den Einstellungen");
    await T.js(`[...document.querySelectorAll(${JSON.stringify(sel)})][${["cover", "cd", "vinyl"].indexOf(k)}].click(); 1`);
    if (im != null) {
      const box = await until(() => T.js(`(() => { const c = document.querySelector(${JSON.stringify(IMSW)}); return c && { dis: c.disabled, on: c.checked }; })()`), 2000, "disc: Schalter „Auch im Immersiv-Modus“");
      ok(box.dis === (k === "cover"), `disc: „Auch im Immersiv-Modus“ nur mit CD oder Platte bedienbar (${k}: gesperrt ${box.dis})`);
      if (!box.dis && box.on !== im) await T.js(`document.querySelector(${JSON.stringify(IMSW)}).click(); 1`);
    }
    await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    await until(async () => { const x = await storedSettings(); return x.coverStyle === k && (im == null || k === "cover" || !!x.coverImmersive === im) && x; }, 2000, `disc: „${k}“ gemerkt`);
  };
  // das kleine Cover der Wiedergabeleiste (Klasse am Dokument)
  const mini = () => T.js(`["vinyl", "cd"].filter((k) => document.documentElement.classList.contains("mirage-" + k)).join()`);
  const shots = async (name) => {
    if (!SHOTS) return;
    T.win.setContentSize(1600, 900);
    for (const m of ["cover", "lyrics"]) {
      await toMode(m);
      await wait(1500);
      await snap(`disc-${name}-${m}`, []);
    }
    T.win.setContentSize(1280, 800);
    await wait(400);
    await toMode("cover");
  };
  COVERS = true;
  try {
    await T.js(`__sp.pairAlbums(false, 700); 1`);
    if (!(await T.js(`Spicetify.Player.isPlaying()`))) await T.js(`Spicetify.Player.play(); 1`);
    // (ein zweiter Versuch beginnt wieder ab Werk)
    if ((await storedSettings()).coverImmersive) await pick("vinyl", false);
    await toMode("cover");
    await until(async () => { const x = await st(); return x.src.endsWith(hex(700 + x.now.i)) && x.rgb && x; }, 6000, "disc: das Cover des Songs lädt");
    // die Farben fließen nach einem Songwechsel noch ~1 s zum neuen Cover: erst die ruhenden vergleichen
    let s0 = await st();
    await until(async () => { await wait(400); const x = await st(); const same = x.rgb === s0.rgb; s0 = x; return same; }, 5000, "disc: die Farben des Covers ruhen");
    ok(!s0.disc && s0.anims === 0, "disc: ab Werk das normale große Cover, nichts dreht sich: " + JSON.stringify({ disc: s0.disc, anims: s0.anims }));
    ok((await mini()) === "vinyl", "disc: ab Werk dreht sich das kleine Cover als Platte (wie der frühere Schalter): " + (await mini()));
    // zum Vergleich: das normale Cover
    await shots("plain");
    for (const [k, ratio] of [["vinyl", 0.34], ["cd", 0.7]]) {
      await pick(k, true);
      ok((await mini()) === k, `disc ${k}: auch das kleine Cover: ${await mini()}`);
      const s = await until(async () => { const x = await st(); return x.disc === k && x.play === "running" && x.rate > 0.99 && x.radius === "50%" && Math.abs(x.ratio - ratio) < 0.02 && x; }, 5000, `disc ${k}: Scheibe erscheint, dreht sich, das Etikett hat seine Größe`).catch(async (e) => { throw new Error(e.message + " " + JSON.stringify(await st())); });
      ok(s.src === s0.src, `disc ${k}: auf dem Etikett steht das echte Cover: ${s.src}`);
      ok(/gradient/.test(s.body), `disc ${k}: gezeichnet: ${s.body.slice(0, 60)}`);
      ok(s.rgb === s0.rgb, `disc ${k}: die Farben kommen weiter vom Cover: ${s.rgb} / ${s0.rgb}`);
      await wait(250);
      const s1 = await st();
      ok(Math.abs(s1.angle - s.angle) > 1, `disc ${k}: dreht sich beim Abspielen: ${s.angle.toFixed(1)}° → ${s1.angle.toFixed(1)}°`);
      // Pause: läuft weich aus (Tempo dazwischen), dann steht die Scheibe
      await T.js(`Spicetify.Player.pause(); 1`);
      const mid = await until(async () => { const x = await st(); return x.rate < 0.95 && x; }, 1500, `disc ${k}: läuft nach der Pause aus`);
      ok(mid.play === "running" && mid.rate > 0.02, `disc ${k}: kein Sprung in den Stillstand – das Tempo sinkt weich: ${mid.rate.toFixed(2)} (${mid.play})`);
      const p0 = await until(async () => { const x = await st(); return x.play === "paused" && x; }, 4000, `disc ${k}: steht nach dem Auslaufen`);
      await wait(500);
      const p1 = await st();
      ok(Math.abs(p1.angle - p0.angle) < 0.01, `disc ${k}: steht still, solange pausiert: ${p0.angle.toFixed(2)}° → ${p1.angle.toFixed(2)}°`);
      await T.js(`Spicetify.Player.play(); 1`);
      await until(async () => { const x = await st(); return x.play === "running" && x.rate > 0.99 && x; }, 4000, `disc ${k}: läuft beim Abspielen wieder an`);
      await shots(k);
    }
    // „Cover“: groß und klein wieder das Bild, keine Animation
    await pick("cover", true);
    ok((await mini()) === "", "disc: auch das kleine Cover ist wieder ein Bild: " + (await mini()));
    const e = await until(async () => { const x = await st(); return !x.disc && !x.anims && x.ratio > 0.99 && x; }, 3000, "disc: zurück zum normalen Cover");
    ok(e.rgb === s0.rgb, `disc: die Farben bleiben: ${e.rgb}`);
  } finally {
    // zurück ab Werk: Platte klein, das große Cover ein Bild
    await pick("vinyl", false).catch(() => {});
    COVERS = false;
    await T.js(`Spicetify.Player.isPlaying() || Spicetify.Player.play(); __sp.pairAlbums(false); 1`).catch(() => {});
  }
}
CASES.push(["disc-cover", discCover]);
// [1.35] Größenwechsel überlebt der Renderer: Party und ruhige Cover-Ansicht offen, das Fenster mehrmals größer und
// kleiner. Früher stürzte der Renderer dabei ab (Übergänge auf angemeldeten Variablen, tests/unit/regprop.test.js):
// Party meist nach 5–20 Wechseln – so hing auch der Fall „playful“ (nach seinen Größenwechseln „Render frame was
// disposed“, in CI lief der Job in sein Zeitlimit).
async function imResize() {
  try {
    for (const [m, n] of [["party", 40], ["cover", 24]]) {
      await toMode(m);
      // (Cover: die Maus ruht, dann zeichnet die Ansicht nur noch alle 250 ms – der Zustand mit dem Übergang am Schein)
      await wait(2000);
      for (let c = 0; c < n; c++) {
        T.win.setContentSize(...[[1600, 900], [820, 620], [1280, 800], [820, 620]][c % 4]);
        await wait(350);
        ok(!T.gone, `größe ${m}: Renderer abgestürzt nach ${c + 1} Wechseln (${T.gone})`);
      }
      ok((await T.js(`document.getElementById("mirage-immersive").dataset.mode`)) === m, `größe ${m}: Seite antwortet, Ansicht steht`);
    }
  } finally {
    if (!T.gone) T.win.setContentSize(1280, 800);
  }
  await wait(400);
  await toMode("party");
}
CASES.push(["im-resize", imResize]);
// 1.35: 3D-Tiefe der Party (roomcam.js → venue.js): aus ab Werk, über die Kachel im Menü „Mehr“ an (mit Pille „Beta“);
// Ziehen auf dem Hintergrund schaut sich um, das Rad fährt heran, Doppelklick zurück; der Play-Knopf bleibt klickbar;
// Größenwechsel; aus = keine Eingabe mehr. E2E_SHOTS=<Ordner>: sechs Orte in Ruhe, beim Ziehen links/rechts, heran
// gezoomt und im Schwung des Drops, in 1600 × 900 und 820 × 620, dazu Kachel und Einstellung
// 3D-Tiefe in Ruhe = flache Bühne: das echte Bühnen-Modul (src/venue.js) zeichnet in einem eigenen Fenster zweimal
// dasselbe Bild – fester Zufall, stehende Zeit, 60 Bilder Einschwingen – einmal ohne Kamera, einmal mit der Kamera in
// Ruhelage; die Bilder müssen gleich sein. Gegenprobe: mit gefahrener Kamera sind sie es nicht.
async function depthRestDiff() {
  const esbuild = require(path.join(ROOT, "node_modules", "esbuild"));
  const code = esbuild.buildSync({ stdin: { contents: 'import { createVenue } from "./venue.js"; window.__mkVenue = createVenue;', resolveDir: path.join(ROOT, "src") }, bundle: true, format: "iife", write: false, logLevel: "silent" }).outputFiles[0].text;
  const W = new BrowserWindow({ show: false, width: 900, height: 600, webPreferences: { offscreen: true, backgroundThrottling: false } });
  try {
    await W.loadURL("data:text/html,<body></body>");
    await W.webContents.executeJavaScript(code + ";1");
    return await W.webContents.executeJavaScript(`(() => {
      const out = {};
      const seed = (n) => () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296);
      const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
      const pal = [[230, 80, 120], [250, 170, 90], [140, 90, 230]];
      const run = (venue, view) => {
        const R = Math.random;
        Math.random = seed(42);
        try {
          const ven = __mkVenue(mk), cv = mk(800, 450), ctx = cv.getContext("2d");
          for (let i = 0; i < 60; i++) {
            ven.draw(ctx, { t: 12.5, dt: 1 / 60, vw: 800, vh: 450, dpr: 1, pal, crowdPal: pal, cx: 400, cy: 170, R: 90, venue, view,
              px: { key: "house", P: { spot: "cross" }, spot2: "cross", sx: 1, rig: "", spread: 1, crowd: 1, accent: 0.5, kickEnv: 0.5, snareEnv: 0.3, hatEnv: 0.3, bass: 0.3, bassPulse: 0,
                beat: 0.5, hit: false, energy: 0.8, build: 0, low: 0, drop: 0, dropHit: false, I: 0.8, spin: 0, level: 3, scene: 0, inBar: 1, barIdx: 1, phase: 0.3, beatIdx: 5,
                finale: false, blackout: false, mt: 12.5, mb: 25, kind: "verse", tension: 0, mood: "" },
              cues: null, fx: true, rig: true, flash: false, inst: null, strobe: false, noFlash: true, flashGo: false, cam: { s: 1, x: 0, y: 0 }, dep: { x: 0, y: 0, on: false },
              quality: 2, qf: 1, hype: false, bpm: 120, stage: true, crowd: true, paused: false, fog: true, drones: false, song: "s", handsUp: 0, flashStorm: 0, confetti: 0, reacts: null });
          }
          return ctx.getImageData(0, 0, 800, 450).data;
        } finally {
          Math.random = R;
        }
      };
      const diff = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > 2) n++; if (d > mx) mx = d; } return [n, mx]; };
      for (const venue of ["warehouse", "club", "festival", "beach", "jazzbar", "desert", "cellar", "pub", "home", "space"]) {
        const off = run(venue, null), off2 = run(venue, null), rest = run(venue, { x: 0, y: 0, z: 0, r: 0 }), moved = run(venue, { x: 0.6, y: 0.3, z: 0.25, r: 0.01 });
        // (Gegenprobe flach gegen flach: was dort schon abweicht, ist Zufall/Zeit außerhalb der Tiefe, nicht die Kamera)
        out[venue] = { rest: diff(off, rest), moved: diff(off, moved), ctl: diff(off, off2) };
      }
      return out;
    })()`);
  } finally {
    W.destroy();
  }
}
async function party3d() {
  const cam = () => T.js(`(() => { const d = document.getElementById("mirage-immersive").__depth; return d ? { v: { ...d.view }, u: { x: d.user.x, y: d.user.y, z: d.user.z }, swoop: d.auto.swoop } : null; })()`);
  const shot = async (name, ms = 900) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), await wait(ms), await T.shot(path.join(SHOTS, name + ".png")));
  const venue = async (label) => {
    await T.js(`(() => {
      if (!document.querySelector(".mirage-settings")) __menu.brightness();
      [...document.querySelectorAll(".mirage-settings .m-seg button")].find((x) => x.textContent === ${JSON.stringify("@L")}).click();
      document.querySelectorAll(".mirage-settings").forEach((x) => x.remove());
      return 1;
    })()`.replace("@L", label));
    await wait(2200);
  };
  const tile = async (keepOpen) => {
    await big.hover();
    await T.click(".m-im-menubtn");
    await until(() => T.js(`!!document.querySelector("${IM} .m-im-3drow .m-beta")`), 2500, "3d: Kachel mit Beta im Menü „Mehr“");
    if (keepOpen) await shot("depth-menu-tile", 400);
    await T.click(".m-im-3drow");
    await T.js(`document.querySelector("${IM} .m-im-side-x")?.click(); 1`);
  };
  // freie Fläche (kein Knopf, kein Cover, keine Liedzeile) für die Maus
  // freie Fläche am linken (oder mit right am rechten) Rand: geprüft, dass dort kein Knopf, Cover, Text oder Menü liegt
  // (sonst würde das Ziehen dort Text markieren wie in jedem Browser)
  const free = (right) => T.js(`(() => {
    const W = innerWidth, H = innerHeight, xs = [60, 90, 120, 150, 40], ys = [0.3, 0.4, 0.5, 0.25];
    const pts = [];
    for (const y of ys) for (const x of xs) pts.push([${right ? "W - x" : "x"}, Math.round(H * y)]);
    for (const [x, y] of pts) {
      const t = document.elementFromPoint(x, y);
      if (t && !t.closest("button, a, input, label, [role=slider], [tabindex], .m-im-cover-wrap, .m-im-meta, .m-im-top, .m-im-controls, .m-im-extras, .m-im-line, .m-im-side")) return { x, y };
    }
    return null;
  })()`);
  const drag = async (p, dx, steps = 10, release = true) => {
    T.wc.sendInputEvent({ type: "mouseMove", x: p.x, y: p.y });
    T.wc.sendInputEvent({ type: "mouseDown", x: p.x, y: p.y, button: "left", clickCount: 1 });
    for (let i = 1; i <= steps; i++) {
      T.wc.sendInputEvent({ type: "mouseMove", x: p.x + (dx * i) / steps, y: p.y - i * 2, button: "left", modifiers: ["leftButtonDown"] });
      await wait(35);
    }
    if (release) T.wc.sendInputEvent({ type: "mouseUp", x: p.x + dx, y: p.y - steps * 2, button: "left", clickCount: 1 });
  };
  const up = (p, dx) => T.wc.sendInputEvent({ type: "mouseUp", x: p.x + dx, y: p.y - 20, button: "left", clickCount: 1 });
  const dbl = (p) => T.js(`document.elementFromPoint(${p.x}, ${p.y}).dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: ${p.x}, clientY: ${p.y} })); 1`);
  const wheel = (p, n) => T.js(`(() => { const t = document.elementFromPoint(${p.x}, ${p.y}); for (let i = 0; i < ${n}; i++) t.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true, cancelable: true, clientX: ${p.x}, clientY: ${p.y} })); return 1; })()`);
  await toMode("party");
  ok((await storedSettings()).party3d !== true, "3d: ab Werk aus");
  const rd = await depthRestDiff();
  console.log("    3d Ruhe gegen flach (Werte > 2 abweichend, größte Abweichung): " + Object.entries(rd).map(([k, r]) => `${k} ${r.rest[0]}/${r.rest[1]} (flach gegen flach ${r.ctl[0]}/${r.ctl[1]}, gefahren ${r.moved[0]})`).join(", "));
  for (const [k, r] of Object.entries(rd)) {
    // (praktisch gleich: höchstens ein paar Kantenpixel einer Rundung dürfen um wenige Stufen abweichen)
    // (Maßstab: zwei flache Bilder untereinander – was die schon abweicht, zählt nicht gegen die Tiefe)
    ok(r.rest[0] <= r.ctl[0] + 50 && r.rest[1] <= Math.max(8, r.ctl[1]), `3d: ${k} in Ruhe wie die flache Bühne (${r.rest[0]} Werte abweichend, bis ${r.rest[1]}; flach gegen flach ${r.ctl[0]}/${r.ctl[1]})`);
    ok(r.moved[0] > 2000, `3d: ${k} gefahren sichtbar anders (${r.moved[0]})`);
  }
  try {
    await tile(!!SHOTS);
    await until(async () => { const c = await cam(); return c && Number.isFinite(c.v.x) && c; }, 5000, "3d: Kamera läuft nach dem Einschalten");
    ok((await storedSettings()).party3d === true, "3d: Einstellung gespeichert");
    if (SHOTS) {
      await T.js(`__menu.brightness(); document.querySelector('.mirage-settings [data-key="party3d"]').closest(".m-row").scrollIntoView({ block: "center" }); 1`);
      await shot("depth-settings-row", 700);
      ok(await T.js(`!!document.querySelector('.mirage-settings [data-key="party3d"]').closest(".m-row").querySelector(".m-beta")`), "3d: Beta im Einstellungs-Dialog");
      await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    }
    // Eingabe: Ziehen dreht den Blick, Rad fährt heran, Doppelklick zurück
    const p = await free();
    ok(p, "3d: freie Fläche zum Ziehen");
    const c0 = await cam();
    await drag(p, 240);
    const c1 = await cam();
    ok(c1.u.x < c0.u.x - 0.2, "3d: Ziehen nach rechts schaut nach links: " + JSON.stringify([c0.u, c1.u]));
    ok((await T.js(`getSelection().toString()`)) === "", "3d: Ziehen markiert keinen Text");
    await wheel(p, 3);
    await wait(150);
    ok((await cam()).u.z > 0.2, "3d: Rad fährt heran");
    await dbl(p);
    await until(async () => { const c = await cam(); return Math.abs(c.u.x) < 0.02 && Math.abs(c.u.z) < 0.02; }, 4000, "3d: Doppelklick führt zurück");
    // 1.36 Spiel mit dem Raum: Zeiger ohne Taste lehnt den Blick an, Klick lässt die Gäste jubeln, Halten richtet einen
    // Verfolger aus (ohne den Blick zu drehen); nichts davon markiert Text
    T.wc.sendInputEvent({ type: "mouseMove", x: p.x + 30, y: p.y });
    T.wc.sendInputEvent({ type: "mouseMove", x: p.x, y: p.y });
    await until(async () => (await cam()).v.hx < -0.03, 3000, "3d: Blick lehnt sich zum Zeiger");
    T.wc.sendInputEvent({ type: "mouseDown", x: p.x, y: p.y, button: "left", clickCount: 1 });
    T.wc.sendInputEvent({ type: "mouseUp", x: p.x, y: p.y, button: "left", clickCount: 1 });
    await until(async () => (await cam()).v.ca >= 0, 2000, "3d: Klick – die Gäste jubeln");
    await wait(500);
    T.wc.sendInputEvent({ type: "mouseDown", x: p.x, y: p.y, button: "left", clickCount: 1 });
    await wait(600);
    for (let i = 1; i <= 6; i++) {
      T.wc.sendInputEvent({ type: "mouseMove", x: p.x + i * 25, y: p.y + i * 10, button: "left", modifiers: ["leftButtonDown"] });
      await wait(40);
    }
    await wait(300);
    const cs = await cam();
    ok(cs.v.sa > 0.5 && Math.abs(cs.u.x) < 0.02 && cs.v.sx > 0, "3d: Halten – Verfolger statt Umsehen: " + JSON.stringify({ sa: cs.v.sa, sx: cs.v.sx, u: cs.u }));
    ok(await T.js(`document.getElementById("mirage-immersive").classList.contains("m-depth-spot")`), "3d: Halten – Fadenkreuz");
    if (SHOTS) await shot("depth-spot", 200);
    T.wc.sendInputEvent({ type: "mouseUp", x: p.x + 150, y: p.y + 60, button: "left", clickCount: 1 });
    await until(async () => (await cam()).v.sa < 0.05, 4000, "3d: Loslassen – Verfolger aus");
    ok((await T.js(`getSelection().toString()`)) === "", "3d: Klick und Halten markieren keinen Text");
    // Knöpfe bleiben klickbar
    const was = await T.js(`__sp.now().playing`);
    await big.hover();
    await T.click(".m-im-play");
    await until(async () => (await T.js(`__sp.now().playing`)) !== was, 3000, "3d: Play-Knopf bleibt klickbar");
    await T.click(".m-im-play");
    await until(async () => (await T.js(`__sp.now().playing`)) === was, 3000, "3d: Play-Knopf zurück");
    // Größenwechsel: nichts stürzt ab, die Kamera läuft weiter
    for (let c = 0; c < 12; c++) {
      T.win.setContentSize(...[[1600, 900], [820, 620], [1280, 800], [2560, 1400]][c % 4]);
      await wait(250);
      ok(!T.gone, `3d: Renderer abgestürzt nach ${c + 1} Größenwechseln (${T.gone})`);
    }
    T.win.setContentSize(1280, 800);
    await wait(600);
    ok(Number.isFinite((await cam()).v.x), "3d: Kamera nach den Größenwechseln");
    // Menge deckt in jeder Kamerastellung die ganze Breite (die Bühne meldet über die Messung, wie weit jede Reihe
    // auf dem Bild reicht und wo ihr oberer Rand steht): ganz seitlich, hoch, tief, nah heran und im Schwung des Drops
    await T.js(`window.__mirageCov = null; window.__miragePerf = { venue: (d) => { if (d.stats?.rows) window.__mirageCov = d.stats; } }; 1`);
    const cover = async (what) => {
      await T.js(`window.__mirageCov = null; 1`);
      const c = await until(() => T.js(`window.__mirageCov`), 4000, "3d: Messung der Menge (" + what + ")");
      const rows = c.rows.filter(Boolean);
      ok(rows.length >= 1, "3d: Menge gezeichnet (" + what + "): " + JSON.stringify(c.rows));
      for (const [i, [x0, x1, top]] of rows.entries()) {
        ok(x0 <= c.vw * 0.02 && x1 >= c.vw * 0.98, `3d: Reihe ${i} deckt die Breite (${what}): ${x0}…${x1} von ${c.vw}`);
        ok(top < c.vh * 0.97, `3d: Reihe ${i} sichtbar (${what}): oberer Rand ${top} von ${c.vh}`);
      }
    };
    const p0 = await free();
    const hold = async (dx, dy, what) => {
      // (nach links ziehen: rechts anfangen, damit die Maus im Fenster bleibt)
      const p2 = dx < 0 ? await free(true) : p0;
      T.wc.sendInputEvent({ type: "mouseMove", x: p2.x, y: p2.y });
      T.wc.sendInputEvent({ type: "mouseDown", x: p2.x, y: p2.y, button: "left", clickCount: 1 });
      for (let i = 1; i <= 16; i++) {
        T.wc.sendInputEvent({ type: "mouseMove", x: p2.x + (dx * i) / 16, y: p2.y + (dy * i) / 16, button: "left", modifiers: ["leftButtonDown"] });
        await wait(30);
      }
      await wait(500);
      await cover(what);
      T.wc.sendInputEvent({ type: "mouseUp", x: p2.x + dx, y: p2.y + dy, button: "left", clickCount: 1 });
      await dbl(p0);
      await wait(1500);
    };
    await cover("Ruhe");
    await hold(-900, 0, "ganz links");
    await hold(900, 0, "ganz rechts");
    await hold(0, 500, "hoch");
    await hold(0, -500, "tief");
    await wheel(p0, 10);
    await wait(700);
    await cover("nah heran");
    await dbl(p0);
    await wait(1500);
    await T.js(`document.getElementById("mirage-immersive").__depth.auto.swoop = 0; 1`);
    await wait(900);
    await cover("Drop-Schwung");
    await T.js(`delete window.__miragePerf; 1`);
    // Bibliothek der Kamera-Einstellungen (E2E_3DSHOTS=1 mit E2E_SHOTS): jede Einstellung an einem passenden Ort,
    // Bild am Ende der Fahrt (Reißschwenk: mittendrin), in 1600 × 900 und 820 × 620; Menge deckt dabei die Breite
    if (SHOTS && process.env.E2E_3DSHOTS) {
      const LIB = [["sideL", "warehouse", "Lagerhalle"], ["sideR", "warehouse", "Lagerhalle"], ["dutchL", "warehouse", "Lagerhalle"], ["lowHero", "club", "Club"], ["hookIn", "club", "Club"],
        ["whipR", "club", "Club"], ["highWide", "festival", "Festival"], ["orbit", "festival", "Festival"], ["shoulder", "festival", "Festival"], ["flyThrough", "festival", "Festival"], ["pullBack", "beach", "Strand"]];
      for (const [w, h] of [[1600, 900], [820, 620]]) {
        T.win.setContentSize(w, h);
        await wait(700);
        let cur = "";
        for (const [id, k, l] of LIB) {
          if (k !== cur) {
            await venue(l);
            cur = k;
          }
          await T.js(`(() => { const d = document.getElementById("mirage-immersive").__depth; d.auto.freeze = true; d.auto.hold = false; return 1; })()`);
          await wait(1800);
          await T.js(`document.getElementById("mirage-immersive").__depth.force(${JSON.stringify(id)}, ${id.startsWith("dutch")}); 1`);
          const dur = { whipR: 0.3, hookIn: 8, pullBack: 8, highWide: 8, orbit: 8, sideL: 7, sideR: 7, flyThrough: 3 }[id] ?? 6;
          await wait(dur * 1000 + (id === "whipR" ? 0 : 900));
          await T.shot(path.join(SHOTS, `shot-${id}-${k}-${w}.png`));
        }
        await T.js(`(() => { const d = document.getElementById("mirage-immersive").__depth; d.auto.hold = false; return 1; })()`);
      }
    }
    if (SHOTS && !process.env.E2E_3DSHOTS) {
      const VEN = [["warehouse", "Lagerhalle"], ["club", "Club"], ["festival", "Festival"], ["beach", "Strand"], ["jazzbar", "Jazz-Bar"], ["desert", "Wüste"]];
      const pick = (process.env.E2E_3D || "").split(",").filter(Boolean);
      const pose = async (q0, dx, dy, name) => {
        const q = dx < 0 ? await free(true) : q0;
        T.wc.sendInputEvent({ type: "mouseMove", x: q.x, y: q.y });
        T.wc.sendInputEvent({ type: "mouseDown", x: q.x, y: q.y, button: "left", clickCount: 1 });
        for (let i = 1; i <= 14; i++) {
          T.wc.sendInputEvent({ type: "mouseMove", x: q.x + (dx * i) / 14, y: q.y + (dy * i) / 14, button: "left", modifiers: ["leftButtonDown"] });
          await wait(30);
        }
        await shot(name, 500);
        T.wc.sendInputEvent({ type: "mouseUp", x: q.x + dx, y: q.y + dy, button: "left", clickCount: 1 });
        await dbl(q0);
        await wait(1600);
      };
      for (const [w, h] of [[1600, 900], [820, 620]]) {
        T.win.setContentSize(w, h);
        await wait(700);
        const q = await free();
        for (const [k, l] of pick.length ? VEN.filter(([x]) => pick.includes(x)) : VEN) {
          await venue(l);
          // (Bilder in Ruhe und beim eigenen Fahren: die Musik fährt währenddessen nicht – a.freeze, nur für die Prüfung)
          await T.js(`document.getElementById("mirage-immersive").__depth.auto.freeze = true; 1`);
          await dbl(q);
          await shot(`depth-${k}-${w}-rest`, 2600);
          await pose(q, -Math.round(w * 0.45), 0, `depth-${k}-${w}-truckleft`);
          await pose(q, Math.round(w * 0.45), 0, `depth-${k}-${w}-truckright`);
          await pose(q, 0, Math.round(h * 0.35), `depth-${k}-${w}-high`);
          await pose(q, 0, -Math.round(h * 0.3), `depth-${k}-${w}-low`);
          await T.js(`(() => { const d = document.getElementById("mirage-immersive").__depth; d.auto.freeze = false; d.auto.swoop = 0; return 1; })()`);
          await shot(`depth-${k}-${w}-drop`, 2600);
          await wait(3800);
        }
      }
    }
    // ausschalten: keine Eingabe mehr (die Bühne zeichnet wie ohne Tiefe)
    T.win.setContentSize(1280, 800);
    await wait(500);
    await tile(false);
    await until(async () => (await storedSettings()).party3d === false, 3000, "3d: aus gespeichert");
    const q2 = await free(), before = (await cam()).u.x;
    await drag(q2, 200);
    ok(Math.abs((await cam()).u.x - before) < 1e-6, "3d: aus – Ziehen bewegt nichts mehr");
  } finally {
    if (!T.gone) {
      T.win.setContentSize(1280, 800);
      await T.js(`(() => { if (!document.querySelector(".mirage-settings")) __menu.brightness(); [...document.querySelectorAll(".mirage-settings .m-seg button")].find((x) => x.textContent === "Nach Genre")?.click(); const i = document.querySelector('.mirage-settings [data-key="party3d"]'); if (i?.checked) i.click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); return 1; })()`).catch(() => {});
    }
  }
  await wait(400);
}
CASES.push(["party-3d", party3d]);
CASES.push(["perf-menu", perfMenu]);
CASES.push(["idle-hidden", idleHidden]);
CASES.push(["soak-lite", soakLite]);
CASES.push(["photo-wall", photoWall]);
CASES.push(["settings-search", settingsSearch], ["settings-deps", settingsDeps], ["settings-merged", settingsMerged], ["settings-layout", settingsLayout], ["coach-once", coachOnce]);

// Notiz nach einem Spotify-Update (src/updnote.js): nie bei der ersten Installation, genau einmal nach einem
// Versionswechsel, beim nächsten Start mit derselben Version nicht mehr; fehlt etwas, sagt sie was. Eigenes,
// verstecktes und stummes Fenster mit eigenem Speicher; „Neustart“ heißt Seite neu laden.
async function updateNote() {
  const part = "e2e-updnote";
  session.fromPartition(part).webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(http|ws):\/\/(localhost|127\.0\.0\.1)|^data:|^blob:|^devtools:/.test(d.url) }));
  const W = new Win("Update", new BrowserWindow({ width: 1100, height: 760, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: false, contextIsolation: false, partition: part } }));
  W.wc.setFrameRate(12);
  brake(W.wc, THROTTLE_BIG, "Update");
  const note = () => W.js(`(() => {
    const n = document.querySelector(".m-updnote");
    return n && !n.classList.contains("is-gone") ? { text: n.innerText.replace(/\\s+/g, " "), warn: n.classList.contains("is-warn"), buttons: n.querySelectorAll(".m-updnote-btn").length } : null;
  })()`);
  // Mirage urteilt 9 s nach dem Start: bis 12 s darf keine Notiz kommen
  const none = async (what) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 12000 * SLOW) {
      const n = await note();
      ok(!n, `update-note: ${what} – trotzdem eine Notiz: ${JSON.stringify(n)}`);
      await wait(400);
    }
  };
  const restart = async (version) => {
    if (version) await W.js(`localStorage.setItem("e2e:spotifyVersion", ${JSON.stringify(version)}); 1`);
    const loaded = new Promise((r) => W.wc.once("did-finish-load", r));
    W.wc.reloadIgnoringCache();
    await loaded;
    await until(() => W.js(`!!window.__mirage`), 8000, "update-note: Mirage startet");
  };
  try {
    // erste Installation (Spotify 1.3.10 aus dem Nachbau): still, aber die Version ist gemerkt
    await W.win.loadURL(PAGE + "__theme");
    await until(() => W.js(`!!window.__mirage`), 8000, "update-note: Mirage startet");
    await none("erste Installation");
    ok((await W.js(`localStorage.getItem("mirage:updSeen")`)) === "1.3.10.2586", "update-note: die erste Version ist gemerkt");
    // Spotify-Update: einmal „läuft wie gewohnt“, mit Version, ohne Knöpfe, ohne zweite Meldung von Spicetify
    await restart("1.3.11.120.gabcdef123456");
    const n = await until(note, 15000, "update-note: Notiz nach dem Update");
    ok(n.text.includes("Spotify 1.3.11 erkannt") && n.text.includes("läuft wie gewohnt") && !n.warn && !n.buttons, "update-note: Entwarnung mit Version: " + n.text);
    ok(!(await W.js(`__sp.log.notes.filter((x) => x.msg.includes("1.3.11")).length`)), "update-note: keine zweite Meldung dazu");
    // schließen per Klick auf das X
    await W.click(".m-updnote-x");
    await until(async () => !(await note()), 2000, "update-note: X schließt die Notiz");
    ok(!W.errors.length, "update-note: Fehler in der Konsole:\n  " + W.errors.slice(0, 5).join("\n  "));
    // nächster Start mit derselben Version: still
    await restart();
    await none("zweiter Start mit derselben Version");
    ok(!W.errors.length, "update-note: Fehler in der Konsole:\n  " + W.errors.slice(0, 5).join("\n  "));
    // nächstes Update, und Spotify hat die Taktanalyse nicht mehr: sagt genau das, mit Hilfe und Diagnose
    await restart("1.3.12.7.g0123456789ab");
    await W.js(`delete Spicetify.getAudioData; 1`);
    const w = await until(note, 15000, "update-note: Notiz, wenn etwas fehlt");
    ok(w.warn && w.text.includes("Takt-Analyse") && w.buttons === 2, "update-note: sagt, was fehlt, mit zwei Knöpfen: " + w.text);
    ok(!w.text.includes("Lautstärke") && !w.text.includes("Warteschlange"), "update-note: nennt nur, was wirklich fehlt: " + w.text);
  } finally {
    W.win.destroy();
  }
}
CASES.push(["update-note", updateNote]);
// 1.27 views
CASES.push(["viz-styles", vizStyles], ["album-view", albumView], ["clock-view", clockView]);

// Party: der gewählte Visualizer-Stil ersetzt den Party-Kranz (Bühne, Licht und Funken bleiben). Funken und Licht
// sind zufällig – statt eines Pixel-Abdrucks zählt der Test die Zeichenbefehle je Bild (Canvas und Path2D) und
// vergleicht sie mit den Balken; das Rauschen zweier Balken-Messungen setzt die Schwelle.
async function vizParty() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("party");
  await T.js(`(() => {
    const ow = console.warn;
    window.__vizWarn = [];
    console.warn = (...a) => (String(a[0]).includes("Visualizer") && window.__vizWarn.push(String(a[1]?.stack || a[1])), ow.apply(console, a));
    1;
  })()`);
  const OPS = ["drawImage", "lineTo", "moveTo", "quadraticCurveTo", "arc", "roundRect", "rect", "stroke", "fill", "closePath", "clip"];
  // Zeichenbefehle je Bild über 1,2 s (Bilder = clearRect des Visualizer-Canvas)
  const measure = () => T.js(`new Promise((done) => {
    const ops = ${JSON.stringify(OPS)}, x = document.querySelector("${IM} .m-im-viz").getContext("2d"), n = {}, P = Path2D.prototype, keep = [];
    const hook = (o, m, proto) => {
      const f = o[m];
      if (typeof f !== "function") return;
      keep.push([o, m, proto ? f : null]);
      o[m] = function (...a) { n[m] = (n[m] || 0) + 1; return f.apply(this, a); };
    };
    ops.forEach((m) => { hook(x, m, false); hook(P, m, true); });
    hook(x, "clearRect", false);
    setTimeout(() => {
      for (const [o, m, f] of keep) f ? (o[m] = f) : delete o[m];
      const fr = n.clearRect || 0, out = { frames: fr };
      for (const m of ops) out[m] = fr ? Math.round((n[m] || 0) / fr) : 0;
      done(out);
    }, 1200);
  })`);
  const dist = (a, b) => Math.max(...OPS.map((m) => Math.abs(a[m] - b[m])));
  const STYLES = [["wave", "Welle"], ["dots", "Punkte"], ["particles", "Partikel"], ["line", "Linie"], ["bottom", "Balken unten"], ["tunnel", "3D-Tunnel"], ["galaxy", "Galaxie"], ["mountains", "Gebirge"], ["scope", "Oszilloskop"], ["shatter", "Zersplittertes Cover"], ["wavefield", "Wellenfeld"], ["coverdust", "Cover-Partikel"]];
  try {
    await pickViz("Balken");
    await until(async () => (await storedSettings()).vizStyle === "bars", 2000, "viz-party: Balken gewählt");
    await wait(600);
    const b1 = await measure(), b2 = await measure();
    ok(b1.frames > 5 && b2.frames > 5, "viz-party: der Party-Visualizer zeichnet: " + JSON.stringify(b1));
    const noise = dist(b1, b2), need = Math.max(24, noise * 2.5);
    console.log(`  balken: ${JSON.stringify(b1)} · rauschen ${noise} → schwelle ${need}`);
    for (const [key, label] of STYLES) {
      await pickViz(label);
      await until(async () => (await storedSettings()).vizStyle === key, 2000, `viz-party: „${label}“ gewählt`);
      await wait(700);
      ok((await T.js(`document.getElementById("mirage-immersive").dataset.mode`)) === "party", `viz-party ${key}: noch im Party-Modus`);
      const p = await measure();
      const d = dist(p, b1);
      console.log(`  ${key}: ${JSON.stringify(p)} · abstand ${d}`);
      ok(p.frames > 5, `viz-party ${key}: es kommen Bilder (${p.frames})`);
      ok(d > need, `viz-party ${key}: zeichnet anders als der Party-Kranz (Abstand ${d}, Schwelle ${need}): ${JSON.stringify(p)}`);
      const own = await T.js(`document.getElementById("mirage-immersive").classList.contains("is-shatter")`);
      ok(own === (key === "shatter" || key === "coverdust"), `viz-party ${key}: Cover-Stile zeichnen das Cover selbst (is-shatter: ${own})`);
    }
    const warns = await T.js(`window.__vizWarn`);
    ok(!warns.length, "viz-party: Fehler im Visualizer:\n  " + warns.slice(0, 3).join("\n  "));
    ok(!T.errors.length, "viz-party: Fehler in der Konsole:\n  " + T.errors.slice(0, 5).join("\n  "));
  } finally {
    await pickViz("Balken").catch(() => {});
    await until(async () => (await storedSettings()).vizStyle === "bars", 2000, "viz-party: zurück auf Balken").catch(() => {});
  }
  // (die Klasse folgt im nächsten Bild)
  await until(() => T.js(`!document.getElementById("mirage-immersive").classList.contains("is-shatter")`), 2000, "viz-party: Balken – das echte Cover ist wieder da");
}
CASES.push(["viz-party", vizParty]);

/* ---- Verspielter Liedtext-Stil: Inszenierungen und Wortbilder im echten Aufbau, Bewegung nur transform/opacity,
   Schriften erst mit dem Stil, Landung genau auf dem Einsatz, ♪ wippt, nichts wird von der Textfläche abgeschnitten */
// Wartezustände der Rezepte für die Beschnitt-Prüfung: dieselben Daten wie im Theme (src/lyricdeck.js, gebündelt)
let DECK = null, STYLE = null;
async function playfulLyrics() {
  DECK ||= require(path.join(ROOT, "tests", "unit", "load.js")).load("lyricdeck.js");
  STYLE ||= require(path.join(ROOT, "tests", "unit", "load.js")).load("lyricstyle.js");
  const setKey = async (k, on) => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="${k}"]')`), 2000, `playful: Schalter ${k}`);
    const was = await T.js(`document.querySelector('.mirage-settings input[data-key="${k}"]').checked`);
    if (was !== on) await T.js(`document.querySelector('.mirage-settings input[data-key="${k}"]').click(); 1`);
    await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    return was;
  };
  // Stärke über den Einstellungs-Dialog (nur sichtbar, solange der Stil an ist)
  const setLevel = async (lv) => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings [data-key="lyrPlayLevel"] button')`), 2000, "playful: Stärke-Wahl");
    await T.js(`document.querySelectorAll('.mirage-settings [data-key="lyrPlayLevel"] button')[${["subtle", "playful", "wild"].indexOf(lv)}].click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
  };
  const fontLink = () => T.js(`[...document.querySelectorAll('link[data-mirage="playful-fonts"]')].map((l) => l.href)`);
  const state = () => T.js(`(() => {
    const box = document.querySelector("${IM} .m-im-lyrics"), lines = [...box.querySelectorAll(".m-im-line")];
    const t = {}, cues = {};
    for (const l of lines) { const c = [...l.classList].find((x) => x.startsWith("is-t-")); if (c) t[c.slice(5)] = (t[c.slice(5)] || 0) + 1; }
    for (const w of box.querySelectorAll(".m-w")) for (const c of w.classList) if (c.startsWith("is-c-")) cues[c.slice(5)] = (cues[c.slice(5)] || 0) + 1;
    // laufende Animationen im Liedtext und welche Eigenschaften sie bewegen (Überblendungen nur an Wörtern und
    // Buchstaben – die Farb-Überblendung der Zeilen gehört zum Grund-Liedtext, nicht zum Stil)
    const anims = document.getAnimations().filter((a) => a.playState === "running" && box.contains(a.effect?.target) && (a.animationName || a.effect.target.matches?.(".m-w, .m-ch")));
    const props = new Set();
    for (const a of anims) for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
    return { on: box.classList.contains("is-playful"), n: lines.length, t, cues, running: anims.length, props: [...props], letters: box.querySelectorAll(".m-ch").length };
  })()`);
  ok(!(await fontLink()).length, "playful: Anzeige-Schriften geladen, obwohl der Stil aus ist");
  const kar = await setKey("karaoke", true);
  await setKey("lyrPlayful", true);
  try {
    // Schriften: erst jetzt, eine Anfrage an Google Fonts mit display=swap
    const links = await until(async () => { const l = await fontLink(); return l.length && l; }, 4000, "playful: Anzeige-Schriften werden geladen");
    ok(links.length === 1 && /^https:\/\/fonts\.googleapis\.com\/css2\?.*family=Oswald.*display=swap$/.test(links[0]), "playful: Schrift-Adresse " + links[0]);
    // Google Fonts ist im Test gesperrt: die echten Schriften (Outfit und die sechs Anzeige-Schriften, OFL/Apache, Latein,
    // Latein erweitert, Kyrillisch) liegen in tests/e2e/fonts und kommen als data:-Adressen dazu – so misst die
    // Beschnitt-Prüfung unten mit den echten Maßen statt mit Ausweich-Schriften
    const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
    const loaded = await T.js(`(async () => {
      const st = document.createElement("style");
      st.id = "e2e-fonts";
      st.textContent = ${JSON.stringify(fontCss)};
      document.head.append(st);
      const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
      await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
      return want.filter(([w, f]) => !document.fonts.check(w + ' 40px "' + f + '"', "Aa")).map(([, f]) => f);
    })()`);
    ok(!loaded.length, "playful: Schriften nicht geladen: " + loaded);
    for (const m of ["lyrics", "party"]) {
      await toMode(m);
      const s = await until(async () => { const x = await state(); return x.on && Object.keys(x.t).length >= 4 && x; }, 8000 * SLOW, `playful ${m}: Stil mit Inszenierungen`);
      ok(Object.keys(s.cues).length >= 2, `playful ${m}: Wortbilder im Fake-Liedtext (Feuer, Regen, Herz …): ${JSON.stringify(s.cues)}`);
      // ein paar Sekunden zusehen: nie mehr als eine Handvoll gleichzeitiger Animationen, nur erlaubte Eigenschaften
      let most = 0;
      for (let k = 0; k < 8; k++) {
        const x = await state();
        most = Math.max(most, x.running);
        for (const p of x.props) ok(["transform", "translate", "scale", "rotate", "opacity"].includes(p), `playful ${m}: bewegt „${p}“`);
        if (SHOTS) await T.shot(path.join(SHOTS, `playful-${m}-${k}.png`));
        await wait(400);
      }
      ok(most <= 60, `playful ${m}: ${most} Animationen gleichzeitig`);
      console.log(`  playful ${m}: ${s.n} Zeilen, Inszenierungen ${JSON.stringify(s.t)}, Wortbilder ${JSON.stringify(s.cues)}, Buchstaben ${s.letters}, höchstens ${most} Animationen`);
      await T.shot(path.join(OUT, `playful-${m}.png`));
      if (SHOTS) await T.shot(path.join(SHOTS, `playful-${m}.png`));
      if (m !== "lyrics") continue;
      // Anzeige-Schriften nehmen ungefähr den Platz der Liedtext-Schrift ein (echte Schriften, Regeln des Stils): eine
      // Zeile bricht nicht anders um, wenn die Schrift nachlädt. Zeile mit Rolle gegen dieselbe Zeile ohne
      const widths = await T.js(`(() => {
        const box = document.querySelector("${IM} .m-im-lyrics");
        const TX = ["Fire in the night we are dancing", "Burning love tonight HEARTBREAK", "Ça brûle, señor, über alles"];
        const meas = (cls, wcls) => {
          let sum = 0;
          for (const tx of TX) {
            const ln = document.createElement("div");
            ln.className = "m-im-line " + cls;
            ln.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;width:auto;padding:0";
            ln.innerHTML = '<span class="m-im-words">' + tx.split(" ").map((w) => '<span class="m-w ' + wcls + '">' + w + "</span>").join(" ") + "</span>";
            box.append(ln);
            sum += ln.getBoundingClientRect().width;
            ln.remove();
          }
          return sum;
        };
        const base = meas("is-p-verse", ""), out = {};
        for (const r of ["shout", "round", "serif", "mono", "wide", "marker"]) out[r] = Math.round((meas("is-p-verse is-f-" + r, "") / base) * 1000) / 1000;
        for (const r of ["wide", "marker"]) out[r + "-word"] = Math.round((meas("is-p-verse", "is-f-" + r) / base) * 1000) / 1000;
        return out;
      })()`);
      console.log(`  playful Schriftbreite gegenüber der Liedtext-Schrift: ${JSON.stringify(widths)}`);
      for (const [r, v] of Object.entries(widths)) ok(v >= 0.86 && v <= 1.12, `playful: Schrift ${r} nimmt ${v}× den Platz der Liedtext-Schrift ein`);
    }

    // Umschalten mitten im Song: „Keine Blitze“ (wie „Ruhig“ und weniger Bewegung) nimmt Buchstaben, Wortbilder und
    // Vorlauf sofort weg und gibt sie beim Ausschalten zurück – ohne den Liedtext neu zu laden; ebenso die Stärke
    {
      const live = () => T.js(`(() => {
        const box = document.querySelector("${IM} .m-im-lyrics"), ws = [...box.querySelectorAll(".m-w")];
        return { letters: box.querySelectorAll(".m-ch").length, cues: ws.filter((w) => [...w.classList].some((c) => c.startsWith("is-c-"))).length,
          pl: ws.filter((w) => w.style.getPropertyValue("--pl")).length, exits: [...box.querySelectorAll(".m-im-line")].filter((l) => l.style.getPropertyValue("--pxo")).length,
          keep: box.querySelector(".m-im-line[data-e2e-keep]") ? 1 : 0, subtle: box.classList.contains("is-lv-subtle") };
      })()`);
      await T.js(`document.querySelector("${IM} .m-im-lyrics .m-im-line").dataset.e2eKeep = "1"; 1`);
      const on = await live();
      ok(on.cues > 0 && on.pl > 0 && on.exits > 0, "playful umschalten: vorher bewegt " + JSON.stringify(on));
      const t0 = Date.now();
      const flash = await setKey("noFlash", true);
      let lastLive = null;
      const still = await until(async () => { const x = (lastLive = await live()); return !x.letters && !x.cues && !x.pl && !x.exits && x; }, 3000, "playful: „Keine Blitze“ stellt den Stil nicht sofort still")
        .catch((e) => { throw new Error(e.message + " – zuletzt: " + JSON.stringify(lastLive)); });
      const dt = Date.now() - t0;
      ok(still.keep === 1, "playful: „Keine Blitze“ lädt den Liedtext neu statt ihn neu zu malen");
      await setKey("noFlash", flash);
      // (gemalt wird in Häppchen, die Zeilen um die aktive zuerst: warten, bis alle wieder stehen)
      const back = await until(async () => { const x = await live(); return x.cues === on.cues && x.letters === on.letters && x; }, 4000, "playful: nach „Keine Blitze“ aus kommt die Bewegung nicht zurück");
      ok(back.letters === on.letters && back.cues === on.cues && back.keep === 1, "playful: nach dem Umschalten anders als vorher " + JSON.stringify([on, back]));
      await setLevel("subtle");
      const sub = await until(async () => { const x = await live(); return x.subtle && !x.letters && !x.exits && x; }, 3000, "playful: Stärke „Dezent“ wirkt nicht sofort");
      ok(sub.keep === 1, "playful: die Stärke lädt den Liedtext neu");
      await setLevel("playful");
      await until(async () => { const x = await live(); return !x.subtle && x.exits > 0 && x; }, 3000, "playful: zurück auf „Verspielt“");
      console.log(`  playful umschalten: „Keine Blitze“ an → still nach ≤ ${dt + 0} ms (Buchstaben ${on.letters} → 0, Wortbilder ${on.cues} → 0), aus → wieder bewegt, Stärke ohne Neuladen`);
      await T.js(`delete document.querySelector("${IM} .m-im-lyrics .m-im-line[data-e2e-keep]")?.dataset.e2eKeep; 1`);
    }

    // Landung genau auf dem Einsatz: an einigen Wörtern messen, wann .is-sung kommt (= Einsatz − Vorlauf --pl) und wie
    // das Wort im ersten Bild ab dem Einsatz dasteht – voll deckend, ohne Versatz, Drehung und Größe (Wörter mit Akzent
    // dürfen ab dem Einsatz schon wachsen: sie zählen nur bei der Deckkraft)
    const timing = await T.js(`new Promise((done) => {
      const box = document.querySelector("${IM} .m-im-lyrics"), out = [];
      const mo = new MutationObserver((recs) => {
        for (const r of recs) {
          const w = r.target;
          if (!w.classList?.contains("m-w") || !w.classList.contains("is-sung") || w.dataset.e2eSeen) continue;
          w.dataset.e2eSeen = "1";
          const t0 = performance.now(), pl = parseFloat(getComputedStyle(w).getPropertyValue("--pl")) || 0;
          const acc = !!getComputedStyle(w).getPropertyValue("--pac").trim() || w.classList.contains("is-p-held");
          const step = () => {
            // inzwischen neu aufgebaut (Analyse kam nach, Songwechsel): nicht messbar
            if (!w.isConnected) return;
            const el = performance.now() - t0;
            if (el < pl) return requestAnimationFrame(step);
            // Chromium startet die Überblendung erst mit dem nächsten Bild (im Test 24 Bilder/s): ein Bild später messen –
            // das Theme löst dafür LEAD_PAD früher aus, in echt (60 Hz) landet das Wort so auf dem Einsatz
            if (!step.once) return (step.once = true), requestAnimationFrame(step);
            const cs = getComputedStyle(w), fs = parseFloat(cs.fontSize) || 16;
            const tr = (cs.translate === "none" ? "0px 0px" : cs.translate).split(" ").map(parseFloat);
            const sc = cs.scale === "none" ? 1 : Math.max(...cs.scale.split(" ").map(Number));
            const rot = cs.rotate === "none" ? 0 : parseFloat(cs.rotate);
            let op = 1;
            for (let e = w; e && e !== box; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
            const chOp = Math.min(1, ...[...w.querySelectorAll(".m-ch")].map((c) => Number(getComputedStyle(c).opacity)));
            out.push({ text: w.textContent, pl, late: Math.round(el - pl), op: Number(cs.opacity), chOp, lineOp: op, tx: Math.abs(tr[0] || 0) / fs, ty: Math.abs(tr[1] || 0) / fs, sc, rot, tf: cs.transform, acc, t: [...(w.closest(".m-im-line")?.classList || [])].find((c) => c.startsWith("is-t-")) });
          };
          requestAnimationFrame(step);
        }
      });
      mo.observe(box, { subtree: true, attributes: true, attributeFilter: ["class"] });
      setTimeout(() => { mo.disconnect(); box.querySelectorAll("[data-e2e-seen]").forEach((x) => delete x.dataset.e2eSeen); done(out); }, 7000);
    })`);
    ok(timing.length >= 6, "playful Takt: zu wenige Wörter gemessen: " + timing.length);
    for (const x of timing) {
      ok(x.op >= 0.95 && x.chOp >= 0.95, `playful Takt: „${x.text}“ (${x.t}) auf dem Einsatz erst ${x.op.toFixed(2)}/${x.chOp.toFixed(2)} deckend`);
      if (!x.acc) {
        // „in Ruhe“ mit Toleranz: auf langsamen Rechnern (CI) liegt der Messpunkt ein, zwei Bilder später – ein Rest von
        // ~1° Drehung um die Hochachse (matrix3d, Spiegel-/Kipp-Auftritte) sieht man nicht und ist kein Zuspätkommen
        const flat = (x.tf.match(/matrix(?:3d)?\(([^)]*)\)/)?.[1] || "").split(",").map(Number);
        const ident = x.tf === "none" || (flat.length === 6 ? [1, 0, 0, 1, 0, 0] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).every((v, i) => i >= 12 || Math.abs((flat[i] ?? v) - v) <= 0.03);
        ok(x.tx <= 0.03 && x.ty <= 0.03 && Math.abs(x.sc - 1) <= 0.03 && Math.abs(x.rot) <= 1.5 && ident, `playful Takt: „${x.text}“ (${x.t}) auf dem Einsatz nicht in Ruhe: ${JSON.stringify(x)}`);
      }
    }
    console.log(`  playful Takt: ${timing.length} Wörter auf dem Einsatz gelandet (Vorlauf ${[...new Set(timing.map((x) => x.pl))].join("/")} ms, Bild bis ${Math.max(...timing.map((x) => x.late))} ms später gemessen)`);

    // ♪ in der Instrumental-Lücke wippt im Takt – mit „Ruhig“ steht es still
    // (an den Anfang einer langen Zeile springen: sonst wechselte während der Messung die Zeile – der ♪ war dann
    // nicht mehr die aktive Zeile und stand still; daran scheiterte der Test gelegentlich)
    const note = await T.js(`(async () => {
      const lines = [...document.querySelectorAll("${IM} .m-im-line")];
      const k = lines.findIndex((l, i) => i > 1 && lines[i + 1] && Number(lines[i + 1].dataset.t) - Number(l.dataset.t) >= 2500);
      Spicetify.Player.seek(Number(lines[k].dataset.t) + 80);
      for (let w = 0; w < 40 && !lines[k].classList.contains("is-active"); w++) await new Promise((r) => setTimeout(r, 50));
      const line = lines[k];
      const had = line.className, txt = line.innerHTML;
      line.className = "m-im-line is-active is-p-note";
      line.textContent = "♪";
      await new Promise((r) => setTimeout(r, 250));
      // im Takt gesetzt (Web-Animation je Schlag, aus der Songuhr): über 0,6 s mehrere verschiedene Lagen
      const run = async () => {
        const seen = new Set();
        for (let k = 0; k < 14; k++) {
          const cs = getComputedStyle(line);
          seen.add(cs.rotate + "|" + cs.translate);
          await new Promise((r) => setTimeout(r, 45));
        }
        return seen.size > 3;
      };
      const moving = await run();
      document.documentElement.classList.add("mirage-calm");
      await new Promise((r) => setTimeout(r, 100));
      const calm = await run();
      document.documentElement.classList.remove("mirage-calm");
      line.className = had;
      line.innerHTML = txt;
      return { moving, calm };
    })()`);
    ok(note.moving, "playful: ♪ wippt nicht im Takt");
    ok(!note.calm, "playful: ♪ wippt trotz „Ruhig“");

    // Größe in Party: die aktive Zeile ist im verspielten Stil mindestens so groß wie im normalen (kurze Zeile, wie
    // eine echte – dieselbe Zeile, nur die Klasse des Stils umgeschaltet)
    for (const [w, h] of [[1600, 900], [820, 620]]) {
      T.win.setContentSize(w, h);
      await toMode("party");
      await wait(600);
      const sz = await T.js(`(async () => {
        const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
        const ln = box.querySelector(".m-im-line.is-active") || box.querySelector(".m-im-line");
        const had = { cls: ln.className, html: ln.innerHTML };
        ln.className = "m-im-line is-active is-p-verse is-t-rise " + ${JSON.stringify(STYLE.lenClass("Hold me close tonight"))};
        ln.innerHTML = '<span class="m-im-words"><span class="m-w">Hold</span> <span class="m-w">me</span> <span class="m-w">close</span> <span class="m-w">tonight</span></span>';
        const meas = async (on) => {
          box.classList.toggle("is-playful", on);
          im.classList.toggle("is-plyr", on);
          await new Promise((r) => setTimeout(r, 400));
          return { fs: parseFloat(getComputedStyle(ln).fontSize), w: Math.round([...ln.querySelectorAll(".m-w")].reduce((a, x) => a + x.getBoundingClientRect().width, 0)) };
        };
        const p = await meas(true), n = await meas(false);
        await meas(true);
        ln.className = had.cls;
        ln.innerHTML = had.html;
        return { p, n };
      })()`);
      console.log(`  playful Größe Party ${w}×${h}: verspielt ${sz.p.fs} px (${sz.p.w} px breit), normal ${sz.n.fs} px (${sz.n.w} px)`);
      ok(sz.p.fs >= 0.95 * sz.n.fs, `playful: Party ${w}×${h} kleiner als normal: ${sz.p.fs} gegen ${sz.n.fs} px`);
    }
    T.win.setContentSize(1280, 800);
    await wait(400);

    // Nie abgeschnitten: jedes Rezept (Stärke „Wild“) mit kurzen, langen, riesigen und kursiven Zeilen in Liedtext, Mix
    // und Party bei schmalem und breitem Fenster. Die Zeile wird in die übernächste Zeile geschrieben und angesprungen
    // (so platziert der echte Ablauf sie), dann landen alle Wörter; über die Akzente hinweg liegt jedes Wort in der
    // Textfläche (±1 px), im Fenster und außerhalb des Ausblend-Rands
    await setLevel("wild");
    const TEXTS = [
      ["Fire!"],
      "We are dancing in the pouring rain tonight until the morning light comes".split(" "),
      ["set", "my", "HEARTBREAKING", "soul"],
      ["jiggly", "gypsy", "quay", "glyphs"],
      ["Fly", "away", "now"],
      ["We", "set", "the", "night", "on", "fire"],
      // [1.35] bricht in Party in zwei, drei Reihen um; jedes dritte Wort groß gesetzt (is-e2e-loud)
      "Hold me close before the night is gone again".split(" "),
    ];
    const FONTS = ["", "shout", "serif", "mono", "wide", "marker", "round"];
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    // extra: Bogen des Songs (großer Moment, Steigerung, Antwort) statt Teil und Schrift aus k
    // st: zusätzliche Variablen der Zeile (Satz der Handschrift, lyrichand.js)
    const lineHtml = (t, k, extra, st) => {
      const R = DECK.RECIPES[t];
      const loud = /is-e2e-loud/.test(extra || "");
      let texts = loud ? TEXTS[6] : R.L ? TEXTS[4] : t === "key" ? TEXTS[2] : extra ? TEXTS[5] : TEXTS[k % 4];
      const lead = DECK.leadOf(t), n = texts.length, keyAt = t === "key" ? 2 : -1;
      const ws = texts.map((tx, i) => {
        const cls = ["m-w"], v = { "--pl": lead + "ms" };
        // (wie planPlayful: das riesige Schlüsselwort stößt nicht nach)
        const acc = i === keyAt && R.acc === "pop" ? "" : R.acc;
        if (acc) (v["--pac"] = "m-a-" + acc), (v["--pad"] = DECK.ACCENTS[acc] + "ms");
        if (i === keyAt) cls.push("is-p-key"), (v["--pk"] = "2.4"), (v["--pkn"] = String(tx.length));
        if (loud && i % 3 === 1) cls.push("is-p-loud"), (v["--pz"] = "1.3");
        if (i === n - 1 && !R.L) cls.push("is-p-cue", ["is-c-float", "is-c-fall", "is-c-spin", "is-c-shake"][k % 4]);
        let inner = esc(tx);
        if (R.L) {
          cls.push("is-split");
          v["--cn"] = String(tx.length);
          inner = DECK.letterPoses(t, tx, { k: i, n, dir: 1, amp: 1.5, seed: "e2e", lead }).map((c, ci) => `<span class="m-ch" style="--ci:${ci};--ld:${c.ld}ms;${Object.entries(c.vars).map(([a, b]) => a + ":" + b).join(";")}">${esc(c.ch)}</span>`).join("");
        } else Object.assign(v, DECK.poseVars(DECK.wordPose(t, { k: i, n, dir: k % 2 ? 1 : -1, amp: 1.5, len: tx.length, key: i === keyAt, seed: "e2e" })));
        return `<span class="${cls.join(" ")}" style="${esc(Object.entries(v).map(([a, b]) => a + ":" + b).join(";"))}">${inner}</span>`;
      });
      const sect = ["is-p-chorus", "is-p-verse", "is-p-bridge"][k % 3];
      const font = FONTS[k % FONTS.length];
      const cls = (extra ? ["m-im-line", "is-t-" + t, extra, R.ln ? "is-l-" + R.ln : "", STYLE.lenClass(texts.join(" "))] : [STYLE.lenClass(texts.join(" ")), "m-im-line", "is-t-" + t, sect, R.ln ? "is-l-" + R.ln : "", font ? "is-f-" + font : "", k % 5 === 0 ? "is-p-shout" : ""]).filter(Boolean).join(" ");
      return { cls, html: `<span class="m-im-words">${ws.join(" ")}</span>`, style: extra ? "--pbu:1;--prd:700ms;--pxo:m-x-up" + (/is-p-rep/.test(extra) ? ";--prz:1.1" : "") + (st ? ";" + st : "") : "" };
    };
    const fails = [];
    let checked = 0;
    // die Gleitfahrt der Textfläche (0,8 s) hier abschalten: die Zeile steht sofort dort, wo der Ablauf sie hinstellt
    await T.js(`(() => { const st = document.createElement("style"); st.id = "e2e-noglide"; st.textContent = "#mirage-immersive .m-im-lyrics-inner { transition: none !important }"; document.head.append(st); return 1; })()`);
    for (const [w, h] of [[820, 620], [1600, 900]]) {
      T.win.setContentSize(w, h);
      await wait(500);
      // (Mix nur im schmalen Fenster: im breiten hat es dieselbe Spalte wie Liedtext – mit den neuen Rezepten lief der
      // Fall sonst über sein Zeitlimit)
      for (const m of (process.env.E2E_CLIP || (w < 1000 ? "lyrics,mix,party" : "lyrics,party")).split(",")) {
        await toMode(m);
        const SPECS = DECK.TREATMENTS.map((t, k) => [t, k, ""]).concat([
          ["slam", 0, "is-p-chorus is-p-big is-p-moment"], ["stamp", 1, "is-p-chorus is-p-big is-p-moment is-f-shout"], ["zoom", 2, "is-p-chorus is-p-big is-p-moment is-f-wide"],
          ["rise", 3, "is-p-verse is-p-build is-p-riser"], ["conveyor", 4, "is-p-verse is-p-resp"], ["hop", 5, "is-p-verse is-p-resp is-f-marker"],
          // letzter Refrain (größer gesetzt) und direkt wiederholte Zeile auf ihrer größten Stufe – auch beides zusammen
          ["bars", 6, "is-p-chorus is-p-last"], ["stamp", 7, "is-p-chorus is-p-last is-p-rep is-f-shout"], ["fan", 8, "is-p-verse is-p-rep"],
          // [1.35] Satz der Handschriften: Metal (schwer, gesperrt, Großbuchstaben), Rock (schräg, enge Schrift), Hymne
          // (rund, größer), Ballade (Serifen, größer, leichter), Elektronisch (breite Schrift in Großbuchstaben)
          ["slam", 9, "is-p-chorus is-p-hd-metal is-p-hw is-p-htr is-p-up", "--phw:900;--pht:0.035em;--prz:0.92"], ["stamp", 10, "is-p-chorus is-p-hd-rock is-p-hsl is-f-shout", "--phs:italic"],
          ["hop", 11, "is-p-chorus is-p-hd-anthem is-f-round is-p-last", "--prz:1.07"], ["glow", 12, "is-p-chorus is-p-hd-ballad is-f-serif", "--prz:1.06"],
          ["zoom", 13, "is-p-chorus is-p-hd-grid is-f-wide is-p-up", "--prz:0.92"], ["drop", 14, "is-p-verse is-p-hd-metal is-p-hw is-p-htr", "--phw:900;--pht:0.035em"],
          // [1.35] mehrere Reihen mit groß gesetzten Wörtern: passen aktiv ganz in den deckenden Bereich (--pfit)
          ["rise", 15, "is-p-chorus is-e2e-loud"], ["stamp", 16, "is-p-verse is-e2e-loud is-f-shout is-p-hsl", "--phs:italic"], ["glow", 17, "is-p-chorus is-e2e-loud is-f-serif is-p-last", "--prz:1.06"],
        ]);
        for (const [t, k, extra, st] of SPECS) {
          const spec = lineHtml(t, k, extra, st);
          // übernächste Zeile umschreiben und anspringen
          const at = await T.js(`(() => {
            const lines = [...document.querySelectorAll("${IM} .m-im-line")];
            let i = lines.findIndex((l) => l.classList.contains("is-active"));
            if (i < 0 || i + 2 >= lines.length - 2) i = 2;
            const ln = lines[i + 2];
            ln.className = ${JSON.stringify(spec.cls)};
            if (${JSON.stringify(spec.style)}) ln.style.cssText += ";" + ${JSON.stringify(spec.style)};
            ln.innerHTML = ${JSON.stringify(spec.html)};
            ln.dataset.e2eClip = "1";
            // [1.35] wie eine frisch gemalte Zeile: die Einpassung (ganze Wörter, wordfit.js: __wfk; ganze Reihen, --pfit)
            // gilt für den alten Inhalt – sonst stünde ein riesiges Schlüsselwort uneingepasst breiter als die Textfläche
            // (der echte Ablauf malt Zeilen neu und meldet das: wfit.bump)
            ln.__wfk = "";
            ln.__fit = "";
            ln.style.removeProperty("--pfit");
            Spicetify.Player.seek(Number(ln.dataset.t) + 250);
            return i + 2;
          })()`);
          await until(() => T.js(`!!document.querySelectorAll("${IM} .m-im-line")[${at}]?.classList.contains("is-active")`), 3000, `beschnitt ${m} ${t}: Zeile wird aktiv`);
          const r = await T.js(`(async () => {
            const box = document.querySelector("${IM} .m-im-lyrics"), ln = document.querySelectorAll("${IM} .m-im-line")[${at}];
            ln.querySelectorAll(".m-w").forEach((x) => x.classList.add("is-sung"));
            const party = document.getElementById("mirage-immersive").dataset.mode === "party";
            const bad = [];
            // erst warten, bis die Zeile in der Mitte angekommen ist (der Bildlauf dauert auf langsamen Rechnern länger –
            // in CI maß der Fall sonst eine Zeile mitten im Lauf, über dem Ausblend-Rand): die Liste (.m-im-lyrics-inner,
            // verschoben per transform) ruht über 3 Proben – die Zeile selbst nicht, ihre Akzente bewegen sie weiter
            const inner = box.querySelector(".m-im-lyrics-inner");
            for (let i = 0, still = 0, y0 = NaN; i < ${Math.round(40 * SLOW)} && still < 3; i++) {
              await new Promise((res) => setTimeout(res, 50));
              const y = inner.getBoundingClientRect().top;
              still = Math.abs(y - y0) < 0.5 ? still + 1 : 0;
              y0 = y;
            }
            // Landung abwarten, dann über die Akzente hinweg zweimal messen
            for (const dt of [240, 260]) {
              await new Promise((res) => setTimeout(res, dt));
              const b = box.getBoundingClientRect();
              const fadeTop = b.top + b.height * (party ? 0.18 : 0.16), fadeBot = b.top + b.height * (party ? 0.82 : 0.8);
              let top = Infinity, bot = -Infinity;
              const pad0 = parseFloat(getComputedStyle(ln.querySelector(".m-w")).fontSize) * 0.26;
              for (const w of ln.querySelectorAll(".m-w")) {
                const q = w.getBoundingClientRect();
                top = Math.min(top, q.top);
                // (Karaoke-Polster unten je Wort in seiner eigenen Größe: das riesige Schlüsselwort hat ein größeres – stand es
                // auf der letzten Reihe, zählte sonst ein Teil seines leeren Polsters als Glyphe)
                bot = Math.max(bot, q.bottom - parseFloat(getComputedStyle(w).fontSize) * 0.26 + pad0);
                if (q.left < b.left - 1 || q.right > b.right + 1 || q.top < b.top - 1 || q.bottom > b.bottom + 1) bad.push("Textfläche „" + w.textContent + "“ " + [q.left, q.top, q.right, q.bottom].map(Math.round) + " / " + [b.left, b.top, b.right, b.bottom].map(Math.round));
                if (q.left < -1 || q.top < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1) bad.push("Fenster „" + w.textContent + "“");
              }
              // Glyphen (ohne das Karaoke-Polster unten) im deckenden Bereich der Maske
              const pad = parseFloat(getComputedStyle(ln.querySelector(".m-w")).fontSize) * 0.26;
              if (top < fadeTop - 2 || bot - pad > fadeBot + 2) bad.push("Ausblend-Rand " + [Math.round(top), Math.round(bot - pad)] + " / " + [Math.round(fadeTop), Math.round(fadeBot)]);
            }
            return [...new Set(bad)];
          })()`);
          checked++;
          // Sichtprüfung der neueren Rezepte und Bogen-Zeilen (gelandet, mitten im Akzent)
          if (SHOTS && w === 1600 && m !== "mix" && (extra ? /is-p-last|is-p-rep/.test(extra) : ["fan", "bars", "volley", "count", "aside", "track", "zip"].includes(t))) await T.shot(path.join(SHOTS, `playful-${m}-${t}${extra ? "-arc" + k : ""}.png`));
          if (r.length) fails.push(`${w}×${h} ${m} ${t}${extra ? " (" + extra + ")" : ""}: ${r.slice(0, 2).join("; ")}`);
        }
        console.log(`  playful Beschnitt ${w}×${h} ${m}: ${fails.length} Funde bisher`);
      }
    }
    // Nie übereinander: Wörter setzen wie im echten Ablauf nacheinander ein (alle 110 ms eins); Bild für Bild während
    // Auftritt und Abgang – kein Wort der aktiven Zeile überdeckt sich mit einem (sichtbaren) Wort der Zeile davor
    // (abgehend) oder danach (kommend), und ein eben landendes Wort schiebt sich nicht über ein schon gelandetes
    const over = [];
    let sampled = 0;
    T.win.setContentSize(1600, 900);
    await wait(400);
    for (const m of ["lyrics", "party"]) {
      await toMode(m);
      for (let k = 0; k < DECK.TREATMENTS.length; k++) {
        const t = DECK.TREATMENTS[k], spec = lineHtml(t, k);
        const at = await T.js(`(() => {
          const lines = [...document.querySelectorAll("${IM} .m-im-line")];
          let i = lines.findIndex((l) => l.classList.contains("is-active"));
          if (i < 0 || i + 2 >= lines.length - 2) i = 2;
          const ln = lines[i + 2];
          ln.className = ${JSON.stringify(spec.cls)};
          ln.innerHTML = ${JSON.stringify(spec.html)};
          Spicetify.Player.seek(Number(ln.dataset.t) + 250);
          return i + 2;
        })()`);
        await until(() => T.js(`!!document.querySelectorAll("${IM} .m-im-line")[${at}]?.classList.contains("is-active")`), 3000, `überdeckung ${m} ${t}: Zeile wird aktiv`);
        const r = await T.js(`new Promise((done) => {
          const lines = document.querySelectorAll("${IM} .m-im-line"), ln = lines[${at}];
          const prev = [...(lines[${at} - 1]?.querySelectorAll(".m-w") || [])], next = [...(lines[${at} + 1]?.querySelectorAll(".m-w") || [])];
          const ws = [...ln.querySelectorAll(".m-w")];
          ws.forEach((w) => w.classList.remove("is-sung"));
          const t0 = performance.now(), sungAt = new Map(), bad = new Set();
          let n = 0;
          const op = (e) => { let o = 1; for (let x = e; x && x !== ln.parentElement; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; };
          const hit = (a, b) => { const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); return x > 3 && y > 3 ? x * y : 0; };
          // Glyphen-Fläche: ohne Karaoke-Polster (0,1 em oben, 0,26 em unten) und ohne den leeren Raum über den Versalien
          // ([1.35] ohne das Polster der Malfläche links und rechts – es wird fürs Layout von negativen Rändern aufgehoben
          // und gehört nicht zur Glyphen-Fläche; in der Lage skaliert, darum anteilig an der gemessenen Breite)
          const box = (w) => { const q = w.getBoundingClientRect(), cs = getComputedStyle(w), f = parseFloat(cs.fontSize) || 16, k = q.width / (w.offsetWidth || q.width || 1); return { left: q.left + (parseFloat(cs.paddingLeft) || 0) * k, right: q.right - (parseFloat(cs.paddingRight) || 0) * k, top: q.top + 0.3 * f, bottom: q.bottom - 0.28 * f }; };
          const step = () => {
            const now = performance.now() - t0;
            ws.forEach((w, k) => { if (now >= k * 110 && !sungAt.has(w)) { w.classList.add("is-sung"); sungAt.set(w, now); } });
            n++;
            const cur = ws.map((w) => ({ w, r: box(w), o: op(w), landed: sungAt.has(w) && now - sungAt.get(w) > (parseFloat(getComputedStyle(w).getPropertyValue("--pl")) || 0) + 60 }));
            for (const a of cur) {
              if (a.o < 0.3) continue;
              for (const o of [...prev, ...next]) {
                if (op(o) < 0.3) continue;
                if (hit(a.r, box(o))) bad.add("Nachbarzeile: „" + a.w.textContent + "“ über „" + o.textContent + "“");
              }
              for (const b of cur) {
                if (a === b || !b.landed || a.landed || a.o < 0.6) continue;
                const h = hit(a.r, b.r), small = Math.min((a.r.right - a.r.left) * (a.r.bottom - a.r.top), (b.r.right - b.r.left) * (b.r.bottom - b.r.top));
                if (h > 0.2 * small) bad.add("„" + a.w.textContent + "“ landet über „" + b.w.textContent + "“");
              }
            }
            if (now < ws.length * 110 + 400) requestAnimationFrame(step);
            else done({ bad: [...bad], n });
          };
          requestAnimationFrame(step);
        })`);
        sampled += r.n;
        if (r.bad.length) over.push(`${m} ${t}: ${r.bad.slice(0, 2).join("; ")}`);
      }
    }
    console.log(`  playful Überdeckung: ${DECK.TREATMENTS.length} Rezepte × Liedtext/Party, ${sampled} Bilder geprüft, ${over.length} Funde`);
    if (over.length) console.log("    " + over.join("\n    "));
    ok(!over.length, "playful: Wörter überdecken sich:\n    " + over.slice(0, 12).join("\n    "));
    await T.js(`document.getElementById("e2e-noglide")?.remove(); 1`);
    T.win.setContentSize(1280, 800);
    await wait(400);
    console.log(`  playful Beschnitt: ${checked} Zeilen (${DECK.TREATMENTS.length} Rezepte + 9 Bogen-Zeilen + 6 Zeilen im Satz der Handschriften × Liedtext/Mix/Party bei 820 px, Liedtext/Party bei 1600 px), ${fails.length} abgeschnitten`);
    if (fails.length) console.log("    " + fails.join("\n    "));
    ok(!fails.length, "playful: abgeschnitten:\n    " + fails.slice(0, 12).join("\n    "));

    // Taste V: schaltet den Stil live um – derselbe Liedtext bleibt stehen (keine Zeile neu gebaut), mit Meldung,
    // und zurück sind die gemalten Inszenierungen sofort wieder da
    await toMode("lyrics");
    {
      const look = () => T.js(`(() => {
        const box = document.querySelector("${IM} .m-im-lyrics");
        return { on: box.classList.contains("is-playful"), keep: box.querySelector(".m-im-line[data-e2e-keep]") ? 1 : 0, t: box.querySelectorAll('.m-im-line[class*="is-t-"]').length };
      })()`);
      await T.js(`document.querySelector("${IM} .m-im-lyrics .m-im-line").dataset.e2eKeep = "1"; window.__e2eToasts = []; const sn = Spicetify.showNotification; Spicetify.showNotification = (m, ...r) => (__e2eToasts.push(m), sn?.(m, ...r)); 1`);
      // gemalt wird in Häppchen: warten, bis alle Zeilen ihre Inszenierung haben (zweimal gleich gezählt)
      let before = await look();
      for (let k = 0; k < 20; k++) {
        await wait(400);
        const x = await look();
        if (x.t === before.t && x.t > 0) break;
        before = x;
      }
      ok(before.on && before.t > 0, "playful V: vorher an " + JSON.stringify(before));
      await T.js(`__sp.press("KeyV"); 1`);
      const off = await until(async () => { const x = await look(); return !x.on && x; }, 2000, "playful: Taste V schaltet den Stil nicht aus");
      ok(off.keep === 1, "playful: Taste V lädt den Liedtext neu");
      await T.js(`__sp.press("KeyV"); 1`);
      const on = await until(async () => { const x = await look(); return x.on && x; }, 3000, "playful: Taste V schaltet den Stil nicht wieder an");
      ok(on.keep === 1 && on.t === before.t, "playful: nach V an/aus anders als vorher " + JSON.stringify([before, on]));
      const toasts = await T.js(`__e2eToasts.slice()`);
      ok(toasts.length === 2 && toasts[0] !== toasts[1], "playful: Taste V ohne Meldung " + JSON.stringify(toasts));
      // die Tastenhilfe nennt V
      await T.js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true })); 1`);
      const help = await until(() => T.js(`[...document.querySelectorAll("${IM} .m-im-keys-box kbd")].map((k) => k.textContent)`).then((k) => k.length && k), 2000, "playful: Tastenhilfe");
      ok(help.includes("V"), "playful: Tastenhilfe ohne V");
      await T.js(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "?", bubbles: true })); delete document.querySelector("${IM} .m-im-line[data-e2e-keep]")?.dataset.e2eKeep; 1`);
      console.log(`  playful Taste V: aus → an ohne Neuladen (${before.t} Zeilen mit Inszenierung), Meldungen ${JSON.stringify(toasts)}`);
    }

    // schnelle Stelle (Zeilen alle 450 ms): jedes Wort auf seinem Einsatz voll deckend, und wenn die nächste Zeile
    // dran ist, läuft an der eben gesungenen keine Bewegung mehr (außer ihrem kurzen Abgang)
    await T.js(`__sp.playSpecial("fast"); 1`);
    await until(() => T.js(`(() => { const l = document.querySelectorAll("${IM} .m-im-lyrics.is-playful .m-im-line[class*='is-t-']"); return l.length > 40; })()`), 8000 * SLOW, "playful schnell: Liedtext mit Stil");
    await T.js(`Spicetify.Player.seek(9000); 1`);
    await wait(900);
    const fast = await T.js(`new Promise((done) => {
      const box = document.querySelector("${IM} .m-im-lyrics"), words = [], lines = [];
      let prev = null;
      const mo = new MutationObserver((recs) => {
        for (const r of recs) {
          const n = r.target;
          if (n.classList?.contains("m-im-line") && n.classList.contains("is-active") && n !== prev) {
            // die Zeile davor: welche Bewegungen laufen noch, wenn diese dran ist (eine Bildrate später)
            const was = prev;
            prev = n;
            if (was) requestAnimationFrame(() => {
              const left = was.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && !/^m-x-/.test(a.animationName || "") && a.effect?.target !== was && !(a instanceof CSSTransition && !a.effect?.target?.matches?.(".m-w, .m-ch")));
              // Farbwechsel der Zeile und Gleitfahrt des Texts: nicht länger als die Zeile (450 ms)
              const maxDur = (el) => Math.max(...getComputedStyle(el).transitionDuration.split(",").map((x) => parseFloat(x) * (/ms/.test(x) ? 1 : 1000)));
              lines.push({ text: was.textContent.trim(), left: left.map((a) => a.animationName || a.transitionProperty || "anim"), line: maxDur(n), glide: maxDur(box.querySelector(".m-im-lyrics-inner")) });
            });
          }
          if (!n.classList?.contains("m-w") || !n.classList.contains("is-sung") || n.dataset.e2eSeen) continue;
          n.dataset.e2eSeen = "1";
          const t0 = performance.now(), pl = parseFloat(getComputedStyle(n).getPropertyValue("--pl")) || 0;
          const step = () => {
            if (!n.isConnected) return;
            if (performance.now() - t0 < pl) return requestAnimationFrame(step);
            if (!step.once) return (step.once = true), requestAnimationFrame(step);
            const chOp = Math.min(1, ...[...n.querySelectorAll(".m-ch")].map((c) => Number(getComputedStyle(c).opacity)));
            const ln = n.closest(".m-im-line");
            words.push({ text: n.textContent, pl, op: Number(getComputedStyle(n).opacity), chOp, sung: n.classList.contains("is-sung"), line: (ln?.className.match(/is-(active|pnext|past|t-[a-z]+)/g) || []).join(" "), anims: n.getAnimations().map((x) => (x.animationName || x.transitionProperty) + ":" + x.playState) });
          };
          requestAnimationFrame(step);
        }
      });
      mo.observe(box, { subtree: true, attributes: true, attributeFilter: ["class"] });
      setTimeout(() => { mo.disconnect(); box.querySelectorAll("[data-e2e-seen]").forEach((x) => delete x.dataset.e2eSeen); done({ words, lines }); }, 5000);
    })`);
    const lateW = fast.words.filter((x) => !(x.op >= 0.95 && x.chOp >= 0.95));
    const busy = fast.lines.filter((l) => l.left.length || l.line > 450 || l.glide > 450);
    console.log(`  playful schnell: ${fast.words.length} Wörter (Zeilen alle 450 ms), ${lateW.length} zu spät deckend, ${busy.length}/${fast.lines.length} Zeilen mit Bewegung über den Wechsel hinaus`);
    ok(fast.words.length >= 15, "playful schnell: zu wenige Wörter gemessen: " + fast.words.length);
    ok(!lateW.length, "playful schnell: auf dem Einsatz nicht deckend: " + JSON.stringify(lateW.slice(0, 5)));
    ok(fast.lines.length >= 6 && !busy.length, "playful schnell: Bewegung läuft in die nächste Zeile: " + JSON.stringify(busy.slice(0, 4)));
    await T.js(`__sp.resetArtists(); 1`);
    await wait(1500);
  } finally {
    T.win.setContentSize(1280, 800);
    await T.js(`document.getElementById("e2e-fonts")?.remove(); 1`).catch(() => {});
    await setLevel("playful").catch(() => {});
    await setKey("lyrPlayful", false);
    await setKey("karaoke", kar);
  }
}
CASES.push(["playful", playfulLyrics]);



/* ---- 1.27 polish: Ansichten hämmern, Ebene hämmern, Kopfzeile in kleinen Fenstern */
async function imPolish() {
  const st = () => T.js(`(() => {
    const im = document.getElementById("mirage-immersive"), sel = im.querySelector('.m-im-tabs [aria-selected="true"]'), ind = im.querySelector(".m-im-ind");
    const m = /translateX\\(([-\\d.]+)px\\)/.exec(ind.style.transform);
    const R = (s) => im.querySelector(s).getBoundingClientRect();
    const ov = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const tabs = R(".m-im-tabs"), acts = [...im.querySelectorAll(".m-im-actions > button")].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect());
    return { open: im.classList.contains("is-on"), mode: im.dataset.mode, stored: JSON.parse(localStorage.getItem("mirage:settings") || "{}").imMode, sel: sel?.dataset.mode,
      ind: !!m && !!sel && Math.abs(+m[1] - sel.offsetLeft) < 2 && Math.abs(ind.offsetWidth - sel.offsetWidth) < 2, ghosts: document.querySelectorAll(".m-im-morph").length,
      clock: getComputedStyle(im.querySelector(".m-im-clock")).visibility, overlap: acts.some((a) => ov(a, tabs)) || ov(R(".m-im-close"), tabs), right: Math.round(tabs.right), W: innerWidth };
  })()`);
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("cover");
  // Tasten 1–6 so schnell wie möglich: am Ende steht genau die zuletzt gedrückte Ansicht, ohne Reste der Überblendung
  await T.js(`(() => { let i = 0; const t = setInterval(() => { __sp.press("Digit" + ((i * 5) % 6 + 1)); if (++i >= 32) clearInterval(t); }, 45); })(); 1`);
  await wait(32 * 45);
  // nicht nach fester Zeit messen: auf einem langsamen Rechner (CI) läuft die letzte Überblendung noch – bis zu 5 s
  // warten, bis sich alles gesetzt hat. Bleibt ein Geist oder die Markierung hängen, schlägt der Test weiterhin an.
  const settled = (x) => x.mode === "clock" && x.stored === "clock" && x.sel === "clock" && x.ind && !x.ghosts && x.clock === "visible";
  let s = await settle(st, settled, 5000);
  ok(settled(s), "polish: nach 32 schnellen Ansichtswechseln stimmt alles (Uhr): " + JSON.stringify(s));
  await T.js(`__sp.press("Digit1"); 1`);
  await until(async () => (await st()).mode === "cover", 2000, "polish: Taste 1 → Cover");
  // Ebene schnell auf und zu (ungerade oft: zu), dann wieder auf: Zustand wie vorher
  await T.js(`(() => { let i = 0; const t = setInterval(() => { __sp.press("KeyM", { ctrlKey: true, shiftKey: true }); if (++i >= 9) clearInterval(t); }, 60); })(); 1`);
  await wait(9 * 60);
  s = await settle(st, (x) => !x.open, 1200);
  ok(!s.open, "polish: nach neunmal Auf/Zu ist die Ebene zu: " + JSON.stringify(s));
  await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  s = await settle(st, (x) => x.open && x.mode === "cover" && x.sel === "cover" && x.ind && !x.ghosts && x.clock === "hidden", 2500);
  ok(s.open && s.mode === "cover" && s.sel === "cover" && s.ind && !s.ghosts && s.clock === "hidden", "polish: wieder offen, Cover, Reiter stimmen: " + JSON.stringify(s));
  // kleine Fenster: Zurück, Ansichten und Knöpfe oben überdecken sich nicht (in jeder Ansicht)
  const [w0, h0] = T.win.getContentSize();
  try {
    for (const [w, h] of [[1100, 700], [1000, 640], [800, 560]]) {
      T.win.setContentSize(w, h);
      await until(() => T.js(`innerWidth === ${w}`), 2000, `polish: Fenster ${w}×${h}`);
      for (const m of ["cover", "lyrics", "clock"]) {
        await T.js(`__sp.press("Digit${{ cover: 1, lyrics: 2, clock: 6 }[m]}"); 1`);
        await until(async () => (await st()).mode === m, 2000, `polish: ${m} bei ${w}×${h}`);
        // bis die Überblendung durch ist (keine Geister, Markierung unter dem Reiter) – höchstens 2 s × SLOW
        s = await settle(st, (x) => !x.ghosts && x.ind && !x.overlap && x.right <= x.W, 2000);
        ok(!s.overlap && s.right <= s.W && s.ind, `polish: Kopfzeile ${w}×${h} ${m} ohne Überdeckung: ` + JSON.stringify(s));
      }
    }
  } finally {
    T.win.setContentSize(w0, h0);
    await wait(500);
  }
  await toMode("cover");
}
CASES.push(["im-polish", imPolish]);

/* ---- 1.27 actions: Song-Menü – alles, was Spotify mit dem laufenden Song kann, ohne den Immersiv-Modus zu verlassen */
async function songMenu() {
  const SIDE = `${IM} .m-im-side`;
  const st = () => T.js(`(() => {
    const s = document.querySelector("${SIDE}"), im = document.getElementById("mirage-immersive");
    const rows = [...s.querySelectorAll(".m-im-side-body .m-im-side-item")].filter((b) => b.getClientRects().length);
    return { open: !s.hidden, kind: s.dataset.kind, title: s.querySelector(".m-im-side-head b").textContent, back: !s.querySelector(".m-im-side-back").hidden,
      rows: rows.map((b) => b.querySelector("b")?.textContent + (b.querySelector("small")?.textContent ? " | " + b.querySelector("small").textContent : "")),
      head: s.querySelector(".m-im-songhead")?.innerText.replace(/\\s+/g, " ") || "", focus: document.activeElement?.closest?.(".m-im-side-item")?.querySelector("b")?.textContent || document.activeElement?.className || "",
      emoji: /\\p{Extended_Pictographic}/u.test(s.innerText), imOpen: im.classList.contains("is-on"), mode: im.dataset.mode, log: __sp.log, now: __sp.now() };
  })()`);
  const row = (text) => T.click(`${SIDE} .m-im-side-item`, { text });
  const press = (code, extra = {}) => T.js(`__sp.press(${JSON.stringify(code)}, ${JSON.stringify(extra)}); 1`);
  const shot = async (name) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), await wait(450), await T.shot(path.join(SHOTS, name + ".png")));
  // echte Spotify-Metadaten tragen Künstler- und Album-Links (der Nachbau sonst nicht): für diesen Fall an den Song hängen
  const links = `(() => { const it = Spicetify.Player.data.item; (window.__linked ||= []).push(it); Object.assign(it.metadata, { artist_uri: "spotify:artist:main00000000000000000a", "artist_uri:1": "spotify:artist:guest0000000000000000b", "artist_name:1": "Guest Star", album_uri: "spotify:album:alb000000000000000000c" }); return 1; })()`;
  const unlinks = `(() => { for (const x of window.__linked || []) for (const k of ["artist_uri", "artist_uri:1", "artist_name:1", "album_uri"]) delete x.metadata[k]; return 1; })()`;
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await press("KeyM", { ctrlKey: true, shiftKey: true });
  await toMode("cover");
  await T.js(links);
  try {
    const uri = (await st()).now.uri, id = uri.split(":")[2];
    // 1) Drei Punkte unter dem Titel
    await big.hover();
    await T.click(`${IM} .m-im-songbtn`);
    let s = await until(async () => { const x = await st(); return x.open && x.kind === "song" && x; }, 2000, "song: Drei Punkte öffnen das Song-Menü");
    ok(s.title === "Dieser Song" && s.head.includes(s.now.title) && !s.emoji, "song: Kopf zeigt den Song, keine Emojis: " + JSON.stringify({ t: s.title, h: s.head }));
    for (const want of ["Zu Lieblingssongs hinzufügen", "Zu Playlist hinzufügen", "Zur Warteschlange hinzufügen", "Aus deinem Geschmacksprofil ausschließen", "Song-Radio starten", "Zum Künstler | " + s.now.artist, "Zum Künstler | Guest Star", "Zum Album", "Link zum Song kopieren", "Als Bild teilen"]) {
      ok(s.rows.some((r) => r.startsWith(want)), `song: Zeile „${want}“ fehlt: ${s.rows.join(" / ")}`);
    }
    ok((await T.js(`document.querySelector("${IM} .m-im-songbtn").getAttribute("aria-expanded")`)) === "true", "song: der Auslöser sagt „offen“");
    await shot("song-menu-cover");
    // 2) Lieblingssongs: Herz unten leuchtet mit, die Zeile wechselt auf „Entfernen“
    await row("Zu Lieblingssongs hinzufügen");
    s = await until(async () => { const x = await st(); return x.rows.some((r) => r.startsWith("Aus Lieblingssongs entfernen")) && x; }, 2000, "song: Like wirkt");
    ok(s.log.liked.at(-1) === uri && (await T.js(`document.querySelector("${IM} .m-im-like").classList.contains("is-on")`)), "song: geliked und das Herz unten leuchtet");
    await row("Aus Lieblingssongs entfernen");
    await until(async () => (await st()).rows.some((r) => r.startsWith("Zu Lieblingssongs hinzufügen")), 2000, "song: Like wieder aus");
    // 3) Warteschlange, Link, Geschmacksprofil, Song-Radio
    await row("Zur Warteschlange hinzufügen");
    await until(async () => (await st()).log.queued.at(-1) === uri, 2000, "song: in die Warteschlange (PlayerAPI.addToQueue mit der Song-URI)");
    await row("Link zum Song kopieren");
    s = await until(async () => { const x = await st(); return x.log.clip.at(-1) === "https://open.spotify.com/track/" + id && x; }, 2000, "song: Link kopiert (ClipboardAPI)");
    ok(s.rows.some((r) => r === "Link zum Song kopieren | Link kopiert"), "song: die Zeile bestätigt: " + s.rows.join(" / "));
    await row("Aus deinem Geschmacksprofil ausschließen");
    s = await until(async () => { const x = await st(); return x.rows.some((r) => r.startsWith("In dein Geschmacksprofil aufnehmen")) && x; }, 2000, "song: aus dem Geschmacksprofil ausgeschlossen");
    ok(s.log.taste.at(-1) === "+" + uri, "song: ignoreinrecs bekommt die Song-URI: " + s.log.taste);
    await row("In dein Geschmacksprofil aufnehmen");
    await until(async () => (await st()).log.taste.at(-1) === "-" + uri, 2000, "song: wieder im Geschmacksprofil");
    await row("Song-Radio starten");
    await until(async () => (await st()).log.played.at(-1) === "spotify:playlist:radio" + uri.slice(-6), 2000, "song: Song-Radio spielt die Radio-Playlist");
    // 4) Zu Playlist hinzufügen: Unterseite mit Zurück-Pfeil, richtige URIs, „Neue Playlist“ heißt wie der Song
    await row("Zu Playlist hinzufügen");
    s = await until(async () => { const x = await st(); return x.kind === "playlists" && x.rows.some((r) => r.startsWith("Quiz Mix")) && x; }, 3000, "song: Playlist-Auswahl");
    ok(s.back && s.rows[0].startsWith("Neue Playlist"), "song: Zurück-Pfeil und „Neue Playlist“ oben: " + JSON.stringify({ back: s.back, rows: s.rows.slice(0, 3) }));
    await shot("song-menu-playlists");
    await row("Quiz Mix");
    s = await until(async () => { const x = await st(); return x.log.added.length && x; }, 3000, "song: zur Playlist hinzugefügt");
    ok(s.log.added.at(-1).pl === "spotify:playlist:quizmix" && JSON.stringify(s.log.added.at(-1).uris) === JSON.stringify([uri]), "song: PlaylistAPI.add mit Playlist- und Song-URI: " + JSON.stringify(s.log.added.at(-1)));
    await row("Neue Playlist");
    s = await until(async () => { const x = await st(); return x.log.created.length && x.log.added.length === 2 && x; }, 3000, "song: neue Playlist");
    ok(s.log.created[0].name === s.now.title && s.log.added[1].pl === s.log.created[0].uri && s.log.added[1].uris[0] === uri, "song: neue Playlist heißt wie der Song und enthält ihn: " + JSON.stringify([s.log.created[0], s.log.added[1]]));
    await T.click(`${SIDE} .m-im-side-back`);
    await until(async () => (await st()).kind === "song", 2000, "song: Zurück-Pfeil führt ins Song-Menü");
    // 5) Esc schließt; Rechtsklick aufs Cover öffnet; Tastatur: M mit Fokus auf der ersten Zeile, Pfeile wandern, A = Playlists
    await press("Escape");
    await until(async () => !(await st()).open, 2000, "song: Esc schließt das Menü");
    ok((await st()).imOpen, "song: Esc schließt nur das Menü, nicht den Immersiv-Modus");
    const r = await T.js(`(() => { const b = document.querySelector("${IM} .m-im-cover").getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
    T.wc.sendInputEvent({ type: "mouseDown", x: r.x, y: r.y, button: "right", clickCount: 1 });
    await wait(20);
    T.wc.sendInputEvent({ type: "mouseUp", x: r.x, y: r.y, button: "right", clickCount: 1 });
    await until(async () => { const x = await st(); return x.open && x.kind === "song"; }, 2000, "song: Rechtsklick aufs Cover öffnet das Song-Menü");
    await press("Escape");
    await until(async () => !(await st()).open, 2000, "song: wieder zu");
    await press("KeyM");
    s = await until(async () => { const x = await st(); return x.open && x.kind === "song" && x.focus === "Zu Lieblingssongs hinzufügen" && x; }, 2000, "song: Taste M öffnet, Fokus auf der ersten Zeile");
    await T.js(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", code: "ArrowDown", bubbles: true })); 1`);
    ok((await st()).focus === "Zu Playlist hinzufügen", "song: Pfeil runter wandert zur nächsten Zeile: " + (await st()).focus);
    await press("KeyM");
    await until(async () => !(await st()).open, 2000, "song: M noch einmal schließt");
    await press("KeyA");
    s = await until(async () => { const x = await st(); return x.kind === "playlists" && x.focus.includes("m-im-side-find") && x; }, 3000, "song: Taste A öffnet die Playlists mit Fokus in der Suche");
    await press("Escape");
    // 6) Warteschlange: eigene Songs zuerst, Minus entfernt, Klick springt hin, „Zuletzt gespielt“ darunter
    // (erst einen Song zurück: am Anfang der Liste gibt es noch nichts „zuletzt Gespieltes“)
    const before = (await st()).now.title;
    await T.js(`Spicetify.Player.back(); 1`);
    await until(async () => (await st()).now.title !== before, 3000, "song: ein Song zurück");
    await T.js(`Spicetify.Platform.PlayerAPI.addToQueue([{ uri: "spotify:track:t000000000000000000005" }]); 1`);
    await press("KeyQ");
    s = await until(async () => { const x = await st(); return x.kind === "queue" && x.rows.length > 4 && x; }, 2000, "song: Warteschlange geht auf");
    ok(s.rows[0] === "Warteschlange leeren" && s.rows[1].includes("Von dir hinzugefügt"), "song: eigene Songs markiert, „leeren“ da: " + s.rows.slice(0, 3).join(" / "));
    ok(await T.js(`!![...document.querySelectorAll("${SIDE} .m-im-side-sec")].find((h) => h.textContent.includes("Zuletzt gespielt"))`), "song: „Zuletzt gespielt“ steht darunter");
    await shot("song-menu-queue");
    await T.click(`${SIDE} .m-im-qx`);
    await until(async () => (await st()).log.removedQ.length >= 1, 2000, "song: Minus entfernt aus der Warteschlange (PlayerAPI.removeFromQueue)");
    const target = await T.js(`document.querySelectorAll("${SIDE} .m-im-qrow .m-im-side-item b")[2]?.textContent || ""`);
    await T.click(`${SIDE} .m-im-qrow .m-im-side-item`, { index: 2 });
    await until(async () => (await st()).now.title === target, 3000, `song: Klick in der Warteschlange spielt „${target}“`);
    await press("Escape");
    await T.js(links);
    // 7) Zum Künstler: Ebene schließt weich, Spotify zeigt die Künstlerseite (zweiter Künstler)
    await press("KeyM");
    await until(async () => (await st()).kind === "song", 2000, "song: Menü für den neuen Song");
    await row("Guest Star");
    s = await until(async () => { const x = await st(); return !x.imOpen && x; }, 3000, "song: „Zum Künstler“ schließt den Immersiv-Modus");
    ok(s.log.nav.at(-1) === "/artist/guest0000000000000000b", "song: History.push auf die Künstlerseite: " + s.log.nav.at(-1));
    await wait(700);
    await press("KeyM", { ctrlKey: true, shiftKey: true });
    await until(async () => (await st()).imOpen, 3000, "song: Immersiv wieder auf");
    await wait(800);
    // 8) Uhr: Rechtsklick öffnet das Menü; Party: über „Mehr“ mit Zurück-Pfeil (ohne Kamerabewegung)
    await toMode("clock");
    T.wc.sendInputEvent({ type: "mouseDown", x: 640, y: 420, button: "right", clickCount: 1 });
    T.wc.sendInputEvent({ type: "mouseUp", x: 640, y: 420, button: "right", clickCount: 1 });
    await until(async () => (await st()).kind === "song", 2000, "song: Rechtsklick in der Uhr");
    await shot("song-menu-clock");
    await press("Escape");
    await toMode("party");
    await big.hover();
    await T.click(`${IM} .m-im-menubtn`);
    await until(async () => (await st()).kind === "menu", 2000, "song: Party-Menü „Mehr“");
    await T.click(`${SIDE} .m-im-tosong`);
    s = await until(async () => { const x = await st(); return x.kind === "song" && x; }, 2000, "song: aus „Mehr“ ins Song-Menü");
    ok(s.back, "song: in der Party führt ein Zurück-Pfeil nach „Mehr“");
    await press("Escape");
    // 9) Podcast-Folge: ±15 s statt Zufall/Wiederholen, Tempo im Menü
    await toMode("cover");
    await T.js(`__sp.playSpecial("episode"); 1`);
    await until(() => T.js(`!document.querySelector("${IM} .m-im-f15").hidden && document.querySelector("${IM} .m-im-shuffle").hidden`), 2000, "song: Folge zeigt ±15 s");
    await wait(400);
    const seeks = (await st()).log.seek.length;
    await T.click(`${IM} .m-im-f15`);
    await until(async () => (await st()).log.seek.length > seeks, 2000, "song: +15 s springt");
    await press("KeyM");
    s = await until(async () => { const x = await st(); return x.kind === "song" && x; }, 2000, "song: Menü einer Folge");
    ok(s.title === "Diese Folge" && s.rows.some((r) => r.startsWith("In „Deine Folgen“ speichern")) && !s.rows.some((r) => r.startsWith("Song-Radio")), "song: Folge – eigener Titel, kein Radio: " + s.rows.join(" / "));
    await T.click(`${SIDE} .m-im-speed button`, { text: "1,5" });
    await until(async () => (await st()).log.speed.at(-1) === 1.5, 2000, "song: Tempo 1,5× gesetzt");
    await shot("song-menu-episode");
    await press("Escape");
    await T.js(`Spicetify.Player.next(); 1`);
    await until(() => T.js(`document.querySelector("${IM} .m-im-f15").hidden && !document.querySelector("${IM} .m-im-shuffle").hidden`), 3000, "song: wieder ein Song – Zufall und Wiederholen zurück");
  } finally {
    await T.js(unlinks).catch(() => {});
    await T.js(`Spicetify.Platform.PlayerAPI.clearQueue(); 1`).catch(() => {});
  }
  await toMode("party");
}
CASES.push(["song-menu", songMenu]);

/* ---- Lokale Dateien (localfiles.js): gezeichnetes Cover, saubere Namen, Spotify-Zwilling, Schalter aus = keine Anfrage.
   E2E_SHOTS=<Ordner>: Bilder der Cover-, Mix- und Party-Ansicht mit einer lokalen Datei */
// was das große Bild laden wollte und nicht durfte (siehe make): Adressen
const BLOCKED = [];
// Server, die Mirage überhaupt ansprechen darf (README „Privacy“): Spotify, Liedtext-Sammlungen, Deezer, Apple, Schriften
const HOSTS_OK = /(^|\.)(spotify\.com|scdn\.co|apple\.com|mzstatic\.com|deezer\.com|dzcdn\.net|lrclib\.net|163\.com|kugou\.com|lyrics\.ovh|musicbrainz\.org|githubusercontent\.com|github\.io|googleapis\.com|gstatic\.com)$/;
async function localFile() {
  const SIDE = `${IM} .m-im-side`;
  const shot = async (name) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), await wait(700), await T.shot(path.join(SHOTS, name + ".png")));
  const st = () => T.js(`(() => {
    const im = document.getElementById("mirage-immersive"), on = im.querySelector(".m-im-cover img.is-on"), cs = getComputedStyle(document.documentElement);
    const rgb = (k) => (cs.getPropertyValue(k).match(/\\d+/g) || []).map(Number);
    return { kicker: im.querySelector(".m-im-kicker").textContent, title: im.querySelector(".m-im-title").textContent, artist: im.querySelector(".m-im-artist").textContent,
      src: (on?.src || "").slice(0, 40), full: on?.src || "", w: on?.naturalWidth || 0, a: rgb("--m-a"), b: rgb("--m-b"), net: __sp.log.net.slice(), mode: im.dataset.mode, uri: __sp.now().uri };
  })()`);
  const rows = () => T.js(`[...document.querySelectorAll("${SIDE} .m-im-side-body .m-im-side-item")].filter((b) => b.getClientRects().length).map((b) => [b.querySelector("b")?.textContent, b.querySelector("small")?.textContent || ""].join(" | "))`);
  const openSong = async () => {
    await big.hover();
    if (!(await T.js(`!document.querySelector("${SIDE}").hidden && document.querySelector("${SIDE}").dataset.kind === "song"`))) await T.click(`${IM} .m-im-songbtn`);
    await until(() => T.js(`!document.querySelector("${SIDE}").hidden && document.querySelector("${SIDE}").dataset.kind === "song"`), 2500, "lokal: Song-Menü offen");
  };
  const closeSide = () => T.js(`if (!document.querySelector("${SIDE}").hidden) document.querySelector("${SIDE} .m-im-side-x").click(); 1`);
  const hue = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    return ((mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  };
  const gap = (x, y) => Math.min(Math.abs(hue(x) - hue(y)), 360 - Math.abs(hue(x) - hue(y)));
  const host = (u) => { try { return new URL(u).hostname; } catch { return ""; } };
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  BLOCKED.length = 0;
  await T.js(`__sp.log.net.length = 0; 1`);
  try {
    // 1) Datei ohne Treffer: gezeichnetes Cover, Farben daraus, „Lokale Datei · Keine Zuordnung“
    await toMode("cover");
    await T.js(`__sp.playSpecial("local"); 1`);
    let s = await until(async () => { const x = await st(); return x.uri.startsWith("spotify:local:") && x.src.startsWith("data:image/jpeg") && x.w === 640 && /Keine Zuordnung$/.test(x.kicker) && x; }, 9000, "lokal: gezeichnetes Cover und Anzeige");
    ok(s.kicker === "Lokale Datei · Keine Zuordnung", "lokal: Kicker: " + s.kicker);
    ok(s.title === "Local Song" && s.artist === "Mirage Ensemble", "lokal: Titel und Künstler: " + s.title + " / " + s.artist);
    s = await until(async () => { const x = await st(); return x.a.length === 3 && x.b.length === 3 && x; }, 4000, "lokal: Farben aus dem gezeichneten Cover");
    ok(gap(s.a, s.b) > 25, "lokal: zwei klar verschiedene Leitfarben: " + JSON.stringify([s.a, s.b]));
    const first = s.full;
    await shot("local-cover");
    // gesucht wurde bei Spotify (Titel + Künstler), dann bei iTunes und Deezer – und nie mit dem Künstler als Song-ID
    ok(s.net.some((u) => /api\.spotify\.com\/v1\/search\?q=Mirage%20Ensemble%20Local%20Song/.test(u)), "lokal: Spotify-Suche mit Künstler und Titel: " + s.net.join(" "));
    ok(s.net.some((u) => /itunes\.apple\.com\/search/.test(u)) && s.net.some((u) => /api\.deezer\.com\/search/.test(u)), "lokal: danach iTunes und Deezer");
    await wait(1500);
    s = await st();
    ok(!s.net.some((u) => /audio-(features|attributes)/.test(u)), "lokal: keine audio-features-Anfrage für eine lokale Datei: " + s.net.filter((u) => /audio-/.test(u)).join(" "));
    ok(!s.net.some((u) => /Glass|215|\.mp3/.test(decodeURIComponent(u)) && !/lrclib|163|kugou|ovh/.test(u)), "lokal: Album, Länge und Dateiname gehen nicht an die Song-Quellen");
    // 2) Song-Menü: Stand der Zuordnung, neu suchen, als Bild teilen
    await openSong();
    let r = await rows();
    ok(r.some((x) => x.startsWith("Keine Zuordnung")) && r.some((x) => x.startsWith("Zuordnung suchen")) && r.some((x) => x.startsWith("Als Bild teilen")), "lokal: Menü ohne Treffer: " + r.join(" / "));
    await shot("local-menu-none");
    await closeSide();
    // 3) Mix und Party: Cover bleibt, Tempo ist als Schätzung oder Richtwert markiert
    await toMode("mix");
    await shot("local-mix");
    await toMode("party");
    s = await until(async () => { const x = await st(); return / BPM$/.test(x.kicker) && x; }, 12000, "lokal: Party zeigt ein Tempo");
    ok(/^Party · .+ · ≈ \d+\??\sBPM$/.test(s.kicker), "lokal: Tempo als Schätzung markiert: " + s.kicker);
    await shot("local-party");
    // Sichtprüfung in klein und groß (nur mit E2E_SHOTS)
    if (SHOTS) {
      for (const [w, h] of [[820, 620], [1600, 900]]) {
        T.win.setContentSize(w, h);
        await wait(900);
        for (const m of ["cover", "mix", "party"]) {
          await toMode(m);
          await shot(`local-${m}-${w}x${h}`);
        }
      }
      T.win.setContentSize(1280, 800);
      await wait(700);
    }
    // 4) Dateiname statt Angaben: sauberer Titel und Künstler, eigenes (anderes) gezeichnetes Cover
    await toMode("cover");
    await T.js(`__sp.playSpecial("localRaw"); 1`);
    s = await until(async () => { const x = await st(); return x.uri.includes("Nordlicht") && x.src.startsWith("data:image/jpeg") && x.full !== first && /Keine Zuordnung$/.test(x.kicker) && x; }, 9000, "lokal: zweite Datei mit eigenem Cover");
    ok(s.title === "Kalte Hände" && s.artist === "Nordlicht", "lokal: Dateiname gesäubert: " + s.title + " / " + s.artist);
    ok(s.net.some((u) => /v1\/search\?q=Nordlicht%20Kalte%20H%C3%A4nde(&|$)/.test(u)), "lokal: gesucht wird mit den sauberen Angaben: " + s.net.filter((u) => /v1\/search/.test(u)).join(" "));
    await shot("local-cover-raw");
    // dieselbe Datei noch einmal: dasselbe Bild (aus dem Namen), und aus dem Gedächtnis – keine neue Suche
    const before = s.net.filter((u) => /v1\/search|itunes|deezer/.test(u)).length;
    await T.js(`__sp.playSpecial("local"); 1`);
    s = await until(async () => { const x = await st(); return x.uri.includes("Local+Song") && x.full === first && x; }, 6000, "lokal: gleiche Datei, gleiches Cover");
    await wait(800);
    ok((await st()).net.filter((u) => /v1\/search|itunes|deezer/.test(u)).length === before, "lokal: zweites Abspielen ohne neue Suche");
    // 5) Spotify-Zwilling: Anzeige, echte Taktanalyse (kein „≈“), Menü mit „falscher Song“ und „entfernen“
    await T.js(`__sp.playSpecial("localTwin"); 1`);
    s = await until(async () => { const x = await st(); return x.kicker === "Lokale Datei · Auf Spotify gefunden" && x; }, 9000, "lokal: Zwilling gefunden");
    await openSong();
    r = await rows();
    ok(r.some((x) => x.startsWith("Auf Spotify gefunden | Song of Aurora – Aurora")) && r.some((x) => x.startsWith("Falsches Cover oder falscher Song")) && r.some((x) => x.startsWith("Zuordnung entfernen")), "lokal: Menü mit Treffer: " + r.join(" / "));
    await shot("local-menu-twin");
    await closeSide();
    await toMode("party");
    s = await until(async () => { const x = await st(); return /· \d+ BPM$/.test(x.kicker) && !/≈/.test(x.kicker) && x; }, 12000, "lokal: Zwilling bringt die echte Taktanalyse (kein „≈“)");
    ok(s.net.some((u) => /color-lyrics\/v2\/track\/t0+(\?|$)/.test(u)), "lokal: Spotifys Liedtext des Zwillings");
    // „Zuordnung entfernen“ (Song-Menü der Cover-Ansicht): zurück zur Schätzung, Anzeige sagt es
    await toMode("cover");
    await openSong();
    await T.click(`${SIDE} .m-im-side-item`, { text: "Zuordnung entfernen" });
    await until(async () => (await rows()).some((x) => x.startsWith("Zuordnung entfernt")), 5000, "lokal: Zuordnung entfernt (Menü)");
    await closeSide();
    ok((await st()).kicker === "Lokale Datei · Zuordnung entfernt", "lokal: Kicker nach dem Entfernen: " + (await st()).kicker);
    await toMode("party");
    s = await until(async () => { const x = await st(); return /≈ \d+\??\sBPM$/.test(x.kicker) && x; }, 12000, "lokal: ohne Zwilling wieder geschätzt");
    await toMode("cover");
    // 6) Schalter aus: für eine neue Datei geht keine Suche mehr raus
    const netSoFar = (await st()).net;
    await setRule("localOnline", false);
    if (SHOTS) {
      // der Dialog liegt unter der Immersiv-Ebene: fürs Bild kurz schließen
      await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
      await wait(700);
      await T.js(`(() => { const i = document.querySelector('.mirage-settings [data-key="localOnline"]'); i.closest("details").open = true; i.closest(".m-row").scrollIntoView({ block: "center" }); return 1; })()`);
      await shot("local-settings");
      await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
      await until(() => T.js(`document.getElementById("mirage-immersive").classList.contains("is-on")`), 4000, "lokal: Immersiv wieder offen");
    }
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __sp.log.net.length = 0; 1`);
    await T.js(`__sp.playSpecial("localRaw"); 1`);
    s = await until(async () => { const x = await st(); return x.uri.includes("Nordlicht") && x.kicker === "Lokale Datei · Nur lokal" && x.src.startsWith("data:image/jpeg") && x; }, 9000, "lokal: Schalter aus – nur lokal, gezeichnetes Cover");
    await wait(2500);
    s = await st();
    ok(!s.net.some((u) => /v1\/search|itunes\.apple|api\.deezer|audio-features|dzcdn|mzstatic/.test(u)), "lokal: Schalter aus – keine Suche, keine Hörprobe: " + s.net.join(" "));
    await setRule("localOnline", true);
    // Einstellungen → System: Schalter mit Erklärung und „Zuordnungen lokaler Dateien löschen“
    const sys = await T.js(`(() => { const d = document.querySelector('.mirage-settings [data-group="system"]'); return { text: d.textContent, btn: [...d.querySelectorAll("button")].map((b) => b.textContent) }; })()`);
    ok(sys.text.includes("Lokale Dateien online ergänzen") && sys.text.includes("nur Titel und Künstler"), "lokal: Schalter mit Erklärung im Bereich System");
    ok(sys.btn.includes("Zuordnungen lokaler Dateien löschen"), "lokal: Knopf zum Löschen: " + sys.btn.join(" / "));
    await T.js(`[...document.querySelectorAll('.mirage-settings [data-group="system"] button')].find((b) => b.textContent === "Zuordnungen lokaler Dateien löschen").click(); 1`);
    await until(() => T.js(`__sp.log.notes.some((n) => n.msg === "Zuordnungen gelöscht")`), 4000, "lokal: Löschen bestätigt");
    await T.js(`document.querySelector(".mirage-settings")?.remove(); 1`);
    // gelöscht heißt auch: die vorhin entfernte Zuordnung wird neu gesucht und wieder gefunden
    await T.js(`__sp.playSpecial("localTwin"); 1`);
    await until(async () => (await st()).kicker === "Lokale Datei · Auf Spotify gefunden", 9000, "lokal: nach dem Löschen wird neu zugeordnet");
    // 7) nichts ging an einen Server, den Mirage nicht nennt (Anfragen des Themes und alles, was der Browser laden wollte)
    const all = [...netSoFar, ...(await st()).net, ...BLOCKED].map(host).filter(Boolean);
    const odd = [...new Set(all.filter((h) => !HOSTS_OK.test(h)))];
    ok(!odd.length, "lokal: Anfragen an unbekannte Server: " + odd.join(", "));
    ok(all.length > 3, "lokal: die Messung hat Anfragen gesehen");
  } finally {
    await closeSide().catch(() => {});
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __sp.resetArtists(); 1`).catch(() => {});
    await setRule("localOnline", true).then(() => T.js(`document.querySelector(".mirage-settings")?.remove(); 1`)).catch(() => {});
    await toMode("party").catch(() => {});
  }
}
CASES.push(["local-file", localFile]);


/* ---- Menü „Mehr“ in festen Gruppen, Seiten-Stapel mit Zurück, Tastenhilfe aus der Tastentabelle, Hinweise */
async function moreMenu() {
  const SIDE = `${IM} .m-im-side`;
  const st = () => T.js(`(() => {
    const s = document.querySelector("${SIDE}");
    const vis = (x) => x.getClientRects().length;
    return { open: !s.hidden, kind: s.dataset.kind, back: !s.querySelector(".m-im-side-back").hidden, backTitle: s.querySelector(".m-im-side-back").title,
      heads: [...s.querySelectorAll(".m-im-side-body > .m-im-side-sec")].filter(vis).map((h) => h.firstChild.textContent),
      rows: [...s.querySelectorAll(".m-im-side-body .m-im-side-item")].filter(vis).map((b) => b.querySelector("b")?.textContent),
      last: [...s.querySelectorAll(".m-im-side-body .m-im-side-item")].filter(vis).at(-1)?.querySelector("b")?.textContent || "" };
  })()`);
  const press = (code, extra = {}) => T.js(`__sp.press(${JSON.stringify(code)}, ${JSON.stringify(extra)}); 1`);
  const shot = async (name) => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), await wait(450), await T.shot(path.join(SHOTS, name + ".png")));
  const openMore = async () => {
    await big.hover();
    await T.click(`${IM} .m-im-menubtn`);
    return until(async () => { const x = await st(); return x.open && x.kind === "menu" && x; }, 2000, "mehr: Menü offen");
  };
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await press("KeyM", { ctrlKey: true, shiftKey: true });
  // 1) Party: Schnellschalter-Kacheln, dann feste Reihenfolge Dieser Song → Party → Wiedergabe → Aussehen & Leistung
  //    → Alle Einstellungen (1.33 aufgeräumt)
  await toMode("party");
  let s = await openMore();
  const order = ["Dieser Song", "Party", "Wiedergabe", "Aussehen & Leistung"];
  ok(await T.js(`document.querySelectorAll("${SIDE} .m-im-quick .m-im-tile").length >= 2`), "mehr: Schnellschalter als Kacheln oben");
  ok(order.every((h, i) => s.heads[i] === h) && s.heads.length >= 4, "mehr: Gruppen in fester Reihenfolge: " + s.heads.join(" / "));
  ok(s.last === "Alle Einstellungen …", "mehr: zuletzt „Alle Einstellungen“: " + s.last);
  for (const want of ["Song-Menü", "Lautstärke (↑ ↓)", "Schlaf-Timer", "Publikum zeigen"]) ok(s.rows.includes(want) || s.rows.some((r) => r?.startsWith(want)) || (await T.js(`document.querySelector("${SIDE}").innerText.includes(${JSON.stringify(want)})`)), `mehr: Party-Menü ohne „${want}“: ${s.rows.join(" / ")}`);
  ok(!s.rows.some((r) => r === "Als Bild teilen" || r === "Zu Playlist hinzufügen"), "mehr: Song-Aktionen nur im Song-Menü: " + s.rows.join(" / "));
  await shot("more-party");
  // 2) Stapel: Mehr → Song-Menü → Zu Playlist hinzufügen → Zurück → Zurück
  await T.click(`${SIDE} .m-im-tosong`);
  s = await until(async () => { const x = await st(); return x.kind === "song" && x; }, 2000, "mehr: Song-Menü");
  ok(s.back && s.backTitle === "Mehr", "mehr: Zurück führt nach „Mehr“: " + s.backTitle);
  await T.click(`${SIDE} .m-im-side-item`, { text: "Zu Playlist hinzufügen" });
  s = await until(async () => { const x = await st(); return x.kind === "playlists" && x; }, 2000, "mehr: Playlists");
  ok(s.back && s.backTitle === "Dieser Song", "mehr: aus dem Song-Menü zurück ins Song-Menü: " + s.backTitle);
  await T.click(`${SIDE} .m-im-side-back`);
  s = await until(async () => { const x = await st(); return x.kind === "song" && x; }, 2000, "mehr: zurück im Song-Menü");
  ok(s.back, "mehr: der Zurück-Pfeil bleibt (zurück nach „Mehr“)");
  await T.click(`${SIDE} .m-im-side-back`);
  s = await until(async () => { const x = await st(); return x.kind === "menu" && x; }, 2000, "mehr: zurück in „Mehr“");
  ok(!s.back, "mehr: ganz oben kein Zurück-Pfeil");
  // 3) Publikum: Schalter im Menü, gespeichert
  const crowd0 = (await storedSettings()).partyCrowd !== false;
  await T.click(`${SIDE} .m-im-crowdrow`);
  await until(async () => (await storedSettings()).partyCrowd === !crowd0, 2000, "mehr: Publikum umgeschaltet");
  await T.click(`${SIDE} .m-im-crowdrow`);
  await until(async () => (await storedSettings()).partyCrowd === crowd0, 2000, "mehr: Publikum zurück");
  // 4) Alle Einstellungen: der Dialog geht bei „Party-Modus“ auf
  await T.click(`${SIDE} .m-im-allsettings`);
  // „Aussehen & Leistung“ und „Sicherheit & Komfort“ sind immer offen – gefragt ist, ob die Party-Gruppe aufgeht
  const grp = await until(() => T.js(`(() => { const d = document.querySelector(".mirage-settings details[data-group='party']"); return d && d.open && d.querySelector("summary").textContent; })()`), 2000, "mehr: Einstellungen offen");
  ok(grp === "Party-Modus", "mehr: Einstellungen bei der Party-Gruppe: " + grp);
  ok(await T.js(`document.querySelector("${SIDE}").hidden`), "mehr: das Menü schließt dafür");
  await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
  // 5) Cover: keine Party-Gruppe, Taste C sagt, warum nichts passiert
  await toMode("cover");
  s = await openMore();
  ok(!s.heads.includes("Party") && s.heads[0] === "Dieser Song" && s.heads[1] === "Aussehen & Leistung", "mehr: Cover ohne Party-Gruppe: " + s.heads.join(" / "));
  await shot("more-cover");
  await press("Escape");
  await until(async () => !(await st()).open, 2000, "mehr: Esc schließt");
  await press("KeyC");
  const toast = await until(() => T.js(`document.querySelector("${IM} .m-im-toast:not(.is-out)")?.textContent || ""`), 2000, "mehr: Hinweis zu C");
  ok(/Party/.test(toast), "mehr: C außerhalb der Party erklärt sich: " + toast);
  // 6) Uhr: Datum, Geräte/Timer im Menü (die Knopfreihe ist dort unsichtbar)
  await toMode("clock");
  s = await openMore();
  // Datum ist eine Kachel, der Timer ein Knopf in der Wiedergabe-Reihe
  ok((await T.js(`!!document.querySelector("${SIDE} .m-im-tile.m-im-ckdate") && document.querySelector("${SIDE}").innerText.includes("Schlaf-Timer")`)), "mehr: Uhr mit Datum und Timer: " + s.rows.join(" / "));
  await shot("more-clock");
  await press("Escape");
  // 7) Tastenhilfe: aus der gemeinsamen Tabelle – mit C, F11, Rechtsklick, Strg+Umschalt+M
  await press("Slash", { key: "?" });
  const keys = await until(() => T.js(`(() => { const k = document.querySelector("${IM} .m-im-keys"); return !k.hidden && [...k.querySelectorAll("kbd")].map((x) => x.textContent); })()`), 2000, "mehr: Tastenhilfe");
  for (const k of ["C", "F / F11", "Rechtsklick", "Ctrl ⇧ M", "O"]) ok(keys.includes(k), `mehr: Tastenhilfe ohne „${k}“: ${keys.join(" ")}`);
  await shot("more-keys");
  await press("Escape");
  await toMode("party");
}
CASES.push(["more-menu", moreMenu]);

// Party ohne Liedtext: „Lädt …“ steht ganz in seiner Zeile (nicht halb über deren Oberkante abgeschnitten) und
// überlappt weder die Knöpfe noch – im Ruhe-Modus, wenn der Titel nach unten rückt – den Titelblock
async function partyLoadingNote() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("party");
  const measure = (idle) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    const inner = box.querySelector(".m-im-lyrics-inner") || box;
    const had = im.classList.contains("is-nolyr"), wasIdle = im.classList.contains("is-idle");
    im.classList.add("is-nolyr");
    im.classList.toggle("is-idle", ${idle});
    // wie beim echten Ladezustand: keine Zeilen, nur die Notiz (die Zeilen kommen danach unverändert zurück)
    const kept = [...inner.childNodes];
    inner.replaceChildren();
    const note = document.createElement("div");
    note.className = "m-im-lyrics-note e2e-note";
    note.textContent = "Liedtext wird geladen …";
    inner.append(note);
    await new Promise((r) => setTimeout(r, 1300)); // Übergänge (transform 0.9 s) abwarten
    const r = (e) => e.getBoundingClientRect();
    const n = r(note), b = r(box), c = r(im.querySelector(".m-im-controls")), t = r(im.querySelector(".m-im-titlerow") || im.querySelector(".m-im-title"));
    const inside = n.top >= b.top - 1 && n.bottom <= b.bottom + 1;
    const hitsControls = !${idle} && n.top < c.bottom - 1 && n.bottom > c.top + 1;
    const hitsTitle = n.top < t.bottom - 1 && n.bottom > t.top + 1;
    note.remove();
    inner.replaceChildren(...kept);
    im.classList.toggle("is-nolyr", had);
    im.classList.toggle("is-idle", wasIdle);
    return { inside, hitsControls, hitsTitle, note: [Math.round(n.top), Math.round(n.bottom)], box: [Math.round(b.top), Math.round(b.bottom)] };
  })()`);
  for (const idle of [false, true]) {
    const m = await measure(idle);
    const tag = idle ? "Ruhe" : "aktiv";
    ok(m.inside, `lädt (${tag}): ganz in der Liedtext-Zeile: Notiz ${m.note} / Zeile ${m.box}`);
    ok(!m.hitsControls, `lädt (${tag}): überlappt die Knöpfe nicht`);
    ok(!m.hitsTitle, `lädt (${tag}): überlappt den Titel nicht`);
  }
}
CASES.push(["party-loading-note", partyLoadingNote]);
// [1.35] Liedtext ohne Zeitangaben läuft nicht mit der Musik: in Party standardmäßig ausgeblendet (Layout wie ohne
// Liedtext), in der Liedtext-Ansicht weiter zu lesen; die Einstellung „Liedtext ohne Takt in Party zeigen“ holt ihn zurück.
async function partyUnsynced() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  const st = () => T.js(`(() => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics"), inner = box.querySelector(".m-im-lyrics-inner");
    return { mode: im.dataset.mode, unsynced: box.classList.contains("is-unsynced"), hide: im.classList.contains("is-lyrhide"), nolyr: im.classList.contains("is-nolyr"),
      shown: getComputedStyle(inner).visibility !== "hidden" && inner.querySelectorAll(".m-im-line").length > 0 };
  })()`);
  const lines = Array.from({ length: 12 }, (_, i) => ({ startTimeMs: String(4000 + i * 3000), words: ["Walking down the empty road", "Lights are fading one by one", "Hold on to the night"][i % 3] }));
  try {
    await toMode("lyrics");
    await T.js(`window.__e2eUnsyncLyrics = ${JSON.stringify(lines)}; __sp.playSpecial("unsync"); 1`);
    let s = await until(async () => { const x = await st(); return x.unsynced && x; }, 6000, "unsynced: Text ohne Takt geladen");
    ok(s.shown && !s.hide, "unsynced: in der Liedtext-Ansicht zu lesen: " + JSON.stringify(s));
    await toMode("party");
    s = await until(async () => { const x = await st(); return x.hide && x.nolyr && x; }, 3000, "unsynced: in Party ausgeblendet").catch(st);
    ok(s.hide && s.nolyr && !s.shown, "unsynced: Party zeigt den Text ohne Takt nicht (Layout ohne Liedtext): " + JSON.stringify(s));
    // Einstellung an: wieder sichtbar
    await T.js(`__menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="partyUnsynced"]')`), 3000, "unsynced: Schalter in den Einstellungen");
    await T.js(`document.querySelector('.mirage-settings input[data-key="partyUnsynced"]').click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    s = await until(async () => { const x = await st(); return x.unsynced && !x.hide && x.shown && x; }, 6000, "unsynced: mit Einstellung in Party sichtbar").catch(st);
    ok(!s.hide && s.shown, "unsynced: mit der Einstellung zeigt Party den Text: " + JSON.stringify(s));
    // zurück auf aus (Standard) – und ein Song MIT Takt bleibt in Party sichtbar
    await T.js(`__menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="partyUnsynced"]')`), 3000, "unsynced: Schalter");
    await T.js(`document.querySelector('.mirage-settings input[data-key="partyUnsynced"]').click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    await T.js(`__sp.playSpecial("fast"); 1`);
    s = await until(async () => { const x = await st(); return !x.unsynced && x.shown && x; }, 8000, "unsynced: Song mit Takt in Party sichtbar").catch(st);
    ok(!s.hide && s.shown, "unsynced: Text mit Takt bleibt in Party: " + JSON.stringify(s));
  } finally {}
}
CASES.push(["party-unsynced", partyUnsynced]);
// [1.35, Issue #4] Party ohne Liedtext mit verspieltem Stil: der Titelblock wird groß (Titel, Interpret, Knöpfe),
// ohne sich zu überlappen oder aus dem Fenster zu ragen; ohne verspielten Stil bleibt er wie bisher.
async function partyNolyrPlay() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("party");
  await T.js(`__sp.resetArtists(); 1`);
  // Song 3 hat keinen Liedtext (fake-spotify.js noLyrics)
  for (let k = 0; k < 8 && (await T.js(`__sp.now().i`)) !== 3; k++) {
    await T.js(`Spicetify.Player.next(); 1`);
    await wait(400);
  }
  await until(() => T.js(`__sp.now().i === 3`), 3000, "nolyr: Song 3");
  await until(() => T.js(`document.getElementById("mirage-immersive").classList.contains("is-nolyr")`), 8000, "nolyr: Layout ohne Liedtext");
  const playOn = () => T.js(`document.getElementById("mirage-immersive").classList.contains("m-play")`);
  const setPlay = async (on) => {
    if ((await playOn()) === on) return;
    await T.js(`__menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="lyrPlayful"]')`), 3000, "nolyr: Schalter verspielt");
    await T.js(`document.querySelector('.mirage-settings input[data-key="lyrPlayful"]').click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    // (der Schalter lädt den Liedtext neu – erst dann steht die Klasse)
    await until(async () => (await playOn()) === on, 4000, "nolyr: verspielt " + on);
  };
  const m = () => T.js(`(async () => {
    await new Promise((r) => setTimeout(r, 1200)); // Übergänge abwarten
    const im = document.getElementById("mirage-immersive"), r = (s) => im.querySelector(s).getBoundingClientRect();
    const ti = r(".m-im-title"), ar = r(".m-im-artist"), co = r(".m-im-controls"), cv = r(".m-im-cover-wrap");
    const over = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    return { font: parseFloat(getComputedStyle(im.querySelector(".m-im-title")).fontSize), ctl: Math.round(co.height),
      inWin: [ti, ar, co].every((x) => x.left >= -1 && x.right <= innerWidth + 1 && x.top >= -1 && x.bottom <= innerHeight + 1),
      hits: [over(ti, co), over(ar, co), over(ti, cv), over(co, cv)].map(Number).join("") };
  })()`);
  const sizes = [[1600, 900], [820, 620]];
  try {
    for (const [w, h] of sizes) {
      T.win.setContentSize(w, h);
      await setPlay(false);
      const off = await m();
      await setPlay(true);
      const on = await m();
      ok(on.font >= off.font * 1.35 && on.ctl > off.ctl, `nolyr ${w}×${h}: verspielt ist der Titelblock größer: ${JSON.stringify([off, on])}`);
      ok(on.inWin && on.hits === "0000", `nolyr ${w}×${h}: groß, aber im Fenster und ohne Überlappung: ${JSON.stringify(on)}`);
      if (SHOTS) (fs.mkdirSync(SHOTS, { recursive: true }), await T.shot(path.join(SHOTS, `party-nolyr-play-${w}x${h}.png`)));
    }
  } finally {
    if (!T.gone) T.win.setContentSize(1280, 800);
  }
}
CASES.push(["party-nolyr-play", partyNolyrPlay]);

// Hintergrundgesang „(hey)“ unter der Zeile: bleibt in EINER Zeile (Karaoke-Wörter dürfen ihre Breite nicht
// kleinrechnen – negative waagrechte Ränder ließen „)“ in eine eigene Zeile brechen) – in Party, Liedtext,
// normal und verspielt
async function lyricsNoWrap() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  for (const mode of ["party", "lyrics"]) {
    await toMode(mode);
    for (const playful of [false, true]) {
      const m = await T.js(`(async () => {
        const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
        const inner = box.querySelector(".m-im-lyrics-inner") || box;
        const had = { k: im.classList.contains("is-karaoke"), p: box.classList.contains("is-playful") };
        im.classList.add("is-karaoke");
        box.classList.toggle("is-playful", ${playful});
        im.classList.toggle("is-plyr", ${playful});
        const line = document.createElement("div");
        line.className = "m-im-line is-active e2e-wrap";
        line.innerHTML = '<span class="m-im-words"><span class="m-w">Are</span> <span class="m-w">you</span> <span class="m-w">feeling</span> <span class="m-w">the</span> <span class="m-w">vibe</span><span class="is-bg m-im-bgl"><span class="m-w is-bg">(hey</span><span class="m-w is-bg">)</span></span></span>';
        inner.prepend(line);
        await new Promise((r) => setTimeout(r, 400));
        const ws = [...line.querySelectorAll(".m-im-bgl .m-w")].map((w) => Math.round(w.getBoundingClientRect().top));
        const mains = [...line.querySelectorAll(".m-im-words > .m-w")];
        // (negativ nur so weit, wie Polster dieselbe Seite wieder auffüllt: die Malfläche der Wörter im verspielten Stil –
        // Polster links/rechts, gleich großer negativer Rand, user.css – ändert die Breite im Satz nicht)
        const neg = [...line.querySelectorAll(".m-w")].some((w) => {
          const cs = getComputedStyle(w);
          return parseFloat(cs.marginLeft) + parseFloat(cs.paddingLeft) < -0.5 || parseFloat(cs.marginRight) + parseFloat(cs.paddingRight) < -0.5;
        });
        const tops = mains.map((w) => Math.round(w.getBoundingClientRect().top));
        line.remove();
        im.classList.toggle("is-karaoke", had.k);
        box.classList.toggle("is-playful", had.p);
        im.classList.toggle("is-plyr", had.p);
        return { bgl: ws, oneBgLine: Math.max(...ws) - Math.min(...ws) < 4, mainOneLine: Math.max(...tops) - Math.min(...tops) < 4, neg };
      })()`);
      const tag = `${mode}${playful ? ", verspielt" : ""}`;
      ok(m.oneBgLine, `umbruch (${tag}): „(hey)“ bleibt in einer Zeile: ${m.bgl}`);
      ok(m.mainOneLine, `umbruch (${tag}): die kurze Hauptzeile bleibt in einer Zeile`);
      ok(!m.neg, `umbruch (${tag}): Karaoke-Wörter ohne negative waagrechte Ränder (über ihr Polster hinaus)`);
    }
  }
  await toMode("party");
}
CASES.push(["lyrics-no-wrap", lyricsNoWrap]);

// Party: Lautstärke-Regler in der Steuerung – sichtbar und bedienbar, solange die Steuerung da ist, im Ruhe-Modus mit
// ihr ausgeblendet; die übrigen Extras (Herz, Song-Menü …) bleiben dort weg
async function partyVolume() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("party");
  const st = (idle) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), was = im.classList.contains("is-idle");
    im.classList.toggle("is-idle", ${idle});
    await new Promise((r) => setTimeout(r, 800));
    const vol = im.querySelector(".m-im-volume"), ex = im.querySelector(".m-im-extras"), cs = getComputedStyle(ex), r = vol.getBoundingClientRect(), c = im.querySelector(".m-im-controls").getBoundingClientRect();
    const others = [...ex.children].filter((x) => !x.classList.contains("m-im-vol")).some((x) => x.getClientRects().length);
    // Party dimmt den ganzen Titelblock (Kinder auf 0.6) – der Regler soll so deutlich sein wie die Knöpfe darüber
    const ctl = +getComputedStyle(im.querySelector(".m-im-controls")).opacity;
    const out = { shown: r.width > 40 && r.height > 0, opacity: +cs.opacity, ctl, pe: cs.pointerEvents, others, below: r.top >= c.bottom - 2 && r.top - c.bottom < 120 };
    im.classList.toggle("is-idle", was);
    return out;
  })()`);
  const a = await st(false);
  ok(a.shown && a.opacity >= a.ctl - 0.05 && a.opacity > 0.3 && a.pe !== "none", "lautstärke: Regler in der Party-Steuerung sichtbar: " + JSON.stringify(a));
  ok(a.below, "lautstärke: direkt unter den Knöpfen");
  ok(!a.others, "lautstärke: sonst keine Extras in der Party-Steuerung");
  const b = await st(true);
  ok(b.opacity < 0.05 && b.pe === "none", "lautstärke: im Ruhe-Modus mit der Steuerung ausgeblendet: " + JSON.stringify(b));
  // bedienen: Regler auf 30 % → Spotify-Lautstärke folgt
  // (danach wieder auf den alten Wert – die Testumgebung prüft am Ende, dass die Lautstärke zurück ist)
  const v = await T.js(`(async () => {
    const s = document.querySelector("#mirage-immersive .m-im-volume"), old = Spicetify.Player.getVolume();
    const set = async (p) => { s.value = p; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); await new Promise((r) => setTimeout(r, 500)); };
    await set(30);
    const got = Math.round(Spicetify.Player.getVolume() * 100);
    await set(Math.round(old * 100));
    return got;
  })()`);
  ok(Math.abs(v - 30) <= 2, "lautstärke: Regler stellt die Lautstärke: " + v);
}
CASES.push(["party-volume", partyVolume]);

// Party + verspielt: nur der Block unter dem Liedtext wird kleiner, damit die Liedtext-Fläche (und mit ihr die an
// ihre Höhe gebundene Schrift) wächst. Cover bleibt gleich groß; im normalen Stil ändert sich nichts.
async function playfulRoom() {
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await toMode("party");
  const measure = (playful) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics"), had = box.classList.contains("is-playful");
    box.classList.toggle("is-playful", ${playful});
    im.classList.toggle("is-plyr", ${playful});
    await new Promise((r) => setTimeout(r, 1200));
    const R = (s) => im.querySelector(s).getBoundingClientRect();
    // Cover: Layoutbreite (offsetWidth) – die sichtbare pulsiert im Takt (scale)
    const out = { cover: im.querySelector(".m-im-cover-wrap").offsetWidth, lyricsH: Math.round(R(".m-im-lyrics").height), metaH: Math.round(R(".m-im-meta").height), zoom: getComputedStyle(im.querySelector(".m-im-meta")).zoom, title: Math.round(R(".m-im-title").height) };
    box.classList.toggle("is-playful", had);
    im.classList.toggle("is-plyr", had);
    return out;
  })()`);
  const n = await measure(false), p = await measure(true);
  console.log(`  platz: normal ${JSON.stringify(n)} · verspielt ${JSON.stringify(p)}`);
  ok(p.cover === n.cover, `platz: Cover bleibt gleich groß (${n.cover} / ${p.cover})`);
  ok(p.metaH < n.metaH * 0.85, `platz: Block unter dem Liedtext kleiner (${n.metaH} → ${p.metaH})`);
  ok(p.lyricsH > n.lyricsH, `platz: Liedtext-Fläche größer (${n.lyricsH} → ${p.lyricsH})`);
  ok(String(n.zoom) === "1", "platz: normaler Stil unverändert (zoom " + n.zoom + ")");
}
CASES.push(["playful-room", playfulRoom]);

/* ---- Zeilen überdecken sich nie: die Tinte (Glyphen-Fläche je Wort, nach allen Verschiebungen, Drehungen und
   Größen) zweier benachbarter Liedtext-Zeilen schneidet sich nicht – verspielt (Dezent/Verspielt/Wild) und im normalen
   Stil (dort mit Umschrift- und Übersetzungs-Zeile), in Liedtext, Mix und Party, bei 820×620, 1600×900 und 2560×1400.
   Die Zeilen kommen aus dem echten Plan (lyricstyle.planPlayful) über Beispiel-Songs und fixtures/ink-lines.js
   (Hintergrundgesang in Klammern direkt vor einer Zeile in engen Großbuchstaben, lange umbrechende Zeilen …) und
   stehen in einer eigenen Textfläche neben der echten; jede Zeile ist einmal die aktive (vergrößert, alle Wörter
   gelandet). Gemessen wird der Ruhezustand (Überblendungen und Animationen aus).
   E2E_SHOTS=<Ordner>: Bilder der Stellen mit Hintergrundgesang; E2E_INK=report: Funde nur melden statt scheitern */
// Zeilen eines Songs wie immersive.js sie baut (Wörter einzeln, Klammern am Zeilenende als kleine Zeile darunter),
// mit den Klassen und Variablen des Plans. o.hand: Handschrift (lyrichand.js), o.d: Analyse (Schläge),
// o.sing: Einzähler-Marken (singalong.js) an den Zeilen nach einer langen Pause – alle gefüllt, o.sing = Zahl: so viele
function lineSpecs(M, song, level, seed, o = {}) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const css = (v) => esc(Object.entries(v || {}).map(([a, b]) => a + ":" + b).join(";"));
  const words = song.words.map((ws, i) => {
    const bgs = song.lines[i].bg ? [] : M.bgFlags(ws.map((w) => w.text));
    return ws.map((w, k) => ({ ...w, bg: !!bgs[k] }));
  });
  const plan = M.STYLE.planPlayful(song.lines, words, o.d || null, { lexicon: M.LEX, neg: M.NEG, parts: song.parts, level, seed, hand: o.hand || "", ...(o.mood ? { mood: o.mood } : {}) });
  const cin = new Map();
  if (o.sing) for (const e of M.SING.planSing(song.lines, words, { beats: song.beats })) if (e.marks) cin.set(e.i, e.marks.at.length);
  return song.lines.map((l, i) => {
    const ws = words[i], p = plan[i];
    let tail = ws.length;
    while (tail > 0 && ws[tail - 1].bg) tail--;
    const under = tail > 0 && tail < ws.length;
    const held = new Set(M.SING ? M.SING.heldAt(ws) : []);
    const span = (w, k) => {
      const pw = p.words[k] || { cls: [], vars: {} };
      // wie lyricstyle.js letters(): zerlegt wird auch ohne eigene Posen (chars: true – Karaoke in Buchstaben, Welle);
      // ohne Buchstaben stand ein „is-split“-Wort ohne Füllung da (seit die Füllung zerlegter Wörter aus ist, 65acc79)
      const inner = Array.isArray(pw.chars) ? pw.chars.map((c, ci) => `<span class="m-ch" style="--ci:${ci};${css(c.vars)}">${esc(c.ch)}</span>`).join("") : pw.chars ? [...String(w.text)].map((ch, ci) => `<span class="m-ch" style="--ci:${ci}">${esc(ch)}</span>`).join("") : esc(w.text);
      return `<span class="${["m-w", w.bg ? "is-bg" : "", held.has(k) ? "is-sa-held" : "", o.wf ? o.wf.wordClass(w.text) : "", ...pw.cls].filter(Boolean).join(" ")}" style="${css(pw.vars)}"${pw.tx ? ` data-tx="${esc(pw.tx)}"` : ""}>${inner}</span>`;
    };
    // wie immersive.js mkLine: Silben ohne Leerzeichen (sp: false) stehen ohne Lücke – [1.35] mit Wort-Verbinder
    // (wordfit.js joinAfter), sonst ein Leerzeichen
    const run = (list, off) => list.map((w, k) => span(w, off + k) + (k === list.length - 1 ? "" : w.sp === false ? (o.wf ? o.wf.joinAfter(w.text, list[k + 1].text) : "") : " ")).join("");
    const main = run(ws.slice(0, under ? tail : ws.length), 0);
    const sub = under ? `<span class="m-im-bgl">${run(ws.slice(tail), tail)}</span>` : "";
    const n = cin.get(i) || 0, on = typeof o.sing === "number" ? o.sing : n;
    const marks = n ? `<span class="m-im-cin is-in" aria-hidden="true">${Array.from({ length: n }, (_, k) => (k < on ? '<i class="is-on"></i>' : "<i></i>")).join("")}</span>` : "";
    return { cls: ["m-im-line", l.bg ? "is-bgline" : "", n ? "is-sa-next is-sa-long" : "", ...p.cls].filter(Boolean).join(" "), style: css(p.vars), html: `<span class="m-im-words">${main}${sub}</span>${marks}`, text: l.text, t: p.t, set: plan.sets[i], cin: n };
  });
}
async function playfulInk() {
  DECK ||= require(path.join(ROOT, "tests", "unit", "load.js")).load("lyricdeck.js");
  STYLE ||= require(path.join(ROOT, "tests", "unit", "load.js")).load("lyricstyle.js");
  const { bgFlags } = require(path.join(ROOT, "tests", "unit", "load.js")).load("lyricvoices.js");
  const { LEX, NEG } = require(path.join(ROOT, "tests", "unit", "load.js")).load("lexicon.js");
  const { inkSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "ink-lines.js"));
  const { build } = require(path.join(ROOT, "tests", "unit", "fixtures", "playful-songs.js"));
  const { buildHand } = require(path.join(ROOT, "tests", "unit", "fixtures", "hand-songs.js"));
  const SING = require(path.join(ROOT, "tests", "unit", "load.js")).load("singalong.js");
  const specs = (song, level, seed, o) => lineSpecs({ STYLE, bgFlags, LEX, NEG, SING }, song, level, seed, o);
  // „inkbg“: dieselben Zeilen, der Hintergrundgesang aber als eigene Zeile der Quelle (l.bg, ohne Klammern – kleiner
  // gesetzt und im normalen Stil dicht unter die Zeile davor gerückt)
  const inkBg = inkSong();
  inkBg.lines = inkBg.lines.map((l, i) => {
    if (!(l.text.startsWith("(") && l.text.endsWith(")"))) return l;
    const text = l.text.slice(1, -1);
    inkBg.words[i] = inkBg.words[i].map((w, k, a) => ({ ...w, text: w.text.slice(k ? 0 : 1, k === a.length - 1 ? -1 : undefined) }));
    return { ...l, text, bg: true };
  });
  const songs = [["ink", inkSong()], ["inkbg", inkBg], ["party", build("party")], ["ballad", build("ballad")], ["club", build("club")], ["rap", build("rap")]];
  // [1.35] je Handschrift ein Song mit ihrem Genre (eine Saat; nur verspielt) und der Song mit langem Intro, an dessen
  // Zeilen nach einer Pause die Einzähler-Marken stehen (auch im normalen Stil)
  for (const name of ["rap2", "ballad2", "rock1", "grid2", "metal1", "sway1", "swing1", "anthem1"]) {
    const x = buildHand(name);
    songs.push(["h-" + name, x, { hand: x.hand, d: { beats: x.beats, bars: x.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 } }]);
  }
  songs.push(["countin", buildHand("countin"), { sing: true }]);
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  // die echten Schriften (wie im Fall „playful“): Outfit und die sechs Anzeige-Schriften als data:-Adressen
  const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
  await T.js(`(async () => {
    const st = document.createElement("style");
    st.id = "e2e-ink";
    st.textContent = ${JSON.stringify(fontCss)} + "#mirage-immersive .m-im-lyrics-inner.e2e-ink, #mirage-immersive .m-im-lyrics-inner.e2e-ink * { transition: none !important; animation: none !important } #mirage-immersive .m-im-lyrics.e2e-inkon > .m-im-lyrics-inner:not(.e2e-ink) { display: none }";
    document.head.append(st);
    const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
    await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
    return 1;
  })()`);
  // im Bild: eigene Textfläche füllen, jede Zeile einmal aktiv, Tinte der Nachbarn vergleichen
  const measure = (list, level, shot) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr"), s: box.classList.contains("is-lv-subtle"), w: box.classList.contains("is-lv-wild") };
    const level = ${JSON.stringify(level)}, playful = level !== "normal";
    box.classList.toggle("is-playful", playful);
    im.classList.toggle("is-plyr", playful);
    box.classList.toggle("is-lv-subtle", level === "subtle");
    box.classList.toggle("is-lv-wild", level === "wild");
    box.classList.add("e2e-inkon");
    // (Mitsing-Hilfe an: die Marken des Einzählers zählen zur Tinte ihrer Zeile)
    had.sing = box.classList.contains("is-sing");
    box.classList.add("is-sing");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-ink";
    const LIST = ${JSON.stringify(list)};
    const els = LIST.map((s, i) => {
      const d = document.createElement("div");
      d.className = s.cls;
      d.dir = "auto";
      d.style.cssText = s.style;
      d.innerHTML = s.html;
      // normaler Stil: Umschrift und Übersetzung als Unterzeilen (jede dritte Zeile)
      if (!playful && i % 3 === 0) {
        const r = document.createElement("div"), t = document.createElement("div");
        r.className = "m-im-rom";
        r.textContent = "romanisation of " + s.text;
        t.className = "m-im-tr";
        t.textContent = "translation of " + s.text;
        d.append(r, t);
      }
      inner.append(d);
      return d;
    });
    box.append(inner);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    // Tinte einer Zeile: je Textstück die Fläche nach allen Verschiebungen (Range), oben und unten auf die wirklich
    // gezeichneten Glyphen gekürzt (Leinwand-Messung des Textes in seiner Schrift: Umlaute, Unterlängen, Klammern,
    // Großbuchstaben zählen, der leere Raum der Schrift darüber und darunter nicht)
    const cx = document.createElement("canvas").getContext("2d");
    const ink = (ln) => {
      const out = [], tw = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode()); ) {
        if (!n.data.trim()) continue;
        const pe = n.parentElement, cs = getComputedStyle(pe), fs = parseFloat(cs.fontSize) || 16;
        cx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
        const tx = cs.textTransform === "uppercase" ? n.data.trim().toUpperCase() : n.data.trim();
        const m = cx.measureText(tx), full = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
        const r = document.createRange();
        r.selectNodeContents(n);
        for (const q of r.getClientRects()) {
          if (q.width < 1) continue;
          const k = full > 0 ? q.height / full : 1;
          out.push({ l: q.left, r: q.right, t: q.top + Math.max(0, m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * k, b: q.bottom - Math.max(0, m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * k, fs, tx: tx.slice(0, 14) });
        }
      }
      // Einzähler-Marken: je Marke ihre Fläche
      for (const dot of ln.querySelectorAll(".m-im-cin i")) {
        const q = dot.getBoundingClientRect();
        if (q.width >= 1) out.push({ l: q.left, r: q.right, t: q.top, b: q.bottom, fs: parseFloat(getComputedStyle(ln).fontSize) || 16, tx: "Marke" });
      }
      return out;
    };
    const bad = new Map();
    let pairs = 0, shotAt = -1;
    for (let i = 0; i < els.length; i++) {
      els.forEach((e, k) => {
        e.classList.toggle("is-active", k === i);
        e.classList.toggle("is-past", k < i);
        e.style.setProperty("--d", Math.min(Math.abs(k - i), 6));
      });
      els[i].querySelectorAll(".m-w").forEach((w) => w.classList.add("is-sung"));
      const near = [i - 2, i - 1, i, i + 1, i + 2].filter((k) => k >= 0 && k < els.length).map((k) => [k, ink(els[k])]);
      // Reihen derselben Zeile (umbrochen, Schlüsselwort auf eigener Reihe, kleine Zeile in Klammern darunter)
      {
        const A = near.find(([k]) => k === i)[1];
        pairs++;
        let worst = 0, what = "";
        for (const x of A) for (const y of A) {
          if ((y.t + y.b) / 2 - (x.t + x.b) / 2 < 0.45 * Math.min(x.fs, y.fs)) continue;
          const w = Math.min(x.r, y.r) - Math.max(x.l, y.l), h = Math.min(x.b, y.b) - Math.max(x.t, y.t);
          if (w > 1 && h > 1 && h > worst) (worst = h), (what = "„" + x.tx + "“ / „" + y.tx + "“");
        }
        if (worst) {
          const key = i + "|" + i;
          if (!bad.has(key) || bad.get(key).px < worst) bad.set(key, { px: Math.round(worst * 10) / 10, what, a: LIST[i].text.slice(0, 40), b: "(Reihen derselben Zeile)", active: i, ta: (els[i].className.match(/is-t-[a-z]+/) || [""])[0], tb: (els[i].className.match(/is-f-[a-z]+/) || [""])[0] });
        }
      }
      for (let a = 0; a + 1 < near.length; a++) {
        const [ka, A] = near[a], [kb, B] = near[a + 1];
        pairs++;
        let worst = 0, what = "";
        for (const x of A) for (const y of B) {
          // zwischen zwei Zeilen bleibt Luft: mindestens 5 % der kleineren Schriftgröße (sonst „kleben“ sie aneinander)
          const air = 0.05 * Math.min(x.fs, y.fs);
          const w = Math.min(x.r, y.r) - Math.max(x.l, y.l), h = Math.min(x.b, y.b) - Math.max(x.t, y.t) + air;
          if (w > 1 && h > 1 && h > worst) (worst = h), (what = "„" + x.tx + "“ / „" + y.tx + "“");
        }
        if (worst) {
          const key = ka + "|" + kb;
          if (!bad.has(key) || bad.get(key).px < worst) bad.set(key, { px: Math.round(worst * 10) / 10, what, a: LIST[ka].text.slice(0, 40), b: LIST[kb].text.slice(0, 40), active: i, ta: (els[ka].className.match(/is-t-[a-z]+/) || [""])[0], tb: (els[kb].className.match(/is-t-[a-z]+/) || [""])[0] });
        }
      }
      els[i].querySelectorAll(".m-w").forEach((w) => w.classList.remove("is-sung"));
    }
    // fürs Bild: die Zeile nach dem langen Hintergrundgesang aktiv, in die Mitte der Fläche geschoben
    if (${JSON.stringify(!!shot)}) {
      shotAt = LIST.findIndex((s) => s.text.startsWith("IHRE MINIBAR"));
      if (shotAt >= 0) {
        els.forEach((e, k) => {
          e.classList.toggle("is-active", k === shotAt);
          e.classList.toggle("is-past", k < shotAt);
          e.style.setProperty("--d", Math.min(Math.abs(k - shotAt), 6));
        });
        els[shotAt].querySelectorAll(".m-w").forEach((w) => w.classList.add("is-sung"));
        inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.5 - els[shotAt].offsetTop - els[shotAt].offsetHeight / 2) + "px)";
        window.__e2eInk = { inner, had };
        return { bad: [...bad.values()], pairs, n: els.length, shot: true };
      }
    }
    inner.remove();
    box.classList.remove("e2e-inkon");
    box.classList.toggle("is-sing", had.sing);
    box.classList.toggle("is-playful", had.p);
    im.classList.toggle("is-plyr", had.q);
    box.classList.toggle("is-lv-subtle", had.s);
    box.classList.toggle("is-lv-wild", had.w);
    return { bad: [...bad.values()], pairs, n: els.length };
  })()`);
  const unshot = () => T.js(`(() => {
    const x = window.__e2eInk;
    if (!x) return 0;
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    x.inner.remove();
    box.classList.remove("e2e-inkon");
    box.classList.toggle("is-sing", !!x.had.sing);
    box.classList.toggle("is-playful", x.had.p);
    im.classList.toggle("is-plyr", x.had.q);
    box.classList.toggle("is-lv-subtle", x.had.s);
    box.classList.toggle("is-lv-wild", x.had.w);
    delete window.__e2eInk;
    return 1;
  })()`);
  const fails = [];
  let pairs = 0;
  try {
    for (const [w, h] of (process.env.E2E_INK_SIZES || "820x620,1600x900,2560x1400").split(",").map((x) => x.split("x").map(Number))) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "mix", "party"]) {
        await toMode(m);
        await wait(300);
        let found = 0;
        for (const level of ["normal", "subtle", "playful", "wild"]) {
          for (const seed of level === "normal" ? ["a"] : ["a", "b", "c"]) {
            for (const [name, song, extra] of songs) {
              // (Handschrift-Songs: eine Saat, nur verspielt; der Einzähler-Song auch im normalen Stil)
              if (extra && seed !== "a") continue;
              if (extra?.hand && level === "normal") continue;
              const list = specs(song, level === "normal" ? "playful" : level, name + seed, extra);
              const shot = SHOTS && name === "ink" && seed === "a";
              const r = await measure(list, level, shot);
              if (r.shot) {
                await wait(150);
                await T.shot(path.join(SHOTS, `ink-${m}-${w}x${h}-${level}.png`));
                await unshot();
              }
              pairs += r.pairs;
              found += r.bad.length;
              for (const b of r.bad) fails.push(`${w}×${h} ${m} ${level}/${name}${seed}: ${b.px} px ${b.what} – „${b.a}“ ${b.ta} / „${b.b}“ ${b.tb}`);
            }
          }
        }
        console.log(`  tinte ${w}×${h} ${m}: ${found} Funde`);
      }
    }
  } finally {
    await unshot().catch(() => {});
    await T.js(`document.getElementById("e2e-ink")?.remove(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  console.log(`  tinte: ${pairs} Zeilenpaare (6 Songs + 8 Handschriften + Einzähler × Normal/Dezent/Verspielt/Wild × Liedtext/Mix/Party × 3 Fenstergrößen), ${fails.length} Überdeckungen`);
  if (fails.length) console.log("    " + fails.slice(0, process.env.E2E_INK === "report" ? 3000 : 60).join("\n    "));
  if (process.env.E2E_INK !== "report") ok(!fails.length, "tinte: Zeilen überdecken sich:\n    " + fails.slice(0, 12).join("\n    "));
}
CASES.push(["playful-ink", playfulInk]);

// 1.35 Automatik: eigenes, verstecktes Fenster mit eigenem Speicher (wie update-note) – so beginnt der Fall als frische
// Installation (Automatik ab Werk) und kann danach einen Bestandsnutzer nachstellen, ohne das große Bild umzustellen.
// „e2e:ownSettings“ lässt die Testseite die Einstellungen dieses Fensters in Ruhe.
async function autoWindow(part, w, h) {
  session.fromPartition(part).webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(http|ws):\/\/(localhost|127\.0\.0\.1)|^data:|^blob:|^devtools:/.test(d.url) }));
  const W = new Win("Auto", new BrowserWindow({ width: w, height: h, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: false, contextIsolation: false, partition: part } }));
  W.wc.setFrameRate(24);
  // leere Seite derselben Herkunft: dort den Speicher vorbereiten, bevor das Theme zum ersten Mal lädt
  await W.win.loadURL(PAGE + "__blank").catch(() => {});
  await W.js(`localStorage.clear(); localStorage.setItem("e2e:ownSettings", "1"); 1`);
  W.load = async (settings) => {
    if (settings) await W.js(`localStorage.setItem("mirage:settings", ${JSON.stringify(JSON.stringify(settings))}); localStorage.setItem("mirage:welcomed", "1"); 1`);
    await W.win.loadURL(PAGE + "__theme");
    await until(() => W.js(`document.readyState === "complete" && typeof __sp === "object" && typeof __menu === "object" && !!__menu.brightness`), 8000, "auto: Theme geladen");
    // die Einführung der frischen Installation (kommt nach 5 s) soll hier nichts verdecken
    await W.js(`document.head.append(Object.assign(document.createElement("style"), { textContent: ".mirage-welcome{display:none!important}" })); 1`);
  };
  W.stored = () => W.js(`JSON.parse(localStorage.getItem("mirage:settings") || "{}")`);
  W.im = () => W.js(`(() => {
    const im = document.getElementById("mirage-immersive");
    if (!im) return null;
    const a = im.querySelector(".m-im-auto"), sel = im.querySelector('.m-im-tablist [aria-selected="true"]'), ind = im.querySelector(".m-im-ind");
    return { on: im.classList.contains("is-on"), mode: im.dataset.mode, auto: a?.getAttribute("aria-pressed"), label: a?.getAttribute("aria-label") || "", av: im.classList.contains("is-av"),
      sel: sel?.dataset.mode || "", tabs: im.querySelectorAll('.m-im-tablist [role="tab"]').length, list: im.querySelector(".m-im-tablist")?.getAttribute("role"),
      indOff: sel && ind ? Math.round(Math.abs(ind.getBoundingClientRect().left - sel.getBoundingClientRect().left)) : -1, title: __sp.now().title, i: __sp.now().i };
  })()`);
  // der Balken gleitet zum gewählten Reiter – auf langsamen Rechnern (CI) dauert das länger als eine feste Pause:
  // bis zu 3 s × SLOW warten, dass er ankommt, sonst den letzten Stand zurückgeben (der Fall meldet dann die Abweichung)
  W.landed = () => until(async () => { const x = await W.im(); return x.indOff >= 0 && x.indOff <= 2 && x; }, 3000, "auto-view: Balken angekommen").catch(() => W.im());
  W.mode = (m, ms, what) => until(async () => { const s = await W.im(); return s && s.mode === m && s.sel === m && s; }, ms, what);
  return W;
}
async function autoView() {
  const W = await autoWindow("e2e-autoview", 1000, 700);
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await wait(900);
    await W.shot(path.join(SHOTS, name + ".png"));
  };
  try {
    // ---- frische Installation: Automatik ab Werk, die Ansicht wählt sich selbst
    await W.load();
    await W.js(`document.querySelector(".mirage-welcome")?.remove(); __sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
    // Song 0 hat zeitgenauen Liedtext; das Fenster ist für die zwei Spalten des Mix zu schmal → Liedtext
    let s = await W.mode("lyrics", 6000, "auto-view: zeitgenauer Liedtext → Ansicht Liedtext");
    ok(s.auto === "true" && s.av && /Liedtext/.test(s.label), "auto-view: „Auto“ ist an und nennt die Ansicht: " + JSON.stringify(s));
    ok(s.tabs === 6 && s.list === "tablist", "auto-view: sechs Reiter in der Reiterliste, „Auto“ gehört nicht dazu: " + JSON.stringify(s));
    s = await W.landed();
    ok(s.indOff >= 0 && s.indOff <= 2, "auto-view: der Balken sitzt auf dem gewählten Reiter: " + s.indOff + " px");
    await shot("auto-tabs-1000x700");
    // nächste Songs mit Text: bleibt; Song 3 hat keinen Text → Visualizer
    for (let k = 0; k < 2; k++) {
      await W.js(`Spicetify.Player.next(); 1`);
      await wait(1500);
      s = await W.im();
      ok(s.mode === "lyrics", "auto-view: mit Text bleibt die Ansicht: " + JSON.stringify(s));
    }
    await W.js(`Spicetify.Player.next(); 1`);
    s = await W.mode("viz", 8000, "auto-view: Song ohne Liedtext → Visualizer");
    ok(s.i === 3 && s.auto === "true", "auto-view: der Song ohne Text ist Song 3: " + JSON.stringify(s));
    s = await W.landed();
    ok(s.indOff >= 0 && s.indOff <= 2, "auto-view: Balken auf „Visualizer“: " + s.indOff);
    // wieder ein Song mit Text: der Visualizer passt noch – erst beim zweiten in Folge zurück zum Liedtext
    await W.js(`Spicetify.Player.next(); 1`);
    await wait(2500);
    ok((await W.im()).mode === "viz", "auto-view: ein einzelner Song mit Text wechselt nicht gleich zurück");
    await W.js(`Spicetify.Player.next(); 1`);
    await W.mode("lyrics", 8000, "auto-view: zweiter Song mit Text in Folge → Liedtext");
    // Taste 1 legt fest: Cover, „Auto“ geht aus – und bleibt bei den nächsten Songs
    await W.js(`__sp.press("Digit1"); 1`);
    s = await W.mode("cover", 3000, "auto-view: Taste 1 → Cover");
    ok(s.auto === "false" && !s.av && /Cover/.test(s.label), "auto-view: festgelegt, „Auto“ ist aus: " + JSON.stringify(s));
    for (let k = 0; k < 2; k++) {
      await W.js(`Spicetify.Player.next(); 1`);
      await wait(1800);
      ok((await W.im()).mode === "cover", "auto-view: festgelegte Ansicht bleibt beim Songwechsel");
    }
    await shot("auto-tabs-pinned-1000x700");
    // Taste 0: Automatik wieder an → gleich zur passenden Ansicht
    await W.js(`__sp.press("Digit0"); 1`);
    s = await until(async () => { const x = await W.im(); return x.auto === "true" && x.mode !== "cover" && x; }, 6000, "auto-view: Taste 0 schaltet „Auto“ wieder ein");
    ok(["lyrics", "viz"].includes(s.mode), "auto-view: nach „Auto“ die passende Ansicht: " + JSON.stringify(s));
    // Klick auf einen Reiter legt ebenfalls fest; Klick auf „Auto“ gibt zurück
    await W.click('#mirage-immersive .m-im-tablist [data-mode="mix"]');
    s = await W.mode("mix", 3000, "auto-view: Reiter Mix");
    ok(s.auto === "false", "auto-view: Klick auf einen Reiter legt fest");
    await W.click("#mirage-immersive .m-im-auto");
    s = await until(async () => { const x = await W.im(); return x.auto === "true" && x; }, 3000, "auto-view: Klick auf „Auto“");
    // Podcast-Folge: Cover; danach Musik: zurück
    await W.js(`__sp.playSpecial("episode"); 1`);
    await W.mode("cover", 6000, "auto-view: Podcast → Cover");
    await W.js(`Spicetify.Player.next(); 1`);
    s = await until(async () => { const x = await W.im(); return x.mode !== "cover" && x; }, 8000, "auto-view: nach dem Podcast wieder Musik");
    ok(["lyrics", "viz"].includes(s.mode), "auto-view: Musik nach dem Podcast: " + JSON.stringify(s));
    // Party wird nie von selbst verlassen
    await W.click('#mirage-immersive .m-im-tablist [data-mode="party"]');
    await W.mode("party", 4000, "auto-view: Party");
    await W.js(`document.querySelector("#mirage-immersive .m-im-auto").click(); 1`);
    await until(async () => (await W.im()).auto === "true", 3000, "auto-view: „Auto“ in der Party an");
    for (let k = 0; k < 2; k++) {
      await W.js(`Spicetify.Player.next(); 1`);
      await wait(1800);
      ok((await W.im()).mode === "party", "auto-view: Party bleibt Party");
    }
    // breites Fenster: Bild der Reiterleiste; mit Analyse und Platz für zwei Spalten wählt die Automatik den Mix
    await W.js(`document.querySelector('#mirage-immersive .m-im-tablist [data-mode="cover"]').click(); 1`);
    await W.mode("cover", 3000, "auto-view: zurück zum Cover");
    W.win.setContentSize(1600, 900);
    await wait(600);
    await W.js(`__sp.allAnalysis(true); Spicetify.Player.next(); 1`);
    await wait(1500);
    while ((await W.js(`__sp.lyrics(__sp.now().uri).length`)) === 0) { await W.js(`Spicetify.Player.next(); 1`); await wait(1500); }
    await W.js(`__sp.press("Digit0"); 1`);
    await W.mode("mix", 8000, "auto-view: breites Fenster mit Analyse → Mix");
    await shot("auto-tabs-1600x900");
    W.win.setContentSize(820, 620);
    await wait(300);
    s = await W.landed();
    ok(s.indOff <= 2, "auto-view: Balken stimmt auch im kleinen Fenster: " + s.indOff);
    await shot("auto-tabs-820x620");
    ok(!W.errors.length, "auto-view: Fehler in der Konsole:\n  " + W.errors.slice(0, 5).join("\n  "));

    // ---- Bestandsnutzer: nichts stellt sich still um
    W.win.setContentSize(1000, 700);
    await W.js(`localStorage.removeItem("mirage:auto"); 1`);
    await W.load({ preset: "full", presetBase: "full", glass: true, particles: true, lyrSize: 120, imMode: "cover" });
    await W.js(`document.hasFocus = () => true; __sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
    await until(async () => (await W.im())?.on, 5000, "auto-view: Immersiv offen (Bestand)");
    await wait(3000);
    s = await W.im();
    ok(s.mode === "cover" && s.auto === "false", "auto-view: Bestandsnutzer bleibt bei seiner Ansicht, „Auto“ ist aus: " + JSON.stringify(s));
    await W.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
    // die Notiz kommt einmal, mit zwei Knöpfen; „behalten“ ändert nichts
    const note = () => W.js(`(() => { const n = document.querySelector(".m-autonote:not(.is-gone)"); return n && { text: n.innerText.replace(/\\s+/g, " "), buttons: [...n.querySelectorAll(".m-updnote-btn")].map((b) => b.textContent) }; })()`);
    let n = await until(note, 24000, "auto-view: Notiz für Bestandsnutzer");
    ok(n.buttons.length === 2 && n.buttons[0] === "Auf Automatisch umstellen" && n.buttons[1] === "Meine Einstellungen behalten", "auto-view: Notiz mit zwei Knöpfen: " + JSON.stringify(n));
    await shot("auto-note-1000x700");
    await W.click(".m-autonote .m-updnote-btn", { index: 1 });
    await until(async () => (await W.stored()).autoIntro === "no", 3000, "auto-view: „behalten“ gemerkt");
    let st = await W.stored();
    ok(st.preset === "full" && st.glass === true && st.lyrSize === 120 && st.autoView === false, "auto-view: nach „behalten“ ist alles wie vorher: " + JSON.stringify({ p: st.preset, g: st.glass, l: st.lyrSize, v: st.autoView }));
    // noch einmal als Bestandsnutzer, diesmal umstellen: Automatik an, eigene Werte bleiben
    await W.load({ preset: "full", presetBase: "full", glass: true, particles: true, lyrSize: 120, imMode: "cover" });
    await W.js(`document.hasFocus = () => true; 1`);
    n = await until(note, 24000, "auto-view: Notiz (zweiter Anlauf)");
    await W.click(".m-autonote .m-updnote-btn", { index: 0 });
    await until(async () => (await W.stored()).preset === "auto", 3000, "auto-view: umgestellt auf Automatisch");
    st = await W.stored();
    ok(st.autoIntro === "yes" && st.autoView === true && st.lyrSize === 120 && st.autoTouched?.lyrSize === true, "auto-view: umgestellt, der eigene Wert (Liedtext 120 %) bleibt: " + JSON.stringify({ i: st.autoIntro, v: st.autoView, l: st.lyrSize, t: st.autoTouched }));
    // nächster Start: keine Notiz mehr
    await W.load();
    await W.js(`document.hasFocus = () => true; 1`);
    await wait(17000);
    ok(!(await note()), "auto-view: die Notiz kommt kein zweites Mal");
    ok(!W.errors.length, "auto-view: Fehler in der Konsole:\n  " + W.errors.slice(0, 5).join("\n  "));
  } finally {
    W.win.destroy();
  }
}
CASES.push(["auto-view", autoView]);

// 1.35 Automatik im Einstellungs-Dialog: Schalter, Zeile mit Stufe und Grund, „Auto“ an den Schaltern, ein Griff zu einem
// Schalter führt zu „Eigene“, eigene Werte gehen vor.
async function autoSettings() {
  const W = await autoWindow("e2e-autosettings", 1000, 760);
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await wait(700);
    await W.shot(path.join(SHOTS, name + ".png"));
  };
  const open = async () => {
    await W.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => W.js(`!!document.querySelector(".mirage-settings .m-search")`), 3000, "auto-settings: Einstellungen gehen auf");
  };
  const dlg = () => W.js(`(() => {
    const d = document.querySelector(".mirage-settings"), a = d.querySelector("input[data-auto]"), l = d.querySelector(".m-autoline");
    const tag = (k) => { const x = d.querySelector('[data-key="' + k + '"]'), r = x?.closest(".m-row"); return r ? (r.querySelector(".m-auto-tag") ? "auto" : r.querySelector(".m-autoback") ? "own" : "") : "none"; };
    return { auto: a?.checked, line: l ? l.querySelector("span").textContent : "", tier: l?.dataset.tier || "", re: !!l?.querySelector(".m-autoline-btn"), pick: d.querySelector(".m-presets .is-autopick")?.dataset.preset || "",
      pressed: [...d.querySelectorAll('.m-presets [aria-pressed="true"]')].map((b) => b.dataset.preset).join(), custom: !!d.querySelector(".m-presets ~ .m-note"),
      tags: Object.fromEntries(["glass", "particles", "grain", "tilt", "vizBars", "canvas", "lyrSize", "lyrGap", "vizHeight", "partyLevel", "noFlash", "coverStyle"].map((k) => [k, tag(k)])),
      noFlashDisabled: d.querySelector('input[data-key="noFlash"]').disabled };
  })()`);
  try {
    await W.load();
    await W.js(`document.querySelector(".mirage-welcome")?.remove(); 1`);
    await open();
    let s = await dlg();
    ok(s.auto === true && s.pressed === "" && !s.custom, "auto-settings: frische Installation steht auf „Automatisch“, kein Preset fest gewählt: " + JSON.stringify(s));
    ok(/^(Voll|Ausgewogen|Leicht) – .{12,}/.test(s.line) && s.re, "auto-settings: Zeile mit Stufe und Grund, dazu „Neu messen“: " + s.line);
    ok(s.pick === s.tier, "auto-settings: das gewählte Preset ist markiert: " + s.pick + " / " + s.tier);
    for (const k of ["glass", "particles", "grain", "tilt", "vizBars", "canvas", "lyrSize", "lyrGap", "vizHeight", "partyLevel"]) ok(s.tags[k] === "auto", "auto-settings: „Auto“ an " + k + ": " + s.tags[k]);
    ok(s.tags.noFlash === "" && s.tags.coverStyle === "" && !s.noFlashDisabled, "auto-settings: „Keine Blitze“ und andere Schalter gehören nicht der Automatik");
    // vor der Messung: sichere Mitte; nach der Messung (im Test ohne Grafikkarte) nennt die Zeile den Grund
    if (/Messung/.test(s.line)) {
      await until(() => W.js(`!!JSON.parse(localStorage.getItem("mirage:auto") || "{}").tier`), 30000, "auto-settings: die Messung läuft durch");
      await wait(400);
      await open();
      s = await dlg();
    }
    const measured = await W.js(`JSON.parse(localStorage.getItem("mirage:auto") || "{}")`);
    console.log("  auto-settings: Messung " + JSON.stringify(measured.m) + " → " + measured.score + " Punkte, " + measured.tier + " · Zeile: " + s.line);
    ok(["light", "balanced", "full"].includes(measured.tier) && s.tier === measured.tier, "auto-settings: die Zeile zeigt die gemessene Stufe: " + s.tier + " / " + measured.tier);
    ok(!/Messung folgt/.test(s.line), "auto-settings: nach der Messung steht der Grund da: " + s.line);
    let st = await W.stored();
    ok(st.preset === "auto" && st.presetBase === measured.tier, "auto-settings: gespeichert als Automatisch mit der Stufe als Rahmen: " + st.preset + "/" + st.presetBase);
    await W.js(`document.querySelector('.mirage-settings details[data-group="perf"]').open = true; document.querySelector(".mirage-settings .m-scroll").scrollTop = 0; 1`);
    await shot("auto-settings-1000x760");
    // „Keine Blitze“ an: Automatik lässt es in Ruhe (auch nach „Neu messen“)
    await W.js(`document.querySelector('.mirage-settings input[data-key="noFlash"]').click(); 1`);
    await until(async () => (await W.stored()).noFlash === true, 2000, "auto-settings: Keine Blitze an");
    await W.js(`document.querySelector(".mirage-settings .m-autoline-btn").click(); 1`);
    await until(() => W.js(`(() => { const b = document.querySelector(".mirage-settings .m-autoline-btn"); return !!b && !b.disabled; })()`), 30000, "auto-settings: „Neu messen“ läuft durch");
    st = await W.stored();
    ok(st.noFlash === true && st.calm === false && st.preset === "auto", "auto-settings: „Keine Blitze“ bleibt an, Automatik bleibt: " + JSON.stringify({ n: st.noFlash, p: st.preset }));
    // eigener Wert: Liedtext-Größe von Hand → gehört ab jetzt dem Menschen, mit Weg zurück
    await W.js(`(() => { const r = document.querySelector('.mirage-settings input[data-key="lyrSize"]'); r.closest("details").open = true; r.value = "135"; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); })(); 1`);
    await until(async () => (await dlg()).tags.lyrSize === "own", 2000, "auto-settings: „Wieder automatisch“ an der Liedtext-Größe");
    st = await W.stored();
    ok(st.lyrSize === 135 && st.autoTouched.lyrSize === true && st.preset === "auto", "auto-settings: eigener Wert gemerkt, Automatik bleibt an: " + JSON.stringify({ l: st.lyrSize, t: st.autoTouched, p: st.preset }));
    await W.js(`document.querySelector('.mirage-settings input[data-key="lyrSize"]').closest(".m-row").querySelector(".m-autoback").scrollIntoView({ block: "center" }); 1`);
    await shot("auto-settings-own-1000x760");
    await W.js(`document.querySelector('.mirage-settings input[data-key="lyrSize"]').closest(".m-row").querySelector(".m-autoback").click(); 1`);
    await until(async () => (await dlg()).tags.lyrSize === "auto", 2000, "auto-settings: zurück an die Automatik");
    st = await W.stored();
    ok(st.lyrSize !== 135 && !st.autoTouched.lyrSize, "auto-settings: der Wert folgt wieder dem Plan: " + st.lyrSize);
    // ein Preset-Schalter von Hand → „Eigene“ (wie bei jedem Preset), der Schalter „Automatisch“ geht aus
    await W.js(`(() => { const c = document.querySelector('.mirage-settings input[data-key="tilt"]'); c.closest("details").open = true; c.click(); })(); 1`);
    await until(async () => (await W.stored()).preset !== "auto", 2000, "auto-settings: Schalter angefasst → nicht mehr Automatisch");
    s = await dlg();
    st = await W.stored();
    ok(s.auto === false && !s.line && Object.values(s.tags).every((v) => v !== "auto"), "auto-settings: ohne Automatik keine Marken und keine Zeile: " + JSON.stringify(s));
    ok(["custom", "full", "balanced", "light"].includes(st.preset) && st.presetBase === measured.tier, "auto-settings: „Eigene“ im Rahmen der Stufe: " + st.preset + "/" + st.presetBase);
    // wieder einschalten: Zeile und Marken sind zurück
    await W.js(`document.querySelector(".mirage-settings input[data-auto]").click(); 1`);
    s = await until(async () => { const x = await dlg(); return x.auto && x.line && x; }, 3000, "auto-settings: Automatik wieder an");
    ok(s.tags.tilt === "auto" && (await W.stored()).preset === "auto", "auto-settings: wieder Automatisch: " + JSON.stringify(s.tags));
    // aus über den Schalter: bleibt beim Preset der Stufe, am Aussehen ändert sich nichts
    await W.js(`document.querySelector(".mirage-settings input[data-auto]").click(); 1`);
    await until(async () => (await W.stored()).preset === measured.tier, 3000, "auto-settings: aus = festes Preset der Stufe");
    ok((await dlg()).pressed === measured.tier, "auto-settings: das Preset ist jetzt fest gewählt");
    ok(!W.errors.length, "auto-settings: Fehler in der Konsole:\n  " + W.errors.slice(0, 5).join("\n  "));
  } finally {
    W.win.destroy();
  }
}
CASES.push(["auto-settings", autoSettings]);
/* ---- [1.35] Handschrift nach Genre und Mitsing-Hilfe.
   · Einstellungen: Schalter „Stil nach Genre“ (unter dem verspielten Stil) und die Wahl „Mitsing-Hilfe“ (drei Stufen)
   · je Handschrift zwei Beispiel-Songs (fixtures/hand-songs.js) aus dem echten Plan in einer eigenen Textfläche:
     eine Refrain- und eine Strophen-Zeile aktiv und gelandet – nichts ragt aus der Textfläche, dem Fenster oder in
     den Ausblend-Rand (Liedtext und Party, 820×620, 1600×900, 2560×1400; Dezent/Wild bei 1600×900)
   · Einzähler: der echte Ablauf im Test-Song (erste Zeile bei 8 s, Schläge alle 0,5 s) – die Marken erscheinen vor
     dem Einsatz, füllen sich nacheinander und verschwinden danach; nichts verschiebt sich dabei
   E2E_SHOTS=<Ordner>: Bilder je Handschrift (hand-<handschrift>-<song>-<ansicht>-<größe>-<stufe>-<teil>.png) und vom
   Einzähler (countin-…png) */
async function playfulHand() {
  const L = require(path.join(ROOT, "tests", "unit", "load.js"));
  STYLE ||= L.load("lyricstyle.js");
  const { bgFlags } = L.load("lyricvoices.js"), { LEX, NEG } = L.load("lexicon.js"), SING = L.load("singalong.js"), HAND = L.load("lyrichand.js");
  const { HAND_SONGS, buildHand } = require(path.join(ROOT, "tests", "unit", "fixtures", "hand-songs.js"));
  const M = { STYLE, bgFlags, LEX, NEG, SING };
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  // Einstellungen: beide Bedienelemente da, „Stil nach Genre“ an, Mitsing-Hilfe „Nur Party“
  await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
  const ui = await until(() => T.js(`(() => { const g = document.querySelector('.mirage-settings input[data-key="lyrGenre"]'), s = document.querySelectorAll('.mirage-settings [data-key="singAlong"] button'); return g && s.length ? { genre: g.checked, inSub: !!g.closest('.m-sub[data-parent="lyrPlayful"]'), sing: [...s].map((b) => b.getAttribute("aria-pressed")) } : null; })()`), 3000, "hand: Schalter „Stil nach Genre“ und Wahl „Mitsing-Hilfe“ im Dialog");
  ok(ui.genre === true && ui.inSub, "hand: „Stil nach Genre“ ist an und steht unter dem verspielten Stil " + JSON.stringify(ui));
  ok(ui.sing.join() === "false,true,false", "hand: Mitsing-Hilfe steht auf „Nur Party“ " + JSON.stringify(ui.sing));
  const setSing = async (k) => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings [data-key="singAlong"] button')`), 2000, "hand: Wahl Mitsing-Hilfe");
    await T.js(`document.querySelectorAll('.mirage-settings [data-key="singAlong"] button')[${["off", "party", "all"].indexOf(k)}].click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
  };
  await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);

  // ---- Einzähler im echten Ablauf (Liedtext-Ansicht: nur mit „Überall“; Party: schon mit „Nur Party“)
  const cin = () => T.js(`(() => { const b = document.querySelector("${IM} .m-im-lyrics"), c = b.querySelector(".m-im-cin"), ln = c?.parentElement; return { sing: b.classList.contains("is-sing"), has: !!c, vis: !!c?.classList.contains("is-in"), n: c ? c.children.length : 0, on: c ? c.querySelectorAll(".is-on").length : 0, next: !!ln?.classList.contains("is-sa-next"), first: ln ? [...ln.parentElement.children].indexOf(ln) : -1, top: ln ? Math.round(ln.getBoundingClientRect().top) : 0, h: ln ? Math.round(ln.offsetHeight) : 0, pos: Spicetify.Player.getProgress() }; })()`);
  await toMode("lyrics");
  await T.js(`Spicetify.Player.seek(3000); 1`);
  await wait(700);
  const off = await cin();
  ok(!off.sing && !off.has, "hand: Mitsing-Hilfe in der Liedtext-Ansicht an, obwohl „Nur Party“ gilt " + JSON.stringify(off));
  for (const [mode, pick] of [["lyrics", "all"], ["party", "party"]]) {
    await setSing(pick);
    await toMode(mode);
    await T.js(`Spicetify.Player.seek(4300); 1`);
    const a = await until(async () => { const x = await cin(); return x.has && x.vis && x; }, 4000 * SLOW, `hand ${mode}: Einzähler erscheint vor dem ersten Einsatz`);
    ok(a.sing && a.next && a.first === 0 && (a.n === 3 || a.n === 4), `hand ${mode}: Einzähler an der ersten Zeile mit drei oder vier Marken ${JSON.stringify(a)}`);
    const seen = new Set([a.on]), jumps = [];
    let last = a, gone = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 7000 * SLOW) {
      const x = await cin();
      if (!x.has) { gone = x; break; }
      // (springt die Songuhr zurück – Songwechsel, Neustart –, zählt der Einzähler zu Recht neu: Beobachtung von vorn)
      if (x.pos < last.pos - 300) {
        jumps.push(last.pos + "→" + x.pos);
        seen.clear();
        last = x;
        continue;
      }
      ok(x.on >= last.on, `hand ${mode}: Marken leeren sich wieder ${last.on} → ${x.on}`);
      // nichts verschiebt sich, solange die Zeile wartet (die Textfläche steht in der Pause still)
      if (x.pos < 7800) ok(Math.abs(x.h - a.h) <= 1, `hand ${mode}: die Zeile ändert ihre Höhe mit den Marken (${a.h} → ${x.h})`);
      seen.add(x.on);
      last = x;
      await wait(60);
    }
    ok(gone, `hand ${mode}: Einzähler bleibt nach dem Einsatz stehen`);
    ok(seen.size >= 3 && last.on === a.n, `hand ${mode}: Marken füllen sich nicht nacheinander (${[...seen]} von ${a.n})`);
    ok(gone.pos >= 7900, `hand ${mode}: Einzähler verschwindet vor dem Einsatz (bei ${gone.pos} ms)`);
    if (SHOTS) {
      await T.js(`Spicetify.Player.seek(6800); 1`);
      await until(async () => (await cin()).on >= 2, 3000 * SLOW, `hand ${mode}: Einzähler fürs Bild`).catch(() => {});
      await T.shot(path.join(SHOTS, `countin-live-${mode}.png`));
    }
    console.log(`  hand ${mode}: Einzähler mit ${a.n} Marken vor der ersten Zeile, gefüllt ${[...seen].join(" → ")}, weg bei ${gone.pos} ms${jumps.length ? ", Rücksprünge der Uhr " + jumps.join(" ") : ""}`);
  }
  await setSing("party");

  // ---- Handschriften: Bilder und Beschnitt
  const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
  await T.js(`(async () => {
    const st = document.createElement("style");
    st.id = "e2e-hand";
    st.textContent = ${JSON.stringify(fontCss)} + "#mirage-immersive .m-im-lyrics-inner.e2e-hand, #mirage-immersive .m-im-lyrics-inner.e2e-hand * { transition: none !important; animation: none !important } #mirage-immersive .m-im-lyrics.e2e-handon > .m-im-lyrics-inner:not(.e2e-hand) { display: none }";
    document.head.append(st);
    const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
    await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
    return 1;
  })()`);
  // eigene Textfläche mit den Zeilen; Zeile „at“ aktiv und gelandet, in die Mitte geschoben; misst den Beschnitt
  const show = (list, level, at, sing) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    window.__e2eHand?.undo();
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr"), s: box.classList.contains("is-lv-subtle"), w: box.classList.contains("is-lv-wild"), g: box.classList.contains("is-sing") };
    const level = ${JSON.stringify(level)}, playful = level !== "normal", at = ${at};
    box.classList.toggle("is-playful", playful);
    im.classList.toggle("is-plyr", playful);
    box.classList.toggle("is-lv-subtle", level === "subtle");
    box.classList.toggle("is-lv-wild", level === "wild");
    box.classList.toggle("is-sing", ${JSON.stringify(!!sing)});
    box.classList.add("e2e-handon");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-hand";
    const els = ${JSON.stringify(list)}.map((s, k) => {
      const d = document.createElement("div");
      d.className = s.cls + (k === at ? " is-active" : k < at ? " is-past" : "");
      d.dir = "auto";
      d.style.cssText = s.style;
      d.style.setProperty("--d", Math.min(Math.abs(k - Math.max(at, 0)), 6));
      d.innerHTML = s.html;
      inner.append(d);
      return d;
    });
    box.append(inner);
    const mid = els[Math.max(at, 0)];
    if (at >= 0) mid.querySelectorAll(".m-w").forEach((w) => (w.classList.add("is-sung"), w.style.setProperty("--p", 1)));
    // wie immersive.js fitLine: passt die Zeile aktiv nicht in den deckenden Bereich, steht sie kleiner (--pfit)
    if (at >= 0) {
      const band = box.clientHeight * 0.62, hh = mid.offsetHeight * (im.dataset.mode === "party" ? 1.12 : 1.05);
      if (band > 40 && hh > band) mid.style.setProperty("--pfit", Math.max(0.5, band / hh).toFixed(3));
    }
    inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.5 - mid.offsetTop - mid.offsetHeight / 2) + "px)";
    window.__e2eHand = { undo() {
      inner.remove();
      box.classList.remove("e2e-handon");
      box.classList.toggle("is-playful", had.p);
      im.classList.toggle("is-plyr", had.q);
      box.classList.toggle("is-lv-subtle", had.s);
      box.classList.toggle("is-lv-wild", had.w);
      box.classList.toggle("is-sing", had.g);
      delete window.__e2eHand;
    } };
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const bad = [];
    let over = 0;
    if (at >= 0) {
      const party = im.dataset.mode === "party", b = box.getBoundingClientRect();
      const fadeTop = b.top + b.height * (party ? 0.18 : 0.16), fadeBot = b.top + b.height * (party ? 0.82 : 0.8);
      let top = Infinity, bot = -Infinity;
      for (const w of mid.querySelectorAll(".m-w")) {
        const q = w.getBoundingClientRect(), f = parseFloat(getComputedStyle(w).fontSize) || 16;
        top = Math.min(top, q.top + 0.12 * f);
        bot = Math.max(bot, q.bottom - 0.26 * f);
        if (q.left < b.left - 1 || q.right > b.right + 1) bad.push("Textfläche „" + w.textContent + "“ " + [q.left, q.right].map(Math.round) + " / " + [b.left, b.right].map(Math.round));
        if (q.left < -1 || q.right > innerWidth + 1) bad.push("Fenster „" + w.textContent + "“");
      }
      over = Math.max(0, fadeTop - top) + Math.max(0, bot - fadeBot);
    }
    const cs = getComputedStyle(mid);
    return { bad, over: Math.round(over), font: cs.fontFamily.split(",")[0].replace(/"/g, ""), size: Math.round(parseFloat(cs.fontSize)), rows: Math.round(mid.offsetHeight / parseFloat(cs.lineHeight)) };
  })()`);
  const fails = [];
  let checked = 0, shots = 0, worst = 0;
  try {
    for (const [w, h] of (process.env.E2E_HAND_SIZES || "820x620,1600x900,2560x1400").split(",").map((x) => x.split("x").map(Number))) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "party"]) {
        await toMode(m);
        await wait(300);
        for (const name of Object.keys(HAND_SONGS)) {
          // (E2E_HAND_OFF=1: dieselben Songs ohne Handschrift – zum Vergleich)
          const song = buildHand(name), hand = process.env.E2E_HAND_OFF ? "" : HAND.handFor(song.info);
          if (name === "countin") continue;
          const d = { beats: song.beats, bars: song.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 };
          for (const level of w === 1600 ? ["playful", "subtle", "wild"] : ["playful"]) {
            // (zum Vergleich derselbe Song ohne Handschrift: in Party ragen lange zweireihige Zeilen mit groß gesetzten
            // Wörtern auch ohne sie ein Stück in den Ausblend-Rand – die Handschrift darf es nicht verschlimmern)
            const list = lineSpecs(M, song, level, name, { hand, d }), base = hand ? lineSpecs(M, song, level, name, { d }) : null;
            // die zweite Refrain-Zeile des ersten Refrains (die erste ist der große Moment) und die zweite Strophen-Zeile,
            // dazu jede Zeile in Großbuchstaben (die breitesten)
            const c0 = song.kinds.findIndex((k) => k === "chorus" || k === "drop");
            const picks = [["chorus", c0 + 1], ["verse", song.kinds.indexOf("verse") + 1], ["first", c0]];
            list.forEach((x, k) => / is-p-up/.test(x.cls) && !picks.some((p) => p[1] === k) && picks.length < 6 && picks.push(["upper" + k, k]));
            for (const [tag, at] of picks) {
              // (auch ohne Handschrift: keine Zeile ragt in den Ausblend-Rand)
              const over0 = base ? (await show(base, level, at)).over : 0;
              let r = await show(list, level, at);
              // (wechselt im Hintergrund gerade der Song, baut sich die Fläche um: einmal nachmessen)
              if (r.bad.length || r.over > 2) {
                await wait(400);
                r = await show(list, level, at);
              }
              if (r.over > 2) r.bad.push("Ausblend-Rand " + r.over + " px");
              if (over0 > 2) r.bad.push("Ausblend-Rand ohne Handschrift " + over0 + " px");
              worst = Math.max(worst, r.over, over0);
              checked++;
              if (r.bad.length) fails.push(`${w}×${h} ${m} ${hand}/${name} ${level} „${song.lines[at].text}“ (${list[at].t}, ${r.font} ${r.size} px, ${r.rows} Reihen): ${r.bad.slice(0, 2).join("; ")}`);
              if (SHOTS && (tag === "chorus" || tag === "verse") && (level === "playful" || tag === "chorus")) {
                await wait(60);
                await T.shot(path.join(SHOTS, `hand-${hand}-${name}-${m}-${w}x${h}-${level}-${tag}.png`));
                shots++;
              }
            }
          }
        }
        // Einzähler als Standbild: die erste Zeile des Songs mit langem Intro wartet, zwei Marken gefüllt – normaler und
        // verspielter Stil
        if (SHOTS) {
          const song = buildHand("countin");
          for (const level of ["normal", "playful"]) {
            await show(lineSpecs(M, song, level === "normal" ? "playful" : level, "countin", { sing: 2 }), level, -1, true);
            await wait(60);
            await T.shot(path.join(SHOTS, `countin-${m}-${w}x${h}-${level}.png`));
            shots++;
          }
        }
        console.log(`  hand ${w}×${h} ${m}: ${fails.length} Funde bisher`);
      }
    }
  } finally {
    await T.js(`window.__e2eHand?.undo(); document.getElementById("e2e-hand")?.remove(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  console.log(`  hand: ${checked} Zeilen (${Object.keys(HAND_SONGS).length - 1} Songs, ${HAND.HAND_NAMES.length} Handschriften × Liedtext/Party × 3 Fenstergrößen), ${fails.length} abgeschnitten, in den Ausblend-Rand höchstens ${worst} px (mit und ohne Handschrift)${SHOTS ? ", " + shots + " Bilder" : ""}`);
  if (fails.length) console.log("    " + fails.slice(0, 60).join("\n    "));
  if (process.env.E2E_HAND !== "report") ok(!fails.length, "hand: abgeschnitten:\n    " + fails.slice(0, 12).join("\n    "));
}
CASES.push(["playful-hand", playfulHand]);

/* ---- [1.35] Verspielte Ideen und Lichtsprache je Genre.
   · Liedtext (Liedtext-Ansicht und Party, 1600×900 und 820×620): ein kleiner Song aus dem echten Plan in einer eigenen
     Textfläche – Reimfarben (stack/back), Zuruf als zweite Stimme („yeah“, „skrrt“), Echo („baby baby baby“), Atem
     („me“ hält bis „tonight“) und die Hook groß und blass dahinter im Refrain. Nichts ragt aus Textfläche oder Fenster.
   · Party (eigenes Fenster mit „mirage:debug“): je Lichtsprache (phonk, techno, afro, hyperpop, kpop, lofi) über
     __mirageGenreLight erzwungen – die Ebene ist da, trägt die Sprache, und ihre Deckkraft bleibt in den Grenzen
     (Hook ≤ 8 %, Dunst/Stoß/Treffer ≤ 0,7); RGB-Versatz nur kurz.
   E2E_SHOTS=<Ordner>: playideas-<ansicht>-<größe>-<stelle>.png und genre-<sprache>-<größe>.png */
async function playIdeas() {
  const L = require(path.join(ROOT, "tests", "unit", "load.js"));
  STYLE ||= L.load("lyricstyle.js");
  const { bgFlags } = L.load("lyricvoices.js"), { LEX, NEG } = L.load("lexicon.js"), COL = L.load("lyriccolor.js");
  const M = { STYLE, bgFlags, LEX, NEG, SING: null };
  // kleiner Song: Strophe (Rap-Reime, Zuruf, Echo, gehaltener Ton), Refrain (Hook zweimal, Zuruf am Ende)
  const TXT = [
    [0, "Count it up and make a stack"], [3000, "Never ever looking back, yeah"], [6000, "Baby baby baby come back home"],
    [9000, "Stay with me tonight"], [16000, "Light me up, light me up"], [19000, "We ride all night long, skrrt"], [22000, "Light me up, light me up"],
  ];
  const lines = TXT.map(([t, text]) => ({ t, text }));
  const words = TXT.map(([t, text], i) => text.split(" ").map((w, k) => {
    // „me“ (Zeile 3) klingt lange bis „tonight“
    const a = t + 200 + k * 330 + (i === 3 && k > 2 ? 1600 : 0);
    return { text: w, a, b: a + (i === 3 && k === 2 ? 1750 : 300) };
  }));
  const song = { lines, words, parts: [{ t0: 0, t1: 15, kind: "verse" }, { t0: 15, t1: 30, kind: "chorus" }] };
  const beats = Array.from({ length: 60 }, (_, k) => ({ t: k * 0.5, c: 0.9 }));
  const d = { beats, bars: beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 };
  const list = lineSpecs(M, song, "playful", "playideas", { d });
  const plan = STYLE.planPlayful(lines, words.map((ws, i) => { const f = bgFlags(ws.map((w) => w.text)); return ws.map((w, k) => ({ ...w, bg: !!f[k] })); }), d, { lexicon: LEX, neg: NEG, parts: song.parts, level: "playful", seed: "playideas" });
  // der Plan trägt alle vier Zutaten
  const has = (i, c) => list[i].html.includes(c);
  ok(/is-k-rh\d/.test(list[0].html) && /is-k-rh\d/.test(list[1].html), "playideas: stack/back ohne Reimfarbe");
  ok(has(1, "is-p-al") && has(5, "is-p-al"), "playideas: Zurufe ohne zweite Stimme");
  ok((list[2].html.match(/is-p-ech/g) || []).length === 2, "playideas: Echo fehlt");
  ok(has(3, "is-p-br") && has(3, "is-p-brg"), "playideas: Atem fehlt");
  ok(plan.hook === "Light me up, light me up", "playideas: Hook „" + plan.hook + "“");

  if (!(await T_open())) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await T.js(`(() => {
    const st = document.createElement("style");
    st.id = "e2e-pi";
    // (dazu die Farben der Bedeutungen und Reime, wie playColors sie setzt – die Testseite spielt ihren Song nicht verspielt)
    st.textContent = "#mirage-immersive .m-im-lyrics.e2e-pion > .m-im-lyrics-inner:not(.e2e-pi), #mirage-immersive .m-im-lyrics.e2e-pion > .m-im-hook:not(.e2e-pi) { display: none } " + ${JSON.stringify(COL.colorRule(COL.meaningColors([[255, 79, 139], [124, 58, 237], [40, 200, 255]])))};
    document.head.append(st);
    return 1;
  })()`);
  // eigene Textfläche; Zeile „at“ aktiv, ihre Wörter gesungen (Animationen laufen: Atem und Schein sind mitten im Lauf)
  const show = (at, hook) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    window.__e2ePi?.undo();
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr") };
    box.classList.add("is-playful", "e2e-pion");
    im.classList.add("is-plyr");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-pi";
    const at = ${at};
    const els = ${JSON.stringify(list)}.map((s, k) => {
      const d = document.createElement("div");
      d.className = s.cls + (k === at ? " is-active" : k < at ? " is-past" : "");
      d.dir = "auto";
      d.style.cssText = s.style;
      d.style.setProperty("--d", Math.min(Math.abs(k - at), 6));
      d.innerHTML = s.html;
      inner.append(d);
      return d;
    });
    let wall = null;
    if (${JSON.stringify(hook || "")}) {
      wall = document.createElement("div");
      wall.className = "m-im-hook e2e-pi is-on";
      wall.innerHTML = "<span></span>";
      wall.firstChild.textContent = ${JSON.stringify(hook || "")};
      box.prepend(wall);
    }
    box.append(inner);
    const mid = els[at];
    mid.querySelectorAll(".m-w").forEach((w) => (w.classList.add("is-sung"), w.style.setProperty("--p", 1)));
    inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.5 - mid.offsetTop - mid.offsetHeight / 2) + "px)";
    window.__e2ePi = { undo() {
      inner.remove();
      wall?.remove();
      box.classList.remove("e2e-pion");
      box.classList.toggle("is-playful", had.p);
      im.classList.toggle("is-plyr", had.q);
      delete window.__e2ePi;
    } };
    await new Promise((r) => setTimeout(r, 650));
    const bad = [], b = box.getBoundingClientRect();
    for (const w of mid.querySelectorAll(".m-w")) {
      const q = w.getBoundingClientRect();
      if (q.left < b.left - 1 || q.right > b.right + 1) bad.push("Textfläche „" + w.textContent + "“");
      if (q.left < -1 || q.right > innerWidth + 1) bad.push("Fenster „" + w.textContent + "“");
    }
    const hk = wall ? getComputedStyle(wall.firstChild) : null;
    return { bad, hook: hk ? Number(hk.opacity) : -1 };
  })()`);
  const fails = [];
  let shots = 0;
  try {
    for (const [w, h] of [[1600, 900], [820, 620]]) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "party"]) {
        await toMode(m);
        await wait(300);
        for (const [tag, at, hook] of [["rhyme", 1], ["echo", 2], ["breath", 3], ["hook", 5, plan.hook]]) {
          const r = await show(at, hook);
          if (r.bad.length) fails.push(`${w}×${h} ${m} ${tag}: ${r.bad.join("; ")}`);
          if (hook) ok(r.hook > 0 && r.hook <= 0.08, `playideas: Hook-Deckkraft ${r.hook}`);
          if (SHOTS) {
            fs.mkdirSync(SHOTS, { recursive: true });
            await T.shot(path.join(SHOTS, `playideas-${m}-${w}x${h}-${tag}.png`));
            shots++;
          }
        }
      }
    }
  } finally {
    await T.js(`window.__e2ePi?.undo(); document.getElementById("e2e-pi")?.remove(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  ok(!fails.length, "playideas: abgeschnitten:\n    " + fails.join("\n    "));
  console.log(`  playideas: Reim, Zuruf, Echo, Atem, Hook im Plan; 16 Stellen ohne Beschnitt${SHOTS ? ", " + shots + " Bilder" : ""}`);

  // ---- Lichtsprache je Genre in Party (eigenes Fenster mit Fehlersuche: __mirageGenreLight)
  const W = await autoWindow("e2e-playideas", 1600, 900);
  try {
    await W.js(`localStorage.setItem("mirage:debug", "1"); 1`);
    await W.load({ autoView: false, imMode: "party", partyStyle: "pop", partyLevel: 3, autoIntro: "no", lyrPlayful: true, lyrPlayWhen: "always" });
    await W.js(`document.querySelector(".mirage-welcome")?.remove(); __sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
    await W.mode("party", 8000, "playideas: Party offen");
    // in den lauten Teil des Test-Songs (Hook ab 40 s)
    await W.js(`Spicetify.Player.seek(52000); 1`);
    await wait(2500);
    const state = () => W.js(`(() => { const g = document.querySelector("#mirage-immersive .m-im-glx"); if (!g) return null; const op = (n) => Number(g.querySelector(".m-glx-" + n).style.opacity || 0); return { on: g.classList.contains("is-on"), lang: g.dataset.lang, vis: getComputedStyle(g).display !== "none", haze: op("haze"), stab: op("stab"), wave: op("wave"), hit: op("hit"), grain: op("grain"), rgb: document.getElementById("mirage-immersive").classList.contains("is-glx-rgb") }; })()`);
    const seen = {};
    for (const [w, h] of [[1600, 900], [820, 620]]) {
      W.win.setContentSize(w, h);
      await wait(600);
      for (const lang of ["phonk", "techno", "afro", "hyperpop", "kpop", "lofi"]) {
        const ev = lang === "techno" || lang === "kpop" ? "build" : lang === "hyperpop" ? "hold" : "";
        await W.js(`__mirageGenreLight(${JSON.stringify(lang)}, ${JSON.stringify(ev)}); ${lang === "phonk" || lang === "techno" ? `__mirageGenreLight(${JSON.stringify(lang)}, "hold");` : ""} 1`);
        const s = await until(async () => { const x = await state(); return x && x.on && x.lang === lang && x; }, 4000 * SLOW, `playideas: Lichtsprache ${lang}`);
        await wait(700);
        const x = (await state()) || s;
        ok(x.vis, `playideas ${lang}: Ebene unsichtbar`);
        for (const k of ["haze", "stab", "wave", "hit", "grain"]) ok(x[k] <= (k === "haze" ? 0.8 : 0.7), `playideas ${lang}: ${k} ${x[k]} zu kräftig`);
        seen[lang] = x;
        if (SHOTS) await W.shot(path.join(SHOTS, `genre-${lang}-${w}x${h}.png`));
      }
    }
    ok(seen.phonk.haze > 0.2 && seen.phonk.grain > 0, "playideas phonk: Dunst und Korn " + JSON.stringify(seen.phonk));
    ok(seen.lofi.haze > 0.4, "playideas lofi: Lampe " + JSON.stringify(seen.lofi));
    ok(seen.afro.wave > 0, "playideas afro: Welle " + JSON.stringify(seen.afro));
    await W.js(`__mirageGenreLight("hyperpop", "drop"); 1`);
    await wait(120);
    const r1 = await state();
    await wait(600);
    const r2 = await state();
    ok(!r2.rgb, "playideas hyperpop: RGB-Versatz bleibt stehen");
    // aus: ohne Bühneneffekte (Einstellung partyFx) ist die Ebene weg
    await W.js(`__mirageGenreLight(""); 1`);
    console.log(`  playideas: sechs Lichtsprachen in Party (Phonk Dunst ${seen.phonk.haze}, Lo-Fi Lampe ${seen.lofi.haze}, Afro Welle ${seen.afro.wave}), Hyperpop-Versatz kurz (${r1.rgb ? "gesehen" : "zwischen zwei Messungen"})`);
  } finally {
    W.win.destroy();
  }
}
const T_open = () => T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`);
CASES.push(["playideas", playIdeas]);

/* ---- [1.35] Buchstaben, Wörter und Reihen überdecken sich nie – in jeder Phase einer Zeile.
   Gemeldet (Party, verspielt): eine Zeile in zwei Reihen, das erste Wort gesungen, der Rest wartet – die Buchstaben
   eines wartenden Worts lagen übereinander, und die zweite Reihe stieß an die Unterlängen der ersten. „playful-ink“
   vergleicht ruhende Nachbarzeilen; dieser Fall misst je Zeile die Tinte (Glyphen-Fläche nach allen Verschiebungen,
   Drehungen und Größen) in den Phasen
     next  vorbereitet (.is-pnext, die Zeile davor ist aktiv)      wait  aktiv, noch kein Wort gesungen
     one   aktiv, nur das erste Wort gesungen                      half  aktiv, die erste Hälfte gesungen
     full  aktiv, alle Wörter gesungen (gelandet, gehaltene Töne am Ende ihrer Dehnung)
   und zählt  a) Buchstaben eines Worts übereinander (mehr als 12 % des schmaleren Buchstabens),
              b) Wörter derselben Reihe übereinander,   c) Reihen derselben Zeile, die sich berühren (Abstand unter 2 %
              der Schriftgröße),   d) Tinte der Zeile auf der einer Nachbarzeile.
   Über fixtures/rows-lines.js (der gemeldete Fall), die Beispiel-Songs und je Handschrift einen Song × Normal/Dezent/
   Verspielt/Wild × Liedtext/Mix/Party × 820×620, 1600×900, 2560×1400. Unsichtbares (Deckkraft unter 5 %) zählt nicht.
   Überblendungen sind aus (der Wartezustand steht sofort), Animationen stehen an ihrem Ende.
   E2E_SHOTS=<Ordner>: Bilder des gemeldeten Falls (rows-…png); E2E_ROWS=report: Funde nur melden;
   E2E_ROWS_SIZES=1600x900: nur diese Größen */
async function playfulRows() {
  const L = require(path.join(ROOT, "tests", "unit", "load.js"));
  STYLE ||= L.load("lyricstyle.js");
  const { bgFlags } = L.load("lyricvoices.js"), { LEX, NEG } = L.load("lexicon.js"), SING = L.load("singalong.js"), COLOR = L.load("lyriccolor.js");
  const { build } = require(path.join(ROOT, "tests", "unit", "fixtures", "playful-songs.js"));
  const { buildHand } = require(path.join(ROOT, "tests", "unit", "fixtures", "hand-songs.js"));
  const { inkSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "ink-lines.js"));
  const { rowsSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "rows-lines.js"));
  const M = { STYLE, bgFlags, LEX, NEG, SING };
  const songs = [["rows", rowsSong(), {}], ["ink", inkSong(), {}]];
  for (const n of ["party", "rap", "ballad", "deutsch", "club"]) songs.push([n, build(n), {}]);
  for (const n of ["rap2", "ballad2", "rock1", "grid2", "metal1", "sway1", "swing1", "anthem1"]) {
    const x = buildHand(n);
    songs.push(["h-" + n, x, { hand: x.hand, d: { beats: x.beats, bars: x.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 } }]);
  }
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
  await T.js(`(async () => {
    const st = document.createElement("style");
    st.id = "e2e-rows";
    const A = "#mirage-immersive .m-im-lyrics-inner.e2e-rows", ALL = [A, A + " *", A + " *::before", A + " *::after"];
    st.textContent = ${JSON.stringify(fontCss)}
      + ALL.join(",") + "{ transition: none !important }"
      + ALL.map((x) => x.replace(".e2e-rows", ".e2e-rows:not(.e2e-rows-end)")).join(",") + "{ animation: none !important }"
      + ALL.map((x) => x.replace(".e2e-rows", ".e2e-rows.e2e-rows-end")).join(",") + "{ animation-duration: 1ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important }"
      + "#mirage-immersive .m-im-lyrics.e2e-rowson > .m-im-lyrics-inner:not(.e2e-rows) { display: none }"
      + ${JSON.stringify(COLOR.colorRule(COLOR.meaningColors([[255, 120, 160], [150, 120, 255], [255, 200, 120]], { hue: 0, sat: 1 }), "#mirage-immersive .m-im-lyrics-inner.e2e-rows"))};
    document.head.append(st);
    const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
    await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
    return 1;
  })()`);
  // im Bild: alle Zeilen eines Songs in einer eigenen Textfläche, jede Zeile durch ihre Phasen
  // keep: { at, state } – diese Zeile in dieser Phase stehen lassen (fürs Bild)
  const measure = (list, level, keep) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    window.__e2eRows?.undo();
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr"), s: box.classList.contains("is-lv-subtle"), w: box.classList.contains("is-lv-wild") };
    const level = ${JSON.stringify(level)}, playful = level !== "normal", KEEP = ${JSON.stringify(keep || null)};
    box.classList.toggle("is-playful", playful);
    im.classList.toggle("is-plyr", playful);
    box.classList.toggle("is-lv-subtle", level === "subtle");
    box.classList.toggle("is-lv-wild", level === "wild");
    box.classList.add("e2e-rowson");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-rows";
    const LIST = ${JSON.stringify(list)};
    const els = LIST.map((s) => {
      const d = document.createElement("div");
      d.className = s.cls;
      d.dir = "auto";
      d.style.cssText = s.style;
      d.innerHTML = s.html;
      inner.append(d);
      return d;
    });
    box.append(inner);
    const undo = () => {
      inner.remove();
      box.classList.remove("e2e-rowson");
      box.classList.toggle("is-playful", had.p);
      im.classList.toggle("is-plyr", had.q);
      box.classList.toggle("is-lv-subtle", had.s);
      box.classList.toggle("is-lv-wild", had.w);
      delete window.__e2eRows;
    };
    window.__e2eRows = { undo };
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const cx = document.createElement("canvas").getContext("2d");
    const opOf = (e, stop) => { let o = 1; for (let x = e; x && x !== stop; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; };
    // Tinte eines Textstücks: Fläche nach allen Verschiebungen (Range), oben und unten auf die gezeichneten Glyphen gekürzt
    const inkOf = (node, out) => {
      const pe = node.parentElement, cs = getComputedStyle(pe), fs = parseFloat(cs.fontSize) || 16;
      cx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      const tx = cs.textTransform === "uppercase" ? node.data.trim().toUpperCase() : node.data.trim();
      const m = cx.measureText(tx), full = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
      const r = document.createRange();
      r.selectNodeContents(node);
      for (const q of r.getClientRects()) {
        if (q.width < 0.5) continue;
        const k = full > 0 ? q.height / full : 1;
        out.push({ l: q.left, r: q.right, t: q.top + Math.max(0, m.fontBoundingBoxAscent - m.actualBoundingBoxAscent) * k, b: q.bottom - Math.max(0, m.fontBoundingBoxDescent - m.actualBoundingBoxDescent) * k, fs, tx });
      }
    };
    // Wörter einer Zeile: { el, row, ink: [Flächen], letters: [Flächen je Buchstabe] | null, op, tx }
    // (Reihe aus dem Satz ohne Verschiebungen: ein Wort, das links vom vorigen beginnt, steht in einer neuen Reihe)
    const layout = (ln) => {
      const ws = [...ln.querySelectorAll(".m-w")];
      let row = 0, prevL = -1e9, prevSub = null;
      return ws.map((el) => {
        const sub = el.closest(".m-im-bgl");
        const L0 = el.offsetLeft + (sub && sub !== el.offsetParent ? 0 : 0);
        if (sub !== prevSub || L0 < prevL - 1) row++;
        prevL = L0;
        prevSub = sub;
        return { el, row };
      });
    };
    const read = (ln, W) => {
      for (const w of W) {
        w.op = opOf(w.el, ln);
        w.ink = [];
        w.letters = null;
        const chs = w.el.querySelectorAll(".m-ch");
        if (chs.length) {
          w.letters = [];
          for (const c of chs) {
            const a = [];
            if (c.firstChild?.nodeType === 3 && c.firstChild.data.trim()) inkOf(c.firstChild, a);
            if (a[0]) (a[0].op = w.op * Number(getComputedStyle(c).opacity)), w.letters.push(a[0]), w.ink.push(a[0]);
          }
        } else {
          const tw = document.createTreeWalker(w.el, NodeFilter.SHOW_TEXT);
          for (let n; (n = tw.nextNode()); ) if (n.data.trim()) inkOf(n, w.ink);
        }
        w.tx = w.el.textContent.slice(0, 14);
      }
    };
    const VIS = 0.05, bad = { letters: new Map(), words: new Map(), rows: new Map(), lines: new Map() };
    const note = (kind, key, px, what) => { const m = bad[kind], o = m.get(key); if (!o || o.px < px) m.set(key, { px: Math.round(px * 10) / 10, what }); };
    const check = (i, state, W, near) => {
      const tag = i + "|" + state, ln = LIST[i], t = (els[i].className.match(/is-t-[a-z]+/) || [""])[0];
      const where = " – „" + ln.text.slice(0, 44) + "“ " + t + " [" + state + "]";
      for (const w of W) {
        // a) Buchstaben eines Worts
        if (w.letters && w.op >= VIS) {
          for (let a = 0; a < w.letters.length; a++) for (let b = a + 1; b < w.letters.length; b++) {
            const x = w.letters[a], y = w.letters[b];
            if ((x.op ?? 1) < VIS || (y.op ?? 1) < VIS) continue;
            const ow = Math.min(x.r, y.r) - Math.max(x.l, y.l), oh = Math.min(x.b, y.b) - Math.max(x.t, y.t);
            const nw = Math.min(x.r - x.l, y.r - y.l), nh = Math.min(x.b - x.t, y.b - y.t);
            if (ow > 0.12 * nw && ow > 1 && oh > 0.3 * nh) note("letters", tag + "|" + w.tx, ow, "„" + x.tx + "“ auf „" + y.tx + "“ in „" + w.tx + "“" + where);
          }
        }
      }
      for (let a = 0; a < W.length; a++) for (let b = a + 1; b < W.length; b++) {
        const A = W[a], B = W[b];
        if (A.op < VIS || B.op < VIS) continue;
        for (const x of A.ink) for (const y of B.ink) {
          const fsz = Math.min(x.fs, y.fs), ow = Math.min(x.r, y.r) - Math.max(x.l, y.l), oh = Math.min(x.b, y.b) - Math.max(x.t, y.t);
          if (A.row === B.row) {
            // b) Wörter derselben Reihe
            if (ow > Math.max(1.5, 0.03 * fsz) && oh > Math.max(1.5, 0.05 * fsz)) note("words", tag + "|" + a + "|" + b, ow, "„" + A.tx + "“ auf „" + B.tx + "“" + where);
          } else if (Math.abs(A.row - B.row) === 1 && ow > 1) {
            // c) Reihen derselben Zeile: Abstand zwischen der Tinte oben und unten
            const up = A.row < B.row ? x : y, dn = A.row < B.row ? y : x, gap = dn.t - up.b;
            if (gap < Math.max(0.5, 0.02 * fsz)) note("rows", tag + "|" + a + "|" + b, -gap, "„" + (A.row < B.row ? A.tx : B.tx) + "“ über „" + (A.row < B.row ? B.tx : A.tx) + "“ (Abstand " + Math.round(gap * 10) / 10 + " px)" + where);
          }
        }
      }
      // d) Nachbarzeilen
      for (const [k, N] of near) for (const A of W) for (const B of N) {
        if (A.op < VIS || B.op < VIS) continue;
        for (const x of A.ink) for (const y of B.ink) {
          const ow = Math.min(x.r, y.r) - Math.max(x.l, y.l), oh = Math.min(x.b, y.b) - Math.max(x.t, y.t);
          if (ow > 1 && oh > 1) note("lines", tag + "|" + k, oh, "„" + A.tx + "“ auf „" + B.tx + "“ der Zeile „" + LIST[k].text.slice(0, 30) + "“" + where);
        }
      }
    };
    const LAY = els.map(layout);
    const setActive = (i) => els.forEach((e, k) => {
      e.classList.toggle("is-active", k === i);
      e.classList.toggle("is-past", k < i);
      e.classList.remove("is-pnext");
      e.style.setProperty("--d", Math.min(Math.abs(k - Math.max(i, 0)), 6));
    });
    const sing = (i, n) => LAY[i]?.forEach((w, k) => w.el.classList.toggle("is-sung", k < n));
    const STATES = playful ? ["next", "wait", "one", "half", "full"] : ["wait", "full"];
    let checked = 0;
    const pose = (i, state) => {
      const n = LAY[i].length;
      if (state === "next") {
        setActive(i - 1);
        if (i > 0) sing(i - 1, 1e9);
        els[i].classList.add("is-pnext");
        sing(i, 0);
      } else {
        setActive(i);
        if (i > 0) sing(i - 1, 0);
        sing(i, state === "wait" ? 0 : state === "one" ? 1 : state === "half" ? Math.ceil(n / 2) : n);
      }
    };
    for (let i = 0; i < els.length; i++) {
      if (!LAY[i].length) continue;
      for (const state of STATES) {
        if (state === "next" && i === 0) continue;
        pose(i, state);
        const end = state === "full" && !!els[i].querySelector(".is-p-held");
        // gehaltene Töne: am Ende ihrer Dehnung messen (Animationen laufen in 1 ms an ihr Ende)
        if (end) {
          inner.classList.add("e2e-rows-end");
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
        }
        read(els[i], LAY[i]);
        const near = [i - 1, i + 1].filter((k) => k >= 0 && k < els.length && LAY[k].length).map((k) => (read(els[k], LAY[k]), [k, LAY[k]]));
        check(i, state, LAY[i], near);
        checked++;
        if (end) inner.classList.remove("e2e-rows-end");
      }
      sing(i, 0);
      els[i].classList.remove("is-pnext");
    }
    const out = { checked, n: els.length };
    for (const k of Object.keys(bad)) out[k] = [...bad[k].values()];
    if (KEEP && LAY[KEEP.at]?.length) {
      pose(KEEP.at, KEEP.state);
      LAY[KEEP.at].forEach((w, k) => w.el.style.setProperty("--p", w.el.classList.contains("is-sung") ? 1 : 0));
      inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.5 - els[KEEP.at].offsetTop - els[KEEP.at].offsetHeight / 2) + "px)";
      return out;
    }
    undo();
    return out;
  })()`);
  const KINDS = ["letters", "words", "rows", "lines"], NAME = { letters: "Buchstaben", words: "Wörter", rows: "Reihen", lines: "Nachbarzeilen" };
  const total = { letters: 0, words: 0, rows: 0, lines: 0 }, fails = [], byT = {};
  let checked = 0;
  try {
    for (const [w, h] of (process.env.E2E_ROWS_SIZES || "820x620,1600x900,2560x1400").split(",").map((x) => x.split("x").map(Number))) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "mix", "party"]) {
        await toMode(m);
        await wait(300);
        const sum = { letters: 0, words: 0, rows: 0, lines: 0 };
        for (const level of ["normal", "subtle", "playful", "wild"]) {
          for (const [name, song, extra] of songs) {
            // (Handschrift-Songs nur verspielt; der gemeldete Fall mit drei Saaten)
            if (extra.hand && level === "normal") continue;
            for (const seed of name === "rows" && level !== "normal" ? ["a", "b", "c"] : ["a"]) {
              const list = lineSpecs(M, song, level === "normal" ? "playful" : level, name + seed, extra);
              const r = await measure(list, level);
              checked += r.checked;
              for (const k of KINDS) {
                sum[k] += r[k].length;
                total[k] += r[k].length;
                for (const b of r[k]) {
                  fails.push(`${w}×${h} ${m} ${level}/${name}${seed} ${NAME[k]}: ${b.px} px ${b.what}`);
                  const t = (b.what.match(/ (is-t-[a-z]+) \[/) || [, "–"])[1] + " " + (b.what.match(/\[(\w+)\]$/) || [, ""])[1];
                  byT[k + " " + t] = (byT[k + " " + t] || 0) + 1;
                }
              }
            }
          }
        }
        console.log(`  reihen ${w}×${h} ${m}: Buchstaben ${sum.letters}, Wörter ${sum.words}, Reihen ${sum.rows}, Nachbarzeilen ${sum.lines}`);
        // Bilder des gemeldeten Falls: Party (und Liedtext) bei 1600×900, verspielt, das erste Wort gesungen
        if (SHOTS && w === 1600 && m !== "mix") {
          const song = songs[0][1], at = song.lines.findIndex((l) => l.text.startsWith("Waiting in rows"));
          for (const seed of ["a", "b", "c"]) for (const state of ["one", "wait"]) {
            await measure(lineSpecs(M, song, "playful", "rows" + seed, {}), "playful", { at, state });
            await wait(120);
            await T.shot(path.join(SHOTS, `rows-${m}-${seed}-${state}.png`));
          }
          await T.js(`window.__e2eRows?.undo(); 1`);
        }
      }
    }
  } finally {
    await T.js(`window.__e2eRows?.undo(); document.getElementById("e2e-rows")?.remove(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  const all = KINDS.reduce((n, k) => n + total[k], 0);
  console.log(`  reihen: ${checked} Zeilen-Phasen (${songs.length} Songs × Normal/Dezent/Verspielt/Wild × Liedtext/Mix/Party × Fenstergrößen) – Buchstaben ${total.letters}, Wörter ${total.words}, Reihen ${total.rows}, Nachbarzeilen ${total.lines}`);
  if (all) {
    console.log("    nach Inszenierung und Phase: " + Object.entries(byT).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => k + " ×" + n).join(" · "));
    console.log("    " + fails.slice(0, process.env.E2E_ROWS === "report" ? 80 : 40).join("\n    "));
  }
  if (process.env.E2E_ROWS !== "report") ok(!all, `reihen: ${all} Überdeckungen (Buchstaben ${total.letters}, Wörter ${total.words}, Reihen ${total.rows}, Nachbarzeilen ${total.lines}):\n    ` + fails.slice(0, 12).join("\n    "));
}
CASES.push(["playful-rows", playfulRows]);

/* ---- [1.35] Nichts wird abgeschnitten: die GEMALTE Tinte einer Zeile gegen ihre volle Tinte.
   Gemeldet (Party, schräge Handschrift): das Ende des letzten, groß gesetzten Worts war mit gerader Kante abgeschnitten.
   Die Karaoke-Füllung und die Farbverläufe malen den Text über den Hintergrund des Worts (background-clip: text) –
   gemalt wird nur innerhalb der Fläche des Worts; was darüber hinausragt (kursive Spitzen, Pinselschrift, f/j/y),
   bleibt leer. Rechnen lässt sich das nicht: darum zwei Bilder derselben aktiven Zeile auf schwarzem Grund –
   einmal wie sie ist, einmal mit schlichter Schriftfarbe ohne Füllung, ohne Maske und ohne Beschnitt der Textfläche –
   und der Vergleich der hellen Pixel: Ränder (links, oben, rechts, unten) höchstens 2 px auseinander, und nirgends
   fehlt in sechs Spalten nebeneinander mehr als die Hälfte der Pixel. Schein (text-shadow) ist dabei aus. Über fixtures/rows-lines.js (clipSong: der gemeldete Fall,
   rowsSong) und je Handschrift einen Song × Liedtext/Mix/Party × drei Fenstergrößen, Stufe Verspielt (der gemeldete
   Fall auch Dezent und Wild). E2E_SHOTS=<Ordner>: Bildpaare des gemeldeten Falls; E2E_CLIP2=report: nur melden */
async function playfulClip() {
  const L = require(path.join(ROOT, "tests", "unit", "load.js"));
  STYLE ||= L.load("lyricstyle.js");
  const { bgFlags } = L.load("lyricvoices.js"), { LEX, NEG } = L.load("lexicon.js"), SING = L.load("singalong.js"), COLOR = L.load("lyriccolor.js"), HAND = L.load("lyrichand.js");
  const { buildHand } = require(path.join(ROOT, "tests", "unit", "fixtures", "hand-songs.js"));
  const { rowsSong, clipSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "rows-lines.js"));
  const M = { STYLE, bgFlags, LEX, NEG, SING };
  const cs = clipSong();
  const songs = [["clip", cs, { hand: HAND.handFor(cs.info) }], ["rows", rowsSong(), {}]];
  for (const n of ["rap2", "ballad2", "rock2", "grid2", "metal1", "sway1", "swing1", "anthem1"]) {
    const x = buildHand(n);
    songs.push(["h-" + n, x, { hand: x.hand, d: { beats: x.beats, bars: x.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 } }]);
  }
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
  await T.js(`(async () => {
    const st = document.createElement("style");
    st.id = "e2e-clip";
    const A = "#mirage-immersive .m-im-lyrics-inner.e2e-clip", ALL = [A, A + " *", A + " *::before", A + " *::after"];
    st.textContent = ${JSON.stringify(fontCss)}
      + ALL.join(",") + "{ transition: none !important; animation: none !important; text-shadow: none !important; text-decoration: none !important }"
      + A + " .m-im-line:not(.is-active) { visibility: hidden !important }"
      + A + " .m-im-line.is-active { opacity: 1 !important }"
      // (Teilchen, Schein-Kopien und Schreibmarke gehören nicht zur Tinte des Texts)
      + A + " .m-w::before, " + A + " .m-w::after { display: none !important }"
      // schwarzer Grund: alles außer der Textfläche (und ihren Vorfahren) unsichtbar
      + "html.e2e-clipflat body *:not(:has(.e2e-clip)):not(.e2e-clip):not(.e2e-clip *) { visibility: hidden !important }"
      + "html.e2e-clipflat, html.e2e-clipflat body, html.e2e-clipflat #mirage-immersive, html.e2e-clipflat #mirage-immersive *:has(.e2e-clip) { background: #000 !important; background-image: none !important; backdrop-filter: none !important; filter: none !important }"
      + "html.e2e-clipflat #mirage-immersive *:has(.e2e-clip)::before, html.e2e-clipflat #mirage-immersive *:has(.e2e-clip)::after { display: none !important }"
      + "#mirage-immersive .m-im-lyrics.e2e-clipon > .m-im-lyrics-inner:not(.e2e-clip) { display: none }"
      // Vergleichsbild: schlichte Schriftfarbe, keine Maske, kein Beschnitt
      + "html.e2e-clipfull #mirage-immersive *:has(.e2e-clip) { overflow: visible !important; -webkit-mask-image: none !important; mask-image: none !important; contain: none !important; clip-path: none !important }"
      + "html.e2e-clipfull " + A + " .m-w, html.e2e-clipfull " + A + " .m-ch { background: none !important; -webkit-background-clip: border-box !important; background-clip: border-box !important; color: #fff !important; -webkit-text-fill-color: #fff !important }"
      + "html:not(.e2e-clipfull) " + A + " .m-w, html:not(.e2e-clipfull) " + A + " .m-ch { --pkc: 255 255 255 !important; --pkc2: 255 255 255 !important }"
      + ${JSON.stringify(COLOR.colorRule(COLOR.meaningColors([[255, 255, 255], [255, 255, 255], [255, 255, 255]], { hue: 0, sat: 0 }), "#mirage-immersive .m-im-lyrics-inner.e2e-clip"))};
    document.head.append(st);
    const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
    await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
    return 1;
  })()`);
  const setup = (list, level) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    window.__e2eClip?.undo();
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr"), s: box.classList.contains("is-lv-subtle"), w: box.classList.contains("is-lv-wild") };
    const level = ${JSON.stringify(level)};
    box.classList.add("is-playful", "e2e-clipon");
    im.classList.add("is-plyr");
    box.classList.toggle("is-lv-subtle", level === "subtle");
    box.classList.toggle("is-lv-wild", level === "wild");
    document.documentElement.classList.add("e2e-clipflat");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-clip";
    const els = ${JSON.stringify(list)}.map((s) => {
      const d = document.createElement("div");
      d.className = s.cls;
      d.dir = "auto";
      d.style.cssText = s.style;
      d.innerHTML = s.html;
      d.querySelectorAll(".m-w").forEach((w) => (w.classList.add("is-sung"), w.style.setProperty("--p", 1)));
      inner.append(d);
      return d;
    });
    box.append(inner);
    window.__e2eClip = {
      els, box, inner,
      // Zeile i aktiv in die Mitte der Fläche; → Ausschnitt fürs Bild (Zeile + 0,6 em Rand, im Fenster)
      show(i) {
        els.forEach((e, k) => {
          e.classList.toggle("is-active", k === i);
          e.classList.toggle("is-past", k < i);
          e.style.setProperty("--d", Math.min(Math.abs(k - i), 6));
        });
        // wie immersive.js fitLine
        const band = box.clientHeight * 0.62, hh = els[i].offsetHeight * (im.dataset.mode === "party" ? 1.12 : 1.05);
        if (!els[i].style.getPropertyValue("--pfit") && band > 40 && hh > band) els[i].style.setProperty("--pfit", Math.max(0.5, band / hh).toFixed(3));
        inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.5 - els[i].offsetTop - els[i].offsetHeight / 2) + "px)";
        const r = els[i].getBoundingClientRect(), b = box.getBoundingClientRect(), m = Math.ceil(parseFloat(getComputedStyle(els[i]).fontSize) * 0.6);
        const x = Math.max(0, Math.floor(r.left - m)), y = Math.max(0, Math.floor(r.top - m));
        return { x, y, width: Math.min(innerWidth, Math.ceil(r.right + m)) - x, height: Math.min(innerHeight, Math.ceil(r.bottom + m)) - y, t: (els[i].className.match(/is-t-[a-z]+/) || [""])[0], f: (els[i].className.match(/is-f-[a-z]+/) || [""])[0], band: [Math.round(b.top + b.height * 0.18), Math.round(b.top + b.height * 0.8)], top: Math.round(r.top), bottom: Math.round(r.bottom) };
      },
      // Klassen des Stils wie gewünscht setzen → true, wenn etwas nicht mehr stimmte
      fix() {
        let moved = false;
        const want = (node, c, on) => node.classList.contains(c) !== on && ((moved = true), node.classList.toggle(c, on));
        want(box, "is-playful", true);
        want(im, "is-plyr", true);
        want(box, "is-lv-subtle", level === "subtle");
        want(box, "is-lv-wild", level === "wild");
        return moved;
      },
      undo() {
        inner.remove();
        box.classList.remove("e2e-clipon");
        document.documentElement.classList.remove("e2e-clipflat", "e2e-clipfull");
        box.classList.toggle("is-playful", had.p);
        im.classList.toggle("is-plyr", had.q);
        box.classList.toggle("is-lv-subtle", had.s);
        box.classList.toggle("is-lv-wild", had.w);
        delete window.__e2eClip;
      },
    };
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return els.length;
  })()`);
  const frame = () => T.js(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`);
  // helle Pixel eines Bilds: Ränder und Zahl je Spalte
  const lit = (img) => {
    const { width: w, height: h } = img.getSize(), px = img.toBitmap(), cols = new Uint16Array(w);
    let l = w, r = -1, t = h, b = -1, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (px[o] + px[o + 1] + px[o + 2] < 180) continue;
      cols[x]++;
      n++;
      if (x < l) l = x;
      if (x > r) r = x;
      if (y < t) t = y;
      if (y > b) b = y;
    }
    return { l, r, t, b, n, cols, w, h };
  };
  const fails = [], byWhat = {};
  let checked = 0, shots = 0;
  try {
    for (const [w, h] of (process.env.E2E_CLIP2_SIZES || "820x620,1600x900,2560x1400").split(",").map((x) => x.split("x").map(Number))) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "mix", "party"]) {
        await toMode(m);
        await wait(300);
        let found = 0;
        for (const [name, song, extra] of songs) {
          for (const level of name === "clip" ? ["playful", "subtle", "wild"] : ["playful"]) {
            const list = lineSpecs(M, song, level, name, extra);
            const n = await setup(list, level);
            // (je Song jede zweite Zeile; der gemeldete Fall ganz)
            for (let i = 0; i < n; i += name === "clip" || name === "rows" ? 1 : 2) {
              // (beide Bilder im selben Zustand: das Theme setzt die Klassen des Stils an der Textfläche selbst wieder,
              // wenn es neu plant – z. B. kommt die Handschrift später. Hat es zwischen den Bildern umgeschaltet, das
              // Paar noch einmal; früher maß der Fall dann eine Zeile gegen eine anders gesetzte und meldete Beschnitt)
              let rect, a, b;
              for (let k = 0; k < 3; k++) {
                rect = await T.js(`document.documentElement.classList.remove("e2e-clipfull"); window.__e2eClip.fix(); window.__e2eClip.show(${i})`);
                if (!(rect.width > 4 && rect.height > 4)) break;
                await frame();
                a = await T.wc.capturePage(rect);
                await T.js(`document.documentElement.classList.add("e2e-clipfull"); 1`);
                await frame();
                b = await T.wc.capturePage(rect);
                if (!(await T.js(`window.__e2eClip.fix()`))) break;
              }
              if (!(rect.width > 4 && rect.height > 4)) continue;
              const A = lit(a), B = lit(b);
              checked++;
              if (B.n < 20) continue;
              // Ränder der Tinte und fehlende Pixel je Spalte (mehr als 3 und mehr als ein Viertel der Spalte)
              const edge = { links: A.l - B.l, oben: A.t - B.t, rechts: B.r - A.r, unten: B.b - A.b };
              // (mindestens sechs Spalten nebeneinander, in denen mehr als die Hälfte fehlt – einzelne Randspalten weichen
              // schon durch die andere Kantenglättung der Füllung ab)
              let gone = 0, run = 0;
              for (let x = 0; x < B.w; x++) {
                run = B.cols[x] - A.cols[x] > Math.max(4, 0.5 * B.cols[x]) ? run + 1 : 0;
                if (run === 6) gone += 6;
                else if (run > 6) gone++;
              }
              // (2 px Spielraum: Füllung und schlichte Farbe glätten die Kanten verschieden – an Bildpaaren nachgesehen)
              const bad = Object.entries(edge).filter(([, v]) => v > 2).map(([k, v]) => k + " " + v + " px");
              if (gone > 2) bad.push(gone + " Spalten mit fehlender Tinte");
              const shot = SHOTS && (bad.length || (w === 1600 && level === "playful" && name === "clip" && i < 2));
              if (shot) {
                fs.writeFileSync(path.join(SHOTS, `clip-${w}-${m}-${level}-${name}-${i}-voll.png`), b.toPNG());
                fs.writeFileSync(path.join(SHOTS, `clip-${w}-${m}-${level}-${name}-${i}-gemalt.png`), a.toPNG());
                shots += 2;
              }
              if (!bad.length) continue;
              found++;
              fails.push(`${w}×${h} ${m} ${level}/${name} „${song.lines[i].text.slice(0, 40)}“ ${rect.t} ${rect.f}: ${bad.join(", ")}`);
              for (const x of bad) byWhat[x.replace(/[\d.]+ /, "")] = (byWhat[x.replace(/[\d.]+ /, "")] || 0) + 1;
            }
          }
        }
        await T.js(`window.__e2eClip?.undo(); 1`);
        console.log(`  beschnitt-bild ${w}×${h} ${m}: ${found} Funde`);
      }
    }
  } finally {
    await T.js(`window.__e2eClip?.undo(); document.getElementById("e2e-clip")?.remove(); document.documentElement.classList.remove("e2e-clipflat", "e2e-clipfull"); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  console.log(`  beschnitt-bild: ${checked} Zeilen als Bildpaar (${songs.length} Songs × Liedtext/Mix/Party × Fenstergrößen), ${fails.length} mit abgeschnittener Tinte ${JSON.stringify(byWhat)}${SHOTS ? ", " + shots + " Bilder" : ""}`);
  if (fails.length) console.log("    " + fails.slice(0, process.env.E2E_CLIP2 === "report" ? 60 : 30).join("\n    "));
  if (process.env.E2E_CLIP2 !== "report") ok(!fails.length, `beschnitt-bild: ${fails.length} Zeilen mit abgeschnittener Tinte:\n    ` + fails.slice(0, 12).join("\n    "));
}
CASES.push(["playful-clip", playfulClip]);

/* ---- [1.35] Ein Wort bricht nie mitten im Wort um. Gemeldet (Party, verspielt, Akustik): „(Iridescent)“ stand groß
   und im Bogen, breiter als die Zeile, und brach als „(Iridescen“ / „t)“ um.
   Je Wort (.m-w; in Zeilen ohne Wörter jedes Wort ab wordfit.ATOM_MIN Zeichen) zwei Messungen, Bewegungen und
   Verschiebungen dabei aus (sie ändern kein Layout):
     a) alle Buchstaben in EINER Reihe (Flächen der .m-ch bzw. des Texts; Silben eines Worts ohne Leerzeichen gelten
        als ein Wort),   b) das Wort steht waagrecht in der Inhaltsfläche seiner Zeile (ohne die Reserve rechts, die
        die aktive Zeile zum Wachsen braucht).
   Umbrechbare Schriften (CJK, Thai) dürfen umbrechen, müssen aber in der Zeile bleiben. Über fixtures/word-lines.js
   (der gemeldete Fall, ein Kompositum, Silben, eine japanische Zeile), die Beispiel-Songs und je Handschrift einen Song ×
   Ohne Karaoke/Normal/Dezent/Verspielt/Wild × Liedtext/Mix/Party × 820×620, 1600×900, 2560×1400, dazu 640×560.
   Jede Zeile einmal ruhend und einmal aktiv. Eingepasst wird mit src/wordfit.js wie in immersive.js.
   E2E_WORDS=report: nur melden · E2E_WORDS_NOFIT=1: ohne Einpassen (der alte Stand) · E2E_SHOTS=<Ordner>: Bilder
   des gemeldeten Falls (words-…png) */
async function lyricWords(kind) {
  const L = require(path.join(ROOT, "tests", "unit", "load.js"));
  STYLE ||= L.load("lyricstyle.js");
  const { bgFlags } = L.load("lyricvoices.js"), { LEX, NEG } = L.load("lexicon.js"), SING = L.load("singalong.js"), HAND = L.load("lyrichand.js");
  const { build } = require(path.join(ROOT, "tests", "unit", "fixtures", "playful-songs.js"));
  const { buildHand } = require(path.join(ROOT, "tests", "unit", "fixtures", "hand-songs.js"));
  const { inkSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "ink-lines.js"));
  const { rowsSong } = require(path.join(ROOT, "tests", "unit", "fixtures", "rows-lines.js"));
  const { wordSong, acousticInfo } = require(path.join(ROOT, "tests", "unit", "fixtures", "word-lines.js"));
  const WFP = path.join(ROOT, "src", "wordfit.js"), FIT = !process.env.E2E_WORDS_NOFIT && fs.existsSync(WFP);
  const WF = FIT ? L.load("wordfit.js") : null, ATOM = WF ? WF.ATOM_MIN : 7;
  const M = { STYLE, bgFlags, LEX, NEG, SING };
  const songs = [["words", wordSong(), { hand: HAND.handFor(acousticInfo) }], ["words0", wordSong(), {}], ["rows", rowsSong(), {}], ["ink", inkSong(), {}]];
  for (const n of ["party", "rap", "ballad", "deutsch", "club"]) songs.push([n, build(n), {}]);
  for (const n of ["rap2", "ballad2", "rock1", "grid2", "metal1", "sway1", "swing1", "anthem1"]) {
    const x = buildHand(n);
    songs.push(["h-" + n, x, { hand: x.hand, d: { beats: x.beats, bars: x.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 } }]);
  }
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  const fontCss = fs.readFileSync(path.join(__dirname, "fonts", "fonts.css"), "utf8").replace(/url\(\/__fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "fonts", f)).toString("base64")})`);
  // wordfit.js als Skript in der Seite (ohne export – die Datei hat keine Abhängigkeiten)
  const wfSrc = FIT ? fs.readFileSync(WFP, "utf8").replace(/^export /gm, "") : "";
  await T.js(`(async () => {
    window.__e2eWF = ${FIT ? `(() => { ${wfSrc}\n return { fitWords, atomize }; })()` : "null"};
    const st = document.createElement("style");
    st.id = "e2e-words";
    const A = "#mirage-immersive .m-im-lyrics-inner.e2e-words", ALL = [A, A + " *", A + " *::before", A + " *::after"];
    st.textContent = ${JSON.stringify(fontCss)}
      + ALL.join(",") + "{ transition: none !important }"
      + ALL.map((x) => x.replace(".e2e-words", ".e2e-words.e2e-wfreeze")).join(",") + "{ animation: none !important; transform: none !important; rotate: none !important; translate: none !important; scale: none !important }"
      // (echte Zeilen: die Textfläche selbst bleibt verschoben, nur Zeilen und Wörter stehen still)
      + ["#mirage-immersive .m-im-lyrics.e2e-wfreeze .m-im-line", "#mirage-immersive .m-im-lyrics.e2e-wfreeze .m-im-line *"].join(",") + "{ transition: none !important; animation: none !important; transform: none !important; rotate: none !important; translate: none !important; scale: none !important }"
      + "#mirage-immersive .m-im-lyrics.e2e-wordson > .m-im-lyrics-inner:not(.e2e-words) { display: none }";
    document.head.append(st);
    const want = [["700", "Outfit"], ["700", "Oswald"], ["700", "Fredoka"], ["700", "Playfair Display"], ["italic 700", "Playfair Display"], ["700", "JetBrains Mono"], ["500", "Unbounded"], ["400", "Permanent Marker"]];
    await Promise.all(want.map(([w, f]) => document.fonts.load(w + ' 40px "' + f + '"', "AaЯ").catch(() => [])));
    // Prüfung einer Zeile → { words, fitted, squeezed, split: [], out: [], cjk: [] }. Zeile mit Wörtern (.m-w): je Wort
    // (Silben ohne Leerzeichen dazwischen zusammen); ohne: jedes Wort des Texts ab ATOM Zeichen
    const CJK = /[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}]/u, ATOM = ${ATOM};
    const rowsOf = (rs) => {
      let n = 0, prev = null;
      for (const r of [...rs].sort((a, b) => a.top - b.top)) {
        if (!prev || r.top > prev.top + 0.5 * Math.min(r.height, prev.height)) n++;
        prev = r;
      }
      return n;
    };
    const textRects = (node, a, b) => {
      const r = document.createRange();
      if (a == null) r.selectNodeContents(node);
      else (r.setStart(node, a), r.setEnd(node, b));
      return [...r.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5);
    };
    window.__e2eWordCheck = (ln, where) => {
      const res = { words: 0, fitted: 0, squeezed: 0, split: [], out: [], cjk: [], floor: [] };
      const cs = getComputedStyle(ln);
      let lr = ln.getBoundingClientRect();
      // Zeile so breit wie ihr Inhalt (fit-content: Hintergrundgesang, ♪) und schmaler als die Spalte: ihr Kasten IST
      // das Wort, es hat Platz bis an den Rand der Spalte – dagegen messen
      const col = ln.parentElement, pr = col.getBoundingClientRect(), ps = getComputedStyle(col);
      if (lr.width < pr.width - (parseFloat(ps.paddingLeft) || 0) - (parseFloat(ps.paddingRight) || 0) - 4) lr = { left: pr.left + (parseFloat(ps.paddingLeft) || 0), right: pr.right - (parseFloat(ps.paddingRight) || 0) };
      const L0 = lr.left + (parseFloat(cs.paddingLeft) || 0) - 1.5, R0 = lr.right - (parseFloat(cs.paddingRight) || 0) + 1.5;
      const inside = (rs) => rs.every((q) => q.left >= L0 && q.right <= R0);
      const off = (rs) => { const l = Math.max(0, ...rs.map((q) => L0 - q.left)), r = Math.max(0, ...rs.map((q) => q.right - R0)); return (l > r ? "links " + l.toFixed(1) : "rechts " + r.toFixed(1)); };
      const units = [];
      const ws = [...ln.querySelectorAll(".m-w")];
      if (!ws.length) {
        // jedes lange Wort des Texts (vor dem Einpassen ohne eigenes Element); Übersetzung und Lautschrift zählen nicht
        const tw = document.createTreeWalker(ln, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode()); ) {
          if (n.parentElement.closest(".m-im-tr, .m-im-rom, .m-im-cin")) continue;
          for (const m of n.data.matchAll(/\\S+/gu)) if ([...m[0]].length >= ATOM) units.push({ tx: m[0], rects: textRects(n, m.index, m.index + m[0].length), cjk: CJK.test(m[0]), sq: !!n.parentElement.closest(".m-wl.is-wsq"), f: n.parentElement.closest(".m-wl")?.style.getPropertyValue("--pwfit") || "" });
        }
      }
      let grp = null;
      for (const w of ws) {
        if (w.classList.contains("is-wsq")) res.squeezed++;
        if (w.style.getPropertyValue("--pwfit")) res.fitted++;
        const chs = w.querySelectorAll(".m-ch");
        // (Flächen des Texts, nicht der Elemente: Wörter und Buchstaben des verspielten Stils haben links und rechts
        // Polster als Malfläche, das ein negativer Rand fürs Layout aufhebt)
        const rects = chs.length ? [...chs].flatMap((c) => textRects(c)) : textRects(w);
        grp ||= { tx: "", rects: [], cjk: false, sq: false };
        grp.tx += w.textContent;
        grp.rects.push(...rects);
        grp.cjk ||= w.classList.contains("is-wb") || CJK.test(w.textContent);
        grp.sq ||= w.classList.contains("is-wsq");
        grp.f ||= w.style.getPropertyValue("--pwfit");
        // Silben ohne Leerzeichen dazwischen: zusammen ein Wort
        const nx = w.nextSibling, joined = nx?.nodeType === 3 ? nx.data === "\\u2060" && nx.nextSibling?.classList?.contains("m-w") : nx?.classList?.contains("m-w");
        if (!joined) (units.push(grp), (grp = null));
      }
      if (grp) units.push(grp);
      for (const u of units) {
        if (!u.rects.length) continue;
        res.words++;
        if (u.cjk) {
          if (!inside(u.rects)) res.cjk.push("„" + u.tx.slice(0, 16) + "“ ragt " + off(u.rects) + " px aus der Zeile" + where);
          continue;
        }
        const rows = rowsOf(u.rects);
        if (rows > 1) res.split.push("„" + u.tx + "“ in " + rows + " Reihen" + where);
        // (schon auf der kleinsten Größe und enger gesetzt: darf als Letztes sichtbar überstehen – gezählt, kein Fehler)
        if (!inside(u.rects)) res[u.sq ? "floor" : "out"].push("„" + u.tx + "“ ragt " + off(u.rects) + " px aus der Zeile" + (u.f ? " (Faktor " + u.f + ")" : "") + where);
      }
      return res;
    };
    return 1;
  })()`);
  // keep: diese Zeile aktiv in die Mitte stellen und stehen lassen (fürs Bild, mit Bewegung)
  const measure = (list, level, keep, lsz = 1) => T.js(`(async () => {
    const im = document.getElementById("mirage-immersive"), box = im.querySelector(".m-im-lyrics");
    window.__e2eWords?.undo();
    const had = { p: box.classList.contains("is-playful"), q: im.classList.contains("is-plyr"), s: box.classList.contains("is-lv-subtle"), w: box.classList.contains("is-lv-wild"), z: im.style.getPropertyValue("--m-lyr-size") };
    // Textgröße der Einstellung (70 … 150 %)
    im.style.setProperty("--m-lyr-size", String(${lsz}));
    const level = ${JSON.stringify(level)}, playful = !["plain", "normal"].includes(level), KEEP = ${JSON.stringify(keep ?? null)}, WF = window.__e2eWF, ATOM = ${ATOM};
    box.classList.toggle("is-playful", playful);
    im.classList.toggle("is-plyr", playful);
    box.classList.toggle("is-lv-subtle", level === "subtle");
    box.classList.toggle("is-lv-wild", level === "wild");
    box.classList.add("e2e-wordson");
    const inner = document.createElement("div");
    inner.className = "m-im-lyrics-inner e2e-words e2e-wfreeze";
    const LIST = ${JSON.stringify(list)};
    const els = LIST.map((s) => {
      const d = document.createElement("div");
      d.dir = "auto";
      if (level === "plain") {
        // normaler Stil ohne Karaoke: die Zeile als Text (wie immersive.js, ohne einzelne Wörter)
        d.className = "m-im-line";
        d.textContent = s.text;
        WF?.atomize(d);
      } else {
        d.className = playful ? s.cls : s.cls.split(" ").filter((c) => !/^is-(t|p|f|k|l)-/.test(c) && c !== "is-pk").join(" ");
        d.style.cssText = playful ? s.style : "";
        d.innerHTML = s.html;
        // normaler Stil (Karaoke): Wörter ohne die Zerlegung des verspielten Stils
        if (!playful) d.querySelectorAll(".m-w").forEach((w) => (w.querySelector(".m-ch") && (w.textContent = w.textContent), (w.className = w.className.split(" ").filter((c) => !/^is-(t|p|f|k|l|c)-/.test(c) && !["is-split", "is-cg", "is-pt", "is-echo", "is-caret"].includes(c)).join(" ")), w.removeAttribute("style")));
      }
      inner.append(d);
      return d;
    });
    box.append(inner);
    const undo = () => {
      inner.remove();
      box.classList.remove("e2e-wordson");
      box.classList.toggle("is-playful", had.p);
      im.classList.toggle("is-plyr", had.q);
      box.classList.toggle("is-lv-subtle", had.s);
      box.classList.toggle("is-lv-wild", had.w);
      im.style.setProperty("--m-lyr-size", had.z);
      delete window.__e2eWords;
    };
    window.__e2eWords = { undo };
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await frame();
    // einpassen wie immersive.js (nach dem Aufbau, im frischen Layout)
    WF?.fitWords(els, "e2e");
    await frame();
    const setActive = (i) => els.forEach((e, k) => {
      e.classList.toggle("is-active", k === i);
      e.classList.toggle("is-past", k < i);
      e.style.setProperty("--d", Math.min(Math.abs(k - Math.max(i, 0)), 6));
    });
    const bad = { split: [], out: [], cjk: [], floor: [] };
    let words = 0, squeezed = 0, fitted = 0;
    const where = (i, state) => " – „" + LIST[i].text.slice(0, 40) + "“ " + ((els[i].className.match(/is-t-[a-z]+/) || [""])[0]) + " [" + state + "]";
    const check = (i, state) => {
      const r = window.__e2eWordCheck(els[i], where(i, state));
      words += r.words;
      if (state === "ruhend") (fitted += r.fitted), (squeezed += r.squeezed);
      for (const k of Object.keys(bad)) bad[k].push(...r[k]);
    };
    setActive(-1);
    await frame();
    for (let i = 0; i < els.length; i++) check(i, "ruhend");
    for (let i = 0; i < els.length; i++) {
      setActive(i);
      check(i, "aktiv");
    }
    const out = { words, squeezed, fitted, n: els.length, split: bad.split, out: bad.out, cjk: bad.cjk, floor: bad.floor };
    if (KEEP != null) {
      setActive(KEEP);
      els[KEEP].querySelectorAll(".m-w").forEach((w) => (w.classList.add("is-sung"), w.style.setProperty("--p", 1)));
      inner.classList.remove("e2e-wfreeze");
      inner.style.transform = "translateY(" + Math.round(box.clientHeight * 0.45 - els[KEEP].offsetTop - els[KEEP].offsetHeight / 2) + "px)";
      return out;
    }
    undo();
    return out;
  })()`);
  const total = { split: 0, out: 0, cjk: 0 }, fails = [], byLevel = {}, floor = [];
  let words = 0, squeezed = 0, fitted = 0;
  try {
  if (kind !== "real") try {
    for (const [w, h] of (process.env.E2E_WORDS_SIZES || "820x620,1600x900,2560x1400,640x560").split(",").map((x) => x.split("x").map(Number))) {
      T.win.setContentSize(w, h);
      await wait(500);
      for (const m of ["lyrics", "mix", "party"]) {
        await toMode(m);
        await wait(300);
        const sum = { split: 0, out: 0, cjk: 0 };
        for (const level of ["plain", "normal", "subtle", "playful", "wild"]) {
          for (const [name, song, extra] of songs) {
            // (Handschrift-Songs nur im verspielten Stil; der kleinste Fenster nur mit dem gemeldeten Fall)
            if (extra.hand && !["subtle", "playful", "wild"].includes(level) && name !== "words") continue;
            if (w < 800 && !name.startsWith("words")) continue;
            // (E2E_WORDS_SONGS=words,rows: nur diese Songs)
            if (process.env.E2E_WORDS_SONGS && !process.env.E2E_WORDS_SONGS.split(",").includes(name)) continue;
            // (der gemeldete Fall in vier Saaten: andere Inszenierungen, Bögen und Fächer aus Buchstaben)
            // (Saat a auch mit der größten Textgröße der Einstellung, 150 %)
            for (const [seed, lsz] of (name.startsWith("words") && !["plain", "normal"].includes(level) ? [..."abcd"] : ["a"]).flatMap((x) => (name.startsWith("words") && x === "a" ? [[x, 1], [x, 1.5]] : [[x, 1]]))) {
              const list = lineSpecs(M, song, ["plain", "normal"].includes(level) ? "playful" : level, name + seed, { ...extra, wf: WF });
              const r = await measure(list, level, null, lsz);
              words += r.words;
              squeezed += r.squeezed;
              floor.push(...r.floor.map((b) => `${w}×${h} ${m} ${level}/${name}${seed}${lsz !== 1 ? "@" + lsz * 100 + "%" : ""}: ${b}`));
              fitted += r.fitted;
              for (const k of Object.keys(total)) {
                sum[k] += r[k].length;
                total[k] += r[k].length;
                byLevel[k + " " + level] = (byLevel[k + " " + level] || 0) + r[k].length;
                for (const b of r[k]) fails.push(`${w}×${h} ${m} ${level}/${name}${seed}${lsz !== 1 ? "@" + lsz * 100 + "%" : ""} ${k}: ${b}`);
              }
            }
          }
        }
        console.log(`  wörter ${w}×${h} ${m}: zerteilt ${sum.split}, über den Rand ${sum.out}, CJK über den Rand ${sum.cjk}`);
        // Bilder des gemeldeten Falls: Party (und Liedtext), verspielt, Akustik – die Zeile mit „(Iridescent)“
        if (SHOTS && (w === 1600 || w === 820) && m !== "mix") {
          const song = songs[0][1];
          // (E2E_WORDS_SHOT=<Saat>:<Zeile>,… wählt die Bilder; sonst Saat a, Zeilen 0, 1 und 5)
          for (const [seed, at] of (process.env.E2E_WORDS_SHOT || "a:0,a:1,a:5").split(",").map((x) => x.split(":")).map(([a, b]) => [a, Number(b)])) {
            await measure(lineSpecs(M, song, "playful", "words" + seed, { ...songs[0][2], wf: WF }), "playful", at);
            await wait(1600);
            await T.shot(path.join(SHOTS, `words-${FIT ? "fit" : "old"}-${w}-${m}-${seed}${at}.png`));
          }
          await T.js(`window.__e2eWords?.undo(); 1`);
        }
      }
    }
  } finally {
    await T.js(`window.__e2eWords?.undo(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  // ---- echte Zeilen: derselbe Text als Song im echten Theme – immersive.js baut die Zeilen, passt nach dem Aufbau, dem
  // Zeilenwechsel, einer neuen Fenstergröße, Ansicht oder einem Stilwechsel ein. Normaler Stil (Karaoke) und verspielt
  // (Taste V), je drei aktive Stellen; gemessen werden die Zeilen, die in der Textfläche stehen
  const real = { split: 0, out: 0, cjk: 0 }, realFails = [];
  let realWords = 0, realFitted = 0, realChecks = 0;
  // (auch ohne Einpassen: mit E2E_THEME/E2E_CSS = theme.js und user.css des alten Stands misst das den alten Stand)
  if (kind !== "synthetic") {
    const song = wordSong();
    const lineSel = `${IM} .m-im-lyrics > .m-im-lyrics-inner:not(.m-im-lyrics-ghost) > .m-im-line`;
    const playfulNow = () => T.js(`!!document.querySelector("${IM} .m-im-lyrics")?.classList.contains("is-playful")`);
    const setPlayful = async (on) => {
      if ((await playfulNow()) !== on) {
        await T.js(`__sp.press("KeyV"); 1`);
        await until(async () => (await playfulNow()) === on, 3000, "wörter: Taste V schaltet den Stil");
      }
      if (on) await until(() => T.js(`document.querySelectorAll("${lineSel}[class*='is-t-']").length > 0`), 6000 * SLOW, "wörter: verspielter Stil gemalt");
      await wait(600);
    };
    try {
      await T.js(`window.__e2eLyrics = ${JSON.stringify(song.lines.map((l) => ({ startTimeMs: String(l.t), words: l.text })))}; __sp.playSpecial("words"); 1`);
      await until(() => T.js(`document.querySelectorAll("${lineSel}").length === ${song.lines.length} && !!document.querySelector("${lineSel} .m-w")`), 10000 * SLOW, "wörter: Liedtext des Test-Songs (mit Karaoke-Wörtern)");
      for (const [w, h] of (process.env.E2E_WORDS_SIZES || "820x620,1600x900,2560x1400,640x560").split(",").map((x) => x.split("x").map(Number))) {
        T.win.setContentSize(w, h);
        await wait(600);
        for (const m of ["lyrics", "mix", "party"]) {
          await toMode(m);
          for (const style of ["normal", "playful"]) {
            await setPlayful(style === "playful");
            for (const at of [0, 4, 9]) {
              await T.js(`Spicetify.Player.seek(${song.lines[at].t + 300}); 1`);
              await wait(1300);
              const r = await T.js(`(() => {
                const box = document.querySelector("${IM} .m-im-lyrics"), br = box.getBoundingClientRect();
                const out = { words: 0, fitted: 0, split: [], out: [], cjk: [], floor: [] };
                box.classList.add("e2e-wfreeze");
                for (const ln of document.querySelectorAll(${JSON.stringify(lineSel)})) {
                  const r = ln.getBoundingClientRect();
                  if (r.bottom < br.top || r.top > br.bottom || !r.height) continue;
                  const x = window.__e2eWordCheck(ln, " – „" + ln.textContent.slice(0, 40) + "“ [echt ${style}, aktiv ${at}]");
                  out.words += x.words;
                  out.fitted += x.fitted;
                  for (const k of ["split", "out", "cjk", "floor"]) out[k].push(...x[k]);
                }
                box.classList.remove("e2e-wfreeze");
                return out;
              })()`);
              realChecks++;
              realWords += r.words;
              realFitted += r.fitted;
              floor.push(...r.floor.map((b) => `${w}×${h} ${m} echt: ${b}`));
              for (const k of Object.keys(real)) {
                real[k] += r[k].length;
                for (const b of r[k]) realFails.push(`${w}×${h} ${m} echt ${k}: ${b}`);
              }
              // Bild des gemeldeten Falls im echten Theme: Party, verspielt, „(Iridescent)“ unter der aktiven Zeile
              if (SHOTS && at === 0 && (w === 1600 || w === 820) && m !== "mix") (await wait(900), await T.shot(path.join(SHOTS, `words-real-${w}-${m}-${style}.png`)));
            }
          }
          console.log(`  wörter echt ${w}×${h} ${m}: zerteilt ${real.split}, über den Rand ${real.out}, CJK ${real.cjk} (bisher)`);
        }
      }
    } finally {
      await T.js(`delete window.__e2eLyrics; 1`).catch(() => {});
      T.win.setContentSize(1280, 800);
      await wait(300);
    }
    console.log(`  wörter echt: ${realChecks} Stellen, ${realWords} Wörter in der Textfläche, eingepasst ${realFitted} – zerteilt ${real.split}, über den Rand ${real.out}, CJK über den Rand ${real.cjk}`);
    if (realFails.length) console.log("    " + realFails.slice(0, 30).join("\n    "));
    for (const k of Object.keys(total)) total[k] += real[k];
    fails.push(...realFails);
  }
  } finally {
    await T.js(`document.getElementById("e2e-words")?.remove(); delete window.__e2eWF; delete window.__e2eWordCheck; 1`).catch(() => {});
  }
  const all = total.split + total.out + total.cjk;
  console.log(`  wörter: ${words} Wörter gemessen (${songs.length} Songs × 5 Stile × 3 Ansichten × 4 Fenstergrößen, ruhend und aktiv; Einpassen ${FIT ? "an" : "AUS"}) – zerteilt ${total.split}, über den Rand ${total.out}, CJK über den Rand ${total.cjk}; eingepasst ${fitted}, davon enger gesetzt ${squeezed}; auf der kleinsten Größe und enger gesetzt noch überstehend (erlaubt, sichtbar statt abgeschnitten): ${floor.length}`);
  if (floor.length) console.log("    " + floor.slice(0, 12).join("\n    "));
  if (all) {
    console.log("    nach Stil: " + Object.entries(byLevel).filter(([, n]) => n).map(([k, n]) => k + " ×" + n).join(" · "));
    const byWord = {};
    for (const f of fails) {
      const x = /(split|out|cjk): „([^“]*)“/.exec(f);
      if (x) byWord[x[1] + " " + x[2]] = (byWord[x[1] + " " + x[2]] || 0) + 1;
    }
    console.log("    nach Wort: " + Object.entries(byWord).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + " ×" + n).join(" · "));
    for (const x of ["(Iridescent)", "Iridescent"]) {
      const one = fails.filter((f) => f.includes("„" + x + "“ in"));
      if (one.length) console.log(`    ${x}: ` + one.slice(0, 12).join("\n      "));
    }
    console.log("    " + fails.slice(0, process.env.E2E_WORDS === "report" ? 600 : 40).join("\n    "));
  }
  if (process.env.E2E_WORDS !== "report") ok(!all, `wörter: ${all} Funde (zerteilt ${total.split}, über den Rand ${total.out}, CJK ${total.cjk}):\n    ` + fails.slice(0, 12).join("\n    "));
}
CASES.push(["lyric-words", () => lyricWords("synthetic")], ["lyric-words-real", () => lyricWords("real")]);

/* ---- [1.35] Erwachsenen-Modus: Standard aus (nichts erscheint), Einschalten nur über die Bestätigung im Dialog, dann
   Bilder genau auf dem Wort in Party (Pistole, Salve, Explosion, Blaulicht, Kuss, Geld …), die wieder verschwinden,
   und die Bewegung des Worts im verspielten Liedtext */
async function adultMode() {
  const lines = [
    [2000, "Here we go, the night is young"],
    [5000, "Pull up with the glock and it goes bang"],
    [9000, "Machine gun rattle in the dark"],
    [13000, "Bomb goes off in the club tonight"],
    [17000, "Sirens in the night, police on the block"],
    [21000, "Kiss me slow under neon light"],
    [25000, "Cash rain falling from the sky"],
    [29000, "Devil on my shoulder, nothing more"],
    [33000, "Pull the knife out in the alley"],
    [37000, "Throw a punch and walk away"],
    [41000, "Dead man walking on the floor"],
    [45000, "She's so sexy on the floor"],
    [49000, "Roll a blunt and let it smoke"],
    [53000, "Pour the tequila, we got drunk"],
    [57000, "Oh shit, here we go again"],
    [61000, "Everybody sing along"],
    // 1.35, zweite Runde: Feuer, Auto, Schmuck, Herzschlag, Lean und ein schon zensiertes Wort
    [65000, "The house is on fire, flames up high"],
    [69000, "Skrrt, the Lambo in the night"],
    [73000, "Diamonds on my wrist, so icy"],
    [77000, "Heartbeat in the dark, I can feel it"],
    [81000, "Pour the lean in a double cup"],
    [85000, "What the f**k is going on"],
    [89000, "La la la"],
    // 1.35: eigene Wörter (harmlose Platzhalter, im Dialog „Eigene Wörter“ eingetragen)
    [93000, "Zorblax in the night"],
    [97000, "Flimflam wave all day"],
  ];
  // Kategorie je Zeile (Zeile 14: Fluchwort – nur ein kurzer Lichtstoß, hier nicht geprüft; 15: nichts)
  const cats = ["gun", "rapid", "boom", "police", "kiss", "money", "devil", "knife", "fight", "death", "sex", "smoke", "drink", "", "", "fire", "car", "ice", "heart", "lean", "", "", "gun", "money"];
  const NEW = [16, 17, 18, 19, 20];
  // Text der zensierten Zeile (Erwachsenen-Modus an: ausgeschrieben, aus: wie geliefert)
  const maskedLine = () => T.js(`[...document.querySelectorAll("${IM} .m-im-lyrics .m-im-line")].map((l) => l.textContent).find((t) => /what the/i.test(t)) || ""`);
  const adx = () => T.js(`document.getElementById("mirage-immersive")?.dataset.adx || ""`);
  const wordAdx = () => T.js(`[...document.querySelectorAll("${IM} .m-im-lyrics .m-w.is-adx")].map((w) => w.className.match(/is-adx-(\\w+)/)?.[1] + ":" + w.textContent).join(",")`);
  const shotDir = SHOTS ? path.join(SHOTS) : "";
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  if (!(await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`))) await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
  await T.js(`window.__e2eAdultLyrics = ${JSON.stringify(lines.map(([t, w]) => ({ startTimeMs: String(t), words: w })))}; __sp.playSpecial("adult"); 1`);
  const lineSel = `${IM} .m-im-lyrics > .m-im-lyrics-inner:not(.m-im-lyrics-ghost) > .m-im-line`;
  await until(() => T.js(`document.querySelectorAll("${lineSel}").length === ${lines.length}`), 10000, "adult: Liedtext des Test-Songs");
  await toMode("party");
  const sizes = (process.env.E2E_ADULT_SIZES || "1600x900,820x620").split(",").map((x) => x.split("x").map(Number));
  // Lücke vor dem Wort „glock“ (Pixel, nach dem Ende der Bewegung): rechter Rand des Worts davor bis linker Rand des Worts
  const gapOf = () => T.js(`(() => {
    const ws = [...document.querySelectorAll("${lineSel}.is-active .m-w")], i = ws.findIndex((w) => /glock/i.test(w.textContent));
    if (i < 1) return null;
    return Math.round((ws[i].getBoundingClientRect().left - ws[i - 1].getBoundingClientRect().right) * 10) / 10;
  })()`);
  const setNoFlash = async (on) => {
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="noFlash"]')`), 2000, "adult: Schalter Keine Blitze");
    await T.js(`(() => { const c = document.querySelector('.mirage-settings input[data-key="noFlash"]'); if (c.checked !== ${on}) c.click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); return 1; })()`);
  };
  try {
    // ---- Standard aus: der Schuss kommt, nichts erscheint (Bild der Explosions-Zeile ohne Erwachsenen-Modus zum Vergleich)
    ok((await storedSettings()).adultMode !== true, "adult: Standard aus");
    await T.js(`Spicetify.Player.seek(${lines[1][0] - 400}); Spicetify.Player.play(); 1`);
    let seen = "";
    for (let k = 0; k < 30; k++) {
      seen ||= (await adx()) || (await wordAdx());
      await wait(100);
    }
    ok(!seen, "adult: aus, trotzdem erschienen: " + seen);
    // aus: das zensierte Wort bleibt, wie es geliefert wurde; keine Nachtstimmung
    await until(async () => /f\*\*k/.test(await maskedLine()), 4000, "adult: aus, Maske steht");
    ok(!(await T.js(`document.getElementById("mirage-immersive")?.dataset.adxMood || ""`)), "adult: aus, trotzdem Nachtstimmung");
    if (SHOTS) {
      T.win.setContentSize(1600, 900);
      await wait(600);
      await T.js(`Spicetify.Player.seek(${lines[3][0] - 300}); 1`);
      await wait(700);
      await T.shot(path.join(SHOTS, "adult-off-1600-boomline.png"));
    }
    // ---- Einschalten wie ein Mensch aus Party heraus: Mehr → Alle Einstellungen, Schalter, Rückfrage über allem
    await big.hover();
    await T.js(`document.querySelector("${IM} .m-im-menubtn").click(); 1`);
    await until(() => T.js(`!!document.querySelector("${IM} .m-im-allsettings")`), 3000, "adult: Mehr-Menü mit Alle Einstellungen");
    await T.js(`document.querySelector("${IM} .m-im-allsettings").click(); 1`);
    await until(() => T.js(`!!document.querySelector('.mirage-settings input[data-key="adultMode"]')`), 3000, "adult: Schalter im Dialog");
    await T.js(`document.querySelector('.mirage-settings input[data-key="adultMode"]').click(); 1`);
    const st = await T.js(`(() => {
      const m = document.querySelector(".mirage-adult-modal .m-adult-card"), r = m?.getBoundingClientRect();
      const top = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return { modal: !!m, top: !!top && m.contains(top), focus: !!m && m.contains(document.activeElement), on: document.querySelector('.mirage-settings input[data-key="adultMode"]').checked };
    })()`);
    ok(st.modal && st.top && st.focus && !st.on, "adult: Rückfrage über allem, Fokus darin, Schalter noch aus " + JSON.stringify(st));
    ok((await storedSettings()).adultMode !== true, "adult: vor der Bestätigung nicht gespeichert");
    if (SHOTS) (await wait(400), await T.shot(path.join(SHOTS, "adult-confirm.png")));
    // Esc bricht ab (und lässt die Immersiv-Ansicht offen)
    const openBefore = await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`);
    await T.js(`document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true })); 1`);
    await until(() => T.js(`!document.querySelector(".mirage-adult-modal")`), 2000, "adult: Esc schließt die Rückfrage");
    ok((await storedSettings()).adultMode !== true, "adult: Esc schaltet nicht ein");
    ok(!openBefore || (await T.js(`!!document.getElementById("mirage-immersive")?.classList.contains("is-on")`)), "adult: Esc ließ die Immersiv-Ansicht offen " + openBefore);
    await T.js(`document.querySelector('.mirage-settings input[data-key="adultMode"]').click(); 1`);
    await until(() => T.js(`!!document.querySelector(".mirage-adult-modal .m-adult-yes")`), 2000, "adult: Rückfrage wieder da");
    await T.js(`document.querySelector(".mirage-adult-modal .m-adult-yes").click(); 1`);
    await until(async () => (await storedSettings()).adultMode === true, 2000, "adult: nach „Ich bin 18+“ gespeichert");
    await T.js(`document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    await wait(1500);
    // an: das zensierte Wort steht ausgeschrieben (gleiche Länge), der Song mit vielen derben Stellen hat Nachtstimmung
    let shown = "";
    await until(async () => /what the fuck is going on/i.test((shown = await maskedLine())), 6000, "adult: Maske aufgelöst").catch(() => ok(false, "adult: an, Zeile zeigt „" + shown + "“"));
    await until(() => T.js(`document.getElementById("mirage-immersive")?.dataset.adxMood === "1"`), 6000, "adult: Nachtstimmung an");
    // ---- eigene Wörter: Dialog unter dem Schalter, Liste eintragen, übernehmen – danach treffen die Platzhalter
    T.win.setContentSize(1600, 900);
    await T.js(`document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`);
    await until(() => T.js(`!!document.querySelector(".mirage-settings .m-adult-own-edit:not(:disabled)")`), 3000, "adult: Eigene Wörter im Dialog, entsperrt");
    await T.js(`document.querySelector(".mirage-settings .m-adult-own-edit").click(); 1`);
    await until(() => T.js(`!!document.querySelector(".mirage-adult-modal .m-adult-own-text")`), 2000, "adult: Fenster Eigene Wörter");
    await T.js(`(() => { const a = document.querySelector(".mirage-adult-modal .m-adult-own-text"); a.value = "# eigene Testwörter\\nzorblax = gun\\nflimflam wave = money\\nfoo = rocket"; return 1; })()`);
    await T.js(`document.querySelector(".mirage-adult-modal .m-adult-own-apply").click(); 1`);
    const ownRes = await T.js(`document.querySelector(".mirage-adult-modal .m-adult-own-result")?.textContent || ""`);
    ok(/2/.test(ownRes) && /4/.test(ownRes), "adult: Ergebnis nennt 2 Einträge und Zeile 4 (Kommentar ist Zeile 1): " + ownRes);
    const store = await T.js(`({ own: localStorage.getItem("mirage:adultOwn") || "", inCfg: (localStorage.getItem("mirage:settings") || "").includes("zorblax") })`);
    ok(/zorblax/.test(store.own) && !store.inCfg, "adult: Liste im eigenen Speicher, nicht in den Einstellungen " + JSON.stringify({ own: store.own.length, inCfg: store.inCfg }));
    ok(/2/.test(await T.js(`document.querySelector(".mirage-settings .m-adult-own-count")?.textContent || ""`)), "adult: Zeile zeigt die Zahl");
    if (SHOTS) (await wait(300), await T.shot(path.join(SHOTS, "adult-own-dialog-1600.png")));
    await T.js(`document.querySelector(".mirage-adult-modal .m-adult-no").click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); 1`);
    await wait(1500);
    // ---- Party: jedes Bild auf seinem Wort, danach wieder weg (alle Arten in groß, die ersten sieben klein)
    const run = async (w, h, list, tag = "") => {
      for (const i of list) {
        const want = cats[i - 1];
        // angehalten, bis das Bild der vorigen Zeile ausgeklungen ist; dann kurz vor die Zeile und los
        await T.js(`Spicetify.Player.pause(); 1`);
        await until(async () => !(await adx()), 6000, `adult ${w}×${h}: ruhig vor ${want}`);
        await T.js(`Spicetify.Player.seek(${lines[i][0] - 600}); Spicetify.Player.play(); 1`);
        let got = "";
        await until(async () => (got = await adx()) === want, 4000, `adult ${w}×${h}: Bild zu „${lines[i][1]}“`).catch(() => ok(false, `adult ${w}×${h}: „${lines[i][1]}“ → ${got || "nichts"}, erwartet ${want}`));
        if (SHOTS) {
          await wait(90);
          await T.shot(path.join(SHOTS, `adult${tag}-${w}-${want}-a.png`));
          await wait(450);
          await T.shot(path.join(SHOTS, `adult${tag}-${w}-${want}-b.png`));
        }
        // verschwindet wieder (angehalten: ohne neues Wort)
        await T.js(`Spicetify.Player.pause(); 1`);
        await until(async () => !(await adx()), 7000, `adult ${w}×${h}: Bild ${want} verschwindet`);
      }
    };
    for (const [w, h] of sizes) {
      T.win.setContentSize(w, h);
      await wait(700);
      const list = w >= 1200 ? cats.map((c, k) => c && k + 1).filter(Boolean) : [1, 2, 3, 4, 5, 6, 7, ...NEW];
      await run(w, h, list);
      console.log(`  adult ${w}×${h}: ${list.map((i) => cats[i - 1]).join(", ")} erschienen und verschwunden`);
    }
    // ---- „Keine Blitze“: Schuss und Explosion als weiches Glühen
    T.win.setContentSize(1600, 900);
    await wait(500);
    await setNoFlash(true);
    await run(1600, 900, [1, 3], "-noflash");
    await setNoFlash(false);
    // ---- verspielter Liedtext: das Wort bekommt seine Bewegung, der Wortabstand bleibt gleich
    T.win.setContentSize(1280, 800);
    await toMode("lyrics");
    if (!(await T.js(`!!document.querySelector("${IM} .m-im-lyrics")?.classList.contains("is-playful")`))) {
      await T.js(`__sp.press("KeyV"); 1`);
      await until(() => T.js(`!!document.querySelector("${IM} .m-im-lyrics")?.classList.contains("is-playful")`), 3000, "adult: verspielter Stil an");
    }
    await until(() => T.js(`document.querySelectorAll("${lineSel}[class*='is-t-']").length > 0`), 6000, "adult: verspielter Stil gemalt");
    // Lücke ohne Wirkung: dieselbe Stelle mit kurz abgeschaltetem Modus
    const playGun = async () => {
      await T.js(`Spicetify.Player.pause(); Spicetify.Player.seek(${lines[1][0] - 600}); Spicetify.Player.play(); 1`);
      await until(() => T.js(`!!document.querySelector("${lineSel}.is-active .m-w")?.closest(".m-im-line")?.textContent.includes("glock")`), 4000, "adult: Zeile mit „glock“ aktiv");
    };
    const word = await (async () => {
      await playGun();
      return until(async () => { const x = await wordAdx(); return /gun:/.test(x) && x; }, 4000, "adult: Wort im verspielten Liedtext bewegt sich");
    })();
    ok(/gun:/.test(word), "adult: Bewegung „gun“ am Wort: " + word);
    if (SHOTS) (await wait(120), await T.shot(path.join(SHOTS, "adult-playful-gun.png")));
    // nach der Bewegung (0,7 s), solange die Klasse noch dran ist (1,6 s), anhalten und messen
    await wait(800);
    await T.js(`Spicetify.Player.pause(); 1`);
    const gapOn = await gapOf(), still = await wordAdx();
    ok(still, "adult: Klasse beim Messen noch dran");
    await T.js(`document.querySelectorAll("${IM} .m-w.is-adx").forEach((w) => w.classList.remove(...[...w.classList].filter((c) => c.startsWith("is-adx")))); 1`);
    await wait(300);
    const gapOff = await gapOf();
    ok(gapOn != null && gapOff != null && Math.abs(gapOn - gapOff) <= 1, `adult: Wortabstand vor „glock“ ${gapOn} px mit, ${gapOff} px ohne Wirkung`);
    console.log(`  adult: verspielt ${word}, Abstand vor dem Wort ${gapOn} / ${gapOff} px`);
  } finally {
    // aus (sofort, ohne Frage)
    await T.js(`document.querySelector(".mirage-adult-modal")?.remove(); document.querySelector(".mirage-settings")?.remove(); __menu.brightness(); 1`).catch(() => {});
    await wait(300);
    await T.js(`(() => { const c = document.querySelector('.mirage-settings input[data-key="adultMode"]'); if (c?.checked) c.click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); return 1; })()`).catch(() => {});
    await T.js(`delete window.__e2eAdultLyrics; localStorage.removeItem("mirage:adultOwn"); Spicetify.Player.play(); 1`).catch(() => {});
    T.win.setContentSize(1280, 800);
    await wait(300);
  }
  ok((await storedSettings()).adultMode === false, "adult: Ausschalten geht sofort");
  // aus: der Liedtext wird neu gebaut – die Maske steht wieder, die Nachtstimmung ist weg
  await until(async () => /f\*\*k/.test(await maskedLine()), 6000, "adult: aus, Maske wieder da");
  await until(async () => !(await T.js(`document.getElementById("mirage-immersive")?.dataset.adxMood || ""`)), 4000, "adult: aus, Nachtstimmung weg");
}
CASES.push(["adult-mode", adultMode]);

// Selbsttest des zweiten Versuchs: E2E_SELFTEST=1 E2E_ONLY=selftest-flaky,selftest-fail npm run test:games
// (erwartet: selftest-flaky „[flaky: passed on retry]“, selftest-fail FEHLER, Ende mit Code 1)
if (process.env.E2E_SELFTEST) {
  let n = 0;
  CASES.push(["selftest-flaky", async () => ok(n++ > 0, "selftest: wackelt beim ersten Mal")], ["selftest-fail", async () => ok(false, "selftest: schlägt jedes Mal fehl")]);
}

/* ---------------------------------------------------------------- Start */
let PAGE = "";
process.on("unhandledRejection", (e) => {
  console.log("Testlauf abgebrochen: " + (e?.stack || e));
  process.exit(2);
});
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const map = {};
  if (!PUBLIC) {
    brokers = [await startBroker(), await startBroker()];
    map["broker.hivemq.com"] = brokers[0].port;
    map["broker.emqx.io"] = brokers[1].port;
  }
  const theme = fs.readFileSync(process.env.E2E_THEME || path.join(ROOT, "Mirage", "theme.js"), "utf8"), css = fs.readFileSync(process.env.E2E_CSS || path.join(ROOT, "Mirage", "user.css"), "utf8");
  const fake = fs.readFileSync(path.join(__dirname, "fake-spotify.js"), "utf8");
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="Root__main-view" id="main-view" style="position:fixed;inset:0 0 90px 280px;overflow:auto"><div style="height:260px"></div><div role="grid"></div></div>
<footer><div data-testid="volume-bar"><button data-testid="volume-bar-toggle-mute-button"></button></div></footer>
<script>${fake}<\/script>
<script>if (!localStorage.getItem("e2e:ownSettings")) { localStorage.setItem("mirage:settings", ${JSON.stringify(JSON.stringify(SETTINGS))}); localStorage.setItem("mirage:welcomed", "1"); }<\/script>
<script>${theme.replace(/<\/script>/g, "<\\/script>")}<\/script></body></html>`;
  const srv = http.createServer((q, r) => {
    const u = q.url.split(/[?#]/)[0];
    // leere Seite derselben Herkunft (Fälle mit eigenem Speicher bereiten ihn dort vor)
    if (u === "/__blank") {
      r.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return r.end("<!doctype html><title>leer</title>");
    }
    if (u === "/__theme") {
      r.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return r.end(html);
    }
    if (u.startsWith("/__cover/")) {
      r.writeHead(200, { "content-type": "image/svg+xml", "access-control-allow-origin": "*", "cache-control": "max-age=600" });
      return r.end(coverSvg(u.slice(9)));
    }
    const f = path.join(LIVE, u === "/" ? "index.html" : u.slice(1));
    if (!f.startsWith(LIVE) || !fs.existsSync(f)) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : f.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
    r.end(fs.readFileSync(f));
  });
  await new Promise((go) => srv.listen(0, "127.0.0.1", go));
  const base = `http://localhost:${srv.address().port}/`;
  PAGE = base;

  const make = (name, w, h, part) => {
    const s = session.fromPartition(part);
    // nichts verlässt den Rechner (außer zu den echten Relays im Modus „public“)
    s.webRequest.onBeforeRequest((d, cb) => {
      const img = COVERS && /^https:\/\/i\.scdn\.co\/image\/(\w+)/.exec(d.url);
      if (img) return cb({ redirectURL: base + "__cover/" + img[1] });
      const allowed = /^(http|ws):\/\/(localhost|127\.0\.0\.1)|^data:|^blob:|^devtools:/.test(d.url) || (PUBLIC && /^wss:\/\/broker\.(hivemq\.com|emqx\.io)/.test(d.url));
      // was das große Bild laden wollte und nicht durfte (Bilder, Schriften …): Fälle prüfen daran die Ziel-Server
      if (!allowed && name === "Big" && BLOCKED.length < 4000) BLOCKED.push(d.url);
      cb({ cancel: !allowed });
    });
    // gespeicherte Bilder landen ohne Dialog im Ausgabeordner der Tests
    s.on("will-download", (_e, item) => item.setSavePath(path.join(OUT, item.getFilename())));
    const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: false, contextIsolation: false, partition: part, preload: path.join(__dirname, "ws-preload.js"), additionalArguments: PUBLIC ? [] : ["--mirage-brokers=" + JSON.stringify(map)] } });
    win.webContents.setFrameRate(name === "Big" ? 24 : 6);
    // E2E_LANG: die Handys in dieser Sprache (navigator.languages und Accept-Language), das große Bild bleibt, wie es ist
    if (PHONE_LANG && name !== "Big") {
      const dbg = win.webContents.debugger;
      dbg.attach("1.3");
      dbg.sendCommand("Network.setUserAgentOverride", { userAgent: win.webContents.getUserAgent(), acceptLanguage: PHONE_LANG }).catch((e) => console.log("E2E_LANG geht nicht: " + e.message));
      dbg.sendCommand("Emulation.setLocaleOverride", { locale: PHONE_LANG }).catch(() => {});
    }
    brake(win.webContents, name === "Big" ? THROTTLE_BIG : THROTTLE_PHONE, name);
    return new Win(name, win);
  };
  T = make("Big", 1280, 800, "e2e-theme");
  P = ["Alpha", "Beta", "Gamma"].map((n, i) => make(n, PHONE_W, PHONE_H, "e2e-p" + i));
  // großes Bild laden und in die Party-Ansicht gehen – beim Start und vor dem zweiten Versuch eines Falls, der nur auf
  // einer frischen Seite wiederholbar ist (FRESH_RETRY)
  const openParty = async () => {
    // (nach einem Absturz startet loadURL einen neuen Renderer)
    T.gone = "";
    await T.win.loadURL(base + "__theme");
    // statt fester Pausen: Theme geladen (Tastenkürzel greifen), Ebene offen, Party-Ansicht aktiv
    await until(() => T.js(`document.readyState === "complete" && typeof __sp === "object" && !!document.body`), 6000, "Theme geladen");
    await T.js(`__sp.press("KeyM", { ctrlKey: true, shiftKey: true }); 1`);
    await until(() => T.js(`!!document.querySelector('#mirage-immersive [data-mode="party"]') && document.getElementById("mirage-immersive").classList.contains("is-on")`), 4000, "Immersive geht auf");
    await T.click('#mirage-immersive [data-mode="party"]');
    await until(() => T.js(`document.getElementById("mirage-immersive").dataset.mode === "party" && !!document.querySelector("#mirage-immersive .m-im-gamebtn")`), 6000, "Party-Ansicht steht");
    await wait(500);
  };
  await Promise.all(P.map((ph) => ph.win.loadURL(base)));
  await openParty();
  await measureSpeed();

  const report = [];
  let list = CASES.filter(([n]) => !ONLY.length || ONLY.includes(n));
  // E2E_PART=1…5: nur ein Teil der Fälle – CI lässt die Teile nebeneinander laufen (alle zusammen brauchten auf GitHub
  // weit über die 40 Minuten eines Jobs; gemessen hier: Teil 1 ~18 min, 2 ~14, 3 ~6, 4 ~9, 5 ~7, auf GitHub gut das
  // Anderthalbfache). 1: die Spiele (mit Warteraum), 2: Songwechsel bis Party-Lautstärke (mit „playful“), 3: Platz,
  // Tinte, Handschrift und Automatik, 4: Reihen und Beschnitt im Bild, 5: ganze Wörter
  const PART = Number(process.env.E2E_PART) || 0;
  if (PART) {
    const at = (n) => CASES.findIndex(([c]) => c === n), cuts = [0, at("shift-cover"), at("playful-room"), at("playful-rows"), at("lyric-words"), CASES.length];
    list = list.filter(([n]) => at(n) >= cuts[PART - 1] && at(n) < cuts[PART]);
    // (die Handys verbindet wie im ganzen Lauf zuerst das erste Spiel)
    if (PART > 1 && list.length) list = [CASES[0], ...list];
  }
  // Handys verbinden sich im ersten Spiel mit Warteraum
  const NO_LOBBY = new Set(["sing", "alarm", "wheel", "dwheel", "pause-screen", "mute-button", "key-badge", "guest-profile", "late-join", "host", "quiz-level", "quiz-source", "result-card", "reactions", "dj-talk"]);
  if (ONLY.length && list.every(([n]) => NO_LOBBY.has(n))) list = [CASES[0], ...list];
  const hard = setTimeout(() => {
    console.log("Gesamt-Zeitlimit erreicht");
    process.exit(2);
  }, 70 * 60e3 * Math.max(1, THROTTLE_BIG / 2));
  if (THROTTLE_BIG || THROTTLE_PHONE) console.log(`Gebremst: großes Bild ${THROTTLE_BIG || 1}×, Handys ${THROTTLE_PHONE || 1}× langsamer · Wartezeiten ×${SLOW}`);
  // ein Versuch eines Falls: "" = bestanden, sonst die Fehlermeldung (Bilder unter out/, danach aufgeräumt)
  // höchstens so lange je Versuch: ein hängender Fall darf nicht alle folgenden mitreißen
  const CASE_LIMIT = 8 * 60e3;
  const attempt = async (name, run, tag) => {
    let t;
    try {
      await Promise.race([
        run(),
        new Promise((_, no) => (t = setTimeout(() => no(new Error(`${name}: Fall hängt (über ${Math.round((CASE_LIMIT * SLOW) / 60e3)} min)`)), CASE_LIMIT * SLOW))),
        new Promise((_, no) => (T.onGone = (why) => no(new Error(`${name}: Renderer des großen Bilds abgestürzt (${why})`)))),
      ]).finally(() => (clearTimeout(t), (T.onGone = null)));
      const k = name in ICON ? name : "Fall";
      await afterGame(k);
      return "";
    } catch (e) {
      let error = e.message;
      const safe = name.replace(/\W/g, "_") + tag;
      await T.shot(path.join(OUT, safe + "-big.png"));
      await Promise.all(P.map((ph) => ph.shot(path.join(OUT, `${safe}-${ph.name}.png`))));
      const stateNow = await big.state().catch(() => ({}));
      const phonesNow = await Promise.all(P.map((p) => phoneState(p).catch(() => ({}))));
      error += `\n    groß: ${JSON.stringify({ st: stateNow.st, k: stateNow.k, text: stateNow.text })}\n    handy: ${JSON.stringify(phonesNow[0]).slice(0, 300)}`;
      await cleanup();
      return error;
    }
  };
  // aufräumen, damit der nächste Fall (oder der zweite Versuch) sauber beginnt
  const cleanup = async () => {
    await T.js(`document.querySelector(".m-g-x")?.click(); if (!document.querySelector(".m-im-side").hidden) document.querySelector(".m-im-side-x").click(); document.querySelectorAll(".mirage-settings").forEach((x) => x.remove()); document.querySelector('#mirage-immersive [data-mode="party"]').click(); __sp.resetArtists(); __sp.reset(); __sp.log.notes.length = 0; 1`).catch(() => {});
    // offene Fenster auf den Handys (Spielleitung, Profil, Fernbedienung) schließen: sie verdecken sonst im nächsten Fall die Knöpfe
    await Promise.all(P.map((ph) => ph.js(`document.querySelectorAll(".prof:not([hidden]), #rc:not([hidden])").forEach((x) => (x.hidden = true)); if (document.body.classList.contains("wish")) document.getElementById("wClose").click(); 1`).catch(() => {})));
    // statt fester 1,5 s: bis das Spiel zu ist, die Seitenleiste zu, die Party-Ansicht steht und die Handys kein Spiel zeigen
    await until(async () => {
      const s = await big.state().catch(() => null);
      const side = await T.js(`document.querySelector(".m-im-side").hidden && document.getElementById("mirage-immersive").dataset.mode === "party"`).catch(() => false);
      const ph = await Promise.all(P.map((p) => phoneState(p).then((x) => x.hidden, () => true)));
      return s && !s.open && !s.lock && side && ph.every(Boolean);
    }, 6000, "aufräumen").catch(() => {});
    await wait(300);
    [T, ...P].forEach((w) => (w.errors.length = 0));
  };
  const flaky = [];
  const FRESH_RETRY = new Set(["playful", "playful-room"]);
  for (const [name, run] of list) {
    const t0 = Date.now();
    let error = await attempt(name, run, "");
    let first = "";
    // ein zweiter Versuch: ein Fehler, der dann nicht wieder auftritt, war Wackeln (Zeit, Rechnerlast) – er wird
    // gemeldet („flaky: passed on retry“), lässt den Lauf aber bestehen. Schlägt auch der zweite Versuch fehl, zählt
    // der Fall als Fehler.
    if (error && RETRY) {
      first = error;
      console.log(`  ${name}: erster Versuch fehlgeschlagen, zweiter Versuch …\n    ${first.split("\n")[0]}`);
      // Fälle, die einmal pro Seite etwas laden (playful: Schriften), nur auf frisch geladenem großen Bild wiederholen;
      // die Handys verbinden sich dann im nächsten Spiel mit Warteraum neu
      if (FRESH_RETRY.has(name) || T.gone) {
        await openParty().catch((e) => console.log("    neu laden: " + e.message));
        hash = "";
      }
      error = await attempt(name, run, "-try2");
      if (!error) flaky.push(name);
    }
    // abgestürzt (auch im zweiten Versuch): der nächste Fall beginnt auf einer frisch geladenen Seite
    if (T.gone) {
      await openParty().catch((e) => console.log("    neu laden: " + e.message));
      hash = "";
    }
    const ms = Date.now() - t0;
    report.push({ game: name, ok: !error, ms, error, flaky: !!first && !error, first: first || undefined });
    const tagged = first && !error ? "  [flaky: passed on retry]" : "";
    console.log(`${error ? "FEHLER" : "ok    "} ${name.padEnd(14)} ${(ms / 1000).toFixed(1).padStart(6)} s${tagged}${error ? "\n    " + error : ""}`);
    if (tagged && process.env.GITHUB_ACTIONS) console.log(`::warning title=flaky e2e case ${name}::passed on retry; first attempt: ${first.split("\n")[0].replace(/[\r\n%]/g, " ")}`);
  }
  clearTimeout(hard);
  const bad = report.filter((x) => !x.ok).length;
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ slow: SLOW, report, brokers: brokers.map((b) => b.stats) }, null, 1));
  console.log(`\n${report.length - bad} von ${report.length} bestanden` + (flaky.length ? ` · flaky (passed on retry): ${flaky.join(", ")}` : "") + ` · Zeitlimits × ${SLOW}` + (brokers.length ? ` · Relay: ${JSON.stringify(brokers.map((b) => b.stats))}` : ""));
  srv.close();
  brokers.forEach((b) => b.close());
  app.exit(bad ? 1 : 0);
});
