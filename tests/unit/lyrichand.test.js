// node tests/unit/lyrichand.test.js
// Handschrift nach Genre (src/lyrichand.js): Genre + Stimmung → Handschrift (unbekannt → keine, dann ist der Plan
// genau der bisherige), Vorräte und Sperrliste werden von der vorhandenen Wahl (pickTreatments) eingehalten, „Dezent“
// bleibt bei Größe/Stärke/Farbe, eine späte Handschrift wird erst ab der nächsten Zeile bzw. dem nächsten Teil
// gemalt – und die Zusagen des verspielten Stils gelten über die neuen Beispiel-Songs weiter (Vorlauf, Landung auf
// dem Einsatz, Last je Zeile, sichere Größen, Schrift-Fenster, Farben nur aus den lesbaren Arten).
const assert = require("assert");
const { load } = require("./load.js");
const { HANDS, HAND_NAMES, HAND_CONF, handFor, songTone, handDeck, handRole, applyFrom } = load("lyrichand.js");
const { planPlayful, paintPlayful, pickTreatments, motionLoad, sungAt } = load("lyricstyle.js");
const { RECIPES, songDeck, allowed, LEAD_MAX } = load("lyricdeck.js");
const { PFONTS, windowFonts } = load("lyricfont.js");
const { KINDS } = load("lyriccolor.js");
const { FAMILIES, familyOf } = load("genres.js");
const { LEX, NEG } = load("lexicon.js");
const { SONGS, build } = require("./fixtures/playful-songs.js");
const { HAND_SONGS, buildHand } = require("./fixtures/hand-songs.js");

/* ---- Daten: jede Handschrift nennt nur Rezepte, Schriften und Farbarten, die es gibt */
{
  assert.ok(HAND_NAMES.length >= 7 && HAND_NAMES.length <= 10, "etwa sechs bis acht Handschriften (plus Pop): " + HAND_NAMES.length);
  assert.deepEqual(HANDS.pop, {}, "Pop ist der bisherige Stil");
  for (const [name, H] of Object.entries(HANDS)) {
    if (name === "pop") continue;
    for (const [part, list] of Object.entries(H.pools)) {
      assert.ok(["verse", "pre", "chorus", "hit", "drop", "bridge", "calm", "rap", "ballad", "shout"].includes(part), `${name}: Teil ${part}`);
      for (const t of list) {
        assert.ok(RECIPES[t] && !RECIPES[t].only, `${name}.${part}: Rezept ${t}`);
        assert.ok(!H.ban.includes(t), `${name}: ${t} steht im Vorrat und auf der Sperrliste`);
      }
    }
    for (const t of H.ban) assert.ok(RECIPES[t], `${name}: gesperrtes Rezept ${t}`);
    for (const r of [...H.fonts, ...Object.values(H.part || {}), H.punch, H.held, H.keyFont].filter(Boolean)) assert.ok(PFONTS[r], `${name}: Schrift ${r}`);
    for (const r of Object.values(H.part || {})) assert.ok(H.fonts.includes(r), `${name}: Schrift ${r} des Teils gehört zu den Schriften`);
    if (H.accent) assert.ok(KINDS[H.accent.kind] && ["rhyme", "loud", "hook", "bar"].includes(H.accent.on), `${name}: Akzent`);
    assert.ok(H.lead[0] > 0 && H.lead[0] <= 1 && H.lead[1] <= LEAD_MAX, `${name}: Landung innerhalb des Vorlaufs`);
    for (const z of Object.values(H.size || {})) assert.ok(z >= 0.9 && z <= 1.1, `${name}: Größe ${z}`);
  }
}

/* ---- Wahl: Genre (Spielart/Familie) → Handschrift; unbekannt, unsicher, Gesprochenes → keine */
{
  const info = (key, conf = 0.8, extra = {}) => ({ key, family: familyOf(key), conf, auto: { key, family: familyOf(key), conf }, ...extra });
  const want = {
    trap: "rap", deutschrap: "rap", boombap: "rap", khiphop: "rap", rnb: "swing", neosoul: "swing", vocaljazz: "swing", blues: "swing",
    house: "grid", techno: "grid", dnb: "grid", punk: "rock", classicrock: "rock", softrock: "ballad", heavymetal: "metal", metalcore: "metal",
    pop: "pop", dancepop: "pop", kpop: "pop", ballad: "ballad", indiefolk: "ballad", reggaeton: "sway", afrobeat: "sway", salsa: "sway",
    schlager: "anthem", partyschlager: "anthem", eurodance: "anthem", classical: "", ambient: "", comedy: "",
  };
  for (const [key, hand] of Object.entries(want)) assert.equal(handFor(info(key)), hand, `${key} → ${hand || "keine"}`);
  // jede Spielart aus genres.js ergibt eine bekannte Handschrift oder keine
  for (const keys of Object.values(FAMILIES)) for (const k of keys) assert.ok(["", ...HAND_NAMES].includes(handFor(info(k))), k);
  assert.equal(handFor(null), "");
  assert.equal(handFor({ key: "pop", why: "", bpm: 0 }), "", "noch nichts erkannt");
  assert.equal(handFor(info("trap", HAND_CONF - 0.05)), "", "unsicher erkannt: wie bisher");
  assert.equal(handFor(info("trap", 0.8, { talk: "talk" })), "", "Gesprochenes");
  // von Hand je Künstler festgelegt zählt immer – auch gegen die Erkennung
  assert.equal(handFor({ key: "heavymetal", family: "metal", conf: 1, manual: true, auto: { key: "pop", family: "pop", conf: 0.9 } }), "metal");
  // ein fest gewählter Party-Stil sagt nichts über den Song: es zählt die Erkennung
  assert.equal(handFor({ key: "techno", family: "electronic", conf: 0.1, manual: false, auto: { key: "pop", family: "pop", conf: 0.1 } }), "");
}

/* ---- Stimmung */
{
  assert.equal(songTone([], null, { v: -0.6 }), "dark");
  assert.equal(songTone([], null, { v: 0.5 }), "bright");
  assert.equal(songTone([], null, { v: 0 }), "");
  assert.equal(songTone([], null), "", "ohne Liedtext und Analyse: keine");
  const sad = ["tears and pain", "lonely broken heart", "cry in the dark", "sad and cold alone", "I hate goodbye"].map((text, i) => ({ t: i * 1000, text }));
  assert.equal(songTone(sad, null), "dark");
}

/* ---- Deck: Vorräte der Handschrift vorn, die des Songs dahinter; Pop und „keine“ lassen das Deck, wie es ist */
{
  const base = songDeck("song1", "playful");
  assert.strictEqual(handDeck(base, "", ""), base);
  assert.strictEqual(handDeck(base, "pop", "dark"), base);
  assert.strictEqual(handDeck(base, "gibtsnicht", ""), base);
  for (const name of HAND_NAMES.filter((n) => n !== "pop")) {
    for (const level of ["playful", "wild"]) {
      const b = songDeck("song1", level), d = handDeck(b, name, "");
      assert.notStrictEqual(d, b);
      assert.equal(d.hand.name, name);
      for (const [part, list] of Object.entries(HANDS[name].pools)) {
        const mine = list.filter((t) => allowed(t, level));
        assert.deepEqual(d[part].slice(0, mine.length), mine, `${name}.${part}: Vorrat der Handschrift vorn`);
        for (const t of d[part]) assert.ok(!d.ban.has(t), `${name}.${part}: ${t} gesperrt`);
      }
      assert.deepEqual(d.fonts, HANDS[name].fonts);
      assert.ok(d.amp >= 0.6 && d.amp <= 1.35);
    }
    // „Dezent“: keine Vorräte, keine Schriften, keine Sperrliste – nur Betonung, Größe/Stärke und Farbstimmung
    const s = handDeck(songDeck("song1", "subtle"), name, "");
    assert.ok(!s.ban && !s.w && !s.fonts.length && s.hand.name === name && !s.hand.part && !s.hand.track);
    assert.deepEqual(s.verse, songDeck("song1", "subtle").verse);
  }
  // dunkel: nichts hüpft, weniger Ausschlag und Sättigung
  const n = handDeck(songDeck("song1"), "sway", ""), dk = handDeck(songDeck("song1"), "sway", "dark");
  assert.ok(dk.ban.has("bounce") && !n.ban.has("bounce") && dk.amp < n.amp && dk.grade.sat < n.grade.sat);
  assert.ok(!dk.chorus.includes("bounce") && n.chorus.includes("bounce"));
  assert.equal(handRole({ part: { chorus: "wide", rap: "mono" } }, { kind: "chorus" }), "wide");
  assert.equal(handRole({ part: { chorus: "wide", rap: "mono" } }, { kind: "verse", rap: true }), "mono");
  assert.equal(handRole(null, { kind: "chorus" }), "");
}

/* ---- Die Wahl hält sich an Vorrat und Sperrliste (feste Folge aus Saat und Merkmalen) */
{
  const feats = [];
  const kinds = ["verse", "verse", "verse", "verse", "pre", "pre", "chorus", "chorus", "chorus", "chorus", "verse", "verse", "bridge", "bridge", "chorus", "chorus"];
  for (let r = 0; r < 3; r++) kinds.forEach((kind, k) => feats.push({ i: feats.length, kind, n: 4 + (k % 4), rate: 3, energy: 0, mood: 0, words: true, key: "l" + r + "_" + k, keyStrength: 0.6, first: k === 6, segs: 1 }));
  for (const name of HAND_NAMES.filter((n) => n !== "pop")) {
    const H = HANDS[name], mine = new Set(Object.values(H.pools).flat());
    let inPool = 0, inPool0 = 0, all = 0;
    for (const seed of ["s1", "s2", "s3", "s4", "s5", "s6"]) {
      const base = songDeck(seed), deck = handDeck(base, name, "");
      const got = pickTreatments(feats, deck), got0 = pickTreatments(feats, base);
      assert.deepEqual(got, pickTreatments(feats, handDeck(songDeck(seed), name, "")), "gleiche Saat, gleiche Wahl");
      for (const t of got) assert.ok(!deck.ban.has(t), `${name}/${seed}: gesperrtes Rezept ${t} gewählt`);
      inPool += got.filter((t) => mine.has(t)).length;
      inPool0 += got0.filter((t) => mine.has(t)).length;
      all += got.length;
      // weiter Abwechslung: nie dreimal dasselbe hintereinander, mindestens sechs verschiedene
      for (let k = 2; k < got.length; k++) assert.ok(!(got[k] === got[k - 1] && got[k] === got[k - 2]), `${name}/${seed}: dreimal ${got[k]}`);
      assert.ok(new Set(got).size >= 6, `${name}/${seed}: nur ${new Set(got).size} Rezepte`);
    }
    assert.ok(inPool / all >= 0.6, `${name}: nur ${Math.round((100 * inPool) / all)} % der Zeilen aus dem Vorrat der Handschrift`);
    assert.ok(inPool > inPool0 * 1.3, `${name}: die Handschrift lenkt die Wahl kaum (${inPool} gegen ${inPool0} ohne)`);
  }
}

/* ---- Ohne Genre: der Plan ist genau der bisherige (auch mit „pop“ und mit unbekanntem Namen) */
{
  const strip = (plan) => JSON.stringify(plan.map((p) => ({ t: p.t, v: p.v, cls: p.cls, vars: p.vars, font: p.font, words: p.words })));
  for (const name of Object.keys(SONGS)) {
    for (const level of ["subtle", "playful", "wild"]) {
      const s = build(name), o = { lexicon: LEX, neg: NEG, parts: s.parts, level, seed: name };
      const a = planPlayful(s.lines, s.words, null, o);
      assert.equal(a.hand, "");
      assert.equal(strip(planPlayful(s.lines, s.words, null, { ...o, hand: "" })), strip(a));
      assert.equal(strip(planPlayful(s.lines, s.words, null, { ...o, hand: "pop", mood: { v: -1 } })), strip(a), `${name}/${level}: Pop = bisher`);
      assert.equal(strip(planPlayful(s.lines, s.words, null, { ...o, hand: "nix" })), strip(a));
      assert.ok(a.every((p) => !p.cls.some((c) => c.startsWith("is-p-h"))), "keine Klassen der Handschrift");
    }
  }
}

/* ---- Beispiel-Songs je Handschrift: erkennbar anders, und die Zusagen gelten weiter */
{
  const HAND_CLS = new Set(["is-p-hw", "is-p-htr", "is-p-hsl", "is-p-up"]);
  const stats = [];
  let words = 0;
  for (const name of Object.keys(HAND_SONGS)) {
    const s = buildHand(name), hand = handFor(s.info);
    assert.equal(hand, s.hand, `${name}: Genre ${s.info.key} → ${s.hand}`);
    const d = { beats: s.beats, bars: s.beats.filter((_, k) => k % 4 === 0), segs: [], avg: -10 };
    for (const level of ["subtle", "playful", "wild"]) {
      for (const tone of [0, -0.6, 0.6]) {
        for (const seed of ["a", "b"]) {
          const o = { lexicon: LEX, neg: NEG, parts: s.parts, level, seed: name + seed, mood: { v: tone } };
          const plan = planPlayful(s.lines, s.words, d, { ...o, hand });
          assert.equal(plan.hand, hand === "pop" ? "" : hand);
          assert.equal(plan.sets.length, s.lines.length);
          const H = HANDS[hand], ban = plan.deck.ban || new Set();
          const fonts = plan.map((p) => p.font || { line: "", word: "" });
          plan.forEach((p, i) => {
            if (p.t) assert.ok(!ban.has(p.t), `${name}/${level}: gesperrtes Rezept ${p.t}`);
            assert.ok(motionLoad(p) <= 24, `${name}/${level}: ${motionLoad(p)} bewegte Elemente`);
            // Größe der Zeile bleibt im Rahmen (Handschrift × Wiederholung)
            const prz = Number(p.vars["--prz"] || 1);
            assert.ok(prz >= 0.8 && prz <= 1.2, `${name}: --prz ${prz}`);
            if (level === "subtle") {
              // „Dezent“: nur Größe, Stärke, Farbe
              assert.ok(!p.cls.some((c) => c.startsWith("is-f-") || c === "is-p-htr" || c === "is-p-hsl" || c === "is-p-up"), `${name}: Dezent mit ${p.cls}`);
              assert.ok(!p.words.some((w) => w.cls.some((c) => c.startsWith("is-f-") || c === "is-p-ital")));
            }
            // Großbuchstaben nur für kurze Zeilen, dort nie mit der Höhen-Grenze für eine Reihe
            if (p.cls.includes("is-p-up")) assert.ok([...s.lines[i].text].length <= 22 && (!p.cls.includes("is-p-len1") || [...s.lines[i].text].length * 1.18 * 0.92 <= 22), "Großbuchstaben: " + s.lines[i].text);
            // die Längen-Klasse (Höhen-Grenze in Party) ist mit Handschrift nie großzügiger als ohne
            {
              const n = [...s.lines[i].text.trim()].length;
              if (p.cls.includes("is-p-len1")) assert.ok(n <= 22);
              if (p.cls.includes("is-p-len2")) assert.ok(n <= 40);
            }
            // Schrift der Zeile: aus den Schriften der Handschrift; im Fenster aus fünf Zeilen höchstens zwei
            if (hand !== "pop" && level !== "subtle" && fonts[i].line) assert.ok(H.fonts.includes(fonts[i].line), `${name}: Schrift ${fonts[i].line}`);
            assert.ok(windowFonts(fonts, i) <= 2 + (hand !== "pop" && H.held ? 0 : 0), `${name}: zu viele Schriften im Fenster`);
            p.words.forEach((pw, k) => {
              const w = s.words[i][k];
              words++;
              assert.ok(pw.lead <= LEAD_MAX, `${name} ${p.t}: Vorlauf ${pw.lead}`);
              assert.equal(parseFloat(pw.vars["--pl"] || "0"), pw.lead, "Vorlauf = Landedauer");
              // Landung auf dem Einsatz (±40 ms): Auslösen (sungAt) + Überblendung
              let T = null;
              for (let pos = w.a - 400; pos <= w.a + 400 && T == null; pos++) if (sungAt({ a: w.a, lead: pw.lead }, pos)) T = pos;
              assert.ok(Math.abs(T + pw.lead - w.a) <= 40, `${name} ${p.t} „${w.text}“: ${T + pw.lead - w.a} ms neben dem Einsatz`);
              const z = Number(pw.vars["--pz"] || 1);
              assert.ok(z >= 0.84 && z <= 1.3, `${name}: Wortgröße ${z}`);
              for (const c of pw.cls) if (c.startsWith("is-k-")) assert.ok(KINDS[c.slice(5)], `${name}: Farbart ${c}`);
            });
          });
          if (level === "playful" && tone === 0 && seed === "a") {
            const base = planPlayful(s.lines, s.words, d, o);
            const diff = plan.filter((p, i) => p.t !== base[i].t || (p.font?.line || "") !== (base[i].font?.line || "") || p.cls.some((c) => HAND_CLS.has(c))).length;
            const share = diff / plan.length;
            const top = Object.entries(plan.reduce((m, p) => ((m[p.t] = (m[p.t] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([t, c]) => t + "×" + c).join(" ");
            const fl = fonts.reduce((m, f) => (f.line ? ((m[f.line] = (m[f.line] || 0) + 1), m) : m), {});
            stats.push(`${name.padEnd(8)} ${hand.padEnd(7)} ${Math.round(share * 100)} % anders · ${top} · Schriften ${JSON.stringify(fl)}`);
            if (hand !== "pop") assert.ok(share >= 0.5, `${name}: nur ${Math.round(share * 100)} % der Zeilen unterscheiden sich vom Stil ohne Genre`);
            else assert.equal(diff, 0);
          }
        }
      }
    }
  }
  assert.ok(words > 20000, "zu wenige Wörter geprüft: " + words);
  if (process.env.VERBOSE) console.log(stats.join("\n"));
  // die Handschriften unterscheiden sich untereinander: derselbe Song, andere Handschrift → andere Rezepte
  const s = buildHand("pop1");
  const sig = (hand) => planPlayful(s.lines, s.words, null, { lexicon: LEX, neg: NEG, parts: s.parts, seed: "same", hand }).map((p) => p.t + ":" + (p.font?.line || "")).join(",");
  const sigs = HAND_NAMES.map(sig);
  assert.equal(new Set(sigs).size, HAND_NAMES.length, "zwei Handschriften spielen denselben Song gleich");
  // Besonderheiten: Rap färbt Binnenreime und setzt die Pointe in die zweite Schrift, Ballade/Soul setzen gehaltene
  // Wörter kursiv, Rock steht schräg, Metal gesperrt und schwer, Elektronisch/Metal kurze Refrain-Zeilen in Großbuchstaben
  const has = (name, test) => {
    const x = buildHand(name);
    return planPlayful(x.lines, x.words, null, { lexicon: LEX, neg: NEG, parts: x.parts, seed: name, hand: x.hand }).some(test);
  };
  assert.ok(has("rap1", (p) => p.words.some((w) => w.cls.includes("is-k-party"))), "Rap: Reimwörter in der Akzentfarbe");
  assert.ok(has("rap2", (p) => p.words.length && p.words[p.words.length - 1].cls.includes("is-f-shout") && !p.cls.includes("is-f-shout")), "Rap: Pointe in der zweiten Schrift");
  assert.ok(has("ballad1", (p) => p.words.some((w) => w.cls.includes("is-p-ital") && w.cls.includes("is-f-serif"))), "Ballade: gehaltenes Wort kursiv");
  assert.ok(has("rock1", (p) => p.cls.includes("is-p-hsl") && p.vars["--phs"] === "italic"), "Rock: schräg");
  assert.ok(has("metal1", (p) => p.cls.includes("is-p-htr") && p.cls.includes("is-p-hw") && p.vars["--phw"] === "900"), "Metal: gesperrt und schwer");
  assert.ok(has("metal1", (p) => p.cls.includes("is-p-up")) && has("grid2", (p) => p.cls.includes("is-p-up")), "kurze Refrain-Zeilen in Großbuchstaben");
  assert.ok(has("anthem1", (p) => p.cls.includes("is-p-chorus") && Number(p.vars["--prz"]) > 1), "Hymne: Refrain größer");
}

/* ---- Späte Handschrift: erst ab der nächsten Zeile bzw. dem nächsten Teil */
{
  const V = "is-p-verse", C = "is-p-chorus";
  const sets = [V, V, V, V, C, C, C, C, V, V, V, V, V, V];
  assert.equal(applyFrom(-2, -1, sets), 0, "noch keine Zeile im Bild: alles");
  assert.equal(applyFrom(-1, -1, sets), 0);
  assert.equal(applyFrom(-1, 0, sets), 4, "die vorbereitete erste Zeile bleibt; der Refrain beginnt in Reichweite: erst dort");
  assert.equal(applyFrom(8, -1, sets), 9, "keine Grenze in Reichweite: nächste Zeile");
  assert.equal(applyFrom(0, 1, sets), 4, "Teil-Grenze in Reichweite: erst dort");
  assert.equal(applyFrom(2, 3, sets), 4);
  assert.equal(applyFrom(4, -1, sets), 8, "Ende des Refrains in Reichweite: mit der nächsten Strophe");
  assert.equal(applyFrom(9, 10, sets), 11);
  assert.equal(applyFrom(13, -1, sets), 14, "letzte Zeile aktiv: nichts mehr");
  for (let a = -2; a < sets.length; a++) for (const p of [-1, Math.min(a + 1, sets.length - 1)]) {
    const from = applyFrom(a, p, sets);
    assert.ok(a < 0 && p < 0 ? from === 0 : from > Math.max(a, p), "die aktive und die vorbereitete Zeile werden nie neu gemalt");
  }

  // Malen mit „from“: Zeilen davor bleiben unangetastet (Klassen, Variablen, Vorlauf), ab dort steht der neue Plan
  const mk = () => {
    const set = new Set(), style = new Map();
    return {
      classList: { add: (...c) => c.forEach((x) => set.add(x)), remove: (...c) => c.forEach((x) => set.delete(x)), contains: (c) => set.has(c), [Symbol.iterator]: () => set[Symbol.iterator]() },
      style: { setProperty: (k, v) => style.set(k, v), removeProperty: (k) => style.delete(k) }, dataset: {}, set, vars: style, textContent: "",
    };
  };
  const s = buildHand("metal1");
  const o = { lexicon: LEX, neg: NEG, parts: s.parts, seed: "late" };
  const lineEls = s.lines.map(mk), wl = s.words.map((ws) => ws.map((w) => ({ ...w, el: mk() })));
  const snap = () => lineEls.map((e, i) => JSON.stringify([[...e.set].sort(), [...e.vars].sort(), wl[i].map((w) => [[...w.el.set].sort(), [...w.el.vars].sort(), w.lead])]));
  const base = planPlayful(s.lines, s.words, null, o), late = planPlayful(s.lines, s.words, null, { ...o, hand: "metal" });
  paintPlayful(lineEls, base, wl, 0);
  const before = snap();
  const from = applyFrom(5, 6, late.sets);
  assert.ok(from >= 7);
  paintPlayful(lineEls, late, wl, 5, from);
  const after = snap();
  for (let i = 0; i < from; i++) assert.equal(after[i], before[i], `Zeile ${i} vor der Grenze wurde neu gemalt`);
  const fresh = s.lines.map(mk), wl2 = s.words.map((ws) => ws.map((w) => ({ ...w, el: mk() })));
  paintPlayful(fresh, late, wl2, 0);
  const want = fresh.map((e, i) => JSON.stringify([[...e.set].sort(), [...e.vars].sort(), wl2[i].map((w) => [[...w.el.set].sort(), [...w.el.vars].sort(), w.lead])]));
  for (let i = from; i < s.lines.length; i++) assert.equal(after[i], want[i], `Zeile ${i} ab der Grenze trägt nicht den neuen Plan`);
  assert.ok(after.slice(from).some((x) => x.includes("is-p-hd-metal")) && !after.slice(0, from).some((x) => x.includes("is-p-hd-metal")));
}

console.log(`lyrichand: ${HAND_NAMES.length} Handschriften, ${Object.keys(HAND_SONGS).length} Beispiel-Songs, ok`);
