// Le catalogue : un seul fichier privé qui contient toutes les fiches et les playlists.
import { randomUUID } from 'node:crypto';
import { get, put, del, head, list, BlobPreconditionFailedError, BlobNotFoundError } from '@vercel/blob';
import { stop } from './http.js';

const FILE = 'catalogue.json';
const DAY = 86_400_000;
const TRIES = 7;
export const storeReady = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

// À la lecture, Vercel compresse la réponse et marque la version « faible » (W/"…"), que l'écriture refuse.
const strong = (etag) => (etag || '').replace(/^W\//, '') || null;

let memory = { data: null, etag: null, at: 0 };

/** `age` : ancienneté acceptée, en millisecondes. 0 = relire la vraie version. */
export async function read(age = 0) {
  if (!storeReady()) throw stop('setup', 503);
  if (memory.data && Date.now() - memory.at < age) return memory;
  const res = await get(FILE, { access: 'private', useCache: false });
  memory = res
    ? { data: await new Response(res.stream).json(), etag: strong(res.blob.etag), at: Date.now() }
    : { data: { id: randomUUID(), tracks: [], playlists: [] }, etag: null, at: Date.now() };
  return memory;
}

/** Cherche un morceau. S'il manque ou n'est pas public, vérifie sur une version plus fraîche : il vient peut-être d'arriver. */
export async function findTrack(id, accept) {
  const look = ({ data }) => data.tracks.find((t) => t.id === id && !t.deleted && accept(t));
  return look(await read(20_000)) || look(await read(2_000)) || null;
}

/** La version à présenter pour écrire vient de head(), et le contenu lu doit être de cette version-là. */
async function readToWrite(last) {
  const now = await head(FILE).catch((e) => { if (e instanceof BlobNotFoundError) return null; throw e; });
  const { data, etag } = await read();
  if (!now) return etag ? null : { data, etag: null };
  if (etag === strong(now.etag)) return { data, etag: now.etag };
  // Si Vercel change un jour la forme de ses versions à la lecture, la taille du fichier départage au dernier essai.
  return last && Buffer.byteLength(JSON.stringify(data)) === now.size ? { data, etag: now.etag } : null;
}

/** Lit, modifie, réécrit. Si un autre appareil a écrit entre-temps, on recommence. */
export async function change(edit) {
  for (let i = 0; i < TRIES; i++) {
    const pause = () => new Promise((r) => { setTimeout(r, 80 + Math.random() * 200 * (i + 1)); });
    const found = await readToWrite(i === TRIES - 1);
    if (!found) { await pause(); continue; }
    const { data, etag } = found;
    const next = structuredClone(data);
    const result = await edit(next);
    const limit = Date.now() - 90 * DAY;
    for (const t of ['tracks', 'playlists']) next[t] = next[t].filter((r) => !r.deleted || Date.parse(r.updated_at) > limit);
    const today = new Date().toISOString().slice(0, 10);
    const options = { access: 'private', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 };
    if (etag && data.day !== today) {
      // Une copie de secours par jour de la semaine.
      await put(`secours/${new Date().getUTCDay()}.json`, JSON.stringify(data), { ...options, allowOverwrite: true });
    }
    next.day = today;
    try {
      const done = await put(FILE, JSON.stringify(next), { ...options, ...(etag ? { ifMatch: etag } : { allowOverwrite: false }) });
      memory = { data: next, etag: strong(done.etag), at: Date.now() };
      return { result, ...memory };
    } catch (e) {
      memory.at = 0;
      const clash = e instanceof BlobPreconditionFailedError || (!etag && /already exists/i.test(e.message));
      if (!clash) throw e;
      await pause();
    }
  }
  throw stop('busy', 409);
}

/* ---------- ce qu'une fiche a le droit de contenir ---------- */
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (x) => typeof x === 'string' && UUID.test(x);
const text = (max) => (x) => (typeof x === 'string' ? x.slice(0, max) : '');
const maybe = (max) => (x) => (typeof x === 'string' && x ? x.slice(0, max) : null);
const number = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
const bool = (x) => x === true;
const date = (x) => { const d = new Date(x); return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString(); };
const path = (kind) => (x, row) => (typeof x === 'string' && new RegExp(`^${kind}/${row.id}[\\w-]*\\.[a-z0-9]{2,4}$`).test(x) ? x : null);
const link = (x) => (typeof x === 'string' && /^https?:\/\//.test(x) ? x.slice(0, 2000) : null);
const words = (x) => (Array.isArray(x) ? x.filter((w) => typeof w === 'string').slice(0, 30).map((w) => w.slice(0, 60)) : []);
const kept = (v) => (v && typeof v.text === 'string' ? { of: String(v.of).slice(0, 20), text: v.text.slice(0, 40_000), hand: v.hand === true } : null);
function translations(x) {
  const out = {};
  for (const lang of ['en', 'fr']) {
    const v = kept(x?.[lang]);
    if (v) out[lang] = v;
  }
  return out;
}

const TRACK = {
  title: text(300), artist: text(300), album: text(300), source: (x) => (x === 'youtube' ? 'youtube' : 'file'),
  youtube_id: (x) => (/^[\w-]{11}$/.test(x || '') ? x : null), audio_path: path('audio'), cover_path: path('covers'), motion_path: path('motion'),
  kind: (x) => (x === 'mine' || x === 'loved' ? x : null), genre: text(60), free: bool, tint: (x) => (/^[a-z]{3,10}$/.test(x || '') ? x : null), romaji: (x) => kept(x),
  mime: maybe(60), size: number, duration: number, color: (x) => (/^#[0-9a-f]{6}$/.test(x || '') ? x : null), peaks: maybe(12_000),
  lyrics: text(40_000), language: (x) => (/^[a-z]{2}$/.test(x || '') ? x : null), translations, tags: words,
  favorite: bool, published: bool, origin: link, plays: (x) => number(x) || 0, played_at: (x) => (x ? date(x) : null),
};
const PLAYLIST = { name: text(200), track_ids: (x) => (Array.isArray(x) ? x.filter(isId).slice(0, 5000) : []), published: bool };

function cleaned(row, shape) {
  if (!isId(row?.id)) throw stop('row', 400);
  const out = { id: row.id };
  for (const [name, fix] of Object.entries(shape)) out[name] = fix(row[name], out);
  return { ...out, created_at: date(row.created_at), updated_at: date(row.updated_at), deleted: row.deleted === true };
}

const FILES = ['audio_path', 'cover_path', 'motion_path'];

/** Intègre des fiches envoyées par le propriétaire. La modification la plus récente gagne. */
export async function merge({ tracks = [], playlists = [] }) {
  const fresh = { tracks: tracks.map((r) => cleaned(r, TRACK)), playlists: playlists.map((r) => cleaned(r, PLAYLIST)) };
  const { result, ...state } = await change((data) => {
    const trash = [];
    for (const table of ['tracks', 'playlists']) {
      const at = new Map(data[table].map((r, i) => [r.id, i]));
      for (const row of fresh[table]) {
        const i = at.get(row.id);
        const old = data[table][i];
        if (old && Date.parse(old.updated_at) > Date.parse(row.updated_at)) {
          // Fiche plus ancienne, mais elle peut apporter un fichier qui manquait encore.
          if (table === 'tracks' && !old.deleted && !row.deleted) for (const f of FILES) old[f] ||= row[f];
          continue;
        }
        if (table === 'tracks') {
          // Un appareil qui n'a pas encore le fichier ne doit pas l'effacer pour les autres.
          if (!row.deleted) for (const f of FILES) row[f] ||= old?.[f] || null;
          for (const f of FILES) {
            if (old?.[f] && (row.deleted || old[f] !== row[f])) trash.push(old[f]);
          }
          if (row.deleted) Object.assign(row, { audio_path: null, cover_path: null, motion_path: null, peaks: null, lyrics: '', translations: {}, romaji: null });
        }
        if (i === undefined) { at.set(row.id, data[table].length); data[table].push(row); } else data[table][i] = row;
      }
    }
    return trash;
  });
  if (result.length) await del(result).catch((e) => console.error('del', e));
  return state;
}

/* ---------- la place occupée ---------- */
/** Vercel coupe l'accès 30 jours si le Go gratuit est dépassé : on s'arrête avant. */
export const ROOM = 950_000_000;
export const usedBy = (data) => data.tracks.reduce((sum, t) => sum + (!t.deleted && t.audio_path ? Number(t.size) || 0 : 0), 0);

/**
 * Les fichiers rangés en trop. Le son d'un morceau ne change jamais : une seule copie suffit, celle du catalogue, sinon la plus récente.
 * Une pochette remplacée, ou un fichier que rien n'annonce, attend un mois.
 */
export function leftovers(files, data, now = Date.now()) {
  const rows = new Map(data.tracks.map((t) => [t.id, t]));
  const field = { audio: 'audio_path', covers: 'cover_path', motion: 'motion_path' };
  const age = (f) => now - new Date(f.uploadedAt).getTime();
  const groups = new Map();
  for (const f of files) {
    const [, group] = f.pathname.match(/^((?:audio|covers|motion)\/[0-9a-f-]{36})-\d+\.\w+$/) || [];
    if (group) groups.set(group, [...(groups.get(group) || []), f]);
  }
  return [...groups].flatMap(([group, copies]) => {
    const [kind, id] = group.split('/');
    const used = rows.get(id)?.[field[kind]];
    const kept = copies.find((f) => f.pathname === used) || copies.sort((a, b) => age(a) - age(b))[0];
    return copies.filter((f) => f.pathname !== used && age(f) > (f !== kept && kind !== 'covers' ? DAY / 24 : 30 * DAY));
  });
}

/** Fait l'inventaire du stockage et jette les doublons. Une seule lecture par millier de fichiers. */
export async function inventory() {
  const files = [];
  let cursor;
  do {
    const page = await list({ limit: 1000, cursor });
    files.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : null;
  } while (cursor);
  const { data } = await read();
  const trash = new Set(leftovers(files, data).map((f) => f.pathname));
  const old = [...trash];
  for (let i = 0; i < old.length; i += 100) await del(old.slice(i, i + 100));
  const kept = files.filter((f) => !trash.has(f.pathname));
  return { bytes: kept.reduce((s, f) => s + f.size, 0), removed: old.length, files: kept.filter((f) => /^(audio|covers|motion)\//.test(f.pathname)).map((f) => [f.pathname, f.size]) };
}

/* ---------- ce que voit un visiteur ---------- */
/** Musique des autres : sans licence libre, le visiteur ne reçoit ni le fichier ni les paroles, seulement le lecteur YouTube. */
const borrowed = (t) => t.kind === 'loved' && !t.free;
const PUBLIC = ['id', 'title', 'artist', 'album', 'source', 'youtube_id', 'duration', 'color', 'tint', 'peaks', 'lyrics', 'language', 'translations', 'romaji', 'kind', 'genre', 'tags', 'created_at', 'updated_at'];
const only = (row, names) => Object.fromEntries(names.map((n) => [n, row[n]]));
export const isPublic = (t) => Boolean(t) && !t.deleted && t.published && (t.source === 'youtube' || borrowed(t) ? Boolean(t.youtube_id) : Boolean(t.audio_path));
/** Le fichier, la pochette et les paroles eux-mêmes sont-ils publics ? */
export const isOpen = (t) => isPublic(t) && !borrowed(t);

function forVisitor(t) {
  const row = { ...only(t, PUBLIC), kind: t.kind || 'mine', audio_path: null, cover_path: null, motion_path: null };
  const plain = (p) => (p ? p.replace(/\W/g, '') : null);
  // Le mouvement n'est qu'une suite de 12 niveaux par instant : on ne peut pas en refaire la musique.
  if (borrowed(t)) return { ...row, source: 'youtube', lyrics: '', translations: {}, romaji: null, motion_path: plain(t.motion_path) };
  return { ...row, audio_path: t.source === 'file' ? 'online' : null, cover_path: plain(t.cover_path), motion_path: plain(t.motion_path) };
}

export function showcase(data) {
  const tracks = data.tracks.filter(isPublic);
  const seen = new Set(tracks.map((t) => t.id));
  return {
    tracks: tracks.map(forVisitor),
    playlists: data.playlists.filter((p) => !p.deleted && p.published)
      .map((p) => ({ ...only(p, ['id', 'name', 'created_at', 'updated_at']), track_ids: p.track_ids.filter((id) => seen.has(id)) }))
      .filter((p) => p.track_ids.length),
  };
}
