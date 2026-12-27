import { createRoot } from 'react-dom/client';
import App from './app/App';
import { load } from './features/library/store';
import { startSync } from './features/sync/sync';
import { restore } from './features/player/engine';

load()
  .then(() => { restore(); startSync(); })
  .catch(() => { document.getElementById('root').dataset.panne = 'Ce navigateur bloque le stockage. Kaion en a besoin pour ranger ta musique (évite la navigation privée).'; });

createRoot(document.getElementById('root')).render(<App />);

if ('serviceWorker' in navigator && !import.meta.env?.DEV) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
