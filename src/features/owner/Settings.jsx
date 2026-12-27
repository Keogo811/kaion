import { useEffect, useState } from 'react';
import { L, useLang, setLang } from '../../shared/lang';
import { signOut, explain } from '../../shared/api';
import { weight, songs } from '../../shared/format';
import { useStore, setPref, setMode } from '../library/store';
import { keepAll } from '../library/TrackList';
import { retry } from '../sync/sync';
import { useStatus } from '../sync/SyncNote';
import { unsent } from '../sync/merge';
import { stopAll } from '../player/engine';

let install = null;
const waiting = new Set();
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e; waiting.forEach((fn) => fn()); });

const Choice = ({ name, value, options, onChange, label }) => (
  <div className="segments" role="radiogroup" aria-label={label}>
    {options.map(([v, l]) => <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} /><span>{l}</span></label>)}
  </div>
);

export default function Settings() {
  const lang = useLang();
  const prefs = useStore((s) => s.prefs);
  const state = useStore((s) => s.sync);
  const mode = useStore((s) => s.mode);
  const onDevice = useStore((s) => s.onDevice);
  const tracks = useStore((s) => s.tracks);
  const cloud = useStore((s) => s.space);
  const { text } = useStatus();
  const stuck = unsent({ tracks, onDevice }).filter((t) => t.problem);
  const [space, setSpace] = useState(null);
  const [, redraw] = useState(0);
  const files = tracks.filter((t) => !t.deleted && t.source === 'file');
  const sent = files.filter((t) => t.audio_path);
  const used = Math.max(cloud?.bytes || 0, sent.reduce((s, t) => s + Number(t.size || 0), 0));
  useEffect(() => { navigator.storage?.estimate?.().then(setSpace).catch(() => {}); }, [onDevice]);
  useEffect(() => { const fn = () => redraw((n) => n + 1); waiting.add(fn); return () => waiting.delete(fn); }, []);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const leave = async () => { await signOut().catch(() => {}); stopAll(); location.hash = '#/'; await setMode('visitor'); };
  const kept = files.filter((t) => onDevice.has(t.id)).length;
  return (
    <>
      <header className="entete"><h1>{L('Settings', 'Réglages')}</h1></header>
      <div className="sources">
        <section>
          <h2>{L('Online', 'En ligne')}</h2>
          {mode === 'online' ? (
            <>
              <p>{text}{['error', 'login'].includes(state.status) && state.message ? `${L(': ', '\u00a0: ')}${state.message}` : ''}</p>
              <p>{L(`${sent.length} of ${songs(files.length)} online.`, `${songs(sent.length)} en ligne sur ${files.length}.`)}</p>
              <p>{L(`${weight(used)} used of the free 1 GB.`, `${weight(used)} utilisés sur 1 Go gratuit.`)}</p>
              <progress className="jauge" max={1e9} value={used} aria-label={L('Online storage', 'Stockage en ligne')} />
              {stuck.length > 0 && <ul className="erreur">{stuck.slice(0, 20).map((t) => <li key={t.id}>{t.title}{L(': ', '\u00a0: ')}{explain(t.problem)}</li>)}</ul>}
              <div className="outils"><button type="button" className="creux" onClick={retry}>{L('Update now', 'Mettre à jour maintenant')}</button>
                {state.status === 'login' ? <a className="plein" href="#/owner">{L('Sign in', 'Se connecter')}</a> : <button type="button" className="creux" onClick={leave}>{L('Sign out', 'Se déconnecter')}</button>}</div>
            </>
          ) : (
            <>
              <p>{L('Everything works, but stays on this device. Once online storage is connected, sign in and your library will go online by itself.', 'Tout fonctionne, mais reste sur cet appareil. Une fois le stockage en ligne branché, connecte-toi et ta bibliothèque partira en ligne d’elle-même.')}</p>
              <div className="outils"><a className="plein" href="#/owner">{L('Connect', 'Brancher')}</a><button type="button" className="creux" onClick={() => { stopAll(); location.hash = '#/'; setMode('visitor'); }}>{L('Back to the public site', 'Revenir au site public')}</button></div>
            </>
          )}
        </section>
        <section>
          <h2>{L('On this device', 'Sur cet appareil')}</h2>
          <p>{L(`${kept} of ${songs(files.length)} can be played without internet`, `${songs(kept)} sur ${files.length} disponibles sans internet`)}{space?.usage ? L(`, taking ${weight(space.usage)}`, `, ${weight(space.usage)} occupés`) : ''}.</p>
          {mode === 'online' && (
            <>
              <label className="bascule"><input type="checkbox" checked={prefs.keepPlayed} onChange={(e) => setPref({ keepPlayed: e.target.checked })} />{L('Keep every song I play here', 'Garder ici chaque morceau écouté')}</label>
              <div className="outils"><button type="button" className="creux" onClick={() => keepAll(files)}>{L('Keep everything here', 'Tout garder ici')}</button></div>
            </>
          )}
        </section>
        <section>
          <h2>{L('Language and paper', 'Langue et papier')}</h2>
          <div><Choice name="lang" label={L('Language', 'Langue')} value={lang} onChange={setLang} options={[['en', 'English'], ['fr', 'Français']]} /></div>
          <div><Choice name="theme" label={L('Paper', 'Papier')} value={prefs.theme} onChange={(v) => setPref({ theme: v })} options={[['auto', L('Like the device', 'Selon l’appareil')], ['jour', L('Day', 'Jour')], ['nuit', L('Night', 'Nuit')]]} /></div>
        </section>
        <section>
          <h2>{L('Install Kaion', 'Installer Kaion')}</h2>
          {installed ? <p>{L('Kaion is installed here.', 'Kaion est installé ici.')}</p> : install ? (
            <div className="outils"><button type="button" className="plein" onClick={async () => { install.prompt(); await install.userChoice; install = null; redraw((n) => n + 1); }}>{L('Install on this device', 'Installer sur cet appareil')}</button></div>
          ) : apple ? <p>{L('In Safari: the Share button, then “Add to Home Screen”.', 'Dans Safari\u00a0: bouton Partager, puis «\u00a0Sur l’écran d’accueil\u00a0».')}</p>
            : <p>{L('In Chrome or Edge: the browser menu, then “Install app” or “Add to Home screen”.', 'Dans Chrome ou Edge\u00a0: menu du navigateur, puis «\u00a0Installer l’application\u00a0» ou «\u00a0Ajouter à l’écran d’accueil\u00a0».')}</p>}
          <p className="aide">{L('On Android, once installed, Kaion appears in YouTube’s Share menu: the link lands here by itself.', 'Sur Android, une fois installé, Kaion apparaît dans le menu Partager de YouTube\u00a0: le lien arrive ici tout seul.')}</p>
        </section>
        <section className="clavier">
          <h2>{L('Keyboard', 'Clavier')}</h2>
          <dl><dt>{L('Space', 'Espace')}</dt><dd>{L('play, pause', 'lecture, pause')}</dd><dt>← →</dt><dd>{L('back or forward 5 seconds', 'reculer ou avancer de 5 secondes')}</dd><dt>{L('Shift', 'Maj')} + ← →</dt><dd>{L('previous, next song', 'morceau précédent, suivant')}</dd><dt>F</dt><dd>{L('favourite', 'favori')}</dd><dt>/</dt><dd>{L('search', 'chercher')}</dd><dt>Ctrl + V</dt><dd>{L('add the copied link', 'ajouter le lien copié')}</dd></dl>
        </section>
      </div>
    </>
  );
}
