// Emoji-Wächter (tools/check-emoji.js): findet Emojis im Code und in Texten, lässt Kommentare, Escapes und
// typografische Pfeile in Ruhe; und die echten Quellen sind frei davon (samt passendem Sprite der Handy-Seite).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { scanJs, scanHtml, found } = require("../../tools/check-emoji.js");
const { sprite, PHONE_UI } = require("../../tools/build-icons.js");

const scan = (code) => {
  found.length = 0;
  scanJs("probe.js", code);
  return found.map((x) => x.split(": ")[1].split(" ")[0]);
};

test("emojis in strings and templates are found", () => {
  assert.deepStrictEqual(scan('const a = "🥇 " + name;'), ["🥇"]);
  assert.deepStrictEqual(scan("const b = `${x} 🔒`;"), ["🔒"]);
  // auch Zeichen aus dem BMP, die als Emoji erscheinen (⏱ ✋ ⚡ ▶ ♥)
  assert.deepStrictEqual(scan('x("⏱️", "✋", "⚡", "▶", "♥")'), ["⏱", "✋", "⚡", "▶", "♥"]);
});

test("comments, escapes and typographic arrows do not count", () => {
  assert.deepStrictEqual(scan('// früher stand hier 🎤\nconst a = 1; /* 🎶 */'), []);
  assert.deepStrictEqual(scan('send({ e: "\\u2764\\ufe0f" });'), []);
  assert.deepStrictEqual(scan('const s = "PC ↔ Handy ↕ © Mirage";'), []);
});

test("HTML: markup and scripts count, comments do not", () => {
  const f = path.join(os.tmpdir(), "mirage-emoji-probe.html");
  fs.writeFileSync(f, '<!-- 🎉 --><style>/* 🎨 */ a{}</style><button>👑</button><script>// 🙈\nconst t = "🔇";</script>');
  found.length = 0;
  scanHtml(f);
  fs.rmSync(f, { force: true });
  assert.deepStrictEqual(found.map((x) => x.split(": ")[1].split(" ")[0]), ["🔇", "👑"]);
});

test("the real sources are emoji-free, the sprite matches icons.js", () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "check-emoji.js")], { encoding: "utf8" });
  assert.match(out, /No emojis/);
  assert.match(out, /Phone page sprite matches/);
});

test("sprite: every phone-page symbol exists, stroke style as in the theme", () => {
  const s = sprite();
  for (const k of PHONE_UI) assert.ok(s.includes(`id="i-${k}"`), k);
  assert.ok(s.includes('id="i-g-karaoke"') && s.includes('id="i-g-dwheel"'));
  // nur Pfade, Kreise, Rechtecke – keine Füllungen oder Farben im Sprite (die kommen aus CSS, currentColor)
  assert.doesNotMatch(s, /fill="(?!none)|stroke="#|style=/);
});
