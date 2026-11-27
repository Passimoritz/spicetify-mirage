// Spotifys Dateien für den Prüfstand lesen (nur lesen): entweder das installierte, von Spicetify entpackte Spotify
// (%APPDATA%\Spotify\Apps\xpui – die Klassen heißen dort schon lesbar, main-trackList-…) oder ein frisch entpacktes
// xpui.spa (nächtlicher Lauf). Im frischen Paket stehen nur Zufallsnamen; mit Spicetifys Namensliste (css-map.json)
// werden sie beim Ausliefern der Stylesheets so ersetzt, wie Spicetify es beim Einrichten tut.
const fs = require("fs");
const path = require("path");

// Spicetify legt eigene Dateien daneben (user.css, colors.css, xpui-modules, spicetify-*, helper/): nicht laden
const SPICETIFY = /^(user|colors)\.css$|^spicetify-|^xpui-modules/;
// eigene Fenster (Mini-Player, Debug-Fenster) bringen ein eigenes, nicht umgefärbtes Encore-Thema mit
const OTHER_WINDOW = /^(pip-|xpui-pip-|xpui-debug-window)/;

// Spicetify ersetzt beim Einrichten außerdem Spotifys feste Farben durch die Variablen des Farbschemas – ohne das
// bliebe im frischen Paket weiße Schrift weiß, auch im hellen Schema. Die Zuordnung ist am installierten Client
// abgelesen (frisches Paket und eingerichtete Dateien derselben Version verglichen, siehe „npm run check:visual“ in
// CONTRIBUTING.md); Weiß mit Deckkraft wird zur Schriftfarbe mit derselben Deckkraft.
const SPICE = {
  ffffff: "text", "000000": "sidebar", 181818: "player", 121212: "main", 242424: "main-elevated", "1a1a1a": "highlight", "2a2a2a": "highlight-elevated",
  282828: "card", 333333: "tab-active", "7f7f7f": "misc", 535353: "button-disabled", a7a7a7: "subtext", b3b3b3: "subtext", "1db954": "button",
  "1ed760": "button-active", "2e77d0": "notification", e22134: "notification-error", "1f1f1f": "main-elevated", 212121: "player", "4687d6": "notification",
};
const spiceColors = (css) =>
  css.replace(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/gi, (m, h) => {
    h = h.toLowerCase();
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    if (h.length === 8) return h.startsWith("ffffff") ? `rgba(var(--spice-rgb-text),${+(parseInt(h.slice(6), 16) / 255).toFixed(4)})` : m;
    return SPICE[h] ? `var(--spice-${SPICE[h]})` : m;
  });

function loadXpui(dir, cssmapFile) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".css") && !SPICETIFY.test(f) && !OTHER_WINDOW.test(f))
    .sort((a, b) => (a === "xpui-snapshot.css" ? -1 : b === "xpui-snapshot.css" ? 1 : a.localeCompare(b)));
  // Namensliste: nur Einträge, die es in dieser Version gibt; lange zuerst, damit kein Name in einem anderen steckt
  let pairs = [], mapTotal = 0;
  const raw = new Map(files.map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));
  if (cssmapFile) {
    const map = JSON.parse(fs.readFileSync(cssmapFile, "utf8"));
    mapTotal = Object.keys(map).length;
    const all = [...raw.values()].join("\n");
    pairs = Object.entries(map).filter(([hash]) => all.includes(hash)).sort((a, b) => b[0].length - a[0].length);
  }
  const cache = new Map();
  const css = (f) => {
    if (!raw.has(f)) return null;
    if (!cache.has(f)) {
      let text = raw.get(f);
      for (const [hash, name] of pairs) if (text.includes(hash)) text = text.split(hash).join(name);
      if (cssmapFile) text = spiceColors(text);
      cache.set(f, text);
    }
    return cache.get(f);
  };
  const snapshot = files.includes("xpui-snapshot.css") ? css("xpui-snapshot.css") : files.map(css).join("\n");
  const encore = (snapshot.match(/\.(e-\d+)-button-primary__inner/) || [])[1] || "e-101040";
  // Skripte (ohne Spicetifys eigene): daraus liest der Prüfstand Namen, die in keiner Liste stehen
  let js = null;
  const scripts = () => {
    if (js === null) {
      js = "";
      for (const f of fs.readdirSync(dir)) if (f.endsWith(".js") && !/^spicetify-|^(theme|extensions)/.test(f)) js += fs.readFileSync(path.join(dir, f), "utf8") + "\n";
    }
    return js;
  };
  // Kasten der Suchvorschläge: seine Klassen sind Zufallsnamen ohne Eintrag in der Namensliste. Aus dem Aufruf im
  // Bündel gelesen (… className: x("Kasten", { offen: t }), id, role: "listbox" … className: "Liste"),
  // damit der Nachbau nach einem Update dieselben Regeln trifft wie der Client.
  const dropdown = () => {
    const m = /\("([\w-]{12,})",\{([\w-]{12,}):\w+\}\),id:\w+,role:"listbox"[^;]{0,200}?className:"([\w-]{12,})"/.exec(scripts());
    return m ? { box: m[1], open: m[2], list: m[3] } : null;
  };
  // gibt es diesen Namen in dieser Version? (Stylesheets mit ersetzten Namen, Skripte, Namen aus der Liste)
  let hay = null;
  const has = (token) => {
    if (hay === null) hay = files.map(css).join("\n") + "\n" + scripts() + "\n" + pairs.map((p) => p[1]).join(" ");
    return hay.includes(token);
  };
  const version = () => (/clientVersion:"([0-9.]+\.g[0-9a-f]+)"/.exec(scripts()) || [])[1] || "";
  return { dir, files, css, encore, dropdown, has, version, mapped: pairs.length, mapTotal };
}

module.exports = { loadXpui };
