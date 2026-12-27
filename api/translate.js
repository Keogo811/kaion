// Traduit les paroles d'un morceau une fois pour toutes, puis garde le résultat au catalogue.
import { json, fail, guard, sameSite } from '../server/http.js';
import { isOwner } from '../server/owner.js';
import { findTrack, change, isId, isPublic } from '../server/catalogue.js';
import { readLyrics, mark, guessLanguage, toTranslate, align, translateOnline } from '../src/features/lyrics/text.js';

export const maxDuration = 60;
const running = new Map();

export const POST = guard(async (req) => {
  if (!sameSite(req)) return fail('origin', 403);
  const { id, to } = await req.json();
  if (!isId(id) || !['en', 'fr'].includes(to)) return fail('ask');
  const owner = isOwner(req);
  const track = await findTrack(id, (t) => owner || isPublic(t));
  if (!track) return fail('missing', 404);
  const lines = readLyrics(track.lyrics);
  const of = mark(lines);
  const known = track.translations?.[to];
  if (known?.of === of) return json(known);
  const list = toTranslate(lines);
  const from = track.language || guessLanguage(track.lyrics);
  if (!list.length || from === to) return fail('nothing');

  // Deux visiteurs qui cliquent en même temps ne déclenchent qu'une traduction.
  const key = `${id}${to}${of}`;
  if (!running.has(key)) {
    running.set(key, (async () => {
      const made = { of, text: align(lines, await translateOnline(list, from, to)), hand: false };
      await change((next) => {
        const row = next.tracks.find((t) => t.id === id);
        if (!row || mark(readLyrics(row.lyrics)) !== of || row.translations?.[to]?.of === of) return;
        row.translations = { ...row.translations, [to]: made };
        row.updated_at = new Date(Date.parse(row.updated_at) + 1).toISOString();
      });
      return made;
    })().finally(() => running.delete(key)));
  }
  try { return json(await running.get(key)); } catch (e) {
    if (['quota', 'translate'].includes(e.message)) return fail(e.message, 503);
    throw e;
  }
});
