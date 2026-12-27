// Met d'accord l'appareil du propriétaire et le catalogue en ligne. La modification la plus récente gagne.
// Les fiches partent d'abord, les fichiers ensuite, un par un : chaque fichier arrivé est noté aussitôt,
// et un fichier qui échoue n'arrête pas les autres.
import * as api from '../../shared/api';
import * as idb from '../../shared/idb';
import { L } from '../../shared/lang';
import { getState, set, store, keepAudio, dropAudio, onChange } from '../library/store';
import { analyse } from '../import/analyse';
import { receive, toSend, already } from './merge';

const EXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac', 'audio/ogg': 'ogg', 'audio/wav': 'wav' };
const PRIVATE = ['dirty', 'quiet', 'problem', 'cover_local', 'cover_stamp', 'motion_local', 'motion_stamp', 'synced_at', 'user_id'];
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// Ces pannes concernent tout l'envoi, pas un morceau en particulier.
const GENERAL = ['login', 'origin', 'setup', 'blocked', 'slow', 'busy', 'network', 'full'];
const outgoing = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !PRIVATE.includes(k)));
const say = (status, more) => set({ sync: { status, message: '', ...more } });
const online = () => getState().mode === 'online';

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
      const next = receive(local, row);
      if (!next) continue;
      if (table === 'tracks') {
        if (row.deleted) { await dropAudio(row.id); await idb.del('covers', row.id); }
        else if (local?.cover_path && local.cover_path !== next.cover_path && !next.cover_local) await idb.del('covers', row.id);
      }
      await store(table, next);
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

/* ---------- envoyer ---------- */
async function push() {
  for (const table of ['tracks', 'playlists']) {
    const rows = getState()[table].filter((r) => r.dirty);
    while (rows.length) {
      const group = [];
      let size = 0;
      while (rows.length && group.length < 100 && size < 1_500_000) {
        const row = rows.shift();
        size += JSON.stringify(row).length;
        group.push(row);
      }
      await api.sendRows({ [table]: group.map(outgoing) });
      for (const row of group) {
        const now = getState()[table].find((r) => r.id === row.id);
        // Modifiée pendant l'envoi : elle repartira au prochain tour.
        if (online() && now === row) await store(table, { ...row, dirty: false, quiet: false });
      }
    }
  }
}

let known = null; // inventaire du stockage, lu une fois par visite
async function inventory() {
  const { bytes, files } = await api.inventory();
  known = files;
  const space = { bytes, at: Date.now() };
  set({ space });
  await idb.put('meta', 'space', space);
}

async function sendFile(id, { kind, field, stamp }) {
  const t = getState().tracks.find((x) => x.id === id);
  let blob = await idb.get(...{ audio: ['audio', id], covers: ['covers', id], motion: ['meta', `motion.${id}`] }[kind]);
  if (blob && kind === 'motion') blob = new Blob([blob]);
  const path = blob?.size ? (!(kind === 'motion' && t.motion_stamp) && already(known || [], kind, id, blob.size)) || await api.upload(kind, id, { covers: 'jpg', motion: 'bin' }[kind] || EXT[t.mime] || 'mp3', blob, stamp) : null;
  const now = getState().tracks.find((x) => x.id === id);
  if (!now || !online()) return;
  const patch = path ? { [field]: path, dirty: true, quiet: false } : {};
  if (kind === 'audio') patch.problem = path ? null : 'lost';
  if (kind === 'covers' && now.cover_stamp === t.cover_stamp) patch.cover_local = false;
  if (kind === 'motion' && now.motion_stamp === t.motion_stamp) Object.assign(patch, { motion_local: false, motion_stamp: null });
  await store('tracks', { ...now, ...patch });
}

const resting = new Map(); // morceau -> { n, until } : on laisse souffler un fichier qui échoue
const WAITS = [MINUTE / 2, 2 * MINUTE, 10 * MINUTE, HOUR];
const waiting = () => getState().tracks.filter((t) => toSend(t, getState().onDevice).length && !((resting.get(t.id)?.until || 0) > Date.now()) && t.problem !== 'lost');

async function sendAll(list) {
  let sent = 0;
  let misses = 0; // échecs à la suite
  let last = Date.now();
  let stop = null;
  for (const [i, { id }] of list.entries()) {
    if (!online()) return null;
    say('busy', { message: L(`Sending ${i + 1} of ${list.length}`, `Envoi ${i + 1} sur ${list.length}`), done: i, total: list.length });
    const t = getState().tracks.find((x) => x.id === id);
    if (!t) continue;
    const jobs = toSend(t, getState().onDevice);
    const bad = (await Promise.allSettled(jobs.map((j) => sendFile(id, j)))).map((r, k) => r.reason && { e: r.reason, kind: jobs[k].kind }).filter(Boolean);
    if (!bad.length) { resting.delete(id); misses = 0; sent++; } else {
      const { e, kind } = bad.find((b) => b.kind === 'audio') || bad[0];
      const n = resting.get(id)?.n || 0;
      misses++;
      if (GENERAL.includes(e.code) || misses >= 4) { stop = e; break; }
      resting.set(id, { n: n + 1, until: Date.now() + WAITS[Math.min(n, 3)] });
      const now = getState().tracks.find((x) => x.id === id);
      if (kind === 'audio' && now && online()) await store('tracks', { ...now, problem: e.code || 'cut' });
    }
    if (sent >= 5 || (sent && Date.now() - last > 20_000)) { await push(); sent = 0; last = Date.now(); }
  }
  return stop;
}

/* ---------- le tour complet ---------- */
let running = false;
let again = false;
let timer;
let flushed = Date.now();
export const sending = () => online() && Boolean(getState().sync.total);

export function sync() {
  if (!online()) return;
  if (!navigator.onLine) { say('offline'); return; }
  if (running) { again = true; return; }
  running = true;
  // Deux onglets ouverts : un seul envoie à la fois.
  const turn = navigator.locks ? navigator.locks.request('kaion-sync', { ifAvailable: true }, (lock) => {
    if (lock) return go();
    say('busy', { message: L('Another tab is sending', 'Un autre onglet envoie') });
    later(15_000);
    return null;
  }) : go();
  Promise.resolve(turn).finally(() => {
    running = false;
    if (again) { again = false; later(300); }
  });
}
/** Demandé à la main : on n'attend plus, même pour les fichiers qui viennent d'échouer. */
export function retry() { resting.clear(); sync(); }

async function go() {
  say('busy', { message: L('Updating', 'Mise à jour') });
  try {
    await pull();
    const dirty = () => [...getState().tracks, ...getState().playlists].filter((r) => r.dirty);
    const files = waiting();
    let stop = null;
    if (files.length) {
      const big = files.filter((t) => t.source === 'file' && !t.audio_path).length >= 3;
      // Beaucoup à envoyer : les autres appareils voient d'abord la liste, et on ne renvoie pas ce qui est déjà arrivé.
      if (big) { await push(); if (!known) await inventory().catch(() => {}); }
      stop = await sendAll(files);
      if (!online()) return;
    }
    // Les simples compteurs d'écoute attendent une vraie modification, ou une heure.
    const left = dirty();
    if (left.some((r) => !r.quiet) || (left.length && Date.now() - flushed > HOUR)) { await push(); flushed = Date.now(); }
    if (stop) throw stop;
    const tired = getState().tracks.filter((t) => resting.has(t.id) && toSend(t, getState().onDevice).length).map((t) => resting.get(t.id).until);
    if (tired.length) later(Math.max(5000, Math.min(...tired) - Date.now()));
    say('done');
    const { space, tracks } = getState();
    const age = Date.now() - (space?.at || 0);
    const useful = tracks.reduce((n, t) => n + (t.audio_path && !t.deleted ? Number(t.size) || 0 : 0), 0);
    // Des doublons traînent : on repasse au bout d'une heure.
    if (age > 7 * 24 * HOUR || files.length >= 10 || (age > HOUR && space.bytes > useful * 1.2 + 5e7)) inventory().catch(() => {});
  } catch (e) {
    if (!e.code) console.error(e);
    say(!navigator.onLine ? 'offline' : e.code === 'login' ? 'login' : 'error', { message: e.code ? e.message : L('Something went wrong.', 'Un problème est survenu.'), code: e.code });
    if (['slow', 'busy', 'network', 'cut', 'server'].includes(e.code)) later(MINUTE);
  }
}

export function later(ms = 2500) { clearTimeout(timer); timer = setTimeout(sync, ms); }

export function startSync() {
  onChange(() => later());
  addEventListener('online', () => sync());
  addEventListener('offline', () => { if (getState().mode === 'online') set({ sync: { status: 'offline', message: '' } }); });
  setTimeout(growMotion, 4000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(300); });
  setInterval(() => { if (!document.hidden) sync(); }, 300_000);
  addEventListener('beforeunload', (e) => {
    const { imports } = getState();
    if (sending() || imports.done < imports.total) e.preventDefault();
  });
  idb.get('meta', 'space').then((space) => { if (space && !getState().space) set({ space }); }).catch(() => {});
  sync();
}

/** Calcule, sans se presser, le mouvement des morceaux ajoutés avant que la fleur sache vibrer. */
let growing = false;
export async function growMotion() {
  if (growing || getState().mode === 'visitor') return;
  growing = true;
  try {
    const tried = new Set();
    let grown = 0;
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
        const now = getState().tracks.find((x) => x.id === t.id);
        if (getState().mode === 'visitor' || !now || now.deleted) break;
        await store('tracks', { ...now, motion_local: true });
        if (++grown % 10 === 0) later();
      } catch { /* fichier illisible : la fleur se contentera du relief */ }
    }
    if (grown) later();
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
