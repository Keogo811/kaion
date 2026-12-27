// La fleur du morceau : un lycoris dont chaque étamine est un instant de la musique.
// Elle s'ouvre quand le son joue, rougit à mesure qu'on avance, et sert de barre de lecture.
import { useEffect, useMemo, useRef } from 'react';
import { player, seek } from './engine';
import { levels } from '../import/analyse';

const TAU = Math.PI * 2;
const COUNT = 108;

/** Relief de remplacement (YouTube, fichier illisible) : toujours le même pour un morceau donné. */
function invented(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Uint8Array.from({ length: COUNT }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return 90 + 60 * Math.sin(i / 7 + (seed.charCodeAt(0) % 9)) + ((h >>> 24) / 255) * 80;
  });
}
function shorten(data) {
  const out = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const a = Math.floor((i * data.length) / COUNT);
    const b = Math.max(a + 1, Math.floor(((i + 1) * data.length) / COUNT));
    let s = 0;
    for (let k = a; k < b; k++) s += data[k] || 0;
    out[i] = s / (b - a) / 255;
  }
  const max = Math.max(...out, 0.01);
  const min = Math.min(...out);
  return out.map((x) => 0.12 + 0.88 * ((x - min) / (max - min || 1)) ** 1.15);
}

export default function Fleur({ track, cover, interactive = true }) {
  const box = useRef(null);
  const canvas = useRef(null);
  const data = useMemo(() => levels(track.peaks) || invented(track.id), [track.id, track.peaks]);
  const shape = useMemo(() => shorten(data), [data]);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let open = still ? 1 : 0.25;
    let beat = 0;
    let frame;
    let last = 0;
    let clock = 0;
    let key = '';
    const size = new ResizeObserver(([e]) => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = Math.round(e.contentRect.width * dpr);
      c.height = Math.round(e.contentRect.height * dpr);
      key = '';
    });
    size.observe(c);

    function draw(now) {
      frame = requestAnimationFrame(draw);
      if (now - last < 30 || !c.width) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { playing, time, duration, id } = player();
      const mine = id === track.id;
      const live = mine && playing;
      const at = mine && duration ? time / duration : 0;
      open += ((live ? 1 : 0.62) - open) * Math.min(1, dt * 3);
      const level = live ? (data[Math.floor(at * data.length)] || 0) / 255 : 0;
      beat += (level - beat) * Math.min(1, dt * 9);
      if (live && !still) clock += dt;
      // Rien ne bouge : inutile de redessiner (batterie du téléphone).
      const next = `${at.toFixed(4)}|${open.toFixed(3)}|${beat.toFixed(3)}|${clock.toFixed(2)}`;
      if (next === key) return;
      key = next;
      paint(at, still ? 0 : beat);
    }

    function paint(at, pulse) {
      const S = c.width;
      const u = S / 1000;
      ctx.clearRect(0, 0, S, S);
      ctx.save();
      ctx.translate(S / 2, S / 2);
      const styles = getComputedStyle(c);
      const red = styles.getPropertyValue('--braise').trim();
      const pale = styles.getPropertyValue('--os').trim();
      const deep = styles.getPropertyValue('--sang').trim();

      // Six pétales étroits, ondulés, qui s'enroulent vers l'arrière quand la fleur s'ouvre.
      for (let p = 0; p < 6; p++) {
        const a0 = (p / 6) * TAU + 0.3 + Math.sin(clock * 0.35 + p) * 0.02;
        const reach = (250 + 205 * open + 14 * pulse + 16 * Math.sin(p * 2.3)) * u;
        const N = 40;
        const left = [];
        const right = [];
        const spine = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          // La nervure part droite puis tourne ; la pointe revient vers le cœur.
          const r = 190 * u + (reach - 190 * u) * (Math.sin(t * (1.1 + 0.95 * open)) / Math.sin(Math.min(Math.PI / 2, 1.1 + 0.95 * open)));
          const a = a0 - open * 0.62 * t ** 1.7;
          const w = 33 * u * Math.sin(Math.PI * t ** 0.72) ** 0.8 + 1.5 * u;
          const ruffle = 1 + 0.2 * Math.sin(t * 34 + p * 1.7);
          const nx = -Math.sin(a);
          const ny = Math.cos(a);
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          spine.push([x, y]);
          left.push([x + nx * w * ruffle, y + ny * w * ruffle]);
          right.push([x - nx * w * (2 - ruffle), y - ny * w * (2 - ruffle)]);
        }
        const g = ctx.createRadialGradient(0, 0, 190 * u, 0, 0, reach);
        g.addColorStop(0, deep);
        g.addColorStop(0.6, red);
        g.addColorStop(1, '#ff8a80');
        const line = (pts) => pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.globalAlpha = 0.5 + 0.32 * open;
        ctx.fillStyle = g;
        ctx.beginPath();
        line([...left, ...right.reverse()]);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = deep;
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        line(spine);
        ctx.stroke();
      }

      // Les étamines : une par tranche du morceau, dans le sens des aiguilles d'une montre.
      const root = 232 * u;
      ctx.lineCap = 'round';
      for (let i = 0; i < COUNT; i++) {
        const t = (i + 0.5) / COUNT;
        const a = t * TAU - Math.PI / 2;
        const near = Math.max(0, 1 - Math.abs(t - at) * 26);
        const h = (52 + 188 * shape[i]) * (0.42 + 0.58 * open) * (1 + 0.1 * pulse + 0.13 * near) * u;
        const curl = (0.17 + 0.13 * shape[i]) * open + Math.sin(clock * 0.9 + i * 0.5) * 0.008;
        const played = t <= at;
        const [cx, cy, sx, sy] = [Math.cos(a), Math.sin(a), Math.cos(a + curl), Math.sin(a + curl)];
        const tip = root + h;
        ctx.strokeStyle = played ? '#ff5a5f' : pale;
        ctx.fillStyle = ctx.strokeStyle;
        ctx.globalAlpha = played ? 1 : 0.42;
        ctx.lineWidth = (played ? 4.2 : 3) * u;
        ctx.beginPath();
        ctx.moveTo(cx * root, cy * root);
        ctx.quadraticCurveTo(cx * (root + h * 0.72), cy * (root + h * 0.72), sx * tip, sy * tip);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(sx * tip, sy * tip, (played ? 9 : 6.4) * u, 4 * u, a + curl + 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); size.disconnect(); };
  }, [track.id, data, shape]);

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
      <div className="coeur">{cover ? <img src={cover} alt="" draggable="false" /> : <span aria-hidden="true">{(track.title.match(/[\p{L}\p{N}]/u) || ['K'])[0].toUpperCase()}</span>}</div>
    </div>
  );
}
