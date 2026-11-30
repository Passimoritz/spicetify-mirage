/* ---------------------------------------------------------------- Mond und Planet */
// Himmelskörper der Party-Bühne (Wüste, Weltall, Nachthimmel der 3D-Räume): einmal je Pixel gemalt und dann nur
// noch als Bild gestreckt. Statt einer flachen Scheibe: Randverdunklung, eine weiche Schattengrenze (leicht
// zunehmender Mond), dunkle Meere aus Rauschen, kleine Krater mit hellem Rand auf der Lichtseite und eine glatte
// Kante. Den Lichthof malt der Aufrufer dazu (er hängt am Dunst). Ohne Zugriff auf das Fenster – läuft auch im Thread.

// fester Zufall: derselbe Mond in jedem Bild und jedem Thread
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// weiches Wertrauschen auf einem Gitter (für Meere und Wolkenbänder)
function noise2(seed) {
  const r = rng(seed), N = 64, g = new Float32Array(N * N);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const at = (x, y) => g[((y & (N - 1)) * N) + (x & (N - 1))];
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
const fbm = (n, x, y) => n(x, y) * 0.55 + n(x * 2.03, y * 2.03) * 0.28 + n(x * 4.1, y * 4.1) * 0.17;

// Mond: size × size Pixel, die Scheibe füllt das Bild bis auf einen Pixel Rand. tint = Grundfarbe (warm im Dunst,
// kühl im Schnee); lit = Richtung des Lichts (x nach rechts, y nach oben)
function paintMoon(ctx, size, tint = [242, 234, 218], lit = [0.42, 0.22]) {
  const img = ctx.createImageData(size, size), d = img.data, R = size / 2 - 1, c = size / 2;
  const n = noise2(7), r = rng(31);
  // Krater: Lage auf der Scheibe, Größe, Tiefe
  const craters = Array.from({ length: 46 }, () => {
    const a = r() * Math.PI * 2, q = Math.sqrt(r()) * 0.92;
    return [Math.cos(a) * q, Math.sin(a) * q, 0.015 + r() ** 2.2 * 0.09, 0.3 + r() * 0.5];
  });
  const lz = Math.sqrt(Math.max(0, 1 - lit[0] * lit[0] - lit[1] * lit[1]));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - c) / R, y = (c - j - 0.5) / R, rr = x * x + y * y, o = (j * size + i) * 4;
      if (rr > 1.0 + 2 / R) {
        d[o + 3] = 0;
        continue;
      }
      const z = Math.sqrt(Math.max(0, 1 - rr));
      // Meere: große, weiche, dunklere Flächen (auf die Kugel gelegt: am Rand gestaucht)
      const mx = x / (0.6 + 0.4 * z), my = y / (0.6 + 0.4 * z);
      const m = fbm(n, mx * 1.6 + 3.1, my * 1.6 + 1.7);
      const mm = Math.min(1, Math.max(0, (m - 0.42) / 0.26));
      let alb = 1 - 0.2 * mm * mm * (3 - 2 * mm);
      // feines Korn
      alb *= 0.94 + 0.06 * n(mx * 22, my * 22);
      // Krater: dunkler Boden, heller Rand zur Lichtseite, dunkler Rand gegenüber
      let rim = 0;
      for (const [cx, cy, cr, dp] of craters) {
        const dx = x - cx, dy = y - cy, q = Math.sqrt(dx * dx + dy * dy) / cr;
        if (q > 1.35) continue;
        if (q < 1) alb *= 1 - dp * 0.45 * (1 - q * q);
        else {
          const side = (dx * lit[0] + dy * lit[1]) / (q * cr);
          rim += (1.35 - q) / 0.35 * side * dp * 0.35;
        }
      }
      alb = Math.max(0, alb + rim);
      // Licht: fast voll, die Schattengrenze nur als weiche Abdunklung an der abgewandten Kante
      const ndl = x * lit[0] + y * lit[1] + z * lz;
      const lightK = 0.18 + 0.82 * Math.min(1, Math.max(0, (ndl + 0.25) / 0.75));
      // Randverdunklung: zur Kante hin weicher und etwas dunkler
      const limb = 0.62 + 0.38 * Math.pow(z, 0.45);
      const v = alb * lightK * limb;
      // glatte Kante (ein Pixel Übergang)
      const edge = Math.min(1, Math.max(0, (1 - Math.sqrt(rr)) * R + 0.5));
      d[o] = Math.min(255, tint[0] * v);
      d[o + 1] = Math.min(255, tint[1] * v);
      d[o + 2] = Math.min(255, tint[2] * v * 0.98);
      d[o + 3] = Math.round(255 * edge);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Planet (Weltall): Gasriese mit weichen Bändern, beleuchtet von der Seite, Nachtseite fast schwarz; die
// Atmosphäre als heller Saum malt der Aufrufer in den Songfarben. Grau gemalt – eingefärbt wird beim Zeichnen.
function paintPlanet(ctx, size, lit = [-0.55, 0.35]) {
  const img = ctx.createImageData(size, size), d = img.data, R = size / 2 - 1, c = size / 2;
  const n = noise2(19);
  const lz = Math.sqrt(Math.max(0, 1 - lit[0] * lit[0] - lit[1] * lit[1]));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5 - c) / R, y = (c - j - 0.5) / R, rr = x * x + y * y, o = (j * size + i) * 4;
      if (rr > 1.0 + 2 / R) {
        d[o + 3] = 0;
        continue;
      }
      const z = Math.sqrt(Math.max(0, 1 - rr));
      // Bänder: nach Breite, leicht verwirbelt (auf der Kugel: Breite = y)
      const lat = y + 0.06 * (fbm(n, x * 3 + 5, y * 9) - 0.5);
      const band = 0.72 + 0.16 * Math.sin(lat * 15.0) + 0.1 * Math.sin(lat * 37.0 + 1.3) + 0.08 * (fbm(n, x * 6 / (0.5 + z), y * 18) - 0.5);
      const ndl = x * lit[0] + y * lit[1] + z * lz;
      const lightK = Math.min(1, Math.max(0, (ndl + 0.12) / 0.9)) ** 0.9;
      const limb = 0.55 + 0.45 * Math.pow(z, 0.5);
      const v = Math.max(0.035, band * lightK * limb);
      const edge = Math.min(1, Math.max(0, (1 - Math.sqrt(rr)) * R + 0.5));
      d[o] = 235 * v;
      d[o + 1] = 228 * v;
      d[o + 2] = 222 * v;
      d[o + 3] = Math.round(255 * edge);
    }
  }
  ctx.putImageData(img, 0, 0);
}

export { paintMoon, paintPlanet };
