import { useEffect, useRef, useState } from 'react';
import { session, signIn } from '../../shared/api';
import { L } from '../../shared/lang';
import { setMode } from '../library/store';
import { restore } from '../player/engine';
import { sync } from '../sync/sync';
import { Rivage } from '../player/Rive';
import Fleur from '../player/Fleur';

export function Setup({ setup }) {
  return (
    <ol className="branchement">
      <li className={setup.store ? 'fait' : undefined}>{L('In Vercel, open the Kaion project, then Storage. Create a Blob store with Private access and connect it to the project.', 'Dans Vercel, ouvre le projet Kaion, puis Storage. Crée un stockage Blob en accès Private et relie-le au projet.')}</li>
      <li className={setup.password ? 'fait' : undefined}>{L('In Settings, then Environment Variables, add KAION_PASSWORD with a password of 12 characters or more that you use nowhere else.', 'Dans Settings, puis Environment Variables, ajoute KAION_PASSWORD avec un mot de passe d’au moins 12 caractères, que tu n’utilises nulle part ailleurs.')}</li>
      <li>{L('In Deployments, redeploy the latest version.', 'Dans Deployments, redéploie la dernière version.')}</li>
    </ol>
  );
}

// Une fleur blanche, encore fermée : elle s'ouvre à mesure qu'on tape le mot de passe.
const KEEPER = { id: 'kaion', title: 'K', tint: 'white' };
const BUD = 0.16;

export default function Login() {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mood = useRef({ open: BUD, kick: 0 });
  useEffect(() => { session().then((s) => setSetup(s.setup)).catch((e) => setError(e.message)); }, []);
  const enter = async (mode) => { await setMode(mode); restore(); sync(); location.hash = '#/'; };
  const type = (e) => { mood.current = { open: Math.min(0.85, BUD + e.target.value.length * 0.055), kick: 0.8 }; };
  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await signIn(new FormData(e.currentTarget).get('password'));
      mood.current = { open: 1, kick: 1 };
      await new Promise((r) => { setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750); });
      await enter('online');
    } catch (err) { mood.current = { open: BUD, kick: 0 }; setError(err.message); setBusy(false); }
  };
  const ready = setup?.store && setup?.password;
  return (
    <Rivage track={KEEPER} stage="porte" className="ouverture seuil">
      <div className="mot">
        <h1>{L('The garden gate', 'La porte du jardin')}</h1>
        <p className="accroche">{L('Only Keogo can change', 'Seul Keogo peut changer')} <mark>{L('what grows here.', 'ce qui pousse ici.')}</mark></p>
        {ready && (
          <form className="passage" onSubmit={send}>
            <input type="text" name="username" autoComplete="username" value="Kaion" readOnly hidden />
            <label>{L('Password', 'Mot de passe')}<input name="password" type="password" autoComplete="current-password" required autoFocus={!matchMedia('(pointer: coarse)').matches} onInput={type} aria-invalid={Boolean(error)} /></label>
            <button type="submit" className="trait" disabled={busy}>{busy ? L('One moment', 'Un instant') : L('Enter', 'Entrer')}</button>
          </form>
        )}
        {error && <p role="alert" className="erreur">{error}</p>}
        {setup && !ready && (
          <div className="fiche">
            <p>{L('Online storage is not connected yet. Three steps are left:', 'Le stockage en ligne n’est pas encore branché. Il reste trois étapes\u00a0:')}</p>
            <Setup setup={setup} />
            <p>{L('Meanwhile, you can use Kaion on this device only. Your songs will go online by themselves once it is connected.', 'En attendant, tu peux utiliser Kaion sur cet appareil seulement. Tes morceaux partiront en ligne d’eux-mêmes une fois le stockage branché.')}</p>
            <button type="button" className="creux" onClick={() => enter('device')}>{L('Use it on this device', 'L’utiliser sur cet appareil')}</button>
          </div>
        )}
        <p className="visite"><a className="lien" href="#/">{L('Just visiting? Back to the songs', 'Simple visite ? Revenir aux chansons')}</a></p>
      </div>
      <div className="tige"><Fleur track={KEEPER} interactive={false} mood={mood} /></div>
      <div className="rive" aria-hidden="true" />
      <div className="flots" />
    </Rivage>
  );
}
