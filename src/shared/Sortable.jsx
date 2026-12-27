// Liste que l'on range en tirant la poignée (doigt, souris) ou avec les flèches du clavier.
import { useRef, useState } from 'react';
import Icon from './Icon';

export default function Sortable({ items, keyOf, onMove, children, className }) {
  const list = useRef(null);
  const [drag, setDrag] = useState(null); // { from, to, dy }
  const start = useRef(null);

  const begin = (e, from) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const row = list.current.children[from].getBoundingClientRect();
    start.current = { y: e.clientY, h: row.height, scroll: scroller(list.current)?.scrollTop || 0 };
    setDrag({ from, to: from, dy: 0 });
  };
  const move = (e) => {
    if (!drag) return;
    const box = scroller(list.current);
    if (box) {
      const r = box.getBoundingClientRect();
      if (e.clientY < r.top + 60) box.scrollTop -= 10;
      else if (e.clientY > r.bottom - 60) box.scrollTop += 10;
    }
    const dy = e.clientY - start.current.y + (box?.scrollTop || 0) - start.current.scroll;
    const to = Math.max(0, Math.min(items.length - 1, drag.from + Math.round(dy / start.current.h)));
    setDrag({ ...drag, dy, to });
  };
  const end = () => { if (drag && drag.to !== drag.from) onMove(drag.from, drag.to); setDrag(null); };
  const shift = (i) => {
    if (!drag) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, zIndex: 2, position: 'relative' };
    const h = start.current.h;
    if (drag.from < i && i <= drag.to) return { transform: `translateY(${-h}px)`, transition: 'transform .18s' };
    if (drag.to <= i && i < drag.from) return { transform: `translateY(${h}px)`, transition: 'transform .18s' };
    return { transition: 'transform .18s' };
  };
  return (
    <ol ref={list} className={className}>
      {items.map((item, i) => (
        <li key={keyOf(item, i)} style={shift(i)} className={drag?.from === i ? 'tire' : undefined}>
          {children(item, i, (
            <button type="button" className="ico poignee" aria-label="Déplacer (flèches haut et bas)"
              onPointerDown={(e) => begin(e, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                if (d && items[i + d] !== undefined) {
                  e.preventDefault();
                  onMove(i, i + d);
                  const ol = list.current;
                  requestAnimationFrame(() => ol.children[i + d]?.querySelector('.poignee')?.focus());
                }
              }}><Icon name="grip" /></button>
          ))}
        </li>
      ))}
    </ol>
  );
}
function scroller(el) {
  for (let n = el?.parentElement; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  return document.scrollingElement;
}
