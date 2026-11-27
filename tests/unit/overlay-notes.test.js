// node tests/unit/overlay-notes.test.js
// Hinweise der Overlay-App (overlay/notes.js): Benachrichtigung des Systems, wo sie ankommt – sonst in der App
// (Tray, Statuszeile). Geprüft mit einer nachgebauten Notification; dazu die Erkennung der Mac-Signatur.
const assert = require("assert");
const { createNotes, canNotify, signedFrom } = require("../../overlay/notes.js");

/* ---- signiert? Ausgabe von „codesign -dv --verbose=2“ */
assert.strictEqual(signedFrom("Executable=/Applications/Mirage Overlay.app/Contents/MacOS/Mirage Overlay\nIdentifier=com.passimoritz.mirage-overlay\nAuthority=Developer ID Application: Someone (ABCDE12345)\nTeamIdentifier=ABCDE12345\n"), true);
assert.strictEqual(signedFrom("Executable=/x\nCodeDirectory v=20400 size=500 flags=0x20002(adhoc,linker-signed) hashes=9+0\nSignature=adhoc\nTeamIdentifier=not set\n"), false);
assert.strictEqual(signedFrom("/Applications/Mirage Overlay.app: code object is not signed at all\n"), false);
assert.strictEqual(signedFrom(""), false);
assert.strictEqual(signedFrom(undefined), false);

/* ---- wo kommt eine Benachrichtigung sicher an? */
assert.strictEqual(canNotify({ supported: true, platform: "win32", signed: true }), true);
assert.strictEqual(canNotify({ supported: true, platform: "linux", signed: null }), true);
assert.strictEqual(canNotify({ supported: false, platform: "win32", signed: true }), false);
assert.strictEqual(canNotify({ supported: true, platform: "darwin", signed: true }), true);
assert.strictEqual(canNotify({ supported: true, platform: "darwin", signed: false }), false);
// MAC, Antwort von codesign steht noch aus: lieber in der App zeigen
assert.strictEqual(canNotify({ supported: true, platform: "darwin", signed: null }), false);

/* ---- nachgebaute Notification */
function fakeNotification({ supported = true, throws = false } = {}) {
  const shown = [];
  class N {
    constructor(o) {
      if (throws) throw new Error("no notifications");
      this.o = o;
      this.h = {};
    }
    on(ev, fn) { this.h[ev] = fn; }
    show() { shown.push(this); }
    static isSupported() { return supported; }
  }
  return { N, shown };
}
const make = (opts, env = {}) => {
  const f = fakeNotification(opts);
  let changes = 0;
  const notes = createNotes({ Notification: f.N, platform: "win32", signed: () => true, onChange: () => changes++, ...env });
  return { notes, shown: f.shown, changes: () => changes };
};

// 1) Benachrichtigungen gehen: nichts in der App, Klick führt die Aktion aus
{
  const { notes, shown, changes } = make();
  let ran = 0;
  assert.strictEqual(notes.show({ kind: "update", title: "Version 2 is available", body: "Click to install it.", label: "Install", action: () => ran++ }), "native");
  assert.strictEqual(shown.length, 1);
  assert.strictEqual(shown[0].o.title, "Version 2 is available");
  assert.strictEqual(shown[0].o.body, "Click to install it.");
  assert.strictEqual(notes.count(), 0);
  assert.strictEqual(changes(), 0);
  shown[0].h.click();
  assert.strictEqual(ran, 1);
  // 2) … bis sie „failed“ meldet: dann steht derselbe Text in der App
  shown[0].h.failed({}, "denied");
  assert.strictEqual(notes.count(), 1);
  assert.deepStrictEqual(notes.view(), [{ kind: "update", line: "Version 2 is available", label: "Install" }]);
  assert.strictEqual(changes(), 1);
  // Knopf in der App: Aktion läuft, Hinweis ist weg
  notes.run("update");
  assert.strictEqual(ran, 2);
  assert.strictEqual(notes.count(), 0);
}

// 3) keine Benachrichtigungen auf diesem System / Notification wirft: in der App
for (const opts of [{ supported: false }, { throws: true }]) {
  const { notes, shown } = make(opts);
  assert.strictEqual(notes.show({ kind: "themeResult", title: "The theme could not be applied", body: "Open a terminal and run: spicetify restore backup apply" }), "app");
  assert.strictEqual(shown.length, 0);
  // ohne Knopf gehört der zweite Satz zum Text; kein Knopf-Text
  assert.deepStrictEqual(notes.view(), [{ kind: "themeResult", line: "The theme could not be applied – Open a terminal and run: spicetify restore backup apply", label: "" }]);
}

// 4) MAC ohne Signatur (oder noch unbekannt): in der App – und trotzdem der Versuch beim System
for (const signed of [false, null]) {
  const { notes, shown } = make({}, { platform: "darwin", signed: () => signed });
  assert.strictEqual(notes.show({ kind: "update", title: "Version 2 is available", body: "Click to install it.", label: "Open download page", action: () => {} }), "app");
  assert.strictEqual(notes.count(), 1);
  assert.strictEqual(shown.length, 1);
}
// MAC mit Signatur: wie überall
{
  const { notes, shown } = make({}, { platform: "darwin", signed: () => true });
  assert.strictEqual(notes.show({ kind: "update", title: "x" }), "native");
  assert.strictEqual(notes.count(), 0);
  assert.strictEqual(shown.length, 1);
}

// 5) je Art ein Hinweis, der neueste zuerst; eigener Text (line); drop meldet nur echte Änderungen
{
  const { notes, changes } = make({ supported: false });
  notes.show({ kind: "update", title: "Version 2 is available", action: () => {}, label: "Install" });
  notes.show({ kind: "port", title: "Mirage Overlay", body: "Another copy holds the port.", line: "Another copy holds the port." });
  notes.show({ kind: "update", title: "Version 3 is available", action: () => {}, label: "Install" });
  assert.deepStrictEqual(notes.view().map((n) => n.line), ["Version 3 is available", "Another copy holds the port."]);
  const c = changes();
  notes.drop("nothing");
  assert.strictEqual(changes(), c);
  notes.drop("port");
  assert.strictEqual(changes(), c + 1);
  assert.deepStrictEqual(notes.all().map((n) => n.kind), ["update"]);
  // eine Aktion, die wirft, reißt nichts mit
  notes.put({ kind: "x", title: "x", action: () => { throw new Error("boom"); } });
  assert.doesNotThrow(() => notes.run("x"));
  assert.strictEqual(notes.all().some((n) => n.kind === "x"), false);
}
console.log("overlay-notes: ok");
