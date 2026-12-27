// Le mouvement du son : 12 bandes, des graves aux aigus, 20 fois par seconde.
// Calculé une fois, puis lu pendant l'écoute : la fleur vibre juste, même écran verrouillé puis rouvert.
export const BANDS = 12;
export const FPS = 20;
export const SIZE = 1024;
const MAX_SECONDS = 15 * 60;
export const EDGES = [35, 75, 120, 180, 270, 400, 600, 900, 1350, 2000, 3000, 4700, 7600]; // en hertz

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    const [wr, wi] = [Math.cos(a), Math.sin(a)];
    for (let i = 0; i < n; i += len) {
      let [cr, ci] = [1, 0];
      for (let k = 0; k < len / 2; k++) {
        const p = i + k;
        const q = p + len / 2;
        const xr = re[q] * cr - im[q] * ci;
        const xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr; im[q] = im[p] - xi;
        re[p] += xr; im[p] += xi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

/** Octets : bandes, images par seconde, puis les niveaux. */
export function motionOf(samples, rate) {
  const seconds = Math.min(samples.length / rate, MAX_SECONDS);
  const frames = Math.max(1, Math.floor(seconds * FPS));
  const raw = Array.from({ length: BANDS }, () => new Float32Array(frames));
  const hann = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const bins = EDGES.map((f) => Math.min(SIZE / 2, Math.max(1, Math.round((f * SIZE) / rate))));
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  for (let f = 0; f < frames; f++) {
    const start = Math.round((f / FPS) * rate) - SIZE / 2;
    for (let i = 0; i < SIZE; i++) { re[i] = (samples[start + i] || 0) * hann[i]; im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      const to = Math.max(bins[b] + 1, bins[b + 1]);
      for (let k = bins[b]; k < to; k++) sum += re[k] * re[k] + im[k] * im[k];
      raw[b][f] = Math.log10(1e-6 + Math.sqrt(sum / (to - bins[b])));
    }
  }
  return finish(raw, frames);
}

/** Met les niveaux bruts (en décades) sur la dynamique propre à chaque bande. */
export function finish(raw, frames) {
  const out = new Uint8Array(2 + frames * BANDS);
  out[0] = BANDS;
  out[1] = FPS;
  const loudest = Math.max(...raw.map((r) => r.reduce((m, x) => Math.max(m, x), -9)));
  for (let b = 0; b < BANDS; b++) {
    // Chaque bande est étalée sur sa propre dynamique, sinon les graves écrasent tout.
    const sorted = Float32Array.from(raw[b]).sort();
    const high = sorted[Math.floor((frames - 1) * 0.985)];
    const low = Math.max(sorted[Math.floor((frames - 1) * 0.1)], high - 1.5);
    const quiet = high < loudest - 3.2; // une bande presque muette ne doit pas s'agiter
    for (let f = 0; f < frames; f++) {
      const x = quiet ? 0 : Math.max(0, Math.min(1, (raw[b][f] - low) / (high - low || 1)));
      out[2 + f * BANDS + b] = Math.round(x * 255);
    }
  }
  return out;
}
