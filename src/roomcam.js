/* ---------------------------------------------------------------- Party in 3D-Tiefe: Kamera */
// Eine gedachte Kamera vor der Party-Bühne (venue.js zeichnet ihre Ebenen – Himmel, Dekor, Bühne, Nebel, jede
// Reihe der Menge – je nach Tiefe verschoben und vergrößert). Ohne Fenster und Canvas, darum prüfbar
// (tests/unit/roomcam.test.js). Ausgabe: view = { x, y, z } – x/y Blickrichtung (−1..1, 0 = heutiger Bildausschnitt),
// z = näher (+) / weiter (−). In Ruhe ist alles 0: das Bild ist genau die gewohnte 2D-Bühne.
// Die Musik führt: in Strophen ein langsames Schweben, im Aufbau näher heran, auf dem Drop ein Schwung von oben
// über die Menge, bei großen Wechseln (Refrain, Drop, Break) ein anderer Blickwinkel, im Outro hebt sich die Kamera.
// Wer zieht (Maus, Finger, Stift), schaut sich selbst um: mit Schwung, begrenzt; Rad = näher/weiter; Doppelklick =
// zurück. Nach 6 s ohne Eingabe gleitet die Kamera zurück in die Führung der Musik. Ruhe/weniger Bewegung: keine
// Fahrten der Musik – nur, was man selbst tut.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
// Blickwinkel für große Wechsel: [x, y, z]
const ANGLES = [[0, 0, 0], [0.5, 0.15, 0.1], [-0.5, 0.15, 0.1], [0, 0.45, -0.15], [0.3, -0.1, 0.3], [-0.35, 0.3, 0.15]];
const BIG = new Set(["chorus", "drop", "break", "bridge"]);
const LIM = { x: 1, yLo: -0.6, yHi: 0.8, zLo: -0.6, zHi: 1, back: 6000 };

function createRoomCam() {
  const view = { x: 0, y: 0, z: 0 };
  const a = { kind: "", angle: 0, from: 0, blend: 1, swoop: -1, outro: 0, t: 0, lastIn: -1e9 };
  const u = { x: 0, y: 0, z: 0, vx: 0, vy: 0, drag: false, home: 0 };
  let first = true;

  // Eingabe (Pixel): Ziehen nach rechts schaut nach links (die Bühne gleitet mit der Hand)
  function drag(dx, dy, w, now) {
    const k = 2.4 / Math.max(320, w);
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

  // ein Schritt: dt (s), now (ms), px (Zustand der Lichtregie), still = Ruhe/weniger Bewegung
  function update(dt, now, px, still) {
    a.t += dt;
    const kind = px?.kind || "";
    if (kind !== a.kind) {
      if (!still && a.kind && BIG.has(kind)) {
        a.from = a.angle;
        a.angle = (a.angle + 1 + (((a.t * 7) | 0) % (ANGLES.length - 1))) % ANGLES.length;
        a.blend = 0;
      }
      a.kind = kind;
    }
    a.blend = Math.min(1, a.blend + dt / 2.2);
    a.outro = kind === "outro" ? Math.min(1, a.outro + dt / 18) : Math.max(0, a.outro - dt / 3);
    if (!still && px?.dropHit && a.swoop < 0) a.swoop = 0;
    if (a.swoop >= 0) a.swoop = a.swoop + dt / 4.5 > 1 ? -1 : a.swoop + dt / 4.5;
    let x = 0, y = 0, z = 0;
    if (!still) {
      const A = ANGLES[a.angle], F = ANGLES[a.from], b = ease(a.blend);
      x = F[0] + (A[0] - F[0]) * b;
      y = F[1] + (A[1] - F[1]) * b;
      z = F[2] + (A[2] - F[2]) * b;
      // Strophe: langsames Schweben; Aufbau: heran; Outro: Kran nach oben, etwas zurück
      x += Math.sin(a.t * 0.07) * 0.22;
      y += Math.sin(a.t * 0.05) * 0.1;
      z += 0.45 * clamp(px?.build || 0, 0, 1) - 0.25 * a.outro;
      y += 0.55 * a.outro;
      if (a.swoop >= 0) {
        // Schwung: von oben über die Menge nach vorn und hinunter, mit einem Bogen zur Seite
        const s = ease(a.swoop), arc = Math.sin(a.swoop * Math.PI);
        y += (1 - s) * 0.6 * arc + arc * 0.2;
        z += arc * 0.55;
        x += arc * 0.35;
      }
    }
    // eigene Eingabe mit Schwung; nach 6 s (oder Doppelklick) zurück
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
    x = clamp(x + u.x, -1.2, 1.2);
    y = clamp(y + u.y, -0.7, 1);
    z = clamp(z + u.z, -0.6, 1.1);
    // glätten: Führung weich (ein Kameramann), beim Ziehen direkt
    const k = first ? 1 : 1 - Math.exp(-dt * (u.drag ? 16 : userActive(now) ? 7 : 1.6));
    first = false;
    view.x += (x - view.x) * k;
    view.y += (y - view.y) * k;
    view.z += (z - view.z) * k;
    // (kleinste Reste auf 0: in Ruhe genau das gewohnte Bild)
    if (Math.abs(view.x) + Math.abs(view.y) + Math.abs(view.z) < 2e-3 && !x && !y && !z) view.x = view.y = view.z = 0;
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
    try { host.releasePointerCapture(e.pointerId); } catch {}
  };
  const wheel = (e) => {
    if (!on() || !isBackground(host, e.target) || e.ctrlKey) return;
    e.preventDefault();
    cam.wheel(e.deltaY, performance.now());
  };
  const dbl = (e) => {
    if (on() && isBackground(host, e.target)) cam.reset();
  };
  host.addEventListener("pointerdown", down);
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("wheel", wheel, { passive: false });
  host.addEventListener("dblclick", dbl);
  return () => {
    host.removeEventListener("pointerdown", down);
    host.removeEventListener("pointermove", move);
    host.removeEventListener("pointerup", up);
    host.removeEventListener("pointercancel", up);
    host.removeEventListener("wheel", wheel);
    host.removeEventListener("dblclick", dbl);
  };
}

export { createRoomCam, bindRoomInput, isBackground, ANGLES, LIM };
