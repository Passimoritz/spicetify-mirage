// Erfundene Zeilen (keine echten Songtexte) für die Prüfung „Reihen, Wörter und Buchstaben überdecken sich nie“
// (e2e „playful-rows“): Zeilen, die in zwei Reihen umbrechen – oben Unterlängen (g, y, p, q, j), unten Oberlängen,
// Großbuchstaben und Umlaute –, mit einem Wortbild-Wort (Farbe, in Buchstaben zerlegt: „drums“, „boom“, „fire“ …)
// in der zweiten Reihe, mit gehaltenen Wörtern mitten in der Zeile und mit betonten (größer gesetzten) Wörtern.
// Die erste Refrain-Zeile ist der gemeldete Fall: Party-Ansicht, zwei Reihen, das erste Wort gesungen, der Rest
// wartet; „drums“ in der zweiten Reihe trägt ein Wortbild.
const PARTS = [
  ["verse", [
    "Jumping gypsy joy along the quay tonight",
    "Hanging lights are glowing high above the Äpfel trees",
    "Every laughing stranger knows the song by heart",
    "Paying happy money for a cherry kiss",
  ]],
  ["chorus", [
    "Waiting in rows as we march to the drums of the hill",
    "Swinging along while the thunder is playing for Überall",
    "Boom boom, dancing in fire till the morning light",
    "Waiting in rows as we march to the drums of the hill",
  ]],
  ["verse", [
    "Sleepy pigeons flying past the Ölberg bell",
    "Singing gently, staying long, falling stars and diamonds",
    "Hold the laaast note looong before the bridge",
    "Paying happy money for a cherry kiss",
  ]],
  ["chorus", [
    "Waiting in rows as we march to the drums of the hill",
    "Swinging along while the thunder is playing for Überall",
    "Boom boom, dancing in fire till the morning light",
    "Waiting in rows as we march to the drums of the hill",
  ]],
  ["bridge", [
    "Quietly the gypsy lays the bright guitar away",
    "Tiny (ooh) sparks jump high (so high)",
  ]],
];

// Zeilen für „nichts wird abgeschnitten“ (e2e „playful-clip“): schräg gesetzte Handschrift (Rock), das letzte Wort
// groß und mit Buchstaben, die über ihre Breite hinausragen (f, y, j, T, W, kursives n) – der gemeldete Fall: das
// Ende des letzten Worts war gerade abgeschnitten
const CLIP = [
  ["verse", [
    "I'm sorry Mister Lighthouseman",
    "Why did you fly away from Tiffany",
    "Just jump off, wolf",
    "Fluffy gyroscope left for Yesterday",
  ]],
  ["chorus", [
    "Hey! Jolly fjord of joy",
    "Tell them why, Mister Lighthouseman",
    "Hey! Jolly fjord of joy",
    "We fly, WE FLY",
  ]],
  ["verse", [
    "Tiffany, forgive my awful Wolf",
    "jiggly quay of typography",
  ]],
  ["chorus", [
    "Hey! Jolly fjord of joy",
    "Tell them why, Mister Lighthouseman",
  ]],
];
const clipSong = () => ({ ...rowsSong(CLIP), info: { key: "punk", family: "rock", conf: 0.9, manual: false, auto: { key: "punk", family: "rock", conf: 0.9 } } });

// → { lines, words, kinds, parts } wie playful-songs.js; Wörter mit gedehnten Vokalen („laaast“) sind gehalten
function rowsSong(P = PARTS) {
  const lines = [], words = [], kinds = [], parts = [];
  let t = 4000;
  for (const [kind, ls] of P) {
    parts.push({ t0: t / 1000 - 0.3, kind });
    for (const text of ls) {
      const ws = [];
      let a = t;
      for (const tx of text.split(/\s+/)) {
        const d = /(.)\1\1/.test(tx) ? 1600 : 240 + 30 * tx.length;
        ws.push({ text: tx, a, b: a + d });
        a += d + 60;
      }
      lines.push({ t, text });
      words.push(ws);
      kinds.push(kind);
      t = a + 700;
    }
    t += 2000;
  }
  return { lines, words, kinds, parts, lang: "en" };
}

module.exports = { rowsSong, clipSong };
