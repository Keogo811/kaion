// La vidéo YouTube fleurit : une fois lancée, le cœur rond de la fleur s'ouvre en écran,
// et les étamines poussent tout autour. La vidéo elle-même n'est jamais couverte.
import { useEffect, useMemo, useRef } from 'react';
import { player } from './engine';
import { sense, spring, useVibration } from './vibration';
import { shapeOf, speciesOf } from './dessin';
import { useCover } from '../library/covers';

const TAU = Math.PI * 2;
const PETALS = [0.045, 0.17, 0.3, 0.42, 0.545, 0.67, 0.8, 0.92];
const ease = (x) => 1 - (1 - x) ** 4;

/** Un point du contour arrondi (t de 0 à 1, départ en haut au milieu), et la direction qui sort du cadre. */
export function edge(t, w, h, r) {
  const [a, b] = [w / 2 - r, h / 2 - r];
  const arc = (Math.PI / 2) * r;
  const total = 4 * (a + b + arc);
  let d = (((t % 1) + 1) % 1) * total;
  const turn = (cx, cy, from) => { const x = from + d / r; return [cx + Math.cos(x) * r, cy + Math.sin(x) * r, Math.cos(x), Math.sin(x)]; };
  if (d < a) return [d, -h / 2, 0, -1];
  d -= a; if (d < arc) return turn(a, -b, -Math.PI / 2);
  d -= arc; if (d < 2 * b) return [w / 2, -b + d, 1, 0];
  d -= 2 * b; if (d < arc) return turn(a, b, 0);
  d -= arc; if (d < 2 * a) return [a - d, h / 2, 0, 1];
  d -= 2 * a; if (d < arc) return turn(-a, b, Math.PI / 2);
  d -= arc; if (d < 2 * b) return [-w / 2, b - d, -1, 0];
  d -= 2 * b; if (d < arc) return turn(-a, -b, Math.PI);
  return [-a + d - arc, -h / 2, 0, -1];
}

export default function Cadre({ track }) {
  const canvas = useRef(null);
  const cover = useCover(track);
  const poster = useRef(null);
  const colors = speciesOf(track);
  const shape = useMemo(() => shapeOf(track, 240), [track.id, track.peaks]); // eslint-disable-line react-hooks/exhaustive-deps
  useVibration();

  useEffect(() => {
    poster.current = null;
    if (!cover) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (live) poster.current = img;
    };
    img.src = cover;
    return () => { live = false; };
  }, [cover]);

  useEffect(() => {
    const c = canvas.current;
    const g = c.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [W, H, M, P, D, count] = [0, 0, 0, 0, 1, 0]; // écran, longueur des étamines, marge du dessin, finesse, nombre d'étamines
    let [frame, last, born, clock, open, key] = [0, performance.now(), 0, 0, still ? 0.8 : 0, ''];
    let [waves, dust] = [[], []];
    const petals = spring(open, 3);
    let halo = null;
    /** L'image de la vidéo, floue, étalée derrière le cadre : elle éclaire la nuit autour d'elle. */
    const light = (img) => {
      halo = document.createElement('canvas');
      [halo.width, halo.height] = [160, 100];
      const [x, y] = [(160 * P) / (W + 2 * P), (100 * P) / (H + 2 * P)];
      const h = halo.getContext('2d');
      h.filter = `blur(${(Math.min(x, y) / 2.3).toFixed(1)}px) saturate(1.8)`;
      h.drawImage(img, 0, img.height * 0.125, img.width, img.height * 0.75, x, y, 160 - 2 * x, 100 - 2 * y);
    };
    const size = new ResizeObserver(() => {
      const r = c.parentElement.getBoundingClientRect();
      P = -c.offsetLeft;
      M = P / 1.32;
      [W, H] = [r.width, r.height];
      D = Math.min(devicePixelRatio || 1, 1.75);
      c.width = Math.round((W + 2 * P) * D);
      c.height = Math.round((H + 2 * P) * D);
      count = Math.min(240, Math.round((2 * (W + H)) / Math.max(7, M * 0.11)));
      [key, halo] = ['', null];
    });
    size.observe(c.parentElement);

    function draw(now) {
      frame = requestAnimationFrame(draw);
      const mine = player().id === track.id;
      const f = sense(now);
      const live = mine && f.live && !still;
      const awake = mine && f.awake && !still;
      if (!W || now - last < (awake || waves.length || dust.length || Math.abs(open - 0.55) > 0.01 ? 0 : 40)) return;
      born ||= now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const at = mine ? f.at : 0;
      const next = `${at.toFixed(3)}|${W}|${Boolean(poster.current)}`;
      if (still && next === key) return;
      key = next;
      if (!still) { clock += dt; open = petals.to(live ? 1 : 0.55, dt, live ? 4.5 : 1.75); }
      const bloom = still ? 1 : ease(Math.min(1, (now - born) / 1300)); // du rond de la fleur au rectangle
      const [bass, kick] = awake ? [f.bass, f.kick] : [0, 0];
      const round = Math.min(W, H) * (0.5 - 0.3 * bloom);
      const w = H + (W - H) * bloom;
      const beat = 1 + 0.012 * kick;

      g.setTransform(D, 0, 0, D, 0, 0);
      g.clearRect(0, 0, W + 2 * P, H + 2 * P);
      g.translate(W / 2 + P, H / 2 + P);
      g.scale(beat, beat);
      g.lineCap = 'round';
      if (poster.current) {
        if (!halo) light(poster.current);
        g.globalAlpha = 0.45 + 0.5 * bass;
        g.drawImage(halo, -W / 2 - P, -H / 2 - P, W + 2 * P, H + 2 * P);
      }
      // Les pétales s'enroulent derrière l'écran.
      PETALS.forEach((t0, p) => {
        const voice = awake ? f.bands[3 + (p % 6)] : 0;
        const side = p % 2 ? 1 : -1;
        const [bx, by, nx, ny] = edge(t0 + Math.sin(clock * 0.35 + p) * 0.004, w, H, round);
        const [tx, ty] = [-ny, nx];
        const long = M * (0.42 + 0.5 * open + 0.2 * bass + 0.14 * kick);
        const turn = 1.1 + 0.95 * open;
        const [left, right] = [[], []];
        for (let i = 0; i <= 22; i++) {
          const s = i / 22;
          const out = long * (Math.sin(s * turn) / Math.sin(Math.min(Math.PI / 2, turn))) - M * 0.12;
          const along = side * M * ((0.95 + 0.2 * voice) * open * s ** 1.7 + voice * 0.12 * s * s * Math.sin(clock * 12 + p * 2 - s * 5));
          const thick = M * 0.13 * Math.sin(Math.PI * s ** 0.72) ** 0.8 + 0.8;
          const ruffle = 1 + 0.22 * Math.sin(s * 30 + p * 1.7 + voice * 2);
          const [x, y] = [bx + nx * out + tx * along, by + ny * out + ty * along];
          left.push([x + tx * thick * ruffle, y + ty * thick * ruffle]);
          right.push([x - tx * thick * (2 - ruffle), y - ty * thick * (2 - ruffle)]);
        }
        const tint = g.createLinearGradient(bx, by, bx + nx * long, by + ny * long);
        tint.addColorStop(0, colors.deep);
        tint.addColorStop(0.55, colors.mid);
        tint.addColorStop(1, colors.tip);
        g.globalAlpha = Math.min(1, 0.55 + 0.35 * open + 0.1 * bass);
        g.fillStyle = tint;
        g.beginPath();
        [...left, ...right.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.fill();
      });
      // Une étamine par instant de la chanson, tout autour.
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const v = shape[Math.floor(t * shape.length)];
        const [bx, by, nx, ny] = edge(t, w, H, round);
        const fold = ((t * 4) % 1) * 2;
        const pos = (fold > 1 ? 2 - fold : fold) * 11;
        const low = Math.floor(pos);
        const sound = awake ? f.bands[low] * (1 - pos + low) + f.bands[Math.min(11, low + 1)] * (pos - low) : 0;
        const near = awake ? f.flow * Math.max(0, 1 - Math.abs(t - at) * 40) : 0;
        const long = M * ((0.16 + 0.34 * v) * (0.4 + 0.6 * open) + 0.4 * sound ** 1.25 + 0.12 * near);
        const lean = long * ((0.2 + 0.25 * v) * open + 0.05 * Math.sin(clock * 0.9 + i * 0.5) + sound * 0.16 * Math.sin(clock * 32 + i * 2.3));
        const [ex, ey] = [bx + nx * long - ny * lean, by + ny * long + nx * lean];
        const played = t <= at;
        g.strokeStyle = played ? colors.run[Math.floor(t * 24)] : '#eadfcd';
        g.fillStyle = g.strokeStyle;
        g.globalAlpha = played ? 1 : Math.min(0.95, 0.4 + 0.45 * sound);
        g.lineWidth = (played ? 1.9 : 1.3) + sound;
        g.beginPath();
        g.moveTo(bx - nx * 6, by - ny * 6);
        g.quadraticCurveTo(bx + nx * long * 0.7, by + ny * long * 0.7, ex, ey);
        g.stroke();
        g.beginPath();
        g.ellipse(ex, ey, (played ? 3.6 : 2.7) + 2.2 * sound, 1.7 + 0.7 * sound, Math.atan2(ny, nx) + 1.4, 0, TAU);
        g.fill();
      }
      // Une onde à chaque coup, un peu de pollen quand les aigus brillent.
      if (live) {
        if (f.hit > 0.22 && waves.length < 4) waves.push({ r: 0, a: 0.6 * f.hit });
        if (dust.length < 34 && Math.random() < (f.bands[9] + f.bands[10]) * dt * 10) dust.push({ t: Math.random(), r: M * 0.5, v: 14 + Math.random() * 26, s: 1 + Math.random() * 1.6, life: 1 });
      }
      g.strokeStyle = colors.tip;
      waves = waves.filter((o) => {
        o.r += dt * M * 1.7;
        o.a *= Math.exp(-dt * 2.8);
        g.globalAlpha = o.a;
        g.lineWidth = 1.6;
        g.beginPath();
        g.roundRect(-w / 2 - o.r, -H / 2 - o.r, w + 2 * o.r, H + 2 * o.r, round + o.r);
        g.stroke();
        return o.r < P && o.a > 0.03;
      });
      g.fillStyle = colors.tip;
      dust = dust.filter((o) => {
        o.r += o.v * dt;
        o.life -= dt * 0.6;
        const [x, y, nx, ny] = edge(o.t, w, H, round);
        g.globalAlpha = Math.max(0, Math.sin(Math.PI * Math.min(1, o.life))) * 0.85;
        g.beginPath();
        g.arc(x + nx * o.r, y + ny * o.r, o.s, 0, TAU);
        g.fill();
        return o.life > 0;
      });
      // L'image de la vidéo tient la place de l'écran : c'est elle que l'eau reflète.
      g.globalAlpha = 1;
      g.save();
      g.beginPath();
      g.roundRect(-w / 2, -H / 2, w, H, Math.max(14, round * (1 - bloom)));
      g.clip();
      g.fillStyle = '#0b0809';
      g.fillRect(-w / 2, -H / 2, w, H);
      if (poster.current) { const img = poster.current; g.drawImage(img, 0, img.height * 0.125, img.width, img.height * 0.75, -W / 2, -H / 2, W, H); }
      g.restore();
    }
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); size.disconnect(); };
  }, [track.id, shape, colors]);

  return <div className="cadre"><canvas ref={canvas} aria-hidden="true" /><div className="ecran" data-youtube="" /></div>;
}
