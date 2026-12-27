// La couleur de chaque fleur : celle choisie par Keogo, sinon celle de sa pochette, sinon une couleur tirée de son nom.
// Tout part d'une seule teinte, en OKLCH : clair et foncé restent lisibles quelle que soit la couleur.
export const TINTS = {
  red: { h: 22 }, coral: { h: 42 }, gold: { h: 80 }, lime: { h: 122 }, jade: { h: 158 }, teal: { h: 192 },
  azure: { h: 236 }, indigo: { h: 268 }, violet: { h: 298 }, magenta: { h: 330 }, rose: { h: 4 }, white: { h: 262, c: 0.26 },
};
const DRAWN = ['coral', 'jade', 'azure', 'violet', 'magenta', 'teal', 'indigo', 'gold', 'lime', 'rose'];

const linear = (l, c, h) => {
  const [a, b] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];
  const [x, y, z] = [(l + 0.3963377774 * a + 0.2158037573 * b) ** 3, (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, (l - 0.0894841775 * a - 1.291485548 * b) ** 3];
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
};
/** Une couleur d'écran ; si l'écran ne sait pas la montrer, on la ternit juste assez. */
export function oklch(l, c, h) {
  let rgb = linear(l, c, h);
  while (c > 0 && rgb.some((v) => v < -0.002 || v > 1.002)) { c -= 0.006; rgb = linear(l, Math.max(0, c), h); }
  return `#${rgb.map((v) => {
    const x = Math.max(0, Math.min(1, v));
    return Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0');
  }).join('')}`;
}
/** Teinte et force de la couleur d'une pochette. */
export function hueOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [l, m, s] = [Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)];
  const [x, y] = [1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  return { h: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, c: Math.hypot(x, y) };
}

const seed = (id) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 15)) >>> 0; };
export function tintOf(t) {
  if (TINTS[t?.tint]) return TINTS[t.tint];
  if (!t || t.id === 'kaion') return TINTS[t?.kind === 'loved' ? 'gold' : 'red'];
  const own = t.color ? hueOf(t.color) : null;
  return own?.c > 0.012 ? { h: Math.round(own.h) } : TINTS[DRAWN[seed(t.id) % DRAWN.length]];
}

const made = new Map();
/** Toutes les nuances d'une fleur et de sa rive. Même objet pour une même teinte. */
export function speciesOf(track) {
  const { h, c: force = 1 } = tintOf(track);
  const key = `${h}|${force}`;
  if (made.has(key)) return made.get(key);
  // Le jaune et le vert n'existent que clairs, le bleu et le violet que foncés.
  const sun = Math.exp(-(((h - 98) / 52) ** 2));
  const tone = (l, c, turn = 0) => oklch(l, c * force, h + turn);
  const pale = force < 1 ? 0.2 : 0;
  const s = {
    deep: tone(0.45 + 0.12 * sun + pale, 0.17, -14), mid: tone(0.61 + 0.16 * sun + pale * 0.9, 0.2), tip: tone(0.84 + 0.07 * sun + pale * 0.4, 0.1, 26),
    played: tone(0.72 + 0.1 * sun + pale * 0.8, 0.18, 6),
    // Les étamines jouées glissent d'une teinte à l'autre au fil de la chanson.
    run: Array.from({ length: 24 }, (_, i) => tone(0.71 + 0.1 * sun + pale * 0.8, 0.18, -34 + (i / 23) * 72)),
    water: [tone(0.235, 0.075, 10), tone(0.165, 0.035, 10)],
  };
  s.css = {
    '--braise': s.mid, '--sang': tone(0.47 + 0.05 * sun, 0.19), '--vif': tone(0.75 + 0.07 * sun, 0.16), '--profond': tone(0.43, 0.17),
    '--lueur': tone(0.31, 0.115), '--nuit': tone(0.205, 0.055), '--ombre': s.deep, '--pointe': s.tip,
  };
  made.set(key, s);
  return s;
}
