// L'état de Kaion : la bibliothèque vit d'abord sur l'appareil, puis se synchronise.
import { useSyncExternalStore } from 'react';
import { L } from '../../shared/lang';
import * as idb from '../../shared/idb';
import { publicCatalogue } from '../../shared/api';

/* ---------- qui regarde ? ----------
   'visitor' : lecture seule, morceaux publiés.
   'online'  : le propriétaire, connecté.
   'device'  : le propriétaire, sur cet appareil seulement (stockage en ligne pas encore branché).
   Ce réglage ne protège rien : c'est le serveur qui refuse ce qui n'est pas permis. */
const readMode = () => {
  if (new URLSearchParams(location.search).has('visitor')) return 'visitor';
  try { const m = localStorage.getItem('kaion.owner'); return m === 'online' || m === 'device' ? m : 'visitor'; } catch { return 'visitor'; }
};

let state = {
  mode: readMode(),
  failed: false,
  ready: false,
  tracks: [],
  playlists: [],
  onDevice: new Set(), // morceaux dont le fichier est sur cet appareil
  imports: { total: 0, done: 0, name: '', errors: [] },
  sync: { status: 'idle', message: '' },
  space: null, // place occupée en ligne, au dernier inventaire
  publishing: null, // morceaux dont on règle la publication
  toast: null,
  online: navigator.onLine,
};
const listeners = new Set();
const changed = new Set(); // prévenus quand il y a quelque chose à envoyer

export const getState = () => state;
export function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
addEventListener('online', () => set({ online: true }));
addEventListener('offline', () => set({ online: false }));
export const useStore = (pick) => useSyncExternalStore(subscribe, () => pick(state));
export const onChange = (fn) => { changed.add(fn); };
const announce = () => changed.forEach((fn) => fn());

let toastTimer;
export function toast(text, action) {
  clearTimeout(toastTimer);
  set({ toast: { text, action } });
  toastTimer = setTimeout(() => set({ toast: null }), action ? 7000 : 4500);
}

const byDate = (a, b) => (a.created_at < b.created_at ? 1 : -1);

export const isOwner = () => state.mode !== 'visitor';
export const useOwner = () => useStore((s) => s.mode !== 'visitor');
export async function setMode(mode) {
  try { if (mode === 'visitor') localStorage.removeItem('kaion.owner'); else localStorage.setItem('kaion.owner', mode); } catch { /* le temps de la visite */ }
  set({ mode, ready: false, failed: false });
  await load();
}

export async function load() {
  if (state.mode === 'visitor') {
    try {
      const { tracks, playlists } = await publicCatalogue();
      set({ ready: true, failed: false, tracks: tracks.sort(byDate), playlists: playlists.sort(byDate).reverse(), onDevice: new Set() });
    } catch { set({ ready: true, failed: true, tracks: [], playlists: [] }); }
    return;
  }
  const [tracks, playlists, files] = await Promise.all([idb.all('tracks'), idb.all('playlists'), idb.keys('audio')]);
  set({
    ready: true,
    tracks: tracks.sort(byDate),
    playlists: playlists.sort(byDate).reverse(),
    onDevice: new Set(files),
  });
}

export const track = (id) => state.tracks.find((t) => t.id === id && !t.deleted);
export const playlist = (id) => state.playlists.find((p) => p.id === id && !p.deleted);

/** Range une fiche telle quelle, sur l'écran et sur l'appareil. */
export async function store(table, row) {
  const list = state[table];
  const i = list.findIndex((r) => r.id === row.id);
  const next = i < 0
    ? (table === 'tracks' ? [row, ...list] : [...list, row])
    : list.map((r) => (r.id === row.id ? row : r));
  set({ [table]: next });
  await idb.put(table, row.id, row);
}

/** Modifie une fiche et la marque « à envoyer ». */
async function edit(table, id, patch, quiet) {
  if (!isOwner()) return;
  const row = state[table].find((r) => r.id === id);
  if (!row) return;
  const at = new Date(Math.max(Date.now(), Date.parse(row.updated_at) + 1)).toISOString();
  await store(table, { ...row, ...patch, updated_at: at, dirty: true, quiet: quiet && (row.quiet || !row.dirty) });
  if (!quiet) announce();
}
export const editTrack = (id, patch) => edit('tracks', id, patch);
/** Note une écoute sans déclencher d'envoi : elle partira avec la prochaine vraie modification. */
export const noteTrack = (id, patch) => edit('tracks', id, patch, true);
export const editPlaylist = (id, patch) => edit('playlists', id, patch);

export async function addTrack(data, audio, cover, motion) {
  const now = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(), title: L('Untitled', 'Sans titre'), artist: '', album: '', source: 'file', youtube_id: null,
    audio_path: null, cover_path: null, mime: null, size: null, duration: null, color: null, peaks: null,
    lyrics: '', language: null, translations: {}, tags: [], favorite: false, published: false, kind: null, genre: '', free: false, tint: null, romaji: null, motion_path: null, origin: null, plays: 0, played_at: null, created_at: now, updated_at: now, deleted: false,
    ...data, dirty: true,
  };
  if (audio) {
    await idb.put('audio', row.id, audio);
    set({ onDevice: new Set(state.onDevice).add(row.id) });
  }
  if (cover) { await idb.put('covers', row.id, cover); row.cover_local = true; }
  if (motion) { await idb.put('meta', `motion.${row.id}`, motion); row.motion_local = true; }
  await store('tracks', row);
  announce();
  return row;
}

export async function deleteTrack(id) {
  const row = track(id);
  if (!row) return;
  for (const p of state.playlists) {
    if (!p.deleted && p.track_ids.includes(id)) await editPlaylist(p.id, { track_ids: p.track_ids.filter((t) => t !== id) });
  }
  await editTrack(id, { deleted: true });
  await dropAudio(id);
  await idb.del('covers', id);
  await idb.del('meta', `motion.${id}`);
}

export async function addPlaylist(name, track_ids = []) {
  const now = new Date().toISOString();
  const row = { id: crypto.randomUUID(), name, track_ids, published: false, created_at: now, updated_at: now, deleted: false, dirty: true };
  await store('playlists', row);
  announce();
  return row;
}
export const deletePlaylist = (id) => editPlaylist(id, { deleted: true });
export async function addToPlaylist(id, ids) {
  const p = playlist(id);
  if (p) await editPlaylist(id, { track_ids: [...p.track_ids, ...ids.filter((t) => !p.track_ids.includes(t))] });
}

/** Ouvre la fenêtre de publication, d'où que l'on soit. */
export const openPublish = (ids, step = 'choose') => { if (ids.length) set({ publishing: { ids, step } }); };

/* ---------- fichiers sur l'appareil ---------- */
export async function keepAudio(id, blob) {
  await idb.put('audio', id, blob);
  set({ onDevice: new Set(state.onDevice).add(id) });
}
export async function dropAudio(id) {
  await idb.del('audio', id);
  const next = new Set(state.onDevice);
  next.delete(id);
  set({ onDevice: next });
}

/** Peut-on l'écouter maintenant ? Sans internet : seulement ce qui est gardé ici. */
export const available = (t, online = navigator.onLine) =>
  Boolean(t) && (t.source === 'youtube' ? online : state.onDevice.has(t.id) || Boolean(t.audio_path && online));

/* ---------- réglages de cet appareil ---------- */
const PREFS = { theme: 'auto', keepPlayed: true, translate: false, romaji: false };
let prefs = PREFS;
try { prefs = { ...PREFS, ...JSON.parse(localStorage.getItem('kaion.prefs')) }; } catch { /* réglages par défaut */ }
state.prefs = prefs;
export function setPref(patch) {
  set({ prefs: { ...state.prefs, ...patch } });
  try { localStorage.setItem('kaion.prefs', JSON.stringify(state.prefs)); } catch { /* tant pis */ }
}
