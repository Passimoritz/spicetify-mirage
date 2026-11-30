/* ---------------------------------------------------------------- Erwachsenen-Modus: Wortlisten */
// Zwei Listen im selben Format ergänzen das Wörterbuch in adultwords.js:
//  - die mitgelieferte Liste (src/adult-default-words.txt, im Theme als Text gebündelt, gelesen erst, wenn der
//    Erwachsenen-Modus einen Song vorbereitet)
//  - „Eigene Wörter“ des Nutzers (Einstellungen → Party), nur in seinem localStorage (mirage:adultOwn, adultownui.js):
//    nie im Einstellungs-Code, in der Sicherungsdatei oder bei den Handys. Sie gehen der mitgelieferten Liste vor.
// Format, eine Zeile je Eintrag:  wort oder wendung = kategorie   – ohne Kategorie „sex“, „#“ beginnt einen Kommentar,
// Groß/klein egal, Apostroph und Bindestrich erlaubt, 1–5 Wörter, Kategorien genau aus ADULT_CATS. Ein Kommentar, der
// mit einer Sprache beginnt („# Deutsch – Sex“, „# Spanish …“), legt die Sprache der folgenden Einträge fest
// (Englisch und ohne Abschnitt: jeder Song; sonst nur Songs dieser Sprache).
// Nicht übernommen: Beleidigungen gegen Gruppen (adultdeny.js), einzelne Wörter, die der Zusammenhang entscheidet
// (adultctx.js: „smoke“, „shot“ …; Wendungen damit bleiben), einzelne Wörter, die in ihrer eigenen Sprache alltäglich sind (OWN_STOP). Schon im
// Wörterbuch stehende Wörter und Dopplungen zählen nur mit. Gemeldet werden Zeilennummer und Grund – nie das Wort.
import { isGroupSlur } from "./adultdeny.js";
import { ADULT_CATS, ADULT_LANGS, OWN_STOP, adultKnown, setAdultOwn } from "./adultwords.js";
import DEFAULT_WORDS from "./adult-default-words.txt";

export const OWN_MAX = 20000;
export const OWN_LINE_MAX = 300;
const CATS = new Set(ADULT_CATS);
const SECTION = { englisch: "en", english: "en", deutsch: "de", german: "de", spanisch: "es", spanish: "es", franzosisch: "fr", french: "fr", portugiesisch: "pt", portuguese: "pt", italienisch: "it", italian: "it" };

export const ownFold = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .normalize("NFC")
    .replace(/ß/g, "ss")
    .replace(/[’‘´`]/g, "'");
// Schlüssel wie im Erkenner (ohne Apostroph)
const key = (w) => w.replace(/'/g, "");

// Gründe (Texte in i18n-adult.js: adultOwnWhy_<grund>)
// format: andere Zeichen als Buchstaben, Ziffern, Apostroph, Bindestrich · words: mehr als 5 Wörter · cat: unbekannte
// Kategorie · long: über 300 Zeichen · limit: mehr als 20.000 Einträge · blocked: Beleidigung gegen eine Gruppe ·
// ctx: schon im Zusammenhang geregelt · stop: in der eigenen Sprache alltäglich
/**
 * Liste lesen: { entries: [{ words, cat, lang }], errors: [{ line, reason }], notes: [{ line, lang }] (gilt, außer in
 * Songs dieser Sprache), known (schon im Wörterbuch), dup (doppelt) } – line ab 1
 */
export function parseOwnWords(text) {
  const entries = [], errors = [], notes = [];
  let known = 0, dup = 0, lang = "";
  const seen = new Set();
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    const raw = lines[i];
    const head = /^\s*#\s*([\p{L}]*)/u.exec(raw);
    if (head) {
      const l = SECTION[ownFold(head[1])];
      if (l) lang = l;
      continue;
    }
    if (raw.length > OWN_LINE_MAX) {
      errors.push({ line, reason: "long" });
      continue;
    }
    const s = raw.replace(/#.*$/, "").trim();
    if (!s) continue;
    const eq = s.split("=");
    if (eq.length > 2) {
      errors.push({ line, reason: "format" });
      continue;
    }
    const cat = eq.length === 2 ? eq[1].trim().toLowerCase() : "sex";
    const words = ownFold(eq[0]).trim().replace(/\s+/g, " ").replace(/^-+|-+$/g, "");
    if (!words || !/^[\p{L}\p{N}' -]+$/u.test(words) || !/[\p{L}\p{N}]/u.test(words)) {
      errors.push({ line, reason: "format" });
      continue;
    }
    if (words.split(" ").length > 5) {
      errors.push({ line, reason: "words" });
      continue;
    }
    if (!CATS.has(cat)) {
      errors.push({ line, reason: "cat" });
      continue;
    }
    if (isGroupSlur(words)) {
      errors.push({ line, reason: "blocked" });
      continue;
    }
    const toks = words.split(/[\s-]+/).map(key).filter(Boolean);
    const last = toks[toks.length - 1];
    const k = adultKnown(last, lang === "en" ? "" : lang);
    // ein einzelnes Wort, das der Zusammenhang entscheidet (Wendungen sind selbst eindeutig und bleiben)
    if (k === "ctx" && toks.length === 1) {
      errors.push({ line, reason: "ctx" });
      continue;
    }
    const id = lang + ":" + toks.join(" ");
    if (seen.has(id)) {
      dup++;
      continue;
    }
    seen.add(id);
    if (toks.length === 1) {
      if (k === "dict") {
        known++;
        continue;
      }
      // in der eigenen Sprache alltäglich: gar nicht; in einer anderen: dort nicht (Hinweis)
      if (lang && OWN_STOP[lang]?.has(last)) {
        errors.push({ line, reason: "stop" });
        continue;
      }
      if (!lang || lang === "en") for (const l of ADULT_LANGS) if (l !== lang && OWN_STOP[l]?.has(last)) notes.push({ line, lang: l });
    }
    if (entries.length >= OWN_MAX) {
      errors.push({ line, reason: "limit" });
      break;
    }
    entries.push({ words, cat, lang });
  }
  return { entries, errors, notes, known, dup };
}

// mitgelieferte Liste: einmal gelesen, beim ersten Gebrauch
let base = null;
export const defaultWords = () => (base ||= parseOwnWords(DEFAULT_WORDS));

// Listen für den Erkenner übernehmen (immersive.js, bevor der Erwachsenen-Modus einen Song vorbereitet): neu gebaut
// nur, wenn sich der Text der eigenen Liste geändert hat – sonst kostet der Aufruf einen Vergleich.
// Gibt das Ergebnis für die eigene Liste zurück.
let last = null;
export function useOwnWords(text) {
  const s = String(text || "");
  if (last && last.src === s) return last.res;
  const res = parseOwnWords(s);
  // eigene Einträge zuerst: sie gehen der mitgelieferten Liste vor
  setAdultOwn([...res.entries, ...defaultWords().entries]);
  last = { src: s, res };
  return res;
}
