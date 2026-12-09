// Handy-Seite mit einer gespielten Party: der Test schickt verschlüsselte Lichtzustände wie das Theme (gleicher
// Schlüssel aus dem Link) über den lokalen Relay und liest, was die Seite daraus macht. Kein Ton, kein Netz.
const crypto = require("crypto");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// statt fest zu warten: bis die Bedingung gilt (höchstens ms), dann den letzten Wert zurück – die Prüfung danach bleibt
// dieselbe. Ein langsamer Rechner (GitHub, WebKit ohne GPU) braucht für dasselbe nur länger.
async function settle(fn, ok, ms) {
  let v;
  for (const t0 = Date.now(); ; await sleep(100)) {
    v = await fn();
    if (ok(v) || Date.now() - t0 > ms) return v;
  }
}

// wie seal() im Theme: 12 Byte IV, dann AES-GCM-Text samt Prüfsumme
function sealWith(key) {
  return (obj) => {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-128-gcm", key, iv);
    const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]);
    return Buffer.concat([iv, ct]);
  };
}
function openWith(key) {
  return (buf) => {
    try {
      const d = crypto.createDecipheriv("aes-128-gcm", key, buf.subarray(0, 12));
      d.setAuthTag(buf.subarray(buf.length - 16));
      return JSON.parse(Buffer.concat([d.update(buf.subarray(12, buf.length - 16)), d.final()]).toString());
    } catch {
      return null;
    }
  };
}

// ein Lichtzustand wie aus live.feed (nur die Felder, die die Seite braucht)
const state = (o = {}) => ({ v: 1, on: 1, s: Date.now(), bpm: 120, bi: 0, ph: 0, e: 0.5, k: 0, d: 0, b: 0, pal: [[200, 40, 90], [40, 90, 200], [90, 200, 40]], t: "Song", a: "Artist", img: "", ly: "", lyn: "", g: null, w: null, poll: null, nx: "", fx: null, ...o });

// Bilder der Seite mitzählen; auf Wunsch (steady) treibt ein Zeitgeber statt der Engine den Bildtakt
const FRAMES = `(() => {
  const R = window.requestAnimationFrame.bind(window);
  window.__bild = { n: 0, uhr: false };
  window.requestAnimationFrame = (cb) => (__bild.uhr ? setTimeout(() => cb(performance.now()), 16) : R((t) => { __bild.n++; if (!__bild.uhr) cb(t); }));
})();`;
// Unter 8 Bildern/s fällt ein Schlag zwischen zwei Bilder (der Klick plant 120 ms voraus, ein Drop hält ~250 ms).
// WebKit unter Linux auf GitHub (ohne GPU) malt diese Seite vermutlich nur ~1 Bild/s: genau diese Fehlerbilder
// entstehen lokal mit PHONES_SLOWFRAME=1000. Unter Windows malt WebKit ~12/s, ein iPhone 60/s.
const MIN_FPS = 8;

async function party(browser, env, { url, device, lang, channel, key, initScript }) {
  const topic = "mirage-live/" + channel;
  const page = await browser.open({ url, width: device.width, height: device.height, dpr: device.dpr, ua: device.ua, lang, initScript: initScript + "\n" + FRAMES });
  const seal = sealWith(key);
  const send = (o) => env.broker.publish(topic, seal(state(o)));
  // senden wie das Theme (8× je Sekunde), bis die Seite leuchtet
  for (let i = 0; i < 60; i++) {
    send({});
    if (await page.eval(`document.body.classList.contains("on")`).catch(() => false)) break;
    await sleep(125);
  }
  // eine Weile mit diesem Zustand weitersenden
  const hold = async (o, ms) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
      send(o);
      await sleep(125);
    }
  };
  // Taktlogik prüfen, nicht die Malgeschwindigkeit der Engine: malt sie zu langsam, übernimmt ein Zeitgeber den
  // Bildtakt und das Canvas wird winzig – frame() rechnet Blitz, Ringe, Welle und Klick genauso wie sonst
  const steady = async () => {
    const n0 = await page.eval("__bild.n"), t0 = Date.now();
    await hold({}, 1000);
    const fps = ((await page.eval("__bild.n")) - n0) / ((Date.now() - t0) / 1000);
    if (fps >= MIN_FPS) return "";
    await page.eval(`(() => { __bild.uhr = true; W = H = cv.width = cv.height = 1; frame(performance.now()); return 1; })()`);
    return ` (Engine malt nur ${fps.toFixed(1)} Bilder/s – Bildtakt per Zeitgeber)`;
  };
  return { page, send, hold, steady, topic, open: openWith(key) };
}

// Blitz, Schockring und lange Vibration beim Drop mitzählen (haptic ist eine globale Funktion der Seite)
const WATCH = `(() => {
  window.__w = { flash: 0, white: 0, long: 0 };
  const h0 = haptic;
  haptic = (parts) => { if (parts.some(([, ms]) => ms >= 200)) __w.long++; return h0(parts); };
  setInterval(() => {
    __w.flash = Math.max(__w.flash, show.flash);
    if (show.rings.some((g) => g.c[0] === 255 && g.c[1] === 255 && g.c[2] === 255)) __w.white++;
  }, 20);
  return 1;
})()`;

async function noFlashCheck(browser, env, o, check) {
  const p = await party(browser, env, o);
  const problems = [];
  let note = "";
  try {
    if (!(await p.page.eval(`document.body.classList.contains("on")`))) problems.push("Seite leuchtet nicht (keine Party angekommen)");
    note = await p.steady();
    await p.page.eval(WATCH);
    // Wortbilder werden erst mit der Party nachgeladen
    for (let i = 0; i < 40 && !(await p.page.eval("!!wfx")); i++) await sleep(100);
    if (!(await p.page.eval("!!wfx"))) problems.push("fx.js wurde mit der Party nicht nachgeladen");
    // „Keine Blitze“ am PC: Drop kommt an (gedeckelt wie vom Theme, und ungedeckelt), aber nichts blitzt
    await p.hold({ d: 0, nf: 1 }, 400);
    await p.hold({ d: 1, nf: 1 }, 600);
    let w = await p.page.eval("__w");
    if (w.flash > 0.01 || w.white || w.long) problems.push(`nf=1: trotzdem Blitz ${w.flash.toFixed(2)}, weißer Ring ${w.white}, lange Vibration ${w.long}`);
    // älteres Theme ohne „nf“: wie bisher Blitz, Ring und Vibration
    await p.hold({ d: 0 }, 400);
    await p.hold({ d: 1 }, 400);
    w = await p.page.eval("__w");
    if (w.flash < 0.5 || !w.white || !w.long) problems.push(`ohne nf: Drop fehlt (Blitz ${w.flash.toFixed(2)}, weißer Ring ${w.white}, lange Vibration ${w.long})${note}`);
    if (p.page.errors.length) problems.push(...p.page.errors.map((e) => "Fehler in der Konsole: " + e));
  } finally {
    await p.page.close();
  }
  check(`${o.device.name} · „Keine Blitze“ (nf): kein Blitz, kein Schockring, keine Drop-Vibration`, problems);
}

// Takt-Klick fürs iPhone: geprüft wird nur der Zeitplan, nie der Ton – clickAt wird durch einen Zähler ersetzt
// und es entsteht kein AudioContext
async function tickCheck(browser, env, o, check) {
  const problems = [];
  // ohne Vibration (wie Safari auf dem iPhone): der Knopf ist da, aber aus
  const ios = await party(browser, env, { ...o, initScript: o.initScript + "\ndelete Navigator.prototype.vibrate;" });
  try {
    const b = await ios.page.eval(`({ ac: !!(window.AudioContext || window.webkitAudioContext), tick: !document.getElementById("bTick").hidden, vib: !document.getElementById("bVib").hidden, on: tickOn, pressed: document.getElementById("bTick").getAttribute("aria-pressed"), label: document.querySelector("#bTick span").textContent })`);
    // ohne Web Audio (Playwrights WebKit unter Windows; das iPhone hat es) bleibt der Klick-Knopf zu Recht weg
    if (b.ac ? !b.tick || b.vib : b.tick || b.vib) problems.push(`ohne Vibration: Klick-Knopf ${b.tick ? "da" : "fehlt"}, Vibrationsknopf ${b.vib ? "da" : "weg"}, Web Audio ${b.ac ? "da" : "fehlt"}`);
    if (b.on || b.pressed !== "false") problems.push("der Klick ist von selbst an");
    if (!b.label) problems.push("Klick-Knopf ohne Text");
    const note = await ios.steady();
    await ios.page.eval(`(() => { window.__t = []; clickAt = (beat, inSec) => __t.push([beat, performance.now() / 1000 + inSec]); tickOn = true; return 1; })()`);
    // wie das Theme: Schlagnummer und Phase laufen mit der Zeit weiter
    for (const t0 = Date.now(); Date.now() - t0 < 2600; await sleep(125)) {
      const bp = ((Date.now() - t0) / 1000) * 2;
      ios.send({ bpm: 120, bi: Math.floor(bp), ph: +(bp % 1).toFixed(3) });
    }
    const t = await ios.page.eval("__t");
    const beats = t.map((x) => x[0]), gaps = t.slice(1).map((x, i) => x[1] - t[i][1]);
    if (t.length < 4) problems.push(`nur ${t.length} Klicks in 2,6 s bei 120 BPM${note}`);
    if (beats.some((x, i) => i && x !== beats[i - 1] + 1)) problems.push("Schläge doppelt oder ausgelassen: " + beats.join(","));
    if (gaps.some((g) => Math.abs(g - 0.5) > 0.04)) problems.push("Abstand weicht vom Takt ab: " + gaps.map((g) => g.toFixed(3)).join(", "));
    const plan = await ios.page.eval(`[tickPlan(3.95, 120), tickPlan(3.5, 120), tickPlan(7.99, 60)]`);
    if (plan[0]?.beat !== 4 || Math.abs(plan[0].inSec - 0.025) > 1e-6 || plan[1] !== null || plan[2]?.beat !== 8) problems.push("tickPlan rechnet falsch: " + JSON.stringify(plan));
    if (ios.page.errors.length) problems.push(...ios.page.errors.map((e) => "Fehler in der Konsole: " + e));
  } finally {
    await ios.page.close();
  }
  // mit Vibration (Android) bleibt der Knopf weg. WebKit kennt navigator.vibrate nie – dort wird Android nachgebildet
  const and = await party(browser, env, { ...o, initScript: o.initScript + `\nif (!("vibrate" in Navigator.prototype)) Navigator.prototype.vibrate = () => true;` });
  try {
    if (!(await and.page.eval(`document.getElementById("bTick").hidden`))) problems.push("mit Vibration steht trotzdem der Klick-Knopf da");
  } finally {
    await and.page.close();
  }
  check(`${o.device.name} · Takt-Klick: aus bis zum Antippen, ein Klick je Schlag im Takt (lautlos geprüft)`, problems);
}

// Schläge wie das Theme senden: Schlagnummer und Phase laufen mit der Zeit weiter
async function beats(p, ms, extra = {}, bpm = 120) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(125)) {
    const bp = ((Date.now() - t0) / 1000) * (bpm / 60);
    p.send({ bpm, bi: Math.floor(bp), ph: +(bp % 1).toFixed(3), ...extra });
  }
}
// Lichtwelle: das Handy leuchtet nur auf seinen Schlägen hell (Platz 3 von 4, Farbgruppe 2 von 3), sonst glimmt es
async function waveCheck(browser, env, o, check) {
  const problems = [];
  const SAMPLE = `(() => { window.__s = []; setInterval(() => show.beat >= 0 && __s.push([show.beat, show.wk]), 20); return 1; })()`;
  // Median der Helligkeit je Schlagart: dran / nicht dran
  const split = (s, mine) => {
    const med = (a) => (a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
    return [med(s.filter(([b]) => mine(b)).map((x) => x[1])), med(s.filter(([b]) => !mine(b)).map((x) => x[1]))];
  };
  for (const [label, init, extra, mine] of [
    ["der Reihe nach, Platz 3 von 4", `localStorage.setItem("mlSlot", "2");`, { wv: 1, wn: 4 }, (b) => b % 4 === 2],
    ["Farbgruppen, Farbe 5 (Gruppe 2)", `localStorage.setItem("mlCol", "4");`, { wv: 2, wn: 8 }, (b) => b % 3 === 1],
  ]) {
    const p = await party(browser, env, { ...o, initScript: o.initScript + "\n" + init });
    try {
      const note = await p.steady();
      await p.page.eval(SAMPLE);
      await beats(p, 4200, extra);
      const [on, off] = split(await p.page.eval("__s"), mine);
      // feste Grenzen, oder bei langsam zeichnenden Engines (WebKit unter Windows, ~10 Bilder/s) ein klarer Abstand
      const clear = (on > 0.45 && off < 0.3) || (on > off + 0.12 && on > off * 1.4);
      if (!clear) problems.push(`${label}: dran ${on?.toFixed(2)}, nicht dran ${off?.toFixed(2)} (erwartet hell / gedämpft)${note}`);
      if (p.page.errors.length) problems.push(...p.page.errors.map((e) => "Fehler in der Konsole: " + e));
    } finally {
      await p.page.close();
    }
  }
  // ohne Welle (älteres Theme): alle zugleich, nichts gedämpft
  const p = await party(browser, env, o);
  try {
    await p.page.eval(SAMPLE);
    await beats(p, 1500);
    const s = await p.page.eval("__s");
    if (s.some((x) => x[1] < 0.95)) problems.push("ohne Welle ist das Licht gedämpft");
  } finally {
    await p.page.close();
  }
  check(`${o.device.name} · Lichtwelle: der Reihe nach und in Farbgruppen, ohne Welle wie bisher`, problems);
}

// Akku sparen: halbe Bildrate, Canvas in einfacher Auflösung – auf Wunsch und von selbst bei schwachem Akku;
// der Equalizer wird nur skaliert (kein Layout je Bild)
async function ecoCheck(browser, env, o, check) {
  const problems = [];
  const COUNT = `(() => { window.__d = 0; let l = lastDraw; setInterval(() => { if (lastDraw !== l) { __d++; l = lastDraw; } }, 4); return 1; })()`;
  const run = async (label, init) => {
    const p = await party(browser, env, { ...o, initScript: o.initScript + "\n" + init });
    try {
      await p.page.eval(COUNT);
      const t0 = Date.now();
      await beats(p, 2000);
      const r = await p.page.eval(`({ d: __d, w: document.getElementById("c").width, iw: innerWidth, dpr: devicePixelRatio, eq: document.querySelector(".eq i").style.transform, h: document.querySelector(".eq i").style.height, saving, gpu: !!navigator.userAgentData })`);
      r.fps = r.d / ((Date.now() - t0) / 1000);
      if (p.page.errors.length) problems.push(...p.page.errors.map((e) => label + ": Fehler in der Konsole: " + e));
      return r;
    } finally {
      await p.page.close();
    }
  };
  const normal = await run("normal", "");
  if (normal.saving || normal.w !== Math.round(normal.iw * Math.min(2, normal.dpr))) problems.push(`normal: Canvas ${normal.w} px bei ${normal.iw} px Breite, sparen=${normal.saving}`);
  if (!/^scaleY\(/.test(normal.eq) || normal.h) problems.push(`Equalizer: transform „${normal.eq}“, height „${normal.h}“`);
  const asked = await run("auf Wunsch", `localStorage.setItem("mlEco", "1");`);
  const low = await run("schwacher Akku", `navigator.getBattery = () => Promise.resolve({ level: 0.12, charging: false, addEventListener() {} });`);
  for (const [label, r] of [["auf Wunsch", asked], ["schwacher Akku", low]]) {
    if (!r.saving || r.w !== r.iw) problems.push(`${label}: Canvas ${r.w} px statt ${r.iw} px, sparen=${r.saving}`);
    if (r.fps > 34) problems.push(`${label}: ${r.fps.toFixed(0)} Bilder/s gemalt (höchstens ~30)`);
  }
  // die volle Bildrate nur dort verlangen, wo eine Grafikkarte zeichnet: WebKit unter Windows rechnet hier in Software
  // Normal muss deutlich mehr Bilder malen als Sparen – das gilt auf jedem Rechner. Die feste Grenze von 40/s nur
  // lokal mit Grafikkarte: auf GitHub zeichnet Chrome ohne GPU höchstens etwa 30/s
  const saverFps = Math.max(asked.fps, low.fps);
  if (normal.fps < MIN_FPS) console.log(`      Hinweis: diese Engine malt nur ${normal.fps.toFixed(1)} Bilder/s – der Vergleich der Bildraten entfällt`);
  // nur vergleichen, wo Normal klar über den ~30/s des Sparens malen kann (GitHub-Rechner schaffen teils nur ~35/s)
  if (normal.fps >= 45 && normal.fps < saverFps * 1.4) problems.push(`normal ${normal.fps.toFixed(0)} Bilder/s, Sparen ${saverFps.toFixed(0)}: kaum Unterschied`);
  if (normal.fps < 40 && normal.gpu && !process.env.CI) problems.push(`normal nur ${normal.fps.toFixed(0)} Bilder/s gemalt`);
  check(`${o.device.name} · Akku sparen: ~30 Bilder/s und einfache Auflösung (gewählt oder bei schwachem Akku), Equalizer ohne Layout`, problems);
}

// Ein Testfoto wie vom Handy: 1200×900 mit Rauschen (großes JPEG, die Qualität muss sinken), dazu ein
// EXIF-Block „um 90° drehen“ und ein Kommentar mit Fantasie-Ortsdaten – beides muss beim Senden verschwinden.
// Liegt danach als window.__photo (File) bereit. tests/e2e/run.js baut es genauso.
const MAKE_PHOTO = (w = 1200, h = 900) => `(async () => {
  const c = document.createElement("canvas");
  c.width = ${w};
  c.height = ${h};
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, ${w}, ${h});
  g.addColorStop(0, "#ff5a6e");
  g.addColorStop(1, "#2fd0c8");
  x.fillStyle = g;
  x.fillRect(0, 0, ${w}, ${h});
  const im = x.getImageData(0, 0, ${w}, ${Math.round(h / 2)});
  for (let i = 0; i < im.data.length; i += 4) {
    const v = Math.random() * 255;
    im.data[i] = v;
    im.data[i + 1] = 255 - v;
    im.data[i + 2] = v / 2;
  }
  x.putImageData(im, 0, 0);
  x.fillStyle = "#fff";
  x.fillRect(${Math.round(w / 12)}, ${Math.round(h * 0.56)}, ${Math.round(w / 4)}, ${Math.round(h / 3)});
  const jpg = new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.95))).arrayBuffer());
  const seg = (m, body) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
  const exif = seg(0xe1, [...new TextEncoder().encode("Exif"), 0, 0, ...tiff]), com = seg(0xfe, [...new TextEncoder().encode("GPS-SECRET 48.137N 11.575E")]);
  window.__photo = new File([new Uint8Array([0xff, 0xd8, ...exif, ...com]), jpg.subarray(2)], "party.jpg", { type: "image/jpeg" });
  return window.__photo.size;
})()`;

// Foto-Wand: der Knopf nur mit „pw: 1“ (ältere Themes senden nichts), das Foto wird gedreht, verkleinert und
// ohne Metadaten in Stücken unter 32 KB gesendet, die Antwort des Themes erscheint im Fenster
async function photoCheck(browser, env, o, check) {
  const p = await party(browser, env, o);
  const problems = [];
  const btn = () => p.page.eval(`({ btn: !document.getElementById("bPhoto").hidden, dlg: !document.getElementById("pho").hidden })`);
  try {
    if ((await btn()).btn) problems.push("ohne „pw“ (älteres Theme) ist der Foto-Knopf da");
    await p.hold({ pw: 0 }, 400);
    if ((await btn()).btn) problems.push("mit pw: 0 ist der Foto-Knopf da");
    await p.hold({ pw: 1 }, 400);
    if (!(await btn()).btn) problems.push("mit pw: 1 fehlt der Foto-Knopf");
    await p.page.eval(`document.getElementById("bPhoto").click(); 1`);
    const dlg = await p.page.eval(`({ open: !document.getElementById("pho").hidden, hint: document.getElementById("phHint").textContent, cam: document.getElementById("phCam").getAttribute("capture"), acc: [...document.querySelectorAll("#pho input[type=file]")].map((i) => i.accept).join() })`);
    if (!dlg.open) problems.push("das Foto-Fenster geht nicht auf");
    if (!/erst nach der Freigabe/.test(dlg.hint) || !/nicht gespeichert/.test(dlg.hint)) problems.push("Datenschutz-Hinweis fehlt: " + dlg.hint);
    if (dlg.cam !== "environment" || dlg.acc !== "image/*,image/*") problems.push(`Dateiauswahl: capture=${dlg.cam}, accept=${dlg.acc}`);
    // Vorbereiten: gedreht nach EXIF, höchstens 640 px, unter 60 KB, keine Metadaten
    const size = await p.page.eval(MAKE_PHOTO());
    const r = await p.page.eval(`(async () => {
      const b = await photoPrep(window.__photo);
      if (!b) return null;
      window.__bytes = b;
      const s = new TextDecoder("latin1").decode(b), url = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })), im = new Image();
      im.src = url;
      await im.decode();
      URL.revokeObjectURL(url);
      return { n: b.length, soi: b[0] === 0xff && b[1] === 0xd8, exif: s.includes("Exif"), secret: s.includes("GPS-SECRET"), w: im.naturalWidth, h: im.naturalHeight };
    })()`);
    if (!r) problems.push(`photoPrep lieferte nichts (Testfoto ${size} Bytes)`);
    else {
      if (!(size > 100000)) problems.push(`das Testfoto ist zu klein für die Prüfung: ${size} Bytes`);
      if (r.n > 60000 || !r.soi) problems.push(`Ergebnis ${r.n} Bytes, JPEG ${r.soi}`);
      if (r.exif || r.secret) problems.push("Metadaten sind noch drin");
      if (r.w !== 480 || r.h !== 640) problems.push(`nicht nach EXIF gedreht oder falsch verkleinert: ${r.w}×${r.h} statt 480×640`);
    }
    // Senden: Stücke mit Kennung, Nummer, Anzahl und Prüfsumme – abgefangen statt über den Relay
    await p.page.eval(`(() => { window.__sent = []; sendSure = (o) => (__sent.push(o), true); return 1; })()`);
    await p.page.eval(`photoPush(window.__bytes).then(() => 1)`);
    // die Stücke gehen im Abstand von 0,3 s hinaus: warten, bis das letzte gemeldet ist
    await settle(() => p.page.eval(`document.getElementById("phMsg").textContent`), (m) => /100 %/.test(m), 8000);
    const sent = await p.page.eval(`(async () => {
      const l = __sent.filter((m) => m.k === "photo"), d = l.map((m) => m.d).join("");
      const b = Uint8Array.from(atob(d), (c) => c.charCodeAt(0));
      const h = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", b)))).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
      const wire = l.map((m) => JSON.stringify({ v: 1, id: myId, s: Date.now(), ...m }).length + 28);
      return { n: l.length, count: l[0]?.n, idx: l.map((m) => m.i).join(), same: l.every((m) => m.p === l[0].p && m.h === l[0].h), p: l[0]?.p, ok: b.length === __bytes.length && b.every((v, i) => v === __bytes[i]), hash: h === l[0]?.h, max: Math.max(...wire), bar: document.getElementById("phMsg").textContent };
    })()`);
    if (!sent.n || sent.n !== sent.count || sent.idx !== [...Array(sent.count).keys()].join() || !sent.same) problems.push("Stücke unvollständig: " + JSON.stringify(sent));
    if (!sent.ok || !sent.hash) problems.push("zusammengesetzt nicht dieselben Bytes oder falsche Prüfsumme");
    if (sent.max > 31 * 1024) problems.push(`eine Nachricht hat ${sent.max} Bytes (Grenze 32 KB)`);
    if (!/100 %/.test(sent.bar)) problems.push("kein Fortschritt: " + sent.bar);
    // Antwort des Themes an dieses Handy: wartet auf Freigabe, dann freigegeben
    const me = await p.page.eval("myId");
    const ack = (st) => env.broker.publish(`${p.topic}/r/${me}`, sealWith(o.key)({ v: 1, s: Date.now(), r: -1, res: [], pho: { p: sent.p, st } }));
    const phMsg = () => p.page.eval(`document.getElementById("phMsg").textContent`);
    ack("wait");
    let msg = await settle(phMsg, (m) => m === "Gesendet – wartet auf Freigabe.", 3000);
    if (msg !== "Gesendet – wartet auf Freigabe.") problems.push("nach dem Senden: " + msg);
    ack("ok");
    msg = await settle(phMsg, (m) => /^Freigegeben/.test(m), 3000);
    if (!/^Freigegeben/.test(msg)) problems.push("nach der Freigabe: " + msg);
    // gleich noch eins: das Handy bremst selbst (30 s)
    await p.page.eval(`photoGo(window.__photo).then(() => 1)`);
    msg = await p.page.eval(`document.getElementById("phMsg").textContent`);
    if (!/30 Sekunden/.test(msg)) problems.push("zweites Foto sofort: " + msg);
    // Foto-Wand wieder aus: Knopf weg, Fenster zu
    await p.hold({ pw: 0 }, 400);
    const off = await btn();
    if (off.btn || off.dlg) problems.push(`aus: Knopf ${off.btn ? "noch da" : "weg"}, Fenster ${off.dlg ? "offen" : "zu"}`);
    if (p.page.errors.length) problems.push(...p.page.errors.map((e) => "Fehler in der Konsole: " + e));
  } finally {
    await p.page.close();
  }
  check(`${o.device.name} · Foto-Wand: Knopf nur mit Freigabe am PC, Foto gedreht, klein, ohne Metadaten, in Stücken`, problems);
}

// Schlüsselpaar wie im Theme (ECDSA P-256): der öffentliche Teil gepackt für den Link (33 Bytes), dazu ein
// Unterschreiber – „Thema, Zeilenumbruch, JSON-Text“, die Unterschrift als erstes Feld „sg“ im selben Text
function hostKeys() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = publicKey.export({ format: "jwk" }), y = Buffer.from(jwk.y, "base64url");
  const pub = Buffer.concat([Buffer.from([2 + (y[31] & 1)]), Buffer.from(jwk.x, "base64url")]).toString("base64url");
  const sign = (topic, obj) => {
    const body = JSON.stringify(obj);
    const sig = crypto.sign("sha256", Buffer.from(topic + "\n" + body), { key: privateKey, dsaEncoding: "ieee-p1363" });
    return `{"sg":"${sig.toString("base64url")}",${body.slice(1)}`;
  };
  return { pub, sign };
}
// fertigen Text (unterschrieben oder nicht) mit dem Kanalschlüssel verschlüsseln, wie es jeder Gast könnte
function sealText(key, text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-128-gcm", key, iv);
  return Buffer.concat([iv, c.update(text), c.final(), c.getAuthTag()]);
}

// Unterschrift des PCs: steht „p“ im Link, zählt nur, was der PC unterschrieben hat. Jeder Gast kennt den
// Kanalschlüssel und kann auf dem Relay senden – ein so gefälschtes „Party beendet“ darf nichts bewirken.
// Ohne „p“ (Party eines älteren Themes) bleibt alles wie bisher.
async function signCheck(browser, env, o, check) {
  const problems = [];
  const topic = "mirage-live/" + o.channel;
  const host = hostKeys(), stranger = hostKeys();
  const pub = (t, text) => env.broker.publish(t, sealText(o.key, text));
  const look = (page) => page.eval(`({ on: document.body.classList.contains("on"), ended, title: document.getElementById("title").textContent, head: document.getElementById("sTitle").textContent, over: T.over[0], bad: T.bad[0], wmsg: document.getElementById("wMsg").textContent, last: (() => { try { return JSON.parse(localStorage.getItem("mlLast") || "null")?.h || ""; } catch { return "?"; } })() })`);
  const page = await browser.open({ url: `${o.url}&p=${host.pub}`, width: o.device.width, height: o.device.height, dpr: o.device.dpr, ua: o.device.ua, lang: o.lang, initScript: o.initScript });
  try {
    // ohne Unterschrift (wie ein Gast mit dem Kanalschlüssel): die Seite bleibt dunkel
    for (let i = 0; i < 8; i++) {
      pub(topic, JSON.stringify(state({ t: "Gefälscht" })));
      await sleep(125);
    }
    let s = await look(page);
    if (s.on || s.title === "Gefälscht") problems.push("ein Lichtzustand ohne Unterschrift wurde angenommen");
    // mit der Unterschrift des PCs: die Party läuft
    const live = async (extra, ms = 1000) => {
      for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(125)) pub(topic, host.sign(topic, state({ t: "Echt", ...extra })));
    };
    for (let i = 0; i < 40 && !(await look(page)).on; i++) await live({}, 250);
    s = await look(page);
    if (!s.on || s.title !== "Echt") problems.push(`der unterschriebene Lichtzustand kam nicht an (an: ${s.on}, Titel „${s.title}“)`);
    if (s.last !== `#c=${o.channel}&k=${o.key.toString("base64url")}&p=${host.pub}`) problems.push("„Party von eben“ merkt sich den Schlüssel des PCs nicht: " + s.last);
    const me = await page.eval("myId");
    // gefälscht, jeweils mit Sendezeit „jetzt“: ohne Unterschrift, mit fremder Unterschrift, mit einer echten für ein
    // anderes Thema (Antwort an dieses Handy als Stand für alle und umgekehrt, Stand für alle eines anderen Kanals)
    const off = () => ({ v: 1, on: 0, s: Date.now() + 50 });
    const fakes = [
      ["ohne Unterschrift", topic, () => JSON.stringify(off())],
      ["Unterschrift eines fremden Schlüssels", topic, () => stranger.sign(topic, off())],
      ["Unterschrift für die Antwort an ein Handy", topic, () => host.sign(`${topic}/r/${me}`, off())],
      ["Unterschrift für alle, gesendet als Antwort", `${topic}/r/${me}`, () => host.sign(topic, off())],
      ["echte Antwort ohne „res“ auf dem Antwort-Thema", `${topic}/r/${me}`, () => host.sign(`${topic}/r/${me}`, off())],
      ["Unterschrift für einen anderen Kanal", topic, () => host.sign(topic + "x", off())],
      ["veränderter Inhalt", topic, () => host.sign(topic, { ...off(), on: 1 }).replace('"on":1', '"on":0')],
    ];
    for (const [label, t, make] of fakes) {
      pub(t, make());
      await sleep(350);
      s = await look(page);
      if (s.ended || !s.on || s.head === s.over) problems.push(`gefälschtes „Party beendet“ wirkt (${label})`);
      await live({}, 250);
    }
    // gefälschte Antwort an dieses Handy („Wunsch abgelehnt“) ohne Unterschrift: nichts erscheint; die echte schon
    pub(`${topic}/r/${me}`, JSON.stringify({ v: 1, s: Date.now(), res: [], r: -1, wr: "block" }));
    await sleep(350);
    if ((await look(page)).wmsg) problems.push("eine Antwort ohne Unterschrift wurde angenommen");
    pub(`${topic}/r/${me}`, host.sign(`${topic}/r/${me}`, { v: 1, s: Date.now(), res: [], r: -1, wr: "block" }));
    await sleep(350);
    if (!(await look(page)).wmsg) problems.push("die unterschriebene Antwort des PCs kam nicht an");
    // ein mitgeschnittener, echter Stand von vorhin (hier: „Party beendet“ mit älterer Sendezeit) gilt nicht mehr
    const stale = host.sign(topic, { v: 1, on: 0, s: Date.now() - 8000 });
    await sleep(4300);
    pub(topic, stale);
    await sleep(350);
    s = await look(page);
    if (s.ended) problems.push("ein älterer, echter Stand ließ sich noch einmal einspielen");
    // das echte Ende vom PC gilt
    pub(topic, host.sign(topic, { v: 1, on: 0, s: Date.now() }));
    await sleep(400);
    s = await look(page);
    if (!s.ended || s.on || s.head !== s.over) problems.push(`das unterschriebene „Party beendet“ kam nicht an (Titel „${s.head}“)`);
    if (page.errors.length) problems.push(...page.errors.map((e) => "Fehler in der Konsole: " + e));
  } finally {
    await page.close();
  }
  // kaputtes „p“: „Link unvollständig“, und die Seite verbindet sich nicht (nie „ungeprüft weiter“)
  const subs0 = env.broker.stats.subs.length;
  const broken = await browser.open({ url: `${o.url}&p=AAAA`, width: o.device.width, height: o.device.height, dpr: o.device.dpr, ua: o.device.ua, lang: o.lang, initScript: o.initScript });
  try {
    let s = null;
    // solange die Seite noch lädt, wirft look() – dann weiter warten (null === null wäre sonst ein falscher Treffer)
    for (let i = 0; i < 80; i++) {
      s = (await look(broken).catch(() => null)) || s;
      if (s && s.head === s.bad) break;
      await sleep(100);
    }
    await sleep(400);
    if (!s || s.head !== s.bad) problems.push(`kaputtes „p“: Titel „${s?.head}“ statt „${s?.bad}“`);
    if (env.broker.stats.subs.length !== subs0) problems.push("kaputtes „p“: die Seite hat sich trotzdem verbunden");
  } finally {
    await broken.close();
  }
  // Link ohne „p“ (älteres Theme): dieselbe Nachricht ohne Unterschrift beendet die Party wie bisher
  const p = await party(browser, env, o);
  try {
    let s = await look(p.page);
    if (!s.on) problems.push("ohne „p“: Seite leuchtet nicht");
    if (s.last !== `#c=${o.channel}&k=${o.key.toString("base64url")}`) problems.push("ohne „p“: gemerkter Link " + s.last);
    // ein neues Theme unterschreibt immer: ohne „p“ im Link (weitergegebener, gekürzter Link) bleibt es lesbar
    pub(topic, host.sign(topic, state({ t: "Mit sg" })));
    await sleep(350);
    s = await look(p.page);
    if (!s.on || s.title !== "Mit sg") problems.push(`ohne „p“: unterschriebene Nachricht nicht gelesen (Titel „${s.title}“)`);
    pub(topic, JSON.stringify({ v: 1, on: 0, s: Date.now() }));
    await sleep(400);
    s = await look(p.page);
    if (!s.ended || s.on || s.head !== s.over) problems.push(`ohne „p“: „Party beendet“ ohne Unterschrift kam nicht an (Titel „${s.head}“)`);
    if (p.page.errors.length) problems.push(...p.page.errors.map((e) => "Fehler in der Konsole: " + e));
  } finally {
    await p.page.close();
  }
  check(`${o.device.name} · Unterschrift des PCs: mit „p“ im Link wirkt nichts Gefälschtes, ohne „p“ alles wie bisher`, problems);
}

module.exports = { party, state, sleep, noFlashCheck, tickCheck, waveCheck, ecoCheck, photoCheck, signCheck, MAKE_PHOTO };
