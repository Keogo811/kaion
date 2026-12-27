// Tout ce qui concerne le texte des paroles. Utilisé par le site et par le serveur.
const STAMP = /\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g;
const META = /^\[(ar|ti|al|by|offset|length|re|ve|au|la):.*\]$/i;
const SECTION = /^[[(【].{1,60}[\])】]$/; // [Chorus], (Verse 2)…

/** Paroles en lignes : { at, words, section }. `at` est null sans minutage. */
export function readLyrics(text) {
  const lines = [];
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    if (META.test(raw.trim())) continue;
    const marks = [...raw.matchAll(STAMP)];
    const words = raw.replace(STAMP, '').trim();
    const line = { at: null, words, section: SECTION.test(words) };
    if (marks.length) marks.forEach((m) => lines.push({ ...line, at: Number(m[1]) * 60 + Number(m[2].replace(':', '.')) }));
    else lines.push(line);
  }
  while (lines.length && !lines[0].words && lines[0].at === null) lines.shift();
  while (lines.length && !lines.at(-1).words && lines.at(-1).at === null) lines.pop();
  // Les refrains écrits avec plusieurs repères reviennent à leur place.
  if (lines.length && lines.every((l) => l.at !== null)) lines.sort((a, b) => a.at - b.at);
  return lines;
}
export const isTimed = (lines) => lines.some((l) => l.at !== null);
export const stamp = (s) => `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]`;
export const writeLyrics = (lines) => lines.map((l) => (l.at === null ? '' : stamp(l.at)) + l.words).join('\n');

/** La ligne chantée à cet instant (-1 avant la première). */
export function lineAt(lines, time) {
  let now = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i].at !== null && lines[i].at <= time) now = i;
  return now;
}

/** Empreinte courte : dit si une traduction correspond encore aux paroles. */
export function mark(lines) {
  let h = 5381;
  for (const c of lines.map((l) => l.words).join('\n')) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}

const COMMON = {
  en: 'the and you i to a of my in is it me that we on your for be with are all no this when but so what from',
  fr: 'le la les de et je tu un une des est dans que qui pas mon ma ne sur pour nous vous il elle au du ce se mes plus où',
  es: 'el la los de y que en un una mi no te por con para es se tu lo las del yo como más si me quiero',
  de: 'der die das und ich du nicht ist ein eine in zu den mit es wir sie auf im mein dich mir für von wenn was',
  it: 'il la che di e non un una per mi ti sei con sono io tu nel come più le gli questo mia del',
  pt: 'o a que de e não um uma eu você em meu para com se do da na no te mais por os minha',
};
export function guessLanguage(text) {
  const s = String(text).replace(STAMP, '');
  const n = (re) => (s.match(re) || []).length;
  const letters = n(/\p{L}/gu) || 1;
  if (n(/[\u3040-\u30ff]/g) / letters > 0.08) return 'ja';
  if (n(/[\uac00-\ud7af]/g) / letters > 0.2) return 'ko';
  if (n(/[\u4e00-\u9fff]/g) / letters > 0.3) return 'zh';
  if (n(/[\u0400-\u04ff]/g) / letters > 0.3) return /[іїєґ]/i.test(s) ? 'uk' : 'ru';
  if (n(/[\u0600-\u06ff]/g) / letters > 0.3) return /[پچژگ]/.test(s) ? 'fa' : 'ar';
  if (n(/[\u0370-\u03ff]/g) / letters > 0.3) return 'el';
  const words = s.toLowerCase().match(/\p{L}+/gu) || [];
  let best = ['en', 0];
  for (const [lang, list] of Object.entries(COMMON)) {
    const set = new Set(list.split(' '));
    const score = words.filter((w) => set.has(w)).length;
    if (score > best[1]) best = [lang, score];
  }
  return best[0];
}

/** Lignes à traduire : ni vides, ni titres de section, sans répéter les refrains. */
export function toTranslate(lines) {
  return [...new Set(lines.filter((l) => l.words && !l.section).map((l) => l.words))];
}
/** Remet chaque traduction en face de sa ligne. */
export function align(lines, pairs) {
  return lines.map((l) => (l.words && !l.section ? (pairs.get(l.words) || '').replace(/\n/g, ' ') : '')).join('\n');
}

const bytes = (s) => new TextEncoder().encode(s).length;
/** Traduction par MyMemory, par paquets de moins de 500 octets. */
export async function translateOnline(list, from, to, ask = fetch) {
  const pairs = new Map();
  const send = async (group) => {
    const url = `https://api.mymemory.translated.net/get?langpair=${from}|${to}&q=${encodeURIComponent(group.join('\n'))}`;
    const res = await ask(url);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || Number(data.responseStatus) !== 200) throw new Error(data.quotaFinished || res.status === 429 || Number(data.responseStatus) === 429 ? 'quota' : 'translate');
    const out = String(data.responseData.translatedText).split('\n').map((s) => s.trim());
    if (out.length === group.length) group.forEach((w, i) => pairs.set(w, out[i]));
    else if (group.length > 1) for (const w of group) await send([w]);
    else pairs.set(group[0], out.join(' '));
  };
  let group = [];
  for (const line of list) {
    if (bytes(line) > 480) { if (group.length) await send(group); group = []; await send([line.slice(0, 150)]); continue; }
    if (group.length && bytes([...group, line].join('\n')) > 480) { await send(group); group = []; }
    group.push(line);
  }
  if (group.length) await send(group);
  return pairs;
}
