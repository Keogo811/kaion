import { useEffect, useMemo, useRef, useState } from 'react';
import { L, getLang } from '../../shared/lang';
import Icon from '../../shared/Icon';
import Sortable from '../../shared/Sortable';
import { useStore, useOwner, editTrack, getState } from '../library/store';
import Lyrics from '../lyrics/Lyrics';
import { share } from '../public/share';
import { useCover } from '../library/covers';
import { Vignette } from '../library/TrackRow';
import { usePlayer, toggle, step, setVolume, jump, unqueue, moveQueue, sleep } from './engine';
import Cadre from './Cadre';
import { sense } from './vibration';
import { Rivage, Shore, Time, Commands, useShown } from './Rive';
import Fleur from './Fleur';

const useCurrent = () => {
  const id = usePlayer((p) => p.id);
  return useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
};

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

export function Volume() {
  const volume = usePlayer((p) => p.volume);
  return <label className="volume"><Icon name="volume" /><input type="range" min="0" max="1" step="0.02" value={volume} aria-label="Volume" style={{ '--fait': `${volume * 100}%` }} onChange={(e) => setVolume(Number(e.target.value))} /></label>;
}

const NOBODY = { id: 'kaion', title: 'K' };
export function Panel({ open, start, onClose }) {
  const owner = useOwner();
  const track = useCurrent();
  const cover = useCover(track);
  const asleep = usePlayer((p) => Boolean(p.sleepAt || p.sleepEnd));
  const from = usePlayer((p) => p.from);
  const [tab, setTab] = useState(null);
  useEffect(() => { if (open && start) setTab(start); }, [open, start]);
  const pick = (t) => setTab(tab === t ? null : t);
  const pull = useRef(null);
  const cued = usePlayer((p) => p.cued);
  const yt = track?.source === 'youtube' && !cued; // avant la première lecture, la fleur accueille
  const words = owner || track?.lyrics;
  return (
    <Rivage as="aside" track={track || NOBODY} stage={`${yt ? 'video' : 'fleur'}${track ? '' : ' vide'}`} className={`ecoute${open ? ' ouverte' : ''}${tab ? ' avec' : ''}${yt ? ' video' : ''}`} aria-label={L('Now playing', 'Lecture en cours')}>
      <header onPointerDown={(e) => { pull.current = e.clientY; }} onPointerUp={(e) => { if (pull.current !== null && e.clientY - pull.current > 50) onClose(); pull.current = null; }}>
        <button type="button" className="ico fermer" aria-label={L('Close the player', 'Réduire le lecteur')} onClick={onClose}><Icon name="down" /></button>
        <p>{track ? from : ''}</p>
      </header>
      {!track ? (
        <div className="attente"><Fleur track={NOBODY} interactive={false} /><p>{L('Pick a song and its flower will open here.', 'Choisis un morceau, sa fleur s’ouvrira ici.')}</p></div>
      ) : (
        <>
          <div className="scene">{yt ? <Cadre key={track.id} track={track} /> : <Fleur track={track} cover={cover} />}</div>
          <Shore track={track} />
          <div className="titre">
            <div><h2>{track.title}</h2><p>{track.artist || (yt ? 'YouTube' : (owner ? L('Unknown artist', 'Artiste inconnu') : ''))} <Time track={track} /></p></div>
            {owner ? <button type="button" className={`ico coeurs${track.favorite ? ' oui' : ''}`} aria-pressed={track.favorite} aria-label={L('Favourite', 'Favori')} onClick={() => editTrack(track.id, { favorite: !track.favorite })}><Icon name="heart" fill={track.favorite} /></button>
              : <button type="button" className="ico" aria-label={L('Share this song', 'Partager ce morceau')} onClick={() => share(track)}><Icon name="share" /></button>}
          </div>
          <Commands />
          <div className="onglets">
            {words && <button type="button" aria-expanded={tab === 'words'} onClick={() => pick('words')}><Icon name="words" />{L('Lyrics', 'Paroles')}</button>}
            <button type="button" aria-expanded={tab === 'queue'} onClick={() => pick('queue')}><Icon name="list" />{L('Queue', 'File')}</button>
            <button type="button" aria-expanded={tab === 'sleep'} className={asleep ? 'actif' : undefined} onClick={() => pick('sleep')}><Icon name="moon" />{L('Sleep', 'Veille')}</button>
            <Volume />
          </div>
          {tab && (tab !== 'words' || words) && <div className="tiroir">{tab === 'words' ? <Lyrics key={track.id} track={track} /> : tab === 'queue' ? <Queue /> : <Sleep />}</div>}
        </>
      )}
    </Rivage>
  );
}

/** La petite barre : la rive continue quand on quitte la scène. */
export function MiniPlayer({ onOpen }) {
  const track = useCurrent();
  const playing = usePlayer((p) => p.playing);
  const cued = usePlayer((p) => p.cued);
  const shown = useShown();
  if (!track || cued || shown === track.id) return null;
  const yt = track.source === 'youtube';
  return (
    <Rivage as="div" track={track} stage="barre" className={`mini${yt ? ' video' : ''}`}>
      {yt && <Cadre key={track.id} track={track} />}
      <Shore track={track} />
      <div className="barre">
        <button type="button" className="ouvrir" onClick={() => onOpen(track)} aria-label={L(`Open the player: ${track.title}`, `Ouvrir le lecteur : ${track.title}`)}>
          <Vignette track={track} /><span className="noms"><b>{track.title}</b><i>{track.artist} <Time track={track} /></i></span></button>
        <button type="button" className="ico avant" aria-label={L('Previous', 'Précédent')} onClick={() => step(-1)}><Icon name="prev" /></button>
        <button type="button" className="ico" aria-label={playing ? 'Pause' : L('Play', 'Lecture')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} /></button>
        <button type="button" className="ico" aria-label={L('Next', 'Suivant')} onClick={() => step(1)}><Icon name="next" /></button>
      </div>
    </Rivage>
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
    let place = null;
    let glide;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const follow = (now) => {
      frame = requestAnimationFrame(follow);
      // Dans l'ordre : le lecteur ouvert, la page si la vidéo y est vue en entier, sinon la petite barre.
      const box = (sel) => { const s = document.querySelector(`${sel} [data-youtube]`); const r = s?.getBoundingClientRect(); return r?.width && getComputedStyle(s).visibility !== 'hidden' ? [s, r] : null; };
      const inPage = box('.page');
      const spot = (box('.ecoute') || (inPage && inPage[1].top > -16 && inPage[1].bottom < innerHeight ? inPage : null) || box('.mini'))?.[0];
      if (!spot) { if (was) { el.style.visibility = 'hidden'; was = ''; place = null; } return; }
      if (!still) el.style.transform = `scale(${(1 + 0.012 * sense(now).kick).toFixed(4)})`; // l'écran bat avec les graves
      const r = spot.getBoundingClientRect();
      const next = `${r.left}|${r.top}|${r.width}|${r.height}`;
      if (next === was) return;
      if (place && place !== spot && !still) {
        // D'un emplacement à l'autre, la vidéo glisse au lieu de sauter.
        el.classList.add('glisse');
        clearTimeout(glide);
        glide = setTimeout(() => el.classList.remove('glisse'), 520);
      } else if (!place && !still) {
        // Première apparition : le cœur rond de la fleur s'ouvre en écran.
        const round = r.height / 2;
        el.animate([{ clipPath: `inset(0 ${r.width / 2 - round}px round ${round}px)`, opacity: 0 }, { opacity: 1, offset: 0.35 }, { clipPath: 'inset(0 0 round 14px)', opacity: 1 }], { duration: 1300, easing: 'cubic-bezier(.16,1,.3,1)' });
      }
      place = spot;
      was = next;
      Object.assign(el.style, { visibility: 'visible', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    follow(performance.now());
    return () => { cancelAnimationFrame(frame); clearTimeout(glide); el.classList.remove('glisse'); };
  }, [active, id]);
  return <div id="youtube" ref={box} style={{ visibility: 'hidden' }} />;
}
