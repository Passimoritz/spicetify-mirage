/* ---------------------------------------------------------------- Erwachsenen-Modus: Schalter mit Bestätigung */
// Einstellungen → Party, gleich unter „Derbe Wörter“. Sieht aus wie jeder Schalter, schaltet aber nicht sofort ein:
// Ein Klick öffnet eine eigene Rückfrage („nur ab 18 …“) mit „Ich bin 18+ – einschalten“ und „Abbrechen“ – als echtes
// Fenster über allem (auch über der Immersiv-Ebene, wenn die Einstellungen aus „Mehr“ kommen), mit festgehaltenem
// Fokus und Esc = Abbrechen. Erst die Bestätigung setzt cfg.adultMode; Ausschalten geht sofort.
// Bewusst nicht im Schnellmenü des Party-Modus.
import { t } from "./i18n.js";
import { cfg, save } from "./config.js";

const mk = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// Rückfrage als Fenster über allem: done(true) = bestätigt, done(false) = abgebrochen (Knopf, Esc, Klick daneben)
function askAdult(done) {
  document.querySelector(".mirage-adult-modal")?.remove();
  const from = document.activeElement;
  const back = mk("div", "mirage-adult-modal");
  const card = mk("div", "m-adult-card");
  // (role „dialog“: die Tasten der Immersiv-Ansicht – keys.js – lassen ein Fenster darüber in Ruhe)
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const h = mk("h2", "", t("adultMode"));
  const q = mk("p", "", t("adultAsk"));
  h.id = "m-adult-h";
  q.id = "m-adult-q";
  card.setAttribute("aria-labelledby", h.id);
  card.setAttribute("aria-describedby", q.id);
  const no = mk("button", "m-adult-btn m-adult-no", t("adultNo"));
  const adultYes = mk("button", "m-adult-btn is-danger m-adult-yes", t("adultYes"));
  no.type = adultYes.type = "button";
  const btns = mk("div", "m-adult-btns");
  btns.append(no, adultYes);
  card.append(h, q, btns);
  back.append(card);
  const close = (ok) => {
    back.remove();
    window.removeEventListener("keydown", key, true);
    try {
      from?.focus?.({ preventScroll: true });
    } catch {}
    done(ok);
  };
  // Esc bricht ab (und schließt nicht den Dialog oder die Immersiv-Ansicht dahinter: am window, vor allen anderen
  // Tasten-Lauschern); Tab bleibt im Fenster
  function key(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      close(false);
    } else if (e.key === "Tab") {
      e.preventDefault();
      e.stopImmediatePropagation();
      (document.activeElement === no ? adultYes : no).focus();
    }
  }
  window.addEventListener("keydown", key, true);
  no.onclick = () => close(false);
  adultYes.onclick = () => close(true);
  back.onclick = (e) => e.target === back && close(false);
  document.body.append(back);
  no.focus();
}

// after(): nach jeder Änderung (Liedtext neu vorbereiten)
export function adultRow(after) {
  const row = mk("label", "m-row m-adult");
  const txt = mk("span");
  txt.append(mk("b", "", t("adultMode")), mk("small", "m-hint", t("adultModeHint")));
  const cb = mk("input");
  cb.type = "checkbox";
  cb.setAttribute("role", "switch");
  cb.dataset.key = "adultMode";
  cb.checked = !!cfg.adultMode;
  row.append(txt, cb);
  cb.onchange = () => {
    if (!cb.checked) {
      // aus: sofort
      cfg.adultMode = false;
      save();
      after?.();
      return;
    }
    // an: erst fragen – der Schalter bleibt aus, bis die Bestätigung kommt
    cb.checked = false;
    askAdult((adultYes) => {
      if (!adultYes) return;
      cfg.adultMode = true;
      save();
      if (cb.isConnected) cb.checked = true;
      after?.();
    });
  };
  return row;
}
