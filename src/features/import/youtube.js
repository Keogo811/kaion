// YouTube passe par son lecteur officiel : le lien entre dans les playlists,
// la vidéo reste visible pendant l'écoute et rien n'est téléchargé.
import { addTrack, getState, track, editTrack, isOwner } from '../library/store';
import { reach } from './importer';
import { L } from '../../shared/lang';

export const PLACEHOLDER = 'YouTube video';

export async function videoInfo(id) {
  const page = encodeURIComponent(`https://www.youtube.com/watch?v=${id}`);
  const res = await reach('json', `https://www.youtube.com/oembed?format=json&url=${page}`);
  const data = await res.json();
  return { title: data.title, artist: (data.author_name || '').replace(/ - Topic$/, '') };
}

export async function addVideo(id) {
  const twin = getState().tracks.find((t) => !t.deleted && t.youtube_id === id);
  if (twin) return { row: twin, twin: true };
  // Sans titre disponible, le lecteur le remplira à la première écoute.
  const info = await videoInfo(id).catch(() => ({ title: PLACEHOLDER, artist: '' }));
  const row = await addTrack({ ...info, source: 'youtube', youtube_id: id, origin: `https://www.youtube.com/watch?v=${id}` });
  return { row };
}

export function learn(id, { title, author, duration }) {
  const t = track(id);
  if (!t || !isOwner()) return;
  const patch = {};
  if (t.title === PLACEHOLDER && title) { patch.title = title; patch.artist = t.artist || (author || '').replace(/ - Topic$/, ''); }
  if (duration && Math.abs((t.duration || 0) - duration) > 2) patch.duration = duration;
  if (Object.keys(patch).length) editTrack(id, patch);
}

let api;
export function loadApi() {
  api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; s.remove(); reject(new Error(L('YouTube can’t be reached.', 'YouTube est injoignable.'))); };
    document.head.append(s);
  });
  return api;
}

/** Demande au lecteur officiel la liste des vidéos d'une playlist (200 au plus). */
export async function playlistVideos(list, box) {
  const YT = await loadApi();
  const spot = document.createElement('div');
  box.replaceChildren(spot);
  return new Promise((resolve, reject) => {
    let player;
    const end = (fn, v) => { clearTimeout(limit); player?.destroy(); fn(v); };
    const limit = setTimeout(() => end(reject, new Error(L('Playlist not found, or private.', 'Playlist introuvable, ou privée.'))), 15000);
    const check = () => { const ids = player.getPlaylist?.(); if (ids?.length) end(resolve, [...new Set(ids)]); };
    player = new YT.Player(spot, {
      width: 320, height: 200, playerVars: { listType: 'playlist', list, playsinline: 1, origin: location.origin },
      events: { onReady: check, onStateChange: check, onError: () => { const ids = player.getPlaylist?.(); if (ids?.length) check(); } },
    });
  });
}
