import { createRoot } from 'react-dom/client';
import { L } from './shared/lang';
import App from './app/App';
import { load } from './features/library/store';
import { startSync } from './features/sync/sync';
import { restore } from './features/player/engine';

load()
  .then(() => { restore(); startSync(); })
  .catch((e) => { console.error(e); document.getElementById('root').dataset.panne = L('This browser blocks storage. Kaion needs it to keep your music (avoid private browsing).', 'Ce navigateur bloque le stockage. Kaion en a besoin pour ranger ta musique (évite la navigation privée).'); });

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && !import.meta.env?.DEV) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
