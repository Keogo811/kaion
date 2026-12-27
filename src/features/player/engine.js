// Le moteur de lecture. Il vit hors de React : la musique ne dépend d'aucun écran.
import { useSyncExternalStore } from 'react';
import { getState, set as setLibrary, track, toast, noteTrack, available, isOwner } from '../library/store';
import * as idb from '../../shared/idb';
import { mediaUrl } from '../../shared/api';
import { L } from '../../shared/lang';
import { keepOffline } from '../sync/sync';
import { coverUrl } from '../library/covers';
import { loadApi, learn } from '../import/youtube';

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const audio = new Audio();
audio.preload = 'auto';

let state = {
  id: null, queue: [], order: [], index: -1, from: '',
  playing: false, waiting: false, time: 0, duration: 0,
  shuffle: false, repeat: 'off', volume: 1, sleepAt: null, sleepEnd: false,
};
const listeners = new Set();
export const player = () => state;
function set(patch) { state = { ...state, ...patch }; listeners.forEach((fn) => fn()); }
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
/** L'instant réel du son, à la milliseconde : la fleur vibre dessus. */
export const exactTime = () => {
  if (loaded && loaded.id === state.id && !audio.paused) return audio.currentTime;
  return state.playing && !state.waiting && onYouTube() && ytAt.id === state.id ? drift(performance.now()) : state.time;
};
// YouTube ne donne l'heure que quatre fois par seconde : entre deux, on la prolonge.
let ytAt = { id: null, time: 0, at: 0 };
const drift = (now) => ytAt.time + (now - ytAt.at) / 1000;
function settle(time) {
  const now = performance.now();
  const guess = ytAt.id === state.id ? drift(now) : -9;
  ytAt = { id: state.id, time: Math.abs(time - guess) > 0.4 ? time : guess + (time - guess) * 0.12, at: now };
}
export const usePlayer = (pick) => useSyncExternalStore(subscribe, () => pick(state));

/* ---------- mémoire de la dernière écoute ---------- */
const MEM = 'kaion.lecture';
function remember() {
  const { id, queue, order, index, from, time, shuffle, repeat, volume } = state;
  try { localStorage.setItem(MEM, JSON.stringify({ id, queue, order, index, from, time, shuffle, repeat, volume })); } catch { /* sans mémoire */ }
}
let resumeAt = 0;
export function restore() {
  try {
    const m = JSON.parse(localStorage.getItem(MEM));
    if (!m) return;
    audio.volume = m.volume ?? 1;
    const t = m.id && track(m.id);
    set({ shuffle: m.shuffle, repeat: m.repeat, volume: m.volume ?? 1 });
    if (!t) return;
    resumeAt = m.time || 0;
    set({ id: m.id, queue: m.queue, order: m.order, index: m.index, from: m.from, time: resumeAt, duration: t.duration || 0 });
  } catch { /* mémoire illisible */ }
}

/* ---------- d'où vient le son ---------- */
let loaded = null; // { id, url, local }
let prepared = null;
let request = 0;

async function resolve(id) {
  const blob = isOwner() ? await idb.get('audio', id) : null;
  if (blob) return { id, url: URL.createObjectURL(blob), local: true };
  const t = track(id);
  if (!t?.audio_path) throw new Error(L('This song hasn’t come online from your other device yet.', 'Ce morceau n’est pas encore arrivé en ligne depuis l’autre appareil.'));
  if (!navigator.onLine) throw new Error(L('No internet, and this song isn’t kept on this device.', 'Pas d’internet, et ce morceau n’est pas gardé sur cet appareil.'));
  return { id, url: mediaUrl(id), local: false };
}
const release = (s) => s?.local && URL.revokeObjectURL(s.url);

function prepareNext() {
  const next = neighbour(1, true);
  if (prepared?.id === next || !next || next === state.id || track(next)?.source !== 'file') return;
  resolve(next).then((s) => {
    if (neighbour(1, true) === s.id) { release(prepared); prepared = s; } else release(s);
  }).catch(() => {});
}

let unlocked = false;
function unlock() {
  // iPhone : le premier son doit partir pendant le toucher, avant tout chargement.
  if (unlocked) return;
  unlocked = true;
  if (!loaded) { audio.src = SILENCE; audio.play().catch(() => {}); }
}

/* ---------- lecteur YouTube officiel ---------- */
let yt = null;
let ytReady = null;
let ytVideo = null;
let ytTimer;
const onYouTube = () => track(state.id)?.source === 'youtube';
// Le son en cours est bien celui du morceau affiché (et pas la fin du précédent).
const here = () => loaded && loaded.id === state.id && !onYouTube();

function youtube() {
  ytReady ??= loadApi().then((YT) => new Promise((ok) => {
    const spot = document.createElement('div');
    document.getElementById('youtube').replaceChildren(spot);
    yt = new YT.Player(spot, {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => ok(yt),
        onStateChange: ({ data }) => {
          if (!onYouTube()) return;
          if (data === 1) {
            const v = yt.getVideoData?.() || {};
            learn(state.id, { title: v.title, author: v.author, duration: yt.getDuration() });
            set({ playing: true, waiting: false, duration: yt.getDuration() });
          } else if (data === 2) set({ playing: false, waiting: false });
          else if (data === 3) set({ waiting: true });
          else if (data === 0) ended();
          session();
        },
        onError: ({ data }) => {
          if (!onYouTube()) return;
          trouble(data === 100 ? L('this video no longer exists.', 'cette vidéo n’existe plus.') : data === 101 || data === 150 ? L('this video can only be played on YouTube.', 'cette vidéo refuse d’être lue hors de YouTube.') : L('YouTube couldn’t play this video.', 'YouTube n’a pas pu lire cette vidéo.'));
        },
      },
    });
  })).catch((e) => { ytReady = null; throw e; });
  return ytReady;
}

/* ---------- lecture ---------- */
let failures = 0;
let retried = false;
function trouble(message) {
  const t = track(state.id);
  set({ playing: false, waiting: false });
  toast(t ? `${t.title} : ${message}` : message);
  // On saute le morceau fautif, sans tourner en rond si tout échoue.
  if (++failures < Math.min(4, state.queue.length)) setTimeout(() => step(1, true), 1200);
}

// L'instant demandé pendant que le fichier se charge encore.
let wish = 0;
async function start(id, at = 0, autoplay = true) {
  const mine = ++request;
  wish = at;
  counted = at > 0 && counted;
  const t = track(id);
  if (!t) return;
  set({ id, cued: false, time: at, duration: t.duration || 0, waiting: autoplay, playing: autoplay });
  remember();
  session();
  if (t.source === 'youtube') {
    audio.pause();
    try {
      if (!navigator.onLine) throw new Error(L('YouTube needs internet.', 'YouTube demande internet.'));
      const p = await youtube();
      if (mine !== request) return;
      ytVideo = t.youtube_id;
      if (autoplay) p.loadVideoById({ videoId: ytVideo, startSeconds: wish });
      else p.cueVideoById({ videoId: ytVideo, startSeconds: wish });
      clearInterval(ytTimer);
      ytTimer = setInterval(() => { if (onYouTube() && state.playing) { const t = p.getCurrentTime?.() || 0; if (state.waiting) ytAt.id = null; else settle(t); tick(t); } }, 250);
    } catch (e) { if (mine === request) trouble(e.message); }
    return;
  }
  stopYouTube();
  let sound = prepared?.id === id ? prepared : null;
  if (sound) prepared = null;
  try { sound ??= await resolve(id); } catch (e) { if (mine === request) trouble(e.message); return; }
  if (mine !== request) { release(sound); return; }
  release(loaded);
  loaded = sound;
  audio.src = sound.url;
  if (wish) audio.currentTime = wish;
  if (autoplay) await go();
}

async function go() {
  try { await audio.play(); } catch (e) {
    if (e.name === 'NotAllowedError') set({ playing: false, waiting: false });
  }
}
function stopYouTube() {
  clearInterval(ytTimer);
  if (ytVideo) { ytVideo = null; yt?.stopVideo?.(); }
}

let saved = 0;
let counted = false; // une écoute compte à partir de la moitié du morceau
function tick(time) {
  set({ time });
  if (!counted && state.duration && time > state.duration / 2) {
    counted = true;
    const t = track(state.id);
    if (t) noteTrack(t.id, { plays: (t.plays || 0) + 1, played_at: new Date().toISOString() });
  }
  if (Math.abs(time - saved) > 5) { saved = time; remember(); }
  if (state.sleepAt && Date.now() >= state.sleepAt) { pause(); set({ sleepAt: null }); }
}

audio.addEventListener('timeupdate', () => { if (here()) tick(audio.currentTime); });
audio.addEventListener('durationchange', () => {
  if (here() && Number.isFinite(audio.duration)) set({ duration: audio.duration });
});
audio.addEventListener('playing', () => {
  if (!here()) return;
  failures = 0;
  if (state.time > 1) retried = false;
  set({ playing: true, waiting: false });
  session();
  prepareNext();
  const t = track(state.id);
  if (isOwner() && !loaded.local && getState().prefs.keepPlayed && t) keepOffline(t).catch(() => {});
});
audio.addEventListener('pause', () => { if (here() && !audio.ended && !state.waiting) { set({ playing: false }); session(); } });
audio.addEventListener('waiting', () => { if (here()) set({ waiting: true }); });
audio.addEventListener('ended', () => { if (here()) ended(); });
audio.addEventListener('error', () => {
  if (!here()) return;
  const { id, local } = loaded;
  const at = state.time;
  loaded = null;
  // Un lien temporaire finit par expirer : on en redemande un, une seule fois.
  if (!local && navigator.onLine && !retried) { retried = true; start(id, at); } else trouble(L('can’t be played.', 'lecture impossible.'));
});

function ended() {
  if (state.sleepEnd) { set({ playing: false, sleepEnd: false, time: 0 }); session(); return; }
  if (state.repeat === 'one') { counted = false; seek(0); play(); return; }
  step(1, true);
}

/* ---------- file d'attente ---------- */
const mix = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const alive = (id) => Boolean(track(id));

function neighbour(dir, auto) {
  const { queue, index, repeat } = state;
  for (let i = index + dir, n = 0; n < queue.length; i += dir, n++) {
    if (i >= queue.length) { if (auto && repeat === 'off') return null; i = 0; }
    if (i < 0) i = queue.length - 1;
    if (available(track(queue[i]))) return queue[i];
  }
  return null;
}

export function playList(ids, first, from = '') {
  unlock();
  failures = 0;
  const list = ids.filter(alive);
  const ok = list.filter((x) => available(track(x)));
  if (!list.length) return;
  if (first ? !available(track(first)) : !ok.length) {
    toast(navigator.onLine ? L('This file hasn’t come online from your other device yet.', 'Ce fichier n’est pas encore arrivé en ligne depuis l’autre appareil.') : L('Not available offline: it isn’t kept on this device.', 'Pas disponible sans internet : ce n’est pas gardé sur cet appareil.'));
    return;
  }
  let queue = list;
  let id = first ?? ok[0];
  if (state.shuffle) {
    if (!first) id = ok[Math.floor(Math.random() * ok.length)];
    queue = [id, ...mix(list.filter((x) => x !== id))];
  }
  set({ order: list, queue, index: queue.indexOf(id), from });
  start(id);
}
/** Prépare une liste sans lancer le son : c'est la fleur d'accueil du visiteur. */
export function cue(ids, id = ids[0], from = '') {
  const t = track(id);
  if (t) set({ id, order: ids, queue: ids, index: ids.indexOf(id), from, cued: true, time: 0, duration: t.duration || 0 });
}
export function shuffleList(ids, from) { set({ shuffle: true }); playList(ids, null, from); }

export function step(dir, auto = false) {
  unlock();
  if (dir < 0 && state.time > 4) { seek(0); return; }
  const id = neighbour(dir, auto);
  if (!id) { set({ playing: false, waiting: false, time: 0 }); if (loaded) audio.currentTime = 0; session(); return; }
  const at = state.queue.indexOf(id, dir > 0 ? state.index + 1 : 0);
  set({ index: at < 0 ? state.queue.indexOf(id) : at });
  start(id);
}
export function jump(index) { unlock(); set({ index }); start(state.queue[index]); }

export function enqueue(ids, next) {
  if (!state.id) { playList(ids); return; }
  const at = next ? state.index + 1 : state.queue.length;
  set({ queue: [...state.queue.slice(0, at), ...ids, ...state.queue.slice(at)], order: [...state.order, ...ids] });
  remember();
  prepareNext();
  toast(next ? L('Playing next.', 'Ce sera le prochain.') : L('Added to the queue.', 'Ajouté à la file.'));
}
export function unqueue(i) {
  if (i === state.index) return;
  set({ queue: state.queue.filter((_, k) => k !== i), index: i < state.index ? state.index - 1 : state.index });
  remember();
  prepareNext();
}
export function moveQueue(from, to) {
  if (to < 0 || to >= state.queue.length) return;
  const queue = [...state.queue];
  const [x] = queue.splice(from, 1);
  queue.splice(to, 0, x);
  let { index } = state;
  if (from === index) index = to;
  else if (from < index && to >= index) index--;
  else if (from > index && to <= index) index++;
  set({ queue, index });
  remember();
  prepareNext();
}

export function toggleShuffle() {
  const shuffle = !state.shuffle;
  const { id, order } = state;
  if (id && order.length) {
    const queue = shuffle ? [id, ...mix(order.filter((x) => x !== id))] : [...order];
    set({ queue, index: queue.indexOf(id) });
  }
  set({ shuffle });
  remember();
  prepareNext();
}
export function cycleRepeat() {
  set({ repeat: { off: 'all', all: 'one', one: 'off' }[state.repeat] });
  remember();
  prepareNext();
}

/* ---------- commandes ---------- */
export function play() {
  unlock();
  const t = track(state.id);
  if (!t) return;
  if (t.source === 'youtube' ? ytVideo === t.youtube_id : loaded?.id === t.id) {
    set({ playing: true });
    if (t.source === 'youtube') yt.playVideo(); else go();
  } else start(t.id, state.time);
}
export function pause() {
  request++; // annule un démarrage encore en route
  set({ time: exactTime(), playing: false, waiting: false });
  if (onYouTube()) yt?.pauseVideo?.(); else audio.pause();
  remember();
  session();
}
export const toggle = () => (state.playing ? pause() : play());
export function seek(time) {
  const to = Math.max(0, Math.min(time, state.duration || time));
  set({ time: to });
  wish = to;
  if (onYouTube()) { if (ytVideo) yt?.seekTo?.(to, true); ytAt.id = null; } else if (loaded?.id === state.id) audio.currentTime = to;
  remember();
  session();
}
export function setVolume(volume) {
  audio.volume = volume;
  yt?.setVolume?.(volume * 100);
  set({ volume });
  remember();
}
export function sleep(minutes) {
  set({ sleepAt: typeof minutes === 'number' ? Date.now() + minutes * 60_000 : null, sleepEnd: minutes === 'end' });
}
export function forget(id) {
  if (state.id === id) {
    request++;
    audio.pause();
    stopYouTube();
    release(loaded);
    loaded = null;
    set({ id: null, playing: false, waiting: false, time: 0, duration: 0 });
  }
  const before = state.queue.slice(0, state.index).filter((x) => x === id).length;
  set({ queue: state.queue.filter((x) => x !== id), order: state.order.filter((x) => x !== id), index: state.index - before });
  remember();
}

/* ---------- écran verrouillé, casque, clavier multimédia ---------- */
const ms = navigator.mediaSession;
let shown = null;
function session() {
  if (!ms) return;
  const t = track(state.id);
  ms.playbackState = !t ? 'none' : state.playing ? 'playing' : 'paused';
  if (!t || onYouTube()) return;
  const key = `${t.id}${t.updated_at}`;
  if (shown !== key) {
    shown = key;
    const info = { title: t.title, artist: t.artist, album: t.album };
    ms.metadata = new MediaMetadata(info);
    coverUrl(t).then((src) => {
      if (shown === key) ms.metadata = new MediaMetadata({ ...info, artwork: [{ src: src || '/icone-512.png', sizes: '512x512', type: src ? 'image/jpeg' : 'image/png' }] });
    });
  }
  if (state.duration && state.time <= state.duration) {
    try { ms.setPositionState({ duration: state.duration, position: state.time, playbackRate: 1 }); } catch { /* ancien navigateur */ }
  }
}
if (ms) {
  const on = (name, fn) => { try { ms.setActionHandler(name, fn); } catch { /* commande inconnue ici */ } };
  on('play', play);
  on('pause', pause);
  on('previoustrack', () => step(-1));
  on('nexttrack', () => step(1));
  on('seekto', (e) => seek(e.seekTime));
}
addEventListener('pagehide', remember);
if (import.meta.env?.DEV) Object.assign(window, { kaion: { player, getState, setLibrary, audio } });
/** Coupe tout : changement de personne devant l'écran. */
export function stopAll() {
  request++;
  audio.pause();
  stopYouTube();
  release(loaded);
  release(prepared);
  loaded = prepared = null;
  set({ id: null, queue: [], order: [], index: -1, from: '', playing: false, waiting: false, time: 0, duration: 0 });
  try { localStorage.removeItem(MEM); } catch { /* rien à effacer */ }
}
