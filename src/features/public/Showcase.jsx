// Ce que voit un visiteur : deux salles, et dans chacune un jardin où chaque chanson est une fleur.
import { useEffect, useMemo, useState } from 'react';
import Icon from '../../shared/Icon';
import { L, useLang, setLang } from '../../shared/lang';
import { length, plain, songs } from '../../shared/format';
import { genreLabel } from '../../shared/genres';
import { useStore, setPref, load } from '../library/store';
import { useCover } from '../library/covers';
import { usePlayer, player, play, playList, shuffleList, toggle, cue } from '../player/engine';
import TrackList from '../library/TrackList';
import Fleur from '../player/Fleur';
import Fleurette from './Fleurette';

export const roomOf = (t) => (t?.kind === 'loved' ? 'loved' : 'mine');
const path = (room) => (room === 'loved' ? '#/loved' : '#/');

/** En haut de chaque page : le nom, les deux salles, la langue. On n'est jamais coincé. */
export function Sign({ room }) {
  const lang = useLang();
  const tracks = useStore((s) => s.tracks);
  const theme = useStore((s) => s.prefs.theme);
  const dark = theme === 'nuit' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const count = (r) => tracks.filter((t) => roomOf(t) === r).length;
  const loved = count('loved');
  const door = (r, label, n) => <a href={path(r)} className={`porte ${r}`} aria-current={room === r ? 'page' : undefined}><span>{label}</span>{n > 0 && <sup>{n}</sup>}</a>;
  return (
    <header className="enseigne">
      <div className="ligne-haute">
        <a href="#/" className="nom">Kaion</a>
        <button type="button" className="lien" onClick={() => setPref({ theme: dark ? 'jour' : 'nuit' })}>{dark ? L('Day', 'Jour') : L('Night', 'Nuit')}</button>
        <button type="button" className="lien" lang={lang === 'en' ? 'fr' : 'en'} onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}>{lang === 'en' ? 'Français' : 'English'}</button>
      </div>
      <nav className={`salles${room ? '' : ' petites'}`} aria-label={L('Rooms', 'Salles')}>
        {door('mine', L('My songs', 'Mes chansons'), count('mine'))}
        {(loved > 0 || room === 'loved') && door('loved', L('Songs I love', 'Chansons que j’aime'), loved)}
      </nav>
    </header>
  );
}

export function Foot() {
  return (
    <footer className="bandeau">
      <a href="https://keogo811.github.io/portfolio/">{L('About Keogo', 'Qui est Keogo')}</a>
      <a href="#/owner">{L('Owner', 'Propriétaire')}</a>
    </footer>
  );
}

function Hero() {
  const id = usePlayer((p) => p.id);
  const track = useStore((s) => s.tracks.find((t) => t.id === id));
  const playing = usePlayer((p) => p.playing);
  const cued = usePlayer((p) => p.cued);
  const cover = useCover(track);
  if (!track) return null;
  return (
    <section className="affiche" style={{ '--pochette': track.color || undefined }}>
      {track.source === 'youtube' && !cued ? <div className="ecran" data-youtube="" /> : <Fleur track={track} cover={cover} />}
      <div><h2><a href={`#/song/${track.id}`}>{track.title}</a></h2>
        <button type="button" className="plein" onClick={playing ? toggle : play}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Pause' : L('Play', 'Écouter')}</button></div>
    </section>
  );
}

function Plant({ track, order, ids, wide }) {
  const current = usePlayer((p) => p.id === track.id && !p.cued);
  const playing = usePlayer((p) => p.id === track.id && p.playing);
  const go = () => (current ? toggle() : playList(ids, track.id));
  const verb = playing ? L('Pause', 'Mettre en pause') : L('Play', 'Écouter');
  return (
    <li className={`plante ${roomOf(track)}${current ? ' actuelle' : ''}${wide ? ' grande' : ''}`} style={{ '--rang': order % 12 }}>
      <button type="button" className="cueillir" onClick={go} aria-label={`${verb} ${track.title}${track.artist ? `, ${track.artist}` : ''}`}>
        <Fleurette track={track} order={order} />
        <span className="signe" aria-hidden="true"><Icon name={playing ? 'pause' : 'play'} /></span>
      </button>
      <div className="legende">
        <a href={`#/song/${track.id}`}><b>{track.title}</b></a>
        <i>{track.artist}</i>
        {wide && track.genre && <small>{genreLabel(track.genre)}</small>}
        {track.lyrics && <a className="lien" href={`#/song/${track.id}`}>{L('Lyrics', 'Paroles')}</a>}
      </div>
    </li>
  );
}

export default function Showcase({ room }) {
  useLang();
  const every = useStore((s) => s.tracks);
  const playlists = useStore((s) => s.playlists);
  const failed = useStore((s) => s.failed);
  const theme = useStore((s) => s.prefs.theme);
  const id = usePlayer((p) => p.id);
  const playing = usePlayer((p) => p.playing);
  const [genre, setGenre] = useState(null);
  const [words, setWords] = useState('');
  const tracks = useMemo(() => every.filter((t) => roomOf(t) === room), [every, room]);
  useEffect(() => { dispatchEvent(new Event('kaion:redraw')); }, [theme, id, playing]);

  // En entrant dans une salle, sa première fleur se présente, sauf si une musique joue déjà.
  useEffect(() => {
    if (!tracks.length || player().playing || (!player().cued && player().id)) return;
    if (!tracks.some((t) => t.id === player().id)) cue(tracks.map((t) => t.id));
  }, [tracks]);

  const beds = useMemo(() => {
    const by = new Map();
    tracks.forEach((t) => by.set(t.genre || '', [...(by.get(t.genre || '') || []), t]));
    return [...by].sort((a, b) => (a[0] === '') - (b[0] === '') || b[1].length - a[1].length);
  }, [tracks]);
  const parts = plain(words).split(/\s+/).filter(Boolean);
  const match = (t) => (genre === null || (t.genre || '') === genre) && parts.every((p) => plain(`${t.title} ${t.artist} ${t.album} ${genreLabel(t.genre || '')} ${(t.tags || []).join(' ')}`).includes(p));
  const shown = beds.map(([g, list]) => [g, list.filter(match)]).filter(([, list]) => list.length);
  const ids = shown.flatMap(([, list]) => list.map((t) => t.id));
  const time = tracks.reduce((s, t) => s + (t.duration || 0), 0);
  const lists = playlists.filter((p) => p.track_ids.some((x) => tracks.some((t) => t.id === x)));
  const wide = tracks.length <= 4;
  let order = 0;

  return (
    <div className={`salle ${room}`} key={room}>
      <Hero />
      <header className="accueil">
        <h1 className="cache">{room === 'loved' ? L('Songs I love', 'Chansons que j’aime') : L('My songs', 'Mes chansons')}</h1>
        <p className="presentation">{room === 'loved'
          ? L('Music by other artists that Keogo loves, from every kind.', 'La musique d’autres artistes que Keogo aime, de tous les genres.')
          : L('Songs made by Keogo. Each one grows its own flower, drawn from its sound.', 'Les chansons faites par Keogo. Chacune fait pousser sa fleur, dessinée par sa musique.')}</p>
        {tracks.length > 0 && (
          <div className="outils">
            <button type="button" className="plein" onClick={() => playList(ids)}><Icon name="play" />{L('Play all', 'Tout écouter')}</button>
            {tracks.length > 2 && <button type="button" className="creux" onClick={() => shuffleList(ids)}><Icon name="shuffle" />{L('Shuffle', 'Mélanger')}</button>}
            <span className="compte">{songs(tracks.length)}{time ? `, ${length(time)}` : ''}</span>
          </div>
        )}
      </header>
      {!wide && (beds.length > 1 || tracks.length > 8) && (
        <div className="genres">
          {beds.length > 1 && (
            <div role="group" aria-label={L('Filter by genre', 'Filtrer par genre')}>
              <button type="button" aria-pressed={genre === null} onClick={() => setGenre(null)}>{L('All', 'Tout')}</button>
              {beds.map(([g, list]) => <button type="button" key={g} aria-pressed={genre === g} onClick={() => setGenre(genre === g ? null : g)}>{g ? genreLabel(g) : L('Others', 'Autres')}<sup>{list.length}</sup></button>)}
            </div>
          )}
          {tracks.length > 8 && <label className="recherche"><Icon name="search" /><span className="cache">{L('Search', 'Chercher')}</span><input id="recherche" type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder={L('Title or artist', 'Titre ou artiste')} /></label>}
        </div>
      )}
      <div className="massifs">{(wide && shown.length ? [['', shown.flatMap(([, l]) => l)]] : shown).map(([g, list]) => (
        <section key={g} className={`massif${wide || shown.length === 1 ? ' plein-large' : ''}`} style={{ '--n': Math.max(1, list.length) }}>
          {!wide && beds.length > 1 && genre === null && <h2>{g ? genreLabel(g) : L('Others', 'Autres')}</h2>}
          <ul className={`jardin${wide ? ' peu' : ''}`}>{list.map((t) => <Plant key={t.id} track={t} order={order++} ids={ids} wide={wide} />)}</ul>
        </section>
      ))}</div>
      {tracks.length > 0 && !shown.length && <p className="rien">{L('Nothing matches this search.', 'Rien ne correspond à cette recherche.')}</p>}
      {!tracks.length && (failed
        ? <div className="vide"><p>{L('The songs can’t be reached right now.', 'Les chansons sont injoignables pour le moment.')}</p><button type="button" className="plein" onClick={load}>{L('Try again', 'Réessayer')}</button></div>
        : <p className="vide">{L('The first songs will bloom here soon.', 'Les premières chansons fleuriront bientôt ici.')}</p>)}
      {lists.length > 0 && (
        <section className="recueils"><h2>Playlists</h2>
          <ul className="index">{lists.map((p) => <li key={p.id}><a href={`#/playlist/${p.id}`}><b>{p.name}</b><i>{songs(p.track_ids.length)}</i></a></li>)}</ul></section>
      )}
    </div>
  );
}

export function PublicPlaylist({ id }) {
  const playlist = useStore((s) => s.playlists.find((p) => p.id === id));
  const all = useStore((s) => s.tracks);
  if (!playlist) return <p className="vide">{L('This playlist is no longer on the site.', 'Cette playlist n’est plus sur le site.')}</p>;
  const tracks = playlist.track_ids.map((t) => all.find((x) => x.id === t)).filter(Boolean);
  return <TrackList key={id} tracks={tracks} name={playlist.name} from={playlist.name} ordered empty={null} />;
}
