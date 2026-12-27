import { useState } from 'react';
import { signIn } from '../../shared/cloud';
import Fleur from '../player/Fleur';

export default function Login() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try { await signIn(f.get('email').trim(), f.get('password')); } catch (err) {
      setError(!err.status ? 'La base en ligne ne répond pas. Vérifie ta connexion.' : err.status === 400 ? 'Adresse ou mot de passe incorrect.' : err.message);
      setBusy(false);
    }
  };
  return (
    <main className="seuil">
      <Fleur track={{ id: 'kaion', title: 'K' }} interactive={false} />
      <form className="fiche" onSubmit={send}>
        <h1>Kaion</h1>
        <p>Un lecteur privé. Une seule personne en a la clé.</p>
        <label>Adresse e-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="erreur">{error}</p>}
        <button type="submit" className="plein" disabled={busy}>{busy ? 'Un instant' : 'Entrer'}</button>
      </form>
    </main>
  );
}
