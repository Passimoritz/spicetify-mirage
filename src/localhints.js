import { best, GENRES } from "./genres.js";

/* ---------------------------------------------------------------- Lokale Dateien: Hinweise aus Namen und Ordnern */
// Rein und ohne Abhängigkeiten zum Fenster (Unit-Tests). Findet sich eine lokale Datei nirgends online, hatte Mirage
// bisher weder Genre noch Tempo: Party lief als „Pop“ mit „120? BPM“. Dabei verraten Sammlungen oft beides selbst:
//   - Ordner: „Musik\Techno\…“, „D:\DJ\Deep House\2024\…“, „Music/Hip-Hop/…“
//   - Dateiname und Titel: „Artist - Track (Extended Mix) 8A 128.mp3“, „… [128 BPM]“, „… [Drum & Bass]“
// Ein Hinweis zählt nur, wenn er eindeutig ist: ein Ordnername muss als Ganzes ein Genre sein (nicht nur ein Wort
// darin: „Party Hits“ ist kein Genre, „Hardstyle Classics“ schon), Tempoangaben brauchen „BPM“ oder die DJ-Schreibweise
// mit Tonart (Camelot „8A“, „Am“) daneben – eine nackte Zahl im Namen ist meist eine Spurnummer oder ein Jahr.

// Ordner, die nie ein Genre meinen (auch wenn ein Wort darin nach Genre klingt)
const GENERIC = /^(?:[a-z]:|music|musik|musique|musica|música|muziek|muzyka|audio|media|medien|mp3s?|flac|wav|aac|m4a|ogg|downloads?|desktop|documents|dokumente|eigene dateien|my music|meine musik|users?|benutzer|home|onedrive|dropbox|google drive|icloud drive|itunes|itunes media|apple music|spotify|library|bibliothek|sammlung|collection|playlists?|songs?|tracks?|neu|new|old|alt|misc|diverse|various|various artists|va|compilations?|samplers?|singles?|albums?|alben|unsorted|unsortiert|sonstiges|other|others|favoriten|favorites|favourites|best of|hits|charts|party|partys|parties|party hits|feiern|workout|gym|sport|running|summer|sommer|winter|road ?trip|auto|car|top ?\d*|\d{2,4}s?|cd ?\d+|disc ?\d+|vol(?:ume)?\.? ?\d+)$/;
// Wörter, die ein Genre im Ordnernamen umgeben dürfen, ohne dass er aufhört, ein Genre zu sein
const FILLER = /\b(?:classics?|klassiker|collection|sammlung|mix(?:es)?|set|sets|hits|best|of|the|essentials?|selection|favorites?|favourites?|favoriten|new|neu|old|alt|vibes?|playlist|music|musik|tracks?|songs?|\d{2,4}s?|und|and)\b|[&_-]/g;

const norm = (s) => String(s || "").toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
// ein Text (Ordnername, Klammerinhalt) → Spielart, wenn er als Ganzes ein Genre ist; sonst ""
function genreOfName(raw) {
  const s = norm(raw);
  if (!s || s.length > 40 || GENERIC.test(s)) return "";
  // Füllwörter ab: übrig bleiben muss etwas, das die Genre-Tabelle oder eine Regel GANZ abdeckt
  const core = s.replace(FILLER, " ").replace(/\s+/g, " ").trim();
  for (const c of [s, core]) {
    if (!c || c.length < 2 || GENERIC.test(c)) continue;
    // genaue Regel oder Tabelle, sonst die groben Familien-Muster („hip hop“ → bass)
    const hit = best(c) || GENRES.find(([, re]) => re.test(c));
    if (!hit) continue;
    // Tabellen-Treffer (genauer Name) zählen immer; Regeln nur, wenn ihr Treffer fast den ganzen Text abdeckt
    if (!hit[1]) return hit[0];
    const m = hit[1].exec(c);
    if (m && m[0].replace(/[\s&-]/g, "").length >= c.replace(/[\s&-]/g, "").length * 0.6) return hit[0];
  }
  return "";
}

// Pfad → Ordnernamen von innen nach außen (Dateiname und Laufwerk ab)
function foldersOf(path) {
  const parts = String(path || "").split(/[\\/]+/).filter(Boolean);
  parts.pop();
  return parts.filter((p) => !/^[a-z]:$/i.test(p)).reverse();
}

// Tempo aus einem Namen: „128 BPM“, „BPM: 128“, „128bpm“; DJ-Schreibweise mit Tonart: „8A 128“, „128 - 8A“, „Am 128“
const CAMELOT = "(?:1[0-2]|[1-9])[ABab]";
const KEYNAME = "[A-G](?:#|b|♯|♭)?m?";
const BPM_RES = [
  /(?:^|[^\d.,])(\d{2,3}(?:[.,]\d{1,2})?)\s*bpm\b/i,
  /\bbpm\s*[:=\-–]?\s*(\d{2,3}(?:[.,]\d{1,2})?)(?!\d)/i,
  new RegExp(`(?:^|[\\s\\[(_-])${CAMELOT}[\\s_\\-–]+(\\d{2,3})(?=[\\s\\])_.\\-–]|$)`),
  new RegExp(`(?:^|[\\s\\[(_-])(\\d{2,3})[\\s_\\-–]+${CAMELOT}(?=[\\s\\])_.\\-–]|$)`),
  new RegExp(`(?:^|[\\s\\[(_-])${KEYNAME}[\\s_\\-–]+(\\d{2,3})(?=[\\s\\])_.\\-–]|$)`),
];
function bpmOfText(raw) {
  const s = String(raw || "");
  for (let i = 0; i < BPM_RES.length; i++) {
    const m = BPM_RES[i].exec(s);
    if (!m) continue;
    const v = Number(m[1].replace(",", "."));
    // DJ-Schreibweise ohne „BPM“ nur im üblichen Tanztempo (eine „1A 300“ wäre etwas anderes)
    if (v >= 60 && v <= 200 && (i < 2 || (v >= 70 && v <= 180))) return Math.round(v * 10) / 10;
  }
  return 0;
}

// Klammern im Titel oder Dateinamen: „(Deep House Mix)“, „[Techno]“, „{Drum & Bass}“
function tagsOf(raw) {
  return [...String(raw || "").matchAll(/[([{]([^)\]}]{2,40})[)\]}]/g)].map((m) => m[1].replace(/\b(?:mix|edit|version|remix|rework|bootleg|vip)\b/gi, " ").trim()).filter(Boolean);
}

// alles zusammen: { path, file, title, album } → { genre, genreWhy, bpm, bpmWhy }
// Reihenfolge: Klammer im Titel (gilt für diesen Song), Dateiname, Album, dann Ordner von innen nach außen
function localHints({ path = "", file = "", title = "", album = "" } = {}) {
  let genre = "", genreWhy = "";
  const tryName = (n, why) => {
    if (genre) return;
    const g = genreOfName(n);
    if (g) [genre, genreWhy] = [g, why + ":" + n];
  };
  for (const t of tagsOf(title)) tryName(t, "title");
  for (const t of tagsOf(file)) tryName(t, "file");
  tryName(album, "album");
  for (const f of foldersOf(path)) tryName(f, "folder");
  let bpm = 0, bpmWhy = "";
  for (const [s, why] of [[title, "title"], [file, "file"], [album, "album"], ...foldersOf(path).slice(0, 2).map((f) => [f, "folder"])]) {
    const v = bpmOfText(s);
    if (v) {
      [bpm, bpmWhy] = [v, why];
      break;
    }
  }
  return { genre, genreWhy, bpm, bpmWhy };
}

// Übliches Tempo einer Spielart: besser als ein fester Richtwert von 120, wenn nur das Genre bekannt ist (bleibt als
// Richtwert markiert). Erst die genaue Spielart, sonst ihre Familie.
const TYPICAL = {
  house: 124, deephouse: 122, techhouse: 126, progressivehouse: 128, edm: 128, electrohouse: 128, tropicalhouse: 110, afrohouse: 122, amapiano: 113,
  techno: 132, melodictechno: 124, hardtechno: 150, minimal: 126, trance: 138, psytrance: 142, upliftingtrance: 138, hardstyle: 150, gabber: 180,
  dnb: 174, liquiddnb: 172, neurofunk: 174, jungle: 170, dubstep: 140, breakbeat: 130, garage: 132, synthwave: 100, eurodance: 140,
  trap: 140, drill: 142, phonk: 130, boombap: 90, bass: 92, deutschrap: 92, rnb: 96, soul: 98, funk: 108, reggaeton: 95, dancehall: 100, afro: 104,
  rock: 120, punk: 165, poppunk: 160, metal: 140, hardrock: 122, indie: 118, alternative: 118, pop: 112, dancepop: 120, disco: 118, schlager: 128,
  chill: 85, lofi: 82, ambient: 80, downtempo: 95, jazz: 120, blues: 95, classical: 90, country: 110, folk: 105, reggae: 80, latin: 100,
};
const FAMILY_TEMPO = { electronic: 126, urban: 92, rock: 120, metal: 140, pop: 112, latin: 100, africa: 104, calm: 82, jazz: 112, classical: 90, country: 108 };
function typicalTempo(key, family = "") {
  return TYPICAL[key] || FAMILY_TEMPO[family] || 0;
}

export { localHints, genreOfName, bpmOfText, foldersOf, tagsOf, typicalTempo };
