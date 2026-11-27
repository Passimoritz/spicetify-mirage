/* ---------------------------------------------------------------- Lokale Dateien: wer ist das? */
// Rein und ohne Abhängigkeiten (Unit-Tests): aus der Adresse einer lokalen Datei
// („spotify:local:<Künstler>:<Album>:<Titel>:<Sekunden>“) und dem, was der Player dazu meldet, werden saubere
// Angaben – und ein strenger Vergleich entscheidet, ob ein Suchtreffer wirklich DIESE Aufnahme ist.
// Ein falsches Cover ist schlimmer als keines: im Zweifel gilt ein Treffer nicht.

const isLocalUri = (uri) => typeof uri === "string" && uri.startsWith("spotify:local:");

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const tidy = (s) => String(s || "").replace(/\p{Cc}+/gu, " ").replace(/\s+/g, " ").trim();

// ein Teil der Adresse: „+“ ist ein Leerzeichen, der Rest URL-kodiert (kaputte %-Folgen bleiben stehen)
function decodePart(s) {
  const x = String(s || "").replace(/\+/g, " ");
  try {
    return decodeURIComponent(x);
  } catch {
    return x.replace(/%([0-9a-f]{2})/gi, (m, h) => {
      const c = parseInt(h, 16);
      return c < 128 ? String.fromCharCode(c) : m;
    });
  }
}
// → { artist, album, title, sec } (roh, nur dekodiert). Teile dürfen leer sein; stehen im Titel unkodierte
// Doppelpunkte, gehören die überzähligen Teile zum Titel (Künstler und Album stehen vorn, die Sekunden hinten).
function parseLocalUri(uri) {
  if (!isLocalUri(uri)) return null;
  const parts = uri.slice("spotify:local:".length).split(":");
  let sec = 0;
  if (parts.length > 1 && /^\d{1,6}$/.test(parts[parts.length - 1])) sec = Number(parts.pop());
  const artist = parts.length > 1 ? parts.shift() : "";
  const album = parts.length > 1 ? parts.shift() : "";
  return { artist: tidy(decodePart(artist)), album: tidy(decodePart(album)), title: tidy(parts.map(decodePart).join(":")), sec };
}

const EXT = /\.(mp3|m4a|m4b|mp4|aac|flac|alac|wav|wave|aiff?|ogg|oga|opus|wma|webm|mka|ape|wv)$/i;
// Klammer-Inhalte, die nichts über die Aufnahme sagen (Video, Tonqualität, Herkunft)
const JUNK = /^(?:the\s+)?(?:official|offizielles?|oficial|officiel)\b|^(?:(?:music|lyrics?|lyric|audio|video|hd|hq|4k|8k|uhd|mv|m\/v|visuali[sz]er|full|high|best|good|original|with|free|new|only|quality|sound|song|track|version|clip|stream|download|explicit|clean|dirty|prod\.?(?:\s+by)?\s+\S+|\d{3,4}p|\d{2,4}\s?k(?:bps|bit|b\/s)?|\d{2,3}\s?khz|cd\s?rip|vinyl\s?rip|web\s?rip|album\s+version|single\s+version|original\s+(?:mix|version)|stereo|mono)\s*)+$|youtube|soundcloud|bandcamp|\bwww\.|\.(?:com|net|org|ru|cc|io|me|biz|info)\b/i;
// „[dQw4w9WgXcQ]“: die Video-Kennung, die Download-Werkzeuge an den Dateinamen hängen (11 Zeichen, gemischt)
const isJunk = (x) => JUNK.test(x) || (/^[A-Za-z0-9_-]{11}$/.test(x) && /[0-9_-]/.test(x) && /[a-z]/.test(x) && /[A-Z]/.test(x));
// Fassungen, die eine ANDERE Aufnahme sind: stehen sie nur auf einer Seite, ist es nicht derselbe Song
const VERSIONS = [
  ["live", /\blive\b|\bin concert\b|\bunplugged\b|\bmtv\b|\bsession\b/i],
  ["remix", /\bremix\b|\brmx\b|\bbootleg\b|\bmash-?up\b|\bflip\b|\bvip\b|\bedit\b(?<!radio edit)(?<!single edit)(?<!album edit)/i],
  ["acoustic", /\bacoustic\b|\bakustik\b|\bstripped\b|\bpiano version\b/i],
  ["instrumental", /\binstrumental\b|\bkaraoke\b|\bbacking track\b|\bplayback\b/i],
  ["demo", /\bdemo\b|\brehearsal\b|\bouttake\b/i],
  ["cover", /\bcover\b|\btribute\b|\bmade famous\b|\boriginally performed\b|\bin the style of\b/i],
  ["speed", /\bsped\s?up\b|\bslowed\b|\breverb\b|\bnightcore\b|\b8d\b|\bbass\s?boost(?:ed)?\b|\bdaycore\b/i],
  ["extended", /\bextended\b|\b12"|\bclub mix\b|\bdub\b/i],
  ["orchestral", /\borchestral?\b|\bsymphonic\b/i],
];
const versionsOf = (s) => VERSIONS.filter(([, re]) => re.test(s)).map(([k]) => k);
const FEAT = /^(?:feat\.?|ft\.?|featuring|with|mit)\s+(.+)$/i;

const TAIL_JUNK = /[\s_-]+(?:official\s+(?:music\s+)?(?:video|audio)|official|music video|lyric(?:s)? video|lyrics|with lyrics|audio|hq|hd|4k)$/i;
// Titel für die Anzeige: nur der Müll fliegt, „(Live)“, „(Soundso Remix)“ und „(feat. …)“ bleiben stehen
function showTitle(raw) {
  let s = tidy(raw).replace(/\s*[([{]([^()[\]{}]*)[)\]}]/g, (m, inner) => (!tidy(inner) || isJunk(tidy(inner)) ? "" : m));
  s = s.replace(/\s+[-–—|]\s+([^-–—|]+)$/u, (m, tail) => (isJunk(tidy(tail)) ? "" : m));
  for (let i = 0; i < 3; i++) s = s.replace(TAIL_JUNK, "");
  return tidy(s);
}
// Titel zerlegen: Grundtitel, Fassungen (live, remix …), Gäste. Für die eigene Datei und für Suchtreffer gleich.
function splitTitle(raw) {
  let s = tidy(raw);
  const ver = new Set(), feat = [], kept = [];
  // Klammern: Müll fliegt, Fassungen und Gäste werden gemerkt, der Rest bleibt Teil des Titels
  s = s.replace(/\s*[([{]([^()[\]{}]*)[)\]}]/g, (m, inner) => {
    const x = tidy(inner);
    if (!x || isJunk(x)) return "";
    const f = FEAT.exec(x);
    if (f) return feat.push(f[1]), "";
    const v = versionsOf(x);
    if (v.length) {
      v.forEach((k) => ver.add(k));
      // „(Soundso Remix)“: wer gemischt hat, gehört zur Fassung
      if (v.includes("remix")) kept.push(norm(x.replace(/\b(remix|rmx|edit|bootleg|vip|flip)\b/gi, "")));
      return "";
    }
    if (/^(?:remaster(?:ed)?|\d{4}\s+remaster(?:ed)?|remaster(?:ed)?\s+\d{4}|radio edit|single edit|album edit|bonus(?: track)?|deluxe(?: edition)?|explicit)\b/i.test(x) || /^\d{4}$/.test(x)) return "";
    return m;
  });
  // Anhängsel ohne Klammern: „Titel - Remastered 2011“, „Titel - Live at …“, „Titel | Official Video“
  s = s.replace(/\s+[-–—|]\s+([^-–—|]+)$/u, (m, tail) => {
    const x = tidy(tail), v = versionsOf(x);
    if (/remaster|radio edit|single version|album version|bonus track|\bmono\b|\bstereo\b|deluxe/i.test(x) || isJunk(x)) return "";
    if (v.length && x.split(" ").length <= 6) {
      v.forEach((k) => ver.add(k));
      if (v.includes("remix")) kept.push(norm(x.replace(/\b(remix|rmx|edit|bootleg|vip|flip)\b/gi, "")));
      return "";
    }
    return m;
  });
  // „Titel feat. Gast“ ohne Klammern
  s = s.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+(.+)$/i, (m, who) => (feat.push(tidy(who)), ""));
  // Reste ohne Klammern am Ende: „official video“, „lyrics“, „HQ“
  for (let i = 0; i < 3; i++) s = s.replace(TAIL_JUNK, "");
  return { base: tidy(s.replace(/\s*[-–—|:]\s*$/u, "")), ver: [...ver].sort(), mixer: kept.filter(Boolean).sort().join("+"), feat };
}

const NO_ARTIST = /^(?:unknown(?: artist)?|unbekannte[rs]?(?: interpret| künstler)?|various(?: artists)?|va|v\.a\.|diverse|n\/a|none|<unknown>|untitled|artist|interpret|track)$/i;
const NO_ALBUM = /^(?:unknown(?: album)?|unbekanntes album|n\/a|none|<unknown>|untitled|album|music|musik|downloads?)$/i;
// „Künstler - Topic“ (automatische YouTube-Kanäle), „KünstlerVEVO“
const cleanArtist = (s) => {
  const x = tidy(s).replace(/\s+-\s+topic$/i, "").replace(/\s*vevo$/i, "");
  return NO_ARTIST.test(x) ? "" : tidy(x);
};
// mehrere Künstler in einem Feld → Liste (der erste ist der Hauptkünstler)
const splitArtists = (s) => tidy(s).split(/\s*(?:;|\/|,|\s&\s|\sx\s|\s×\s|\s(?:feat\.?|ft\.?|featuring|vs\.?|und|and|with)\s)\s*/i).map(cleanArtist).filter(Boolean);

// Angaben einer lokalen Datei säubern. fields = { artist, album, title, sec } aus der Adresse;
// meta (optional) = was der Player meldet ({ title, artist, album, ms }) – gefüllte Felder gehen vor.
function cleanIdentity(fields, meta) {
  const f = fields || {};
  let title = tidy(meta?.title || f.title), artist = tidy(meta?.artist || f.artist), album = tidy(meta?.album || f.album);
  const sec = Math.round(Number(meta?.ms) > 0 ? Number(meta.ms) / 1000 : Number(f.sec) || 0);
  // Dateiname statt Titel: Endung weg, Unterstriche sind Leerzeichen
  title = title.replace(EXT, "");
  if (!/\s/.test(title) || (title.match(/_/g) || []).length >= 2) title = tidy(title.replace(/_+/g, " "));
  // Seiten-Reklame aus Rippern („[site.com]“ fliegt unten mit den Klammern, hier die ohne Klammern)
  title = tidy(title.replace(/(?:^|\s)(?:www\.)?[\w-]+\.(?:com|net|org|ru|cc|io|me|biz|info)(?=\s|$)/gi, " "));
  // führende Titelnummer: „01 - Titel“, „01. Titel“, „1-03 Titel“, „A2 - Titel“, „07 Titel“ – aber nicht „99 Luftballons“, „7 Years“
  title = title
    .replace(/^\d{1,2}[-.]\d{2}(?:\s*[-–—._]\s*|\s+)(?=\S)/u, "")
    .replace(/^[A-D]\d\s*[-–—._]\s*(?=\S)/u, "")
    .replace(/^\(?\d{1,3}\)?\s*[-–—._]+\s*(?=\S)/u, "")
    .replace(/^0\d\s+(?=\S)/, "");
  artist = cleanArtist(artist);
  // „Künstler - Titel“ (auch „Künstler - Album - Titel“) im Titelfeld
  const cut = title.split(/\s+[-–—]\s+/u).map(tidy).filter(Boolean);
  if (cut.length >= 2) {
    const first = cut[0];
    if (!artist) {
      // ein Anhängsel wie „Titel - Live“ ist kein Künstler: nur trennen, wenn hinten ein echter Titel steht
      const tail = cut[cut.length - 1];
      const tailIsNote = (versionsOf(tail).length > 0 && tail.split(" ").length <= 4) || /remaster|version|edit$/i.test(tail) || isJunk(tail);
      if (!tailIsNote || cut.length >= 3) {
        artist = cleanArtist(first);
        title = cut.length >= 3 && tailIsNote ? cut.slice(1).join(" - ") : cut.length >= 3 ? cut.slice(-1)[0] : cut.slice(1).join(" - ");
      }
    } else if (norm(first) === norm(artist) || splitArtists(artist).some((a) => norm(a) === norm(first))) {
      title = cut.slice(1).join(" - ");
    }
  }
  const sp = splitTitle(title);
  const artists = splitArtists(artist);
  if (NO_ALBUM.test(album)) album = "";
  return {
    title: sp.base || tidy(title),
    show: showTitle(title) || sp.base || tidy(title),
    artist: artists[0] || "",
    artists: [...new Set([...artists, ...sp.feat.flatMap(splitArtists)])],
    album,
    sec,
    ver: sp.ver,
    mixer: sp.mixer,
  };
}
// Adresse + Player-Eintrag → saubere Angaben (null, wenn es keine lokale Datei ist)
function identityOf(uri, item) {
  const f = parseLocalUri(uri);
  if (!f) return null;
  const m = item?.metadata || {};
  return cleanIdentity(f, {
    title: m.title || item?.name || "",
    artist: m.artist_name || item?.artists?.[0]?.name || "",
    album: m.album_title || item?.album?.name || "",
    ms: Number(m.duration) || Number(item?.duration?.milliseconds) || 0,
  });
}

/* ---- Vergleich mit Suchtreffern */
// Ähnlichkeit zweier schon normalisierter Zeichenketten über Buchstabenpaare (0..1) – verzeiht Tippfehler,
// trennt aber „Hello“ von „Hello Kitty“
function dice(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = new Map();
  for (let i = 0; i < a.length - 1; i++) grams.set(a.slice(i, i + 2), (grams.get(a.slice(i, i + 2)) || 0) + 1);
  let hit = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2), n = grams.get(g) || 0;
    if (n > 0) {
      grams.set(g, n - 1);
      hit++;
    }
  }
  return (2 * hit) / (a.length + b.length - 2);
}
// ohne Artikel am Anfang („Die Kometen“ = „Kometen“, „The Lanterns“ = „Lanterns“)
const bare = (s) => norm(String(s || "").replace(/^(?:the|die|der|das|los|las|les|el|la|le)\s+(?=\S)/i, ""));
// gleicher Künstler: ein Name der einen Seite steht (fast) genau so auf der anderen
function artistFit(mine, theirs) {
  const a = mine.map(bare).filter(Boolean), b = theirs.flatMap(splitArtists).map(bare).filter(Boolean);
  if (!a.length || !b.length) return 0;
  let best = 0;
  for (const x of a) for (const y of b) best = Math.max(best, x === y ? 1 : Math.min(x.length, y.length) >= 5 ? dice(x, y) : 0);
  // der Hauptkünstler einer Seite muss dabei sein – ein gemeinsamer Gast allein reicht nicht
  const main = Math.max(...b.map((y) => (a[0] === y ? 1 : dice(a[0], y))), ...a.map((x) => (b[0] === x ? 1 : dice(b[0], x))));
  return Math.min(best, main >= 0.88 ? 1 : main);
}
// Wie sicher ist cand ({ title, artist | artists, album, sec }) dieselbe Aufnahme wie id (cleanIdentity)?
// → { ok, score 0..1, dd (Sekunden Unterschied, -1 = unbekannt), why }
const ACCEPT = 0.8, DUR_TIGHT = 3, DUR_MAX = 7;
function scoreMatch(id, cand) {
  const no = (why) => ({ ok: false, score: 0, dd: -1, why });
  if (!id?.title || !cand?.title) return no("leer");
  const c = splitTitle(cand.title);
  const tSim = dice(norm(id.title), norm(c.base));
  if (tSim < 0.9) return no("titel");
  // andere Fassung (live, Remix, Akustik, Karaoke …) oder anderer Remixer
  if (id.ver.join() !== c.ver.join()) return no("fassung");
  if (id.ver.includes("remix") && id.mixer && c.mixer && dice(id.mixer, c.mixer) < 0.8) return no("remixer");
  const their = [cand.artist, ...(cand.artists || [])].filter(Boolean);
  // Karaoke- und Tribute-Alben verraten sich oft nur im Künstler oder Album
  if (!id.ver.length && /karaoke|tribute|made famous|originally performed|in the style of|cover(?:s| band)\b/i.test(their.join(" ") + " " + (cand.album || ""))) return no("nachgespielt");
  const cs = Number(cand.sec) || 0;
  const dd = id.sec > 0 && cs > 0 ? Math.abs(id.sec - cs) : -1;
  if (dd > DUR_MAX) return no("länge");
  let aSim = 0;
  if (id.artist) {
    aSim = artistFit(id.artists.length ? id.artists : [id.artist], their);
    if (aSim < 0.88) return no("künstler");
    // ohne bekannte Länge oder mit spürbar anderer Länge: nur bei genau gleichem Titel
    if ((dd < 0 || dd > DUR_TIGHT) && tSim < 1) return no("unsicher");
  } else {
    // kein Künstler bekannt: nur ein eindeutiger, genau gleicher Titel mit fast gleicher Länge
    if (tSim < 1 || dd < 0 || dd > 2 || norm(id.title).length < 6) return no("ohne künstler zu unsicher");
  }
  const dScore = dd < 0 ? 0.6 : dd <= 1 ? 1 : dd <= DUR_TIGHT ? 0.92 : 0.75;
  const album = id.album && cand.album && dice(norm(id.album), norm(splitTitle(cand.album).base)) > 0.85 ? 0.04 : 0;
  const score = Math.min(1, tSim * 0.45 + (id.artist ? aSim : 0.8) * 0.3 + dScore * 0.25 + album);
  return { ok: score >= ACCEPT, score, dd, why: score >= ACCEPT ? "" : "knapp" };
}
// Treffer einer Quelle ordnen: nur sichere, beste zuerst, abgelehnte (keys „quelle:id“) nicht.
// Ohne bekannten Künstler gilt ein Treffer nur, wenn alle sicheren Treffer denselben Künstler nennen.
function rankMatches(id, cands, rejected = [], src = "") {
  const no = new Set(rejected);
  const good = (cands || [])
    .map((c) => ({ c, s: scoreMatch(id, c) }))
    .filter((x) => x.s.ok && !no.has(src + ":" + x.c.id))
    .sort((x, y) => y.s.score - x.s.score);
  if (!id?.artist && new Set(good.map((x) => bare(x.c.artist || x.c.artists?.[0]))).size > 1) return [];
  return good.map((x) => ({ ...x.c, score: x.s.score, dd: x.s.dd }));
}

export { isLocalUri, parseLocalUri, cleanIdentity, identityOf, splitTitle, splitArtists, scoreMatch, rankMatches, dice, norm, DUR_TIGHT };
