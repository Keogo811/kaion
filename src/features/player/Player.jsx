import { useEffect, useMemo, useRef, useState } from 'react';
import { L, getLang } from '../../shared/lang';
import Icon from '../../shared/Icon';
import Sortable from '../../shared/Sortable';
import { clock } from '../../shared/format';
import { useStore, useOwner, editTrack, getState } from '../library/store';
import Lyrics from '../lyrics/Lyrics';
import { share } from '../public/share';
import { useCover } from '../library/covers';
import { Vignette } from '../library/TrackRow';
import { usePlayer, toggle, step, seek, toggleShuffle, cycleRepeat, setVolume, jump, unqueue, moveQueue, sleep } from './engine';
import Fleur from './Fleur';

const useCurrent = () => {
  const id = usePlayer((p) => p.id);
  return useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
};

function Progress({ title }) {
  const time = usePlayer((p) => Math.floor(p.time));
  const duration = usePlayer((p) => p.duration);
  return (
    <div className="temps">
      <time>{clock(time)}</time>
      <input type="range" min="0" max={Math.floor(duration) || 1} value={time} aria-label={L(`Position in ${title}`, `Position dans ${title}`)} aria-valuetext={L(`${clock(time)} of ${clock(duration)}`, `${clock(time)} sur ${clock(duration)}`)}
        style={{ '--fait': `${duration ? (time / duration) * 100 : 0}%` }} onChange={(e) => seek(Number(e.target.value))} />
      <time>{clock(duration)}</time>
    </div>
  );
}

function Queue() {
  const queue = usePlayer((p) => p.queue);
  const index = usePlayer((p) => p.index);
  const tracks = useStore((s) => s.tracks);
  const by = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const start = Math.max(0, index);
  const items = queue.slice(start, start + 100);
  return (
    <Sortable className="file" items={items} keyOf={(id, i) => `${id}${i}`} onMove={(a, b) => moveQueue(a + start, b + start)}>
      {(id, i, handle) => {
        const t = by.get(id);
        if (!t || t.deleted) return null;
        return (
          <div className={`rang${i === 0 ? ' la' : ''}`}>
            {handle}
            <button type="button" className="nom" onClick={() => jump(i + start)}><Vignette track={t} /><span className="noms"><b>{t.title}</b><i>{t.artist}</i></span></button>
            {i > 0 && <button type="button" className="ico" aria-label={L(`Remove ${t.title} from the queue`, `Retirer ${t.title} de la file`)} onClick={() => unqueue(i + start)}><Icon name="close" /></button>}
          </div>
        );
      }}
    </Sortable>
  );
}

function Sleep() {
  const at = usePlayer((p) => p.sleepAt);
  const end = usePlayer((p) => p.sleepEnd);
  return (
    <div className="veille">
      <p>{end ? L('The music will stop at the end of this song.', 'La musique s’arrêtera à la fin de ce morceau.') : at ? L('The music will stop at ', 'La musique s’arrêtera à ') + new Date(at).toLocaleTimeString(getLang() === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : L('Stop the music in…', 'Arrêter la musique dans…')}</p>
      <div>{[15, 30, 45, 60, 90].map((m) => <button type="button" className="creux" key={m} onClick={() => sleep(m)}>{m} min</button>)}
        <button type="button" className="creux" onClick={() => sleep('end')}>{L('End of the song', 'Fin du morceau')}</button>
        {(at || end) && <button type="button" className="creux" onClick={() => sleep(null)}>{L('Cancel', 'Annuler')}</button>}</div>
    </div>
  );
}

const REPEAT = { off: ['Repeat off', 'Répétition désactivée'], all: ['Repeating the list', 'Toute la liste en boucle'], one: ['Repeating this song', 'Ce morceau en boucle'] };

export function Panel({ open, onClose }) {
  const owner = useOwner();
  const track = useCurrent();
  const cover = useCover(track);
  const playing = usePlayer((p) => p.playing);
  const waiting = usePlayer((p) => p.waiting);
  const shuffle = usePlayer((p) => p.shuffle);
  const repeat = usePlayer((p) => p.repeat);
  const volume = usePlayer((p) => p.volume);
  const asleep = usePlayer((p) => Boolean(p.sleepAt || p.sleepEnd));
  const from = usePlayer((p) => p.from);
  const [tab, setTab] = useState(null);
  const pick = (t) => setTab(tab === t ? null : t);
  const pull = useRef(null);
  const cued = usePlayer((p) => p.cued);
  const yt = track?.source === 'youtube' && !cued; // avant la première lecture, la fleur accueille
  const words = owner || track?.lyrics;
  return (
    <aside className={`ecoute ${track?.kind === 'loved' ? 'loved' : 'mine'}${open ? ' ouverte' : ''}${tab ? ' avec' : ''}${yt ? ' video' : ''}`} style={{ '--pochette': track?.color || (track?.kind === 'loved' ? '#4a330c' : undefined) }} aria-label={L('Now playing', 'Lecture en cours')}>
      <header onPointerDown={(e) => { pull.current = e.clientY; }} onPointerUp={(e) => { if (pull.current !== null && e.clientY - pull.current > 50) onClose(); pull.current = null; }}>
        <button type="button" className="ico fermer" aria-label={L('Close the player', 'Réduire le lecteur')} onClick={onClose}><Icon name="down" /></button>
        <p>{track ? from : ''}</p>
      </header>
      {!track ? (
        <div className="attente"><Fleur track={{ id: 'kaion', title: 'K' }} interactive={false} /><p>{L('Pick a song and its flower will open here.', 'Choisis un morceau, sa fleur s’ouvrira ici.')}</p></div>
      ) : (
        <>
          <div className="scene">{yt ? <div className="ecran" data-youtube="" /> : <Fleur track={track} cover={cover} />}</div>
          <div className="titre">
            <div><h2>{track.title}</h2><p>{track.artist || (yt ? 'YouTube' : (owner ? L('Unknown artist', 'Artiste inconnu') : '\u00a0'))}</p></div>
            {owner ? <button type="button" className={`ico coeurs${track.favorite ? ' oui' : ''}`} aria-pressed={track.favorite} aria-label={L('Favourite', 'Favori')} onClick={() => editTrack(track.id, { favorite: !track.favorite })}><Icon name="heart" fill={track.favorite} /></button>
              : <button type="button" className="ico" aria-label={L('Share this song', 'Partager ce morceau')} onClick={() => share(track)}><Icon name="share" /></button>}
          </div>
          <Progress title={track.title} />
          <div className="commandes">
            <button type="button" className="ico" aria-pressed={shuffle} aria-label={L('Shuffle', 'Lecture mélangée')} onClick={toggleShuffle}><Icon name="shuffle" /></button>
            <button type="button" className="ico" aria-label={L('Previous', 'Précédent')} onClick={() => step(-1)}><Icon name="prev" /></button>
            <button type="button" className={`grand${waiting ? ' charge' : ''}`} aria-label={playing ? 'Pause' : L('Play', 'Lecture')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} /></button>
            <button type="button" className="ico" aria-label={L('Next', 'Suivant')} onClick={() => step(1)}><Icon name="next" /></button>
            <button type="button" className="ico" aria-pressed={repeat !== 'off'} aria-label={L(...REPEAT[repeat])} title={L(...REPEAT[repeat])} onClick={cycleRepeat}><Icon name="repeat" />{repeat === 'one' && <sup>1</sup>}</button>
          </div>
          <div className="onglets">
            {words && <button type="button" aria-expanded={tab === 'words'} onClick={() => pick('words')}><Icon name="words" />{L('Lyrics', 'Paroles')}</button>}
            <button type="button" aria-expanded={tab === 'queue'} onClick={() => pick('queue')}><Icon name="list" />{L('Queue', 'File')}</button>
            <button type="button" aria-expanded={tab === 'sleep'} className={asleep ? 'actif' : undefined} onClick={() => pick('sleep')}><Icon name="moon" />{L('Sleep', 'Veille')}</button>
            <label className="volume"><Icon name="volume" /><input type="range" min="0" max="1" step="0.02" value={volume} aria-label="Volume" style={{ '--fait': `${volume * 100}%` }} onChange={(e) => setVolume(Number(e.target.value))} /></label>
          </div>
          {tab && (tab !== 'words' || words) && <div className="tiroir">{tab === 'words' ? <Lyrics key={track.id} track={track} /> : tab === 'queue' ? <Queue /> : <Sleep />}</div>}
        </>
      )}
    </aside>
  );
}

function Ring() {
  const at = usePlayer((p) => (p.duration ? Math.round((p.time / p.duration) * 200) / 200 : 0));
  return <svg viewBox="0 0 40 40" className="anneau" aria-hidden="true"><circle cx="20" cy="20" r="18.500" /><circle cx="20" cy="20" r="18.500" pathLength="1" strokeDasharray={`${at} 1`} /></svg>;
}
export function MiniPlayer({ onOpen }) {
  const track = useCurrent();
  const playing = usePlayer((p) => p.playing);
  const cued = usePlayer((p) => p.cued);
  if (!track || cued) return null;
  return (
    <div className={`mini${track.source === 'youtube' ? ' video' : ''}`} style={{ '--pochette': track.color || undefined }}>
      {track.source === 'youtube' && <div className="ecran" data-youtube="" />}
      <button type="button" className="ouvrir" onClick={onOpen} aria-label={L(`Open the player: ${track.title}`, `Ouvrir le lecteur : ${track.title}`)}>
        <span className="rond"><Ring /><Vignette track={track} /></span><span className="noms"><b>{track.title}</b><i>{track.artist}</i></span></button>
      <button type="button" className="ico" aria-label={playing ? 'Pause' : L('Play', 'Lecture')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} /></button>
      <button type="button" className="ico" aria-label={L('Next', 'Suivant')} onClick={() => step(1)}><Icon name="next" /></button>
    </div>
  );
}

/** Le lecteur YouTube ne change jamais de place dans la page (sinon il redémarre) : il se pose sur l'emplacement visible. */
export function YouTubeStage() {
  const box = useRef(null);
  const id = usePlayer((p) => p.id);
  const active = useStore(() => getState().tracks.find((t) => t.id === id)?.source === 'youtube');
  useEffect(() => {
    const el = box.current;
    if (!active) { el.style.visibility = 'hidden'; return undefined; }
    let frame;
    let was = '';
    const place = () => {
      frame = requestAnimationFrame(place);
      const spot = [...document.querySelectorAll('[data-youtube]')].find((s) => {
        const r = s.getBoundingClientRect();
        // Dans la page, la vidéo doit être vue en entier ; sinon elle passe dans le petit lecteur.
        if (s.closest('.page')) return r.width && !document.querySelector('.lecteur-ouvert') && r.top > -16 && r.bottom < innerHeight;
        return r.width && r.top < innerHeight - 40 && getComputedStyle(s).visibility !== 'hidden';
      });
      if (!spot) { if (was) { el.style.visibility = 'hidden'; was = ''; } return; }
      const r = spot.getBoundingClientRect();
      const now = `${r.left}|${r.top}|${r.width}|${r.height}`;
      if (now === was) return;
      was = now;
      Object.assign(el.style, { visibility: 'visible', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [active, id]);
  return <div id="youtube" ref={box} style={{ visibility: 'hidden' }} />;
}
