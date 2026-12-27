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
export const count = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
export const songs = (n) => (n ? count(n, 'morceau', 'morceaux') : 'Aucun morceau');
export const weight = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} Go` : `${Math.round(b / 1e6)} Mo`);
export const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
