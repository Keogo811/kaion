// Met d'accord l'appareil du propriétaire et le catalogue en ligne. La modification la plus récente gagne.
import * as api from '../../shared/api';
import * as idb from '../../shared/idb';
import { L } from '../../shared/lang';
import { getState, set, store, keepAudio, dropAudio, editTrack, onChange } from '../library/store';
import { analyse } from '../import/analyse';

const EXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'audio/ogg': 'ogg', 'audio/wav': 'wav' };
const PRIVATE = ['dirty', 'quiet', 'problem', 'cover_local', 'cover_stamp', 'motion_local', 'synced_at', 'user_id'];
const HOUR = 3_600_000;
const time = (d) => Date.parse(d);
const outgoing = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !PRIVATE.includes(k)));

async function pull() {
  const res = await api.fullCatalogue();
  if (!res) return;
  const { data, seen } = res;
  const known = await idb.get('meta', 'catalogue');
  const other = known !== data.id; // premier branchement, ou nouveau stockage : ne rien effacer ici
  for (const table of ['tracks', 'playlists']) {
    const remote = new Map(data[table].map((r) => [r.id, r]));
    for (const row of data[table]) {
      const local = getState()[table].find((r) => r.id === row.id);
      if (local && time(local.updated_at) >= time(row.updated_at)) continue;
      if (!local && row.deleted) continue;
      if (table === 'tracks') {
        if (row.deleted) { await dropAudio(row.id); await idb.del('covers', row.id); }
        else if (local?.cover_path && local.cover_path !== row.cover_path) await idb.del('covers', row.id);
      }
      await store(table, { ...row, dirty: false });
    }
    for (const local of [...getState()[table]]) {
      if (remote.has(local.id) || local.dirty) continue;
      if (other) await store(table, { ...local, dirty: true, ...(table === 'tracks' ? { audio_path: null, cover_path: null, motion_path: null, cover_local: Boolean(await idb.get('covers', local.id)), motion_local: Boolean(await idb.get('meta', `motion.${local.id}`)) } : {}) });
      else if (local.deleted) { await idb.del(table, local.id); set({ [table]: getState()[table].filter((r) => r.id !== local.id) }); }
      else { await store(table, { ...local, deleted: true }); if (table === 'tracks') await dropAudio(local.id); }
    }
  }
  await idb.put('meta', 'catalogue', data.id);
  seen();
}

async function sendFiles(row) {
  const files = {};
  if (row.deleted) return files;
  if (row.source === 'file' && !row.audio_path) {
    const blob = await idb.get('audio', row.id);
    if (blob) files.audio_path = await api.upload('audio', row.id, EXT[row.mime] || 'mp3', blob);
  }
  if (row.cover_local) {
    const cover = await idb.get('covers', row.id);
    if (cover) files.cover_path = await api.upload('covers', row.id, 'jpg', cover);
  }
  if (row.motion_local) {
    const motion = await idb.get('meta', `motion.${row.id}`);
    if (motion) files.motion_path = await api.upload('motion', row.id, 'bin', new Blob([motion]));
  }
  return files;
}

async function push(table, rows) {
  if (!rows.length) return;
  await api.sendRows({ [table]: rows.map(({ row, files }) => outgoing({ ...row, ...files })) });
  for (const { row, files } of rows) {
    const now = getState()[table].find((r) => r.id === row.id) || row;
    const same = now.updated_at === row.updated_at;
    await store(table, { ...now, ...files, dirty: !same, quiet: same ? false : now.quiet, ...(table === 'tracks' ? { problem: null, cover_local: same ? false : now.cover_local, motion_local: false } : {}) });
  }
}

let running = false;
let again = false;
let timer;
let flushed = Date.now();

export function sync() {
  if (getState().mode !== 'online') return;
  if (!navigator.onLine) { set({ sync: { status: 'offline', message: '' } }); return; }
  if (running) { again = true; return; }
  running = true;
  go().finally(() => {
    running = false;
    if (again) { again = false; later(300); }
  });
}

async function go() {
  set({ sync: { status: 'busy', message: L('Updating', 'Mise à jour') } });
  try {
    await pull();
    const all = [...getState().tracks, ...getState().playlists].filter((r) => r.dirty);
    let failed = null;
    // Les simples compteurs d'écoute attendent une vraie modification, ou une heure.
    if (all.some((r) => !r.quiet) || (all.length && Date.now() - flushed > HOUR)) {
      const tracks = getState().tracks.filter((t) => t.dirty);
      let group = [];
      for (const [i, { id }] of tracks.entries()) {
        set({ sync: { status: 'busy', message: L(`Sending ${i + 1} of ${tracks.length}`, `Envoi ${i + 1} sur ${tracks.length}`) } });
        const row = getState().tracks.find((t) => t.id === id);
        try { group.push({ row, files: await sendFiles(row) }); } catch (e) {
          // Un fichier refusé ne bloque pas les autres ; une panne générale, si.
          if (e.code !== 'heavy') throw e;
          failed = `${row.title}${L(': ', ' : ')}${e.message}`;
          await store('tracks', { ...row, problem: e.message });
        }
        if (group.length >= 15) { await push('tracks', group); group = []; }
      }
      await push('tracks', group);
      await push('playlists', getState().playlists.filter((p) => p.dirty).map((row) => ({ row, files: {} })));
      flushed = Date.now();
    }
    set({ sync: failed ? { status: 'error', message: failed } : { status: 'done', message: '' } });
  } catch (e) {
    set({ sync: { status: navigator.onLine ? (e.code === 'login' ? 'login' : 'error') : 'offline', message: e.code ? e.message : L('Something went wrong.', 'Un problème est survenu.') } });
    if (!e.code) console.error(e);
  }
}

export function later(ms = 1200) { clearTimeout(timer); timer = setTimeout(sync, ms); }

export function startSync() {
  onChange(() => later());
  addEventListener('online', () => sync());
  addEventListener('offline', () => { if (getState().mode === 'online') set({ sync: { status: 'offline', message: '' } }); });
  setTimeout(growMotion, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(300); });
  setInterval(() => { if (!document.hidden) sync(); }, 300_000);
  sync();
}

/** Calcule, sans se presser, le mouvement des morceaux ajoutés avant que la fleur sache vibrer. */
let growing = false;
export async function growMotion() {
  if (growing || getState().mode === 'visitor') return;
  growing = true;
  try {
    const tried = new Set();
    for (;;) {
      const { tracks, onDevice, imports } = getState();
      const t = tracks.find((x) => !x.deleted && x.source === 'file' && !x.motion_path && !x.motion_local && onDevice.has(x.id) && !tried.has(x.id));
      if (!t) break;
      tried.add(t.id);
      await new Promise((r) => { setTimeout(r, imports.done < imports.total ? 5000 : 1500); });
      const blob = await idb.get('audio', t.id);
      if (!blob || blob.size > 60 * 1024 * 1024) continue;
      try {
        const { motion } = await analyse(await blob.arrayBuffer());
        await idb.put('meta', `motion.${t.id}`, motion);
        await editTrack(t.id, { motion_local: true });
      } catch { /* fichier illisible : la fleur se contentera du relief */ }
    }
  } finally { growing = false; }
}

/** Garde un morceau sur l'appareil pour l'écouter sans internet. */
const fetching = new Map();
export function keepOffline(t) {
  if (getState().onDevice.has(t.id) || !t.audio_path) return Promise.resolve();
  if (!fetching.has(t.id)) {
    fetching.set(t.id, api.download(t.id)
      .then((blob) => keepAudio(t.id, new Blob([blob], { type: t.mime || blob.type })))
      .then(() => { growMotion(); })
      .finally(() => fetching.delete(t.id)));
  }
  return fetching.get(t.id);
}
