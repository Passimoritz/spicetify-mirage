/* ---------------------------------------------------------------- Tempo antippen */
// Rein und ohne Fenster (Unit-Tests). Für Songs, deren Tempo Mirage nur schätzt (keine Analyse, kein Online-Treffer,
// lokale Dateien): die Taste T im Takt antippen. Bisher glich das nur die LAGE des Schlags aus – bei einem falsch
// geschätzten Tempo half das nichts, nach ein paar Takten lief das Licht wieder neben der Musik. Jetzt misst Mirage
// aus gleichmäßigen Taps auch das Tempo selbst und merkt es sich je Song (cfg.tapBpm, höchstens MAX Songs).

const MAX = 300;
// Zeitpunkte (ms) → { bpm, steady, n }: Median der letzten 8 Abstände; gleichmäßig, wenn die mittlere Hälfte der
// Abstände um weniger als 6 % streut. Gefaltet auf 70–165 BPM wie alle Tempi in Mirage (estimate.js).
function tempoFromTaps(times) {
  const t = (times || []).slice(-9);
  if (t.length < 5) return { bpm: 0, steady: false, n: t.length };
  const d = [];
  for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
  const s = [...d].sort((a, b) => a - b);
  const med = s[s.length >> 1];
  if (!(med > 0)) return { bpm: 0, steady: false, n: t.length };
  const spread = (s[Math.floor(s.length * 0.75)] - s[Math.floor(s.length * 0.25)]) / med;
  let bpm = 60000 / med;
  while (bpm > 165) bpm /= 2;
  while (bpm < 70) bpm *= 2;
  return { bpm: Math.round(bpm * 10) / 10, steady: spread < 0.06, n: t.length };
}
// weicht das getippte Tempo so stark vom bekannten ab, dass das Raster nach wenigen Takten daneben läge? (> 2 %)
const differs = (tapped, known) => !known || Math.abs(tapped - known) / known > 0.02;

function tapBpmOf(cfg, uri) {
  const v = cfg?.tapBpm?.[uri];
  return Number.isFinite(v) && v >= 60 && v <= 200 ? v : 0;
}
// merken (0 = vergessen); die ältesten fallen über MAX heraus
function setTapBpm(cfg, uri, bpm) {
  if (!cfg || !uri) return;
  const all = { ...(cfg.tapBpm || {}) };
  delete all[uri];
  if (bpm) all[uri] = Math.round(bpm * 10) / 10;
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete all[k];
  cfg.tapBpm = all;
}

export { tempoFromTaps, differs, tapBpmOf, setTapBpm, MAX as TAP_MAX };
