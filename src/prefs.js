/* ---------------------------------------------------------------- Mirage in Spotifys Einstellungen (1.36.3) */
// Oben auf Spotifys Einstellungsseite (/preferences) zwei Reiter: „Spotify“ (die Seite wie immer) und „Mirage“ (dieselben
// Einstellungen wie im Fenster aus dem Profilmenü, settings.js mountSettings). Der Mirage-Reiter blendet Spotifys
// Abschnitte nur aus (nichts wird entfernt), Spotify baut die Seite beim Zurückkommen ohnehin neu. Gemerkt wird der
// zuletzt gewählte Reiter für diese Sitzung. Gefunden über Spicetifys festen Namen des Seitenkopfs
// (x-settings-headerContainer): sein Elternelement hält alle Abschnitte. Markiert per data-Attribut (React überschreibt
// className). Fehlt der Kopf (andere Spotify-Version), passiert nichts.
import { S } from "./core.js";
import { t } from "./i18n.js";
import { mountSettings } from "./settings.js";

const HEAD = ".x-settings-headerContainer";
const KEY = "mirage:prefsTab";
const findContainer = () => document.querySelector(HEAD)?.parentElement || null;
let tries = 0, timer = 0;

/* ---- Spotify-Reiter im selben Aufbau wie Mirage: Leiste links mit einem Knopf je Abschnitt ---- */
// Spotifys Abschnitte bleiben, wo sie sind (React verwaltet sie); die Leiste rollt nur zu ihnen. Die Beschriftung ist
// Spotifys eigene Überschrift (also schon übersetzt), das Symbol richtet sich nach den IDs der Bedienelemente darin.
const IC = [
  [/login-methods/, '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'],
  [/selectLanguage/, '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>'],
  [/explicitContent/, '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M14.5 8.5h-5v7h5M9.5 12H13"/>'],
  [/autoplay/, '<path d="M8 5.5v13l10.5-6.5z"/>'],
  [/streamingQuality/, '<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>'],
  [/local-files/, '<path d="M3.5 18.5v-13h6l2 2.5h9v10.5z"/>'],
  [/library\.|showLocalFiles/, '<path d="M5 4v16M10 4v16M14.5 5l5 14.5"/>'],
  [/videos-and-canvas/, '<rect x="3.5" y="5.5" width="12" height="13" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>'],
  [/privateSession|shareListening/, '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'],
  [/crossfade|gapless/, '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/>'],
  [/shuffle/, '<path d="M3.5 17.5h3c5 0 5-11 10-11h4M3.5 6.5h3c1.800 0 2.900 1.400 3.800 3.100M13.700 14.400c.9 1.700 2 3.100 3.800 3.100h3M18 4l2.5 2.5L18 9M18 15l2.5 2.5L18 20"/>'],
  [/autostart/, '<path d="M12 4v8M7 6.5a7.5 7.5 0 1 0 10 0"/>'],
  [/settings\.cache|offline-storage/, '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.400 2.800 7.5 2.800s7.5-1.300 7.5-2.800V6M4.5 12c0 1.5 3.400 2.800 7.5 2.800s7.5-1.300 7.5-2.8"/>'],
  [/proxy/, '<rect x="4" y="4" width="16" height="6.5" rx="2"/><rect x="4" y="13.5" width="16" height="6.5" rx="2"/><path d="M8 7.200v.1M8 16.700v.1"/>'],
  [/HardwareAcceleration/, '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.5 10H21M17.5 14H21"/>'],
  [/settings\.npv|trackNotifications/, '<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6"/>'],
];
// ohne eigene ID: die Zoomstufe erkennt man am Aufbau; alles Unbekannte bekommt einen schlichten Punkt
const IC_ZOOM = '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M8 10.5h5M10.5 8v5"/>';
const IC_ELSE = '<circle cx="12" cy="12" r="3"/>';
function sectionIcon(sec) {
  let d = sec.querySelector(".x-settings-zoomContainer") ? IC_ZOOM : IC_ELSE;
  const ids = [...sec.querySelectorAll("[id]")].map((e) => e.id).join(" ");
  const hit = IC.find(([re]) => re.test(ids));
  if (hit) d = hit[1];
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
}
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let stopNav = null;
function sideNav(container) {
  stopNav?.();
  const nav = document.createElement("nav");
  nav.className = "m-prefs-nav";
  nav.setAttribute("aria-label", "Spotify");
  const list = document.createElement("div");
  list.className = "m-prefs-nav-list";
  nav.append(list);
  container.querySelector(":scope > .m-prefs-tabs").after(nav);
  let sig = "", due = 0;
  const btns = new Map(), seen = new Set();
  // zuletzt angeklickt; gilt, bis der Nutzer selbst rollt
  let picked = null;
  container.addEventListener("wheel", () => (picked = null), { passive: true });
  const mark = () => {
    const on = (picked && btns.has(picked) && picked) || [...btns.keys()].find((s) => seen.has(s));
    if (on) for (const [s, b] of btns) b.classList.toggle("is-active", s === on);
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
    mark();
  }, { rootMargin: "-15% 0px -60% 0px" });
  const build = () => {
    due = 0;
    if (!container.isConnected) return stopNav?.();
    if (container.dataset.mPrefs !== "spotify") return;
    // Spotifys Suche blendet Abschnitte ohne Treffer aus: dann fehlt auch ihr Knopf
    const secs = [...container.querySelectorAll(":scope > .x-settings-section")].filter((s) => s.querySelector("h2") && s.getClientRects().length);
    const now = secs.map((s) => s.querySelector("h2").textContent).join("\n");
    if (now === sig && secs.every((s) => btns.has(s))) return;
    sig = now;
    io.disconnect();
    seen.clear();
    btns.clear();
    list.replaceChildren(...secs.map((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "m-prefs-nav-btn" + (i ? "" : " is-active");
      b.innerHTML = sectionIcon(s) + "<span></span>";
      b.lastChild.textContent = s.querySelector("h2").textContent;
      b.onclick = () => {
        // die letzten Abschnitte erreichen den oberen Rand nie: hier zählt der Klick, nicht die Lage
        picked = s;
        mark();
        s.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
      };
      btns.set(s, b);
      io.observe(s);
      return b;
    }));
  };
  const soon = () => {
    if (!due) due = setTimeout(build, 120);
  };
  const mo = new MutationObserver(soon);
  mo.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-m-prefs"] });
  stopNav = () => {
    clearTimeout(due);
    mo.disconnect();
    io.disconnect();
    stopNav = null;
  };
  soon();
}

function tabBar(container) {
  const bar = document.createElement("div");
  bar.className = "m-prefs-tabs";
  bar.setAttribute("role", "tablist");
  const mk = (id, label, hint) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "m-prefs-tab";
    b.dataset.tab = id;
    b.setAttribute("role", "tab");
    b.textContent = label;
    if (hint) b.title = hint;
    b.onclick = () => pick(container, id);
    return b;
  };
  bar.append(mk("spotify", "Spotify"), mk("mirage", t("prefsMirage"), t("prefsMirageHint")));
  return bar;
}
function pick(container, id) {
  try {
    sessionStorage.setItem(KEY, id);
  } catch {}
  const mirage = id === "mirage";
  container.dataset.mPrefs = id;
  for (const b of container.querySelectorAll(":scope > .m-prefs-tabs .m-prefs-tab")) b.setAttribute("aria-selected", String(b.dataset.tab === id));
  let host = container.querySelector(":scope > .m-prefs-host");
  if (mirage && !host) {
    host = document.createElement("section");
    host.className = "m-prefs-host";
    container.querySelector(":scope > .m-prefs-tabs").after(host);
  }
  // die Einstellungen erst beim ersten Öffnen des Reiters bauen (Spotifys Seite soll nicht warten)
  if (mirage && !host.firstChild) mountSettings(host);
}
function enhance() {
  timer = 0;
  if ((S.Platform?.History?.location?.pathname || "") !== "/preferences") return;
  const container = findContainer();
  // Spotify baut die Seite nach dem Seitenwechsel erst auf: kurz nachsehen, dann aufgeben
  if (!container) {
    if (tries++ < 30) timer = setTimeout(enhance, 150);
    return;
  }
  if (container.querySelector(":scope > .m-prefs-tabs")) return;
  // gleich unter Spotifys Seitenkopf („Einstellungen“)
  container.querySelector(":scope > " + HEAD).after(tabBar(container));
  sideNav(container);
  let last = "spotify";
  try {
    last = sessionStorage.getItem(KEY) || "spotify";
  } catch {}
  pick(container, last === "mirage" ? "mirage" : "spotify");
}
function start() {
  const go = () => {
    tries = 0;
    clearTimeout(timer);
    timer = setTimeout(enhance, 0);
  };
  try {
    S.Platform.History.listen(go);
  } catch {}
  go();
}
export { start };
