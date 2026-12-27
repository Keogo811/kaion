import { useEffect, useState } from 'react';
import { session, signIn } from '../../shared/api';
import { L } from '../../shared/lang';
import { setMode } from '../library/store';
import { restore } from '../player/engine';
import { sync } from '../sync/sync';

export function Setup({ setup }) {
  return (
    <ol className="branchement">
      <li className={setup.store ? 'fait' : undefined}>{L('In Vercel, open the Kaion project, then Storage. Create a Blob store with Private access and connect it to the project.', 'Dans Vercel, ouvre le projet Kaion, puis Storage. Crée un stockage Blob en accès Private et relie-le au projet.')}</li>
      <li className={setup.password ? 'fait' : undefined}>{L('In Settings, then Environment Variables, add KAION_PASSWORD with a password of 12 characters or more that you use nowhere else.', 'Dans Settings, puis Environment Variables, ajoute KAION_PASSWORD avec un mot de passe d’au moins 12 caractères, que tu n’utilises nulle part ailleurs.')}</li>
      <li>{L('In Deployments, redeploy the latest version.', 'Dans Deployments, redéploie la dernière version.')}</li>
    </ol>
  );
}

export default function Login() {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { session().then((s) => setSetup(s.setup)).catch((e) => setError(e.message)); }, []);
  const enter = async (mode) => { await setMode(mode); restore(); sync(); location.hash = '#/'; };
  const send = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await signIn(new FormData(e.currentTarget).get('password')); await enter('online'); } catch (err) { setError(err.message); setBusy(false); }
  };
  const ready = setup?.store && setup?.password;
  return (
    <>
      <header className="entete"><h1>{L('Owner', 'Propriétaire')}</h1>
        <a className="creux retour" href="#/">{L('Back to the songs', 'Revenir aux chansons')}</a></header>
      <div className="fiche cle">
        {error && <p role="alert" className="erreur">{error}</p>}
        {ready && (
          <form className="fiche" onSubmit={send}>
            <p>{L('Only one person can change this site.', 'Une seule personne peut modifier ce site.')}</p>
            <input type="text" name="username" autoComplete="username" value="Kaion" readOnly hidden />
            <label>{L('Password', 'Mot de passe')}<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
            <button type="submit" className="plein" disabled={busy}>{busy ? L('One moment', 'Un instant') : L('Enter', 'Entrer')}</button>
          </form>
        )}
        {setup && !ready && (
          <>
            <p>{L('Online storage is not connected yet. Three steps are left:', 'Le stockage en ligne n’est pas encore branché. Il reste trois étapes\u00a0:')}</p>
            <Setup setup={setup} />
            <p>{L('Meanwhile, you can use Kaion on this device only. Your songs will go online by themselves once it is connected.', 'En attendant, tu peux utiliser Kaion sur cet appareil seulement. Tes morceaux partiront en ligne d’eux-mêmes une fois le stockage branché.')}</p>
            <button type="button" className="creux" onClick={() => enter('device')}>{L('Use it on this device', 'L’utiliser sur cet appareil')}</button>
          </>
        )}
      </div>
    </>
  );
}
