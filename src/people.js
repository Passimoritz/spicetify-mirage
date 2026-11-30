/* ---------------------------------------------------------------- 3D-Tiefe: Gäste ganz nah vor der Kamera */
// Die vordersten Gäste der 3D-Tiefe (depthfx.js): Menschen von hinten (leicht schräg), einmal in hoher Auflösung
// gemalt (512 px hoch) – Kopf mit Ohren und Hals, Schultern mit Kapuzen- oder Jackenkragen, verschiedene Frisuren
// (kurz, lockig, lang, Dutt, Pferdeschwanz) und Kopfbedeckungen (Kappe, Mütze, Kapuze), feine Haarsträhnen am Rand.
// Licht wie bei einer Menge im Gegenlicht: kein harter Umriss, sondern ein weicher Lichtsaum oben und auf der Seite
// zur Bühne (auf Haar und Schultern breiter, nach innen auslaufend), eingefärbt mit den Bühnenfarben und so hell wie
// die Lichter gerade; dazu ein Hauch Aufhellung von vorn. Unschärfe wie bei einem Objektiv: jede Figur liegt in drei
// Schärfestufen vor (die unscharfen kleiner gerechnet), die Tiefe wählt die Stufe. Arme als eigene Teile hinter dem
// Körper: sie gehen im Drop hoch (jede Figur mit eigener Trägheit), wer ein Handy hält, dessen Display leuchtet.
// Jede Figur wippt im Takt etwas anders (eigene Phase, eigene Stärke, leichtes Wiegen) – nie im Gleichschritt.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Maße der Vorlagen (Figur, Arm); Kopfmitte der Figur bei (HX, HY)
const PW = 384, PH = 512, HX = 192, HY = 170, AW = 160, AH = 400;
// Figuren: Haar/Kopfbedeckung, Kopfdrehung (−1 … 1, schräg von hinten), Kragen, Schulterbreite, Arm (Art, Seite)
const FIGS = [
  { hair: "short", turn: 0.45, collar: "hood", build: 1.04, arm: "phone", side: 1 },
  { hair: "long", turn: -0.3, collar: "jacket", build: 0.92, arm: "hand", side: -1 },
  { hair: "curly", turn: 0.2, collar: "tee", build: 1, arm: "horns", side: 1 },
  { hair: "bun", turn: -0.5, collar: "jacket", build: 0.9, arm: "phone", side: -1 },
  { hair: "cap", turn: 0.35, collar: "hood", build: 1.08, arm: "hand", side: 1 },
  { hair: "beanie", turn: -0.1, collar: "tee", build: 1.02, arm: "phone", side: 1 },
  { hair: "ponytail", turn: 0.55, collar: "tee", build: 0.9, arm: "horns", side: -1 },
  { hair: "hood", turn: -0.2, collar: "none", build: 1.06, arm: "hand", side: 1 },
];

function createPeople(makeCanvas, glowSprite) {
  const mk = (W, H) => {
    const c = makeCanvas(W, H);
    [c.width, c.height] = [W, H];
    return c;
  };
  // fester Zufall je Figur (gleiche Strähnen bei jedem Aufbau)
  const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  // Strähnen: feine, halb durchsichtige Striche vom Rand einer Ellipse nach außen (fangen das Gegenlicht)
  function strands(x, r, cx, cy, rx, ry, a0, a1, n, len, w = 1.6) {
    x.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * r(), px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry, l = len * (0.4 + r());
      const da = a + (r() - 0.5) * 0.5 + 0.5;
      x.globalAlpha = 0.14 + r() * 0.26;
      x.lineWidth = w * (0.6 + r() * 0.8);
      x.beginPath();
      x.moveTo(px - Math.cos(a) * 4, py - Math.sin(a) * 4);
      x.quadraticCurveTo(px + Math.cos(da) * l * 0.5, py + Math.sin(da) * l * 0.5, px + Math.cos(da + 0.3) * l, py + Math.sin(da + 0.3) * l);
      x.stroke();
    }
    x.globalAlpha = 1;
  }
  // Figur als Maske (weiß auf leer); hx = Haar/Kopfbedeckung extra (für den breiteren Saum)
  function paintFig(x, hx, f) {
    const t = f.turn, cx = HX + t * 12, cy = HY, b = f.build, tilt = t * 0.07;
    for (const c of [x, hx]) {
      c.fillStyle = c.strokeStyle = "#fff";
      c.lineJoin = c.lineCap = "round";
    }
    // Schultern und Rücken: Trapezmuskel vom Hals schräg zur runden Schulter, dann gerade hinunter
    x.beginPath();
    x.moveTo(HX - 36, 262);
    x.bezierCurveTo(HX - 60, 290, HX - 100 * b, 300, HX - 128 * b, 314);
    x.bezierCurveTo(HX - 160 * b, 326, HX - 172 * b, 350, HX - 170 * b, 392);
    x.quadraticCurveTo(HX - 166 * b, 450, HX - 168 * b, PH);
    x.lineTo(HX + 168 * b, PH);
    x.quadraticCurveTo(HX + 166 * b, 450, HX + 170 * b, 392);
    x.bezierCurveTo(HX + 172 * b, 350, HX + 160 * b, 326, HX + 128 * b, 314);
    x.bezierCurveTo(HX + 100 * b, 300, HX + 60, 290, HX + 36, 262);
    x.fill();
    // (die Oberarme hängen seitlich: eine feine Kerbe zwischen Arm und Rücken)
    x.globalCompositeOperation = "destination-out";
    x.lineWidth = 2.2;
    for (const sd of [-1, 1]) {
      x.beginPath();
      x.moveTo(HX + sd * 128 * b, 420);
      x.quadraticCurveTo(HX + sd * 124 * b, 470, HX + sd * 126 * b, PH);
      x.stroke();
    }
    x.globalCompositeOperation = "source-over";
    // Hals (zum Kopf hin schmaler)
    x.beginPath();
    x.moveTo(cx - 30, cy + 40);
    x.lineTo(HX - 38, 290);
    x.lineTo(HX + 38, 290);
    x.lineTo(cx + 30, cy + 40);
    x.fill();
    // Kragen
    if (f.collar === "hood") {
      // Kapuze hängt im Nacken: runder Wulst
      x.beginPath();
      x.ellipse(HX, 282, 92, 36, 0, Math.PI, Math.PI * 2);
      x.fill();
      x.beginPath();
      x.ellipse(HX, 284, 92, 30, 0, 0, Math.PI);
      x.fill();
    } else if (f.collar === "jacket") {
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(HX + s * 26, 296);
        x.lineTo(HX + s * 44, 248);
        x.lineTo(HX + s * 62, 300);
        x.fill();
      }
    }
    // Kopf (leicht gedreht) mit Ohren: das Ohr auf der abgewandten Seite ist größer zu sehen
    x.save();
    x.translate(cx, cy);
    x.rotate(tilt);
    x.beginPath();
    x.ellipse(0, 0, 58, 72, 0, 0, Math.PI * 2);
    x.fill();
    if (f.hair !== "hood" && f.hair !== "long") {
      for (const s of [-1, 1]) {
        const k = 1 + s * t * -0.6;
        x.beginPath();
        x.ellipse(s * (55 - t * s * 6), 10, 10 * k, 20, s * 0.15, 0, Math.PI * 2);
        x.fill();
      }
    }
    x.restore();
    // Haar und Kopfbedeckung (in beide Masken)
    const both = (fn) => {
      for (const c of [x, hx]) {
        c.save();
        c.translate(cx, cy);
        c.rotate(tilt);
        fn(c);
        c.restore();
      }
    };
    const h = f.hair;
    if (h === "short" || h === "bun" || h === "ponytail") {
      both((c) => {
        c.beginPath();
        c.ellipse(0, -10, 62, 68, 0, Math.PI * 0.92, Math.PI * 2.08);
        c.fill();
        c.beginPath();
        c.ellipse(0, -2, 61, 66, 0, 0, Math.PI);
        c.fill();
      });
      both((c) => strands(c, rng(11), 0, -10, 62, 68, Math.PI * 0.95, Math.PI * 2.05, 40, 6));
      if (h === "bun") both((c) => {
        c.beginPath();
        c.arc(-t * 14, -78, 28, 0, Math.PI * 2);
        c.fill();
        strands(c, rng(5), -t * 14, -78, 28, 28, 0, Math.PI * 2, 18, 5);
      });
      if (h === "ponytail") both((c) => {
        // Zopf vom Hinterkopf über den Nacken, nach unten schmaler
        c.beginPath();
        c.moveTo(-14, -30);
        c.quadraticCurveTo(-34, 60, 6 + t * 20, 150);
        c.quadraticCurveTo(10 + t * 20, 70, 18, -30);
        c.fill();
        strands(c, rng(8), 4 + t * 20, 140, 10, 10, Math.PI * 0.2, Math.PI * 0.8, 16, 16);
      });
    } else if (h === "curly") {
      both((c) => {
        const r = rng(23);
        for (let i = 0; i < 26; i++) {
          const a = Math.PI * (0.85 + 1.3 * (i / 25)), rr = 19 + r() * 9;
          c.beginPath();
          c.arc(Math.cos(a) * 58, -6 + Math.sin(a) * 64, rr, 0, Math.PI * 2);
          c.fill();
        }
        c.beginPath();
        c.ellipse(0, -6, 62, 68, 0, 0, Math.PI * 2);
        c.fill();
        strands(c, rng(29), 0, -6, 78, 84, Math.PI * 0.85, Math.PI * 2.15, 36, 6, 1.3);
      });
    } else if (h === "long") {
      both((c) => {
        // Haar über den Rücken: oben anliegend, unten breiter, gewellter Saum
        c.beginPath();
        c.ellipse(0, -8, 64, 72, 0, Math.PI, Math.PI * 2);
        c.lineTo(70, 40);
        c.quadraticCurveTo(82, 120, 76, 175);
        for (let i = 0; i <= 8; i++) c.lineTo(76 - (152 * i) / 8, 175 + (i % 2 ? 12 : 0));
        c.quadraticCurveTo(-82, 120, -70, 40);
        c.closePath();
        c.fill();
        strands(c, rng(31), 0, 180, 70, 8, Math.PI * 0.1, Math.PI * 0.9, 50, 22, 1.5);
        strands(c, rng(37), 0, 60, 80, 120, -Math.PI * 0.35, Math.PI * 0.35, 30, 12, 1.3);
        strands(c, rng(41), 0, 60, 80, 120, Math.PI * 0.65, Math.PI * 1.35, 30, 12, 1.3);
        strands(c, rng(43), 0, -8, 64, 72, Math.PI * 1.05, Math.PI * 1.95, 40, 8);
      });
    } else if (h === "cap") {
      both((c) => {
        c.beginPath();
        c.ellipse(0, -16, 64, 62, 0, Math.PI * 0.95, Math.PI * 2.05);
        c.fill();
        // Schirm (schräg von hinten: ragt auf der zugewandten Seite heraus)
        c.beginPath();
        c.ellipse(Math.sign(t || 1) * 58, -12, 34, 9, Math.sign(t || 1) * 0.25, 0, Math.PI * 2);
        c.fill();
        // Haar unter der Kappe im Nacken
        strands(c, rng(47), 0, 30, 54, 40, Math.PI * 0.2, Math.PI * 0.8, 24, 7);
      });
    } else if (h === "beanie") {
      both((c) => {
        c.beginPath();
        c.ellipse(0, -24, 64, 74, 0, Math.PI, Math.PI * 2);
        c.lineTo(66, 8);
        c.lineTo(-66, 8);
        c.closePath();
        c.fill();
        c.beginPath();
        c.arc(-t * 10, -98, 17, 0, Math.PI * 2);
        c.fill();
        // (Wolle: ein flaumiger Rand, der Bommel noch flauschiger)
        strands(c, rng(53), 0, -24, 64, 74, Math.PI * 1.02, Math.PI * 1.98, 34, 3, 1.1);
        strands(c, rng(59), -t * 10, -98, 17, 17, 0, Math.PI * 2, 30, 5, 1.1);
      });
    } else if (h === "hood") {
      both((c) => {
        // Kapuze auf: weite Form um den Kopf, die in die Schultern übergeht
        c.beginPath();
        c.ellipse(0, -2, 80, 90, 0, Math.PI * 0.8, Math.PI * 2.2);
        c.lineTo(110, 150);
        c.lineTo(-110, 150);
        c.closePath();
        c.fill();
      });
    }
  }
  // Arm (von der Schulter bis zur Hand): Oberarm schräg nach außen bis zum Ellbogen (weiches Gelenk), Unterarm
  // zurück nach innen bis zum Handgelenk, beide zur Hand hin schmaler; Hand je nach Art mit Handy, offen oder mit
  // der Rock-Geste (Zeige- und kleiner Finger hoch)
  function paintArm(x, kind) {
    x.fillStyle = x.strokeStyle = "#fff";
    x.lineJoin = x.lineCap = "round";
    const cx = AW / 2, S = [cx + 16, AH + 6], E = [cx + 40, 250], Wr = [cx - 2, 142];
    // ein Glied: Trapez von p (halbe Breite w0) nach q (w1), Gelenke rund
    const limb = (p, q, w0, w1) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l;
      x.beginPath();
      x.moveTo(p[0] + nx * w0, p[1] + ny * w0);
      x.quadraticCurveTo((p[0] + q[0]) / 2 + nx * (w0 + w1) * 0.58, (p[1] + q[1]) / 2 + ny * (w0 + w1) * 0.58, q[0] + nx * w1, q[1] + ny * w1);
      x.lineTo(q[0] - nx * w1, q[1] - ny * w1);
      x.quadraticCurveTo((p[0] + q[0]) / 2 - nx * (w0 + w1) * 0.5, (p[1] + q[1]) / 2 - ny * (w0 + w1) * 0.5, p[0] - nx * w0, p[1] - ny * w0);
      x.fill();
      x.beginPath();
      x.arc(q[0], q[1], w1, 0, Math.PI * 2);
      x.fill();
    };
    limb(S, E, 25, 17);
    limb(E, Wr, 17, 12.5);
    const finger = (x0, y0, x1, y1, w) => {
      x.lineWidth = w;
      x.beginPath();
      x.moveTo(x0, y0);
      x.lineTo(x1, y1);
      x.stroke();
    };
    if (kind === "phone") {
      // Handy hochkant (Rückseite zu uns, das Display zur Bühne – es leuchtet über den Rand), die Finger um die Kante
      x.save();
      x.translate(cx + 1, 74);
      x.rotate(0.1);
      x.beginPath();
      x.roundRect ? x.roundRect(-20, -42, 40, 80, 6) : x.rect(-20, -42, 40, 80);
      x.fill();
      x.restore();
      x.beginPath();
      x.ellipse(cx - 2, 122, 18, 23, 0.1, 0, Math.PI * 2);
      x.fill();
      for (const y of [84, 96, 108]) finger(cx - 16, y + 8, cx - 25, y, 8.5);
      finger(cx + 14, 118, cx + 24, 88, 9);
    } else if (kind === "hand") {
      // offene Hand (winkt): Handfläche, vier gespreizte Finger, Daumen zur Seite
      x.beginPath();
      x.ellipse(cx - 2, 114, 19, 23, 0, 0, Math.PI * 2);
      x.fill();
      for (const [dx, a, l, w] of [[-12, -0.3, 38, 8], [-4, -0.1, 46, 8.5], [5, 0.08, 44, 8.5], [13, 0.27, 36, 7.5]]) {
        finger(cx + dx, 98, cx + dx + Math.sin(a) * l, 98 - Math.cos(a) * l, w);
      }
      finger(cx - 16, 120, cx - 36, 96, 9);
    } else {
      // Rock-Geste: Fingerknöchel, Zeige- und kleiner Finger hoch, Mittel- und Ringfinger eingeklappt, Daumen davor
      x.beginPath();
      x.roundRect ? x.roundRect(cx - 22, 92, 42, 44, 13) : x.rect(cx - 22, 92, 42, 44);
      x.fill();
      x.beginPath();
      x.ellipse(cx - 1, 92, 13, 8, 0, 0, Math.PI * 2);
      x.fill();
      finger(cx - 15, 96, cx - 21, 46, 9);
      finger(cx + 14, 98, cx + 22, 58, 8);
      finger(cx - 17, 112, cx + 3, 104, 9);
    }
  }
  // aus einer Maske (und der Haar-Maske) Körper und Saum in drei Schärfestufen
  function build(W, H, paint) {
    const mask = mk(W, H), hair = mk(W, H);
    paint(mask.getContext("2d"), hair.getContext("2d"));
    const blurred = (src, px) => {
      const c = mk(W, H), x = c.getContext("2d");
      x.filter = `blur(${px}px)`;
      x.drawImage(src, 0, 0);
      x.filter = "none";
      return c;
    };
    // Körper: fast schwarz; von vorn (zur Kamera) ein Hauch Aufhellung unten, zur Mitte hin
    const body = blurred(mask, 0.8), bx = body.getContext("2d");
    bx.globalCompositeOperation = "source-in";
    const g = bx.createLinearGradient(0, H * 0.15, W * 0.3, H);
    g.addColorStop(0, "rgb(2,2,5)");
    g.addColorStop(1, "rgb(7,6,12)");
    bx.fillStyle = g;
    bx.fillRect(0, 0, W, H);
    bx.globalCompositeOperation = "source-over";
    // Saum: Licht von oben rechts (die Bühne). Die Maske minus eine weich verschobene Kopie = ein Saum, der nach
    // innen ausläuft; auf dem Haar ein zweiter, breiterer (Haar fängt mehr Licht)
    const rim = mk(W, H), rx = rim.getContext("2d");
    const edge = (src, dx, dy, soft, a) => {
      const c = mk(W, H), x = c.getContext("2d");
      x.drawImage(src, 0, 0);
      x.globalCompositeOperation = "destination-out";
      x.filter = `blur(${soft}px)`;
      x.drawImage(src, dx, dy);
      x.filter = "none";
      rx.globalAlpha = a;
      rx.drawImage(c, 0, 0);
    };
    edge(mask, -4, 5, 2.5, 0.8);
    edge(mask, -9, 11, 6, 0.16);
    edge(hair, -12, 14, 8, 0.3);
    rx.globalAlpha = 1;
    const rimB = blurred(rim, 1.2);
    // drei Stufen: scharf (voll), unscharf (halb), sehr unscharf (viertel); Unschärfe im kleinen Bild gerechnet
    const lv = [{ body, rim: rimB, W, H }];
    for (const [k, px] of [[2, 3.5], [4, 3.5]]) {
      const w = Math.round(W / k), h = Math.round(H / k), b2 = mk(w, h), r2 = mk(w, h);
      for (const [dst, src] of [[b2, body], [r2, rimB]]) {
        const x = dst.getContext("2d");
        x.filter = `blur(${px}px)`;
        x.drawImage(src, 0, 0, w, h);
        x.filter = "none";
      }
      lv.push({ body: b2, rim: r2, W: w, H: h });
    }
    for (const l of lv) [l.tint, l.key] = [null, -1];
    return lv;
  }
  const figs = [], arms = {};
  const fig = (i) => figs[i] || (figs[i] = build(PW, PH, (x, h) => paintFig(x, h, FIGS[i])));
  const arm = (k) => arms[k] || (arms[k] = build(AW, AH, (x) => paintArm(x, k)));
  // eingefärbter Saum je Stufe (neu nur bei anderer Farbe; auf 16er-Stufen gerastert)
  function tinted(l, c) {
    const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
    if (!l.tint) l.tint = mk(l.W, l.H);
    if (l.key === k) return l.tint;
    l.key = k;
    const x = l.tint.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(l.rim, 0, 0);
    x.globalCompositeOperation = "source-in";
    // (Bühnenfarbe, zu einem Viertel aufgehellt: Gegenlicht ist heller als die Farbe des Dunsts)
    x.fillStyle = `rgb(${(c[0] * 3 + 255) >> 2},${(c[1] * 3 + 255) >> 2},${(c[2] * 3 + 255) >> 2})`;
    x.fillRect(0, 0, l.W, l.H);
    x.globalCompositeOperation = "source-over";
    return l.tint;
  }
  const PHONE = [200, 220, 255];
  /* Eine Figur zeichnen. p = { f: Figur, cx/cy: Kopfmitte (Anteil von Breite/Höhe), h: Höhe (Anteil der Bildhöhe),
     lv: Schärfestufe, flip: gespiegelt (Bühne links), rest: Arm in Ruhe (0 = unten, verdeckt), ph/amp: Wippen,
     s: Zustand (Arm) }. I = Helligkeit des Gegenlichts, c = Farbe, m = Einblendung */
  function draw(ctx, st, p, vw, vh, c, I, m) {
    const F = FIGS[p.f], L = fig(p.f)[p.lv], px = st.px || {}, t = st.t || 0;
    const Hd = vh * p.h, k = Hd / PH;
    // Wippen im Takt mit eigener Phase und Stärke, dazu ein langsames Wiegen
    const ph = ((((px.phase ?? 0) + p.ph) % 1) + 1) % 1, e = 0.4 + (px.energy || 0) * 0.6;
    const bob = st.paused ? 0 : (1 - Math.cos(ph * Math.PI * 2)) * 0.5 * e * p.amp;
    const sway = st.paused ? 0 : Math.sin(t * (0.7 + p.amp * 0.3) + p.ph * 9) * 0.012 + (bob - 0.25) * 0.01 * (p.flip ? -1 : 1);
    // Arm: im Drop hoch, jede Figur mit eigener Trägheit (der Zustand liegt an der Figur)
    const s = p.s || (p.s = { a: p.rest || 0 });
    const want = Math.max(p.rest || 0, clamp(px.drop || 0, 0, 1) * (0.66 + p.amp * 0.14));
    s.a += (want - s.a) * (1 - Math.exp(-(st.dt || 0.016) * (2.2 + p.ph * 3)));
    const ax = vw * p.cx, ay = vh * p.cy;
    ctx.save();
    ctx.translate(ax, ay + Hd * (1 - HY / PH) + bob * Hd * 0.025);
    if (p.flip) ctx.scale(-1, 1);
    ctx.rotate(sway);
    ctx.translate(-HX * k, -PH * k);
    if (s.a > 0.02) {
      // Arm hinter dem Körper, an der Schulter (zur Seite F.side), leicht nach außen geneigt
      const A = arm(F.arm)[p.lv], ka = k * 1.05, top = PH * (0.7 - s.a * 0.74), sx = HX + F.side * 118 * F.build;
      ctx.save();
      ctx.translate(sx * k, top * k + AH * ka);
      ctx.rotate(F.side * (0.12 - s.a * 0.08));
      if (F.side < 0) ctx.scale(-1, 1);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = m;
      ctx.drawImage(A.body, -AW * ka / 2, -AH * ka, AW * ka, AH * ka);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(I * m, 0, 1);
      ctx.drawImage(tinted(A, c), -AW * ka / 2, -AH * ka, AW * ka, AH * ka);
      if (F.arm === "phone") {
        // das Display leuchtet über den Rand des Handys
        const r = 46 * ka;
        ctx.globalAlpha = clamp(0.42 * m * Math.min(1, s.a * 2), 0, 1);
        ctx.drawImage(glowSprite(PHONE), -r + 4 * ka, -AH * ka + 70 * ka - r, r * 2, r * 2);
      }
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = m;
    ctx.drawImage(L.body, 0, 0, PW * k, PH * k);
    ctx.globalCompositeOperation = "lighter";
    // (unscharf: das Licht verteilt sich, der Saum wird schwächer)
    ctx.globalAlpha = clamp(I * m * (p.lv ? (p.lv > 1 ? 0.28 : 0.45) : 1), 0, 1);
    ctx.drawImage(tinted(L, c), 0, 0, PW * k, PH * k);
    // Dunst vor den nahen (unscharfen) Figuren: ein zarter Schleier in der Bühnenfarbe
    if (p.lv > 0) {
      ctx.globalAlpha = 0.018 * p.lv * m;
      ctx.drawImage(glowSprite(c, true), -PW * k * 0.2, -PH * k * 0.1, PW * k * 1.4, PH * k * 0.9);
    }
    ctx.restore();
  }
  return { draw, FIGS };
}

export { createPeople, FIGS };
