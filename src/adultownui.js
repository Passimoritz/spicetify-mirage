/* ---------------------------------------------------------------- Erwachsenen-Modus: „Eigene Wörter“ bearbeiten */
// Einstellungen → Party, gleich unter dem Schalter „Erwachsenen-Modus“: eine Unter-Zeile (gesperrt, solange der Modus
// aus ist – wie sub() in settings.js) mit der Zahl der Einträge und „Bearbeiten …“. Das Fenster darüber (wie die
// Rückfrage in adultui.js, über allem): Textfeld mit der Liste, „Datei laden …“, „Übernehmen“, „Abbrechen“; nach dem
// Übernehmen das Ergebnis mit Zeilennummer und Grund für jede nicht übernommene Zeile – nie das Wort selbst.
// Gespeichert nur in diesem Spotify (localStorage „mirage:adultOwn“, nicht in den Einstellungen): so landet die Liste
// weder im Einstellungs-Code noch in der Sicherungsdatei noch bei den Handys oder im Overlay.
import { t, LANG } from "./i18n.js";
import { cfg } from "./config.js";
import { parseOwnWords, useOwnWords } from "./adultown.js";

const KEY = "mirage:adultOwn";
// größte Datei, die „Datei laden …“ annimmt (die Liste selbst begrenzt adultown.js auf 20.000 Einträge)
const FILE_MAX = 2 * 1024 * 1024;

export function ownText() {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}
function saveOwn(s) {
  try {
    if (s) localStorage.setItem(KEY, s);
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const summary = (r, text) =>
  !String(text || "").trim()
    ? t("adultOwnNone")
    : t("adultOwnCount").replace("{n}", r.entries.length.toLocaleString(LANG)) + (r.errors.length ? " · " + t("adultOwnSkipped").replace("{n}", r.errors.length.toLocaleString(LANG)) : "");
let langName = null;
const lname = (l) => {
  try {
    langName ||= new Intl.DisplayNames([LANG], { type: "language" });
    return langName.of(l) || l;
  } catch {
    return l;
  }
};

// Ergebnis im Fenster: Zahl, dann je Zeile Nummer und Grund (höchstens 60, dann „… und N weitere“)
function showResult(box, r, text) {
  box.replaceChildren();
  const head = mk("p", "m-adult-own-sum", summary(r, text));
  if (r.known || r.dup) head.append(" · " + t("adultOwnInfo").replace("{k}", r.known).replace("{d}", r.dup));
  box.append(head);
  const rows = [
    ...r.errors.map((e) => [e.line, t("adultOwnWhy_" + e.reason)]),
    ...r.notes.map((n) => [n.line, t("adultOwnNote").replace("{l}", lname(n.lang))]),
  ].sort((a, b) => a[0] - b[0]);
  if (!rows.length) return;
  const ul = mk("ul", "m-adult-own-list");
  for (const [line, why] of rows.slice(0, 60)) ul.append(mk("li", "", t("adultOwnLine").replace("{n}", line) + ": " + why));
  if (rows.length > 60) ul.append(mk("li", "", t("adultOwnMore").replace("{n}", rows.length - 60)));
  box.append(ul);
}

// Fenster über allem; done(r) nach jedem Übernehmen
function openOwn(done) {
  document.querySelector(".mirage-adult-modal")?.remove();
  const from = document.activeElement;
  const back = mk("div", "mirage-adult-modal");
  const card = mk("div", "m-adult-card m-adult-own-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const h = mk("h2", "", t("adultOwn"));
  const q = mk("p", "", t("adultOwnFormat"));
  h.id = "m-adult-own-h";
  q.id = "m-adult-own-q";
  card.setAttribute("aria-labelledby", h.id);
  card.setAttribute("aria-describedby", q.id);
  const area = mk("textarea", "m-adult-own-text");
  area.spellcheck = false;
  area.value = ownText();
  area.setAttribute("aria-label", t("adultOwn"));
  area.placeholder = "zorblax = gun\nflimflam wave = money";
  const res = mk("div", "m-adult-own-result");
  res.setAttribute("aria-live", "polite");
  const file = mk("input");
  file.type = "file";
  file.accept = ".txt,text/plain";
  file.hidden = true;
  const load = mk("button", "m-adult-btn m-adult-own-file", t("adultOwnFile"));
  const no = mk("button", "m-adult-btn m-adult-no", t("adultNo"));
  const ok = mk("button", "m-adult-btn is-danger m-adult-own-apply", t("adultOwnApply"));
  load.type = no.type = ok.type = "button";
  const btns = mk("div", "m-adult-btns");
  btns.append(load, no, ok);
  card.append(h, q, area, res, btns, file);
  back.append(card);
  const close = () => {
    back.remove();
    window.removeEventListener("keydown", key, true);
    try {
      from?.focus?.({ preventScroll: true });
    } catch {}
  };
  // Esc schließt (vor allen anderen Tasten-Lauschern); Tab bleibt im Fenster
  function key(e) {
    // von außen entfernt (z. B. ein neues Fenster): nur noch abmelden, die Taste gehört anderen
    if (!back.isConnected) return window.removeEventListener("keydown", key, true);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    } else if (e.key === "Tab") {
      const f = [area, load, no, ok];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      e.stopImmediatePropagation();
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  }
  window.addEventListener("keydown", key, true);
  load.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    if (f.size > FILE_MAX) return res.replaceChildren(mk("p", "m-adult-own-sum", t("adultOwnFull")));
    try {
      area.value = await f.text();
      res.replaceChildren(mk("p", "m-adult-own-sum", t("adultOwnLoaded")));
    } catch {}
  };
  no.onclick = close;
  ok.onclick = () => {
    const text = area.value;
    const r = parseOwnWords(text);
    if (!saveOwn(text.trim() ? text : "")) return res.replaceChildren(mk("p", "m-adult-own-sum", t("adultOwnFull")));
    useOwnWords(text.trim() ? text : "");
    showResult(res, r, text);
    no.textContent = t("adultOwnClose");
    done?.(r, text);
  };
  back.onclick = (e) => e.target === back && close();
  document.body.append(back);
  area.focus();
}

// Unter-Zeile in den Einstellungen; after(): nach dem Übernehmen (Liedtext neu vorbereiten)
export function adultOwnRow(after) {
  const on = !!cfg.adultMode;
  const box = mk("div", on ? "m-sub" : "m-sub is-off");
  box.dataset.parent = "adultMode";
  if (!on) box.append(mk("small", "m-sub-off", t("needsParent").replace("{s}", t("adultMode"))));
  const row = mk("div", "m-row m-adult-own");
  const txt = mk("span");
  const text = ownText();
  const sum = mk("small", "m-hint m-adult-own-count", summary(parseOwnWords(text), text));
  txt.append(mk("b", "", t("adultOwn")), mk("small", "m-hint", t("adultOwnHint")), sum);
  const edit = mk("button", "m-btn m-adult-own-edit", t("adultOwnEdit"));
  edit.type = "button";
  edit.onclick = () =>
    openOwn((r, s) => {
      sum.textContent = summary(r, s);
      after?.();
    });
  row.append(txt, edit);
  box.append(row);
  if (!on) {
    box.setAttribute("aria-disabled", "true");
    edit.disabled = true;
  }
  return box;
}
