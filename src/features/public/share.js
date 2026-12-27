import { L } from '../../shared/lang';
import { toast } from '../library/store';

export async function share(track) {
  const url = `${location.origin}/#/song/${track.id}`;
  const touch = matchMedia('(pointer: coarse)').matches;
  try {
    if (touch && navigator.share) await navigator.share({ title: track.title, url });
    else { await navigator.clipboard.writeText(url); toast(L('Link copied.', 'Lien copié.')); }
  } catch (e) { if (e.name !== 'AbortError') toast(url); }
}
