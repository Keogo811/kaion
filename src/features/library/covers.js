// Pochettes : celle de l'appareil, sinon celle en ligne (puis gardée sur l'appareil).
import { useEffect, useState } from 'react';
import * as idb from '../../shared/idb';
import { download, coverUrlOf } from '../../shared/api';
import { isOwner } from './store';

const cache = new Map(); // id + version -> promesse d'adresse
const version = (t) => `${t.id}|${t.cover_path || ''}|${t.cover_stamp || ''}`;

export function coverUrl(t) {
  if (t.source === 'youtube' && !t.cover_path && !t.cover_local) return Promise.resolve(`https://i.ytimg.com/vi/${t.youtube_id}/hqdefault.jpg`);
  if (!t.cover_path && !t.cover_local) return Promise.resolve(null);
  if (!isOwner()) return Promise.resolve(coverUrlOf(t));
  const key = version(t);
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      let blob = await idb.get('covers', t.id);
      if (!blob && t.cover_path) {
        blob = await download(t.id, 'cover');
        await idb.put('covers', t.id, blob);
      }
      return blob ? URL.createObjectURL(blob) : null;
    })().catch(() => { cache.delete(key); return null; }));
  }
  return cache.get(key);
}

export function useCover(t) {
  const [url, setUrl] = useState(null);
  const key = t ? version(t) : '';
  useEffect(() => {
    let live = true;
    setUrl(null);
    if (t) coverUrl(t).then((u) => live && setUrl(u));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return url;
}
