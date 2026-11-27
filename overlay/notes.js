/* ------------------------------------------------------------------ Hinweise: Benachrichtigung oder in der App */
// Update- und Theme-Hinweise gehen als Benachrichtigung des Systems hinaus. Wo das nicht geht, darf der Hinweis
// nicht einfach verschwinden: er landet dann in der App selbst (Eintrag und Punkt am Tray-Symbol, Statuszeile im
// Einstellungsfenster). Das betrifft
//   – Systeme ohne Benachrichtigungen (Notification.isSupported() ist false),
//   – eine Benachrichtigung, die ihr „failed“ meldet,
//   – MAC ohne Signatur: seit Electron 42 braucht macOS dafür eine signierte App; der Mac-Build ist unsigniert
//     (identity: null), und show() scheitert dort still.
// Eigene Datei ohne Electron-Abhängigkeit, damit sich das mit einer nachgebauten Notification testen lässt.

// Ausgabe von „codesign -dv --verbose=2 <App>“ → mit Entwickler-Zertifikat signiert? Unsigniert meldet codesign
// einen Fehler (leere Ausgabe), ad hoc signiert steht „Signature=adhoc“ und „TeamIdentifier=not set“ darin.
function signedFrom(text) {
  const s = String(text || "");
  const team = /^TeamIdentifier=(.*)$/m.exec(s)?.[1]?.trim() || "";
  return !!team && team !== "not set" && !/^Signature=adhoc$/m.test(s);
}

// Kommt eine Benachrichtigung des Systems hier sicher an? signed: true | false | null (noch nicht bekannt) –
// auf dem Mac zählt nur ein sicheres „ja“.
function canNotify({ supported, platform, signed }) {
  if (!supported) return false;
  return platform !== "darwin" || signed === true;
}

// Notification: Electrons Klasse · signed(): siehe canNotify · icon(): Bild für die Benachrichtigung
// onChange(): die Liste der Hinweise in der App hat sich geändert (Tray und Einstellungsfenster neu zeichnen)
function createNotes({ Notification, platform = process.platform, signed = () => null, icon = () => undefined, onChange = () => {} }) {
  // je Art (kind) höchstens ein Hinweis, der neueste zuerst: { kind, title, body, line, label, action }
  let list = [];
  // line: der Satz, wie er in der App steht. Mit Knopf genügt die Überschrift („Klicken zum …“ sagt der Knopf),
  // sonst gehört der zweite Satz dazu.
  const build = ({ kind, title, body = "", line = "", label = "", action = null }) => ({
    kind: String(kind), title: String(title), body: String(body), label: String(label), action,
    line: String(line || (action || !body ? title : `${title} – ${body}`)),
  });
  const supported = () => {
    try {
      return !!Notification?.isSupported();
    } catch {
      return false;
    }
  };
  function put(raw) {
    const note = build(raw);
    list = [note, ...list.filter((n) => n.kind !== note.kind)].slice(0, 5);
    onChange();
  }
  function drop(kind) {
    if (!list.some((n) => n.kind === kind)) return;
    list = list.filter((n) => n.kind !== kind);
    onChange();
  }
  // Hinweis zeigen. action: was ein Klick auslöst (auch der Knopf in der App), label: Text dieses Knopfs.
  // Zurück: "native" (Benachrichtigung ist unterwegs) oder "app" (steht in der App).
  function show(raw) {
    const note = build(raw), { kind, action } = note;
    const sure = canNotify({ supported: supported(), platform, signed: signed() });
    // MAC ohne Signatur: gleich in die App – und es trotzdem versuchen, falls macOS sie doch zeigt
    if (!sure) put(note);
    if (!supported()) return "app";
    try {
      const n = new Notification({ title: note.title, body: note.body, icon: icon() });
      if (action) n.on("click", () => run(kind, action));
      // kommt nicht an (z. B. vom System abgelehnt): dann eben in der App
      n.on("failed", () => put(note));
      n.show();
    } catch {
      put(note);
      return "app";
    }
    return sure ? "native" : "app";
  }
  // Knopf oder Klick: Hinweis ist damit erledigt
  function run(kind, action = list.find((n) => n.kind === kind)?.action) {
    drop(kind);
    try {
      return action?.();
    } catch {}
  }
  // für Fenster: ohne die Funktion dahinter
  const view = () => list.map((n) => ({ kind: n.kind, line: n.line, label: n.action ? n.label : "" }));
  return { show, put, drop, run, view, all: () => list, count: () => list.length };
}

module.exports = { createNotes, canNotify, signedFrom };
