// Va chercher, pour le propriétaire seulement, un fichier que le navigateur n'a pas le droit de lire.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { fail, guard, stop } from '../server/http.js';
import { onlyOwner } from '../server/owner.js';

export const maxDuration = 60;
const MAX = 100 * 1024 * 1024;
const JSON_HOSTS = ['archive.org', 'www.youtube.com'];
const VIDEO = /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|youtube-nocookie\.com)$/;

function inside(ip) {
  if (ip.includes(':')) return !/^[23]/.test(ip); // seules les adresses publiques IPv6 commencent par 2 ou 3
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}
async function allowed(url) {
  if (url.protocol !== 'https:' || url.port || url.username || !url.hostname.includes('.') || isIP(url.hostname.replace(/[[\]]/g, ''))) return false;
  const found = await lookup(url.hostname, { all: true }).catch(() => []);
  return found.length > 0 && !found.some((f) => inside(f.address));
}
async function follow(start) {
  let url = start;
  for (let i = 0; i < 6; i++) {
    if (!(await allowed(url))) throw stop('address', 400);
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(50_000) });
    const next = res.headers.get('location');
    if (res.status < 300 || res.status > 399 || !next) return { res, url };
    await res.body?.cancel();
    url = new URL(next, url);
  }
  throw stop('address', 400);
}

export const POST = guard(async (req) => {
  onlyOwner(req);
  const { kind, url: raw } = await req.json();
  let start;
  try { start = new URL(raw); } catch { return fail('address'); }
  if (kind === 'json') {
    if (!JSON_HOSTS.includes(start.hostname) || (start.hostname === 'www.youtube.com' && start.pathname !== '/oembed')) return fail('address');
  } else if (VIDEO.test(start.hostname)) return fail('youtube');
  const { res, url } = await follow(start);
  if (!res.ok || !res.body) return fail('answer', 502);
  if (kind === 'json') return new Response(res.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } });
  const type = res.headers.get('content-type') || '';
  const named = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(url.pathname);
  if (!type.startsWith('audio/') && !(named && /octet-stream/.test(type))) { await res.body.cancel(); return fail('notaudio'); }
  if (Number(res.headers.get('content-length') || 0) > MAX) { await res.body.cancel(); return fail('heavy', 413); }
  let seen = 0;
  const capped = res.body.pipeThrough(new TransformStream({
    transform(chunk, out) { seen += chunk.byteLength; if (seen > MAX) out.error(new Error('heavy')); else out.enqueue(chunk); },
  }));
  return new Response(capped, { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store' } });
});
