// Ce que voit un visiteur : deux salles, et dans chacune un jardin où chaque chanson est une fleur.
import { useEffect, useMemo, useState } from 'react';
import Icon from '../../shared/Icon';
import { L, useLang, setLang } from '../../shared/lang';
import { length, plain, songs, titleParts } from '../../shared/format';
import { genreLabel } from '../../shared/genres';
import { useStore, setPref, load } from '../library/store';
import { useCover } from '../library/covers';
import { usePlayer, player, play, playList, shuffleList, toggle, cue } from '../player/engine';
import TrackList from '../library/TrackList';
import Fleur from '../player/Fleur';
import Cadre from '../player/Cadre';
import { speciesOf } from '../player/couleurs';
import { Rivage, Shore, Time, Commands } from '../player/Rive';
import { Volume } from '../player/Player';
import { guessLanguage } from '../lyrics/text';
import { share } from './share';
import Fleurette from './Fleurette';

export const roomOf = (t) => (t?.kind === 'loved' ? 'loved' : 'mine');
const path = (room) => (room === 'loved' ? '#/loved' : '#/');

/** En haut de chaque page : les deux salles, la langue. On n'est jamais coincé. */
export function Sign({ room, ink }) {
  const lang = useLang();
  const tracks = useStore((s) => s.tracks);
  const dark = useStore((s) => s.prefs.theme) !== 'jour';
  const count = (r) => tracks.filter((t) => roomOf(t) === r).length;
  const loved = count('loved');
  const door = (r, label, n) => <a href={path(r)} className={`porte ${r}`} aria-current={room === r ? 'page' : undefined}><span>{label}</span>{n > 0 && <sup>{n}</sup>}</a>;
  return (
    <header className={`enseigne${ink ? ' encre' : ''}`}>
      {!room && <a href="#/" className="nom">Kaion</a>}
      <nav className="salles" aria-label={L('Rooms', 'Salles')}>
        {door('mine', L('My songs', 'Mes chansons'), count('mine'))}
        {(loved > 0 || room === 'loved') && door('loved', L('Songs I love', 'Chansons que j’aime'), loved)}
      </nav>
      <p>
        {room && <button type="button" className="lien" onClick={() => setPref({ theme: dark ? 'jour' : 'nuit' })}>{dark ? L('Day', 'Jour') : L('Night', 'Nuit')}</button>}
        <button type="button" className="lien" lang={lang === 'en' ? 'fr' : 'en'} onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}>{lang === 'en' ? 'Français' : 'English'}</button>
      </p>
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

const NOBODY = { id: 'kaion', title: 'K' };

/** Le titre au ras de l'eau, et les commandes. La même chose sur l'accueil et sur la page d'une chanson. */
export function Flots({ track, onQueue, onPlay, heading: H = 'h2', link }) {
  const [name, reading] = titleParts(track.title);
  return (
    <div className="flots">
      <div className="dit">
        <H lang={guessLanguage(name) === 'ja' ? 'ja' : undefined}>{link ? <a href={`#/song/${track.id}`}>{name}</a> : name}</H>
        <p>{reading && <b>{reading}</b>}<span>{track.artist}{track.artist ? ', ' : ''}<Time track={track} /></span>
          {track.lyrics && <a className="lien vers-paroles" href={`#/song/${track.id}`} onClick={link ? undefined : (e) => { e.preventDefault(); document.querySelector('.chant .texte')?.scrollIntoView({ behavior: 'smooth' }); }}>{L('Lyrics', 'Paroles')}</a>}</p>
        {track.source === 'youtube' && !track.motion_path && <p className="remarque">{L('YouTube doesn’t let a site read its sound, so this flower follows an imagined rhythm, not the music.', 'YouTube ne laisse pas un site lire son son : cette fleur suit un rythme imaginé, pas la musique.')}</p>}
      </div>
      {onPlay ? (
        // Une autre chanson joue : ses commandes sont dans la petite barre, ici on propose celle-ci.
        <p className="gestes">
          <button type="button" className="trait" onClick={onPlay}>{L('Listen', 'Écouter')}</button>
          <button type="button" className="ico" aria-label={L('Share this song', 'Partager ce morceau')} onClick={() => share(track)}><Icon name="share" /></button>
        </p>
      ) : (
        <Commands>
          <button type="button" className="ico" aria-label={L('Queue and sleep timer', 'File d’attente et minuterie')} onClick={onQueue}><Icon name="list" /></button>
          <button type="button" className="ico" aria-label={L('Share this song', 'Partager ce morceau')} onClick={() => share(track)}><Icon name="share" /></button>
          <Volume />
        </Commands>
      )}
    </div>
  );
}

/** La fleur, avec son bouton au cœur ; ou la vidéo, une fois lancée. */
export function Tige({ track, onPlay, playing }) {
  const cover = useCover(track);
  const waiting = usePlayer((p) => p.id === track.id && p.waiting);
  const video = usePlayer((p) => track.source === 'youtube' && p.id === track.id && !p.cued);
  if (video) return <div className="tige"><Cadre key={track.id} track={track} /></div>;
  return (
    <div className={`tige${playing ? ' joue' : ''}${waiting ? ' attend' : ''}`}><Fleur track={track} cover={cover} interactive={Boolean(onPlay)} />
      {onPlay && <button type="button" className="lancer" aria-label={playing ? 'Pause' : L(`Play ${track.title}`, `Écouter ${track.title}`)} onClick={onPlay}><i><Icon name={playing ? 'pause' : 'play'} /></i></button>}
    </div>
  );
}

/** L'accueil : la rive, la nuit. */
function Scene({ room, tracks, onQueue }) {
  const id = usePlayer((p) => p.id);
  const found = useStore((s) => s.tracks.find((t) => t.id === id));
  const playing = usePlayer((p) => p.playing);
  const cued = usePlayer((p) => p.cued);
  const track = found || NOBODY;
  const ids = tracks.map((t) => t.id);
  const video = track.source === 'youtube' && !cued;
  const press = playing ? toggle : play;
  return (
    <Rivage main={Boolean(found)} track={found ? track : { ...NOBODY, kind: room }} stage={video ? 'video' : found ? 'fleur' : 'vide'} className="ouverture">
      <div className="mot">
        <h1>Kaion</h1>
        <p className="accroche">{room === 'loved'
          ? <>{L('The songs Keogo loves,', 'Les chansons que Keogo aime,')} <mark>{L('from every kind.', 'de tous les genres.')}</mark></>
          : <>{L('Songs by Keogo.', 'Les chansons de Keogo.')} <mark>{L('Each one grows its own flower.', 'Chacune fait pousser sa fleur.')}</mark></>}</p>
        {found && (
          <p className="gestes">
            <button type="button" className="trait" onClick={press}>{playing ? L('Pause', 'Mettre en pause') : L('Listen', 'Écouter')}</button>
            <button type="button" className="lien" onClick={() => document.getElementById('jardin')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{L(`See all ${songs(tracks.length)}`, `Voir les ${songs(tracks.length)}`)}</button>
          </p>
        )}
      </div>
      <Tige track={track} onPlay={found && press} playing={playing} />
      <ul className="bouquet">{tracks.slice(0, 4).map((t, i) => {
        const [name, reading] = titleParts(t.title);
        return (
          <li key={t.id} style={speciesOf(t).css}><button type="button" aria-pressed={t.id === id} onClick={() => (t.id === id ? press() : playList(ids, t.id))}>
            <Fleurette track={t} order={i} /><span><b>{name}</b><i>{reading || t.artist}</i></span></button></li>
        );
      })}</ul>
      <Shore track={track} />
      {found ? <Flots track={track} onQueue={onQueue} link /> : <div className="flots" />}
    </Rivage>
  );
}

function Plant({ track, order, ids, wide }) {
  const current = usePlayer((p) => p.id === track.id && !p.cued);
  const playing = usePlayer((p) => p.id === track.id && p.playing);
  const go = () => (current ? toggle() : playList(ids, track.id));
  const [name, reading] = titleParts(track.title);
  const verb = playing ? L('Pause', 'Mettre en pause') : L('Play', 'Écouter');
  return (
    <li className={`plante ${roomOf(track)}${current ? ' actuelle' : ''}${wide ? ' grande' : ''}`} style={{ '--rang': order % 12, ...speciesOf(track).css }}>
      <button type="button" className="cueillir" onClick={go} aria-label={`${verb} ${track.title}${track.artist ? `, ${track.artist}` : ''}`}>
        <Fleurette track={track} order={order} />
        <span className="signe" aria-hidden="true"><Icon name={playing ? 'pause' : 'play'} /></span>
      </button>
      <div className="legende">
        <a href={`#/song/${track.id}`}><b>{name}</b></a>
        {wide && reading && <em>{reading}</em>}
        <i>{track.artist}</i>
        {wide && track.genre && <small>{genreLabel(track.genre)}</small>}
        {track.lyrics && <a className="lien" href={`#/song/${track.id}`}>{L('Lyrics', 'Paroles')}</a>}
      </div>
    </li>
  );
}

export default function Showcase({ room, onQueue }) {
  useLang();
  const every = useStore((s) => s.tracks);
  const playlists = useStore((s) => s.playlists);
  const failed = useStore((s) => s.failed);
  const ready = useStore((s) => s.ready);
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
      <Scene room={room} tracks={tracks} onQueue={onQueue} />
      <header className="accueil" id="jardin">
        <h2>{room === 'loved' ? L('Songs I love', 'Chansons que j’aime') : L('My songs', 'Mes chansons')}</h2>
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
      {ready && !tracks.length && (failed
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
