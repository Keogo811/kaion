// Écouter une vidéo YouTube une seule fois, pour que sa fleur vibre juste.
// Le navigateur partage le son de l'onglet ; Kaion n'en garde que 12 niveaux, 20 fois par seconde. Aucun son n'est enregistré.
import { L } from '../../shared/lang';
import { BANDS, EDGES, FPS, SIZE, finish } from './motion';
import { RATE, reliefOf } from './analyse';

export const canListen = () => Boolean(navigator.mediaDevices?.getDisplayMedia) && !matchMedia('(pointer: coarse)').matches;

/** À appeler pendant un clic : le navigateur demande quoi partager. */
export async function openEar() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'include',
    });
  } catch { throw new Error(L('Nothing was shared.', 'Rien n’a été partagé.')); }
  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error(L('The sound wasn’t shared. Try again and turn on “Also share tab audio”.', 'Le son n’a pas été partagé. Recommence et active « Partager aussi l’audio de l’onglet ».'));
  }
  return stream;
}

/** Suit la vidéo du début à la fin. `clock()` donne son heure ; renvoie { peaks, motion } ou null si l'on arrête avant. */
export function listen(stream, { clock, duration, onProgress, signal }) {
  const ctx = new AudioContext({ sampleRate: RATE });
  const ear = ctx.createAnalyser();
  ear.fftSize = SIZE;
  ear.smoothingTimeConstant = 0;
  ctx.createMediaStreamSource(stream).connect(ear);
  const bins = EDGES.map((f) => Math.min(SIZE / 2, Math.max(1, Math.round((f * SIZE) / RATE))));
  const frames = Math.max(1, Math.floor(Math.min(duration, 15 * 60) * FPS));
  const raw = Array.from({ length: BANDS }, () => new Float32Array(frames).fill(NaN));
  const loud = new Float32Array(frames);
  const db = new Float32Array(ear.frequencyBinCount);
  const wave = new Float32Array(SIZE);
  let [base, stamp, moved, before] = [0, performance.now(), 0, -1];
  return new Promise((resolve, reject) => {
    const end = (fn, v) => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); ctx.close(); fn(v); };
    const conclude = () => {
      if (!loud.some((x) => x > 0.001)) { end(reject, new Error(L('No sound was heard. Is this tab muted?', 'Aucun son entendu. L’onglet est-il muet ?'))); return; }
      // Une image manquée reprend la précédente.
      for (const line of raw) { let last = -6; for (let f = 0; f < frames; f++) { if (Number.isNaN(line[f])) line[f] = last; else last = line[f]; } }
      for (let f = 1; f < frames; f++) loud[f] ||= loud[f - 1] * 0.98;
      end(resolve, { peaks: reliefOf(loud, duration), motion: finish(raw, frames) });
    };
    const timer = setInterval(() => {
      if (signal.aborted || stream.getAudioTracks()[0].readyState === 'ended') { end(resolve, null); return; }
      const now = performance.now();
      const told = clock();
      if (told !== before) {
        const guess = base + (now - stamp) / 1000;
        base = Math.abs(told - guess) > 0.4 ? told : guess + (told - guess) * 0.12;
        [stamp, before, moved] = [now, told, now];
      }
      if (now - moved > 900) return; // pub, chargement ou pause : la chanson n'avance pas
      const at = base + (now - stamp) / 1000;
      const f = Math.round(at * FPS);
      if (f >= 0 && f < frames) {
        ear.getFloatFrequencyData(db);
        ear.getFloatTimeDomainData(wave);
        let sum = 0;
        for (const x of wave) sum += x * x;
        loud[f] = Math.sqrt(sum / SIZE);
        for (let b = 0; b < BANDS; b++) {
          let e = 0;
          const to = Math.max(bins[b] + 1, bins[b + 1]);
          for (let k = bins[b]; k < to; k++) e += 10 ** (db[k] / 10);
          raw[b][f] = Math.log10(1e-6 + SIZE * Math.sqrt(e / (to - bins[b])));
        }
      }
      onProgress(Math.min(1, at / duration));
      if (at >= duration - 0.35) conclude();
    }, 25);
    signal.finish = conclude;
  });
}
