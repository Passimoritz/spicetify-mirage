// Cover als CD oder Schallplatte im Immersiv-Modus (Einstellung „Cover als“, cfg.coverStyle; GitHub-Issue #6).
// Gezeichnet wird alles in user.css (Verläufe, Rillen, Loch); hier nur die Drehung: eine endlose Web-Animation auf
// transform (läuft auf der Grafikkarte), deren Tempo beim Abspielen weich anläuft und beim Pausieren weich ausläuft –
// wie ein Plattenteller, ohne Sprung. „Ruhig“ oder reduzierte Bewegung: die Scheibe steht still, wo sie gerade ist.
// Die Farben kommen weiter aus dem echten Cover (color.js liest das Bild, nie diese Darstellung).

// Umdrehung in ms: Platte 33⅓ U/min (1,8 s), CD bewusst gemächlich (ein Zehntel davon wäre echt, aber unruhig)
const PERIOD = { cd: 7200, vinyl: 1800 };
const STYLES = ["cover", "cd", "vinyl"];
// Anlaufen und Auslaufen (ms für den vollen Weg zwischen Stillstand und Tempo)
const RAMP_UP = 1300, RAMP_DOWN = 2400;
const smooth = (x) => x * x * (3 - 2 * x);
const styleOf = (v) => (v === "cd" || v === "vinyl" ? v : "");

// node: das Element, das sich dreht. env (Tests): raf, caf, now
function createSpin(node, env = {}) {
  const raf = env.raf || ((f) => requestAnimationFrame(f));
  const caf = env.caf || ((i) => cancelAnimationFrame(i));
  const now = env.now || (() => performance.now());
  let anim = null, period = 0, rate = 0, goal = 0, from = 0, t0 = 0, dur = 0, id = 0;
  const halt = () => {
    if (id) caf(id);
    id = 0;
  };
  function step() {
    id = 0;
    const k = dur > 0 ? Math.min(1, (now() - t0) / dur) : 1;
    rate = from + (goal - from) * smooth(k);
    if (!anim) return;
    if (k < 1) {
      anim.playbackRate = Math.max(1e-3, rate);
      id = raf(step);
    } else if (goal) anim.playbackRate = 1;
    else {
      rate = 0;
      anim.pause();
    }
  }
  // p: Umdrehung in ms (0 = keine Scheibe), playing: dreht sich, still: steht (ohne Auslaufen)
  function set(p, playing, still) {
    if (!p) {
      halt();
      anim?.cancel();
      anim = null;
      period = rate = goal = 0;
      return;
    }
    if (!anim || p !== period) {
      // anderes Tempo (CD ↔ Platte): an derselben Stelle weiter
      const turn = anim ? ((anim.currentTime || 0) % period) / period : 0;
      anim?.cancel();
      anim = node.animate([{ transform: "rotate(0turn)" }, { transform: "rotate(1turn)" }], { duration: p, iterations: Infinity });
      anim.currentTime = turn * p;
      period = p;
      if (rate > 0) anim.playbackRate = Math.max(1e-3, rate);
      else anim.pause();
    }
    if (still) {
      halt();
      rate = goal = 0;
      if (anim.playState !== "paused") anim.pause();
      return;
    }
    const g = playing ? 1 : 0;
    if (g === goal && (id || anim.playState === (g ? "running" : "paused"))) return;
    halt();
    goal = g;
    from = rate;
    t0 = now();
    dur = (g ? RAMP_UP : RAMP_DOWN) * Math.abs(g - from);
    if (g && anim.playState !== "running") {
      anim.playbackRate = Math.max(1e-3, rate);
      anim.play();
    }
    step();
  }
  // Zustand für Tests: Tempo (0…1) und Winkel in Umdrehungen
  const state = () => ({ rate, goal, period, turn: anim && period ? ((anim.currentTime || 0) % period) / period : 0, play: anim?.playState || "" });
  return { set, state };
}

export { PERIOD, STYLES, RAMP_UP, RAMP_DOWN, styleOf, createSpin };
