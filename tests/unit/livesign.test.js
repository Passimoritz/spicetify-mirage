// node tests/unit/livesign.test.js
// Unterschrift des PCs unter den Party-Nachrichten: das Theme (src/live.js) unterschreibt, die Handyseite
// (docs/live/index.html) prüft. Beide Teile stehen zwischen „sign:begin“ und „sign:end“ und werden hier aus den
// Dateien herausgelesen und zusammen ausgeführt – getestet wird also der Text, der ausgeliefert wird.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const block = (file, names) => {
  const m = /\/\* ---- sign:begin[^\n]*\n([\s\S]*?)\/\* ---- sign:end \*\//.exec(read(file));
  assert.ok(m, `${file}: found section sign:begin … sign:end`);
  const ctx = vm.createContext({ crypto: globalThis.crypto, TextEncoder, btoa, atob });
  return vm.runInContext(`${m[1]}\n({ ${names.join(", ")} })`, ctx, { filename: file });
};

const theme = block("src/live.js", ["sgSign", "sgPack", "sgNew"]);
const page = block("docs/live/index.html", ["sgOpen", "sgUnpack", "sgImport", "sgBytes"]);
const TOPIC = "mirage-live/AAAAAAAAAAAAAAAAAAAAAA";

(async () => {
  /* ---- 1) Schlüssel: gepackt in den Link, auf dem Handy wieder ausgepackt */
  let odd = 0, even = 0;
  for (let i = 0; i < 24; i++) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const packed = theme.sgPack(raw);
    assert.strictEqual(packed.length, 33);
    packed[0] === 3 ? odd++ : even++;
    assert.deepStrictEqual([...page.sgUnpack(packed)], [...raw], "unpacked = the uncompressed key");
  }
  assert.ok(odd && even, "both signs of y occurred");
  assert.throws(() => page.sgUnpack(new Uint8Array(32)), "wrong length");
  assert.throws(() => page.sgUnpack(Uint8Array.of(4, ...new Uint8Array(32))), "wrong first byte");
  assert.throws(() => page.sgUnpack(Uint8Array.of(2, ...new Uint8Array(32).fill(255))), "x larger than the field");
  // etwa jedes zweite x liegt nicht auf der Kurve (x³ − 3x + b ist dort kein Quadrat): das fällt auf; was
  // sgUnpack durchlässt, ist ein echter Punkt (WebCrypto prüft das beim Einlesen selbst noch einmal)
  let off = 0, on = 0;
  for (let x = 1; x <= 40; x++) {
    let raw = null;
    try {
      raw = page.sgUnpack(Uint8Array.of(2 + (x & 1), ...new Uint8Array(31), x));
    } catch {
      off++;
    }
    if (raw) on += !!(await crypto.subtle.importKey("raw", raw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
  }
  assert.ok(off >= 8 && on >= 8 && off + on === 40, `not a point on the curve: ${off} rejected, ${on} valid`);
  await assert.rejects(page.sgImport("AAAA"), "broken key in the link is rejected");

  const host = await theme.sgNew(), other = await theme.sgNew();
  assert.strictEqual(host.pub.length, 44, "33 bytes = 44 characters in the link");
  assert.ok(/^[\w-]+$/.test(host.pub), "only characters allowed in a link without escaping");
  assert.strictEqual(host.key.extractable, false, "the private key cannot be exported");
  await assert.rejects(crypto.subtle.exportKey("pkcs8", host.key));
  const pub = await page.sgImport(host.pub), pubOther = await page.sgImport(other.pub);

  /* ---- 2) Lichtzustand: gültig angenommen, verändert oder fremd unterschrieben abgelehnt */
  const state = { v: 1, on: 1, s: 1764150000000, bpm: 120, t: "Titel „mit“ Zeichen   🎉", pal: [[1, 2, 3], [4, 5, 6], [7, 8, 9]], g: { tms: { 123456: 1, abc: 0 } }, d: 0.85 };
  const body = JSON.stringify(state);
  const text = await theme.sgSign(host.key, TOPIC, body);
  assert.strictEqual(text.length, body.length + 94, "94 more characters per message");
  assert.strictEqual(await page.sgOpen(pub, TOPIC, text), body, "valid signature: the signed text comes back");
  // ältere Handyseite: derselbe Text ist gültiges JSON mit allen Feldern und einem zusätzlichen „sg“
  const old = JSON.parse(text);
  assert.strictEqual(old.sg.length, 86);
  delete old.sg;
  assert.deepStrictEqual(old, state);

  assert.strictEqual(await page.sgOpen(pub, TOPIC, text.replace('"on":1', '"on":0')), null, "altered content");
  assert.strictEqual(await page.sgOpen(pub, TOPIC, text.replace('"bpm":120', '"bpm":121')), null);
  assert.strictEqual(await page.sgOpen(pub, TOPIC, text + " "), null, "appended character");
  const flip = text.slice(0, 20) + (text[20] === "A" ? "B" : "A") + text.slice(21);
  assert.strictEqual(await page.sgOpen(pub, TOPIC, flip), null, "altered signature");
  assert.strictEqual(await page.sgOpen(pubOther, TOPIC, text), null, "signature from another key");
  assert.strictEqual(await page.sgOpen(pub, TOPIC, await theme.sgSign(other.key, TOPIC, body)), null, "foreign signer");
  assert.strictEqual(await page.sgOpen(pub, TOPIC.slice(0, -1) + "B", text), null, "other channel");

  /* ---- 3) Antwort an ein Handy: gilt nur auf dessen Thema */
  const reply = JSON.stringify({ v: 1, s: 1764150000000, res: [], r: -1, wr: "max", n: 2 });
  const forA = await theme.sgSign(host.key, TOPIC + "/r/handy-aaaaaa", reply);
  assert.strictEqual(await page.sgOpen(pub, TOPIC + "/r/handy-aaaaaa", forA), reply);
  assert.strictEqual(await page.sgOpen(pub, TOPIC, forA), null, "reply to A as state for everyone");
  assert.strictEqual(await page.sgOpen(pub, TOPIC + "/r/handy-bbbbbb", forA), null, "reply to A used for B");
  assert.strictEqual(await page.sgOpen(pub, TOPIC + "/r/handy-aaaaaa", text), null, "state for everyone as reply to A");

  /* ---- 4) ohne Unterschrift: mit „p“ im Link abgelehnt, ohne „p“ (älteres Theme) wie bisher angenommen */
  const over = JSON.stringify({ v: 1, on: 0, s: 1764150000000 });
  assert.strictEqual(await page.sgOpen(pub, TOPIC, over), null, "\"party ended\" without signature");
  assert.strictEqual(await page.sgOpen(null, TOPIC, over), over, "no key in the link: text is taken as is");
  assert.strictEqual(await page.sgOpen(null, TOPIC, text), text, "no key in the link, new theme: text stays readable");
  // „sg“ muss das erste Feld sein und genau 86 Zeichen haben – sonst gibt es nichts zu prüfen
  const sg = JSON.parse(text).sg;
  for (const bad of ["", "{}", '{"sg":""}', `{"v":1,"sg":"${sg}","on":0}`, `{"sg":"${sg.slice(1)}",${over.slice(1)}`, `{"sg":"${"!".repeat(86)}",${over.slice(1)}`, `{"sg":"${sg}"}`, `{ "sg":"${sg}",${body.slice(1)}`]) {
    assert.strictEqual(await page.sgOpen(pub, TOPIC, bad), null, "rejected: " + bad.slice(0, 30));
  }

  /* ---- 5) die beiden Seiten benutzen die Helfer auch: Senden unterschreibt, Empfangen prüft vor allem anderen */
  const live = read("src/live.js"), phone = read("docs/live/index.html");
  assert.ok(/s\.key, te\.encode\(await sgSign\(s\.sign, topic, JSON\.stringify\(obj\)\)\)/.test(live), "seal() signs what it encrypts");
  assert.ok(/client\?\.publish\(s\.topic, await seal\(s, s\.topic, state\), retain\)/.test(live), "light state and \"party ended\" go through seal()");
  assert.ok(/const topic = `\$\{s\.topic\}\/r\/\$\{id\}`, out = await seal\(s, topic,/.test(live), "replies are signed for their own topic");
  assert.strictEqual((live.match(/\.encrypt\(/g) || []).length, 1, "there is exactly one place that encrypts (seal)");
  assert.ok(/&p=\$\{sign\.pub\}`/.test(live) && /hostUrl: `\$\{url\}&h=/.test(live) && /rcUrl: `\$\{url\}&h=/.test(live), "\"p\" is in all three links");
  const recv = /async function receive\(m, retained, from\) \{([\s\S]*?)\n\}/.exec(phone);
  assert.ok(recv, "receive() found");
  assert.ok(/await sgOpen\(hostPub, from, [^\n]*\.decrypt\(/.test(recv[1]) && /if \(text === null\) return;\s*s = JSON\.parse\(text\);/.test(recv[1]), "receive() verifies before it reads");
  assert.ok(recv[1].indexOf("sgOpen(") < recv[1].indexOf("s.rcs"), "… and before any evaluation");
  assert.ok(/if \(pk\) hostPub = await sgImport\(pk\);\s*key = await/.test(phone), "a broken \"p\" prevents the connection");

  console.log("livesign: ok (key pack/unpack, signature, topic, unsigned, integration)");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
