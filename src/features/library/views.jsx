import { useMemo, useState } from 'react';
import Dialog from '../../shared/Dialog';
import Icon from '../../shared/Icon';
import { songs } from '../../shared/format';
import { useStore, addPlaylist, editPlaylist, deletePlaylist, addToPlaylist } from './store';
import TrackList, { keepAll } from './TrackList';
import { Vignette } from './TrackRow';

const useTracks = () => {
  const all = useStore((s) => s.tracks);
  return useMemo(() => all.filter((t) => !t.deleted), [all]);
};

export function Library() {
  const tracks = useTracks();
  return (
    <TrackList tracks={tracks} name="Bibliothèque" from="Bibliothèque" empty={(
      <div className="vide">
        <p>La première fleur n’a pas encore poussé. Dépose ici tes fichiers audio, ou colle un lien YouTube n’importe où dans la page.</p>
        <a className="plein" href="#/ajouter"><Icon name="plus" />Ajouter de la musique</a>
      </div>
    )} />
  );
}

export function Favorites() {
  const tracks = useTracks();
  const list = useMemo(() => tracks.filter((t) => t.favorite), [tracks]);
  return <TrackList tracks={list} name="Favoris" from="Favoris" empty={<p className="vide">Touche le cœur d’un morceau pour le retrouver ici.</p>} />;
}

export function Artists() {
  const tracks = useTracks();
  const list = useMemo(() => {
    const n = new Map();
    tracks.forEach((t) => { const k = t.artist || 'Artiste inconnu'; n.set(k, [...(n.get(k) || []), t]); });
    return [...n].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }, [tracks]);
  return (
    <>
      <header className="entete"><h1>Artistes</h1></header>
      <ul className="index">{list.map(([name, ts]) => (
        <li key={name}><a href={`#/artiste/${encodeURIComponent(name)}`}><Vignette track={ts.find((t) => t.cover_path || t.cover_local) || ts[0]} /><b>{name}</b><i>{songs(ts.length)}</i></a></li>
      ))}</ul>
      {!list.length && <p className="vide">Les artistes apparaîtront avec tes premiers morceaux.</p>}
    </>
  );
}
export function Artist({ name }) {
  const tracks = useTracks();
  const list = useMemo(() => tracks.filter((t) => (t.artist || 'Artiste inconnu') === name), [tracks, name]);
  return <TrackList tracks={list} name={name} from={name} empty={<p className="vide">Plus aucun morceau de cet artiste.</p>} />;
}

export function NewPlaylist({ onClose }) {
  const [name, setName] = useState('');
  return (
    <Dialog title="Nouvelle playlist" onClose={onClose}>
      <form className="fiche" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const p = await addPlaylist(name.trim());
        onClose();
        location.hash = `#/playlist/${p.id}`;
      }}>
        <label>Nom<input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="plein">Créer</button>
      </form>
    </Dialog>
  );
}

export function Playlists() {
  const playlists = useStore((s) => s.playlists).filter((p) => !p.deleted);
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="entete"><h1>Playlists</h1>
        <div className="outils"><button type="button" className="plein" onClick={() => setOpen(true)}><Icon name="plus" />Nouvelle playlist</button></div></header>
      <ul className="index">{playlists.map((p) => <li key={p.id}><a href={`#/playlist/${p.id}`}><b>{p.name}</b><i>{songs(p.track_ids.length)}</i></a></li>)}</ul>
      {open && <NewPlaylist onClose={() => setOpen(false)} />}
    </>
  );
}

function Fill({ playlist, onClose }) {
  const tracks = useTracks().filter((t) => !playlist.track_ids.includes(t.id));
  const [picked, setPicked] = useState(new Set());
  const [words, setWords] = useState('');
  const shown = tracks.filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(words.toLowerCase()));
  return (
    <Dialog title="Remplir la playlist" onClose={onClose}>
      <form className="fiche" onSubmit={async (e) => { e.preventDefault(); await addToPlaylist(playlist.id, [...picked]); onClose(); }}>
        <label>Chercher<input type="search" value={words} onChange={(e) => setWords(e.target.value)} /></label>
        <ul className="cochables">{shown.map((t) => (
          <li key={t.id}><label><input type="checkbox" checked={picked.has(t.id)} onChange={() => { const n = new Set(picked); if (!n.delete(t.id)) n.add(t.id); setPicked(n); }} />
            <span><b>{t.title}</b><i>{t.artist}</i></span></label></li>
        ))}</ul>
        {!tracks.length && <p>Tous tes morceaux y sont déjà.</p>}
        <button type="submit" className="plein" disabled={!picked.size}>Ajouter {picked.size ? songs(picked.size).toLowerCase() : ''}</button>
      </form>
    </Dialog>
  );
}

export function Playlist({ id }) {
  const playlist = useStore((s) => s.playlists.find((p) => p.id === id && !p.deleted));
  const tracks = useTracks();
  const [open, setOpen] = useState(null);
  const list = useMemo(() => {
    const by = new Map(tracks.map((t) => [t.id, t]));
    return playlist ? playlist.track_ids.map((t) => by.get(t)).filter(Boolean) : [];
  }, [tracks, playlist]);
  if (!playlist) return <p className="vide">Cette playlist n’existe plus.</p>;
  const move = (from, to) => { const ids = list.map((t) => t.id); const [x] = ids.splice(from, 1); ids.splice(to, 0, x); editPlaylist(id, { track_ids: ids }); };
  const more = (
    <>
      <button type="button" className="creux" onClick={() => setOpen('fill')}><Icon name="plus" />Remplir</button>
      <button type="button" className="ico" aria-label="Plus d’actions sur la playlist" onClick={() => setOpen('menu')}><Icon name="more" /></button>
    </>
  );
  return (
    <>
      <TrackList key={id} tracks={list} name={playlist.name} from={playlist.name} ordered onMove={move} playlistId={id} extra={more}
        empty={<div className="vide"><p>Playlist vide. Remplis-la avec ta bibliothèque, ou dépose des fichiers directement ici.</p><div className="outils">{more}</div></div>} />
      {open === 'fill' && <Fill playlist={playlist} onClose={() => setOpen(null)} />}
      {open === 'menu' && (
        <Dialog title={playlist.name} onClose={() => setOpen(null)}>
          <ul className="actions">
            <li><button type="button" onClick={() => setOpen('name')}>Renommer</button></li>
            {list.some((t) => t.audio_path) && <li><button type="button" onClick={() => { setOpen(null); keepAll(list); }}>Tout garder sur cet appareil</button></li>}
            <li><button type="button" className="danger" onClick={() => setOpen('delete')}>Supprimer la playlist</button></li>
          </ul>
        </Dialog>
      )}
      {open === 'name' && (
        <Dialog title="Renommer" onClose={() => setOpen(null)}>
          <form className="fiche" onSubmit={(e) => { e.preventDefault(); const n = new FormData(e.currentTarget).get('name').trim(); if (n) editPlaylist(id, { name: n }); setOpen(null); }}>
            <label>Nom<input name="name" autoFocus defaultValue={playlist.name} /></label><button type="submit" className="plein">Enregistrer</button>
          </form>
        </Dialog>
      )}
      {open === 'delete' && (
        <Dialog title={`Supprimer « ${playlist.name} » ?`} onClose={() => setOpen(null)}>
          <div className="fiche"><p>Les morceaux restent dans ta bibliothèque.</p>
            <button type="button" className="plein" onClick={() => { setOpen(null); location.hash = '#/'; deletePlaylist(id); }}>Supprimer</button>
            <button type="button" className="creux" onClick={() => setOpen(null)}>Garder</button></div>
        </Dialog>
      )}
    </>
  );
}
