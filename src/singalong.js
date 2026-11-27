/* ---------------------------------------------------------------- Mitsing-Hilfe */
// Für alle, die mitsingen – vor allem in der Party-Ansicht (Karaoke am großen Bild), im normalen wie im
// verspielten Stil:
//  (a) Einzähler: vor einem Gesangs-Einsatz nach einer Pause von mehr als GAP_MS (Intro, Zwischenspiel) stehen drei
//      oder vier leise Marken über der Zeile, die kommt, und füllen sich auf den Schlägen vor dem ersten Wort. Die
//      Schläge kommen aus der Analyse (audio.js, beats); ohne Schlagliste aus dem Tempo (vom Einsatz zurückgezählt);
//      bei einem geschätzten Raster ohne bekannte Phase (estimate.js: synthetic && phaseKnown === false) gibt es
//      keinen Einzähler – Marken neben dem Takt wären schlimmer als keine (so behandelt auch party.js solche Raster).
//  (b) Vorlesen: die nächste Zeile hellt READ_MS vor ihrem Einsatz auf, in langen Pausen schon kurz nach dem Ende der
//      vorigen – man liest voraus. Nur Farbe/Deckkraft: nichts verschiebt sich.
//  (c) Gehaltene Töne: im normalen Stil ein schmaler Strich unter einem lang gehaltenen Wort, der sich über dessen
//      Dauer füllt (nur mit echten Wort-/Silbenzeiten; der verspielte Stil hat dafür das Vibrato).
// Hier steht die Rechnung (planSing, countMarks, heldAt – getestet in tests/unit/singalong.test.js) und ein kleiner
// Läufer (createSing), der je Bild nur Schwellen vergleicht und beim Überschreiten Klassen setzt. Bewegt wird per
// CSS (Mirage/user.css, Block „1.35 Liedtext“); „Ruhig“, „Keine Blitze“ und weniger Bewegung: die Marken füllen sich
// ohne Bewegung.
import { heldNotes } from "./lyricstyle.js";

// Pause vor einem Einsatz, ab der eingezählt wird (ms) · so früh hellt die nächste Zeile sonst auf · Zeilen, die
// schneller aufeinander folgen als FAST_MS, hellen nicht eigens auf (die nächste wäre dauernd hell)
export const GAP_MS = 4000, READ_MS = 1200, FAST_MS = 2000;
// ein Schlag so kurz vor dem Einsatz gehört zum Einsatz selbst (die Zeile beginnt „auf der Eins“)
const EDGE_MS = 120;
// nach dem Einsatz bleiben Marken und Zeile noch so lange stehen (Ausblenden)
const HOLD_MS = 400;
// gehaltenes Wort im normalen Stil: ab dieser Dauer bekommt es den Strich
export const HELD_MS = 1000;

// letzter Index mit arr[i].t <= sec
function seekT(arr, sec) {
  let lo = 0, hi = arr.length - 1, r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (arr[m].t <= sec) (r = m), (lo = m + 1);
    else hi = m - 1;
  }
  return r;
}
const sung = (l) => {
  const s = String(l?.text || "").trim();
  return !!s && s !== "♪" && !l.bg;
};

/* ---- Marken des Einzählers */
// onset: erster Einsatz der Zeile (ms) · from: Ende der Zeile davor (ms) · d: Analyse ({ beats: [{ t }], synthetic,
// phaseKnown }) oder null · o.bpm: Tempo, falls es keine Schlagliste gibt
// → { at: [ms …] (drei oder vier, aufsteigend), per: Abstand (ms), src: "beats" | "tempo" } oder null
export function countMarks(onset, from, d, o = {}) {
  if (!Number.isFinite(onset) || !Number.isFinite(from) || onset - from < GAP_MS) return null;
  // Platz: die Marken liegen ganz in der Pause (mit etwas Luft nach dem letzten Wort davor)
  const room = onset - from - 300;
  const fit = (per) => (4 * per <= room ? 4 : 3 * per <= room ? 3 : 0);
  const B = d?.beats;
  if (B?.length >= 4) {
    // geschätztes Raster ohne bekannte Phase: kein Einzähler
    if (d.synthetic && d.phaseKnown === false) return null;
    let k = seekT(B, (onset - EDGE_MS) / 1000);
    if (k < 1) return null;
    // Schlaglänge: die mittlere der letzten Abstände (ein einzelner Aussetzer verfälscht sie nicht)
    const gaps = [];
    for (let j = k; j > 0 && gaps.length < 8; j--) gaps.push((B[j].t - B[j - 1].t) * 1000);
    gaps.sort((x, y) => x - y);
    let per = gaps[gaps.length >> 1];
    if (!(per >= 250 && per <= 1500)) return null;
    // sehr schnelles Tempo: jeden zweiten Schlag zählen (sonst rattern die Marken) – beginnt die Zeile auf einem
    // Schlag, liegt die letzte Marke einen ganzen gezählten Schritt davor (gleichmäßig bis zum Einsatz)
    const step = per < 380 ? 2 : 1;
    if (step === 2 && B[k + 1] && Math.abs(B[k + 1].t * 1000 - onset) <= EDGE_MS && k >= 2) k--;
    per *= step;
    const n = fit(per);
    if (!n || k - (n - 1) * step < 0) return null;
    const at = [];
    for (let j = n - 1; j >= 0; j--) at.push(Math.round(B[k - j * step].t * 1000));
    // die Schläge müssen wirklich in der Pause liegen (Raster mit Lücke oder Tempowechsel: lieber nichts)
    if (at[0] < from) return null;
    for (let j = 1; j < n; j++) if (Math.abs(at[j] - at[j - 1] - per) > 0.25 * per) return null;
    return { at, per: Math.round(per), src: "beats" };
  }
  // ohne Schlagliste: aus dem Tempo, vom Einsatz zurückgezählt (der Einsatz ist die „Eins“)
  let bpm = Number(o.bpm) || 0;
  if (!(bpm >= 40 && bpm <= 240)) return null;
  let per = 60000 / bpm;
  if (per < 380) per *= 2;
  const n = fit(per);
  if (!n) return null;
  const at = [];
  for (let j = n; j >= 1; j--) at.push(Math.round(onset - j * per));
  return { at, per: Math.round(per), src: "tempo" };
}

/* ---- Plan je Song */
// lines: [{ t, text, bg? }], wordLists[i]: Wörter der Zeile ({ a, b }) oder leer (dann zählen die Zeilenzeiten),
// d: Analyse oder null, o: { bpm }
// → je gesungener Zeile, die eine Hilfe bekommt, { i, onset, from (ab hier ist sie „die nächste“), long (Pause davor
//   ≥ GAP_MS), marks (countMarks oder null) }, nach onset sortiert
export function planSing(lines, wordLists, d, o = {}) {
  const L = lines || [], out = [];
  let prevEnd = 0, prevOn = -Infinity, seen = false;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (!sung(l)) continue;
    const ws = wordLists?.[i];
    const onset = ws?.length && Number.isFinite(ws[0].a) ? ws[0].a : l.t;
    if (!Number.isFinite(onset)) continue;
    const gap = onset - prevEnd, long = gap >= GAP_MS;
    if (long) out.push({ i, onset, from: seen ? prevEnd + 500 : Math.max(0, onset - 12000), long: true, marks: countMarks(onset, prevEnd, d, o) });
    else if (seen && onset - prevOn >= FAST_MS) out.push({ i, onset, from: Math.max(prevEnd, onset - READ_MS), long: false, marks: null });
    // Ende der Zeile: letztes Wort; ohne Wörter geschätzt (höchstens bis zur nächsten Zeile)
    const next = L[i + 1]?.t;
    const n = String(l.text).trim().split(/\s+/).length;
    const est = Math.min(Number.isFinite(next) ? next : Infinity, l.t + 500 + 400 * n);
    prevEnd = ws?.length && Number.isFinite(ws[ws.length - 1].b) ? Math.min(ws[ws.length - 1].b, Number.isFinite(next) ? Math.max(next, onset) : Infinity) : est;
    prevOn = onset;
    seen = true;
  }
  return out;
}

/* ---- Gehaltene Wörter einer Zeile (normaler Stil): Stellen der Wörter, die den Strich bekommen */
// list: Wörter wie immersive.js sie führt ({ a, b, est }); geschätzte Wortzeiten wissen nichts von gehaltenen Tönen
export function heldAt(list) {
  if (!list?.length || list.est) return [];
  const out = [];
  heldNotes(list).forEach((h, k) => h.held && h.hd >= HELD_MS && !list[k].bg && out.push(k));
  return out;
}

/* ---- Läufer: je Bild tick(pos, …) – vergleicht nur Schwellen; Klassen und die Marken wechseln beim Überschreiten */
// Klassen: .is-sing an der Textfläche (Hilfe an), .is-sa-next (.is-sa-long) an der Zeile, die kommt; die Marken sind
// ein Element .m-im-cin in dieser Zeile (liegt absolut über ihr: kein Platz wird reserviert), je Marke ein <i>
// (.is-on = gefüllt), .is-in = sichtbar.
export function createSing() {
  let plan = null, k = 0, cur = null, lineEl = null, box = null, dots = null, filled = -1, shown = false, root = null, was = false;
  function drop() {
    lineEl?.classList.remove("is-sa-next", "is-sa-long");
    box?.remove();
    cur = lineEl = box = dots = null;
    filled = -1;
    shown = false;
  }
  function take(e, lineEls) {
    drop();
    cur = e;
    lineEl = lineEls?.[e.i] || null;
    if (!lineEl) return;
    lineEl.classList.add("is-sa-next");
    if (e.long) lineEl.classList.add("is-sa-long");
    const doc = lineEl.ownerDocument;
    if (!e.marks || !doc) return;
    box = doc.createElement("span");
    box.className = "m-im-cin";
    box.setAttribute("aria-hidden", "true");
    dots = e.marks.at.map(() => box.appendChild(doc.createElement("i")));
    lineEl.append(box);
  }
  return {
    // neuer Plan (neuer Song, Analyse kam nach) – p = null: nichts mehr zeigen
    set(p) {
      drop();
      plan = p?.length ? p : null;
      k = 0;
    },
    get now() {
      return cur;
    },
    // pos: Songposition (ms, dieselbe Uhr wie die Karaoke) · lineEls: Zeilen-Elemente · on: Hilfe an? ·
    // rootEl: Textfläche (bekommt .is-sing)
    tick(pos, lineEls, on, rootEl) {
      if (rootEl !== root || on !== was) {
        root?.classList.toggle("is-sing", false);
        root = rootEl || null;
        was = on;
        root?.classList.toggle("is-sing", !!on);
      }
      if (!plan || !on) {
        if (cur) drop();
        return;
      }
      // Zeiger: der erste Eintrag, dessen Einsatz noch nicht (länger als HOLD_MS) vorbei ist; nach einem Rücksprung neu
      if (k > 0 && pos < plan[k - 1].onset + HOLD_MS) k = 0;
      while (k < plan.length && pos >= plan[k].onset + HOLD_MS) k++;
      const e = k < plan.length && pos >= plan[k].from ? plan[k] : null;
      if (e !== cur || (e && lineEl !== (lineEls?.[e.i] || null))) {
        if (e) take(e, lineEls);
        else drop();
      }
      if (!box) return;
      const M = cur.marks.at;
      // sichtbar ab zwei Schlägen vor der ersten Marke, bis kurz nach dem Einsatz
      const vis = pos >= M[0] - 2 * cur.marks.per && pos < cur.onset + 120;
      if (vis !== shown) box.classList.toggle("is-in", (shown = vis));
      let n = 0;
      while (n < M.length && pos >= M[n]) n++;
      if (n !== filled) {
        for (let j = 0; j < dots.length; j++) dots[j].classList.toggle("is-on", j < n);
        filled = n;
      }
    },
    clear() {
      drop();
      root?.classList.toggle("is-sing", false);
      root = null;
      was = false;
    },
  };
}
