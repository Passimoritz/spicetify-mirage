// Messung IN der Seite für die Sichtprüfung (tools/ui-harness/watch.js). Die Funktion wird als Text ins Fenster
// geschickt (measure.toString()) – sie darf darum nichts von außen benutzen. Sie liefert Befunde zu Aufbau, Platten,
// abgeschnittenen Elementen, Suchvorschlägen und Selektoren, dazu die Liste der sichtbaren Texte mit Farbe und
// Lage; den Kontrast rechnet watch.js an den Pixeln des Bildschirmfotos nach (echter Hintergrund).
/* eslint-disable no-undef */
function measure(SEL, EXPECT_PLATE) {
  const vw = innerWidth, vh = innerHeight;
  const out = { vw, vh, panels: {}, findings: [], texts: [], selectors: {}, dropdown: null };
  const add = (check, key, msg) => out.findings.push({ check, key, msg });
  const rc = (e) => {
    const b = e.getBoundingClientRect();
    return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height };
  };
  const px = (r) => `${Math.round(r.w)}x${Math.round(r.h)}`;
  // Deckkraft einer berechneten Farbe: rgb()/rgba() und neue Schreibweisen mit „/ a“
  const parse = (c) => {
    if (!c || c === "transparent") return [0, 0, 0, 0];
    const m = /^rgba?\(([^)]+)\)$/.exec(c);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    const s = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/.exec(c);
    if (s) return [s[1] * 255, s[2] * 255, s[3] * 255, s[4] === undefined ? 1 : +s[4]];
    return null;
  };
  const alpha = (c) => (parse(c) || [0, 0, 0, 1])[3];
  // lesbarer Name eines Elements aus Namen, die ein Spotify-Update überstehen (keine Zufallsnamen)
  const STABLE = /^(main-|Root__|playlist-|search-|playback-|player-|progress-|x-|standalone-|LayoutResizer|encore-internal)/;
  const own = (e) => {
    const cls = [...e.classList].map((c) => c.replace(/^e-\d+-/, "e-")).filter((c) => STABLE.test(c) || /^e-/.test(c)).slice(0, 2);
    const tid = e.getAttribute("data-testid");
    return e.tagName.toLowerCase() + (cls.length ? "." + cls.join(".") : "") + (tid ? `[${tid}]` : "");
  };
  const sig = (e) => {
    for (let p = e.parentElement, n = 0; p && n < 5; p = p.parentElement, n++) {
      const c = [...p.classList].find((x) => /^(main-|Root__)/.test(x));
      if (c) return `${c} > ${own(e)}`;
    }
    return own(e);
  };
  const shown = (e, cs) => cs.display !== "none" && cs.visibility !== "hidden" && +cs.opacity > 0.02 && e.getClientRects().length > 0;

  /* ---- Flächen: da, groß genug, im Fenster, nicht übereinander */
  const PANELS = [
    ["global-nav", ".Root__globalNav"],
    ["left-sidebar", ".Root__nav-bar"],
    ["main-view", ".Root__main-view"],
    ["right-sidebar", ".Root__right-sidebar"],
    ["now-playing-bar", ".Root__now-playing-bar"],
  ];
  const live = [];
  for (const [id, sel] of PANELS) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = rc(el);
    out.panels[id] = { rect: [r.l, r.t, r.w, r.h].map(Math.round) };
    if (r.w < 40 || r.h < 40) {
      add("layout", `${id} collapsed`, `${id} is ${px(r)}`);
      continue;
    }
    if (r.l < -1 || r.t < -1 || r.r > vw + 1 || r.b > vh + 1) add("layout", `${id} outside window`, `${id} at ${Math.round(r.l)},${Math.round(r.t)} ${px(r)} in a ${vw}x${vh} window`);
    live.push([id, el, r]);
  }
  for (let i = 0; i < live.length; i++) {
    for (let k = i + 1; k < live.length; k++) {
      const a = live[i][2], b = live[k][2];
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (ox > 2 && oy > 2) add("layout", `${live[i][0]} overlaps ${live[k][0]}`, `${live[i][0]} and ${live[k][0]} overlap by ${Math.round(ox)}x${Math.round(oy)} px`);
    }
  }
  if (document.documentElement.scrollWidth > vw + 1) add("layout", "page scrolls sideways", `document is ${document.documentElement.scrollWidth} px wide in a ${vw} px window`);

  /* ---- Glasplatten: jede erwartete Fläche hat eine gefüllte Platte, und nichts Deckendes liegt darüber */
  const cover = (r, p) => (Math.max(0, Math.min(r.r, p.r) - Math.max(r.l, p.l)) * Math.max(0, Math.min(r.b, p.b) - Math.max(r.t, p.t))) / (p.w * p.h);
  for (const [id, el, pr] of live) {
    let plate = null, slab = null;
    (function walk(e, d) {
      const r = rc(e);
      const cv = cover(r, pr);
      if (cv < 0.5) return;
      const cs = getComputedStyle(e);
      if (!shown(e, cs)) return;
      const a = alpha(cs.backgroundColor), img = cs.backgroundImage !== "none";
      if (cv >= 0.8 && d <= 3 && !plate && (a >= 0.04 || img)) {
        plate = { el: own(e), alpha: +a.toFixed(2), image: img, radius: parseFloat(cs.borderTopLeftRadius) || 0, blur: (cs.backdropFilter || "none") !== "none" };
      }
      // deckende Farbfläche ohne Bild über mehr als der halben Fläche: dahinter ist die Bühne nicht mehr zu sehen
      if (!slab && a >= 0.98 && !img) slab = { el: sig(e), color: cs.backgroundColor, depth: d };
      if (d < 7) for (const c of e.children) walk(c, d + 1);
    })(el, 0);
    out.panels[id].plate = plate;
    out.panels[id].slab = slab;
    if (EXPECT_PLATE.includes(id)) {
      if (!plate) add("plate", `${id} has no plate`, `${id}: no filled surface covers the panel – its content floats on the stage`);
      else if (plate.radius < 4) add("plate", `${id} plate has square corners`, `${id}: plate ${plate.el} has a corner radius of ${plate.radius} px`);
      if (slab) add("plate", `${id} is covered by an opaque surface`, `${id}: ${slab.el} paints ${slab.color} over the panel (the stage is hidden)`);
    }
  }

  const ddEl = document.querySelector("[data-h-dropdown]");
  /* ---- abgeschnitten: Knöpfe, Felder, Zellen und Überschriften, die teilweise unter einer Kante verschwinden */
  const CUT = 'button, input, h1, h2, img, [role="gridcell"], [role="columnheader"], [data-encore-id="chip"]';
  const cuts = new Map();
  for (const [id, panel, pr] of live) {
    let n = 0;
    for (const e of panel.querySelectorAll(CUT)) {
      if (++n > 700) break;
      // die Suchvorschläge hängen absichtlich aus der Kopfleiste heraus
      if (ddEl && ddEl.contains(e)) continue;
      const cs = getComputedStyle(e);
      if (!shown(e, cs)) continue;
      const r = rc(e);
      if (r.w < 2 || r.h < 2) continue;
      let L = -1e9, Rr = 1e9, ell = /ellipsis/.test(cs.textOverflow), fade = false;
      for (let p = e.parentElement; p; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (+ps.opacity < 0.05 || ps.visibility === "hidden") fade = true;
        if (/ellipsis/.test(ps.textOverflow) || (ps.webkitLineClamp && ps.webkitLineClamp !== "none")) ell = true;
        if (ps.overflowX !== "visible") {
          const b = rc(p);
          L = Math.max(L, b.l);
          Rr = Math.min(Rr, b.r);
        }
        if (p === panel) break;
      }
      if (fade) continue;
      const lost = Math.max(0, L - r.l) + Math.max(0, r.r - Rr);
      // ganz verdeckt ist Absicht (ausgeblendet, weggeschoben); teilweise ist ein Fehler
      const partlyX = lost > 4 && lost < r.w - 2 && !ell;
      // Leisten mit fester Höhe: nichts darf oben oder unten hinausragen
      const fixed = id === "now-playing-bar" || id === "global-nav";
      const outY = fixed ? Math.max(0, pr.t - r.t) + Math.max(0, r.b - pr.b) : 0;
      if (!partlyX && outY <= 4) continue;
      const key = `${id} · ${sig(e)}`;
      const c = cuts.get(key) || { n: 0, worst: 0, how: "" };
      c.n++;
      if (Math.max(lost, outY) > c.worst) {
        c.worst = Math.round(Math.max(lost, outY));
        c.how = partlyX ? "cut off sideways" : "sticks out of the bar";
      }
      cuts.set(key, c);
    }
  }
  for (const [key, c] of cuts) add("overflow", key, `${key}: ${c.how} by ${c.worst} px (${c.n} element${c.n > 1 ? "s" : ""})`);

  /* ---- Suchvorschläge: die Platte reicht bis unter die Liste und deckt */
  const dd = document.querySelector("[data-h-dropdown]");
  if (dd) {
    const cs = getComputedStyle(dd), r = rc(dd), list = dd.firstElementChild;
    const lr = list ? rc(list) : r;
    out.dropdown = { box: [r.l, r.t, r.w, r.h].map(Math.round), list: [lr.l, lr.t, lr.w, lr.h].map(Math.round), alpha: alpha(cs.backgroundColor), image: cs.backgroundImage !== "none" };
    if (!shown(dd, cs) || r.h < 40) add("dropdown", "search dropdown not shown", `the search dropdown is ${px(r)}`);
    else {
      if (lr.b > r.b + 1) add("dropdown", "search dropdown plate shorter than its list", `plate ends at ${Math.round(r.b)} px, list at ${Math.round(lr.b)} px – ${Math.round(lr.b - r.b)} px of entries hang below the plate`);
      if (alpha(cs.backgroundColor) < 0.9) add("dropdown", "search dropdown plate is see-through", `background ${cs.backgroundColor}`);
      if (r.b > vh + 1) add("dropdown", "search dropdown leaves the window", `plate ends at ${Math.round(r.b)} px in a ${vh} px window`);
    }
  }

  /* ---- Selektoren aus src/selectors.js */
  for (const k of Object.keys(SEL)) {
    try {
      out.selectors[k] = document.querySelectorAll(SEL[k]).length;
    } catch {
      out.selectors[k] = -1;
    }
  }

  /* ---- sichtbare Texte (für den Kontrast am Bildschirmfoto) */
  const regions = live.map(([id, el]) => [id, el]);
  if (dd) regions.push(["search-dropdown", dd]);
  const seen = new Set();
  for (const [id, region] of regions) {
    const tw = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
    let n = 0;
    for (let t = tw.nextNode(); t && n < 400; t = tw.nextNode()) {
      const e = t.parentElement;
      if (!t.nodeValue.trim() || !e || seen.has(e)) continue;
      seen.add(e);
      // der Kasten der Suchvorschläge hängt in der Kopfleiste: seine Texte zählen nur einmal, zum Kasten
      if (dd && id !== "search-dropdown" && dd.contains(e)) continue;
      const cs = getComputedStyle(e);
      if (!shown(e, cs) || parseFloat(cs.fontSize) < 6) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      const tr = [...range.getClientRects()].find((x) => x.width > 3 && x.height > 3);
      if (!tr) continue;
      let l = Math.max(0, tr.left), tp = Math.max(0, tr.top), r = Math.min(vw, tr.right), b = Math.min(vh, tr.bottom), op = 1;
      for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
        const ps = getComputedStyle(p);
        op *= +ps.opacity;
        if (p !== e && (ps.overflowX !== "visible" || ps.overflowY !== "visible")) {
          const c = p.getBoundingClientRect();
          l = Math.max(l, c.left);
          tp = Math.max(tp, c.top);
          r = Math.min(r, c.right);
          b = Math.min(b, c.bottom);
        }
      }
      if (r - l < 4 || b - tp < 4 || op < 0.05) continue;
      // von etwas anderem verdeckt (z. B. Suchvorschläge über der Seite): dann ist der Text nicht zu sehen
      const hit = document.elementFromPoint((l + r) / 2, (tp + b) / 2);
      if (!hit || !(hit === e || e.contains(hit) || hit.contains(e))) continue;
      const fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? parse(cs.webkitTextFillColor) : null;
      const col = fill || parse(cs.color);
      if (!col || col[3] * op < 0.05) continue;
      n++;
      out.texts.push({ region: id, sig: sig(e), text: t.nodeValue.trim().slice(0, 28), box: [l, tp, r - l, b - tp].map((v) => Math.round(v)), color: [col[0], col[1], col[2], +(col[3] * op).toFixed(3)], size: parseFloat(cs.fontSize) });
    }
  }
  return out;
}

module.exports = { measure };
