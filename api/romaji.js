// Écrit les paroles japonaises en lettres latines, une fois pour toutes.
import { json, fail, guard, sameSite } from '../server/http.js';
import { isOwner } from '../server/owner.js';
import { findTrack, change, isId, isOpen } from '../server/catalogue.js';
import { romajiOf } from '../server/japanese.js';
import { readLyrics, mark, guessLanguage, toTranslate, align } from '../src/features/lyrics/text.js';

export const maxDuration = 30;

export const POST = guard(async (req) => {
  if (!sameSite(req)) return fail('origin', 403);
  const { id, text } = await req.json();
  const owner = isOwner(req);
  const track = owner && typeof text === 'string' ? { lyrics: text.slice(0, 40_000) } : isId(id) && await findTrack(id, (t) => owner || isOpen(t));
  if (!track) return fail('missing', 404);
  const lines = readLyrics(track.lyrics);
  const of = mark(lines);
  if (track.romaji?.of === of) return json(track.romaji);
  const list = toTranslate(lines);
  if (!list.length || (track.language || guessLanguage(track.lyrics)) !== 'ja') return fail('nothing');
  const made = { of, text: align(lines, await romajiOf(list)), hand: false };
  if (track.id) {
    await change((next) => {
      const row = next.tracks.find((t) => t.id === id);
      if (!row || row.romaji?.of === of || mark(readLyrics(row.lyrics)) !== of) return;
      row.romaji = made;
      row.updated_at = new Date(Date.parse(row.updated_at) + 1).toISOString();
    });
  }
  return json(made);
});
