// La fleur du morceau : un lycoris dont chaque étamine est un instant de la musique.
// Elle s'ouvre quand le son joue, vibre avec lui, rougit à mesure qu'on avance, et sert de barre de lecture.
import { useEffect, useMemo, useRef } from 'react';
import { initial } from '../../shared/format';
import { player, seek } from './engine';
import { sense, spring, useVibration } from './vibration';
import { paint, shapeOf, speciesOf } from './dessin';

const TAU = Math.PI * 2;
const COUNT = 108;

/** `mood` : une référence { open, kick } quand la fleur suit autre chose que la musique. */
export default function Fleur({ track, cover, interactive = true, mood }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const heart = useRef(null);
  const shape = useMemo(() => shapeOf(track, COUNT), [track.id, track.peaks]); // eslint-disable-line react-hooks/exhaustive-deps
  const colors = speciesOf(track);
  useVibration();

  useEffect(() => {
    const c = canvas.current;
    const ctx = c.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const petals = spring(still ? 0.62 : 0.04, 3);
    let open = petals.value;
    let clock = 0;
    let frame;
    let last = performance.now();
    let drawn = 0;
    let cost = 4;
    let key = '';
    let waves = [];
    let pollen = [];
    let pale = '#eadfcd';
    const size = new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = Math.round(e.contentRect.width * dpr);
      c.height = Math.round(e.contentRect.height * dpr);
      pale = getComputedStyle(c).getPropertyValue('--os').trim() || pale;
      key = '';
    });
    size.observe(c);

    function draw(now) {
      frame = requestAnimationFrame(draw);
      const mine = player().id === track.id;
      const f = sense(now);
      const live = mine && f.live;
      const awake = mine && f.awake; // le son s'est arrêté, la fleur finit de vibrer
      // Au repos, elle respire à petite vitesse ; sur un appareil lent, une image sur deux.
      const wait = awake || mood || waves.length || pollen.length || Math.abs(open - 0.62) > 0.01 ? (cost > 9 ? 30 : 0) : 60;
      if (!c.width || now - drawn < wait) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      drawn = now;
      const at = mine ? f.at : 0;
      open = petals.to(mood ? mood.current.open : live ? 1 : 0.62, dt, live ? 5 : mood ? 4 : 1.75);
      if (!still) clock += dt * (mine ? 0.8 + 0.2 * f.flow : 0.8);
      const next = `${at.toFixed(4)}|${open.toFixed(3)}|${c.width}`;
      if (still && next === key) return;
      key = next;
      const begin = performance.now();
      paint(ctx, c.width, { shape, at, open, clock, colors, pale, ...(awake && !still ? { bands: f.bands, bass: f.bass, kick: f.kick, near: f.flow } : mood ? { kick: (mood.current.kick *= Math.exp(-dt * 6)) } : {}) });
      if (!still) breathe(ctx, c.width / 1000, dt, live ? f : null);
      if (heart.current) heart.current.style.transform = awake && !still ? `scale(${(1 + 0.085 * f.kick + 0.03 * f.bass).toFixed(4)})` : '';
      cost += (performance.now() - begin - cost) * 0.05;
    }

    /** Une onde à chaque coup grave, un peu de pollen quand les aigus brillent. */
    function breathe(g, u, dt, f) {
      if (f?.hit > 0.22 && waves.length < 5) waves.push({ r: 200, a: 0.5 * f.hit });
      if (f && pollen.length < 38 && Math.random() < (f.bands[9] + f.bands[10]) * dt * 11) {
        const a = Math.random() * TAU;
        pollen.push({ a, r: 400, v: 26 + Math.random() * 34, life: 1, s: 2.4 + Math.random() * 3, w: Math.random() * TAU });
      }
      if (!waves.length && !pollen.length) return;
      g.save();
      g.translate(500 * u, 500 * u);
      g.strokeStyle = colors.tip;
      waves = waves.filter((w) => {
        w.r += dt * 330;
        w.a *= Math.exp(-dt * 2.6);
        g.globalAlpha = w.a;
        g.lineWidth = 2.4 * u;
        g.beginPath();
        g.arc(0, 0, w.r * u, 0, TAU);
        g.stroke();
        return w.r < 492 && w.a > 0.02;
      });
      g.fillStyle = colors.tip;
      pollen = pollen.filter((p) => {
        p.r += p.v * dt;
        p.a += Math.sin(clock * 1.4 + p.w) * dt * 0.12;
        p.life -= dt * 0.55;
        g.globalAlpha = Math.max(0, Math.sin(Math.PI * Math.min(1, p.life))) * 0.8;
        g.beginPath();
        g.arc(Math.cos(p.a) * p.r * u, Math.sin(p.a) * p.r * u, p.s * u, 0, TAU);
        g.fill();
        return p.life > 0 && p.r < 494;
      });
      g.restore();
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); size.disconnect(); };
  }, [track.id, shape, colors]);

  // Toucher la couronne = aller à cet instant ; on peut aussi glisser autour.
  const drag = useRef(false);
  const point = (e, begin) => {
    const r = box.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    if (begin && Math.hypot(x, y) < 0.225) return false;
    const { duration, id } = player();
    if (id === track.id && duration) seek(((Math.atan2(y, x) + Math.PI / 2 + TAU) % TAU) / TAU * duration);
    return true;
  };

  return (
    <div className="fleur" ref={box}
      onPointerDown={interactive ? (e) => { if (point(e, true)) { drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); } } : undefined}
      onPointerMove={interactive ? (e) => { if (drag.current) point(e); } : undefined}
      onPointerUp={() => { drag.current = false; }} onPointerCancel={() => { drag.current = false; }}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="coeur" ref={heart}>{cover ? <img src={cover} alt="" draggable="false" /> : <span aria-hidden="true">{initial(track.title)}</span>}</div>
    </div>
  );
}
