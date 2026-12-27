// Ce que la fleur ressent à l'instant : les bandes du son en cours, lissées comme une oreille.
import { useEffect } from 'react';
import * as idb from '../../shared/idb';
import { motionUrl } from '../../shared/api';
import { track as find, isOwner } from '../library/store';
import { player, exactTime, usePlayer } from './engine';
import { levels } from '../import/analyse';

const cache = new Map(); // id -> { data, bands, fps } ou null
async function load(id) {
  const t = find(id);
  if (!t || cache.has(id)) return;
  cache.set(id, null);
  try {
    let bytes = isOwner() ? await idb.get('meta', `motion.${id}`) : null;
    if (!bytes && t.motion_path) {
      const res = await fetch(motionUrl(t));
      if (!res.ok) throw new Error('motion');
      bytes = new Uint8Array(await res.arrayBuffer());
      if (isOwner()) idb.put('meta', `motion.${id}`, bytes);
    }
    if (!bytes) { cache.delete(id); return; }
    cache.set(id, { data: bytes, bands: bytes[0], fps: bytes[1] });
    if (cache.size > 6) cache.delete(cache.keys().next().value);
  } catch { cache.delete(id); }
}
export function useVibration() {
  const id = usePlayer((p) => p.id);
  useEffect(() => { if (id) load(id); }, [id]);
}

const BANDS = 12;
export const feel = { bands: new Float32Array(BANDS), bass: 0, kick: 0, hit: 0, at: 0, live: false };
let last = 0;
let slow = 0;
let calm = 0;
let relief = { id: null, data: null };

/** Met à jour `feel` une fois par image, quel que soit le nombre de fleurs qui regardent. */
export function sense(now) {
  if (now === last) return feel;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const { id, playing, waiting, duration } = player();
  const time = exactTime();
  feel.live = playing && !waiting;
  feel.at = duration ? Math.min(1, time / duration) : 0;
  const m = cache.get(id);
  let target = null;
  if (feel.live && m) {
    const x = time * m.fps;
    const f = Math.floor(x);
    const mix = x - f;
    const read = (frame, b) => (m.data[2 + frame * m.bands + b] || 0) / 255;
    target = (b) => read(f, b) * (1 - mix) + read(f + 1, b) * mix;
  } else if (feel.live) {
    // Pas encore de mouvement calculé : le relief donne au moins le volume.
    if (relief.id !== id) relief = { id, data: levels(find(id)?.peaks) };
    const v = relief.data ? (relief.data[Math.floor(feel.at * relief.data.length)] || 0) / 255 : 0;
    target = () => v * 0.55;
  }
  for (let b = 0; b < BANDS; b++) {
    const to = target ? target(b) : 0;
    const speed = to > feel.bands[b] ? 32 : 9; // monte d'un coup, retombe doucement
    feel.bands[b] += (to - feel.bands[b]) * Math.min(1, dt * speed);
  }
  feel.bass = (feel.bands[0] + feel.bands[1] + feel.bands[2]) / 3;
  slow += (feel.bass - slow) * Math.min(1, dt * 3.5);
  // Un coup : les graves dépassent nettement leur moyenne récente.
  const rise = feel.bass - slow;
  calm = Math.max(0, calm - dt);
  feel.hit = 0;
  if (feel.live && rise > 0.16 && calm === 0) { feel.hit = Math.min(1, rise * 2.4); feel.kick = Math.max(feel.kick, feel.hit); calm = 0.22; }
  feel.kick *= Math.exp(-dt * 6);
  return feel;
}
