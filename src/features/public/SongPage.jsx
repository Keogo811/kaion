// La page d'une chanson : celle qu'on partage.
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { genreLabel } from '../../shared/genres';
import { clock, titleParts } from '../../shared/format';
import { useStore, useOwner } from '../library/store';
import { useCover } from '../library/covers';
import { usePlayer, playList, toggle } from '../player/engine';
import Fleur from '../player/Fleur';
import Lyrics from '../lyrics/Lyrics';
import { guessLanguage } from '../lyrics/text';
import { Rivage, Shore } from '../player/Rive';
import { Tige, Flots } from './Showcase';
import { share } from './share';

export default function SongPage({ id, onQueue }) {
  const track = useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
  const all = useStore((s) => s.tracks);
  const owner = useOwner();
  const cover = useCover(track);
  const current = usePlayer((p) => p.id === id);
  const playing = usePlayer((p) => p.id === id && p.playing);
  const cued = usePlayer((p) => p.cued);
  if (!track) return <div className="vide"><p>{L('This song isn’t on the site, or no longer is.', 'Cette chanson n’est pas sur le site, ou n’y est plus.')}</p><a className="plein" href="#/">{L('See all songs', 'Voir toutes les chansons')}</a></div>;
  const ids = all.filter((t) => !t.deleted && (owner || t.kind === track.kind)).map((t) => t.id);
  const press = () => (current ? toggle() : playList(ids, id));
  if (!owner) {
    const [name] = titleParts(track.title);
    const video = track.source === 'youtube' && current && !cued;
    return (
      <Rivage as="article" main track={track} stage={video ? 'video' : 'fleur'} className={`ouverture chant${track.lyrics ? '' : ' muette'}`}>
        <div className="texte">{track.lyrics ? <Lyrics key={id} track={track} queue={ids} /> : (
          <><h1 lang={guessLanguage(name) === 'ja' ? 'ja' : undefined}>{name}</h1><p className="accroche">{[track.genre && genreLabel(track.genre), track.album].filter(Boolean).join(', ')}</p></>)}</div>
        <Tige track={track} onPlay={press} playing={playing} />
        <Shore track={track} ids={ids} />
        <Flots track={track} onQueue={onQueue} onPlay={!current && press} heading={track.lyrics ? 'h1' : 'h2'} />
      </Rivage>
    );
  }
  return (
    <article className="chanson" style={{ '--pochette': track.color || undefined }}>
      <header className="entete">
        <div className="fleur-page"><Fleur track={track} cover={cover} /></div>
        <h1>{track.title}</h1>
        <p>{[track.artist, track.album, track.genre && genreLabel(track.genre), track.duration && clock(track.duration)].filter(Boolean).join(', ')}</p>
        <div className="outils">
          <button type="button" className="plein" onClick={press}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : L('Play', 'Écouter')}</button>
          <button type="button" className="creux" onClick={() => share(track)}><Icon name="share" />{L('Share', 'Partager')}</button>
        </div>
      </header>
      {(owner || track.lyrics) && <Lyrics key={id} track={track} queue={ids} />}
    </article>
  );
}
