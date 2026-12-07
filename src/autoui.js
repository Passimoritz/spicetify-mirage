import { t } from "./i18n.js";
import { cfg, save, calmNow } from "./config.js";
import { PRESET_KEYS, tier } from "./perf.js";
import { auto, EXTRA_KEYS } from "./autorun.js";
import { UI } from "./icons.js";

/* ---------------------------------------------------------------- Automatik im Dialog und als Notiz */
// Der Dialog zeigt „Automatisch“ als Schalter über den Presets, darunter eine Zeile mit der gewählten Stufe und dem
// Grund in Klartext. Die einzelnen Schalter weiter unten tragen ein kleines „Auto“ – sie bleiben bedienbar: wer einen
// anfasst, steht wie bei jedem Preset auf „Eigene“ (detectPreset in perf.js). Werte außerhalb der Presets (Liedtext-
// Größe, Balken, Party-Stufe …) gehören ab dem ersten Griff dem Menschen; „Wieder automatisch“ gibt sie zurück.
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const SPARK = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M11 2l1.9 5.6L18.5 9.5l-5.6 1.9L11 17l-1.9-5.6L3.5 9.5l5.6-1.9zM18.5 14l.9 2.2 2.1.8-2.1.9-.9 2.1-.8-2.1-2.2-.9 2.2-.8z"/></svg>';

// Schalter „Automatisch“ + Zeile mit Stufe und Grund. setPreset/again kommen aus settings.js (kein Kreis-Import).
function autoRows({ setPreset, again }) {
  const row = el("label", "m-row m-autorow");
  const txt = el("span");
  const name = el("b", "", t("autoLook"));
  txt.append(name, el("small", "m-hint", t("autoLookHint")));
  const cb = el("input");
  cb.type = "checkbox";
  cb.setAttribute("role", "switch");
  cb.dataset.auto = "1";
  cb.checked = auto.isAuto();
  cb.onchange = () => {
    if (cb.checked) auto.enable();
    // aus: beim Preset bleiben, das Automatik gerade gewählt hatte – am Aussehen ändert sich nichts
    else setPreset(tier());
    again();
  };
  row.append(txt, cb);
  if (!auto.isAuto()) return [row];
  const st = auto.line();
  const line = el("div", "m-autoline");
  line.setAttribute("role", "status");
  line.dataset.tier = st.tier;
  const ic = el("i", "m-autoline-ic");
  ic.innerHTML = SPARK;
  const text = el("span", "", auto.busy ? t("autoMeasuring") : st.text);
  const re = el("button", "m-autoline-btn", t("autoRemeasure"));
  re.type = "button";
  re.disabled = auto.busy;
  re.onclick = () => {
    re.disabled = true;
    text.textContent = t("autoMeasuring");
    Promise.resolve(auto.remeasure()).finally(() => setTimeout(again, 50));
  };
  line.append(ic, text, re);
  cb.setAttribute("aria-describedby", (line.id = "m-autoline"));
  return [row, line];
}

// Zeilen kennzeichnen, die Automatik gerade stellt, und merken, wenn der Mensch eine davon selbst anfasst
const bound = new WeakSet();
// zusammengelegte Bedienelemente (settings.js, 1.36) tragen alle ihre Schlüssel in data-keys, sonst nur data-key
const keysOf = (x) => (x.dataset.keys ? x.dataset.keys.split(" ") : [x.dataset.key]);
const autoKey = (k) => PRESET_KEYS.includes(k) || EXTRA_KEYS.includes(k);
let liveOff = null;
function decorate(box, again) {
  if (!bound.has(box)) {
    bound.add(box);
    // in der Fangphase: so steht „angefasst“ schon fest, bevor der Schalter selbst den Dialog neu zeichnet
    const on = (e) => {
      const x = e.target.closest?.("[data-key]");
      const own = x ? keysOf(x).filter((k) => auto.owns(k)) : [];
      if (!own.length) return;
      if (e.type === "click" && !(x.matches(".m-seg") && e.target.closest("button"))) return;
      for (const k of own) auto.touch(k);
      queueMicrotask(() => box.isConnected && decorate(box, again));
    };
    box.addEventListener("change", on, true);
    box.addEventListener("click", on, true);
    // Stufe im Betrieb gewechselt oder Messung fertig: der offene Dialog zieht nach; geschlossen meldet er sich ab
    // höchstens EIN Listener – der des zuletzt geöffneten Dialogs (wie livePanel in settings.js): sonst hielte jedes
    // Öffnen der Einstellungen den ganzen alten Dialogbaum fest, bis irgendwann wieder „mirage:auto“ feuert
    liveOff?.();
    const live = () => (box.isConnected ? again() : liveOff?.());
    liveOff = () => (document.removeEventListener("mirage:auto", live), (liveOff = null));
    document.addEventListener("mirage:auto", live);
  }
  for (const x of box.querySelectorAll(".m-auto-tag, .m-autoback")) x.remove();
  for (const x of box.querySelectorAll(".is-auto")) x.classList.remove("is-auto");
  box.querySelector(".m-presets .is-autopick")?.classList.remove("is-autopick");
  if (!auto.isAuto()) return;
  const pick = box.querySelector(`.m-presets [data-preset="${tier()}"]`);
  if (pick) {
    pick.classList.add("is-autopick");
    pick.title = t("autoPick");
  }
  for (const x of box.querySelectorAll("[data-key]")) {
    // „Auto“, sobald einer der Schlüssel der Automatik gehört; „Wieder automatisch“ gibt alle zurück
    const ks = keysOf(x).filter(autoKey), row = x.closest(".m-row");
    if (!row || !ks.length) continue;
    const head = row.querySelector("b");
    if (!head) continue;
    if (ks.every((k) => auto.touched(k))) {
      // selbst gestellt: ein kleiner Weg zurück zur Automatik
      const back = el("button", "m-autoback", t("autoBack"));
      back.type = "button";
      back.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        auto.untouch(ks);
        again();
      };
      head.after(back);
      continue;
    }
    row.classList.add("is-auto");
    const tag = el("i", "m-auto-tag", t("autoTag"));
    tag.title = t("autoPick");
    head.append(" ", tag);
  }
}

/* ---- Notiz für alle, die Mirage schon hatten: einmal anbieten, nie still umstellen */
// Kleine Glaskarte unten rechts (das Aussehen der Update-Notiz, updnote.js) mit zwei Knöpfen. Sie kommt erst, wenn
// das Fenster sichtbar und aktiv ist und der Immersiv-Modus zu; wer „Ruhig“ nutzt, bekommt sie nicht (Automatik
// nähme die Ruhe weg). Läuft sie ab oder wird sie geschlossen, bleibt alles, wie es ist – gefragt wird nicht noch einmal.
function introNote() {
  if (cfg.autoIntro !== "ask") return;
  const settle = (v) => {
    cfg.autoIntro = v;
    save();
  };
  if (auto.isAuto()) return settle("yes");
  let tries = 0;
  const show = () => {
    if (cfg.autoIntro !== "ask" || auto.isAuto()) return;
    // „Ruhig“ oder weniger Bewegung im System: nicht anbieten
    if (calmNow()) return;
    let focus = false;
    try {
      focus = document.hasFocus();
    } catch {}
    if (document.hidden || !focus || document.querySelector(".m-updnote, .mirage-welcome, .mirage-settings") || document.documentElement.classList.contains("mirage-im-open")) {
      // später noch einmal (bis zu einer halben Stunde); kommt sie in diesem Lauf nie, dann beim nächsten Start
      if (++tries < 120) setTimeout(show, 15000);
      return;
    }
    const box = el("div", "m-updnote m-autonote");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", t("autoNoteTitle"));
    box.setAttribute("aria-live", "polite");
    const icon = el("i", "m-updnote-icon");
    icon.innerHTML = SPARK;
    const body = el("div", "m-updnote-body");
    body.append(el("b", "", t("autoNoteTitle")), el("span", "", t("autoNoteText")));
    const row = el("div", "m-updnote-actions");
    const yes = el("button", "m-updnote-btn is-main", t("autoNoteYes"));
    const no = el("button", "m-updnote-btn", t("autoNoteNo"));
    yes.type = no.type = "button";
    row.append(yes, no);
    body.append(row);
    const x = el("button", "m-updnote-x");
    x.type = "button";
    x.setAttribute("aria-label", t("k_close"));
    x.innerHTML = UI.close;
    const bar = el("i", "m-updnote-time");
    // die Leiste ist hier die Uhr (siehe updnote.js): auch bei „weniger Bewegung“ volle Dauer
    bar.style.setProperty("animation-duration", "40s", "important");
    box.append(icon, body, x, bar);
    let gone = false;
    const hide = (v) => {
      if (gone) return;
      gone = true;
      document.removeEventListener("visibilitychange", vis);
      settle(v);
      box.classList.add("is-gone");
      setTimeout(() => box.remove(), 400);
    };
    const vis = () => box.classList.toggle("is-paused", document.hidden);
    document.addEventListener("visibilitychange", vis);
    yes.onclick = () => {
      hide("yes");
      auto.adopt();
    };
    no.onclick = () => hide("no");
    x.onclick = () => hide("no");
    bar.addEventListener("animationend", () => hide("seen"));
    box.addEventListener("keydown", (e) => e.key === "Escape" && hide("no"));
    document.body.append(box);
  };
  setTimeout(show, 14000);
}

export { autoRows, decorate, introNote };
