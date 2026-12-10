/* ---------------------------------------------------------------- Symbole im Profilmenü (1.36.3) */
// Spicetifys Einträge im Profilmenü (Experimental features, Mirage-Einstellungen, Als Bild teilen) haben ein Symbol,
// Spotifys eigene (Konto, Profil, Zuletzt, Support, Private Session, Einstellungen, Abmelden) nur einen leeren Platz
// dafür. Mirage füllt den Platz: theme.js setzt beim Öffnen des Menüs ein data-Attribut je Eintrag (data-m-ic), das
// Symbol selbst zeichnet user.css in den vorhandenen leeren Platzhalter – kein fremdes Element in Spotifys React-Baum.
// Erkannt wird ohne Text (der ist übersetzt): an der Adresse, an der Rolle (Private Session ist ein Ankreuz-Eintrag)
// und an der Lage (Abmelden steht direkt unter Einstellungen, Konto ist der erste Eintrag mit Pfeil nach außen).

// Menüeintrag ohne eigenes Symbol: der erste Platzhalter ist leer
const bare = (row) => {
  const first = row.firstElementChild;
  return !!first && !first.firstElementChild && !first.textContent.trim();
};
function kindOf(row, rows, i) {
  const href = row.getAttribute("href") || "";
  if (href.startsWith("/user/")) return "profile";
  if (href === "/recents") return "recents";
  if (href === "/preferences") return "settings";
  if (/support\./.test(href)) return "support";
  if (row.getAttribute("role") === "menuitemcheckbox") return "private";
  if (rows[i - 1]?.getAttribute("href") === "/preferences") return "logout";
  // Einträge mit Pfeil nach außen (Spotifys Webseite): der erste ist das Konto, die übrigen Abo-Angebote
  if (row.querySelector("svg")) return rows.slice(0, i).some((r) => r.dataset.mIc === "account") ? "upgrade" : "account";
  return "";
}
function decorate(menu) {
  // nur das Profilmenü: es enthält den Eintrag „Einstellungen“
  if (!menu.querySelector('[role="menuitem"][href="/preferences"]')) return;
  const rows = [...menu.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')].filter((r) => r.dataset.rowSize !== "large");
  rows.forEach((row, i) => {
    if (row.dataset.mIc || !bare(row)) return;
    const k = kindOf(row, rows, i);
    if (k) row.dataset.mIc = k;
  });
}
function start() {
  // Spotify hängt Menüs (tippy) als neues Kind an <body>: nur das beobachten, nicht den ganzen Baum
  new MutationObserver((list) => {
    for (const m of list) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        // der Inhalt kommt manchmal ein Bild später
        requestAnimationFrame(() => {
          const menu = n.querySelector?.('[role="menu"]');
          if (menu) decorate(menu);
        });
      }
    }
  }).observe(document.body, { childList: true });
  // Spotify kann den Menü-Kasten wiederverwenden (dann kommt kein neues Kind): nach einem Klick aufs Profil nachsehen
  const PROFILE = '[data-testid="user-widget-link"], .main-userWidget-box, .main-topBar-avatarButton';
  document.addEventListener("click", (e) => {
    if (!e.target?.closest?.(PROFILE)) return;
    for (const ms of [60, 250]) setTimeout(() => document.querySelectorAll('#context-menu [role="menu"]').forEach(decorate), ms);
  }, true);
}

export { start, decorate, kindOf };
