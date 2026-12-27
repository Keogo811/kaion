// Les règles de l'accord entre appareils, sans réseau ni écran : c'est ce que vérifient les tests.
const time = (d) => Date.parse(d);
export const FILES = ['audio_path', 'cover_path', 'motion_path'];

/** Fiche reçue du catalogue. Renvoie ce qu'il faut ranger ici, ou null s'il n'y a rien à changer. */
export function receive(local, remote) {
  if (!local) return remote.deleted ? null : { ...remote, dirty: false };
  if (time(local.updated_at) >= time(remote.updated_at)) {
    // Même fiche, ou plus récente ici : on prend seulement les fichiers arrivés depuis.
    if (local.deleted || remote.deleted) return null;
    const news = FILES.filter((f) => remote[f] && !local[f]);
    return news.length ? { ...local, ...Object.fromEntries(news.map((f) => [f, remote[f]])) } : null;
  }
  if (remote.deleted) return { ...remote, dirty: false };
  const row = { ...remote, dirty: false };
  // L'autre appareil ne connaît pas encore les fichiers envoyés, ou à envoyer, d'ici.
  for (const f of FILES) if (!row[f] && local[f]) { row[f] = local[f]; row.dirty = true; }
  if (local.cover_local && (local.cover_path || null) === (remote.cover_path || null)) Object.assign(row, { cover_local: true, cover_stamp: local.cover_stamp, color: local.color });
  if (local.motion_local && (!row.motion_path || local.motion_stamp)) Object.assign(row, { motion_local: true, motion_stamp: local.motion_stamp });
  if (local.problem && !row.audio_path) row.problem = local.problem;
  return row;
}

const born = (t) => time(t.created_at) || 1;
/** Les fichiers d'un morceau qui ne sont pas encore en ligne. L'adresse ne dépend que du morceau : recommencer ne crée pas de doublon. */
export function toSend(t, onDevice) {
  if (t.deleted) return [];
  const list = [];
  if (t.source === 'file' && !t.audio_path && onDevice.has(t.id)) list.push({ kind: 'audio', field: 'audio_path', stamp: born(t) });
  if (t.cover_local) list.push({ kind: 'covers', field: 'cover_path', stamp: t.cover_stamp || born(t) });
  if (t.motion_local && (!t.motion_path || t.motion_stamp)) list.push({ kind: 'motion', field: 'motion_path', stamp: t.motion_stamp || born(t) });
  return list;
}

const isFile = (t) => !t.deleted && t.source === 'file' && !t.audio_path;
/** Morceaux qui n'existent que sur cet appareil. */
export const unsent = ({ tracks, onDevice }) => tracks.filter((t) => isFile(t) && onDevice.has(t.id));
/** Morceaux annoncés par un autre appareil, dont le fichier n'est pas encore arrivé. */
export const awaited = ({ tracks, onDevice }) => tracks.filter((t) => isFile(t) && !onDevice.has(t.id));

/** Un envoi déjà arrivé, dont l'appareil n'avait pas gardé trace. */
export const already = (files, kind, id, size) => files.find(([path, n]) => n === size && path.startsWith(`${kind}/${id}-`))?.[0];
