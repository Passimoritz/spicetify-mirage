/* ------------------------------------------------------------------ Prüfhaken für den Starttest */
// Nur mit MIRAGE_TEST=1 geladen (overlay/test/smoke.js): sammelt, was in den Fenstern und im Hauptprozess
// schiefgeht, und beantwortet auf dem Steuerungs-Port die Frage „status“ – so lässt sich von außen prüfen, ob die
// App wirklich läuft und was ihre Fenster zeigen. Ohne die Umgebungsvariable gibt es das alles nicht.
const path = require("path");

// app: Electrons app · windows(): { overlay, settings, setup, volume, edges: [] } · extra(): weitere Felder
// für die Antwort · actions: { name: (wert) => … } – was ein Test zusätzlich auslösen darf
function createTestHook({ app, windows, extra = () => ({}), actions = {} }) {
  const errors = [];
  const add = (page, kind, text) => errors.length < 50 && errors.push({ page, kind, text: String(text).slice(0, 400) });
  const pageOf = (wc) => {
    try {
      return path.basename(new URL(wc.getURL()).pathname) || "?";
    } catch {
      return "?";
    }
  };
  app.on("web-contents-created", (_e, wc) => {
    wc.on("console-message", (e) => e.level === "error" && add(pageOf(wc), "console", `${e.message} (${path.basename(String(e.sourceId || ""))}:${e.lineNumber})`));
    wc.on("render-process-gone", (_ev, d) => add(pageOf(wc), "gone", d?.reason));
    wc.on("did-fail-load", (_ev, code, desc, url, main) => main && add(path.basename(String(url)), "load", `${code} ${desc}`));
    wc.on("preload-error", (_ev, file, err) => add(pageOf(wc), "preload", `${path.basename(file)}: ${err?.message || err}`));
  });
  // Ohne Zuhörer zeigt Electron bei einem Fehler im Hauptprozess ein Dialogfenster und läuft weiter – der Test
  // sähe nichts davon. So steht er in der Fehlerausgabe und in der Antwort.
  process.on("uncaughtException", (e) => {
    add("main", "exception", e?.stack || e);
    console.error("A JavaScript error occurred in the main process\n" + (e?.stack || e));
  });
  process.on("unhandledRejection", (e) => {
    add("main", "rejection", e?.stack || e);
    console.error("Unhandled rejection in the main process\n" + (e?.stack || e));
  });

  const alive = (w) => !!w && !w.isDestroyed();
  const ask = async (w, js) => {
    if (!alive(w) || w.webContents.isLoading()) return null;
    try {
      return await w.webContents.executeJavaScript(js, true);
    } catch {
      return null;
    }
  };
  const win = (w) => ({ open: alive(w), visible: alive(w) && w.isVisible(), loaded: alive(w) && !w.webContents.isLoading(), size: alive(w) ? w.getContentSize() : null });
  const TEXT = `(() => { const g = (id) => document.getElementById(id)?.textContent || ""; return { title: g("ti"), artist: g("ar") }; })()`;
  async function status() {
    const w = windows();
    const edges = (w.edges || []).filter(alive);
    return {
      type: "status",
      version: app.getVersion(),
      electron: process.versions.electron,
      packaged: app.isPackaged,
      overlay: { ...win(w.overlay), ...((await ask(w.overlay, TEXT)) || {}) },
      settings: win(w.settings),
      setup: win(w.setup),
      volume: win(w.volume),
      edges: { open: edges.length, visible: edges.filter((e) => e.isVisible()).length },
      errors,
      ...extra(),
    };
  }
  // Nachricht vom Steuerungs-Port: { cmd: "status" } oder { cmd: "test", do: "<name>", value }
  async function onControl(ws, m) {
    if (m?.cmd === "test" && Object.hasOwn(actions, String(m.do))) {
      let result = null;
      try {
        result = (await actions[m.do](m.value)) ?? null;
      } catch (e) {
        add("main", "action", `${m.do}: ${e?.message || e}`);
      }
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: "done", do: m.do, result }));
    } else if (m?.cmd === "status") {
      const s = await status();
      if (ws.readyState === 1) ws.send(JSON.stringify(s));
    }
  }
  return { onControl, status, errors };
}

module.exports = { createTestHook };
