// L'accueil des visiteurs.
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { songs } from '../../shared/format';
import { useStore, load } from '../library/store';
import { useCover } from '../library/covers';
import { usePlayer, play, toggle } from '../player/engine';
import TrackList from '../library/TrackList';
import Fleur from '../player/Fleur';

function Hero() {
  const id = usePlayer((p) => p.id);
  const track = useStore((s) => s.tracks.find((t) => t.id === id));
  const playing = usePlayer((p) => p.playing);
  const cover = useCover(track);
  if (!track || track.source === 'youtube') return null;
  return (
    <section className="affiche" style={{ '--pochette': track.color || undefined }}>
      <Fleur track={track} cover={cover} />
      <div><h2><a href={`#/song/${track.id}`}>{track.title}</a></h2>
        <button type="button" className="plein" onClick={playing ? toggle : play}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : L('Play', 'Écouter')}</button></div>
    </section>
  );
}

export default function Showcase() {
  const tracks = useStore((s) => s.tracks);
  const playlists = useStore((s) => s.playlists);
  const failed = useStore((s) => s.failed);
  return (
    <>
      <Hero />
      <TrackList tracks={tracks} name="Kaion" from=""
        note={<p className="presentation">{L('Songs by Keogo. Each one grows its own flower, drawn from its sound.', 'Les chansons de Keogo. Chacune fait pousser sa fleur, dessinée par sa musique.')}</p>}
        empty={failed
          ? <div className="vide"><p>{L('The songs can’t be reached right now.', 'Les chansons sont injoignables pour le moment.')}</p><button type="button" className="plein" onClick={load}>{L('Try again', 'Réessayer')}</button></div>
          : <p className="vide">{L('The first songs will bloom here soon.', 'Les premières chansons fleuriront bientôt ici.')}</p>} />
      {playlists.length > 0 && (
        <section className="recueils"><h2>Playlists</h2>
          <ul className="index">{playlists.map((p) => <li key={p.id}><a href={`#/playlist/${p.id}`}><b>{p.name}</b><i>{songs(p.track_ids.length)}</i></a></li>)}</ul></section>
      )}
    </>
  );
}

export function PublicPlaylist({ id }) {
  const playlist = useStore((s) => s.playlists.find((p) => p.id === id));
  const all = useStore((s) => s.tracks);
  if (!playlist) return <p className="vide">{L('This playlist is no longer on the site.', 'Cette playlist n’est plus sur le site.')}</p>;
  const tracks = playlist.track_ids.map((t) => all.find((x) => x.id === t)).filter(Boolean);
  return <TrackList key={id} tracks={tracks} name={playlist.name} from={playlist.name} ordered empty={null}
    note={<p><a href="#/">{L('All songs', 'Toutes les chansons')}</a></p>} />;
}
