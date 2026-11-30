/* ---------------------------------------------------------------- Erwachsenen-Modus: keine Beleidigungen gegen Gruppen */
// Eigene Wörter (adultown.js) kommen vom Nutzer. Was eine Gruppe herabsetzt (rassistisch, homo- und transfeindlich,
// behindertenfeindlich, religionsfeindlich), übernimmt Mirage nie – auch nicht unter „curse“: so kann daraus weder ein
// Effekt noch eine ausgeschriebene Maske (adultuncensor.js) werden. Geprüft wird jedes Wort, jeder Teil mit Bindestrich
// und die ganze Wendung ohne Leerzeichen („porch monkey“), nach Zahlen-Schreibweise (1 → i, 3 → e, 0 → o …).
// Die Muster sind am Wortanfang und -ende verankert und erlauben verdoppelte Buchstaben: „bigger“, „snigger“, „Niger“,
// „niggle“, „raccoon“, „Japan“, „homosexual“ bleiben frei. Bewusst gesperrt, obwohl es eine harmlose Nebenbedeutung
// gibt (als Effekt-Wort braucht sie niemand): „fag“ (Zigarette), „chink“ (Spalt), „coon“, „retard“ (frz. Verspätung),
// „tapette“, „nègre“. Bewusst frei: Farb- und Herkunftswörter („negro“, „chino“, „moro“, „kraut“), Selbstbezeichnungen
// („gay“, „queer“, „schwul“) und Flüche ohne Gruppenbezug, die schon im Wörterbuch stehen („puto“, „enculé“).
const ROOTS = [
  // rassistisch
  "(?:sand|dune)?n+[iy]+[gq]{2,}(?:a+h?|a+[sz]|e+r+[sz]?|e+r+e?s|u+h|let+s?|ah+s?)?",
  "ne+ge+r(?:n|in|innen|s|lein)?", "ne+gre(?:s|sse|sses)?", "negrata?s?",
  "chinks?", "go+ks?", "spi+c+s?", "wetbacks?", "beaners?", "co{2,}ns?", "jigaboos?", "porchmonkeys?", "junglebunn(?:y|ies)",
  "pakis?", "wogs?", "golliwogs?", "japs?", "zipperheads?", "slant(?:eye|eyes|y)", "chinaman", "chinamen", "redskins?", "injuns?",
  "gyppos?", "gippos?", "pikeys?", "zingar[oaie]", "zigeuner(?:n|in)?", "kana+c?ke+n?", "schlitzaugen?", "fidschis?",
  "kummelturken?", "polacken?", "bougnoules?", "bicots?", "chinetoques?", "sudacas?",
  // religionsfeindlich
  "kikes?", "kykes?", "yids?", "hymies?", "muzzies?", "ragheads?", "towelheads?", "cameljockeys?", "judensau", "youpine?s?", "christkillers?",
  // homo- und transfeindlich
  "f+a+g+(?:s|z|g?ots?|g?ett?s?|gy|gies|got+r?y)?", "dykes?", "lesbos?", "homos?", "carpetmunchers?", "poofters?",
  "battyboys?", "battym[ae]n", "chichim[ae]n", "tran+(?:y|ie|ies|ys)", "shemales?", "transen?", "travelos?",
  "schwuchteln?", "tunten?", "maricon(?:a|as|es)?", "maricas?", "mariposon(?:es)?", "jotos?", "bolleras?",
  "pedes?", "tapettes?", "gouines?", "tarlouzes?", "tafioles?", "viados?", "boiolas?", "sapatao",
  "froci[oa]?", "ricchion[ei]", "culatton[ei]",
  // behindertenfeindlich
  "re+tard(?:s|ed|z)?", "spa+z+", "spastics?", "spasti(?:s|ker)?", "spast(?:en)?", "mongos?", "mongoloide?s?", "mongolos?",
  "behindis?", "subnormal(?:es)?",
];
const DENY = new RegExp("^(?:" + ROOTS.join("|") + ")$");
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", 9: "g" };
// Zahlen nur in Wörtern mit Buchstaben umdeuten („ak47“ bleibt, „n1gg4“ wird geprüft)
const unleet = (w) => (/\p{L}/u.test(w) ? w.replace(/[0-9]/g, (d) => LEET[d] || d) : w);
const bare = (w) => unleet(w.replace(/['’]/g, ""));

/**
 * true, wenn ein (schon gefaltetes, klein geschriebenes) Wort oder eine Wendung eine Gruppe herabsetzt.
 */
export function isGroupSlur(phrase) {
  const s = String(phrase || "").toLowerCase();
  if (!s) return false;
  const words = s.split(/\s+/).filter(Boolean);
  const parts = [];
  for (const w of words) {
    parts.push(bare(w).replace(/-/g, ""));
    if (w.includes("-")) parts.push(...w.split("-").map(bare));
  }
  if (words.length > 1) parts.push(bare(words.join("")).replace(/-/g, ""));
  return parts.some((p) => p && DENY.test(p));
}
