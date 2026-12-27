// Met d'accord l'appareil et la base en ligne. La modification la plus récente gagne.
import * as cloud from '../../shared/cloud';
import * as idb from '../../shared/idb';
import { cloudReady } from '../../shared/config';
import { getState, set, store, keepAudio, dropAudio, onChange } from '../library/store';

const TRACK = ['id', 'title', 'artist', 'album', 'source', 'youtube_id', 'audio_path', 'cover_path', 'mime', 'size', 'duration',
  'color', 'peaks', 'lyrics', 'tags', 'favorite', 'origin', 'plays', 'played_at', 'created_at', 'updated_at', 'deleted'];
const PLAYLIST = ['id', 'name', 'track_ids', 'created_at', 'updated_at', 'deleted'];
const FREE_LIMIT = 50 * 1024 * 1024;
const only = (row, cols) => Object.fromEntries(cols.map((c) => [c, row[c]]));
const time = (d) => Date.parse(d);
const ext = (mime) => ({ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/flac': 'flac', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }[mime] || 'bin');

async function pull(table) {
  const key = `cursor.${table}`;
  const cursor = (await idb.get('meta', key)) || '1970-01-01T00:00:00Z';
  const rows = await cloud.changesSince(table, cursor);
  for (const remote of rows) {
    const { user_id, synced_at, ...row } = remote; // eslint-disable-line no-unused-vars
    const local = getState()[table].find((r) => r.id === row.id);
    if (local && time(local.updated_at) >= time(row.updated_at)) continue;
    if (!local && row.deleted) continue;
    if (table === 'tracks') {
      if (row.deleted) { await dropAudio(row.id); await idb.del('covers', row.id); }
      else if (local?.cover_path && local.cover_path !== row.cover_path) await idb.del('covers', row.id);
    }
    await store(table, { ...row, dirty: false });
  }
  // Une minute de marge : relire quelques lignes ne coûte rien, en rater une si.
  const last = rows.at(-1)?.synced_at;
  if (last) await idb.put('meta', key, new Date(Math.max(time(last) - 60_000, time(cursor))).toISOString());
}

async function pushTrack(row, user) {
  const files = {};
  let trash = row.trash || [];
  let problem = null;
  if (row.deleted) {
    trash = [...trash, row.audio_path, row.cover_path].filter(Boolean);
  } else {
    if (row.source === 'file' && !row.audio_path) {
      const blob = await idb.get('audio', row.id);
      if (blob && blob.size > FREE_LIMIT) problem = 'Plus de 50 Mo : reste seulement sur cet appareil.';
      else if (blob) {
        const path = `${user}/${row.id}.${ext(row.mime)}`;
        await cloud.upload(path, row.mime ? new Blob([blob], { type: row.mime }) : blob);
        files.audio_path = path;
      }
    }
    if (row.cover_local) {
      const cover = await idb.get('covers', row.id);
      if (cover) {
        const path = `${user}/${row.id}-${row.updated_at.replace(/\D/g, '')}.jpg`;
        await cloud.upload(path, cover);
        if (row.cover_path) trash = [...trash, row.cover_path];
        files.cover_path = path;
      }
    }
  }
  await cloud.upsert('tracks', only({ ...row, ...files }, TRACK));
  if (trash.length) await cloud.removeFiles(trash);
  const now = getState().tracks.find((t) => t.id === row.id) || row;
  const same = now.updated_at === row.updated_at;
  await store('tracks', { ...now, ...files, cover_local: same ? false : now.cover_local, trash: [], problem, dirty: !same });
}

let running = false;
let again = false;
let timer;

export function sync() {
  if (!cloudReady || !cloud.getSession()) return;
  if (!navigator.onLine) { set({ sync: { status: 'offline', message: '' } }); return; }
  if (running) { again = true; return; }
  running = true;
  go().finally(() => {
    running = false;
    if (again) { again = false; later(300); }
  });
}

async function go() {
  const user = cloud.getSession().user;
  set({ sync: { status: 'busy', message: 'Mise à jour' } });
  try {
    await pull('tracks');
    await pull('playlists');
    const tracks = getState().tracks.filter((t) => t.dirty);
    let failed = null;
    for (const [i, { id }] of tracks.entries()) {
      set({ sync: { status: 'busy', message: `Envoi ${i + 1} sur ${tracks.length}` } });
      const row = getState().tracks.find((t) => t.id === id);
      try { await pushTrack(row, user); } catch (e) {
        // Un fichier refusé ne bloque pas les autres ; une panne générale, si.
        if (!e.status || e.status === 401 || e.status >= 500) throw e;
        failed = `${row.title} : ${e.message}`;
      }
    }
    for (const p of getState().playlists.filter((r) => r.dirty)) {
      await cloud.upsert('playlists', only(p, PLAYLIST));
      const now = getState().playlists.find((r) => r.id === p.id);
      await store('playlists', { ...now, dirty: now.updated_at !== p.updated_at });
    }
    set({ sync: failed ? { status: 'error', message: failed } : { status: 'done', message: '' } });
  } catch (e) {
    const lost = !e.status && !navigator.onLine;
    set({ sync: { status: lost ? 'offline' : 'error', message: e.status ? e.message : 'La base en ligne ne répond pas.' } });
  }
}

export function later(ms = 900) { clearTimeout(timer); timer = setTimeout(sync, ms); }

export function startSync() {
  onChange(() => later());
  cloud.onSession((s) => s && sync());
  addEventListener('online', () => sync());
  addEventListener('offline', () => set({ sync: { status: 'offline', message: '' } }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(200); });
  setInterval(() => { if (!document.hidden) sync(); }, 120_000);
  sync();
}

/** Garde un morceau sur l'appareil pour l'écouter sans internet. */
const fetching = new Map();
export function keepOffline(t) {
  if (getState().onDevice.has(t.id) || !t.audio_path) return Promise.resolve();
  if (!fetching.has(t.id)) {
    fetching.set(t.id, cloud.download(t.audio_path)
      .then((blob) => keepAudio(t.id, new Blob([blob], { type: t.mime || blob.type })))
      .finally(() => fetching.delete(t.id)));
  }
  return fetching.get(t.id);
}
