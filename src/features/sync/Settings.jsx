import { useEffect, useState } from 'react';
import { cloudReady } from '../../shared/config';
import { getSession, signOut } from '../../shared/cloud';
import { weight, songs } from '../../shared/format';
import { useStore, setPref } from '../library/store';
import { keepAll } from '../library/TrackList';
import { sync } from './sync';

let install = null;
const waiting = new Set();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e; waiting.forEach((fn) => fn()); });

const STATUS = { idle: 'En attente', busy: 'Mise à jour en cours', done: 'Tout est à jour', offline: 'Sans internet. Tes changements partiront au retour du réseau.', error: 'Problème' };

export default function Settings() {
  const prefs = useStore((s) => s.prefs);
  const state = useStore((s) => s.sync);
  const onDevice = useStore((s) => s.onDevice);
  const tracks = useStore((s) => s.tracks);
  const [space, setSpace] = useState(null);
  const [, redraw] = useState(0);
  const files = tracks.filter((t) => !t.deleted && t.source === 'file');
  const online = files.filter((t) => t.audio_path).reduce((s, t) => s + Number(t.size || 0), 0);
  useEffect(() => { navigator.storage?.estimate?.().then(setSpace).catch(() => {}); }, [onDevice]);
  useEffect(() => { const fn = () => redraw((n) => n + 1); waiting.add(fn); return () => waiting.delete(fn); }, []);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return (
    <>
      <header className="entete"><h1>Réglages</h1></header>
      <div className="sources">
        <section>
          <h2>En ligne</h2>
          {cloudReady ? (
            <>
              <p>{STATUS[state.status]}{state.message && ` : ${state.message}`}</p>
              <p>{weight(online)} utilisés sur 1 Go gratuit. Connecté : {getSession()?.email}</p>
              <div className="outils"><button type="button" className="creux" onClick={sync}>Mettre à jour maintenant</button>
                <button type="button" className="creux" onClick={signOut}>Se déconnecter</button></div>
            </>
          ) : <p>La base en ligne n’est pas encore branchée. Tout fonctionne, mais reste sur cet appareil. Rien ne sera perdu : au branchement, ta bibliothèque partira en ligne d’elle-même.</p>}
        </section>
        <section>
          <h2>Sur cet appareil</h2>
          <p>{songs(files.filter((t) => onDevice.has(t.id)).length)} sur {files.length} {files.length > 1 ? 'disponibles' : 'disponible'} sans internet{space?.usage ? `, ${weight(space.usage)} occupés` : ''}.</p>
          {cloudReady && (
            <>
              <label className="bascule"><input type="checkbox" checked={prefs.keepPlayed} onChange={(e) => setPref({ keepPlayed: e.target.checked })} />Garder ici chaque morceau écouté</label>
              <div className="outils"><button type="button" className="creux" onClick={() => keepAll(files)}>Tout garder ici</button></div>
            </>
          )}
        </section>
        <section>
          <h2>Papier</h2>
          <div className="segments" role="radiogroup" aria-label="Couleur du papier">
            {[['auto', 'Selon l’appareil'], ['jour', 'Jour'], ['nuit', 'Nuit']].map(([v, l]) => (
              <label key={v}><input type="radio" name="theme" checked={prefs.theme === v} onChange={() => setPref({ theme: v })} /><span>{l}</span></label>))}
          </div>
        </section>
        <section>
          <h2>Installer Kaion</h2>
          {installed ? <p>Kaion est installé ici.</p> : install ? (
            <div className="outils"><button type="button" className="plein" onClick={async () => { install.prompt(); await install.userChoice; install = null; redraw((n) => n + 1); }}>Installer sur cet appareil</button></div>
          ) : apple ? <p>Dans Safari : bouton Partager, puis « Sur l’écran d’accueil ».</p>
            : <p>Dans Chrome ou Edge : menu du navigateur, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>}
          <p className="aide">Sur Android, une fois installé, Kaion apparaît dans le menu Partager de YouTube : le lien arrive ici tout seul.</p>
        </section>
        <section className="clavier">
          <h2>Clavier</h2>
          <dl><dt>Espace</dt><dd>lecture, pause</dd><dt>← →</dt><dd>reculer ou avancer de 5 secondes</dd><dt>Maj + ← →</dt><dd>morceau précédent, suivant</dd><dt>F</dt><dd>favori</dd><dt>/</dt><dd>chercher</dd><dt>Ctrl + V</dt><dd>ajouter le lien copié</dd></dl>
        </section>
      </div>
    </>
  );
}
