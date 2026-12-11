import { S, root, VERSION } from "./core.js";
import { t, I18N, LANG } from "./i18n.js";
import { FPS_MAX, fpsMax, SCHEMES, BUILT_IN, DEFAULTS, applyScheme, cfg, save, resetSettings, buildScheme, migrateCalm, migrateVinyl, migrateMenus, isHex, cleanSettings } from "./config.js";
import { current } from "./color.js";
import { beat } from "./audio.js";
import { dust } from "./dust.js";
import { bridge } from "./bridge.js";
import { immersive } from "./immersive.js";
import { onSong, contextUri, albumUri, effectiveScheme } from "./song.js";
import { currentItem } from "./player.js";
import { PRESETS, PRESET_KEYS, COST, applyPreset, detectPreset, look } from "./perf.js";
// 1.35 Automatik: Schalter, Zeile mit Stufe und Grund, „Auto“-Marken an den Schaltern, Notiz für Bestandsnutzer
import { auto } from "./autorun.js";
import { autoRows, decorate, introNote } from "./autoui.js";
import { recheckAll } from "./readability.js";
import { diagnostics, reportUrl } from "./selectors.js";
import { refreshRemote } from "./remote.js";
import { nowPlayingCard, weekCard, monthCard } from "./share.js";
import { FONTS, applyFont, preloadFonts, stackOf } from "./fonts.js";
import { FAMILIES } from "./party.js";
import { live } from "./live.js";
import { bpm } from "./library.js";
import { GAME as GAME_IC } from "./icons.js";
import { blockedBy } from "./settingsdeps.js";
import { enableSpotifyCanvas } from "./lyrics.js";
import { localFiles } from "./localfiles.js";
import { adultRow } from "./adultui.js";
import { adultOwnRow } from "./adultownui.js";

// 1.36.4: Energiesparen schaltet auch das echte Glas ab – das Verwischen hinter jeder Fläche kostet viel Rechenzeit und
// gemessen ~70 MB Grafikspeicher. Gilt für jedes Preset (die Automatik stellt im Akkubetrieb ohnehin ein leichteres ein).
let onBattery = false;
const glassNow = () => !!cfg.glass && cfg.eco !== "on" && !(cfg.eco === "auto" && onBattery);
try {
  navigator.getBattery?.().then((b) => {
    const upd = () => {
      onBattery = !b.charging;
      root.classList.toggle("mirage-glass", glassNow());
    };
    upd();
    b.addEventListener("chargingchange", upd);
  });
} catch {}

function applySettings() {
  // 1.35 Automatik: stellt zuerst die Schalter nach dem geltenden Plan (tut nichts, wenn Automatik aus ist)
  auto.sync();
  applyScheme(effectiveScheme());
  // 1.36: kleines Cover als Platte oder CD (das große im Immersiv-Modus liest immersive.js selbst)
  root.classList.toggle("mirage-vinyl", cfg.coverStyle === "vinyl");
  root.classList.toggle("mirage-cd", cfg.coverStyle === "cd");
  root.classList.toggle("mirage-disc-plain", cfg.coverStyle !== "cover" && cfg.discArt === false);
  root.classList.toggle("mirage-no-tilt", !cfg.tilt);
  root.classList.toggle("mirage-no-grain", !cfg.grain);
  root.classList.toggle("mirage-calm", cfg.calm);
  root.classList.toggle("mirage-noflash", !!cfg.noFlash);
  root.classList.toggle("mirage-glass", glassNow());
  root.classList.toggle("mirage-lite", !!cfg.lite);
  root.classList.toggle("mirage-rich", look() === "full");
  root.classList.toggle("mirage-bright-adjust", cfg.bright !== 100);
  root.style.setProperty("--m-blur", cfg.blur + "px");
  root.style.setProperty("--m-bright", String(cfg.bright / 100));
  // Hintergrund-Canvas läuft immer; Lichtstaub, Ruhe und Helligkeit liest es selbst aus cfg
  dust.start();
  beat.sync();
  cfg.overlay ? bridge.connect() : bridge.close();
  immersive.styleLyrics();
  applyFont();
}
// Leistung von außerhalb des Dialogs umstellen (Schnellmenü im Immersiv-Modus): dieselben Wege wie die
// Presets und Schalter im Dialog. Ist der Dialog offen, zeigt er den neuen Stand gleich mit.
function setPreset(name) {
  applyPreset(name);
  applySettings();
  render.again?.();
}
function setPerf(key, value) {
  cfg[key] = value;
  if (PRESET_KEYS.includes(key)) detectPreset();
  save();
  applySettings();
  render.again?.();
}
// nach jeder Farb- oder Schemaänderung: Farben neu holen und Lesbarkeit neu prüfen
function refreshColors() {
  applySettings();
  onSong(false);
  setTimeout(recheckAll, 600);
}

// Schema wählen
function selectScheme(name) {
  if (!SCHEMES[name]) return;
  cfg.scheme = name;
  cfg.schemeCfg = S.Config?.color_scheme || "";
  cfg.dynamic = name === "Mirage";
  save();
  refreshColors();
}

/* ---------------------------------------------------------------- Bausteine */
// teure Effekte tragen einen Blitz – so sieht man, was man für mehr Akku abschaltet
const COSTLY = new Set(["glass", "particles", "beat", "tilt", "canvas"]);
const BETA = new Set(["party3d"]);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// Hinweis unter einem Namen: höchstens zwei Zeilen, längere bekommen „mehr“ (clampHints misst, sobald er sichtbar ist)
const hintEl = (text, cls) => el("small", cls ? "m-hint " + cls : "m-hint", text);
function head(title, hint) {
  const h = el("div", "m-schemes-head");
  h.append(el("b", "", title));
  if (hint) h.append(hintEl(hint));
  return h;
}
// Eine Zeile mit Beschriftung oben und Bedienelement darunter (Knopfreihen, Auswahllisten, Schema-Karten):
// dieselbe Karte wie ein Schalter, damit alle Einstellungen im selben Raster stehen
function field(title, hint, ...controls) {
  const f = el("div", "m-row m-field");
  const cs = controls.filter(Boolean), one = cs.length === 1 && cs[0];
  // 1.36.3: wenige kurze Knöpfe stehen rechts in derselben Zeile wie ein Schalter, alles Größere darunter
  if (one && (one.matches(".m-btn") || (one.matches(".m-seg:not(.is-wrap, .m-presets)") && one.textContent.length <= 30))) f.classList.add("is-side");
  f.append(head(title, hint), ...cs);
  return f;
}
// Unter-Einstellungen: normale Zeilen gleich unter ihrem Schalter (seit 1.36.3 ohne Einrückung). Ist der Schalter aus,
// sind sie gesperrt und ausgeblendet; nur Suche und Filter zeigen sie dann, mit dem Hinweis, wovon sie abhängen.
function sub(parentKey, ...kids) {
  return subIf(parentKey, !!cfg[parentKey], t(parentKey), ...kids);
}
// dasselbe mit eigener Bedingung (eine Auswahl statt eines Schalters): need = Name dessen, was fehlt
function subIf(parentKey, on, need, ...kids) {
  const box = el("div", on ? "m-sub" : "m-sub is-off");
  box.dataset.parent = parentKey;
  if (!on) box.append(el("small", "m-sub-off", t("needsParent").replace("{s}", need)));
  box.append(...kids.flat().filter(Boolean));
  if (!on) {
    box.setAttribute("aria-disabled", "true");
    for (const c of box.querySelectorAll("input, select, button, textarea")) c.disabled = true;
  }
  return box;
}
function bolt() {
  const i = el("i", "m-cost");
  i.innerHTML = GAME_IC.fast;
  i.title = t("costly");
  i.setAttribute("role", "img");
  i.setAttribute("aria-label", t("costly"));
  return i;
}
const has = (k) => t(k) !== k;
let blockN = 0;
// zu einer Einstellung springen (data-key eines Bedienelements oder "preset:<name>"): Suche leeren, falls sie
// das Ziel versteckt, Gruppe aufklappen, hinscrollen, Fokus hinein und kurz aufleuchten lassen
function jumpTo(box, target) {
  if (!box) return;
  const sel = target.startsWith("preset:") ? `.m-presets [data-preset="${target.slice(7)}"]` : `[data-key="${target}"]`;
  const x = box.querySelector(sel);
  if (!x) return;
  if (x.closest(".m-hide")) {
    const s = box.querySelector(".m-search");
    if (s) s.value = "";
    query = "";
    applySearch(box);
  }
  const d = x.closest("details");
  if (d) d.open = true;
  const row = x.closest(".m-row") || x;
  row.scrollIntoView({ block: "center", behavior: cfg.calm ? "auto" : "smooth" });
  x.focus({ preventScroll: true });
  row.classList.remove("is-jump");
  void row.offsetWidth;
  row.classList.add("is-jump");
  setTimeout(() => row.classList.remove("is-jump"), 1600);
}
// still abgeschaltet von einer anderen Einstellung (settingsdeps.js): ausgegraut, der Hinweis springt zur Ursache
function blockNote(row, txt, dep, ctls) {
  row.classList.add("is-blocked");
  const why = el("button", "m-blocked", t("offBy").replace("{s}", t(dep.label)));
  why.type = "button";
  why.title = t("offByGo");
  why.id = "m-ob-" + ++blockN;
  for (const c of ctls) {
    c.disabled = true;
    c.setAttribute("aria-describedby", why.id);
  }
  why.onclick = (e) => {
    e.preventDefault();
    jumpTo(row.closest(".mirage-settings"), dep.jump);
  };
  txt.append(why);
}
// 1.36: zusammengelegte Bedienelemente schreiben mehrere Schlüssel zugleich (die Schlüssel und der Code, der sie
// liest, bleiben, wie sie sind). Gesperrt ist so ein Element nur, wenn alle seine Schlüssel gesperrt sind.
const blockedAll = (keys) => (keys.every((k) => blockedBy(k, cfg)) ? blockedBy(keys[0], cfg) : null);
// data-key = erster Schlüssel (Sprungziele, Suche, Fokus nach dem Neuaufbau), data-keys = alle
// („Bereich zurücksetzen“ und die Automatik-Marken in autoui.js lesen beide)
const keyedAll = (keys, x) => (keyed(keys[0], x), keys.length > 1 && (x.dataset.keys = keys.join(" ")), x);
function toggle(key, after) {
  return switchRow(key, [key], after);
}
// Ein Schalter für mehrere Schlüssel (Bühnenlicht = Moving Heads + Spots + Melodie-Laser). An, wenn alle an sind.
// Gemischt (einzeln gestellt, z. B. in einer älteren Version): steht auf „an“ mit dem Hinweis „Teilweise an“, und der
// erste Klick schaltet alle an – beim Zeichnen ändert sich nichts. lead: nur der erste Schlüssel zeigt den Zustand,
// die übrigen folgen ihm beim Klick (Instrumente: „am Klang erkennen“ war ab Werk aus).
function multi(label, keys, after, lead) {
  const on = keys.filter((k) => cfg[k]).length;
  const mixed = !lead && on > 0 && on < keys.length;
  return switchRow(label, keys, after, lead ? !!cfg[keys[0]] : on > 0, mixed);
}
function switchRow(label, keys, after, checked = !!cfg[keys[0]], mixed = false) {
  const row = el("label", "m-row");
  const txt = el("span");
  const b = el("b", "", t(label));
  if (COSTLY.has(label)) b.append(" ", bolt());
  // 1.35: noch in Arbeit – kleine Pille „Beta“ (wird mitgelesen und von der Suche gefunden)
  if (BETA.has(label)) b.append(" ", el("span", "m-beta", t("betaTag")));
  txt.append(b);
  const hint = t(label + "Hint");
  if (hint !== label + "Hint") txt.append(hintEl(hint));
  if (mixed) txt.append(el("small", "m-mixed", t("mergedMixed")));
  const cb = el("input");
  cb.type = "checkbox";
  // sieht aus wie ein Schalter – Screenreader sagen dann „Schalter, an/aus“ statt „Kontrollkästchen“
  cb.setAttribute("role", "switch");
  keyedAll(keys, cb);
  cb.checked = checked;
  const dep = blockedAll(keys);
  if (dep) blockNote(row, txt, dep, [cb]);
  cb.onchange = () => {
    const v = mixed || cb.checked;
    for (const k of keys) cfg[k] = v;
    if (keys.some((k) => PRESET_KEYS.includes(k))) detectPreset();
    save();
    after ? after() : applySettings();
    render.again?.();
  };
  row.append(txt, cb);
  return row;
}
// Auswahl, die mehrere Schlüssel auf einmal stellt: opts = [[Name, [Wert je Schlüssel]], …]. Passt der jetzige Stand
// zu keiner Wahl (einzeln gestellt), ist keine gedrückt und ein Hinweis sagt es – erst eine Wahl schreibt etwas.
function choice(label, keys, opts, after) {
  const cur = opts.find(([, vals]) => vals.every((v, i) => !!cfg[keys[i]] === v));
  const s = seg(opts.map(([k]) => [k, t(label + "_" + k)]), cur?.[0], (k) => {
    const vals = opts.find(([n]) => n === k)[1];
    keys.forEach((key, i) => (cfg[key] = vals[i]));
    save();
    after?.();
    render.again?.();
  });
  keyedAll(keys, s);
  const f = field(t(label), t(label + "Hint"), s);
  const h = f.querySelector(".m-schemes-head");
  if (!cur) h.append(el("small", "m-mixed", t("mergedMixedPick")));
  const dep = blockedAll(keys);
  if (dep) blockNote(f, h, dep, [...s.querySelectorAll("button")]);
  return f;
}
// Eine Zeile mit kleinen Schaltknöpfen nebeneinander (Visualizer-Effekte): jeder Knopf schaltet seinen eigenen
// Schlüssel (aria-pressed), mehrere dürfen an sein. Aussehen wie die Knopfreihen (seg).
function chips(label, keys) {
  const s = el("div", "m-seg m-chips");
  s.setAttribute("role", "group");
  for (const k of keys) {
    const b = keyed(k, el("button", "", t(k)));
    b.type = "button";
    b.setAttribute("aria-pressed", String(!!cfg[k]));
    b.disabled = !!blockedBy(k, cfg);
    b.onclick = () => {
      cfg[k] = !cfg[k];
      b.setAttribute("aria-pressed", String(cfg[k]));
      save();
    };
    s.append(b);
  }
  return field(t(label), t(label + "Hint"), s);
}
// Regler: Füllung in der Akzentfarbe, Wert mit Einheit, Striche bei wenigen Stufen, Marke beim Standardwert,
// darunter in Klartext, was er kostet. Beim Ziehen ändert sich nur der Regler selbst (eine Variable am Element);
// die Wirkung (after, oft eine Variable am ganzen Dokument) läuft höchstens alle 100 ms, gespeichert wird beim Loslassen.
const COSTLY_RANGE = new Set(["blur"]);
// Regler ohne Einfluss auf die Leistung: das steht ausdrücklich dabei
const FREE_RANGE = new Set(["bright", "vizHeight", "vizSmooth"]);
let rangeN = 0;
function range(key, min, max, step, unit, after, fmt = (v) => v + unit) {
  const row = el("label", "m-row m-range");
  const top = el("span", "m-range-top");
  const name = el("b", "", t(key));
  if (COSTLY_RANGE.has(key)) name.append(" ", bolt());
  const val = el("span", "m-range-val");
  val.setAttribute("aria-hidden", "true");
  top.append(name, val);
  const r = el("input");
  Object.assign(r, { type: "range", min, max, step, value: cfg[key] });
  r.dataset.key = key;
  r.setAttribute("aria-label", t(key));
  // Striche nur, wo es wenige Stufen gibt; die Standard-Marke immer. Beides malt CSS als Hintergrund eines
  // einzigen Elements (--n Stufen, --d Lage des Standards), die Wörter an den Enden kommen aus data-lo/data-hi:
  // jedes Element mehr kostet bei jeder Farbänderung am Dokument ein Stück Neuberechnung
  const scale = el("span", "m-range-scale");
  scale.setAttribute("aria-hidden", "true");
  const steps = Math.round((max - min) / step);
  if (steps <= 16) scale.style.setProperty("--n", steps);
  else scale.classList.add("is-noticks");
  const def = DEFAULTS[key];
  if (typeof def === "number" && def >= min && def <= max) scale.style.setProperty("--d", (def - min) / (max - min));
  else scale.classList.add("is-nodef");
  if (has(key + "Lo")) Object.assign(scale.dataset, { lo: t(key + "Lo"), hi: t(key + "Hi") });
  row.append(top, r, scale);
  // Glas-Unschärfe ohne echtes Glas: sichtbar ruhiger, mit dem Hinweis, warum sie nichts tut
  const idle = key === "blur" && !cfg.glass;
  row.classList.toggle("is-idle", idle);
  const hk = idle ? "blurOff" : has(key + "Cost") ? key + "Cost" : FREE_RANGE.has(key) ? "costFree" : has(key + "Hint") ? key + "Hint" : "";
  if (hk) {
    const hint = hintEl(t(hk), "m-range-hint" + (hk.endsWith("Cost") ? " is-cost" : hk === "costFree" ? " is-free" : ""));
    hint.id = "m-rh-" + ++rangeN;
    r.setAttribute("aria-describedby", hint.id);
    row.append(hint);
  }
  const show = () => {
    const v = Number(r.value), text = String(fmt(v));
    val.textContent = text;
    r.style.setProperty("--p", (v - min) / (max - min));
    r.setAttribute("aria-valuetext", v === def ? `${text} (${t("rangeDefault")})` : text);
  };
  show();
  // höchstens ein Zeitgeber, er endet von selbst; beim Loslassen (change) sofort der letzte Stand
  let at = 0, timer = 0, done = cfg[key];
  const apply = () => {
    clearTimeout(timer);
    timer = 0;
    at = performance.now();
    done = cfg[key];
    after?.();
  };
  r.oninput = () => {
    cfg[key] = Number(r.value);
    show();
    if (!after || timer) return;
    const wait = 100 - (performance.now() - at);
    if (wait <= 0) apply();
    else timer = setTimeout(apply, wait);
  };
  r.onchange = () => {
    cfg[key] = Number(r.value);
    if (after && (timer || done !== cfg[key])) apply();
    save();
  };
  return row;
}
// Preset-Knopf: Name, Balken für den Leistungsbedarf (1–3) und eine kurze Zeile, wofür es gut ist.
// Auch das Schnellmenü im Immersiv-Modus baut seine Knöpfe damit.
// Die Balken malt CSS als Hintergrund eines Elements; vorgelesen wird alles über aria-label.
function presetFill(b, k) {
  const meter = el("i", "m-meter");
  meter.dataset.cost = COST[k];
  const name = t("preset_" + k), desc = t("presetDesc_" + k);
  b.dataset.preset = k;
  b.setAttribute("aria-label", `${name}, ${desc}, ${t("costLabel").replace("{c}", t("cost" + COST[k]))}`);
  b.replaceChildren(el("b", "", name), meter, el("small", "", desc));
  return b;
}
// Knopfreihe mit Schlüssel (data-key): so finden Suche, „Bereich zurücksetzen“ und die Automatik sie
const keyed = (key, x) => ((x.dataset.key = key), x);
function seg(options, value, onPick) {
  // viele Wahlmöglichkeiten (Party-Stile): umbrechen statt aus dem Fenster zu laufen
  const s = el("div", options.length > 6 ? "m-seg is-wrap" : "m-seg");
  s.setAttribute("role", "group");
  for (const [k, label] of options) {
    const b = el("button", "", label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(value === k));
    b.onclick = () => {
      s.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      onPick(k);
    };
    s.append(b);
  }
  return s;
}
// Auswahlliste mit Gruppen (für die vielen Party-Stile – Knöpfe wären eine Wand)
function select(groups, value, onPick, find) {
  const s = el("select", "m-select");
  for (const [label, opts] of groups) {
    let parent = s;
    if (label) {
      parent = el("optgroup");
      parent.label = label;
      s.append(parent);
    }
    for (const [k, text] of opts) {
      const o = el("option", "", text);
      o.value = k;
      o.selected = k === value;
      parent.append(o);
    }
  }
  s.onchange = () => onPick(s.value);
  return find ? findable(s, find, onPick) : s;
}
// Suchfeld über einer langen Auswahlliste (rund 300 Party-Stile): blendet nicht passende Einträge und leere
// Gruppen aus; Enter übernimmt den ersten Treffer. Gesucht wird im Namen und in der Familie, ohne Akzente.
function findable(s, [hint, none], onPick) {
  const wrap = el("div", "m-select-find");
  const q = el("input", "m-text");
  Object.assign(q, { type: "search", placeholder: hint, spellcheck: false });
  q.setAttribute("aria-label", hint);
  const plain = (x) => String(x).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const note = el("small", "m-note", none);
  note.hidden = true;
  q.oninput = () => {
    const words = plain(q.value).split(/\s+/).filter(Boolean);
    let first = null;
    for (const g of [s, ...s.querySelectorAll("optgroup")]) {
      const opts = g === s ? [...s.children].filter((o) => o.tagName === "OPTION") : [...g.children];
      let any = false;
      for (const o of opts) {
        const text = plain(o.textContent + " " + (g.label || "") + " " + o.value);
        o.hidden = !!words.length && !words.every((w) => text.includes(w)) && o.value !== "auto";
        if (!o.hidden && o.value !== "auto") first ||= o;
        any ||= !o.hidden;
      }
      if (g !== s) g.hidden = !any;
    }
    note.hidden = !words.length || !!first;
    q.first = words.length ? first : null;
  };
  q.onkeydown = (e) => {
    if (e.key !== "Enter" || !q.first) return;
    e.preventDefault();
    s.value = q.first.value;
    onPick(s.value);
  };
  wrap.append(q, s, note);
  return wrap;
}
// Energiesparen in drei Stufen – im Dialog und im Schnellmenü des Immersiv-Modus gleich (Reihenfolge und Namen)
const ECO = ["auto", "on", "off"];
function ecoSeg() {
  const s = seg(ECO.map((k) => [k, t("eco_" + k)]), cfg.eco, (k) => setPerf("eco", k));
  s.dataset.key = "eco";
  return s;
}
// „Ruhig“ gibt es nur als Preset. Unter „Sicherheit & Komfort“ steht es trotzdem als Schalter – als Abkürzung:
// an = Preset „Ruhig“, aus = zurück zum Preset davor (cfg.calmFrom). Ein eigenes calm neben dem Preset gibt es nicht.
function calmSwitch() {
  const row = el("label", "m-row");
  const txt = el("span");
  txt.append(el("b", "", t("preset_calm")), hintEl(t("calmSwitchHint")));
  const cb = el("input");
  cb.type = "checkbox";
  cb.setAttribute("role", "switch");
  cb.dataset.calm = "1";
  cb.checked = !!cfg.calm;
  cb.onchange = () => {
    if (cb.checked) {
      // (aus „Automatisch“ heraus geht „Ruhig aus“ auch wieder dorthin zurück)
      const from = auto.isAuto() ? "auto" : PRESETS[cfg.preset] ? cfg.preset : cfg.presetBase;
      cfg.calmFrom = (PRESETS[from] || from === "auto") && from !== "calm" ? from : "balanced";
      setPreset("calm");
    } else setPreset((PRESETS[cfg.calmFrom] || cfg.calmFrom === "auto") && cfg.calmFrom !== "calm" ? cfg.calmFrom : "balanced");
  };
  row.append(txt, cb);
  return row;
}
// Verspielter Liedtext-Stil: Dezent · Verspielt · Wild („Ruhig“, „Keine Blitze“ und weniger Bewegung stellen trotzdem still)
function playLevel() {
  const opts = ["subtle", "playful", "wild"].map((k) => [k, t("lyrPlayLevel_" + k)]);
  const s = seg(opts, ["subtle", "wild"].includes(cfg.lyrPlayLevel) ? cfg.lyrPlayLevel : "playful", (k) => {
    cfg.lyrPlayLevel = k;
    save();
    // sofort im laufenden Song (neu planen und malen, ohne den Liedtext neu zu laden)
    immersive.styleLyrics();
  });
  s.dataset.key = "lyrPlayLevel";
  s.setAttribute("aria-label", t("lyrPlayLevel"));
  // 1.35: bei jedem Song oder nur dort, wo er glänzt (echte Wortzeiten in einer Sprache, die die Wortlogik kennt)
  const w = seg(["always", "auto"].map((k) => [k, t("lyrPlayWhen_" + k)]), cfg.lyrPlayWhen === "auto" ? "auto" : "always", (k) => {
    cfg.lyrPlayWhen = k;
    save();
    immersive.reloadLyrics();
  });
  w.dataset.key = "lyrPlayWhen";
  w.setAttribute("aria-label", t("lyrPlayWhen"));
  return [field(t("lyrPlayLevel"), t("lyrPlayLevelHint"), s), field(t("lyrPlayWhen"), t("lyrPlayWhenHint"), w)];
}
// Mitsing-Hilfe (singalong.js): Aus · Nur Party · Überall – wirkt sofort (die Bildschleife liest die Einstellung)
function singAlongPick() {
  const opts = ["off", "party", "all"].map((k) => [k, t("singAlong_" + k)]);
  const s = seg(opts, ["off", "all"].includes(cfg.singAlong) ? cfg.singAlong : "party", (k) => {
    cfg.singAlong = k;
    save();
  });
  s.dataset.key = "singAlong";
  s.setAttribute("aria-label", t("singAlong"));
  return field(t("singAlong"), t("singAlongHint"), s);
}
// Zahl mit eigenem Wort bei 0 („aus“, „beliebig viele“)
const rangeZero = (key, max, zero) => range(key, 0, max, 1, "", null, (v) => v || t(zero));
// Regeln für Songwünsche: Unter-Einstellungen von „Songwünsche“ – gesperrt, solange Wünsche aus sind
function wishRules() {
  const row = el("label", "m-row m-row-text");
  const txt = el("span");
  txt.append(el("b", "", t("wishBlock")));
  const inp = el("input", "m-text");
  Object.assign(inp, { maxLength: 400, value: cfg.wishBlock || "", placeholder: t("wishBlockPh") });
  inp.dataset.key = "wishBlock";
  inp.onchange = () => {
    cfg.wishBlock = inp.value.slice(0, 400);
    save();
  };
  row.append(txt, inp);
  return sub("partyWishes", head(t("wishRules"), t("wishRulesHint")), rangeZero("wishMax", 5, "wishNoLimit"), row, toggle("wishClean", () => {}), rangeZero("wishAuto", 10, "wishOff"));
}
// Fernbedienung: eigener QR-Code nur für dich, nur auf Knopfdruck und nach zwei Minuten wieder weg
// (wer ihn abfotografiert, steuert deine Musik)
function remoteButton() {
  const wrap = el("div", "m-rc");
  const btn = el("button", "m-rc-btn", t("rcBtn"));
  btn.type = "button";
  let hideT = 0;
  const hide = () => {
    clearTimeout(hideT);
    wrap.querySelector(".m-rc-qr")?.remove();
    btn.textContent = t("rcBtn");
    btn.setAttribute("aria-expanded", "false");
  };
  btn.setAttribute("aria-expanded", "false");
  btn.onclick = () => {
    if (wrap.querySelector(".m-rc-qr")) return hide();
    live.remoteInfo().then((info) => {
      if (!btn.isConnected || wrap.querySelector(".m-rc-qr")) return;
      const box = el("div", "m-rc-qr");
      const img = new Image();
      img.alt = t("rcBtn");
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(info.qr);
      box.append(img, el("small", "", t("rcHint")));
      wrap.append(box);
      btn.textContent = t("rcHide");
      btn.setAttribute("aria-expanded", "true");
      hideT = setTimeout(hide, 120e3);
    }).catch((e) => notify(String(e?.message || e), true));
  };
  wrap.append(btn);
  return wrap;
}
// Live-Link: QR-Code direkt unter dem Schalter – sobald er an ist
// 1.27 perf: höchstens EIN Listener – der des zuletzt gebauten Panels. Früher meldete sich der alte erst ab, wenn
// „mirage:live“ feuerte (nur bei Party mit Handys): ohne Party hielt jedes Öffnen der Einstellungen den ganzen
// alten Einstellungsbaum (Tausende Knoten samt Listenern) für immer im Speicher.
let liveOff = null;
function livePanel() {
  liveOff?.();
  const box = el("div", "m-live");
  const draw = () => {
    if (box.dataset.seen && !box.isConnected) return window.removeEventListener("mirage:live", draw);
    box.dataset.seen = "1";
    box.replaceChildren();
    box.hidden = !cfg.partyLive;
    const info = cfg.partyLive && live.info();
    if (!info) return;
    const img = new Image();
    img.alt = "";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(info.qr);
    const code = el("code", "", t("liveCopy"));
    code.title = info.url;
    code.setAttribute("role", "button");
    code.tabIndex = 0;
    code.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), code.click());
    // Rückmeldung in beiden Fällen: kopiert – oder die Adresse zum Abtippen, wenn die Zwischenablage gesperrt ist
    code.onclick = () => Promise.resolve().then(() => navigator.clipboard.writeText(info.url)).then(() => notify(t("copied")), () => notify(info.url));
    const txt = el("div");
    txt.append(el("b", "", t("liveTitle")), el("small", "", t("liveHint")), code, el("small", "m-dim", t("liveRelay")), remoteButton());
    box.append(img, txt);
  };
  window.addEventListener("mirage:live", draw);
  liveOff = () => window.removeEventListener("mirage:live", draw);
  if (cfg.partyLive) live.prepare().then(draw, draw);
  draw();
  return box;
}
// Knopfreihen und Auswahllisten haben ihre Beschriftung als eigene Zeile darüber (Überschrift oder Hinweis):
// für Screenreader damit verknüpfen, sonst hört man nur „Gruppe“ ohne zu wissen, wofür
let labelN = 0;
function labelControls(box) {
  for (const c of box.querySelectorAll(".m-seg, .m-select, .m-schemes")) {
    if (c.hasAttribute("aria-labelledby") || c.closest("label")) continue;
    let prev = c.previousElementSibling;
    if (prev?.classList.contains("m-schemes-head")) prev = prev.querySelector("b") || prev;
    if (!prev || !(prev.matches("b, .m-note, .m-schemes-head"))) continue;
    prev.id ||= "m-lbl-" + ++labelN;
    c.setAttribute("aria-labelledby", prev.id);
  }
}
// id: fester Name der Gruppe (openSettings({ group }) springt dorthin, siehe GROUPS unten)
function group(id, title, open, ...children) {
  const d = el("details", "m-group");
  d.dataset.group = id;
  d.open = open;
  const s = el("summary", "", title);
  // 1.36.3: Karten auf ihrer Seite stehen immer offen – der Kopf klappt nicht mehr zu
  s.onclick = (e) => e.preventDefault();
  d.append(s, ...children.filter(Boolean));
  return d;
}
// „Zuordnungen lokaler Dateien löschen“: Zeile mit Knopf – vergisst Treffer, Ablehnungen, Vorschaubilder und Tempo
function localForget() {
  const b = button(t("lfForgetBtn"), async () => {
    b.disabled = true;
    await localFiles.clear();
    notify(t("lfForgot"));
    b.disabled = false;
  });
  return field(t("lfForget"), t("lfForgetHint"), b);
}
function button(label, onClick, cls = "") {
  const b = el("button", "m-btn " + cls, label);
  b.type = "button";
  b.onclick = onClick;
  return b;
}
const notify = (msg, err) => {
  try { S.showNotification?.(msg, !!err, 3500); } catch {}
};
// „Diesen Bereich zurücksetzen“: nur die Schalter und Regler dieser Gruppe (data-key) plus die genannten
// Auswahlen gehen zurück auf DEFAULTS – eigene Schemata und alles außerhalb der Gruppe bleiben unberührt
function sectionReset(d, extra, after) {
  const row = el("div", "m-actions m-section-reset");
  row.append(button(t("resetSection"), () => {
    const title = d.querySelector("summary").textContent;
    if (!confirm(t("resetSectionConfirm").replace("{s}", title))) return;
    // zusammengelegte Schalter und Auswahlen tragen alle ihre Schlüssel in data-keys
    const keys = [...new Set([...[...d.querySelectorAll("[data-key]")].flatMap((x) => [x.dataset.key, ...(x.dataset.keys || "").split(" ").filter(Boolean)]), ...(extra || [])])];
    // 1.35: zurückgesetzte Werte gehören wieder der Automatik (falls sie an ist)
    auto.untouch(keys);
    for (const k of keys) if (k in DEFAULTS) cfg[k] = DEFAULTS[k];
    if (keys.some((k) => PRESET_KEYS.includes(k))) detectPreset();
    save();
    applySettings();
    after?.();
    render.again?.();
    notify(t("resetSectionDone").replace("{s}", title));
  }));
  d.append(row);
  return d;
}
const encode = (prefix, obj) => prefix + btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
const decode = (prefix, text) => {
  const s = String(text || "").trim();
  if (!s.startsWith(prefix)) return null;
  try { return JSON.parse(decodeURIComponent(escape(atob(s.slice(prefix.length))))); } catch { return null; }
};

/* ---------------------------------------------------------------- Einstellungs-Dialog */
// Suche in den Einstellungen: zeigt nur passende Schalter, Regler und Auswahlen (mit ihrer Überschrift) und
// klappt die Gruppen auf, in denen etwas passt. Eine „Einheit“ ist eine Zeile oder eine Beschriftung samt
// den Bedienelementen bis zur nächsten Beschriftung. Gesucht wird in Name und Hinweis in der eigenen Sprache und
// zusätzlich im englischen Text derselben Einstellung (wer „color“ tippt, findet auch „Farben“), ohne Akzente;
// mehrere Wörter müssen alle passen. Treffer leuchten über die CSS-Highlight-API auf (ohne das DOM anzufassen).
let query = "";
const LABEL = ".m-row, .m-schemes-head, .m-note";
// Unter-Einstellungen (.m-sub) und Zwischentitel sind keine eigene Einheit: ihre Zeilen werden einzeln gesucht,
// der Kasten verschwindet per CSS, wenn nichts in ihm passt; Zwischentitel blendet die Suche ganz aus
const SKIP = "summary, .m-search-bar, .m-search-none, .m-version, .m-sr, .m-section-reset, .m-sub, .m-sub-off, .m-subhead";
const plain = (x) => String(x).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
// übersetzter Text → englischer Text (nur einmal gebaut, nur wenn nicht ohnehin Englisch)
let toEn = null;
const english = () => {
  if (toEn) return toEn;
  toEn = new Map();
  if (LANG === "en") return toEn;
  for (const [k, v] of Object.entries(I18N[LANG] || {})) if (typeof v === "string" && typeof I18N.en[k] === "string" && v !== I18N.en[k]) toEn.set(v.trim(), I18N.en[k]);
  return toEn;
};
// englische Wörter, unter denen man eine Einstellung auch sucht
const SYN = {
  color: "colour", colors: "colours", gray: "grey", theme: "scheme colour", palette: "scheme colour",
  battery: "energy power", power: "performance energy", fps: "performance smooth", lag: "performance smooth", slow: "performance",
  speed: "performance", typeface: "font", karaoke: "lyrics", words: "lyrics", text: "lyrics font",
  transparent: "glass blur", strobe: "flash", epilepsy: "flash", photosensitive: "flash", seizure: "flash",
  phone: "live guest", qr: "live", tv: "screen cast", chromecast: "screen cast", cast: "screen",
  backup: "file copy", export: "copy save file", import: "load paste", language: "translate", visualiser: "visualizer",
  spectrum: "visualizer", quiz: "game", games: "game", dark: "bright calm", brightness: "bright",
  shortcut: "keyboard", keys: "keyboard", hotkey: "keyboard", request: "wish",
};
const words = (q) => plain(q).split(/\s+/).filter(Boolean).map((w) => [w, ...(SYN[w] || "").split(" ").filter(Boolean)]);
const haystack = new WeakMap();
function textOf(els) {
  let s = haystack.get(els[0]);
  if (s != null) return s;
  const map = english(), parts = [];
  for (const e of els) {
    parts.push(e.textContent);
    for (const n of [e, ...e.querySelectorAll("b, small, summary, option, button, span")]) {
      const v = n.childNodes.length && n.firstChild.nodeType === 3 ? n.firstChild.data.trim() : "";
      if (v && map.has(v)) parts.push(map.get(v));
    }
  }
  s = plain(parts.join(" "));
  haystack.set(els[0], s);
  return s;
}
const matches = (hay, ws) => ws.every((alts) => alts.some((w) => hay.includes(w)));
// Fundstellen markieren: nur sichtbare Beschriftungen und Hinweise, nur die getippten Wörter
function highlight(box, ws) {
  const H = globalThis.Highlight, reg = globalThis.CSS?.highlights;
  if (!H || !reg) return;
  if (!ws.length) return reg.delete("mirage-hit");
  const ranges = [];
  const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest("b, small, summary") && !n.parentElement.closest(".m-hide, .m-search-bar, .m-search-none") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  for (let n = tw.nextNode(); n && ranges.length < 400; n = tw.nextNode()) {
    const low = n.data.toLowerCase();
    // nur, wo Kleinschreibung die Länge nicht ändert – sonst lägen die Markierungen neben dem Text
    if (low.length !== n.data.length) continue;
    for (const [w] of ws) {
      for (let i = low.indexOf(w); i >= 0 && ranges.length < 400; i = low.indexOf(w, i + w.length)) {
        const r = new Range();
        r.setStart(n, i);
        r.setEnd(n, i + w.length);
        ranges.push(r);
      }
    }
  }
  reg.set("mirage-hit", new H(...ranges));
}
// offene Gruppen vor dem Suchen: nach dem Leeren der Suche genau so wieder
let openBefore = null;
function applySearch(box) {
  const q = query.trim(), ws = words(q);
  const units = [];
  // die oberste Ebene ist der Bildlauf-Bereich unter der Suchleiste (render: .m-scroll)
  const top = box.querySelector(":scope > .m-scroll") || box;
  for (const parent of [top, ...box.querySelectorAll(".m-page, details.m-group, .m-sub")]) {
    let unit = null;
    // Treffer zählen für die Gruppe, auch wenn sie in einer Unter-Einstellung liegen
    const grp = parent.closest("details.m-group") || parent;
    for (const c of parent.children) {
      // oben im Dialog: die Gruppen selbst sind keine Zeilen (sonst hingen sie an der Einheit davor)
      if (c.matches(SKIP) || ((parent === top || parent.matches(".m-page")) && c.matches("details, .m-page, .m-page-head, .m-search-none"))) continue;
      if (c.matches(LABEL) || !unit) units.push((unit = { els: [], parent: grp }));
      unit.els.push(c);
    }
  }
  const groups = [...box.querySelectorAll("details.m-group")];
  if (q && !openBefore) {
    openBefore = new Set(groups.filter((d) => d.open).map((d) => d.querySelector("summary").textContent));
    // das Fenster schrumpft beim Tippen nicht zusammen (sonst springt es in der Bildmitte hin und her)
    box.style.minHeight = Math.round(Math.min(box.offsetHeight, innerHeight * 0.7)) + "px";
  }
  const hit = new Set();
  let found = 0, changedN = 0;
  // 1.36.3: „Von dir geändert“ filtert wie die Suche (beides zusammen geht auch)
  const filtering = !!q || changedOnly;
  for (const u of units) {
    const ch = unitChanged(u.els);
    if (ch) changedN++;
    const ok = (!q || matches(textOf(u.els), ws)) && (!changedOnly || ch);
    for (const e of u.els) e.classList.toggle("m-hide", !ok);
    if (ok && filtering) {
      hit.add(u.parent);
      found++;
    }
  }
  // beim Suchen stören die Rücksetz-Knöpfe nur: sie gelten für die ganze Gruppe, nicht für die Treffer
  for (const r of box.querySelectorAll(".m-section-reset")) r.classList.toggle("m-hide", filtering);
  for (const d of groups) {
    // passt nur der Gruppenname: die ganze Gruppe zeigen
    const whole = !!q && !changedOnly && !hit.has(d) && matches(textOf([d.querySelector("summary")]), ws);
    if (whole) {
      for (const c of d.querySelectorAll(".m-hide")) if (!c.matches(".m-section-reset")) c.classList.remove("m-hide");
      found++;
    }
    d.classList.toggle("m-hide", filtering && !hit.has(d) && !whole);
    if (filtering && (hit.has(d) || whole)) d.open = true;
  }
  // Seiten ohne Treffer weg (beim Filtern stehen alle Seiten untereinander, jede mit ihrem Titel)
  for (const p of box.querySelectorAll(".m-page")) p.classList.toggle("m-hide", filtering && !p.querySelector(":scope > details.m-group:not(.m-hide)"));
  const n = box.querySelector(".m-nav-n");
  if (n) n.textContent = changedN ? String(changedN) : "";
  // Unter-Einstellungen ohne Treffer ganz weg (innere zuerst: ein leerer innerer Kasten zählt nicht als Treffer)
  for (const s of [...box.querySelectorAll(".m-sub")].reverse()) {
    s.classList.toggle("m-hide", filtering && ![...s.children].some((c) => !c.matches(".m-sub-off, .m-hide, .m-live")));
  }
  if (!q && openBefore) {
    for (const d of groups) d.open = openBefore.has(d.querySelector("summary").textContent);
    openBefore = null;
    box.style.removeProperty("min-height");
  }
  const none = box.querySelector(".m-search-none");
  none?.classList.toggle("m-hide", !filtering || found > 0);
  // nur der Filter, keine Suche: „Nichts geändert“ statt „Nichts gefunden“
  none?.classList.toggle("is-changed", changedOnly && !q);
  box.classList.toggle("is-searching", !!q);
  box.classList.toggle("is-changed", changedOnly);
  const count = box.querySelector(".m-search-count");
  if (count) count.textContent = q ? String(found) : "";
  highlight(box, q ? ws : []);
  // Trefferzahl leise ansagen (nur wenn sie sich ändert, sonst redet der Screenreader bei jedem Buchstaben)
  const say = box.querySelector(".m-search-say");
  const msg = !q ? "" : found ? t("searchCount").replace("{n}", found) : t("searchNone");
  if (say && say.textContent !== msg) say.textContent = msg;
  if (!q) clampHints(box);
}
// Lange Hinweise: zwei Zeilen (CSS line-clamp), darunter „mehr“ – nur wo der Text wirklich abgeschnitten ist.
// Gemessen wird nur, was sichtbar ist (zugeklappte Gruppen haben kein Layout): nach dem Aufbau, beim Aufklappen
// einer Gruppe und wenn sich die Breite ändert. Beim Suchen steht jeder Hinweis ganz da (CSS), gemessen wird dann nicht.
function clampHints(box) {
  if (box.classList.contains("is-searching")) return;
  const todo = [...box.querySelectorAll(".m-hint:not(.is-measured)")].filter((h) => h.getClientRects().length);
  // erst alles lesen, dann schreiben: ein Layout für alle Hinweise statt eines je Hinweis
  const long = todo.map((h) => h.scrollHeight > h.clientHeight + 2);
  todo.forEach((h, i) => {
    h.classList.add("is-measured");
    if (!long[i] || h.nextElementSibling?.classList.contains("m-more")) return;
    const more = el("button", "m-more");
    more.type = "button";
    // Text nur über CSS (data-label): so landet „mehr“ weder in der Suche noch im Vorlesetext des Hinweises
    more.dataset.label = t("hintMore");
    more.setAttribute("aria-label", t("hintMore"));
    more.setAttribute("aria-expanded", "false");
    more.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const open = h.classList.toggle("is-open");
      more.dataset.label = more.ariaLabel = t(open ? "hintLess" : "hintMore");
      more.setAttribute("aria-expanded", String(open));
    };
    h.after(more);
  });
}
function watchHints(box) {
  box.addEventListener("toggle", () => clampHints(box), true);
  let w = 0, raf = 0;
  const ro = new ResizeObserver(([e]) => {
    const nw = Math.round(e.contentRect.width);
    if (!box.isConnected) return ro.disconnect();
    if (nw === w || raf) return;
    w = nw;
    raf = requestAnimationFrame(() => {
      raf = 0;
      // neue Breite: neu messen (offen gelassene Hinweise bleiben offen)
      for (const h of box.querySelectorAll(".m-hint.is-measured:not(.is-open)")) {
        h.classList.remove("is-measured");
        if (h.nextElementSibling?.classList.contains("m-more")) h.nextElementSibling.remove();
      }
      clampHints(box);
    });
  });
  ro.observe(box);
}
const SEARCH_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5"/></svg>';
// erstes Bedienelement im ersten Treffer (Enter / Pfeil runter im Suchfeld springt dorthin)
const firstHit = (box) => [...box.querySelectorAll("input:not(.m-search), select, button:not(.m-more), summary")].find((x) => !x.disabled && !x.closest(".m-hide, .m-search-bar, .m-search-none, .m-section-reset") && shown(x));
function searchBar(box) {
  const bar = el("div", "m-search-bar");
  const ic = el("span", "m-search-ic");
  ic.innerHTML = SEARCH_IC;
  const search = el("input", "m-search");
  Object.assign(search, { type: "search", placeholder: t("searchSettings"), value: query, spellcheck: false, autocomplete: "off" });
  search.setAttribute("aria-label", t("searchSettings"));
  search.setAttribute("aria-keyshortcuts", "Control+F /");
  search.title = t("searchClear");
  const count = el("span", "m-search-count");
  count.setAttribute("aria-hidden", "true");
  const kbd = el("kbd", "m-search-kbd", "/");
  kbd.setAttribute("aria-hidden", "true");
  // höchstens ein Durchlauf pro Bild: schnelles Tippen staut nichts auf
  let raf = 0;
  search.oninput = () => {
    query = search.value;
    if (!raf) raf = requestAnimationFrame(() => ((raf = 0), applySearch(box)));
  };
  search.onkeydown = (e) => {
    // Esc leert zuerst die Suche; erst das zweite Esc schließt das Fenster
    if (e.key === "Escape" && search.value) {
      e.preventDefault();
      e.stopPropagation();
      search.value = query = "";
      applySearch(box);
    } else if ((e.key === "Enter" || e.key === "ArrowDown") && search.value.trim()) {
      const f = firstHit(box);
      if (!f) return;
      e.preventDefault();
      f.focus();
      f.scrollIntoView({ block: "nearest" });
    }
  };
  bar.append(ic, search, count, kbd);
  return { bar, search };
}
function emptyState(box, search) {
  const none = el("div", "m-search-none m-hide");
  const ic = el("span", "m-search-ic");
  ic.innerHTML = SEARCH_IC;
  const clear = button(t("searchReset"), () => {
    search.value = query = "";
    applySearch(box);
    search.focus();
  });
  // 1.36.3: beim Filter „Von dir geändert“ ohne Suche steht stattdessen „Nichts geändert“ da (CSS: .is-changed)
  none.append(ic, el("b", "m-none-search", t("searchNone")), el("small", "m-none-search", t("searchNoneHint")), el("b", "m-none-changed", t("changedNone")), clear);
  return none;
}
// Strg + F oder „/“ springt ins Suchfeld, solange der Dialog offen ist (ein einziger Lauscher, er räumt sich selbst weg)
let findKeys = null;
function bindFind(box) {
  if (findKeys) document.removeEventListener("keydown", findKeys, true);
  findKeys = (e) => {
    if (!box.isConnected) {
      document.removeEventListener("keydown", findKeys, true);
      findKeys = null;
      return;
    }
    const typing = e.target?.matches?.("input:not([type=checkbox]):not([type=range]):not([type=radio]), textarea, select, [contenteditable]");
    const ctrlF = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyF";
    if (!ctrlF && !(e.key === "/" && !typing && !e.ctrlKey && !e.altKey && !e.metaKey)) return;
    if (!shown(box)) return;
    const s = box.querySelector(".m-search");
    if (!s) return;
    e.preventDefault();
    e.stopPropagation();
    s.focus();
    s.select();
  };
  document.addEventListener("keydown", findKeys, true);
}
/* ---------------------------------------------------------------- 1.36.3 Einstellungs-Rework */
// Statt dreizehn Klappgruppen untereinander: zehn kurze Seiten in einer gegliederten Leiste links (schmal: oben). Die Gruppen
// bleiben dieselben <details> (Suche, Rücksetzen, openSettings({ group }) und die Tests hängen daran), stehen aber offen
// als Karten auf ihrer Seite. Die Suche durchsucht alle Seiten; „Von dir geändert“ zeigt nur, was vom Standard abweicht.
const PAGES = [
  ["start", ["perf", "comfort", "fps"]],
  ["colours", ["colours", "builder"]],
  ["scene", ["cover", "background", "motion"]],
  ["lyrics", ["lyrics", "lyrPlay", "lyrSing"]],
  ["viz", ["viz", "vizLook"]],
  ["stage", ["party", "partyLight"]],
  ["moments", ["partyMoments", "partyWords"]],
  ["guests", ["partyCrowd", "partyPhones"]],
  ["extras", ["library", "overlay", "system"]],
  ["more", ["more"]],
];
const PAGE_KEY = { start: "nav_start", colours: "nav_colours", scene: "nav_scene", lyrics: "g_lyrics", viz: "g_viz", stage: "nav_stage", moments: "nav_moments", guests: "nav_guests", extras: "nav_extras", more: "g_more" };
// Überschriften in der Leiste: vor dieser Seite beginnt ein neuer Abschnitt
const PAGE_CAP = { colours: "nav_look", lyrics: "nav_immersive", stage: "g_party", extras: "Mirage" };
const PAGE_IC = {
  start: '<path d="M4 11.5 12 4l8 7.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  colours: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 1.9-1 1.4-2.1-.6-1.3.2-2.6 1.7-2.6h1.6a3.8 3.8 0 0 0 3.8-3.8C20.5 7.3 16.7 3.5 12 3.5z"/><circle cx="7.6" cy="11" r="1.1"/><circle cx="10.4" cy="7.4" r="1.1"/><circle cx="15" cy="7.6" r="1.1"/>',
  scene: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="9.7" r="1.7"/><path d="m4 17 5-4.5 3.5 3 3.5-3.5 4.5 4.5"/>',
  lyrics: '<path d="M4.5 6.5h15M4.5 12h9.5M4.5 17.5h12.5"/>',
  viz: '<path d="M5 19.5v-7M9.7 19.5v-15M14.3 19.5v-10M19 19.5v-5"/>',
  stage: '<path d="m12 3.5 2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
  moments: '<path d="M13 3 5.5 13.5H11L10 21l8-11h-6z"/>',
  guests: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.5-3.4 2.700-5.2 5.5-5.2s5 1.8 5.5 5.2"/><rect x="16" y="7" width="5" height="10" rx="1.4"/>',
  extras: '<path d="M9 3.5v4.5M15 3.5v4.5M6.5 8h11v3.2a5.5 5.5 0 0 1-11 0zM12 16.7v3.8"/>',
  more: '<path d="M12 4v10.5M7.5 10l4.5 4.5 4.5-4.5M5 20h14"/>',
  changed: '<path d="m4.5 19.5 1-4L15.8 5.2a2.1 2.1 0 0 1 3 3L8.5 18.5z"/><path d="m13.8 7.2 3 3"/>',
};
const navIc = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PAGE_IC[id]}</svg>`;
let page = "start", changedOnly = false;
const pageOf = (g) => (PAGES.find(([, gs]) => gs.includes(g)) || PAGES[0])[0];
const pageTitle = (id) => t(PAGE_KEY[id]);
// weicht ein Schlüssel vom Standard ab? (Werte wie Listen und Objekte über ihre JSON-Form verglichen)
const changedKey = (k) => k in DEFAULTS && JSON.stringify(cfg[k]) !== JSON.stringify(DEFAULTS[k]);
function unitChanged(els) {
  for (const e of els) {
    for (const x of [e, ...e.querySelectorAll("[data-key], [data-keys]")]) {
      const ks = [x.dataset?.key, ...(x.dataset?.keys || "").split(" ")];
      if (ks.some((k) => k && changedKey(k))) return true;
    }
  }
  return false;
}
function navBar(box) {
  const nav = el("nav", "m-nav");
  nav.setAttribute("aria-label", t("nav_label"));
  for (const [id] of PAGES) {
    if (PAGE_CAP[id]) nav.append(el("small", "m-nav-cap", t(PAGE_CAP[id])));
    const b = el("button", "m-nav-btn");
    b.type = "button";
    b.dataset.page = id;
    b.innerHTML = navIc(id) + "<span></span>";
    b.lastChild.textContent = pageTitle(id);
    b.onclick = () => showPage(box, id, true);
    nav.append(b);
  }
  const ch = el("button", "m-nav-btn m-nav-changed");
  ch.type = "button";
  ch.innerHTML = navIc("changed") + "<span></span><em class=\"m-nav-n\"></em>";
  ch.children[1].textContent = t("nav_changed");
  ch.setAttribute("aria-pressed", String(changedOnly));
  ch.onclick = () => {
    changedOnly = !changedOnly;
    ch.setAttribute("aria-pressed", String(changedOnly));
    applySearch(box);
    box.querySelector(".m-scroll").scrollTop = 0;
  };
  nav.append(el("i", "m-nav-sep"), ch);
  return nav;
}
// Seite zeigen; user: per Klick – dann gehen Suche und Filter weg, sonst sähe man die Seite nicht
function showPage(box, id, user) {
  page = id;
  for (const b of box.querySelectorAll(".m-nav-btn[data-page]")) {
    const on = b.dataset.page === id;
    b.classList.toggle("is-active", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  for (const p of box.querySelectorAll(".m-page")) p.classList.toggle("is-active", p.dataset.page === id);
  if (!user) return;
  const s = box.querySelector(".m-search");
  if (query || changedOnly) {
    query = "";
    if (s) s.value = "";
    changedOnly = false;
    box.querySelector(".m-nav-changed")?.setAttribute("aria-pressed", "false");
    applySearch(box);
  }
  const sc = box.querySelector(".m-scroll");
  if (sc) sc.scrollTop = 0;
  if (box.classList.contains("is-inline")) box.scrollIntoView({ block: "start" });
  clampHints(box);
}
// Seiten aus den fertigen Gruppen bauen (render ruft das am Ende)
function buildPages(cards) {
  const byId = new Map(cards.filter((c) => c.dataset?.group).map((c) => [c.dataset.group, c]));
  const notes = cards.filter((c) => !c.dataset?.group);
  for (const d of byId.values()) d.open = true;
  return PAGES.map(([id, gs]) => {
    const p = el("section", "m-page");
    p.dataset.page = id;
    p.setAttribute("aria-label", pageTitle(id));
    p.append(el("h2", "m-page-head", pageTitle(id)));
    p.append(...gs.map((g) => byId.get(g)).filter(Boolean));
    if (id === "more") p.append(...notes);
    return p;
  });
}
// alle offenen Einstellungs-Flächen (Fenster und Mirage-Reiter in Spotifys Einstellungen, 1.36.3): ein Schalter in der
// einen zeichnet auch die andere neu, sonst zeigte sie alte Werte. Nur schwach gehalten und bei jedem Aufbau
// aufgeräumt: ein geschlossenes Fenster (aus dem DOM entfernt) darf nicht samt seinen Tausenden Knoten hängen bleiben
const boxes = new Set();
function render(box) {
  // geschlossener Dialog: nichts neu aufbauen (setPreset/setPerf rufen das auch von außen)
  let known = false;
  for (const r of [...boxes]) {
    const b = r.deref();
    if (b === box) known = true;
    else if (!b || !b.isConnected) boxes.delete(r);
  }
  if (!known) boxes.add(new WeakRef(box));
  render.again = () => {
    for (const r of [...boxes]) {
      const b = r.deref();
      if (b?.isConnected) render(b);
      else boxes.delete(r);
    }
  };
  const kids = [];
  const { bar, search } = searchBar(box);
  const say = el("span", "m-sr m-search-say");
  say.setAttribute("role", "status");
  kids.push(bar, say, emptyState(box, search));

  // ---- Aussehen & Leistung: Presets, Energiesparen, Bildrate. Das Schnellmenü im Immersiv-Modus
  // (immersive.js, perfSection) zeigt dieselben Presets und dieselbe Energiespar-Wahl mit denselben Namen.
  // Ohne „Bereich zurücksetzen“: ein Preset-Klick ist selbst der Weg zurück.
  const order = Object.keys(COST);
  const presets = seg(order.map((k) => [k, t("preset_" + k)]), cfg.preset, (k) => setPreset(k));
  presets.classList.add("m-presets");
  [...presets.children].forEach((b, i) => presetFill(b, order[i]));
  kids.push(group(
    "perf",
    t("presetTitle"),
    true,
    // 1.35: „Automatisch“ misst den Rechner und stellt alles darunter selbst; ein Klick auf ein Preset stellt fest ein
    ...autoRows({ setPreset, again: () => render.again?.() }),
    field(t("presetPick"), t("presetHint"), presets, cfg.preset === "custom" && el("small", "m-note", t("presetCustom"))),
    field(t("eco"), t("ecoHint"), ecoSeg())
  ));
  // ---- Sicherheit & Komfort: Blitze und Bewegung – was andere Schalter still abschaltet (settingsdeps.js)
  kids.push(sectionReset(group("comfort", t("g_comfort"), true, toggle("noFlash"), calmSwitch())));
  // 1.36.4: Obergrenze der Bildrate
  const fpsPick = field(t("fpsMax"), t("fpsMaxHint"), keyed("fpsMax", seg(FPS_MAX.map((v) => [String(v), v + " fps"]), String(fpsMax()), (k) => {
    cfg.fpsMax = Number(k);
    save();
  })));
  kids.push(sectionReset(group("fps", t("fpsHead"), true, fpsPick, toggle("autoPerf"), toggle("partyQuietFps", () => {})), ["fpsMax"]));

  // ---- Schemata
  // ---- Schemata: oben in der Gruppe „Farben“ (früher frei zwischen den Gruppen)
  const pick = el("div", "m-schemes");
  pick.setAttribute("role", "group");
  for (const [name, sc] of Object.entries(SCHEMES)) {
    const b = el("button", "m-scheme");
    b.type = "button";
    b.setAttribute("aria-pressed", String(cfg.scheme === name));
    b.style.setProperty("--s-main", "#" + sc.main);
    b.style.setProperty("--s-a", "#" + sc.button);
    b.style.setProperty("--s-b", "#" + sc.notification);
    b.style.setProperty("--s-c", "#" + sc["button-active"]);
    // Name in der Schriftfarbe des Schemas: auf seiner eigenen Fläche immer lesbar (hell wie dunkel)
    b.style.setProperty("--s-text", "#" + sc.text);
    b.innerHTML = `<span class="m-sw${name === "Mirage" ? " is-live" : ""}"><i></i><i></i><i></i></span><span></span>`;
    b.lastChild.textContent = name;
    b.onclick = () => {
      selectScheme(name);
      render(box);
    };
    if (!BUILT_IN.includes(name)) {
      const x = el("span", "m-scheme-del", "×");
      x.title = t("schemeDelete");
      x.setAttribute("aria-hidden", "true");
      b.setAttribute("aria-label", t("schemeDeleteKey").replace("{s}", () => name));
      b.setAttribute("aria-keyshortcuts", "Delete");
      b.onkeydown = (e) => e.key === "Delete" && x.click();
      x.onclick = (e) => {
        e.stopPropagation();
        // löschen lässt sich nicht zurücknehmen, und das kleine × liegt mitten im Schema-Knopf: einmal nachfragen
        if (!confirm(t("schemeDelete") + ": " + name + "?")) return;
        delete cfg.customSchemes[name];
        delete SCHEMES[name];
        if (cfg.scheme === name) cfg.scheme = "Mirage";
        save();
        refreshColors();
        render(box);
      };
      b.append(x);
    }
    pick.append(b);
  }

  // ---- Farben dieses Songs / dieser Playlist
  const item = currentItem();
  const album = albumUri(item), ctx = contextUri();
  const tools = el("div", "m-actions");
  if (album && current) {
    const pinned = !!cfg.pinned[album];
    tools.append(
      button(t(pinned ? "unpinAlbum" : "pinAlbum"), () => {
        if (pinned) delete cfg.pinned[album];
        else cfg.pinned[album] = current.map((c) => [...c]);
        save();
        notify(t(pinned ? "unpinnedAlbum" : "pinnedAlbum"));
        render(box);
      })
    );
  }
  if (ctx) {
    const own = cfg.playlistSchemes[ctx];
    tools.append(
      button(own ? t("playlistSchemeOff").replace("{s}", () => own) : t("playlistSchemeOn").replace("{s}", () => cfg.scheme), () => {
        if (own) delete cfg.playlistSchemes[ctx];
        else cfg.playlistSchemes[ctx] = cfg.scheme;
        save();
        refreshColors();
        render(box);
      })
    );
  }
  const schemeField = field(t("scheme"), t("schemeHint"), pick, tools.childElementCount && tools);

  // ---- Gruppen
  preloadFonts();
  const fontSeg = seg(Object.keys(FONTS).map((k) => [k, t("font_" + k)]), FONTS[cfg.font] ? cfg.font : "outfit", (k) => {
    cfg.font = k;
    save();
    applyFont();
  });
  Object.keys(FONTS).forEach((k, i) => (fontSeg.children[i].style.fontFamily = stackOf(k)));
  kids.push(sectionReset(group("colours", t("g_colours"), true, schemeField, toggle("dynamic", refreshColors), toggle("freeze", refreshColors), field(t("font"), t("fontHint"), fontSeg)), ["font"], refreshColors));
  kids.push(sectionReset(
    group(
      "background",
      t("g_background"),
      false,
      toggle("particles"),
      toggle("beat"),
      toggle("grain"),
      range("bright", 40, 160, 1, " %", () => {
        root.style.setProperty("--m-bright", String(cfg.bright / 100));
        root.classList.toggle("mirage-bright-adjust", cfg.bright !== 100);
      }),
      toggle("glass"),
      // die Unschärfe wirkt nur mit echtem Glas: darunter eingerückt, ohne Glas gesperrt
      sub("glass", range("blur", 0, 60, 1, " px", () => root.style.setProperty("--m-blur", cfg.blur + "px")))
    )
  ));
  // 1.36: „Cover als“ (vorher der Schalter „Vinyl-Cover“): das kleine Cover als Bild, CD oder Platte, darunter, ob das
  // große im Immersiv-Modus mitmacht (disc.js) – gesperrt, solange das Cover ein Bild bleibt
  const discPick = field(t("coverStyle"), t("coverStyleHint"), keyed("coverStyle", seg(["cover", "cd", "vinyl"].map((k) => [k, t("coverStyle_" + k)]), cfg.coverStyle, (k) => {
    cfg.coverStyle = k;
    save();
    applySettings();
    immersive.refresh();
    render.again?.();
  })));
  const discIm = subIf("coverStyle", cfg.coverStyle !== "cover", t("coverStyle_cd") + " / " + t("coverStyle_vinyl"), toggle("coverImmersive", () => immersive.refresh()), toggle("discArt", () => (applySettings(), immersive.refresh())));
  // 1.36.3: Cover und Scheibe als eigene Karte (vorher mitten in „Bewegung“)
  kids.push(sectionReset(group("cover", t("g_cover"), false, discPick, discIm), ["coverStyle"], () => (applySettings(), immersive.refresh())));
  kids.push(sectionReset(group("motion", t("g_motion"), false, toggle("cascade"), toggle("tilt"), toggle("burst"))));
  // Liedtext in drei Karten: wie er aussieht, wie er sich bewegt, mitsingen und übersetzen
  const lyrAfter = () => immersive.reloadLyrics();
  kids.push(sectionReset(
    group(
      "lyrics",
      t("c_lyrLook"),
      true,
      range("lyrSize", 70, 150, 5, " %", () => immersive.styleLyrics()),
      range("lyrGap", 60, 200, 10, " %", () => immersive.styleLyrics()),
      toggle("karaoke", lyrAfter),
      // [duet 1.27] Duett-Stimmen farbig (nur Farbe, kein Neuaufbau)
      toggle("lyrVoices", () => immersive.styleLyrics())
    ), null, lyrAfter
  ));
  kids.push(sectionReset(
    group(
      "lyrPlay",
      t("c_lyrPlay"),
      true,
      // i-playful: verspielter Stil (baut den Text neu auf – die Wörter brauchen dann eigene Elemente)
      toggle("lyrPlayful", lyrAfter),
      // [1.35] Handschrift nach Genre (lyrichand.js): plant den laufenden Song neu, gemalt wird ab der nächsten Zeile
      sub("lyrPlayful", playLevel(), toggle("lyrGenre", () => immersive.styleLyrics()))
    ), null, lyrAfter
  ));
  kids.push(sectionReset(
    group(
      "lyrSing",
      t("c_lyrSing"),
      true,
      singAlongPick(),
      toggle("translate", lyrAfter),
      toggle("romanize", lyrAfter),
      range("syncOffset", -400, 400, 10, " ms", null, (v) => (v > 0 ? "+" : "") + v + " ms")
    ), null, lyrAfter
  ));
  const viz = [
    ["bars", t("viz_bars")], ["wave", t("viz_wave")], ["dots", t("viz_dots")],
    ["particles", t("viz_particles")], ["line", t("viz_line")], ["bottom", t("viz_bottom")], ["tunnel", t("viz_tunnel")],
    ["galaxy", t("viz_galaxy")], ["mountains", t("viz_mountains")], ["scope", t("viz_scope")], ["shatter", t("viz_shatter")],
    // 1.27 views
    ["wavefield", t("viz_wavefield")], ["coverdust", t("viz_coverdust")],
  ];
  const vizSeg = seg(viz, cfg.vizStyle, (k) => {
    cfg.vizStyle = k;
    save();
  });
  vizSeg.dataset.key = "vizStyle";
  kids.push(sectionReset(
    group(
      "viz",
      t("c_vizView"),
      false,
      // 1.35: der Immersiv-Modus wählt die passende Ansicht selbst (autoview.js)
      toggle("autoView", () => immersive.autoView?.(cfg.autoView)),
      // einschalten schaltet Canvas auch in Spotify ein (sonst liefert Spotify für jeden Song „kein Canvas“)
      toggle("canvas", () => (cfg.canvas ? enableSpotifyCanvas().finally(() => immersive.refresh()) : immersive.refresh())),
      // Ausschnitt aufs Motiv (Standard aus; Bildanalyse bleibt am Rechner)
      sub("canvas", toggle("canvasFocus", () => immersive.refresh()))
    ), null, () => immersive.refresh()
  ));
  kids.push(sectionReset(
    group(
      "vizLook",
      t("c_vizLook"),
      true,
      field(t("vizSection"), t("vizSectionHint"), vizSeg),
      range("vizBars", 48, 180, 12, ""),
      range("vizHeight", 50, 200, 10, " %"),
      range("vizSmooth", 1, 10, 1, ""),
      // 1.36: vier Schalter ohne Hinweis als eine Zeile mit Schaltknöpfen (jeder Knopf sein eigener Schlüssel)
      chips("vizFx", ["vizGlow", "vizRings", "vizMirror", "vizSpin"]),
      toggle("mixInstruments", () => {})
    ), ["vizStyle"], () => immersive.refresh()
  ));
  // ---- Party-Modus: eine eigene Gruppe, darin nach Thema geordnet
  kids.push(sectionReset(
    group(
      "party",
      t("g_party"),
      false,
      field(t("ps_style"), t("partySectionHint"), select(
        [["", [["auto", t("party_auto")]]], ...Object.entries(FAMILIES).map(([f, keys]) => [t("fam_" + f), keys.map((k) => [k, t("party_" + k)])])],
        cfg.partyStyle,
        (k) => {
          cfg.partyStyle = k;
          save();
          immersive.refresh();
        },
        [t("partyFind"), t("partyFindNone")]
      )),
      field(t("partyLevel"), t("partyLevelHint"), keyed("partyLevel", seg([1, 2, 3, 4, 5].map((n) => [n, t("partyLevel" + n)]), cfg.partyLevel, (k) => {
        cfg.partyLevel = k;
        save();
      }))),
      field(t("partyVenue"), null, seg(["auto", "club", "warehouse", "cellar", "jazzbar", "pub", "neon", "rooftop", "festival", "forest", "desert", "stadium", "beach", "skihut", "space", "cathedral", "hall", "home"].map((k) => [k, t("venue_" + k)]), cfg.partyVenue, (k) => {
        cfg.partyVenue = k;
        save();
      })),
      // 1.35: 3D-Tiefe der Bühne (aus ab Werk, Beta); auch als Kachel im Menü „Mehr“ der Party
      toggle("party3d", () => {}),
      // Kamera der 3D-Tiefe: die Musik führt, nur ruhig, oder nur von Hand
      sub("party3d", field(t("party3dCam"), t("party3dCamHint"), seg(["auto", "calm", "off"].map((k) => [k, t("party3dCam_" + k)]), cfg.party3dCam || "auto", (k) => {
        cfg.party3dCam = k;
        save();
      }))),
      toggle("partyIdle", () => {})
    ), ["partyStyle", "partyLevel", "partyVenue"], () => (immersive.reloadLyrics(), immersive.refresh(), window.dispatchEvent(new Event("mirage:wishes")))
  ));
  // 1.36.3: die Party in Karten nach Thema (vorher eine Gruppe mit Zwischentiteln); jede Karte setzt nur sich zurück
  const partyCard = (id, title, ...rows) => kids.push(sectionReset(group(id, title, false, ...rows), null, () => (immersive.reloadLyrics(), immersive.refresh(), window.dispatchEvent(new Event("mirage:wishes")))));
  partyCard("partyLight", t("ps_light"),
      // 1.36: verwandte Schalter zusammengelegt (multi/choice schreiben mehrere Schlüssel, der Party-Code liest weiter
      // jeden einzeln). „Keine Blitze“ sperrt „Blitze“ ganz (alle drei Schlüssel hängen daran, settingsdeps.js).
      multi("mgLights", ["partyRig", "partyLasers", "partyMelody"], () => {}),
      choice("mgFlash", ["partyFlash", "partyStrobe", "partyFlashStorm"], [["off", [false, false, false]], ["soft", [true, false, false]], ["full", [true, true, true]]]),
      multi("partyFx", ["partyFx", "partyFog", "partyDrones"], () => {}),
      choice("mgCam", ["partyFraming", "partyZoom"], [["still", [false, false]], ["calm", [true, false]], ["lively", [true, true]]]),
      multi("mgBlend", ["partyBlend", "partyDJ"], () => {}),
      // am Klang erkennen (instrSound) gehört zur Instrument-Erkennung: ein Schalter für beide
      multi("partyInstruments", ["partyInstruments", "instrSound"], () => {}, true)
  );
  partyCard("partyMoments", t("ps_moments"),
      multi("mgDrama", ["partyDirector", "partySlowmo", "partyShatter"], () => {}),
      toggle("partyHype", () => immersive.reloadLyrics()),
      toggle("partyUnsynced", () => immersive.reloadLyrics())
  );
  partyCard("partyWords", t("c_words"),
      toggle("partyWords", () => immersive.reloadLyrics()),
      field(t("partyExplicit"), t("partyExplicitHint"), seg(["on", "soft", "off"].map((k) => [k, t("partyExplicit_" + k)]), cfg.partyExplicit || "on", (k) => {
        cfg.partyExplicit = k;
        save();
      })),
      // [1.35] Erwachsenen-Modus (18+): Einschalten nur mit Bestätigung (adultui.js)
      adultRow(() => (immersive.reloadLyrics(), render.again?.())),
      // eigene Wörter (adultownui.js): gesperrt, solange der Modus aus ist
      adultOwnRow(() => immersive.reloadLyrics())
  );
  partyCard("partyCrowd", t("ps_crowd"),
      toggle("partyCrowd", () => {}),
      sub("partyCrowd", toggle("partyHandsUp", () => {})),
      multi("mgJam", ["partyJamLight", "partyJam"], () => {})
  );
  partyCard("partyPhones", t("ps_extras"),
      toggle("partyLive", () => cfg.partyLive && live.prepare()),
      // alles, was über die Handys läuft (Wünsche, Reaktionen, Fotos, Lichtwelle), gibt es nur mit dem Live-Link
      sub(
        "partyLive",
        livePanel(),
        toggle("partyWishes", () => window.dispatchEvent(new Event("mirage:wishes"))),
        wishRules(),
        toggle("partyReacts", () => {}),
        // ausgeschaltet: wartende und gezeigte Fotos sofort vergessen
        toggle("partyPhotos", () => cfg.partyPhotos || live.clearPhotos()),
        field(t("partyWave"), t("partyWaveHint"), seg([[0, t("waveOff")], [1, t("waveSeq")], [2, t("waveGroups")]], cfg.partyWave || 0, (k) => {
          cfg.partyWave = k;
          save();
        }))
      ),
      // „Party-Rückblick“ und „Party auf anderem Bildschirm“ sind keine Schalter mehr: das Menü „Mehr“ bietet sie
      // immer an (config.js setzt beide fest auf an); das Kantenlicht steht jetzt unter „Overlay“
  );

  // ---- Schema-Baukasten
  const builder = el("div", "m-builder");
  const picks = {};
  const base = SCHEMES[cfg.scheme] || SCHEMES.Mirage;
  for (const [k, init] of [["base", base.main], ["accent", base.button], ["deep", base.notification], ["light", base["button-active"]]]) {
    const lab = el("label", "m-color");
    const inp = el("input");
    inp.type = "color";
    inp.value = "#" + init;
    picks[k] = inp;
    lab.append(inp, el("span", "", t("c_" + k)));
    builder.append(lab);
  }
  const nameIn = el("input", "m-text");
  nameIn.placeholder = t("schemeName");
  nameIn.maxLength = 24;
  const codeIn = el("input", "m-text");
  codeIn.placeholder = t("schemeCodeHint");
  nameIn.setAttribute("aria-label", nameIn.placeholder);
  codeIn.setAttribute("aria-label", codeIn.placeholder);
  const saveScheme = (name, colors) => {
    const sc = buildScheme(colors);
    if (!sc) return notify(t("badCode"), true);
    SCHEMES[name] = sc;
    cfg.customSchemes[name] = sc;
    cfg.scheme = name;
    cfg.dynamic = false;
    save();
    refreshColors();
    render(box);
  };
  const colorsNow = () => Object.fromEntries(Object.entries(picks).map(([k, i]) => [k, i.value.slice(1).toUpperCase()]));
  // Name mit Speichern und Weitergeben in einer Zeile, darunter der Code eines anderen Schemas mit Laden
  const bActions = el("div", "m-inline");
  const bImport = el("div", "m-inline");
  bActions.append(
    nameIn,
    button(t("schemeSave"), () => {
      const name = nameIn.value.trim().slice(0, 24);
      if (!name || BUILT_IN.includes(name)) return notify(t("schemeNameTaken"), true);
      saveScheme(name, colorsNow());
    }, "is-primary"),
    button(t("schemeCopy"), async () => {
      const code = encode("MIRAGE-SCHEME:", { name: nameIn.value.trim() || nameIn.placeholder, colors: colorsNow() });
      try { await navigator.clipboard.writeText(code); notify(t("copied")); } catch { codeIn.value = code; }
    })
  );
  bImport.append(
    codeIn,
    button(t("schemeImport"), () => {
      const d = decode("MIRAGE-SCHEME:", codeIn.value);
      // nur vollständige Codes mit echten Hex-Farben: die Werte landen in einem Stylesheet (config.js, applyScheme)
      if (!d || typeof d !== "object" || !["base", "accent", "deep", "light"].every((k) => isHex(d.colors?.[k]))) return notify(t("badCode"), true);
      const given = (typeof d.name === "string" ? d.name.trim() : "") || nameIn.placeholder;
      const name = (BUILT_IN.includes(given) ? given.slice(0, 22) + " 2" : given).slice(0, 24);
      saveScheme(name, d.colors);
    })
  );
  kids.push(group("builder", t("g_builder"), false, builder, bActions, bImport));

  // ---- Overlay: Status + passender Installer für dieses System
  const os = String(S.Platform?.operatingSystem || navigator.platform || "").toLowerCase();
  const file = /win/.test(os) ? "Mirage-Overlay-Setup.exe" : /mac|osx|darwin/.test(os) ? "Mirage-Overlay.dmg" : "Mirage-Overlay.AppImage";
  const ovOn = bridge.connected();
  const ovState = el("small", "m-status " + (ovOn ? "is-on" : "is-off"), t(ovOn ? "overlayConnected" : "overlayMissing"));
  const ovRow = el("div", "m-actions");
  ovRow.append(
    button(t("overlayDownload"), () => window.open(`https://github.com/Passimoritz/spicetify-mirage/releases/latest/download/${file}`, "_blank"), "is-primary"),
    button(t("overlayAllDownloads"), () => window.open("https://github.com/Passimoritz/spicetify-mirage/releases/latest", "_blank"))
  );
  // ---- Bibliothek: Tempo/Tonart in Titellisten · Dubletten-Suche sitzt im Rechtsklick-Menü der Playlists
  kids.push(group("library", t("g_library"), false, toggle("libBpm", () => bpm.refresh()), el("small", "m-note", t("libDupNote"))));
  const ovBox = el("div", "m-row m-field");
  ovBox.append(ovState, ovRow);
  // Kantenlicht der Party braucht die Overlay-App: eingerückt unter ihrem Schalter (vorher in der Party-Gruppe)
  kids.push(group("overlay", t("g_overlay"), false, toggle("overlay"), sub("overlay", toggle("partyEdge", () => {})), ovBox));
  // ---- System: was Mirage aus dem Netz holt und wie es sich selbst repariert
  kids.push(sectionReset(
    group(
      "system",
      t("g_system"),
      false,
      el("small", "m-note m-intro", t("systemNote")),
      toggle("remoteFix", () => refreshRemote(true)),
      toggle("onlineLyrics", () => immersive.reloadLyrics()),
      toggle("partyOnline", () => immersive.refresh()),
      // lokale Dateien (localfiles.js): online ergänzen an/aus, und alles Gemerkte wieder vergessen
      toggle("localOnline", () => localFiles.refresh()),
      localForget()
    ), null, () => (refreshRemote(true), immersive.reloadLyrics(), immersive.refresh(), localFiles.refresh())
  ));

  // ---- Teilen, Sichern, Hilfe
  const foot = el("div", "m-actions");
  const dataIn = el("input", "m-text");
  dataIn.placeholder = t("settingsCodeHint");
  dataIn.setAttribute("aria-label", dataIn.placeholder);
  foot.append(
    button(t("shareNow"), () => nowPlayingCard()),
    button(t("shareWeek"), () => weekCard()),
    button(t("shareMonth"), () => monthCard()),
    button(t("exportSettings"), async () => {
      const code = encode("MIRAGE-SETTINGS:", cfg);
      try { await navigator.clipboard.writeText(code); notify(t("copied")); } catch { dataIn.value = code; }
    }),
    button(t("importSettings"), () => {
      const d = cleanSettings(decode("MIRAGE-SETTINGS:", dataIn.value));
      if (!d) return notify(t("badCode"), true);
      Object.assign(cfg, d);
      migrateCalm(cfg, d);
      migrateVinyl(cfg, d);
      migrateMenus(cfg);
      for (const [n, sc] of Object.entries(cfg.customSchemes || {})) if (!BUILT_IN.includes(n)) SCHEMES[n] = sc;
      save();
      refreshColors();
      render(box);
    }),
    // dieselbe Sicherung als Datei (z. B. für einen zweiten PC)
    button(t("saveFile"), () => {
      const a = el("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ mirage: VERSION, settings: cfg }, null, 2)], { type: "application/json" }));
      a.download = `mirage-settings-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 2000);
      notify(t("fileSaved"));
    }),
    button(t("loadFile"), () => {
      const f = el("input");
      f.type = "file";
      f.accept = "application/json,.json";
      f.onchange = async () => {
        let d = null;
        try {
          d = cleanSettings(JSON.parse(await f.files[0].text())?.settings);
        } catch {}
        if (!d) return notify(t("badCode"), true);
        Object.assign(cfg, d);
        migrateCalm(cfg, d);
        migrateVinyl(cfg, d);
        migrateMenus(cfg);
        for (const [n, sc] of Object.entries(cfg.customSchemes || {})) if (!BUILT_IN.includes(n)) SCHEMES[n] = sc;
        save();
        refreshColors();
        render(box);
        notify(t("fileLoaded"));
      };
      f.click();
    }),
    button(t("tourAgain"), () => {
      S.PopupModal?.hide?.();
      tour();
    }),
    button(t("diagnostics"), async () => {
      try { await navigator.clipboard.writeText(diagnostics()); notify(t("copied")); } catch { dataIn.value = diagnostics(); }
    }),
    // vorausgefülltes Issue auf GitHub: Versionen und Diagnose sind schon eingetragen
    button(t("reportBug"), () => window.open(reportUrl(), "_blank")),
    button(t("reset"), () => {
      if (!confirm(t("resetConfirm"))) return;
      resetSettings();
      refreshColors();
      render(box);
    }, "is-danger")
  );
  // statt einer Wand aus elf Knöpfen: Teilen · Sichern (mit dem Code-Feld) · Hilfe, Zurücksetzen allein am Ende
  const fb = [...foot.children];
  const rowOf = (from, to, cls = "m-actions") => {
    const r = el("div", cls);
    r.append(...fb.slice(from, to));
    return r;
  };
  kids.push(group(
    "more",
    t("g_more"),
    false,
    field(t("moreShare"), null, rowOf(0, 3)),
    field(t("moreBackup"), null, rowOf(3, 7), dataIn),
    field(t("moreHelp"), null, rowOf(7, 10)),
    rowOf(10, 11, "m-actions m-danger")
  ));

  kids.push(el("small", "m-note", t("tip")), el("small", "m-note m-version", `Mirage ${VERSION}`));

  const hadFocus = document.activeElement?.classList.contains("m-search");
  // Tastaturfokus merken: ein Schalter baut alles neu, das fokussierte Element verschwindet dabei. Ohne das fiele
  // der Fokus auf <body> – hinter das Fenster, und nach jedem Umschalten ginge es mit Tab wieder von vorn los.
  const FOCUSABLE = "input, select, button, summary, textarea, a[href]";
  const act = document.activeElement;
  const refocus = !hadFocus && act && box.contains(act)
    ? { key: act.dataset.key, preset: act.dataset.preset, calm: act.dataset.calm, i: [...box.querySelectorAll(FOCUSABLE)].indexOf(act) }
    : null;
  // Suchleiste fest oben, alles andere in einem eigenen Bildlauf-Bereich darunter: so braucht die Leiste keine
  // eigene Fläche (früher ein Kasten mit harten Ecken über dem getönten Fenster-Hintergrund). Der Bereich bleibt
  // über Neuaufbauten derselbe, und die Bildlauf-Stelle bleibt erhalten (ein Schalter baut alles neu).
  const scroll = box.querySelector(":scope > .m-scroll") || el("div", "m-scroll");
  const at = scroll.scrollTop;
  const [barEl, sayEl, noneEl, ...cards] = kids;
  scroll.replaceChildren(noneEl, ...buildPages(cards));
  box.classList.add("m-studio");
  box.replaceChildren(navBar(box), barEl, sayEl, scroll);
  showPage(box, page);
  bindFind(box);
  labelControls(box);
  // 1.35 Automatik: „Auto“ an den Schaltern, die sie gerade stellt
  decorate(box, () => render.again?.());
  applySearch(box);
  if (hadFocus) search.focus();
  // Neuaufbau: Gruppen genau so wie vorher – auch die von Haus aus offenen bleiben zu, wenn man sie zugeklappt hat
  if (refocus) {
    const pick = (sel) => {
      const x = sel && box.querySelector(sel);
      return x?.matches(FOCUSABLE) && !x.disabled ? x : null;
    };
    const again =
      pick(refocus.key && `[data-key="${CSS.escape(refocus.key)}"]`) ||
      pick(refocus.preset && `[data-preset="${CSS.escape(refocus.preset)}"]`) ||
      pick(refocus.calm && "[data-calm]") ||
      box.querySelectorAll(FOCUSABLE)[refocus.i];
    again?.focus({ preventScroll: true });
  }
  if (at) scroll.scrollTop = at;
}

// Fokus im Fenster halten und beim Schließen dorthin zurückgeben, wo er vorher war. Spotifys Fenster macht das
// in der Regel selbst – das hier greift nur, wenn es das nicht tut, und stört sonst nicht.
// zugeklappte Gruppen haben in Chromium weiter ein Layout (content-visibility), sind aber nicht erreichbar
const shown = (x) => (x.checkVisibility ? x.checkVisibility({ visibilityProperty: true }) : x.getClientRects().length > 0);
function modalFocus(box, from) {
  let dlg = null;
  const trap = (e) => {
    if (e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
    const list = [...dlg.querySelectorAll("button, a[href], input, select, textarea, summary, [tabindex]")].filter((x) => !x.disabled && x.tabIndex >= 0 && shown(x));
    const first = list[0], last = list[list.length - 1], cur = document.activeElement;
    const out = !dlg.contains(cur) || !list.includes(cur);
    if (!first || !(out || cur === (e.shiftKey ? first : last))) return;
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  };
  const mo = new MutationObserver(() => check());
  const check = () => {
    if (box.isConnected) {
      if (dlg) return;
      dlg = box.closest('[role="dialog"], .GenericModal') || box;
      dlg.addEventListener("keydown", trap);
      return;
    }
    if (!dlg) return;
    mo.disconnect();
    dlg.removeEventListener("keydown", trap);
    if (from?.isConnected && (!document.activeElement || document.activeElement === document.body)) from.focus();
  };
  mo.observe(document.body, { childList: true, subtree: true });
  check();
  // Fenster kam nie: nicht ewig lauschen
  setTimeout(() => !dlg && mo.disconnect(), 4000);
}
// Gruppen des Dialogs, in dieser Reihenfolge (data-group der <details>). Neue Schalter gehören in genau eine davon:
//   perf · comfort · fps            Presets und Energiesparen, Sicherheit & Komfort, Bildrate
//   colours · background · cover · motion
//   lyrics · lyrPlay · lyrSing      Liedtext: Darstellung, Stil, Mitsingen & Übersetzen
//   viz · vizLook                   Ansicht & Canvas-Videos, der Visualizer selbst
//   party · partyLight · partyMoments · partyWords · partyCrowd · partyPhones
//   builder · library · overlay
//   system      Selbstreparatur und alles, was online nachschlägt
//   more        Teilen, Sichern & Hilfe
const GROUPS = ["perf", "comfort", "fps", "colours", "background", "cover", "motion", "lyrics", "lyrPlay", "lyrSing", "viz", "vizLook", "party", "partyLight", "partyMoments", "partyWords", "partyCrowd", "partyPhones", "builder", "library", "overlay", "system", "more"];
// Einstellungen öffnen; openSettings({ group: "party" }) klappt die Gruppe auf und scrollt zu ihr
// (für die Zeile „Alle Einstellungen …“ im Menü „Mehr“ des Immersiv-Modus). Unbekannte Gruppe: wie ohne.
// Als Menü-Callback bekommt die Funktion Spotifys Menüeintrag – darum nur ein Objekt mit Text in group zählt.
function openSettings(opts) {
  const want = opts && typeof opts.group === "string" && GROUPS.includes(opts.group) ? opts.group : null;
  const from = document.activeElement;
  if (want) page = pageOf(want);
  const box = el("div", "mirage-settings");
  render(box);
  watchHints(box);
  S.PopupModal.display({ title: "Mirage", content: box, isLarge: true });
  modalFocus(box, from);
  if (!want) return;
  const d = box.querySelector(`details[data-group="${want}"]`);
  if (!d) return;
  d.open = true;
  // erst nach dem Einhängen ins Fenster hat die Gruppe eine Lage
  requestAnimationFrame(() => {
    if (!d.isConnected) return;
    d.scrollIntoView({ block: "start" });
    d.querySelector("summary")?.focus({ preventScroll: true });
  });
}

// erster Start: kurz zeigen, wo alles ist
function welcome() {
  const KEY = "mirage:welcomed";
  try {
    if (localStorage.getItem(KEY)) return;
    localStorage.setItem(KEY, VERSION);
  } catch { return; }
  setTimeout(() => tour(true), 5000);
}
// 1.35: wer Mirage schon hatte, bekommt „Automatisch“ einmal angeboten (autoui.js) – umgestellt wird nur auf Wunsch
const offerAuto = () => introNote();
// Einführung beim ersten Start: vier kurze Schritte – Farben, Immersiv-Modus, Party, Einstellungen.
// Später jederzeit wieder unter „Teilen, sichern & Hilfe“.
const TOUR = [
  ["tour1t", "tour1"],
  ["tour2t", "tour2", () => immersive.open()],
  ["tour3t", "tour3", () => (immersive.open(), immersive.setMode("party", true))],
  ["tour4t", "tour4", () => openSettings()],
];
// auto = von selbst beim ersten Start: dann nimmt die Karte niemandem den Fokus weg (wer gerade tippt, drückte sonst
// versehentlich „Weiter“), sie wird nur leise angesagt. Von Hand geöffnet springt der Fokus hinein.
function tour(auto) {
  document.querySelector(".mirage-welcome")?.remove();
  const box = el("div", "mirage-welcome");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", t("welcomeTitle"));
  if (auto === true) box.setAttribute("aria-live", "polite");
  const from = document.activeElement;
  let i = 0;
  const end = () => {
    const had = box.contains(document.activeElement);
    box.remove();
    if (had && from?.isConnected) from.focus();
    coachLater();
  };
  box.onkeydown = (e) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    end();
  };
  const draw = () => {
    const [tk, k, act] = TOUR[i];
    const dots = el("div", "m-dots");
    dots.setAttribute("aria-hidden", "true");
    TOUR.forEach((_, j) => dots.append(el("i", j === i ? "is-on" : "")));
    const row = el("div", "m-actions");
    if (act) row.append(button(t(k + "Try"), () => { box.remove(); act(); coachLater(); }));
    row.append(
      i < TOUR.length - 1 ? button(t("tourNext"), () => { i++; box.removeAttribute("aria-live"); draw(); }, "is-primary") : button(t("tourDone"), end, "is-primary"),
      button("×", end, "m-close")
    );
    const close = row.querySelector(".m-close");
    close.title = close.ariaLabel = t("k_close");
    box.replaceChildren(el("small", "m-kick", `${i + 1} / ${TOUR.length}`), el("b", "", t(tk)), el("span", "", t(k)), dots, row);
    if (auto !== true || i > 0) box.querySelector(".is-primary")?.focus();
  };
  document.body.append(box);
  // erst einhängen, dann füllen: nur so sagt ein Screenreader den ersten Schritt an
  if (auto === true) setTimeout(draw, 150);
  else draw();
}

// Wegweiser nach der Einführung (einmal im Leben): drei kurze Hinweise direkt an den echten Knöpfen –
// Immersiv-Knopf, Party, Profilmenü mit den Einstellungen. Erst wenn nichts anderes offen ist (Immersiv-Modus,
// Einstellungen, Einführungskarte); fehlt ein Knopf (andere Spotify-Version), steht der Hinweis ohne Pfeil in der Ecke.
// Gemerkt wird schon beim Erscheinen: nach Überspringen, Fertig oder Neustart kommt er nie wieder.
const COACH_KEY = "mirage:coach";
const ORB = ".m-orb-btn";
const PROFILE = '[data-testid="user-widget-link"], .main-userWidget-box, .main-topBar-avatarButton';
const COACH = [
  ["coach1t", "coach1", ORB],
  ["coach2t", "coach2", ORB],
  ["coach3t", "coach3", PROFILE],
];
let coachWait = 0;
function coachLater() {
  try {
    if (localStorage.getItem(COACH_KEY)) return;
  } catch { return; }
  clearTimeout(coachWait);
  const t0 = Date.now();
  (function check() {
    const busy = immersive.isOpen() || document.querySelector(".mirage-settings, .mirage-welcome, .mirage-coach") || document.hidden;
    // nach zwei Minuten voller Beschäftigung: beim nächsten Start der Einführung eben nicht – nicht ewig lauern
    if (busy) return Date.now() - t0 < 120e3 && (coachWait = setTimeout(check, 700));
    coachWait = setTimeout(() => !immersive.isOpen() && !document.querySelector(".mirage-settings, .mirage-welcome") && coach(), 600);
  })();
}
function coach() {
  try {
    if (localStorage.getItem(COACH_KEY)) return;
    localStorage.setItem(COACH_KEY, VERSION);
  } catch { return; }
  const ring = el("div", "m-coach-ring");
  ring.setAttribute("aria-hidden", "true");
  const card = el("div", "mirage-coach");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "false");
  card.setAttribute("aria-label", t("welcomeTitle"));
  const from = document.activeElement;
  let i = 0, target = null;
  const place = () => {
    const vw = innerWidth, vh = innerHeight, r = target?.isConnected ? target.getBoundingClientRect() : null;
    const ok = r && r.width > 0 && r.bottom > 0 && r.top < vh;
    card.classList.toggle("is-free", !ok);
    ring.hidden = !ok;
    if (!ok) {
      card.style.removeProperty("left");
      card.style.removeProperty("top");
      return;
    }
    const pad = 6;
    Object.assign(ring.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    const w = card.offsetWidth, h = card.offsetHeight, gap = 16;
    const below = r.bottom + gap + h < vh - 8;
    const x = Math.max(12, Math.min(vw - w - 12, r.left + r.width / 2 - w / 2));
    const y = below ? r.bottom + gap : Math.max(12, r.top - gap - h);
    card.classList.toggle("is-above", !below);
    card.style.left = x + "px";
    card.style.top = y + "px";
    card.style.setProperty("--ax", Math.max(18, Math.min(w - 18, r.left + r.width / 2 - x)) + "px");
  };
  let raf = 0;
  const onResize = () => !raf && (raf = requestAnimationFrame(() => ((raf = 0), place())));
  const end = () => {
    removeEventListener("resize", onResize);
    document.removeEventListener("keydown", onKey, true);
    const had = card.contains(document.activeElement);
    card.remove();
    ring.remove();
    if (had && from?.isConnected) from.focus();
  };
  const onKey = (e) => {
    if (e.key !== "Escape" || !card.isConnected) return;
    e.stopPropagation();
    end();
  };
  const draw = () => {
    const [tk, k, sel] = COACH[i];
    target = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length) || null;
    const row = el("div", "m-actions");
    const last = i === COACH.length - 1;
    row.append(
      button(t("coachSkip"), end, "m-coach-skip"),
      button(last ? t("tourDone") : t("tourNext"), () => (last ? end() : (i++, draw())), "is-primary")
    );
    card.replaceChildren(el("small", "m-kick", `${i + 1} / ${COACH.length}`), el("b", "", t(tk)), el("span", "", t(k)), row);
    card.classList.remove("is-step");
    // neuer Schritt: kurz einblenden (ohne Bewegung, wenn weniger Bewegung gewünscht ist – das regelt das CSS)
    void card.offsetWidth;
    card.classList.add("is-step");
    place();
    // wer gerade irgendwo tippt, behält den Fokus (sonst landete das nächste Leerzeichen auf „Weiter“)
    const typing = document.activeElement?.matches?.("input, textarea, select, [contenteditable]") && !card.contains(document.activeElement);
    if (!typing) card.querySelector(".is-primary")?.focus({ preventScroll: true });
  };
  document.body.append(ring, card);
  addEventListener("resize", onResize);
  document.addEventListener("keydown", onKey, true);
  draw();
}

// 1.36.3: dieselben Einstellungen in eine Seite einbetten (prefs.js: Mirage-Reiter in Spotifys Einstellungen)
function mountSettings(host) {
  const box = el("div", "mirage-settings is-inline");
  render(box);
  watchHints(box);
  host.replaceChildren(box);
  return box;
}

export { mountSettings, applySettings, openSettings, welcome, offerAuto, tour, setPreset, setPerf, presetFill, ECO, GROUPS };
