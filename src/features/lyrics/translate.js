// Trouve la traduction des paroles : déjà faite, puis par le site, puis par le navigateur.
import { getState, track, editTrack, isOwner, set } from '../library/store';
import { translateOnServer, romajiOnServer, ApiError } from '../../shared/api';
import { later } from '../sync/sync';
import { readLyrics, mark, guessLanguage, toTranslate, align, translateOnline } from './text';

export const sourceOf = (t) => t.language || guessLanguage(t.lyrics);
/** On traduit vers la langue du site ; si les paroles y sont déjà, vers l'autre. */
export const targetOf = (t, lang) => (sourceOf(t) === lang ? (lang === 'en' ? 'fr' : 'en') : lang);
export function known(t, to) {
  const v = t.translations?.[to];
  return v && v.of === mark(readLyrics(t.lyrics)) ? v.text.split('\n') : null;
}

async function inBrowser(list, from, to) {
  const pair = { sourceLanguage: from, targetLanguage: to };
  if (!('Translator' in self) || (await self.Translator.availability(pair)) === 'unavailable') throw new Error('absent');
  const tool = await self.Translator.create(pair);
  const pairs = new Map();
  for (const line of list) pairs.set(line, await tool.translate(line));
  tool.destroy?.();
  return pairs;
}

export function knownRomaji(t) {
  const v = t.romaji;
  return v && v.of === mark(readLyrics(t.lyrics)) ? v.text.split('\n') : null;
}
/** Le dictionnaire japonais vit sur le serveur : il faut internet la première fois. */
export async function romanize(id) {
  const t = track(id);
  if (!isOwner() || (getState().mode === 'online' && !t.dirty)) {
    const made = await romajiOnServer({ id });
    set({ tracks: getState().tracks.map((r) => (r.id === id ? { ...r, romaji: made } : r)) });
    if (isOwner()) later(500);
  } else await editTrack(id, { romaji: await romajiOnServer({ text: t.lyrics }) });
}

const running = new Map();
export function translate(id, to) {
  const key = `${id}${to}`;
  if (!running.has(key)) running.set(key, make(id, to).finally(() => running.delete(key)));
  return running.get(key);
}
async function make(id, to) {
  const t = track(id);
  const lines = readLyrics(t.lyrics);
  const of = mark(lines);
  const { mode } = getState();
  if (mode === 'visitor' || (mode === 'online' && !t.dirty && navigator.onLine)) {
    try {
      const made = await translateOnServer(id, to);
      const now = track(id);
      if (now) set({ tracks: getState().tracks.map((r) => (r.id === id ? { ...r, translations: { ...r.translations, [to]: made } } : r)) });
      if (isOwner()) later(500);
      return;
    } catch (e) { if (mode === 'visitor') throw e; }
  }
  const list = toTranslate(lines);
  const from = sourceOf(t);
  if (!list.length) throw new ApiError('nothing');
  const pairs = await inBrowser(list, from, to).catch(() => translateOnline(list, from, to))
    .catch((e) => { throw new ApiError(e.message === 'quota' ? 'quota' : 'translate'); });
  await editTrack(id, { translations: { ...track(id).translations, [to]: { of, text: align(lines, pairs), hand: false } } });
}
