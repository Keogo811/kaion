// Ce que Kaion propose avant que Keogo ne choisisse.
/** Publié, mais encore invisible : il manque le lien YouTube. */
export const isWaiting = (t) => t.published && t.kind === 'loved' && t.source === 'file' && !t.free && !t.youtube_id;
export const isFreeSource = (t) => /(^|\/|\.)archive\.org\//.test(t.origin || '');

const key = (s) => (s || '').trim().toLowerCase();
const known = (t) => t.published && t.kind && !t.deleted;

/** À qui est la chanson ? On regarde d'abord ce qui a déjà été décidé pour le même artiste. */
export function guessKind(t, tracks) {
  if (t.kind) return t.kind;
  if (t.source === 'youtube' || isFreeSource(t)) return 'loved';
  const same = tracks.find((x) => known(x) && key(x.artist) && key(x.artist) === key(t.artist));
  if (same) return same.kind;
  return key(t.artist) && tracks.some((x) => known(x) && x.kind === 'mine' && key(x.artist)) ? 'loved' : 'mine';
}
/** Même genre que les autres chansons de cet artiste. Pas pour les siennes : Keogo en écrit de tous les genres. */
export function guessGenre(t, tracks) {
  if (t.genre) return t.genre;
  return tracks.find((x) => known(x) && x.kind === 'loved' && x.genre && key(x.artist) && key(x.artist) === key(t.artist))?.genre || '';
}
/** Le choix le plus fréquent d'une série. */
export function most(list) {
  const n = new Map();
  list.forEach((x) => n.set(x, (n.get(x) || 0) + 1));
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
