import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Icon from '../shared/Icon';
import { L, useLang, setLang } from '../shared/lang';
import { useStore, useOwner, set, setPref, editTrack, track, playlist } from '../features/library/store';
import { Library, Favorites, Published, Artists, Artist, Playlists, Playlist, NewPlaylist } from '../features/library/views';
import AddView, { importLinks } from '../features/import/AddView';
import { importFiles } from '../features/import/importer';
import { parseYouTube } from '../features/import/links';
import { Panel, MiniPlayer, YouTubeStage } from '../features/player/Player';
import { player, toggle, seek, step, cue } from '../features/player/engine';
import Showcase, { PublicPlaylist } from '../features/public/Showcase';
import SongPage from '../features/public/SongPage';
import Login from '../features/owner/Login';
import Settings, { status } from '../features/owner/Settings';
import './App.css';

const useHash = () => useSyncExternalStore((fn) => { addEventListener('hashchange', fn); return () => removeEventListener('hashchange', fn); }, () => location.hash);

// Android : lien reçu depuis le menu Partager d'une autre application.
const incoming = new URLSearchParams(location.search);
let shared = [incoming.get('url'), incoming.get('text'), incoming.get('title')].filter(Boolean).join(' ').match(/https?:\/\/\S+/)?.[0] || '';
if (shared) history.replaceState(null, '', '/#/add');

function Page({ route, arg, owner }) {
  if (route === 'song') return <SongPage key={arg} id={arg} />;
  if (route === 'owner') return <Login />;
  if (!owner) return route === 'playlist' ? <PublicPlaylist id={arg} /> : <Showcase />;
  if (route === 'favourites') return <Favorites />;
  if (route === 'published') return <Published />;
  if (route === 'artists') return <Artists />;
  if (route === 'artist') return <Artist key={arg} name={arg} />;
  if (route === 'playlists') return <Playlists />;
  if (route === 'playlist') return <Playlist key={arg} id={arg} />;
  if (route === 'add') { const s = shared; return <AddView shared={s} />; }
  if (route === 'settings') return <Settings />;
  return <Library />;
}

function Nav({ route, arg }) {
  const playlists = useStore((s) => s.playlists).filter((p) => !p.deleted);
  const [open, setOpen] = useState(false);
  const sync = useStore((s) => s.sync);
  const mode = useStore((s) => s.mode);
  const link = (to, label, icon, also) => <a href={`#/${to}`} aria-current={route === to || route === also ? 'page' : undefined}>{icon && <Icon name={icon} />}{label}</a>;
  return (
    <nav className="sommaire" aria-label="Kaion">
      <a href="#/" className="nom">Kaion</a>
      <div className="liens">
        {link('', L('Library', 'Bibliothèque'), 'list')}
        {link('favourites', L('Favourites', 'Favoris'), 'heart')}
        <span className="bureau">{link('artists', L('Artists', 'Artistes'), 'person', 'artist')}</span>
        <span className="mobile">{link('playlists', 'Playlists', 'stack', 'playlist')}</span>
        {link('add', L('Add', 'Ajouter'), 'plus')}
        {link('published', L('On the site', 'Sur le site'), 'eye')}
        <span className="mobile">{link('settings', L('Settings', 'Réglages'), 'gear')}</span>
      </div>
      <div className="listes">
        <h2>Playlists</h2>
        <ul>{playlists.map((p) => <li key={p.id}><a href={`#/playlist/${p.id}`} aria-current={route === 'playlist' && arg === p.id ? 'page' : undefined}>{p.name}</a></li>)}</ul>
        <button type="button" className="lien" onClick={() => setOpen(true)}>{L('New playlist', 'Nouvelle playlist')}</button>
      </div>
      <a href="#/settings" className="pied" aria-current={route === 'settings' ? 'page' : undefined}>
        <span className={`voyant ${mode === 'online' ? sync.status : 'local'}`} />{mode === 'online' ? status(sync) : L('On this device', 'Sur cet appareil')}</a>
      {open && <NewPlaylist onClose={() => setOpen(false)} />}
    </nav>
  );
}

function VisitorBar() {
  const lang = useLang();
  const theme = useStore((s) => s.prefs.theme);
  const dark = theme === 'nuit' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <nav className="bandeau" aria-label={L('Site', 'Site')}>
      <button type="button" className="lien" lang={lang === 'en' ? 'fr' : 'en'} onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}>{lang === 'en' ? 'Français' : 'English'}</button>
      <button type="button" className="lien" onClick={() => setPref({ theme: dark ? 'jour' : 'nuit' })}>{dark ? L('Day', 'Jour') : L('Night', 'Nuit')}</button>
      <a href="https://keogo811.github.io/portfolio/">{L('About Keogo', 'Qui est Keogo')}</a>
      <a href="#/owner">{L('Owner', 'Propriétaire')}</a>
    </nav>
  );
}

export default function App() {
  const hash = useHash();
  const [, route = '', raw = ''] = hash.split('/');
  let arg = raw;
  try { arg = decodeURIComponent(raw); } catch { /* adresse abîmée */ }
  useLang();
  const owner = useOwner();
  const ready = useStore((s) => s.ready);
  const tracks = useStore((s) => s.tracks);
  const theme = useStore((s) => s.prefs.theme);
  const imports = useStore((s) => s.imports);
  const note = useStore((s) => s.toast);
  const [sheet, setSheet] = useState(false);
  const [over, setOver] = useState(false);
  const page = useRef(null);
  const here = useRef('');
  here.current = route === 'playlist' ? arg : '';

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { page.current?.scrollTo(0, 0); if (route !== 'add') shared = ''; }, [hash, route]);

  // Le bouton retour du téléphone referme le lecteur au lieu de quitter la page.
  useEffect(() => {
    const back = () => setSheet(Boolean(history.state?.lecteur));
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  const openSheet = () => { history.pushState({ lecteur: true }, ''); setSheet(true); };
  const closeSheet = () => { if (history.state?.lecteur) history.back(); else setSheet(false); };

  useEffect(() => {
    const target = () => (playlist(here.current) ? here.current : undefined);
    const typing = (e) => e.target.closest?.('input:not([type=range]), textarea, select, dialog');
    const keys = (e) => {
      if (typing(e) || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
      const p = player();
      if (e.key === '/') { e.preventDefault(); document.getElementById('recherche')?.focus(); return; }
      if (!p.id) return;
      const range = e.target.matches?.('input[type=range]');
      if (e.key === ' ' && !e.target.closest('button, a')) { e.preventDefault(); toggle(); }
      else if (e.key === 'f' && owner) editTrack(p.id, { favorite: !track(p.id)?.favorite });
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !range) {
        const d = e.key === 'ArrowLeft' ? -1 : 1;
        if (e.shiftKey) step(d); else seek(p.time + 5 * d);
      }
    };
    const paste = (e) => {
      if (!owner || typing(e)) return;
      if (e.clipboardData.files.length) { importFiles(e.clipboardData.files, target()); return; }
      const text = e.clipboardData.getData('text');
      const yt = parseYouTube(text);
      if (yt?.playlist && !yt.video) { shared = text; location.hash = '#/add'; } else if (yt || /^https?:\/\/\S+$/i.test(text.trim())) importLinks(text, null, target());
    };
    let depth = 0;
    const useful = (e) => owner && [...e.dataTransfer.types].some((t) => t === 'Files' || t === 'text/uri-list');
    const enter = (e) => { if (useful(e)) { depth++; setOver(true); } };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setOver(false); };
    const hover = (e) => { if (useful(e)) e.preventDefault(); };
    const drop = (e) => {
      if (!useful(e)) return;
      e.preventDefault(); depth = 0; setOver(false);
      if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files, target());
      else importLinks(e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text'), null, target());
    };
    const all = [['keydown', keys], ['paste', paste], ['dragenter', enter], ['dragleave', leave], ['dragover', hover], ['drop', drop]];
    all.forEach(([n, fn]) => addEventListener(n, fn));
    return () => all.forEach(([n, fn]) => removeEventListener(n, fn));
  }, [owner]);

  // Le visiteur arrive devant une fleur déjà choisie, prête à s’ouvrir.
  useEffect(() => {
    if (owner || !ready) return;
    const ids = tracks.map((t) => t.id);
    if (route === 'song' && track(arg) && !player().playing) cue(ids, arg);
    else if (!track(player().id) && ids.length) cue(ids);
  }, [owner, ready, tracks, route, arg]);

  const busy = imports.done < imports.total;
  return (
    <div className={`kaion${sheet ? ' lecteur-ouvert' : ''}${owner ? '' : ' vitrine'}`}>
      {owner && <Nav route={route} arg={arg} />}
      <main className="page" ref={page} inert={sheet || undefined}>{ready && <Page route={route} arg={arg} owner={owner} />}{!owner && <VisitorBar />}</main>
      <Panel open={sheet} onClose={closeSheet} />
      <MiniPlayer onOpen={openSheet} />
      <YouTubeStage />
      <div className="avis" aria-live="polite">
        {busy && <p className="import"><span>{L(`${imports.done + 1} of ${imports.total}`, `${imports.done + 1} sur ${imports.total}`)}</span>{imports.name}<progress max={imports.total} value={imports.done} /></p>}
        {note && <p>{note.text}{note.action && <button type="button" className="lien" onClick={() => { note.action.run(); set({ toast: null }); }}>{note.action.label}</button>}</p>}
      </div>
      {over && <div className="depot"><p>{route === 'playlist' ? L('Drop it here, into this playlist', 'Lâche ici, dans cette playlist') : L('Drop it here', 'Lâche ici')}</p></div>}
    </div>
  );
}
