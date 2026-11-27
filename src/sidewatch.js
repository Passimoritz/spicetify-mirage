import { S, root, VERSION } from "./core.js";

/* ---------------------------------------------------------------- Wächter für die rechte Seitenleiste */
// Gemeldet: nach einer Weile im Immersiv-Modus zeigt Spotifys rechte Leiste (Freunde, „Höraktivität“) beim ersten
// Klick nur eine leere Glasplatte – ohne Kopf, ohne Liste. Nachstellen ließ es sich nicht, und Mirage fasst den
// Inhalt der Leiste nicht an. Darum dieser Wächter: wird die Leiste breit und steht nach 2,5 s nichts Sichtbares
// darin, hält er fest, wie sie in dem Moment aussieht (Aufbau, Maße, Stile, geladene Dateien, letzte Fehler),
// versucht EINE sanfte Abhilfe und merkt sich, ob sie half. Die letzten drei Aufnahmen stehen in der Diagnose
// (Einstellungen → „Diagnose kopieren“). Keine Texte aus der Leiste, nur Längen: Namen von Freunden bleiben draußen.
//
// Leistung: nichts läuft im Takt. Beobachtet werden die Kinder von .Root__top-container, die Breite der Hülle
// (ResizeObserver) und die Kinderlisten der obersten vier Ebenen der Leiste (ohne subtree) – Listen und Texte darin
// lösen nichts aus. Gemessen wird höchstens einmal je Wechsel, 2,5 s danach.

const KEY = "mirage:sidewatch";
const KEEP = 3, MAX_BYTES = 14000, WAIT_MS = 2500, MIN_W = 100, NODE_LIMIT = 3000;
const CONTENT = ".Root__right-sidebar-peekContent";

/* ---- reine Teile (tests/unit/sidewatch.test.js) */
const MEDIA = /^(img|svg|video|canvas|picture)$/i;
const opacityOf = (cs) => {
  const n = parseFloat(cs.opacity);
  return Number.isFinite(n) ? n : 1;
};
const ownText = (el) => {
  let n = 0;
  for (const c of el.childNodes || []) if (c.nodeType === 3) n += String(c.nodeValue || "").trim().length;
  return n;
};
const overlaps = (r, b) => !b || (r.right > b.left + 1 && r.left < b.right - 1 && r.bottom > b.top + 1 && r.top < b.bottom - 1);

// Steht in el etwas, das man sieht? Ein Element mit eigenem Text oder ein Bild, mit Fläche, nicht versteckt, nicht
// durchsichtig und innerhalb von bounds (ein hinausgeschobener Inhalt zählt nicht).
// env = { style(el), rect(el) } – im Theme getComputedStyle und getBoundingClientRect, im Test Attrappen.
function hasVisibleContent(el, env, bounds) {
  if (!el) return false;
  const stack = [el];
  let seen = 0;
  while (stack.length) {
    const n = stack.pop();
    // sehr großer Baum: lieber „da ist etwas“ annehmen als falschen Alarm schlagen
    if (++seen > NODE_LIMIT) return true;
    const cs = env.style(n);
    // display: none und Deckkraft 0 gelten für alles darunter
    if (cs.display === "none" || opacityOf(cs) < 0.02) continue;
    const r = env.rect(n);
    const flat = r.width < 1 || r.height < 1;
    // ohne Fläche und abgeschnitten: auch die Kinder sind nicht zu sehen
    if (flat && (cs.overflow || "visible") !== "visible") continue;
    // visibility wird vererbt, ein Kind kann sie aber wieder einschalten: darum je Element prüfen
    if (!flat && cs.visibility !== "hidden" && cs.visibility !== "collapse" && overlaps(r, bounds)) {
      if (MEDIA.test(n.tagName) || ownText(n) > 0) return true;
    }
    if (/^svg$/i.test(n.tagName)) continue;
    const kids = n.children || [];
    for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
  }
  return false;
}

// Umriss des Aufbaus: eine Zeile je Element (Einrückung = Tiefe) mit Maßen und allem, was vom Üblichen abweicht.
function outline(el, env, opt = {}) {
  const { depth = 8, kids = 6, max = 70 } = opt;
  const lines = [];
  (function walk(n, d) {
    if (lines.length >= max) return;
    const cs = env.style(n), r = env.rect(n);
    const cls = String(n.className?.baseVal ?? n.className ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3).map((c) => c.slice(0, 40));
    let s = `${" ".repeat(d)}${String(n.tagName || "?").toLowerCase()}${cls.length ? "." + cls.join(".") : ""} ${Math.round(r.width)}x${Math.round(r.height)}`;
    if (cs.display === "none" || cs.display === "contents") s += ` d:${cs.display}`;
    if (cs.visibility && cs.visibility !== "visible") s += ` v:${cs.visibility}`;
    if (opacityOf(cs) < 1) s += ` o:${opacityOf(cs)}`;
    if (cs.position === "absolute" || cs.position === "fixed") s += ` p:${cs.position[0]}`;
    if (cs.transform && cs.transform !== "none") s += ` tf:${String(cs.transform).replace(/\s+/g, "").slice(0, 44)}`;
    if (cs.animationName && cs.animationName !== "none") s += ` anim:${String(cs.animationName).slice(0, 30)}/${cs.animationPlayState || "?"}`;
    const t = ownText(n);
    if (t) s += ` text:${t}`;
    lines.push(s);
    if (cs.display === "none") return;
    const ch = [...(n.children || [])];
    if (d + 1 >= depth) {
      if (ch.length) lines.push(`${" ".repeat(d + 1)}… ${ch.length} below`);
      return;
    }
    for (const c of ch.slice(0, kids)) walk(c, d + 1);
    if (ch.length > kids) lines.push(`${" ".repeat(d + 1)}… +${ch.length - kids} more`);
  })(el, 0);
  return lines.slice(0, max + 2);
}

// Die letzten KEEP Aufnahmen, zusammen höchstens maxBytes: erst fliegen alte hinaus, dann wird der Umriss gekürzt.
function trimStore(list, maxBytes = MAX_BYTES) {
  let out = (Array.isArray(list) ? list : []).filter((s) => s && typeof s === "object").slice(-KEEP);
  while (out.length > 1 && JSON.stringify(out).length > maxBytes) out = out.slice(1);
  if (out.length && JSON.stringify(out).length > maxBytes) {
    const s = { ...out[0], outline: [...(out[0].outline || [])] };
    while (s.outline.length > 4 && JSON.stringify([s]).length > maxBytes) s.outline.pop();
    out = JSON.stringify([s]).length > maxBytes ? [] : [s];
  }
  return out;
}

const ago = (ms) => (ms == null ? "–" : `${Math.round(ms / 1000)} s`);
// Text für die Diagnose. full = false: nur eine Zeile (für die Adresse von „Problem melden“, die kurz bleiben muss).
function formatSnapshots(list, full = true) {
  const all = Array.isArray(list) ? list : [];
  if (!all.length) return "sidebar watch: nothing recorded";
  const last = all[all.length - 1];
  const head = `sidebar watch: ${all.length} empty sidebar${all.length > 1 ? "s" : ""} recorded, last ${last.at || "?"} (self-heal: ${last.heal?.step || "not finished"})`;
  if (!full) return head;
  const out = [head];
  for (const s of all) {
    const h = s.heal || {};
    out.push(
      `--- ${s.at} · Spotify ${s.spotify || "?"} · Mirage ${s.mirage || "?"} · sidebar ${s.size || "?"} · page ${s.page || "?"} · opened ${s.opens ?? "?"}x · up ${ago(s.up)}`,
      `html: ${s.html || ""}`,
      `immersive: ${s.im?.now ? "layer on" : "closed"}, open in the last 60 s: ${s.im?.recent ? "yes" : "no"}, last closed ${s.im?.closedAgo == null ? "not seen" : ago(s.im.closedAgo) + " ago"}, class left over: ${s.im?.leftover ? "yes" : "no"}`,
      `self-heal: ${h.step || "not finished"} (leftover class removed: ${h.leftover ? "yes" : "no"}, paused animations: ${h.paused ?? "?"} of ${h.anims ?? "?"}, content came later by itself: ${h.late == null ? "–" : h.late ? "yes" : "no"})`,
      `buddy css: ${(s.css || []).join(", ") || "none"}`,
      `buddy files: ${(s.res || []).join(", ") || "none requested"}`,
      `errors: ${(s.errors || []).join(" | ") || "none"}`,
      ...(s.outline || []),
    );
  }
  return out.join("\n");
}

/* ---- Speicher */
function readStore() {
  try {
    return trimStore(JSON.parse(localStorage.getItem(KEY) || "[]"));
  } catch {
    return [];
  }
}
function save(snap) {
  try {
    const list = readStore().filter((s) => s.id !== snap.id);
    list.push(snap);
    localStorage.setItem(KEY, JSON.stringify(trimStore(list)));
  } catch {}
}
const sideReport = (full = true) => formatSnapshots(readStore(), full);

/* ---- letzte Fehler: kleiner Ring, nur Text, ohne Adressen */
const errs = [];
function noteErr(text) {
  errs.push({ t: Date.now(), m: String(text).replace(/(file|https?):\/\/\S+/g, "…").slice(0, 160) });
  if (errs.length > 10) errs.shift();
}

/* ---- Immersiv: wann war die Ebene offen? (ohne immersive.js anzufassen: Klasse am <html> und das Schließ-Ereignis) */
let imOn = false, imClosedAt = 0;
const layerOn = () => !!document.getElementById("mirage-immersive")?.classList.contains("is-on");

/* ---- Beobachten */
const ENV = { style: (el) => getComputedStyle(el), rect: (el) => el.getBoundingClientRect() };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let top = null, wrap = null, wide = false, timer = 0, lastSnap = 0, opens = 0, sizeObs = null, levelObs = null, started = false, tries = 0;

function findWrap() {
  for (const d of top.children) if (d.matches(".Root__right-sidebar") || d.hasAttribute("data-m-rsb") || d.querySelector(":scope > .LayoutResizer__inline-start")) return d;
  // Hülle ohne Kennzeichen: die Leiste steckt eine Ebene tiefer
  for (const d of top.children) if (d.querySelector(":scope > .Root__right-sidebar")) return d;
  return null;
}
// Kinderlisten der obersten Ebenen: ein Wechsel des Inhalts (Now Playing → Freunde) tauscht dort ein Element aus
function watchLevels() {
  levelObs.disconnect();
  if (!wrap) return;
  let level = [wrap];
  for (let d = 0; d < 5 && level.length; d++) {
    const next = [];
    for (const el of level.slice(0, 8)) {
      levelObs.observe(el, { childList: true });
      for (const c of el.children) next.push(c);
    }
    level = next;
  }
}
function arm() {
  if (timer || !wide) return;
  timer = setTimeout(check, WAIT_MS);
}
function rewire() {
  const w = findWrap();
  if (w !== wrap) {
    if (wrap) sizeObs.unobserve(wrap);
    wrap = w;
    wide = false;
    // der ResizeObserver meldet sich sofort mit der jetzigen Breite
    if (wrap) sizeObs.observe(wrap);
  }
  watchLevels();
}
function onSize(entries) {
  const w = entries[entries.length - 1].contentRect.width;
  const now = w > MIN_W;
  if (now && !wide) {
    wide = true;
    opens++;
    arm();
  } else wide = now;
}

const contentEl = () => wrap.querySelector(CONTENT) || wrap;
const visibleNow = () => !!wrap?.isConnected && hasVisibleContent(contentEl(), ENV, wrap.getBoundingClientRect());

function check() {
  timer = 0;
  if (!wrap?.isConnected || !wide) return;
  // verdeckt: dann ist „nichts zu sehen“ gewollt – nachholen, sobald wieder sichtbar
  if (document.hidden) return document.addEventListener("visibilitychange", arm, { once: true });
  if (layerOn()) return document.addEventListener("mirage:im-close", arm, { once: true });
  if (visibleNow()) return;
  // höchstens eine Aufnahme je halbe Minute
  if (Date.now() - lastSnap < 30000) return;
  lastSnap = Date.now();
  const snap = snapshot();
  save(snap);
  heal(snap).catch(() => {}).then(() => save(snap));
}

function snapshot() {
  const now = Date.now(), r = wrap.getBoundingClientRect();
  const base = (u) => String(u).split(/[?#]/)[0].split("/").pop();
  let anims = [];
  try {
    anims = wrap.getAnimations?.({ subtree: true }) || [];
  } catch {}
  let res = [];
  try {
    res = performance.getEntriesByType("resource").filter((e) => /buddy/i.test(e.name)).slice(-6)
      .map((e) => `${base(e.name)} ${Math.round(e.duration)} ms ${e.transferSize ?? "?"} B${e.responseStatus ? " " + e.responseStatus : ""}`);
  } catch {}
  return {
    id: now,
    at: new Date(now).toISOString(),
    spotify: String(S?.Platform?.version || S?.Config?.spotify_version || "").split(".").slice(0, 4).join("."),
    mirage: VERSION,
    size: `${Math.round(r.width)}x${Math.round(r.height)}`,
    page: root.dataset.mPage || "",
    opens,
    up: Math.round(performance.now()),
    html: root.className.slice(0, 400),
    im: {
      now: layerOn(),
      recent: imOn || (imClosedAt > 0 && now - imClosedAt < 60000),
      closedAgo: imClosedAt ? now - imClosedAt : null,
      leftover: root.classList.contains("mirage-im-open") && !layerOn(),
    },
    heal: { step: "", anims: anims.length, paused: anims.filter((a) => a.playState === "paused").length },
    css: [...document.querySelectorAll('link[rel="stylesheet"][href*="buddy" i]')].slice(0, 4).map((l) => `${base(l.href)} (${l.sheet ? "loaded" : "pending"})`),
    res,
    errors: errs.map((e) => `-${Math.round((now - e.t) / 1000)} s ${e.m}`),
    outline: outline(wrap, ENV),
  };
}

// EINE sanfte Abhilfe, der Reihe nach; nach jedem Schritt nachsehen. Spotifys Knöpfe und Schnittstellen bleiben
// unberührt. „step“ sagt, nach welchem Schritt Inhalt zu sehen war – das beweist den Schritt nicht als Ursache
// (ein spät geladener Teil kann zufällig in dem Moment fertig geworden sein), grenzt sie aber ein.
async function heal(snap) {
  const h = snap.heal;
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // a) Stil und Layout neu durchrechnen lassen: eine Klasse ohne Regel für ein Bild setzen
  const w = wrap;
  w.classList.add("m-sw-poke");
  void w.offsetHeight;
  await frames();
  w.classList.remove("m-sw-poke");
  await wait(150);
  if (visibleNow()) return void (h.step = "a: style flush");
  // b) Immersiv ist zu, aber die Klasse, die Spotify dahinter versteckt, steht noch
  if (root.classList.contains("mirage-im-open") && !layerOn()) {
    root.classList.remove("mirage-im-open");
    h.leftover = true;
    await frames();
    await wait(150);
    if (visibleNow()) return void (h.step = "b: leftover mirage-im-open removed");
  }
  // c) angehaltene Animationen in der Leiste weiterlaufen lassen; im ruhigen Modus stattdessen ans Ende setzen
  if (wrap?.isConnected) {
    const calm = root.classList.contains("mirage-calm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let n = 0;
    try {
      for (const a of wrap.getAnimations?.({ subtree: true }) || []) {
        if (a.playState !== "paused") continue;
        n++;
        try {
          if (calm) a.finish();
          else a.play();
        } catch {}
      }
    } catch {}
    h.resumed = n;
    if (n) {
      await wait(450);
      if (visibleNow()) return void (h.step = "c: paused animations resumed");
    }
  }
  h.step = "none helped";
  // kam der Inhalt später von selbst (langsam nachgeladen)?
  await wait(5000);
  h.late = visibleNow();
}

function start() {
  if (started) return;
  top = document.querySelector(".Root__top-container");
  // Spotify baut sein Gerüst nach und nach auf; nach zwei Minuten ohne Gerüst nicht weiter nachsehen
  if (!top) return void (++tries < 120 && setTimeout(start, 1000));
  if (typeof ResizeObserver !== "function") return;
  started = true;
  addEventListener("error", (e) => noteErr(String(e.message) + (e.lineno ? " @" + e.lineno : "")));
  addEventListener("unhandledrejection", (e) => noteErr("promise: " + String(e.reason?.message || e.reason)));
  imOn = root.classList.contains("mirage-im-open");
  new MutationObserver(() => {
    const on = root.classList.contains("mirage-im-open");
    if (on === imOn) return;
    imOn = on;
    if (!on) imClosedAt = Date.now();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });
  // kurz geöffnet (die Klasse kommt erst, wenn die Ebene ganz deckt): das Schließ-Ereignis kommt trotzdem
  document.addEventListener("mirage:im-close", () => (imClosedAt = Date.now()));
  sizeObs = new ResizeObserver(onSize);
  levelObs = new MutationObserver(() => {
    rewire();
    arm();
  });
  new MutationObserver(rewire).observe(top, { childList: true });
  rewire();
}

export { start, sideReport, hasVisibleContent, outline, trimStore, formatSnapshots };
