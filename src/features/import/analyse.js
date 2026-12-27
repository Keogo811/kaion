// Écoute le fichier une fois à l'import : sa durée et son relief dessinent sa fleur.
import { L } from '../../shared/lang.js';
import { motionOf } from './motion.js';

export const RATE = 16000;
const PER_SECOND = 8;
const MAX_POINTS = 4800; // 10 minutes ; au-delà, le relief est étiré

const b64 = (bytes) => { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s); };
// eslint-disable-next-line
export const levels = (peaks) => (peaks ? Uint8Array.from(atob(peaks), (c) => c.charCodeAt(0)) : null);

export function relief(samples, count) {
  const step = samples.length / count;
  const out = new Float32Array(count);
  let max = 0;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = from; k < to; k++) sum += samples[k] * samples[k];
    out[i] = Math.sqrt(sum / (to - from));
    if (out[i] > max) max = out[i];
  }
  return Uint8Array.from(out, (x) => (max ? Math.round((x / max) * 255) : 0));
}

export const reliefOf = (samples, duration) => b64(relief(samples, Math.max(1, Math.min(MAX_POINTS, Math.round(duration * PER_SECOND)))));

export async function analyse(buffer) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const audio = await new Ctx(1, 1, RATE).decodeAudioData(buffer);
  const samples = audio.getChannelData(0);
  return { duration: audio.duration, peaks: reliefOf(samples, audio.duration), motion: motionOf(samples, RATE) };
}

export function durationOf(blob) {
  return new Promise((resolve, reject) => {
    const a = new Audio();
    const url = URL.createObjectURL(blob);
    const end = (fn, v) => { URL.revokeObjectURL(url); fn(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => end(resolve, Number.isFinite(a.duration) ? a.duration : null);
    a.onerror = () => end(reject, new Error(L('This browser can’t read this file.', 'Ce navigateur ne sait pas lire ce fichier.')));
    a.src = url;
  });
}

/** Réduit la pochette et trouve sa couleur la plus parlante. */
export async function prepareCover(blob) {
  const img = await createImageBitmap(blob);
  const side = Math.min(700, Math.max(img.width, img.height));
  const k = side / Math.max(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const small = document.createElement('canvas');
  small.width = small.height = 24;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 24, 24);
  const color = vivid(ctx.getImageData(0, 0, 24, 24).data);
  const out = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.86); });
  return { blob: out, color };
}

export function vivid(px) {
  let r = 0; let g = 0; let b = 0; let w = 0;
  for (let i = 0; i < px.length; i += 4) {
    const max = Math.max(px[i], px[i + 1], px[i + 2]);
    const sat = max ? (max - Math.min(px[i], px[i + 1], px[i + 2])) / max : 0;
    const k = 0.02 + sat * sat * (max / 255);
    r += px[i] * k; g += px[i + 1] * k; b += px[i + 2] * k; w += k;
  }
  return `#${[r, g, b].map((x) => Math.round(x / w).toString(16).padStart(2, '0')).join('')}`;
}
