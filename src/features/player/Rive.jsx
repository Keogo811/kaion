// Les morceaux communs aux trois lecteurs : la scène du visiteur, le panneau et la petite barre.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { clock } from '../../shared/format';
import { usePlayer, player, play, toggle, step, seek, playList, toggleShuffle, cycleRepeat } from './engine';
import { useRivage } from './rivage';
import { speciesOf } from './couleurs';

/** Le trait de pinceau, reteint à la couleur de la chanson. */
const strokes = new Map();
function useStroke(color) {
  const [url, setUrl] = useState(strokes.get(color));
  useEffect(() => {
    if (strokes.has(color)) { setUrl(strokes.get(color)); return undefined; }
    let live = true;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.width, img.height];
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = color;
      g.fillRect(0, 0, c.width, c.height);
      strokes.set(color, `url(${c.toDataURL()})`);
      if (live) setUrl(strokes.get(color));
    };
    img.src = '/trait.webp';
    return () => { live = false; };
  }, [color]);
  return url;
}

/* Le morceau que l'on voit déjà en grand : la petite barre n'a pas à le répéter. */
let shown = null;
const watchers = new Set();
function show(id) { if (id !== shown) { shown = id; watchers.forEach((fn) => fn()); } }
export const useShown = () => useSyncExternalStore((fn) => { watchers.add(fn); return () => watchers.delete(fn); }, () => shown);

export function Rivage({ track, stage = '', as: Tag = 'section', main = false, className = '', children, ...rest }) {
  const host = useRef(null);
  const sea = useRef(null);
  useRivage(host, sea, track, stage);
  const { css } = speciesOf(track);
  const stroke = useStroke(css['--sang']);
  useEffect(() => {
    if (!main) return undefined;
    // Une vidéo doit rester visible en entier ; pour le reste, il suffit de voir la rive.
    const el = host.current.querySelector(stage === 'video' ? '.ecran' : '.rive');
    const eye = new IntersectionObserver(([e]) => show(e.intersectionRatio > (stage === 'video' ? 0.97 : 0.5) ? track.id : null), { threshold: [0, 0.5, 0.97, 1] });
    eye.observe(el);
    return () => { eye.disconnect(); show(null); };
  }, [main, stage, track.id]);
  return <Tag ref={host} className={`rivage ${className}`} {...rest} style={{ ...css, '--coup': stroke }}><canvas ref={sea} className="eau" aria-hidden="true" />{children}</Tag>;
}

/** La rive est la barre de lecture. Un vrai curseur la recouvre : souris, doigt et clavier marchent tout seuls. */
export function Shore({ track, ids }) {
  const mine = usePlayer((p) => p.id === track.id);
  const time = usePlayer((p) => (p.id === track.id ? Math.floor(p.time) : 0));
  const duration = usePlayer((p) => (p.id === track.id ? p.duration : 0)) || track.duration || 0;
  const go = (to) => { if (!mine && ids) playList(ids, track.id); seek(to); };
  return (
    <div className="rive">
      <input type="range" min="0" max={Math.floor(duration) || 1} value={time} aria-label={L(`Position in ${track.title}`, `Position dans ${track.title}`)}
        aria-valuetext={L(`${clock(time)} of ${clock(duration)}`, `${clock(time)} sur ${clock(duration)}`)}
        onChange={(e) => go(Number(e.target.value))} onClick={() => { if (player().cued) play(); }} />
    </div>
  );
}
export function Time({ track }) {
  const time = usePlayer((p) => (p.id === track.id ? Math.floor(p.time) : 0));
  const duration = usePlayer((p) => (p.id === track.id ? p.duration : 0)) || track.duration || 0;
  return <span className="duree">{clock(time)}{duration > 0 && ` / ${clock(duration)}`}</span>;
}

const REPEAT = { off: ['Repeat off', 'Répétition désactivée'], all: ['Repeating the list', 'Toute la liste en boucle'], one: ['Repeating this song', 'Ce morceau en boucle'] };
export function Commands({ children }) {
  const playing = usePlayer((p) => p.playing);
  const waiting = usePlayer((p) => p.waiting);
  const shuffle = usePlayer((p) => p.shuffle);
  const repeat = usePlayer((p) => p.repeat);
  return (
    <div className="commandes">
      <button type="button" className="ico hasard" aria-pressed={shuffle} aria-label={L('Shuffle', 'Lecture mélangée')} onClick={toggleShuffle}><Icon name="shuffle" /></button>
      <button type="button" className="ico" aria-label={L('Previous', 'Précédent')} onClick={() => step(-1)}><Icon name="prev" /></button>
      <button type="button" className={`grand${waiting ? ' charge' : ''}`} aria-label={playing ? 'Pause' : L('Play', 'Lecture')} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} /></button>
      <button type="button" className="ico" aria-label={L('Next', 'Suivant')} onClick={() => step(1)}><Icon name="next" /></button>
      <button type="button" className="ico boucle" aria-pressed={repeat !== 'off'} aria-label={L(...REPEAT[repeat])} title={L(...REPEAT[repeat])} onClick={cycleRepeat}><Icon name="repeat" />{repeat === 'one' && <sup>1</sup>}</button>
      {children}
    </div>
  );
}
