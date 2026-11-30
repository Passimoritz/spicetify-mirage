/* ---------------------------------------------------------------- 1.35 Hook als Hintergrund */
// Im Refrain steht die erste wiederholte Refrain-Zeile (lyricplay.hookText, im Plan des verspielten Stils) groß und
// sehr blass hinter dem Liedtext – wie Schrift auf einer LED-Wand: Punktraster, weicher Rand, langsames Treiben
// (Mirage/user.css, Block „1.35 playideas“). Nur Deckkraft und transform bewegen sich; aus bei „Ruhig“, „Leicht“ und
// für Liedtext ohne Zeitstempel (dann gibt es keinen Plan). immersive.js ruft plan() mit jedem neuen Plan und line()
// bei jedem Zeilenwechsel – sonst nichts.
export function createHookWall() {
  let box = null, span = null, text = "", sets = null, on = false;
  function show(want) {
    if (want === on || !box) return;
    on = want;
    box.classList.toggle("is-on", want);
  }
  return {
    // host: die Textfläche (.m-im-lyrics), hook: Text oder "", planSets: Satz je Zeile (plan.sets)
    plan(host, hook, planSets) {
      sets = planSets || null;
      text = String(hook || "");
      if (!host) return;
      if (!box || box.parentNode !== host) {
        box = document.createElement("div");
        box.className = "m-im-hook";
        box.setAttribute("aria-hidden", "true");
        span = document.createElement("span");
        box.append(span);
        host.prepend(box);
        on = false;
      }
      if (span.textContent !== text) span.textContent = text;
      if (!text) show(false);
    },
    // i: aktive Zeile (-1: kein verspielter Stil, keine Zeile)
    line(i) {
      show(!!text && i >= 0 && sets?.[i] === "is-p-chorus");
    },
  };
}
