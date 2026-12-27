import { useEffect, useRef } from 'react';
import Icon from './Icon';
import { L } from './lang';

export default function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'large' : undefined} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="feuille">
        <header><h2>{title}</h2><button type="button" className="ico" aria-label={L('Close', 'Fermer')} onClick={onClose}><Icon name="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
