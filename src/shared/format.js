import { L } from './lang.js';

export function clock(s) {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const t = Math.floor(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`;
}
export function length(s) {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
export const songs = (n) => (n === 0 ? L('No songs', 'Aucun morceau') : n === 1 ? L('1 song', '1 morceau') : L(`${n} songs`, `${n} morceaux`));
export const weight = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1).replace('.', L('.', ','))} ${L('GB', 'Go')}` : `${Math.round(b / 1e6)} ${L('MB', 'Mo')}`);
export const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const initial = (title) => (title.match(/[\p{L}\p{N}]/u) || ['K'])[0].toUpperCase();

/** « 威亜大神の産声 (Ia-Ōkami no Ubugoe) » : le titre, puis sa lecture en plus petit. */
export function titleParts(title) {
  const m = title.match(/^([^()]+?)\s*\(([^()]+)\)\s*(?:[—–-]\s*(.+))?$/);
  return m ? [m[1], [m[2], m[3]].filter(Boolean).join(' — ')] : [title, ''];
}
