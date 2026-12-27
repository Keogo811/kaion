// Tout ce qui fait entrer de la musique dans Kaion.
import { addTrack, editTrack, getState, keepAudio, set, toast, addToPlaylist, openPublish } from '../library/store';
import { importer } from '../../shared/api';
import { L } from '../../shared/lang';
import { guessLanguage } from '../lyrics/text';
import { readTags } from './tags';
import { analyse, durationOf, prepareCover } from './analyse';

const HEAVY = 60 * 1024 * 1024;

export async function importFile(file, extra = {}) {
  const buffer = await file.arrayBuffer();
  const { cover, mime, ...tags } = readTags(buffer, file.name);
  const info = { ...tags, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) };
  const twin = getState().tracks.find((t) => !t.deleted && t.size === file.size && t.title === info.title);
  const type = mime || (file.type.startsWith('audio/') ? file.type : null);
  if (twin) {
    // Le même morceau, annoncé par un autre appareil mais jamais arrivé : ce fichier le complète.
    if (type && !twin.audio_path && !getState().onDevice.has(twin.id)) { await keepAudio(twin.id, new Blob([buffer], { type })); await editTrack(twin.id, { problem: null }); }
    return { row: twin, twin: true };
  }
  if (!type) throw new Error(L('This isn’t an audio file I can read.', 'Ce n’est pas un fichier audio reconnu.'));
  const blob = new Blob([buffer], { type });
  let sound = null;
  if (file.size < HEAVY) sound = await analyse(buffer).catch(() => null);
  if (!sound) sound = { duration: await durationOf(blob), peaks: null };
  const art = cover ? await prepareCover(cover).catch(() => null) : null;
  const { motion, ...measures } = sound;
  const row = await addTrack({ ...info, ...measures, language: info.lyrics ? guessLanguage(info.lyrics) : null, mime: type, size: file.size, color: art?.color ?? null }, blob, art?.blob, motion);
  return { row };
}

/** Ajoute une série : `jobs` = [{ name, run }]. Un échec n'arrête pas les autres. */
let chain = Promise.resolve();
export function importAll(jobs, playlistId) {
  const imp = getState().imports;
  const fresh = imp.done === imp.total;
  set({ imports: fresh ? { total: jobs.length, done: 0, name: '', errors: [] } : { ...imp, total: imp.total + jobs.length } });
  navigator.storage?.persist?.().catch(() => {});
  chain = chain.then(async () => {
    const ids = [];
    let twins = 0;
    let bad = 0;
    for (const job of jobs) {
      set({ imports: { ...getState().imports, name: job.name } });
      try {
        const { row, twin } = await job.run();
        ids.push(row.id);
        if (twin) twins++;
      } catch (e) {
        bad++;
        const full = e?.name === 'QuotaExceededError';
        const text = `${job.name}${L(': ', ' : ')}${full ? L('no space left on this device.', 'plus de place sur cet appareil.') : e.message}`;
        set({ imports: { ...getState().imports, errors: [...getState().imports.errors, text] } });
      }
      const now = getState().imports;
      set({ imports: { ...now, done: now.done + 1 } });
    }
    if (playlistId && ids.length) await addToPlaylist(playlistId, ids);
    const added = ids.length - twins;
    const parts = [];
    if (added) parts.push(added > 1 ? L(`${added} songs added`, `${added} morceaux ajoutés`) : L('1 song added', '1 morceau ajouté'));
    if (twins) parts.push(L(`${twins} already there`, `${twins} déjà là`));
    if (bad) parts.push(L(`${bad} failed`, `${bad} en échec`));
    set({ imports: { ...getState().imports, ids: fresh ? ids : [...(getState().imports.ids || []), ...ids] } });
    toast(parts.join(', '), added ? { label: L('Publish', 'Publier'), run: () => openPublish(ids) } : undefined);
    return ids;
  });
  return chain;
}

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i;
export const isAudio = (f) => f.type.startsWith('audio/') || AUDIO.test(f.name);
export const importFiles = (files, playlistId) => {
  const list = [...files].filter(isAudio);
  if (!list.length) { toast(L('No audio file in there.', 'Aucun fichier audio là-dedans.')); return Promise.resolve([]); }
  return importAll(list.map((f) => ({ name: f.name, run: () => importFile(f) })), playlistId);
};

/* ---------- internet ---------- */
/** Essaie d'abord en direct, puis par la base en ligne si le site refuse le navigateur. */
export async function reach(kind, url) {
  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (res.ok) return res;
    if (res.status === 404) throw Object.assign(new Error(L('This link leads nowhere (404).', 'Ce lien ne mène à rien (404).')), { final: true });
  } catch (e) { if (e.final) throw e; }
  if (getState().mode === 'online') return importer(kind, url);
  throw new Error(L('This site blocks direct reading. Download the file, then drop it here.', 'Ce site refuse la lecture directe. Télécharge le fichier, puis dépose-le ici.'));
}

export async function importLink(url, extra) {
  const res = await reach('audio', url);
  const type = (res.headers.get('content-type') || '').split(';')[0];
  if (/^(text|image|video|application\/(json|xhtml))/.test(type)) throw new Error(L('This link leads to a page, not to an audio file.', 'Ce lien mène à une page, pas à un fichier audio.'));
  const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'musique');
  return importFile(new File([await res.blob()], name, { type }), { origin: url, ...extra });
}
