// Checks whether the theme's selectors still match anything in the Spotify client. Only reads files.
//   npm run check:selectors                       installed Spotify (unpacked by Spicetify)
//   node tools/check-selectors.js --xpui <folder> --cssmap <css-map.json>
// With --cssmap a freshly unpacked client is checked: Spicetify's name list says which readable names
// (main-trackList-…) exist for this version's random names.
// Exits with code 1 when a rule or an entry in SEL no longer matches anything and is not listed in KNOWN.
const fs = require("fs"), path = require("path");

const arg = (name) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : "";
};
const repo = path.join(__dirname, "..");
const xpui = arg("xpui") || path.join(process.env.APPDATA || "", "Spotify", "Apps", "xpui");
if (!fs.existsSync(xpui)) {
  // an explicitly given folder is missing: that is an error (CI), not "nothing to check"
  if (arg("xpui")) {
    console.error("Folder from --xpui not found: " + xpui);
    process.exit(2);
  }
  console.log("Spotify not found (" + xpui + "), nothing to check.");
  process.exit(0);
}

// all the text the client ships – without what Mirage puts in itself
let hay = "";
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    // Spicetify adds files of its own (xpui-modules.js has its own, partly outdated name list): they don't count
    // as Spotify, otherwise a name would count as present that Spotify dropped long ago
    else if (/\.(css|js)$/.test(f.name) && !/^(theme\.js|user\.css|colors\.css|xpui-modules\.js)$|^spicetify-/.test(f.name) && !/extensions|[\\/]helper[\\/]/.test(p)) hay += fs.readFileSync(p, "utf8") + "\n";
  }
})(xpui);
const cssmap = arg("cssmap");
if (cssmap) {
  const map = JSON.parse(fs.readFileSync(cssmap, "utf8"));
  let n = 0;
  for (const [hash, name] of Object.entries(map)) {
    if (!hay.includes(hash)) continue;
    hay += " " + name;
    n++;
  }
  console.log(`Name list: ${n} of ${Object.keys(map).length} names exist in this version`);
  // Spicetify's list belongs to one specific Spotify version (with the matching version over 450 names match).
  // If hardly anything matches, every readable class would count as "lost" – then claim nothing, report it separately (code 3)
  if (n < 350) {
    console.log("The name list does not fit this Spotify version, so nothing is said about the rules.");
    process.exit(3);
  }
}

// Mirage's own classes and states don't belong to Spotify
const OWN = /^(m|is|has|mirage|tabs)-|^mirage/i;
// Spicetify builds its popup (PopupModal) itself – with its own classes and two readable names that Spotify
// does not have (any more). In a freshly unpacked client (CI) they are necessarily missing.
const SPICETIFY = /^spicetify-|^main-trackCreditsModal-mainSection$|^main-embedWidgetGenerator-container$/;
// Since client 1.3.13 Encore's components and libraries (notistack) live in the V8 snapshot instead of xpui.spa. Spicetify
// stores them locally as xpui-modules.js (see below); without that file (CI) they cannot be checked, so instead of
// reporting "missing" these known names count as present.
const SNAPSHOT = new Set(["buttonSecondary", "notistack-SnackbarContainer"]);
// Since client 1.3 Encore's components (ButtonSecondary, Chip …) are only in xpui-modules.js. The file doesn't count for
// class names (see above), but it does for the values of data-encore-id: Encore writes those itself
// (ButtonSecondary:"buttonSecondary"), Spicetify's name list doesn't touch them.
const modulesFile = path.join(xpui, "xpui-modules.js");
const encoreIds = new Set(fs.existsSync(modulesFile) ? [...fs.readFileSync(modulesFile, "utf8").matchAll(/\b[A-Z]\w*:"([a-z][A-Za-z]+)"/g)].map((m) => m[1]) : []);
const modulesHay = fs.existsSync(modulesFile) ? fs.readFileSync(modulesFile, "utf8") : "";
const unverifiable = (token) => (modulesHay ? token.startsWith("notistack-") && modulesHay.includes(token) : SNAPSHOT.has(token));
const dead = (token) => !OWN.test(token) && !SPICETIFY.test(token) && !/^\d/.test(token) && !hay.includes(token) && !encoreIds.has(token) && !unverifiable(token);
function tokens(selector) {
  const cls = [...selector.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]);
  const att = [...selector.matchAll(/\[(?:data-testid|data-encore-id)[*^$~|]?=["']?([^"'\]]+)/g)].map((m) => m[1]);
  return [...cls, ...att];
}
const parts = (selector) => selector.split(/,(?![^()]*\))/).map((s) => s.trim()).filter(Boolean);

// Known and accepted: matches nothing in current versions, but is only decoration
const KNOWN = [".main-shelf-header a:hover h2, .main-shelf-title:hover"];

/* ---- Rules in the stylesheet */
const css = fs.readFileSync(path.join(repo, "Mirage", "user.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const gone = [];
let partly = 0, rules = 0;
for (const m of css.matchAll(/([^{}]+)\{/g)) {
  const sel = m[1].trim();
  if (!sel || sel.startsWith("@") || /^(from|to|\d+(\.\d+)?%)/.test(sel)) continue;
  rules++;
  const ps = parts(sel);
  const bad = ps.map((p) => tokens(p).filter(dead));
  const n = bad.filter((b) => b.length).length;
  if (!n) continue;
  if (n < ps.length) {
    partly++;
    continue;
  }
  const flat = sel.replace(/\s+/g, " ");
  if (KNOWN.includes(flat)) continue;
  const line = css.slice(0, m.index).split("\n").length + (m[1].match(/^\s*/)[0].split("\n").length - 1);
  gone.push(`user.css:${line}  ${flat.slice(0, 160)}\n      missing: ${[...new Set(bad.flat())].join(", ")}`);
}

/* ---- Entries in SEL (src/selectors.js) */
const src = fs.readFileSync(path.join(repo, "src", "selectors.js"), "utf8");
const body = src.slice(src.indexOf("const SEL = {") + 12, src.indexOf("};", src.indexOf("const SEL = {")) + 1);
const SEL = new Function("return " + body)();
for (const [key, sel] of Object.entries(SEL)) {
  const ps = parts(sel);
  if (ps.every((p) => tokens(p).some(dead))) gone.push(`SEL.${key}  ${sel.slice(0, 160)}`);
}

console.log(`${rules} rules checked · ${partly} with some outdated alternative names · ${gone.length} without effect`);
if (gone.length) {
  console.log("\nWithout effect:\n" + gone.map((g) => "  " + g).join("\n"));
  process.exit(1);
}
console.log("All rules still match something.");
