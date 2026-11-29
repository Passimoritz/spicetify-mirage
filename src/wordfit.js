// [1.35] Ganze Wörter im Liedtext: ein Wort bricht nie mitten im Wort um – in keiner Ansicht, keinem Stil und keiner
// Fenstergröße. Gemeldet (Party, verspielter Stil, Akustik): „(Iridescent)“ stand groß und im Bogen, breiter als die
// Zeile, und brach als „(Iridescen“ / „t)“ um.
// Ursache: .m-im-line hat overflow-wrap: anywhere (Not-Umbruch mitten im Wort), und im verspielten Stil war jedes Wort
// ein inline-block mit max-width: 100 % – zu breite Wörter wurden auf die Zeilenbreite gekappt und brachen in sich um;
// in Buchstaben zerlegte Wörter (.m-ch, selbst inline-blocks) durften zwischen jedem Buchstaben umbrechen.
// Jetzt: CSS macht Wörter unteilbar (white-space: nowrap, kein overflow-wrap im Wort, Block „1.35 ganze Wörter“ in
// user.css), und fitWords setzt ein Wort, das breiter ist als der Platz seiner Zeile, gerade so viel kleiner, dass es
// hineinpasst (--pwfit, nie unter FLOOR; reicht das nicht, rückt es die Buchstaben etwas enger – is-wsq –, und erst
// dann ragt es sichtbar über den Rand, statt abgeschnitten oder zerteilt zu werden).
// Ohne Abhängigkeiten: der e2e-Fall „lyric-words“ lädt genau diese Datei in die Seite.

// Schriften ohne Leerzeichen zwischen den Wörtern (CJK, Thai …): dort IST der Umbruch zwischen Zeichen richtig – solche
// „Wörter“ (oft eine ganze Zeile) bleiben umbrechbar (is-wb) und werden nicht eingepasst
export const BREAKABLE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}]/u;
// kleinste Verkleinerung eines Worts; darunter rücken die Buchstaben enger (is-wsq, user.css)
export const FLOOR = 0.45;
// in Zeilen ohne einzelne Wörter (normaler Stil ohne Karaoke, nicht zeitgenaue Texte) werden nur Wörter ab dieser Länge
// eingefasst – kürzere passen in jede Zeile
export const ATOM_MIN = 7;
const WJ = "⁠";

// Klasse für ein Wort: umbrechbar (is-wb) oder keine
export const wordClass = (text) => (BREAKABLE.test(String(text || "")) ? "is-wb" : "");

// Silben eines Worts ohne Leerzeichen dazwischen (Silbenzeiten, sp: false): zwischen zwei inline-blocks bricht der
// Browser sonst um – mitten im Wort. Ein Wort-Verbinder (U+2060, unsichtbar, ohne Breite) verbietet das; nur zwischen
// zwei Buchstaben, die keine umbrechbare Schrift sind (Japanisch in Silben bricht weiter zwischen den Silben um)
export function joinAfter(a, b) {
  const x = [...String(a || "")].pop() || "", y = [...String(b || "")][0] || "";
  if (!x || !y || /\s/u.test(x) || /\s/u.test(y) || BREAKABLE.test(x) || BREAKABLE.test(y)) return "";
  return WJ;
}

// Zeile ohne einzelne Wörter: lange Wörter (ab ATOM_MIN Zeichen, keine umbrechbare Schrift) in <span class="m-wl">
// einfassen, damit fitWords sie messen und verkleinern kann. → Zahl der eingefassten Wörter
export function atomize(el) {
  const doc = el?.ownerDocument;
  if (!doc) return 0;
  const texts = [];
  const tw = doc.createTreeWalker(el, 4);
  for (let n; (n = tw.nextNode()); ) texts.push(n);
  let count = 0;
  for (const n of texts) {
    const s = n.data;
    let last = 0, frag = null;
    for (const m of s.matchAll(/\S+/gu)) {
      if ([...m[0]].length < ATOM_MIN || BREAKABLE.test(m[0])) continue;
      frag ||= doc.createDocumentFragment();
      if (m.index > last) frag.append(s.slice(last, m.index));
      const sp = doc.createElement("span");
      sp.className = "m-wl";
      sp.textContent = m[0];
      frag.append(sp);
      last = m.index + m[0].length;
      count++;
    }
    if (!frag) continue;
    if (last < s.length) frag.append(s.slice(last));
    n.replaceWith(frag);
  }
  return count;
}

// Faktor aus Platz und natürlicher Breite: 1, wenn es passt; sonst knapp darunter (2 % Luft für Kantenglättung und
// die nicht ganz lineare Breite kleinerer Schrift), nie unter FLOOR
export function fitFactor(avail, nat) {
  if (!(nat > 0) || !(avail > 0) || nat <= avail) return 1;
  return Math.max(FLOOR, Math.floor((avail / nat) * 0.98 * 1000) / 1000);
}

// Wörter der Zeilen einpassen. key: Zustand, in dem gemessen wird (Fenstergröße, Ansicht, Stil …) – Zeilen, die schon
// in diesem Zustand eingepasst sind, bleiben unberührt (ein Zeilenwechsel kostet so nichts). Erst alle Zeilen lesen,
// dann schreiben: höchstens ein Layout, und nur, wenn vorher eingepasste Wörter erst freigegeben werden müssen (ihre
// Zeile kann sich nach ihnen richten – fit-content – und gäbe sonst nie mehr Platz frei). → true, wenn sich etwas änderte
export function fitWords(lines, key) {
  const todo = [];
  let changed = false;
  for (const ln of lines || []) {
    if (!ln?.isConnected || ln.__wfk === key) continue;
    ln.__wfk = key;
    const ws = ln.querySelectorAll(".m-w, .m-wl");
    if (!ws.length) continue;
    for (const w of ws) if (w.__wf) (w.__wf = 0), w.style.removeProperty("--pwfit"), w.classList.remove("is-wsq"), (changed = true);
    todo.push([ln, ws]);
  }
  // lesen
  const plan = [];
  for (const [ln, ws] of todo) {
    const room = new Map();
    const avail = (c) => {
      let v = room.get(c);
      if (v === undefined) {
        const cs = getComputedStyle(c);
        v = c.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        room.set(c, v);
      }
      return v;
    };
    let grp = null;
    for (const w of ws) {
      if (w.classList.contains("is-wb")) {
        grp = null;
        continue;
      }
      const box = w.parentElement?.closest(".m-im-bgl");
      grp ||= { ws: [], nat: 0, av: avail(box && ln.contains(box) ? box : ln) };
      grp.ws.push(w);
      grp.nat += w.offsetWidth;
      const nx = w.nextSibling;
      if (!(nx && nx.nodeType === 3 && nx.data === WJ && nx.nextSibling?.classList?.contains("m-w"))) (plan.push(grp), (grp = null));
    }
    if (grp) plan.push(grp);
  }
  // Breite im Satz = Kasten + Ränder: im verspielten Stil hat jedes Wort links und rechts Polster als Malfläche, das
  // ein negativer Rand wieder aufhebt (user.css „Malfläche der Wörter“) – es zählt nicht. Nur für Wörter, die mit
  // Polster zu breit sind (fast nie), den Stil lesen
  for (const g of plan) {
    if (g.nat <= g.av) continue;
    for (const w of g.ws) {
      const cs = getComputedStyle(w);
      g.nat += (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);
    }
  }
  // schreiben
  for (const g of plan) {
    const f = fitFactor(g.av, g.nat);
    if (f >= 1) continue;
    const sq = g.av / g.nat < FLOOR;
    for (const w of g.ws) {
      w.__wf = f;
      w.style.setProperty("--pwfit", String(f));
      if (sq) w.classList.add("is-wsq");
    }
    changed = true;
  }
  return changed;
}

// Steuerung für immersive.js: lines() → die Zeilen, die zählen (sichtbar um die aktuelle); state() → Zustand der
// Ansicht (Fenstergröße, Ansicht, Stil). soon(): im nächsten Bild einpassen (mehrfach gerufen: einmal); now(): sofort
// (im Bild nach einem Zeilenwechsel, wenn das Layout frisch ist); bump(): Wörter haben sich geändert (Stil neu gemalt).
// Größe der Textfläche und ihres Inhalts (ResizeObserver: target() → Elemente) und nachgeladene Schriften lösen
// soon() von selbst aus. (Ändert das Einpassen selbst eine Höhe, meldet sich der Beobachter noch einmal – die Zeilen
// sind dann schon im selben Zustand eingepasst, es bleibt bei einem Vergleich je Zeile.)
export function createWordFit(lines, state, target) {
  let gen = 0, raf = 0, ro = null, seen = [];
  const now = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    return fitWords(lines(), state() + "|" + gen);
  };
  const soon = () => {
    const ts = [].concat(target?.() || []).filter(Boolean);
    if (ts.length && typeof ResizeObserver === "function") {
      ro ||= new ResizeObserver(() => soon());
      if (ts.length !== seen.length || ts.some((t, k) => t !== seen[k])) {
        ro.disconnect();
        ts.forEach((t) => ro.observe(t));
        seen = ts;
      }
    }
    if (!raf) raf = requestAnimationFrame(now);
  };
  try {
    document.fonts?.addEventListener?.("loadingdone", () => (gen++, soon()));
  } catch {
    /* ohne Schriften-Schnittstelle: dann eben ohne */
  }
  return { now, soon, bump: () => void gen++ };
}
