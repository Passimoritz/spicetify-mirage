/* ---------------------------------------------------------------- 1.35 Lichtsprache je Genre (Party) */
// Sechs Genres bekommen eine eigene Handschrift im Licht – über dem Bühnenbild (venue.js), unter Kranz und Liedtext.
// Alles ist Licht, Dunst und Korn in den Farben der Bühne; bewegt werden nur Deckkraft und transform:
//   phonk     dunkelroter Dunst, kurze rote Lichtstöße auf den Offbeat-Achteln (Cowbell), leichtes VHS-Korn mit Zeilen
//   techno    harte, kurze weiße Treffer nur auf der Kick (Blitz-Budget), dazwischen lange dunkle Lücken; im Aufbau
//             ziehen sich die Köpfe zur Mitte (conv) und ein Tunnel aus Dunkel schließt sich. Ohne Blitze: nur ein
//             kurzes Heben der Helligkeit statt des Treffers
//   afro      (Amapiano, Afrobeats) die Log-Drum rollt als warme Lichtwelle quer durch den Dunst (tiefe Töne → Welle)
//   hyperpop  beim Drop ein sehr kurzer RGB-Versatz (≤ 220 ms, 3 px) an Kranz, Strahlen und Liedtext
//   kpop      die Handylichter der Menge werden ein Lichtermeer in den Farben des Songs (Farbe wechselt mit dem Teil)
//   lofi      warmes Licht einer Stehlampe, feines Filmkorn, alles halb so schnell, keine Stroboskope und Laser
// Aus bei „Ruhig“, „Leicht“/Sparmodus, ohne Bühneneffekte (partyFx) und bei Gesprochenem; Stöße und Treffer nur mit
// Blitzen (partyFlash, nicht „Keine Blitze“) und über das eine Blitz-Budget (party.takeFlash). Pro Bild keine neuen
// Objekte und kein Messen: Zahlen werden gerundet und nur bei Änderung geschrieben. immersive.js ruft frame() einmal
// je Party-Bild (partyExtras) und off(), wenn Party endet. Getestet: tests/unit/genrelight.test.js.
import { baseOf } from "./styles.js";

// Genre-Schlüssel (genres.js) → Lichtsprache; Verwandte (styles.js KIN) erben über baseOf
const LANG = {
  phonk: "phonk", driftphonk: "phonk",
  techno: "techno", minimal: "techno", detroittechno: "techno", dubtechno: "techno", melodictechno: "techno", hardtechno: "techno", ebm: "techno", deeptech: "techno",
  amapiano: "afro", gqom: "afro", afro: "afro", afrobeat: "afro", afrohouse: "afro", bongo: "afro",
  hyperpop: "hyperpop", kpop: "kpop", lofi: "lofi",
};
export const LANGS = ["phonk", "techno", "afro", "hyperpop", "kpop", "lofi"];
export function langFor(key) {
  let k = String(key || "");
  for (let n = 0; n < 6 && k; n++) {
    if (LANG[k]) return LANG[k];
    const b = baseOf(k);
    if (!b || b === k) break;
    k = b;
  }
  return "";
}
// Farbe des Lichtermeers: die Farbe des Teils aus den Lichtfarben, kräftig und hell (Handy-Display)
export function seaColor(pal, scene) {
  const c = pal?.[((scene % 3) + 3) % 3] || [170, 200, 255];
  const m = Math.max(c[0], c[1], c[2], 1), k = 235 / m;
  return [Math.round(Math.min(255, c[0] * k)), Math.round(Math.min(255, c[1] * k)), Math.round(Math.min(255, c[2] * k))];
}

const q2 = (v) => Math.round(v * 50) / 50;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// host(): das Immersiv-Element; takeFlash(): Freigabe aus dem Blitz-Budget (party.takeFlash)
export function createGenreLight({ host, takeFlash }) {
  let box = null, haze = null, stab = null, wave = null, hit = null, grain = null;
  let lang = "", shown = false, force = "", forceDrop = false, forceBuild = 0, holdUntil = 0;
  // Zustände (nur Zahlen)
  let stabV = 0, hitV = 0, liftV = 0, lastPhase = 0, rgbUntil = 0, rgbOn = false, waveDur = 0;
  let spinOwn = 0, spinLast = NaN, mtOwn = 0, mtLast = NaN, seaScene = -1, sea = null;
  const op = { haze: -1, stab: -1, wave: -1, hit: -1, grain: -1 };
  try {
    if (localStorage.getItem("mirage:debug") === "1") {
      // Fehlersuche und e2e: Lichtsprache erzwingen, Drop oder Aufbau auslösen – __mirageGenreLight("phonk", "drop")
      window.__mirageGenreLight = (k, ev) => {
        force = k || "";
        if (ev === "drop") forceDrop = true;
        if (ev === "build") forceBuild = performance.now() + 4000;
        // (Standbild: Stoß, Treffer und Versatz 2,5 s auf ihrer Spitze halten)
        if (ev === "hold") holdUntil = performance.now() + 2500;
        return { lang, shown };
      };
    }
  } catch {}

  function build() {
    const el = host();
    if (!el) return false;
    if (box?.isConnected) return true;
    box = document.createElement("div");
    box.className = "m-im-glx";
    box.setAttribute("aria-hidden", "true");
    [haze, stab, wave, hit, grain] = ["haze", "stab", "wave", "hit", "grain"].map((n) => {
      const i = document.createElement("i");
      i.className = "m-glx-" + n;
      box.append(i);
      return i;
    });
    const v = el.querySelector(".m-im-venue");
    if (v) v.after(box);
    else el.prepend(box);
    for (const k in op) op[k] = -1;
    return true;
  }
  function set(el, k, v) {
    const x = q2(v);
    if (x === op[k]) return;
    op[k] = x;
    el.style.opacity = x;
  }
  // Filmkorn: einmal ein kleines Rauschbild (96 × 96), danach nur noch verschoben (CSS)
  let grainUrl = "";
  function grainTex() {
    if (grainUrl) return grainUrl;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      const g = c.getContext("2d"), img = g.createImageData(96, 96);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      grainUrl = `url(${c.toDataURL("image/png")})`;
    } catch {
      grainUrl = "none";
    }
    return grainUrl;
  }
  function hide() {
    if (!shown) return;
    shown = false;
    box?.classList.remove("is-on");
    if (rgbOn) host()?.classList.remove("is-glx-rgb");
    rgbOn = false;
    stabV = hitV = liftV = 0;
    spinLast = mtLast = NaN;
  }
  function setLang(l) {
    if (l === lang && shown) return;
    lang = l;
    box.dataset.lang = l;
    if (l === "phonk" || l === "lofi") box.style.setProperty("--glg", grainTex());
    shown = true;
    box.classList.add("is-on");
    seaScene = -1;
  }

  // px: Lichtzustand aus party.step (wird hier für Bühne und Kranz angepasst), pal: Lichtfarben des letzten Bilds,
  // o: { on (Bühneneffekte erlaubt), flash (Blitze erlaubt), now (ms) }
  function frame(px, pal, dt, o) {
    const want = force || langFor(px?.key);
    if (!want || !o.on || !px.fx) return hide();
    if (!build()) return;
    setLang(want);
    const now = o.now;
    const e = px.energy || 0, dark = px.blackout ? 0 : 1;
    let hz = 0, gr = 0, wv = 0;
    // --- Phonk: dunkelroter Dunst, Stöße auf dem Offbeat (die Cowbell liegt fast immer dort), VHS-Korn
    if (lang === "phonk") {
      hz = (0.3 + 0.35 * e) * dark;
      gr = 0.09;
      const ph = px.phase || 0;
      stabV *= Math.exp(-dt * 13);
      if (lastPhase < 0.5 && ph >= 0.5 && e > 0.42 && dark && !(px.low > 0.5)) stabV = o.flash && takeFlash() ? 0.62 : o.flash ? 0.26 : 0.08;
      lastPhase = ph;
    }
    // --- Techno: Treffer nur auf der Kick, lange dunkle Lücken; im Aufbau ein Tunnel
    else if (lang === "techno") {
      const build = Math.max(px.build || 0, now < forceBuild ? 1 : 0);
      hz = (0.22 + 0.5 * build) * dark;
      hitV *= Math.exp(-dt * 24);
      liftV *= Math.exp(-dt * 9);
      if (px.kickHit && e > 0.5 && dark) {
        if (o.flash && takeFlash()) hitV = 0.42;
        else liftV = 0.16;
      }
      // die Köpfe ziehen sich im Aufbau zur Mitte (show.js liest conv)
      px.conv = Math.max(px.conv || 0, build * 0.9);
      px.beamVis = (px.beamVis || 0) * (1 - 0.35 * (1 - (px.kickEnv || 0)));
    }
    // --- Amapiano/Afrobeats: die tiefen Töne rollen als warme Welle durch den Raum
    else if (lang === "afro") {
      wv = clamp(0.16 + 0.7 * (px.bass || 0) + 0.35 * (px.bassPulse || 0), 0, 0.85) * dark;
      // eine Welle je zwei Takte (Dauer nur bei neuem Tempo setzen)
      const d = Math.round((8 * 60) / (px.tempo || 112) * 10) / 10;
      if (d !== waveDur && d > 1 && d < 12) {
        waveDur = d;
        wave.style.animationDuration = d + "s";
      }
    }
    // --- Hyperpop: kurzer RGB-Versatz beim Drop
    else if (lang === "hyperpop") {
      if ((px.dropHit || forceDrop) && o.flash) rgbUntil = now + 220;
      forceDrop = false;
    }
    // --- K-Pop: Lichtermeer der Handys in den Farben des Songs (venue.js liest sea/seaCol)
    else if (lang === "kpop") {
      const peak = now < forceBuild, k = peak ? "chorus" : px.kind || "", ee = peak ? 0.9 : e;
      px.sea = dark * clamp((ee - 0.35) * 3, 0, 1) * (k === "chorus" || k === "drop" || ee > 0.62 ? 1 : 0.4);
      if (px.scene !== seaScene || !sea) {
        seaScene = px.scene;
        sea = seaColor(pal, px.scene || 0);
      }
      px.seaCol = sea;
    }
    // --- Lo-Fi: Stehlampe, Filmkorn, alles halb so schnell, keine Stroboskope und Laser
    else if (lang === "lofi") {
      hz = 0.55;
      gr = 0.07;
      const s = px.spin || 0, m = px.mt || 0;
      if (!(Math.abs(s - spinLast) < 1)) spinOwn = s;
      else spinOwn += (s - spinLast) * 0.5;
      if (!(m >= mtLast && m - mtLast < 1)) mtOwn = m;
      else mtOwn += (m - mtLast) * 0.5;
      spinLast = s;
      mtLast = m;
      px.spin = spinOwn;
      px.mt = mtOwn;
      px.level = Math.min(px.level || 3, 3);
      px.flash = 0;
      px.flashGo = false;
      px.lasers = 0;
      px.shake = px.kick = 0;
      px.beamVis = (px.beamVis || 0) * 0.7;
    }
    if (now < holdUntil) {
      if (lang === "phonk") stabV = 0.62;
      if (lang === "techno") hitV = 0.42;
      if (lang === "hyperpop") rgbUntil = holdUntil;
    }
    if (lang !== "phonk") stabV = 0;
    if (lang !== "techno") hitV = liftV = 0;
    set(haze, "haze", hz);
    set(stab, "stab", stabV);
    set(wave, "wave", wv);
    set(hit, "hit", Math.max(hitV, liftV));
    set(grain, "grain", gr);
    const rgb = lang === "hyperpop" && now < rgbUntil;
    if (rgb !== rgbOn) {
      rgbOn = rgb;
      host()?.classList.toggle("is-glx-rgb", rgb);
    }
  }
  return {
    frame,
    off: hide,
    get lang() {
      return shown ? lang : "";
    },
  };
}
