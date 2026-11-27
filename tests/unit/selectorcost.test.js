// node tests/unit/selectorcost.test.js
// Was Mirages Regeln in Spotifys eigener Oberfläche kosten, hängt am LETZTEN Teil jedes Selektors: danach sortiert
// Chromium die Regeln ein. Trägt er eine Klasse oder ID, wird die Regel nur an Elementen mit dieser Klasse/ID
// probiert; sonst nach dem zuletzt genannten Attribut (an allen Elementen mit diesem Attribut) oder dem Tag – und
// ganz ohne all das an JEDEM Element der Seite. Gemessen mit Chromiums Selektor-Statistik (npm run perf:selectors):
//   · [class*="x"] landet im Fach „hat ein class-Attribut“ – also praktisch überall;
//   · [class*="x"] in einem Teil DAVOR (Vorfahre, Geschwister, :has) ist noch teurer: dann lässt jede Änderung
//     irgendeiner Klasse irgendwo den ganzen Unterbaum neu berechnen (rechte Leiste dreimal auf und zu im
//     Prüfstand: 60 ms Stil statt 11 ms; ohne Mirage 10 ms);
//   · „… *“ und nackte Pseudo-Elemente werden an jedem Element probiert; „::selection“ für alle Elemente war der
//     teuerste einzelne Selektor (jedes Element bekam einen eigenen Auswahl-Stil).
// Diese Prüfung liest nur user.css. Regeln für Mirages eigene Bausteine (#mirage-…, .mirage-…, .m-…) sind
// ausgenommen; für sie gilt nur eine Obergrenze (auch sie werden überall probiert, aber sofort verworfen).
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "..", "Mirage", "user.css"), "utf8");

/* ---- kleines Lesewerk für CSS: Regeln mit Zeile, Selektoren, Teile */
// an Trennzeichen der obersten Ebene teilen (nicht in Klammern, eckigen Klammern oder Anführungszeichen)
function splitTop(s, isSep) {
  const out = [];
  let depth = 0, quote = "", cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      cur += c;
      if (c === "\\") cur += s[++i] ?? "";
      else if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    if (!depth && isSep(c)) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}
function rules(text) {
  // Kommentare durch Leerzeichen ersetzen (Zeilennummern bleiben)
  const src = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const out = [];
  (function walk(from, to, media) {
    let i = from, start = from;
    while (i < to) {
      const c = src[i];
      if (c === ";" || c === "}") start = i + 1;
      else if (c === "{") {
        let depth = 1, j = i + 1;
        for (; j < to && depth; j++) depth += src[j] === "{" ? 1 : src[j] === "}" ? -1 : 0;
        const head = src.slice(start, i).trim();
        if (/^@(media|supports|container|layer|scope)\b/.test(head)) walk(i + 1, j - 1, (media ? media + " " : "") + head);
        else if (!head.startsWith("@")) out.push({ media: media || "", line: src.slice(0, start).split("\n").length + (src.slice(start, i).match(/^\s*/)[0].split("\n").length - 1), selectors: splitTop(head, (ch) => ch === ",").map((s) => s.trim().replace(/\s+/g, " ")), body: src.slice(i + 1, j - 1) });
        i = j - 1;
        start = j;
      }
      i++;
    }
  })(0, src.length, "");
  return out;
}
// Selektor → Teile (zwischen Leerzeichen, >, +, ~); der letzte ist das Ziel
const compounds = (sel) => splitTop(sel.replace(/\s*([>+~])\s*/g, "$1"), (c) => /[\s>+~]/.test(c)).filter(Boolean);
// einfache Bestandteile eines Teils auf oberster Ebene
function simple(compound) {
  const out = [];
  const re = /#[\w-]+|\.[\w-]+|\[\s*([\w-]+)[^\]]*\]|::?[\w-]+(\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))?|\*|[a-zA-Z][\w-]*/gy;
  let m;
  while ((m = re.exec(compound))) {
    const t = m[0];
    if (t[0] === "#") out.push({ kind: "id" });
    else if (t[0] === ".") out.push({ kind: "class" });
    else if (t[0] === "[") out.push({ kind: "attr", name: m[1] });
    else if (t[0] === ":") out.push({ kind: t[1] === ":" ? "pseudo-element" : "pseudo", name: t.replace(/\(.*$/s, ""), arg: m[2] ? m[2].slice(1, -1) : "" });
    else if (t === "*") out.push({ kind: "universal" });
    else out.push({ kind: "tag", name: t });
  }
  return out;
}
// In welches Fach sortiert Chromium die Regel? "ok" | "class-attr" | "universal"
function bucket(compound) {
  const parts = simple(compound);
  if (parts.some((p) => p.kind === "id" || p.kind === "class")) return "ok";
  const attrs = parts.filter((p) => p.kind === "attr");
  if (attrs.length) return attrs[attrs.length - 1].name === "class" ? "class-attr" : "ok";
  // :is()/:where() mit genau einem Selektor zählt wie dieser; Fokus, Links und :root haben eigene Fächer
  for (const p of parts) {
    if (p.kind !== "pseudo") continue;
    if (/^:(focus|focus-visible|link|visited|any-link|root)$/.test(p.name)) return "ok";
    if (/^:(is|where)$/.test(p.name) && splitTop(p.arg, (c) => c === ",").length === 1) {
      const inner = compounds(p.arg.trim());
      const b = bucket(inner[inner.length - 1]);
      if (b !== "universal") return b;
    }
  }
  // Platzhalter und andere Teile von Eingabefeldern (::placeholder, ::-webkit-slider-thumb …) haben ein eigenes Fach;
  // Scrollbalken-Teile (::-webkit-scrollbar…) und ::selection, ::before, ::after nicht
  if (parts.some((p) => p.kind === "pseudo-element" && /^::(placeholder|file-selector-button|-webkit-(?!scrollbar)[w-]+)$/.test(p.name))) return "ok";
  if (parts.some((p) => p.kind === "tag")) return "ok";
  return "universal";
}
// gehört die Regel zu Mirages eigenen Bausteinen? (Zustandsklassen an <html> zählen nicht)
const own = (sel) => /#mirage-|\.mirage-|\.m-[a-z]/.test(sel.replace(/^(html|:root)[^\s>+~]*/, ""));
// [class…] außerhalb des Ziels (Vorfahre, Geschwister) oder in einem :has() irgendwo
function classAttrBefore(sel) {
  const c = compounds(sel);
  if (c.slice(0, -1).some((x) => /\[\s*class\b/.test(x))) return true;
  return /:has\([^]*\[\s*class\b/.test(sel);
}

/* ---- das Lesewerk selbst (sonst prüft die Prüfung nichts) */
assert.deepStrictEqual(compounds(':is(.a, #b) > div:not(.c) [x="1 2"]::before'), [":is(.a, #b)", "div:not(.c)", '[x="1 2"]::before']);
assert.strictEqual(bucket(".a"), "ok");
assert.strictEqual(bucket("div:not(.c)"), "ok");
assert.strictEqual(bucket('[data-encore-id="chip"]'), "ok");
assert.strictEqual(bucket('[class*="chip__inner"]'), "class-attr");
assert.strictEqual(bucket('button[class*="chip--"]'), "class-attr", "ein Tag davor hilft nicht: das Attribut-Fach geht vor");
assert.strictEqual(bucket('button[class*="chip--"][aria-checked="true"]'), "ok", "das zuletzt genannte Attribut bestimmt das Fach");
assert.strictEqual(bucket("*"), "universal");
assert.strictEqual(bucket("::selection"), "universal");
assert.strictEqual(bucket("*::before"), "universal");
assert.strictEqual(bucket("::placeholder"), "ok");
assert.strictEqual(bucket("::-webkit-scrollbar-thumb"), "universal");
assert.strictEqual(bucket("span:not(:not([class*=\"chip__inner\"]))"), "ok", "so geschrieben zählt das Tag");
assert.strictEqual(bucket(":is(.a, .b)"), "universal");
assert.strictEqual(bucket(":is(.a)"), "ok");
assert.strictEqual(bucket(":hover"), "universal");
assert.strictEqual(bucket(":focus-visible"), "ok");
assert.ok(own("html.mirage-light #mirage-immersive *") && own(".m-enter .x > *") && !own("html.mirage-calm .Root *") && !own(".main-card-card"));
assert.ok(classAttrBefore('[class*="a"] > [class*="b"]') && classAttrBefore('.card:has([class*="ircular"]) img') && !classAttrBefore('.card img:not([class*="ircular"])'));
const all = rules(css);
assert.ok(all.length > 1200, `Regeln gelesen: ${all.length}`);
assert.ok(all.some((r) => r.selectors.includes(".main-card-card") && /isolation: isolate/.test(r.body)));
assert.ok(!all.some((r) => r.selectors.some((s) => /^(from|to|\d+%)$/.test(s))), "@keyframes werden übersprungen");

/* ---- 1) Regeln für Spotifys Oberfläche: das Ziel trägt Klasse, ID, Tag oder ein Attribut (nicht class) */
// Ausnahmen, je mit Grund. Wer hier etwas ergänzt, misst vorher (npm run perf:selectors).
const ALLOW = {
  // Scrollbalken gibt es an beliebigen Elementen; Chromium kennt dafür kein eigenes Fach. Auf Bereiche beschränken
  // hieße, anderswo (Menüs, Textfelder) Spotifys graue Balken zu zeigen. Die Regel trifft nie ein Element selbst.
  "::-webkit-scrollbar-thumb": "muss überall gelten (neben .os-scrollbar-handle)",
  // Kinder ohne feste Klasse. Der Teil davor nennt eine Klasse oder ein seltenes Attribut: Chromiums Vorfahren-Filter
  // verwirft die Regel an fast allen Elementen, bevor verglichen wird (gemessen: 11 798 von 11 810 Versuchen).
  '[data-encore-id="chip"][aria-checked="true"] *': "Schrift im gewählten Chip erbt die Farbe; Inhalt ohne feste Klasse",
  '.main-globalNav-searchSection [role="listbox"] > *': "Liste der Suchvorschläge: Kinder ohne feste Klasse",
  '[role="listbox"]:is(#search-dropdown, [id*="search"][id$="dropdown"], [id*="searches"][id*="dropdown"]) > *': "wie oben (nur ein Schritt zum Elternteil)",
  ".main-entityHeader-metaData *": "Angaben im Seitenkopf: beliebiger Inhalt ohne Fläche",
  'html[data-m-page="artist"] .main-entityHeader-headerText > *': "nur auf der Künstlerseite",
  "html.m-pip .bEhb_FeKn_j0Not8O0Ua > *": "nur im Mini-Player-Fenster (eigenes Dokument)",
  // animation-play-state vererbt sich nicht: zum Anhalten muss jedes Element getroffen werden. Solange die Klasse
  // an <html> fehlt, verwirft Chromium diese Regeln vor dem Vergleich (Vorfahren-Filter).
  "html.mirage-im-open .Root *": "nur bei offenem Immersiv-Modus; hält alle Animationen darunter an",
  "html.mirage-im-open .Root *::before": "wie oben",
  "html.mirage-im-open .Root *::after": "wie oben",
  "html.mirage-calm .Root *": "nur im ruhigen Modus; hält alle Animationen an",
  "html.mirage-calm .Root *::before": "wie oben",
  "html.mirage-calm .Root *::after": "wie oben",
};
const seen = new Set();
const bad = [];
let ownUniversal = 0;
for (const r of all) {
  // Regeln, die nur bei „weniger Bewegung“, erzwungenen Farben o. Ä. gelten, lädt Chromium sonst gar nicht; ebenso
  // Rückfälle für alte Clients in „@supports not (…)“
  if (/prefers-reduced-motion|forced-colors|prefers-reduced-transparency|prefers-contrast|@supports not /.test(r.media)) continue;
  for (const sel of r.selectors) {
    const c = compounds(sel), b = bucket(c[c.length - 1]);
    if (own(sel)) {
      if (b !== "ok") ownUniversal++;
      continue;
    }
    const why = b === "universal" ? "wird an jedem Element probiert (Ziel ohne Klasse, ID, Tag oder Attribut)"
      : b === "class-attr" ? "wird an jedem Element mit class-Attribut probiert ([class…] am Ziel: data-encore-id oder feste Klasse nehmen, oder ein zweites Attribut dahinter)"
      : classAttrBefore(sel) ? "[class…] vor dem Ziel: jede Klassen-Änderung irgendwo berechnet den Unterbaum neu" : "";
    if (!why) continue;
    if (ALLOW[sel]) seen.add(sel);
    else bad.push(`Zeile ${r.line}: ${sel}\n      ${why}`);
  }
}
assert.deepStrictEqual(bad, [], "teure Selektoren für Spotifys Oberfläche:\n  " + bad.join("\n  ") + "\n");
for (const k of Object.keys(ALLOW)) assert.ok(seen.has(k), `Ausnahme ohne Regel (aus ALLOW streichen): ${k}`);

/* ---- 2) Mirages eigene Bausteine: Regeln ohne Klasse/ID/Tag/Attribut am Ziel (#mirage-immersive * …) werden auch an
        jedem Spotify-Element probiert – sofort verworfen, aber nicht umsonst. Die Zahl soll nicht wachsen. */
const OWN_MAX = 30;
assert.ok(ownUniversal <= OWN_MAX, `${ownUniversal} eigene Regeln enden auf „*“ oder :is(.a, .b) (Grenze ${OWN_MAX}): das Ziel bitte mit Klasse schreiben`);

/* ---- 3) Übergänge an Spotifys Karten, Zeilen und Knöpfen nennen ihre Eigenschaften (nie „all“): sonst startet
        jede Farbänderung des Covers Übergänge an Hunderten Elementen */
for (const r of all) {
  if (r.selectors.every(own)) continue;
  const t = /(?:^|;)\s*transition:\s*([^;]+)/.exec(r.body);
  if (t) assert.ok(!/(^|,)\s*(all\b|[\d.]+m?s)/.test(t[1].trim()), `Zeile ${r.line}: transition ohne Eigenschaft oder mit „all“ (${r.selectors[0]})`);
}

console.log(`selectorcost: ok (${all.length} Regeln, ${Object.keys(ALLOW).length} begründete Ausnahmen, ${ownUniversal} eigene Sammel-Regeln)`);
