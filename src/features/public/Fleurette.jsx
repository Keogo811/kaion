// Une petite fleur du jardin : elle éclot en arrivant à l'écran, s'ouvre au survol, vibre si on l'écoute.
import { useEffect, useMemo, useRef } from 'react';
import { initial } from '../../shared/format';
import { useCover } from '../library/covers';
import { player } from '../player/engine';
import { sense, spring } from '../player/vibration';
import { paint, shapeOf, speciesOf } from '../player/dessin';

const ease = (x) => 1 - (1 - x) ** 3;

export default function Fleurette({ track, order = 0 }) {
  const canvas = useRef(null);
  const cover = useCover(track);
  const shape = useMemo(() => shapeOf(track, 60), [track.id, track.peaks]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = speciesOf(track);

  useEffect(() => {
    const c = canvas.current;
    const host = c.closest('.plante');
    const ctx = c.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [seen, near, wake, frame, last, open, clock, grown] = [false, false, 0, 0, 0, still ? 0.8 : 0, 0, still];
    const petals = spring(open, 6);
    const tick = (now) => {
      frame = 0;
      if (!seen || !c.width) return;
      const mine = player().id === track.id;
      const live = mine && player().playing;
      const awake = live || (mine && sense(now).awake);
      const slow = awake && now - last < 24;
      if (!slow) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        if (!grown) {
          const x = Math.max(0, Math.min(1, (now - wake) / 1100));
          open = 0.8 * ease(x);
          grown = x === 1;
          petals.set(open);
        } else open = petals.to(live || near ? 1 : 0.8, dt, live || near ? 6 : 2.6);
        if (!still && (awake || near)) clock += dt;
        const f = awake && !still ? sense(now) : null;
        const pale = getComputedStyle(c).getPropertyValue('--texte').trim();
        paint(ctx, c.width, {
          shape, open, clock, colors, pale, fine: 16, rest: 0.5, weight: 1.5,
          at: mine ? sense(now).at : 0, ...(f ? { bands: f.bands, bass: f.bass, kick: f.kick, near: f.flow } : {}),
        });
      }
      // On ne redessine que ce qui bouge.
      if (awake || near || !grown || Math.abs(open - 0.8) > 0.004) run();
    };
    const run = () => { if (!frame) frame = requestAnimationFrame(tick); };
    const eye = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) { if (!wake) wake = performance.now() + (order % 8) * 70; last = 0; run(); }
    }, { rootMargin: '40px' });
    eye.observe(c);
    const size = new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = c.height = Math.round(e.contentRect.width * dpr);
      run();
    });
    size.observe(c);
    const enter = () => { near = true; last = 0; run(); };
    const leave = () => { near = false; run(); };
    const names = [['pointerenter', enter], ['pointerleave', leave], ['focusin', enter], ['focusout', leave]];
    names.forEach(([n, fn]) => host?.addEventListener(n, fn));
    // Le thème ou le morceau change : une image suffit, la boucle repart d'elle-même si besoin.
    const poke = () => run();
    addEventListener('kaion:redraw', poke);
    return () => {
      cancelAnimationFrame(frame);
      eye.disconnect();
      size.disconnect();
      names.forEach(([n, fn]) => host?.removeEventListener(n, fn));
      removeEventListener('kaion:redraw', poke);
    };
  }, [track.id, shape, colors]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span className="fleurette">
      <canvas ref={canvas} aria-hidden="true" />
      <span className="coeur" style={{ background: track.color || undefined }}>{cover ? <img src={cover} alt="" loading="lazy" draggable="false" /> : <span aria-hidden="true">{initial(track.title)}</span>}</span>
    </span>
  );
}
