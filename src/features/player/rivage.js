// La rive : toute la largeur, c'est toute la chanson. Une étamine par instant, l'eau dessous, et le reflet de la fleur.
// Née sur le portfolio de Keogo, elle est ici branchée sur le vrai son : les 12 bandes de vibration.js.
import { useEffect } from 'react';
import { player } from './engine';
import { sense, useVibration } from './vibration';
import { shapeOf, speciesOf } from './dessin';

const TAU = Math.PI * 2;
const wild = (i) => { const h = Math.sin(i * 127.1 + 311.7) * 43758.5453; return h - Math.floor(h); };

export function useRivage(host, sea, track, stage) {
  useVibration();
  const colors = speciesOf(track);
  useEffect(() => {
    const [box, canvas] = [host.current, sea.current];
    const sheet = canvas.getContext('2d');
    // La rive a sa propre feuille : la refléter ne recopie qu'elle, et pas tout l'écran à chaque vague.
    const band = document.createElement('canvas');
    const reeds = band.getContext('2d');
    let c = sheet;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { water } = colors;
    const at = (n) => box.querySelector(n);
    let [W, H, D, Y, bank, tall] = [0, 0, 1, 0, 0, 0]; // largeur, hauteur, finesse, ligne d'eau, hauteur de la rive et de sa feuille
    let flower = null; // { x, y, w, h, d, flat, canvas } : la fleur, ou la vidéo et sa couronne
    let [stems, petals, rings] = [[], [], []];
    let [frame, last, clock, wait, step, cost, key, seen] = [0, 0, 0, 0, 3, 4, '', false];
    let pace = 28; // l'eau à 30 images par seconde, la fleur garde les 60

    function measure() {
      const shore = at('.rive');
      const b = box.getBoundingClientRect();
      const s = shore?.getBoundingClientRect();
      if (!s?.height || !b.width) { W = 0; return; } // rive masquée : rien à peindre
      const drawn = at('.fleur canvas') || at('.cadre canvas');
      const flat = drawn?.closest('.cadre');
      const r = drawn?.getBoundingClientRect();
      D = Math.min(devicePixelRatio || 1, 1.5);
      const wide = Math.round(b.width) !== Math.round(W);
      [W, H, Y, bank] = [b.width, b.height, s.bottom - b.top, s.height];
      canvas.width = Math.round(W * D);
      canvas.height = Math.round(H * D);
      tall = Math.ceil(Math.min(Y, bank * 1.3));
      band.width = canvas.width;
      band.height = Math.round(tall * D);
      const core = flat?.getBoundingClientRect();
      flower = r?.width ? { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height, d: Math.min(r.width, r.height), flat: core && [core.width, core.height], canvas: drawn } : null;
      if (flower) { box.style.setProperty('--fx', `${flower.x}px`); box.style.setProperty('--fy', `${flower.y}px`); }
      if (wide || !stems.length) {
        const shape = shapeOf(track, Math.max(24, Math.round(W / 7.5)));
        stems = Array.from(shape, (v, i) => ({ x: (i + 0.5) / shape.length, v, p: wild(i), up: still ? 1 : 0 }));
      }
      key = '';
    }

    /** `live` : le son joue ; `flow` : ce qu'il en reste, de 1 à 0, après une pause. */
    function bloom(dt, now, { bands, bass }, live, flow) {
      const line = colors.tip;
      c = sheet;
      c.setTransform(D, 0, 0, D, 0, 0);
      c.clearRect(0, 0, W, H);
      c.lineCap = 'round';
      if (flower) {
        // Un halo qui respire avec le son.
        c.strokeStyle = colors.mid;
        c.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          c.globalAlpha = 0.2 - k * 0.05;
          c.beginPath();
          if (flower.flat) {
            const [w, h] = flower.flat;
            const out = (flower.h - h) * (0.42 + k * 0.13 + 0.07 * bass * (k + 1));
            c.roundRect(flower.x - w / 2 - out, flower.y - h / 2 - out, w + 2 * out, h + 2 * out, h * 0.2 + out);
          } else c.arc(flower.x, flower.y, flower.d * (0.5 + k * 0.055 + 0.035 * bass * (k + 1)), 0, TAU);
          c.stroke();
        }
      }
      c = reeds;
      c.setTransform(D, 0, 0, D, 0, (tall - Y) * D);
      c.clearRect(0, Y - tall, W, tall);
      c.lineCap = 'round';
      for (const played of [false, true]) {
        if (!played) { c.strokeStyle = '#eadfcd'; c.fillStyle = '#eadfcd'; }
        for (let i = 0; i < stems.length; i++) {
          const s = stems[i];
          if (s.x <= now !== played) continue;
          if (played) { c.strokeStyle = colors.run[Math.floor(s.x * 24)]; c.fillStyle = c.strokeStyle; }
          s.up += (1 - s.up) * Math.min(1, dt * (1.2 + 2.5 * s.p));
          const near = Math.max(0, 1 - Math.abs(s.x - now) * 16);
          const sound = flow ? bands[(i * 5) % 12] : 0;
          const h = (bank * 0.09 + bank * 0.68 * s.v * (0.9 + 0.1 * s.p)) * s.up + sound * bank * (0.13 + 0.24 * near);
          const x = s.x * W;
          const wind = Math.sin(clock * 0.8 + s.x * 9 + s.p) * (0.06 + 0.06 * bass) + (s.p - 0.5) * 0.16 + sound * 0.05 * Math.sin(clock * 28 + i);
          const [tx, ty] = [x + h * (wind + 0.1), Y - h];
          c.globalAlpha = played ? 0.95 : 0.3 + 0.3 * s.v + 0.3 * sound;
          c.lineWidth = played ? 1.7 : 1.15;
          c.beginPath();
          c.moveTo(x, Y);
          c.quadraticCurveTo(x - h * 0.04, Y - h * 0.62, tx, ty);
          c.stroke();
          c.beginPath();
          c.ellipse(tx, ty, played ? 3 : 2.3, 1.5, wind - 0.5, 0, TAU);
          c.fill();
        }
      }
      // Là où en est la chanson : une lueur au ras de l'eau.
      const gx = now * W;
      const reach = Math.min(90, bank);
      const glow = c.createRadialGradient(gx, Y, 0, gx, Y, reach);
      glow.addColorStop(0, `${line}cc`);
      glow.addColorStop(1, `${line}00`);
      c.globalAlpha = 0.28 + flow * 0.22 + 0.5 * bass;
      c.fillStyle = glow;
      c.fillRect(gx - reach, Y - reach, reach * 2, reach);
      c = sheet;
      c.globalAlpha = 1;
      c.drawImage(band, 0, Y - tall, W, tall);
      // Les pétales que le son détache.
      if (live && flower && !still) {
        wait -= dt * (1 + 5 * bass);
        if (wait < 0 && petals.length < 16) {
          wait = 0.9;
          const a = Math.random() * TAU;
          petals.push({ x: flower.x + Math.cos(a) * flower.w * 0.36, y: flower.y + Math.sin(a) * flower.h * 0.36, r: a, w: 1 + Math.random(), s: 8 + Math.random() * 9 });
        }
      }
      c.fillStyle = colors.mid;
      petals = petals.filter((p) => {
        p.y += (16 + 12 * p.w) * dt;
        p.x -= (22 + 14 * Math.sin(clock * p.w + p.r)) * dt;
        p.r += dt * 0.7 * p.w;
        if (p.y > Y) { rings.push({ x: p.x, r: 3, a: 0.5 }); return false; }
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.r);
        c.scale(1, 0.35 + 0.3 * Math.sin(clock * 2 * p.w));
        c.globalAlpha = 0.85;
        c.beginPath();
        c.moveTo(-p.s, 0);
        c.quadraticCurveTo(0, -p.s * 0.7, p.s, 0);
        c.quadraticCurveTo(0, p.s * 0.5, -p.s, 0);
        c.fill();
        c.restore();
        return p.x > -20;
      });
    }

    function pour(dt, bass) {
      const deep = H - Y;
      c.globalAlpha = 1;
      if (deep < 4) return;
      const tint = c.createLinearGradient(0, Y, 0, H);
      tint.addColorStop(0, water[0]);
      tint.addColorStop(0.5, water[1]);
      tint.addColorStop(1, '#0b0809');
      c.fillStyle = tint;
      c.fillRect(0, Y, W, deep);
      // Tout ce qui est au-dessus, renversé tranche par tranche.
      for (let y = 0; y < deep; y += step) {
        const q = y / deep;
        const drift = still ? 0 : Math.sin(y * 0.17 - clock * 2.2) * (1 + 7 * q) * (0.75 + 1.9 * bass) + (still ? 0 : Math.sin(y * 0.6 + clock * 9) * 2.4 * bass * q);
        const from = tall - y * 1.05 - step;
        if (from > 0) {
          c.globalAlpha = 0.42 * (1 - q) ** 1.2;
          c.drawImage(band, 0, from * D, band.width, step * D, drift, Y + y, W, step);
        }
        if (flower?.canvas?.width) {
          const fy = (Y - y * 2.5 - (flower.y - flower.h / 2)) / flower.h;
          if (fy > 0 && fy < 1) {
            const f = flower.canvas;
            c.globalAlpha = 0.4 * (1 - q * 0.8);
            c.drawImage(f, 0, fy * f.height, f.width, Math.max(1, (step * 2.5 / flower.h) * f.height), flower.x - flower.w / 2 + drift * 1.6, Y + y, flower.w, step);
          }
        }
      }
      // La ligne d'eau ondule un peu avec les graves.
      c.globalAlpha = 0.6;
      c.strokeStyle = colors.tip;
      c.lineWidth = 1.1;
      c.beginPath();
      const swell = still ? 0 : 0.4 + 2.6 * bass;
      for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, Y + 0.5 + swell * Math.sin(x * 0.021 - clock * 3.1) * Math.sin(x * 0.0063 + clock * 1.3));
      c.stroke();
      c.save();
      c.beginPath();
      c.rect(0, Y, W, deep);
      c.clip();
      c.strokeStyle = colors.tip;
      c.lineWidth = 1.2;
      rings = rings.filter((o) => {
        o.r += dt * (o.big ? 210 : 46);
        o.a *= Math.exp(-dt * (o.big ? 1.5 : 1.1));
        c.globalAlpha = o.a;
        c.beginPath();
        c.ellipse(o.x, Y + (o.big ? 16 : 6), o.r, o.r * 0.16, 0, 0, TAU);
        c.stroke();
        return o.a > 0.03;
      });
      c.restore();
      c.globalAlpha = 1;
    }

    function draw(ms) {
      frame = requestAnimationFrame(draw);
      if (!W) return;
      const p = player();
      const mine = p.id === track.id;
      const f = sense(ms);
      const live = mine && f.live;
      const flow = mine && f.awake && !still ? f.flow : 0;
      if (ms - last < (flow || petals.length || rings.length ? pace : 45)) return;
      const now = mine ? f.at : 0;
      const next = now.toFixed(3);
      if (still && next === key) return;
      key = next;
      const dt = Math.min(0.1, (ms - last) / 1000);
      last = ms;
      if (!still) clock += dt * (0.8 + 0.2 * flow);
      const calm = live && !still;
      if (calm && f.hit > 0.2 && rings.length < 20) rings.push({ x: flower ? flower.x : now * W, r: 30, a: 0.55 * f.hit, big: true });
      const begin = performance.now();
      bloom(dt, now, { bands: f.bands, bass: flow ? f.bass : 0 }, calm, flow);
      pour(dt, flow ? f.bass : 0);
      // Si l'appareil peine, l'eau est peinte en tranches plus larges, puis moins souvent.
      cost += (performance.now() - begin - cost) * 0.05;
      if (cost > 9) { if (step < 9) step += 2; else pace = 60; cost = 4; }
    }
    const eye = new IntersectionObserver(([e]) => {
      if (e.isIntersecting === seen) return;
      seen = e.isIntersecting;
      cancelAnimationFrame(frame);
      if (seen) { measure(); last = performance.now(); frame = requestAnimationFrame(draw); }
    });
    eye.observe(box);
    const size = new ResizeObserver(measure);
    [box, at('.rive'), at('.fleur'), at('.cadre')].forEach((el) => el && size.observe(el));
    return () => { cancelAnimationFrame(frame); eye.disconnect(); size.disconnect(); };
  }, [track.id, track.peaks, colors, stage]); // eslint-disable-line react-hooks/exhaustive-deps
}
