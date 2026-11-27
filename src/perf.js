import { root } from "./core.js";
import { cfg, save, CALM_PRESET } from "./config.js";
import { startRest } from "./rest.js";

/* ---------------------------------------------------------------- Leistungs-Stufen */
// Ein Preset setzt mehrere Schalter auf einmal. Wer danach einen einzelnen Schalter ändert,
// landet bei „Eigene“ – die Presets überschreiben dann nichts mehr.
const PRESETS = {
  full: { glass: true, particles: true, grain: true, beat: true, tilt: true, cascade: true, calm: false, lite: false },
  balanced: { glass: false, particles: true, grain: true, beat: true, tilt: true, cascade: true, calm: false, lite: false },
  light: { glass: false, particles: false, grain: false, beat: true, tilt: false, cascade: true, calm: false, lite: true },
  // „Ruhig“ ist die einzige Stelle, an der calm an geht (kein eigener Schalter mehr); Werte in config.js
  calm: CALM_PRESET,
};
const ORDER = ["full", "balanced", "light"];
// welche Schalter zu den Presets gehören (alles andere bleibt beim Preset-Wechsel unberührt)
const PRESET_KEYS = Object.keys(PRESETS.full);

// „Automatisch“ (1.35) ist kein Preset mit festen Schaltern: cfg.preset === "auto", die Schalter stellt die Automatik
// (autorun.js, sync) nach Messung und Lage; presetBase trägt dabei die Stufe, die sie gerade gewählt hat – so folgen
// Bildrate und Pixel (tier) ohne eigenen Weg.
function applyPreset(name) {
  if (name === "auto") {
    const base = PRESETS[cfg.preset] ? cfg.preset : cfg.presetBase;
    Object.assign(cfg, { preset: "auto", presetBase: ORDER.includes(base) ? base : "balanced", calm: false });
    return save();
  }
  const p = PRESETS[name];
  if (!p) return;
  Object.assign(cfg, p, { preset: name, presetBase: name });
  save();
}
// einzelner Schalter geändert: passt die Kombination noch zu einem Preset?
// Das zuletzt gewählte Preset bleibt als Kostenrahmen gemerkt (presetBase, siehe tier)
function detectPreset() {
  if (PRESETS[cfg.preset]) cfg.presetBase = cfg.preset;
  const hit = Object.entries(PRESETS).find(([, p]) => PRESET_KEYS.every((k) => !!cfg[k] === !!p[k]));
  cfg.preset = hit ? hit[0] : "custom";
}

// Kostenrahmen für Bildrate und Pixel: bei „Eigene“ gilt das Preset, von dem man kam – ein einzelner Schalter
// darf Bühne und Visualizer nicht teurer machen als das gewählte Preset (ohne Herkunft: „Ausgewogen“)
const tier = () => (PRESETS[cfg.preset] ? cfg.preset : PRESETS[cfg.presetBase] ? cfg.presetBase : "balanced");
// Leistungsbedarf je Preset für die Anzeige (1 niedrig … 3 hoch), passend zu Bildrate und Pixeln in immersive.js
// sichtbare Stufe: bei „Automatisch“ die gerade gewählte, sonst das Preset selbst („Eigene“ bleibt "custom")
const look = () => (cfg.preset === "auto" ? tier() : cfg.preset);
const COST = { full: 3, balanced: 2, light: 1, calm: 1 };

/* ---------------------------------------------------------------- Selbst drosseln */
// Bis 1.34 maß Mirage hier in den ersten Sekunden einmal die Bildrate und ging bei unter ~45 Bildern/s eine Stufe
// runter. Seit 1.35 macht das die Automatik (auto.js, autobench.js, autorun.js): sie misst, was Mirage wirklich tut,
// und regelt im Betrieb nach echten Bildabständen – mit „Automatisch“ in beide Richtungen, bei einem festen Preset
// wie bisher nur abwärts und mit Bescheid (cfg.autoPerf).

/* ---------------------------------------------------------------- Verdeckt = Pause */
// Minimiert oder ganz verdeckt meldet Chromium das Fenster als „hidden“: dann stehen auch die
// CSS-Animationen des Hintergrunds (die JS-Schleifen prüfen document.hidden ohnehin).
const syncHidden = () => root.classList.toggle("mirage-hidden", document.hidden);
document.addEventListener("visibilitychange", syncHidden);
syncHidden();
// sichtbar, aber niemand sieht hin (anderes Fenster aktiv, lange keine Eingabe): Zierde ruht (rest.js)
startRest(root);

export { PRESETS, PRESET_KEYS, ORDER, COST, applyPreset, detectPreset, tier, look };
