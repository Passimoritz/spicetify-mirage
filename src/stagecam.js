/* ---------------------------------------------------------------- Ruhige Bildausschnitte der Party-Bühne */
// Kamerafahrten, Schnitte und 3D-Tiefe wurden in 1.15 entfernt: das ständige Zoomen und Schieben störte. Hier bewegt
// sich darum fast nie etwas – die Bühne bekommt nur an echten Wechseln des Songs einen neuen Ausschnitt:
// · nur an einer Grenze zwischen Songteilen (in Refrain oder Drop hinein, wieder heraus) oder bei der Landung im
//   nächsten Song (DJ-Übergabe) – nie von selbst, nie im Takt
// · eine einzige langsame, weich an- und ausgleitende Fahrt (GLIDE Sekunden), klein (höchstens 2,8 % näher)
// · danach mindestens HOLD Sekunden Ruhe; eine Grenze in dieser Zeit wird ausgelassen, nicht nachgeholt
// · nicht, solange der Liedtext schnell wechselt (busy) · „ruhig“/weniger Bewegung: gar nicht (calm) ·
//   abgeschaltet (off): eine letzte weiche Fahrt zurück zur Totalen
// Reine Logik ohne Fenster: die Uhr kommt von außen (tests/unit/stagecam.test.js).
const HOLD = 28, GLIDE = 4;
// Ausschnitte: [Zoom, x, y] – x/y als Anteil der Bildgröße. Nur Totale und „etwas näher“ (leicht nach oben, damit die
// Menge im Bild bleibt); der Zoom ist nie kleiner als 1, so kommt kein Bildrand ins Bild.
const WIDE = [1, 0, 0], CLOSE = [1.028, 0, -0.004];
const PEAK = new Set(["chorus", "drop"]);
// Sinus-Gleiten: aus dem Stand an, in den Stand aus; die höchste Geschwindigkeit ist nur das 1,6-Fache des Mittels
// (am Bildrand eines 1600 px breiten Fensters höchstens ~9 px je Sekunde)
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));

function createStageCam(o = {}) {
  const hold = o.hold ?? HOLD, glide = o.glide ?? GLIDE;
  const cur = { s: 1, x: 0, y: 0, moving: false, moves: 0 };
  let from = WIDE, to = WIDE, t0 = -1e9, last = -1e9, kind = null;
  const go = (target, t, dur) => {
    from = [cur.s, cur.x, cur.y];
    to = target;
    t0 = t;
    cur.dur = dur;
  };
  // t = Uhr in Sekunden · kind = Teil des Songs (director.js) · land = erste Eins des neuen Songs nach der Übergabe
  function step(t, { kind: k = "", land = false, busy = false, off = false, calm = false } = {}) {
    const boundary = land || (kind !== null && k !== kind && !!k && !!kind);
    kind = k;
    if (calm) {
      // keine Bewegung: steht in der Totalen (ohne Fahrt)
      [from, to, t0] = [WIDE, WIDE, -1e9];
      [cur.s, cur.x, cur.y, cur.moving] = [1, 0, 0, false];
      return cur;
    }
    if (off) {
      if (to !== WIDE) go(WIDE, t, glide / 2);
    } else if (boundary && !busy && t - last >= hold && !cur.moving) {
      const want = PEAK.has(k) ? CLOSE : WIDE;
      if (want !== to) {
        go(want, t, glide);
        last = t;
        cur.moves++;
      }
    }
    const f = ease((t - t0) / (cur.dur || glide));
    cur.s = from[0] + (to[0] - from[0]) * f;
    cur.x = from[1] + (to[1] - from[1]) * f;
    cur.y = from[2] + (to[2] - from[2]) * f;
    cur.moving = f < 1;
    return cur;
  }
  return { step };
}

// Liedtext wechselt schnell: n Zeilenwechsel innerhalb von win Sekunden (Rap, schnelle Strophen) – dann keine Fahrt
function createBusy(n = 3, win = 5) {
  const at = [];
  let id = null;
  return (t, line) => {
    if (line !== id) {
      id = line;
      at.push(t);
      if (at.length > n) at.shift();
    }
    return at.length >= n && t - at[0] < win;
  };
}

export { createStageCam, createBusy, HOLD, GLIDE, WIDE, CLOSE };
