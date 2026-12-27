// Lit le titre, l'artiste, l'album, la pochette et les paroles dans un MP3 ou un M4A.
const latin = new TextDecoder('windows-1252');
const utf8 = new TextDecoder('utf-8');

function text(bytes, encoding) {
  if (encoding === 0) {
    // Beaucoup de vieux fichiers annoncent du latin et contiennent de l'UTF-8.
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return latin.decode(bytes); }
  }
  if (encoding === 3) return utf8.decode(bytes);
  const little = encoding === 1 && bytes[0] === 0xff && bytes[1] === 0xfe;
  const bom = little || (bytes[0] === 0xfe && bytes[1] === 0xff);
  return new TextDecoder(little ? 'utf-16le' : 'utf-16be').decode(bom ? bytes.subarray(2) : bytes);
}
const clean = (s) => s.replace(/\0+$/, '').split('\0')[0].trim();

/** Position juste après la fin de la chaîne qui commence à `at`. */
function afterString(b, at, encoding) {
  if (encoding === 1 || encoding === 2) {
    for (let i = at; i + 1 < b.length; i += 2) if (!b[i] && !b[i + 1]) return i + 2;
  } else {
    for (let i = at; i < b.length; i++) if (!b[i]) return i + 1;
  }
  return b.length;
}
const unsync = (b) => b.filter((x, i) => !(x === 0 && b[i - 1] === 0xff));

function id3(b) {
  const out = {};
  const v = b[3];
  const synch = (o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
  const end = Math.min(10 + synch(6), b.length);
  let d = b.subarray(0, end);
  if (b[5] & 0x80 && v < 4) { d = new Uint8Array([...b.subarray(0, 10), ...unsync(b.subarray(10, end))]); }
  let p = 10;
  const be = (o, n) => { let x = 0; for (let i = 0; i < n; i++) x = x * 256 + d[o + i]; return x; };
  if (b[5] & 0x40) p += v === 4 ? synch(10) : be(10, 4) + 4;
  const [idLen, head] = v === 2 ? [3, 6] : [4, 10];
  while (p + head < d.length && d[p]) {
    const id = latin.decode(d.subarray(p, p + idLen));
    const size = v === 2 ? be(p + 3, 3) : v === 4 ? (d[p + 4] << 21) | (d[p + 5] << 14) | (d[p + 6] << 7) | d[p + 7] : be(p + 4, 4);
    if (!size || p + head + size > d.length) break;
    let f = d.subarray(p + head, p + head + size);
    if (v === 4) {
      if (d[p + 9] & 1) f = f.subarray(4);
      if (d[p + 9] & 2) f = unsync(f);
    }
    p += head + size;
    const e = f[0];
    const field = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album' }[id];
    if (field) out[field] = clean(text(f.subarray(1), e));
    else if ((id === 'TXXX' || id === 'TXX') && !out.lyrics) {
      // Certains logiciels rangent les paroles dans un champ libre.
      const at = afterString(f, 1, e);
      if (/^(unsynced ?)?(lyrics|uslt)/i.test(clean(text(f.subarray(1, at), e)))) out.lyrics = text(f.subarray(at), e).replace(/\0+$/, '').trim();
    } else if (id === 'USLT' || id === 'ULT') out.lyrics = text(f.subarray(afterString(f, 4, e)), e).replace(/\0+$/, '').trim();
    else if ((id === 'APIC' || id === 'PIC') && (!out.cover || f[1] !== undefined)) {
      let o;
      let mime;
      if (id === 'PIC') { mime = f[1] === 0x50 ? 'image/png' : 'image/jpeg'; o = 4; }
      else { o = afterString(f, 1, 0); mime = clean(latin.decode(f.subarray(1, o))) || 'image/jpeg'; }
      const front = f[o] === 3;
      const data = f.subarray(afterString(f, o + 1, e));
      if (front || !out.cover) out.cover = new Blob([data], { type: mime.includes('/') ? mime : `image/${mime}` });
    }
  }
  return out;
}

function mp4(b) {
  const out = {};
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const walk = (from, to, visit) => {
    for (let p = from; p + 8 <= to;) {
      let size = view.getUint32(p);
      let head = 8;
      if (size === 1) { size = Number(view.getBigUint64(p + 8)); head = 16; }
      if (size === 0) size = to - p;
      if (size < head || p + size > to) return;
      visit(latin.decode(b.subarray(p + 4, p + 8)), p + head, p + size);
      p += size;
    }
  };
  const NAMES = { '©nam': 'title', '©ART': 'artist', '©alb': 'album', '©lyr': 'lyrics' };
  walk(0, b.length, (n, s, e) => n === 'moov' && walk(s, e, (n2, s2, e2) => n2 === 'udta' && walk(s2, e2, (n3, s3, e3) => n3 === 'meta'
    && walk(s3 + 4, e3, (n4, s4, e4) => n4 === 'ilst' && walk(s4, e4, (key, s5, e5) => walk(s5, e5, (n6, s6, e6) => {
      if (n6 !== 'data') return;
      const data = b.subarray(s6 + 8, e6);
      if (NAMES[key]) out[NAMES[key]] = utf8.decode(data).trim();
      else if (key === 'covr' && !out.cover) out.cover = new Blob([data], { type: data[0] === 0x89 ? 'image/png' : 'image/jpeg' });
    }))))));
  return out;
}

export function fromName(name) {
  const base = name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const m = base.match(/^(?:\d{1,3}[\s.-]+)?(.+?)\s+[-–—]\s+(.+)$/);
  if (m && !/^\d+$/.test(m[1])) return { artist: m[1], title: m[2] };
  return { title: base.replace(/^\d{1,2}(?:\s*[.-]\s*|\s+)(?=\D)/, '') || base };
}

export function mimeOf(b, name) {
  const s = latin.decode(b.subarray(0, 12));
  if (s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'audio/mpeg';
  if (s.slice(4, 8) === 'ftyp') return 'audio/mp4';
  if (s.startsWith('fLaC')) return 'audio/flac';
  if (s.startsWith('OggS')) return 'audio/ogg';
  if (s.startsWith('RIFF')) return 'audio/wav';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';
  return /\.mp3$/i.test(name) ? 'audio/mpeg' : null;
}

export function readTags(buffer, name = '') {
  const b = new Uint8Array(buffer);
  let found = {};
  try {
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) found = id3(b);
    else if (latin.decode(b.subarray(4, 8)) === 'ftyp') found = mp4(b);
  } catch { /* étiquettes abîmées : on garde le nom du fichier */ }
  const guess = fromName(name);
  return {
    title: found.title || guess.title,
    artist: found.artist || (found.title ? '' : guess.artist) || '',
    album: found.album || '',
    lyrics: found.lyrics || '',
    cover: found.cover || null,
    mime: mimeOf(b, name),
  };
}
