/* ---------------------------------------------------------------- Erwachsenen-Modus: Schalter mit Bestätigung */
// Einstellungen → Party, gleich unter „Derbe Wörter“. Sieht aus wie jeder Schalter, schaltet aber nicht sofort ein:
// Ein Klick klappt darunter eine Frage auf („nur ab 18 …“) mit „Ich bin 18+ – einschalten“ und „Abbrechen“. Erst die
// Bestätigung setzt cfg.adultMode; Ausschalten geht sofort. Bewusst nicht im Schnellmenü des Party-Modus.
import { t } from "./i18n.js";
import { cfg, save } from "./config.js";

const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// after(): nach jeder Änderung (Liedtext neu vorbereiten)
export function adultRow(after) {
  // (zwei Geschwister statt eines Kastens: die Suche des Dialogs hält die Frage bei ihrer Zeile)
  const wrap = document.createDocumentFragment();
  const row = mk("label", "m-row m-adult");
  const txt = mk("span");
  txt.append(mk("b", "", t("adultMode")), mk("small", "m-hint", t("adultModeHint")));
  const cb = mk("input");
  cb.type = "checkbox";
  cb.setAttribute("role", "switch");
  cb.dataset.key = "adultMode";
  cb.checked = !!cfg.adultMode;
  row.append(txt, cb);
  const ask = mk("div", "m-adult-ask");
  ask.hidden = true;
  ask.setAttribute("role", "group");
  const q = mk("p", "", t("adultAsk"));
  q.id = "m-adult-q";
  ask.setAttribute("aria-labelledby", q.id);
  const adultYes = mk("button", "m-btn is-danger m-adult-yes", t("adultYes"));
  const no = mk("button", "m-btn m-adult-no", t("adultNo"));
  adultYes.type = no.type = "button";
  const btns = mk("div", "m-adult-btns");
  btns.append(adultYes, no);
  ask.append(q, btns);
  cb.onchange = () => {
    if (!cb.checked) {
      // aus: sofort
      ask.hidden = true;
      cfg.adultMode = false;
      save();
      after?.();
      return;
    }
    // an: erst fragen – der Schalter bleibt aus, bis die Bestätigung kommt
    cb.checked = false;
    ask.hidden = false;
    no.focus();
  };
  adultYes.onclick = () => {
    cfg.adultMode = true;
    save();
    cb.checked = true;
    ask.hidden = true;
    cb.focus();
    after?.();
  };
  no.onclick = () => {
    ask.hidden = true;
    cb.focus();
  };
  wrap.append(row, ask);
  return wrap;
}
