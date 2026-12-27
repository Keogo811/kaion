// Quand le son d'une chanson n'est pas lisible (un simple lien YouTube), la fleur rêve un rythme :
// toujours le même pour une chanson donnée, calé sur l'instant de la vidéo. Il s'arrête avec elle.
const BANDS = 12;
const noise = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const known = new Map();
function song(id) {
  if (!known.has(id)) {
    let h = 2166136261;
    for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h >>>= 0;
    known.set(id, { seed: h % 9973, beat: 60 / (78 + (h % 47)) });
  }
  return known.get(id);
}
/** Les 12 bandes à cet instant. `force` : le relief de la chanson à cet endroit, de 0 à 1. */
export function dream(id, time, force = 0.7, out = new Float32Array(BANDS)) {
  const { seed, beat } = song(id);
  const x = time / beat;
  const n = Math.floor(x);
  const since = (x - n) * beat;
  const half = Math.floor(x * 2);
  const sinceHalf = (x * 2 - half) * beat * 0.5;
  const phrase = 0.62 + 0.38 * Math.sin((n / 16) * Math.PI) ** 2;
  const e = Math.min(1, (0.45 + 0.55 * force) * phrase);
  const kick = (n % 4 === 0 ? 1 : n % 4 === 2 ? 0.82 : noise(seed + (n % 16)) > 0.72 ? 0.6 : 0) * Math.exp(-since * 8);
  const snare = n % 2 ? Math.exp(-since * 11) : 0;
  const hat = (0.45 + 0.55 * noise(seed + (half % 8) * 3)) * Math.exp(-sinceHalf * 15);
  const note = 3 + Math.floor(noise(seed + (half % 32) * 7) * 6);
  const ring = Math.exp(-sinceHalf * 5);
  for (let b = 0; b < BANDS; b++) {
    const low = b < 3 ? kick * (1 - b * 0.16) : 0;
    const middle = b >= 3 && b < 9 ? Math.max(0, 1 - Math.abs(b - note) * 0.45) * ring * 0.85 + snare * 0.35 : 0;
    const high = b >= 8 ? hat * (0.5 + 0.12 * (b - 8)) + snare * 0.3 : 0;
    out[b] = Math.min(1, e * (0.14 + 0.06 * Math.sin(time * 1.3 + b) + low + middle + high));
  }
  return out;
}
