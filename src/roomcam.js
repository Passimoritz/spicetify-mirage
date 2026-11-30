/* ---------------------------------------------------------------- Party in 3D-Tiefe: Kamera */
// Eine gedachte Kamera vor der Party-Bühne. venue.js zeichnet seine Ebenen (Himmel, Dekor fern/mitte/nah, Bühne,
// Strahlen, Nebel, jede Reihe der Menge, Vordergrund) je nach Tiefe verschoben, vergrößert und gekippt. Ohne Fenster
// und Canvas, darum prüfbar (tests/unit/roomcam.test.js).
// Ausgabe view = { x, y, z, r }: x = seitliche Fahrt (−1..1, die Kamera schwenkt dabei gegen, so bleibt die Bühne
// im Bild und Nahes zieht vorbei – das liest sich als Raum), y = Höhe (+ oben: man sieht über die Köpfe, hintere
// Reihen rücken auseinander), z = näher (+) / weiter (−), r = Neigung (rad, höchstens 1,5°). In Ruhe ist alles 0.
// Die Musik führt wie ein Kameramann: je Abschnitt EINE ruhige Fahrt (Strophe: seitlich, Refrain: Kran oder Bogen,
// Break: zurück), weich an- und auslaufend, dazwischen steht sie (mit einem Hauch Handkamera). Der Aufbau fährt
// langsam heran, der Drop schwingt von oben über die Menge nach vorn, das Outro hebt sich wie ein Kran.
// Wer zieht (Maus, Finger, Stift), fährt selbst: seitlich und in der Höhe, mit Schwung, begrenzt; Rad = näher/weiter;
// Doppelklick = zurück. Nach 6 s ohne Eingabe übernimmt wieder die Musik. Ruhe/weniger Bewegung: keine Fahrten der
// Musik, keine Handkamera – nur, was man selbst tut.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// weich an- und auslaufen (ohne Ruck: erste und zweite Ableitung an den Enden 0)
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
// Fahrten je Abschnitt: Ziel [x, y, z] und Dauer (s)
const MOVES = {
  verse: [[[-0.75, 0.1, 0.05], 9], [[0.75, 0.1, 0.05], 9], [[0, -0.35, 0.1], 8]],
  pre: [[[0, 0.15, 0.35], 8]],
  chorus: [[[0.6, 0.55, 0.15], 7], [[-0.6, 0.55, 0.15], 7], [[0, 0.75, -0.1], 7]],
  drop: [[[0.5, 0.2, 0.3], 6], [[-0.5, 0.2, 0.3], 6]],
  break: [[[0, 0.25, -0.35], 9]],
  bridge: [[[-0.5, -0.25, 0], 9], [[0.5, -0.25, 0], 9]],
  intro: [[[0, 0.2, -0.2], 10]],
  outro: [[[0, 0.9, -0.3], 16]],
};
const LIM = { x: 1, yLo: -0.7, yHi: 0.9, zLo: -0.5, zHi: 0.9, back: 6000, roll: (1.5 * Math.PI) / 180 };

function createRoomCam() {
  const view = { x: 0, y: 0, z: 0, r: 0 };
  // Fahrt der Musik: von (fx,fy,fz) nach (tx,ty,tz) ab t0 über dur
  const a = { kind: "", n: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, t0: 0, dur: 1, swoop: -1, t: 0, lastIn: -1e9, px: 0, cx: 0, cy: 0, cz: 0 };
  const u = { x: 0, y: 0, z: 0, vx: 0, vy: 0, drag: false, home: 0 };
  let first = true;

  function drag(dx, dy, w, now) {
    const k = 2.6 / Math.max(320, w);
    u.vx = -dx * k;
    u.vy = dy * k;
    u.x = clamp(u.x + u.vx, -LIM.x, LIM.x);
    u.y = clamp(u.y + u.vy, LIM.yLo, LIM.yHi);
    u.home = 0;
    a.lastIn = now;
  }
  function wheel(dy, now) {
    u.z = clamp(u.z + (dy > 0 ? -0.12 : 0.12), LIM.zLo, LIM.zHi);
    u.home = 0;
    a.lastIn = now;
  }
  function reset() {
    u.home = 1;
    u.vx = u.vy = 0;
    a.lastIn = -1e9;
  }
  const userActive = (now) => u.drag || now - a.lastIn < LIM.back;
  // neue Fahrt ab der aktuellen Stellung (kein Sprung)
  function go(to, dur) {
    [a.fx, a.fy, a.fz] = [a.cx, a.cy, a.cz];
    [a.tx, a.ty, a.tz] = to;
    a.t0 = a.t;
    a.dur = dur;
  }

  // ein Schritt: dt (s), now (ms), px (Zustand der Lichtregie), still = Ruhe/weniger Bewegung
  function update(dt, now, px, still) {
    a.t += dt;
    const kind = px?.kind || "";
    if (still) {
      [a.cx, a.cy, a.cz, a.swoop] = [0, 0, 0, -1];
      a.kind = kind;
    } else {
      // je Abschnitt eine Fahrt (abwechselnd aus der Liste des Abschnitts)
      if (kind !== a.kind) {
        a.kind = kind;
        const list = MOVES[kind];
        if (list) {
          const [to, dur] = list[a.n++ % list.length];
          go(to, dur);
        }
      }
      const e = ease((a.t - a.t0) / a.dur);
      a.cx = a.fx + (a.tx - a.fx) * e;
      a.cy = a.fy + (a.ty - a.fy) * e;
      a.cz = a.fz + (a.tz - a.fz) * e;
      // Aufbau: langsam heran (zusätzlich, mit dem Aufbau)
      a.cz += 0.25 * clamp(px?.build || 0, 0, 1) * (1 - a.cz);
      if (px?.dropHit && a.swoop < 0) a.swoop = 0;
    }
    let x = a.cx, y = a.cy, z = a.cz;
    if (a.swoop >= 0) {
      // Drop: von oben über die Menge nach vorn und hinunter, mit einem Bogen zur Seite (4,5 s)
      a.swoop += dt / 4.5;
      if (a.swoop >= 1) {
        a.swoop = -1;
        // danach dort bleiben, wo der Schwung endet (die nächste Fahrt beginnt hier)
        [a.fx, a.fy, a.fz, a.tx, a.ty, a.tz, a.t0, a.dur] = [x + 0.35, y - 0.1, z + 0.35, x + 0.35, y - 0.1, z + 0.35, a.t, 1];
      } else {
        const s = ease(a.swoop), arc = Math.sin(a.swoop * Math.PI);
        y += (1 - s) * 0.9 * Math.min(1, a.swoop * 6) - 0.1 * s;
        z += 0.35 * s + 0.2 * arc;
        x += 0.35 * s + 0.25 * arc;
      }
    }
    // eigene Fahrt mit Schwung; nach 6 s (oder Doppelklick) zurück
    if (!u.drag) {
      u.x = clamp(u.x + u.vx, -LIM.x, LIM.x);
      u.y = clamp(u.y + u.vy, LIM.yLo, LIM.yHi);
      const damp = Math.exp(-dt * 4);
      u.vx *= damp;
      u.vy *= damp;
    }
    if (!userActive(now) || u.home) {
      const k = 1 - Math.exp(-dt * (u.home ? 3 : 1.2));
      u.x -= u.x * k;
      u.y -= u.y * k;
      u.z -= u.z * k;
      if (Math.abs(u.x) + Math.abs(u.y) + Math.abs(u.z) < 1e-3) [u.x, u.y, u.z, u.home] = [0, 0, 0, 0];
    }
    x = clamp(x + u.x, -1.1, 1.1);
    y = clamp(y + u.y, -0.8, 1);
    z = clamp(z + u.z, -0.5, 1);
    // glätten: die Musik weich (ihre Fahrten sind schon weich), eigene Eingabe direkt
    const k = first ? 1 : 1 - Math.exp(-dt * (u.drag ? 14 : userActive(now) ? 7 : 3));
    first = false;
    const ox = view.x;
    view.x += (x - view.x) * k;
    view.y += (y - view.y) * k;
    view.z += (z - view.z) * k;
    // Neigung: eine Seitfahrt legt die Kamera ein wenig in die Kurve (höchstens 1,5°); Handkamera: ein Hauch Schweben
    // in ruhigen Teilen (nicht bei Ruhe/weniger Bewegung, nicht beim Ziehen)
    const vx = dt > 0 ? (view.x - ox) / dt : 0;
    let roll = clamp(-vx * 0.06, -LIM.roll, LIM.roll);
    if (!still && !u.drag) {
      const calmPart = kind === "verse" || kind === "intro" || kind === "break" || kind === "bridge" || kind === "outro" ? 1 : 0.4;
      roll += Math.sin(a.t * 0.37) * Math.sin(a.t * 0.23 + 1) * 0.004 * calmPart;
    }
    view.r += (clamp(roll, -LIM.roll, LIM.roll) - view.r) * (1 - Math.exp(-dt * 3));
    // (kleinste Reste auf 0: in Ruhe genau das gewohnte Bild)
    if (Math.abs(view.x) + Math.abs(view.y) + Math.abs(view.z) < 2e-3 && !x && !y && !z) view.x = view.y = view.z = 0;
    if (still && Math.abs(view.r) < 1e-4) view.r = 0;
    return view;
  }
  return { update, drag, wheel, reset, user: u, auto: a, view, setDrag: (v) => (u.drag = v), userActive };
}

// Eingabe auf dem leeren Hintergrund der Party: nie auf Knöpfen, Cover, Liedtext-Zeilen, Menüs oder Leisten
const UI_SEL = "button, a, input, select, textarea, label, [role=button], [role=slider], [role=tab], [role=switch], [role=menu], [role=listbox], [role=option], [tabindex], .m-im-cover-wrap, .m-im-meta, .m-im-top, .m-im-controls, .m-im-extras, .m-im-line, .m-im-side, .m-im-pop, .m-im-drag, .m-im-livecard, .mirage-settings";
function isBackground(host, t) {
  if (!t || !host.contains(t)) return false;
  if (t === host) return true;
  return !t.closest?.(UI_SEL);
}
// Zeiger an den Hintergrund binden; gibt eine Funktion zum Lösen zurück. on() = ist die Tiefe gerade aktiv?
function bindRoomInput(host, cam, on) {
  let id = -1, x0 = 0, y0 = 0, lx = 0, ly = 0, moved = false;
  const down = (e) => {
    if (!on() || e.button > 0 || !isBackground(host, e.target)) return;
    // (kein Markieren von Text beginnen: die Maus-Ersatzereignisse entfallen, Klick und Doppelklick bleiben)
    e.preventDefault();
    id = e.pointerId;
    x0 = lx = e.clientX;
    y0 = ly = e.clientY;
    moved = false;
  };
  const move = (e) => {
    if (e.pointerId !== id) return;
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 4) return;
    if (!moved) {
      moved = true;
      cam.setDrag(true);
      // (beim Ziehen keinen Text markieren – Liedtext und Titel liegen unter der Hand)
      host.classList.add("m-depth-drag");
      getSelection?.()?.removeAllRanges();
      try { host.setPointerCapture(id); } catch {}
    }
    cam.drag(e.clientX - lx, e.clientY - ly, innerWidth, performance.now());
    lx = e.clientX;
    ly = e.clientY;
  };
  const up = (e) => {
    if (e.pointerId !== id) return;
    id = -1;
    cam.setDrag(false);
    host.classList.remove("m-depth-drag");
    if (moved) getSelection?.()?.removeAllRanges();
    try { host.releasePointerCapture(e.pointerId); } catch {}
  };
  const wheel = (e) => {
    if (!on() || !isBackground(host, e.target) || e.ctrlKey) return;
    e.preventDefault();
    cam.wheel(e.deltaY, performance.now());
  };
  const dbl = (e) => {
    if (!on() || !isBackground(host, e.target)) return;
    cam.reset();
    // ein Doppelklick ins Leere markiert sonst den nächstgelegenen Text (Titel, Interpret)
    getSelection?.()?.removeAllRanges();
  };
  // Zweit- und Drittklick auf den Hintergrund: keine Wort-/Zeilenmarkierung beginnen (Doppelklick bleibt erhalten)
  const md = (e) => on() && e.detail > 1 && isBackground(host, e.target) && e.preventDefault();
  host.addEventListener("mousedown", md);
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("dblclick", dbl);
  // (während eine Hand auf dem Hintergrund liegt, beginnt keine Textmarkierung)
  const sel = (e) => id >= 0 && e.preventDefault();
  host.addEventListener("selectstart", sel);
  return () => {
    host.removeEventListener("pointerdown", down);
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerup", up);
    host.removeEventListener("pointercancel", up);
    host.removeEventListener("wheel", wheel);
    host.removeEventListener("dblclick", dbl);
    host.removeEventListener("mousedown", md);
    host.removeEventListener("selectstart", sel);
  };
}

export { createRoomCam, bindRoomInput, isBackground, MOVES, LIM };
