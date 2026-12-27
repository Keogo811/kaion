// Internet Archive : enregistrements publiés avec une licence libre.
import { reach, importLink } from './importer';
import { L } from '../../shared/lang';

const one = (x) => (Array.isArray(x) ? x[0] : x) || '';

export async function searchArchive(words) {
  const safe = words.replace(/[^\p{L}\p{N}\s'-]/gu, ' ').trim();
  if (!safe) return [];
  // Les livres audio et les émissions noient la musique : on les écarte.
  const talk = ['librivoxaudio', 'audio_bookspoetry', 'podcasts', 'audio_podcast', 'radioprograms', 'audio_news', 'audio_religion', 'radio-aporee-maps'].join(' OR ');
  const q = `(title:(${safe}) OR subject:(${safe}) OR creator:(${safe})) AND mediatype:audio AND licenseurl:* AND format:MP3`
    + ` AND NOT access-restricted-item:true AND NOT collection:(${talk})`;
  const fields = ['identifier', 'title', 'creator', 'year', 'licenseurl'].map((f) => `fl[]=${f}`).join('&');
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&${fields}&rows=40&output=json`;
  const { response } = await (await reach('json', url)).json();
  return response.docs.map((d) => ({ id: d.identifier, title: one(d.title), artist: one(d.creator), year: d.year, license: licenseName(one(d.licenseurl)) }));
}

export function licenseName(url) {
  if (/publicdomain|\/zero\//.test(url)) return L('Public domain', 'Domaine public');
  const m = url.match(/creativecommons\.org\/licenses\/([a-z-]+)/);
  return m ? `CC ${m[1].toUpperCase()}` : L('See the page for its licence', 'Licence sur la page');
}

const seconds = (l) => (l ? String(l).split(':').reduce((a, x) => a * 60 + Number(x), 0) : null);

export async function archiveFiles(id) {
  const data = await (await reach('json', `https://archive.org/metadata/${encodeURIComponent(id)}`)).json();
  // Un même morceau existe souvent en plusieurs qualités : une seule par original.
  const best = new Map();
  for (const f of data.files || []) {
    if (!/\.mp3$/i.test(f.name) || f.private === 'true') continue;
    const key = f.original || f.name;
    const root = key.replace(/\.\w+$/, '');
    const old = best.get(root);
    if (!old || (Number(f.size) > Number(old.size) && Number(f.size) < 20e6)) best.set(root, f);
  }
  return [...best.values()].map((f) => ({
    name: f.title || f.name.split('/').pop().replace(/\.mp3$/i, '').replace(/_/g, ' '),
    artist: one(f.creator) || one(f.artist) || one(data.metadata?.creator),
    album: one(data.metadata?.title),
    duration: seconds(f.length),
    url: `https://archive.org/download/${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`,
  }));
}

export const archiveJob = (item, f) => ({
  name: f.name,
  run: () => importLink(f.url, { title: f.name, artist: f.artist, album: f.album, origin: `https://archive.org/details/${item.id}` }),
});
