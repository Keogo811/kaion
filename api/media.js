// Sons et pochettes. Un visiteur n'obtient que ceux des morceaux publiés.
import { get } from '@vercel/blob';
import { fail, guard, query } from '../server/http.js';
import { isOwner } from '../server/owner.js';
import { findTrack, isId, isOpen, isPublic } from '../server/catalogue.js';
import { readLink } from '../server/links.js';

export const GET = guard(async (req) => {
  const q = query(req);
  const id = q.get('id');
  if (!isId(id)) return fail('id');
  const owner = isOwner(req);
  const kind = q.get('kind');
  const track = await findTrack(id, (t) => owner || (kind === 'motion' ? isPublic(t) : isOpen(t)));
  if (!track) return fail('missing', 404);
  const small = kind === 'cover' || kind === 'motion';
  const path = { cover: track.cover_path, motion: track.motion_path }[kind] || (small ? null : track.audio_path);
  if (!path) return fail('missing', 404);

  if (!small && q.get('through') !== '1') {
    return new Response(null, { status: 302, headers: { Location: await readLink(path), 'Cache-Control': 'private, no-store' } });
  }
  const file = await get(path, { access: 'private' });
  if (!file) return fail('missing', 404);
  const headers = {
    'Content-Type': file.blob.contentType, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': small ? 'private, max-age=604800' : 'private, no-store',
  };
  if (file.blob.size) headers['Content-Length'] = String(file.blob.size);
  return new Response(file.stream, { headers });
});
