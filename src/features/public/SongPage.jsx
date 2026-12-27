// La page d'une chanson : celle qu'on partage.
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { genreLabel } from '../../shared/genres';
import { clock } from '../../shared/format';
import { useStore, useOwner } from '../library/store';
import { useCover } from '../library/covers';
import { usePlayer, playList, toggle } from '../player/engine';
import Fleur from '../player/Fleur';
import Lyrics from '../lyrics/Lyrics';
import { share } from './share';

export default function SongPage({ id }) {
  const track = useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
  const all = useStore((s) => s.tracks);
  const owner = useOwner();
  const cover = useCover(track);
  const current = usePlayer((p) => p.id === id);
  const playing = usePlayer((p) => p.id === id && p.playing);
  if (!track) return <div className="vide"><p>{L('This song isn’t on the site, or no longer is.', 'Cette chanson n’est pas sur le site, ou n’y est plus.')}</p><a className="plein" href="#/">{L('See all songs', 'Voir toutes les chansons')}</a></div>;
  const ids = all.filter((t) => !t.deleted && (owner || t.kind === track.kind)).map((t) => t.id);
  return (
    <article className="chanson" style={{ '--pochette': track.color || undefined }}>
      <header className="entete">
        <div className="fleur-page"><Fleur track={track} cover={cover} /></div>
        <h1>{track.title}</h1>
        <p>{[track.artist, track.album, track.genre && genreLabel(track.genre), track.duration && clock(track.duration)].filter(Boolean).join(', ')}</p>
        <div className="outils">
          <button type="button" className="plein" onClick={() => (current ? toggle() : playList(ids, id))}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : L('Play', 'Écouter')}</button>
          <button type="button" className="creux" onClick={() => share(track)}><Icon name="share" />{L('Share', 'Partager')}</button>
        </div>
      </header>
      {(owner || track.lyrics) && <Lyrics key={id} track={track} queue={ids} />}
    </article>
  );
}
