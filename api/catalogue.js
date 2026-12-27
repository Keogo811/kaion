import { json, guard, query } from '../server/http.js';
import { onlyOwner, isOwner } from '../server/owner.js';
import { read, merge, showcase, storeReady } from '../server/catalogue.js';

export const GET = guard(async (req) => {
  const all = query(req).get('all') === '1';
  if (all) onlyOwner(req);
  else if (!storeReady()) return json({ tracks: [], playlists: [] });
  const { data, etag } = await read(isOwner(req) ? 0 : 20_000);
  const mark = `"${all ? 'o' : 'v'}${(etag || '0').replace(/\W/g, '')}"`;
  const headers = { ETag: mark, 'Cache-Control': 'private, no-cache' };
  if (etag && req.headers.get('if-none-match')?.replace(/^W\//, '') === mark) return new Response(null, { status: 304, headers });
  return json(all ? { id: data.id, tracks: data.tracks, playlists: data.playlists } : showcase(data), 200, headers);
});

export const POST = guard(async (req) => {
  onlyOwner(req);
  const body = await req.json();
  const { data } = await merge({ tracks: [].concat(body.tracks || []), playlists: [].concat(body.playlists || []) });
  return json({ id: data.id });
});
