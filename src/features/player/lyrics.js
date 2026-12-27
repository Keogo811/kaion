// Paroles minutées, au format LRC : [01:23.40] au début des lignes.
const STAMP = /\[(\d{1,2}):(\d{2}(?:[.:]\d{1,3})?)\]/g;
export function parseLyrics(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    const marks = [...raw.matchAll(STAMP)];
    const words = raw.replace(STAMP, '').trim();
    marks.forEach((m) => lines.push({ at: Number(m[1]) * 60 + Number(m[2].replace(':', '.')), words }));
  }
  return lines.length ? lines.sort((a, b) => a.at - b.at) : null;
}
