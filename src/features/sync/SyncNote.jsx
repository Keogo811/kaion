// Le bandeau qui dit, en clair, si la musique est bien partie. Il ne se montre que s'il y a quelque chose à savoir.
import { useEffect, useMemo, useState } from 'react';
import { L } from '../../shared/lang';
import { session } from '../../shared/api';
import { songs } from '../../shared/format';
import { useStore } from '../library/store';
import { unsent, awaited } from './merge';
import { retry } from './sync';

const useCounts = () => {
  const tracks = useStore((s) => s.tracks);
  const onDevice = useStore((s) => s.onDevice);
  return useMemo(() => ({ here: unsent({ tracks, onDevice }), there: awaited({ tracks, onDevice }) }), [tracks, onDevice]);
};

/** Le mot court du pied de page et des réglages. */
export function useStatus() {
  const sync = useStore((s) => s.sync);
  const mode = useStore((s) => s.mode);
  const { here } = useCounts();
  const stuck = here.filter((t) => t.problem).length;
  if (mode !== 'online') return { light: 'error', text: L('On this device only', 'Sur cet appareil seulement') };
  const texts = {
    idle: L('Waiting', 'En attente'), busy: sync.message || L('Updating', 'Mise à jour'), login: L('Session ended', 'Session finie'),
    offline: L('No internet', 'Sans internet'), error: L('Sync problem', 'Problème de synchronisation'),
    done: stuck ? L(`${songs(stuck)} not sent`, `${songs(stuck)} pas envoyés`) : here.length ? L('Waiting to send', 'Envoi imminent') : L('Up to date', 'À jour'),
  };
  return { light: sync.status === 'login' || (sync.status === 'done' && stuck) ? 'error' : sync.status, text: texts[sync.status] };
}

export default function SyncNote() {
  const mode = useStore((s) => s.mode);
  const sync = useStore((s) => s.sync);
  const { here, there } = useCounts();
  const [site, setSite] = useState(null);
  const stuck = here.filter((t) => t.problem).length;
  const calm = sync.status === 'done' || sync.status === 'busy';
  const lost = mode === 'device' || sync.status === 'login';
  useEffect(() => { if (lost) session().then(setSite).catch(() => {}); }, [lost]);
  const only = here.length ? L(`${songs(here.length)} ${here.length > 1 ? 'are' : 'is'} only on this device.`, `${songs(here.length)} seulement sur cet appareil.`) : '';
  const sign = <a className="plein" href="#/owner">{L('Sign in', 'Se connecter')}</a>;
  const again = <button type="button" className="creux" onClick={retry}>{L('Try again', 'Réessayer')}</button>;
  const note = (kind, title, text, action) => <aside className={`etat-envoi ${kind}`} aria-live="polite"><p><b>{title}</b>{text && <span>{text}</span>}</p>{action}</aside>;

  if (mode === 'device') {
    if (!site?.setup.store || !site.setup.password) return null;
    return note('alerte', only || L('Kaion isn’t connected here.', 'Kaion n’est pas connecté ici.'), L('Sign in and your music will go online by itself.', 'Connecte-toi et tout partira en ligne tout seul.'), sign);
  }
  if (mode !== 'online') return null;
  if (sync.status === 'login') return note('alerte', L('Your session has ended.', 'Ta session est finie.'), only, sign);
  if (sync.total) {
    return (
      <aside className="etat-envoi"><p><b>{sync.message}</b><span>{L('Keep this page open until the end.', 'Garde cette page ouverte jusqu’au bout.')}</span></p>
        <progress max={sync.total} value={sync.done} aria-label={sync.message} /></aside>
    );
  }
  if (sync.status === 'error') return note('alerte', L('The music isn’t going through.', 'La musique ne passe pas.'), [sync.message, only].filter(Boolean).join(' '), again);
  if (calm && stuck) return note('alerte', L(`${songs(stuck)} couldn’t be sent.`, `${songs(stuck)} n’${stuck > 1 ? 'ont' : 'a'} pas pu partir.`), L('Kaion will keep trying. Settings show why.', 'Kaion continue d’essayer. Les réglages disent pourquoi.'), again);
  if (calm && there.length) {
    return note('', L(`${songs(there.length)} still on your other device.`, `${songs(there.length)} encore sur ton autre appareil.`),
      L('Open Kaion there and leave the page open: they will arrive here.', 'Ouvre Kaion là-bas et laisse la page ouverte\u00a0: ils arriveront ici.'), <button type="button" className="creux" onClick={retry}>{L('Check again', 'Vérifier')}</button>);
  }
  return null;
}
