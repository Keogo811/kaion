// Donne au propriétaire un lien d'envoi : le fichier part directement vers le stockage.
import { json, fail, guard } from '../server/http.js';
import { onlyOwner } from '../server/owner.js';
import { isId, read, usedBy, ROOM } from '../server/catalogue.js';
import { writeLink } from '../server/links.js';

const EXT = { motion: ['bin'], audio: ['mp3', 'm4a', 'aac', 'flac', 'ogg', 'wav'], covers: ['jpg'] };
const MAX = { motion: 4 * 1024 * 1024, audio: 100 * 1024 * 1024, covers: 3 * 1024 * 1024 };

export const POST = guard(async (req) => {
  onlyOwner(req);
  const { kind, id, stamp, ext, size } = await req.json();
  if (!EXT[kind]?.includes(ext) || !isId(id) || !/^\d{1,20}$/.test(stamp)) return fail('file');
  if (!Number.isInteger(size) || size <= 0) return fail('file');
  if (size > MAX[kind]) return fail('heavy', 413);
  if (kind === 'audio' && usedBy((await read(30_000)).data) + size > ROOM) return fail('full', 507);
  const path = `${kind}/${id}-${stamp}.${ext}`;
  return json({ path, url: await writeLink(path, size) });
});
