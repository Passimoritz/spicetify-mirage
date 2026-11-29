// Erfundene Zeilen (keine echten Songtexte) für die Prüfung „ein Wort bricht nie mitten im Wort um“ (e2e
// „lyric-words“). Gemeldet: Party, verspielter Stil, Genre Akustik – das Hintergrund-Wort „(Iridescent)“ stand groß und
// im Bogen, breiter als die Zeile, und brach als „(Iridescen“ / „t)“ um. Dazu: ein langes Wort allein (riesiges
// Schlüsselwort), ein deutsches Kompositum, ein Wort aus Silben ohne Leerzeichen (Silbenzeiten), Hintergrundgesang
// als eigene Zeile und eine japanische Zeile ohne Leerzeichen (die muss weiter zwischen den Zeichen umbrechen).
const PARTS = [
  ["verse", [
    "Colours dancing on the water (Iridescent)",
    "(Iridescent)",
    "Wir fahren mit der Donaudampfschifffahrtsgesellschaft heim",
    "Kaleidoscope",
  ]],
  ["chorus", [
    "Donaudampfschifffahrtsgesellschaft",
    "Shining (Iridescent) wonderstruck tonight",
    "Supercalifragilistic expialidocious",
    "Iri-des-cent dreams in the morning",
  ]],
  ["verse", [
    "君の名前を呼んでいる夜の向こう側で光が揺れている",
    "Unbelievable (unbelievable)",
  ]],
  ["chorus", [
    "Donaudampfschifffahrtsgesellschaft",
    "Shining (Iridescent) wonderstruck tonight",
  ]],
];

// → { lines, words, kinds, parts } wie rows-lines.js. „Iri-des-cent“: drei Silben eines Worts ohne Leerzeichen
// dazwischen (sp: false wie aus Silbenzeiten), der Bindestrich fällt dabei weg
function wordSong(P = PARTS) {
  const lines = [], words = [], kinds = [], parts = [];
  let t = 4000;
  for (const [kind, ls] of P) {
    parts.push({ t0: t / 1000 - 0.3, kind });
    for (const raw of ls) {
      const ws = [];
      let a = t;
      for (const tx of raw.split(/\s+/)) {
        const syl = /^\p{L}+(-\p{L}+)+$/u.test(tx) ? tx.split("-") : [tx];
        syl.forEach((s, k) => {
          const d = 240 + 30 * s.length;
          ws.push({ text: s, a, b: a + d, ...(k < syl.length - 1 ? { sp: false } : {}) });
          a += d + 60;
        });
      }
      const text = raw.replace(/(\p{L})-(?=\p{L})/gu, "$1");
      lines.push({ t, text });
      words.push(ws);
      kinds.push(kind);
      t = a + 700;
    }
    t += 2000;
  }
  return { lines, words, kinds, parts, lang: "en" };
}
// Akustik-Song (Handschrift nach Genre, wie im gemeldeten Fall)
const acousticInfo = { key: "acoustic", family: "folk", conf: 0.9, manual: false, auto: { key: "acoustic", family: "folk", conf: 0.9 } };

module.exports = { wordSong, acousticInfo };
