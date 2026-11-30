// Kleine reine Zahlen-Helfer ohne Spicetify-Bezug: so bleiben die Module, die sie brauchen, in den
// Unit-Tests unter Node ladbar (core.js liest beim Laden window.Spicetify)
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
