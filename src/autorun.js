import { S } from "./core.js";
import { t } from "./i18n.js";
import { cfg, save, DEFAULTS } from "./config.js";
import { PRESETS, PRESET_KEYS, ORDER, applyPreset } from "./perf.js";
import { TIERS, EXTRA_KEYS, scoreOf, blendScore, tierFor, sizeClass, planLook, explain, applyExtras, releaseExtras, createGovernor } from "./auto.js";
import { deviceInfo, runBench } from "./autobench.js";
import { dust } from "./dust.js";

/* ---------------------------------------------------------------- Automatik: verdrahten und anwenden */
// Hält zusammen, was auto.js entscheidet: die Messung beim ersten Start und nach einem Gerätewechsel (autobench.js),
// Akku, Fenstergröße, echte Bildabstände im Betrieb. Angewandt wird über sync() – applySettings (settings.js) ruft es
// als Erstes, so gibt es nur einen Weg von cfg in die Oberfläche.
// Sichtbares ändert sich nie mitten im Song: was im Betrieb anfällt (Stufe runter/hoch, Akku, Fenstergröße), wartet
// auf den nächsten Songwechsel – außer es läuft gerade nichts oder der Mensch hat es selbst ausgelöst.
// Ersetzt das frühere „Selbst drosseln“ (perf.js bis 1.34): mit einem festen Preset geht es bei anhaltend
// ausgefallenen Bildern wie bisher eine Stufe runter, mit Bescheid (cfg.autoPerf).
const STORE = "mirage:auto";
// Ergebnis der Messung je Gerät: { key, score, tier, drop, hz, m, at } – bewusst nicht in den Einstellungen
// (eine Sicherung oder ein geteilter Code trägt keine Messwerte auf einen anderen Rechner)
let store = {};
try {
  const s = JSON.parse(localStorage.getItem(STORE) || "{}");
  if (s && typeof s === "object" && !Array.isArray(s)) store = s;
} catch {}
const keep = () => {
  try {
    localStorage.setItem(STORE, JSON.stringify(store));
  } catch {}
};
const isAuto = () => cfg.preset === "auto";

/* ---- Lage: was gerade gilt (now) und was beim nächsten Songwechsel gelten soll (next) */
let onBattery = false, size = "normal", software = false, apply = () => {}, pending = false, stepTo = "";
const saver = () => (cfg.eco === "on" ? "eco" : cfg.eco === "auto" && onBattery ? "battery" : "");
const readSize = () => sizeClass({ w: innerWidth, h: innerHeight, sw: screen.width, dpr: devicePixelRatio || 1, full: !!document.fullscreenElement }, size);
const situation = () => ({ base: TIERS.includes(store.tier) ? store.tier : "balanced", measured: TIERS.includes(store.tier), drop: store.drop || 0, saver: saver(), software, size });
let now = situation();
const planNow = () => planLook(now, PRESETS);

// cfg an den geltenden Plan angleichen. Schreibt nur, wenn sich etwas ändert; ruft nichts auf (applySettings folgt).
function sync() {
  if (!isAuto()) {
    // Automatik verlassen: ein festes Preset stellt zurück, was Automatik gestellt und niemand angefasst hat;
    // „Eigene“ (ein Schalter von Hand) lässt alles stehen, wie es gerade ist
    if (Object.keys(cfg.autoSet || {}).length) {
      if (cfg.preset !== "custom") releaseExtras(cfg, { touched: cfg.autoTouched, autoSet: cfg.autoSet, defaults: DEFAULTS });
      cfg.autoSet = {};
      save();
    }
    return;
  }
  const plan = planNow();
  let dirty = false;
  for (const k of PRESET_KEYS) if (!!cfg[k] !== !!plan.switches[k]) (cfg[k] = plan.switches[k]), (dirty = true);
  if (cfg.presetBase !== plan.tier) (cfg.presetBase = plan.tier), (dirty = true);
  const r = applyExtras(cfg, plan.extras, { touched: cfg.autoTouched, autoSet: cfg.autoSet, defaults: DEFAULTS });
  const same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b);
  if (r.changed.length || !same(cfg.autoTouched, r.touched) || !same(cfg.autoSet, r.autoSet)) dirty = true;
  cfg.autoTouched = r.touched;
  cfg.autoSet = r.autoSet;
  if (dirty) save();
}
// neue Lage übernehmen und zeigen
function commit() {
  pending = false;
  now = situation();
  if (stepTo) {
    // festes Preset, Bilder fielen anhaltend aus: eine Stufe runter, mit Bescheid (wie bisher, nur nach echter Messung)
    const to = stepTo;
    stepTo = "";
    if (ORDER.includes(cfg.preset) && ORDER.indexOf(to) > ORDER.indexOf(cfg.preset)) {
      applyPreset(to);
      try {
        S.showNotification?.(t("autoStepped").replace("{preset}", t("preset_" + to)), false, 7000);
      } catch {}
    }
  }
  apply();
  // ein offener Einstellungs-Dialog zeigt den neuen Stand gleich mit (autoui.js)
  document.dispatchEvent(new Event("mirage:auto"));
}
const playing = () => {
  try {
    return !!S.Player?.isPlaying?.();
  } catch {
    return false;
  }
};
// im Betrieb angefallen: beim nächsten Songwechsel – läuft nichts, gleich
function request() {
  if (!playing()) return commit();
  pending = true;
}

/* ---- Messung */
let benching = false, tries = 0;
async function bench(force) {
  // mit festem Preset nur für die Regelung (Bildschirmtakt) – angewandt wird die Stufe dort nicht
  if (benching || (!isAuto() && !cfg.autoPerf && !force)) return false;
  const dev = deviceInfo();
  software = dev.software;
  if (!force && store.key === dev.key && TIERS.includes(store.tier)) return false;
  if (document.hidden) return document.addEventListener("visibilitychange", () => bench(force), { once: true }), false;
  benching = true;
  let m = null;
  try {
    m = await runBench((n) => dust.bench(n));
  } catch {}
  benching = false;
  // abgebrochen (verdeckt, Lücke): später noch einmal, höchstens dreimal je Start – nichts gemerkt, nichts umgestellt
  if (!m) {
    if (++tries < 3) setTimeout(() => bench(force), 20000);
    return false;
  }
  const same = store.key === dev.key;
  const score = same ? blendScore(store.score, scoreOf({ ...m, software })) : scoreOf({ ...m, software });
  // dasselbe Gerät: die bisherige Stufe bleibt, solange die Punktzahl ihre Grenze nicht klar überschreitet
  const tier = tierFor(score, same ? store.tier : undefined);
  store = { key: dev.key, score, tier, drop: same && tier === store.tier ? store.drop || 0 : 0, hz: m.hz, m, at: Date.now() };
  gov.drop = store.drop;
  keep();
  // von Hand ausgelöst („Neu messen“) oder die allererste Messung (bis dahin galt nur die sichere Mitte): gleich zeigen
  if (force || !now.measured) commit();
  else request();
  return true;
}

/* ---- Regelung im Betrieb (createGovernor): echte Bildabstände, lange Aufgaben */
const gov = createGovernor({ drop: store.drop || 0 });
function governed(change) {
  if (!change) return;
  if (!cfg.autoPerf) return void (gov.drop = store.drop || 0);
  if (isAuto()) {
    // nie unter „Leicht“: mehr Stufen, als es unter der gemessenen gibt, zählt die Regelung nicht
    const max = Math.max(0, TIERS.indexOf(situation().base));
    if (gov.drop > max) gov.drop = max;
    if ((store.drop || 0) === gov.drop) return;
    store.drop = gov.drop;
    keep();
    request();
  } else {
    gov.drop = 0;
    const next = ORDER[ORDER.indexOf(cfg.preset) + 1];
    if (change < 0 && ORDER.includes(cfg.preset) && next) {
      stepTo = next;
      request();
    }
  }
}
// von den Bildschleifen (Hintergrund-Canvas, Immersiv-Modus): ein Aufruf je gezeichnetem Bild, ohne Objekte
const pace = (at, dt, expected) => governed(gov.frame(at, dt, expected));
// ohne laufende Schleife (Spotifys Seiten, Musik aus, Glas über stehendem Grund) zeichnet Mirage selbst nichts –
// dann sieht eine kurze Probe alle 20 s eine Sekunde lang den Bildaufrufen zu
let probing = false;
function probe() {
  const cl = document.documentElement.classList;
  // nicht, solange der Immersiv-Modus selbst Bilder meldet oder niemand hinsieht (rest.js: lange keine Eingabe)
  if (probing || document.hidden || !watching || !store.hz || !cfg.autoPerf || cl.contains("mirage-im-open") || cl.contains("mirage-rest")) return;
  probing = true;
  const expected = 1000 / store.hz;
  let last = 0, t0 = 0;
  const f = (at) => {
    if (last) pace(at, at - last, expected);
    else t0 = at;
    last = at;
    if (at - t0 < 1000 && !document.hidden) requestAnimationFrame(f);
    else {
      probing = false;
      governed(gov.tick(at + 5000));
    }
  };
  requestAnimationFrame(f);
}
// zählen nur, solange jemand hinsieht: Fenster sichtbar und Spotify das aktive Programm. Im Hintergrund drosselt
// Chromium selbst, und ein Spiel im Vordergrund ist kein Grund, Mirage herunterzustufen.
let watching = true;
function watch() {
  let focus = true;
  try {
    focus = document.hasFocus();
  } catch {}
  const on = !document.hidden && focus;
  if (on === watching) return;
  watching = on;
  gov.pause(!on, performance.now());
}

/* ---- Fenstergröße und Abstand: Werte für Liedtext, Visualizer und Party-Stufe */
// direct: vom Menschen ausgelöst (Immersiv geöffnet, Vollbild umgeschaltet) – gleich; sonst beim nächsten Songwechsel
function fit(direct) {
  const s = readSize();
  if (s === size && now.size === s) return false;
  size = s;
  if (!isAuto()) return false;
  if (direct) {
    now = { ...now, size };
    sync();
    return true;
  }
  request();
  return false;
}

function start(applySettings) {
  apply = applySettings;
  size = readSize();
  now = situation();
  dust.pace(pace);
  try {
    navigator.getBattery?.().then((b) => {
      const upd = () => {
        const was = saver();
        onBattery = !b.charging;
        if (isAuto() && saver() !== was) request();
      };
      onBattery = !b.charging;
      b.addEventListener("chargingchange", upd);
      if (isAuto() && saver() !== now.saver) request();
    });
  } catch {}
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) gov.longTask(e.duration);
    }).observe({ entryTypes: ["longtask"] });
  } catch {}
  document.addEventListener("visibilitychange", watch);
  addEventListener("focus", watch);
  addEventListener("blur", watch);
  watch();
  // vor dem Songwechsel der App angemeldet (start läuft zuerst): die neue Lage steht, bevor der Song aufgebaut wird
  S.Player?.addEventListener?.("songchange", () => {
    fit(false);
    if (pending) commit();
  });
  document.addEventListener("fullscreenchange", () => setTimeout(() => fit(true) && apply(), 400));
  setInterval(probe, 20000);
  // erst messen, wenn Spotify fertig aufgebaut ist (auch die Geräte-Kennung: ihr WebGL-Probekontext kostet ~30 ms)
  setTimeout(() => bench(false), 6000);
}

// eine Zeile für den Dialog: „Ausgewogen – dieser PC schafft echtes Glas · im Akkubetrieb …“
function line() {
  const plan = planNow();
  const [main, ...more] = explain(plan).map((k) => t(k));
  return { tier: plan.tier, text: [`${t("preset_" + plan.tier)} – ${main}`, ...more].join(" · "), measured: plan.why.measured, pending };
}
// Automatik einschalten (Schalter im Dialog, Notiz „Auf Automatisch umstellen“)
function enable() {
  applyPreset("auto");
  cfg.autoSet = {};
  now = situation();
  apply();
  bench(false);
}
// Notiz angenommen: dazu die automatische Ansicht; der verspielte Stil bleibt, wie er ist
function adopt() {
  cfg.autoView = true;
  if (!cfg.lyrPlayful) cfg.lyrPlayWhen = "auto";
  enable();
}
// ein Wert wurde im Dialog von Hand gestellt: er gehört ab jetzt dem Menschen
function touch(key) {
  if (!EXTRA_KEYS.includes(key) || cfg.autoTouched?.[key]) return;
  cfg.autoTouched = { ...cfg.autoTouched, [key]: true };
  const a = { ...cfg.autoSet };
  delete a[key];
  cfg.autoSet = a;
  save();
}
// zurück an die Automatik („Wieder automatisch“, „Bereich zurücksetzen“)
function untouch(keys) {
  const tt = { ...cfg.autoTouched }, a = { ...cfg.autoSet };
  let n = 0;
  for (const k of keys) {
    if (!EXTRA_KEYS.includes(k)) continue;
    if (tt[k]) n++;
    delete tt[k];
    if (isAuto()) (cfg[k] = DEFAULTS[k]), delete a[k];
  }
  cfg.autoTouched = tt;
  cfg.autoSet = a;
  if (n) save();
  return n;
}

const auto = {
  start, sync, fit, pace, line, enable, adopt, touch, untouch, isAuto,
  remeasure: () => ((tries = 0), bench(true)),
  owns: (key) => isAuto() && EXTRA_KEYS.includes(key) && !cfg.autoTouched?.[key],
  touched: (key) => isAuto() && EXTRA_KEYS.includes(key) && !!cfg.autoTouched?.[key],
  get busy() {
    return benching;
  },
  // für Tests und die Diagnose
  state: () => ({ store, now, pending, drop: gov.drop, watching }),
};

export { auto, EXTRA_KEYS };
