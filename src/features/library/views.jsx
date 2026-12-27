import { useMemo, useState } from 'react';
import Dialog from '../../shared/Dialog';
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { songs } from '../../shared/format';
import { useStore, addPlaylist, editPlaylist, deletePlaylist, addToPlaylist, openPublish } from './store';
import { isWaiting } from './guess';
import { PickToPublish } from './Publish';
import TrackList, { keepAll } from './TrackList';
import { Vignette } from './TrackRow';

const useTracks = () => {
  const all = useStore((s) => s.tracks);
  return useMemo(() => all.filter((t) => !t.deleted), [all]);
};

export function Library() {
  const tracks = useTracks();
  const online = useStore((s) => s.mode === 'online');
  return (
    <TrackList tracks={tracks} name={L('Library', 'Bibliothèque')} from={L('Library', 'Bibliothèque')} empty={(
      <div className="vide">
        <p>{L('No flower has grown here yet. Drop your audio files on this page, or paste a YouTube link anywhere.', 'La première fleur n’a pas encore poussé. Dépose ici tes fichiers audio, ou colle un lien YouTube n’importe où dans la page.')}</p>
        {online && <p>{L('Your songs are on another device? Open Kaion there, sign in, and leave the page open while it sends them.', 'Tes morceaux sont sur un autre appareil\u00a0? Ouvre Kaion là-bas, connecte-toi, et laisse la page ouverte pendant l’envoi.')}</p>}
        <a className="plein" href="#/add"><Icon name="plus" />{L('Add music', 'Ajouter de la musique')}</a>
      </div>
    )} />
  );
}

export function Favorites() {
  const tracks = useTracks();
  const list = useMemo(() => tracks.filter((t) => t.favorite), [tracks]);
  return <TrackList tracks={list} name={L('Favourites', 'Favoris')} from={L('Favourites', 'Favoris')} empty={<p className="vide">{L('Touch the heart of a song to find it here.', 'Touche le cœur d’un morceau pour le retrouver ici.')}</p>} />;
}

export function Published() {
  const tracks = useTracks();
  const [open, setOpen] = useState(false);
  const list = useMemo(() => tracks.filter((t) => t.published), [tracks]);
  const blind = list.filter(isWaiting).map((t) => t.id);
  const add = <button type="button" className={list.length ? 'creux' : 'plein'} onClick={() => setOpen(true)}><Icon name="plus" />{L('Publish songs', 'Publier des morceaux')}</button>;
  return (
    <>
      <TrackList tracks={list} name={L('On the site', 'Sur le site')} from={L('On the site', 'Sur le site')} extra={add}
        note={(
          <>
            <p><a href="/?visitor" target="_blank" rel="noreferrer">{L('See the site as a visitor', 'Voir le site comme un visiteur')}</a></p>
            {blind.length > 0 && <p className="erreur">{L(`${songs(blind.length)} hidden until you add a YouTube link.`, `${songs(blind.length)} invisible${blind.length > 1 ? 's' : ''} tant qu’il manque un lien YouTube.`)} <button type="button" className="lien" onClick={() => openPublish(blind, 'links')}>{L('Add the links', 'Ajouter les liens')}</button></p>}
          </>
        )}
        empty={<div className="vide"><p>{tracks.length ? L('Nothing is public yet. Choose the songs you want to show.', 'Rien n’est public pour l’instant. Choisis les morceaux à montrer.') : L('Add some music first, then choose what to show here.', 'Ajoute d’abord de la musique, puis choisis ce que tu montres ici.')}</p>{tracks.length > 0 && add}</div>} />
      {open && <PickToPublish onClose={() => setOpen(false)} />}
    </>
  );
}

export function Artists() {
  const tracks = useTracks();
  const list = useMemo(() => {
    const n = new Map();
    tracks.forEach((t) => { const k = t.artist || L('Unknown artist', 'Artiste inconnu'); n.set(k, [...(n.get(k) || []), t]); });
    return [...n].sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  }, [tracks]);
  return (
    <>
      <header className="entete"><h1>{L('Artists', 'Artistes')}</h1></header>
      <ul className="index">{list.map(([name, ts]) => (
        <li key={name}><a href={`#/artist/${encodeURIComponent(name)}`}><Vignette track={ts.find((t) => t.cover_path || t.cover_local) || ts[0]} /><b>{name}</b><i>{songs(ts.length)}</i></a></li>
      ))}</ul>
      {!list.length && <p className="vide">{L('Artists will appear with your first songs.', 'Les artistes apparaîtront avec tes premiers morceaux.')}</p>}
    </>
  );
}
export function Artist({ name }) {
  const tracks = useTracks();
  const list = useMemo(() => tracks.filter((t) => (t.artist || L('Unknown artist', 'Artiste inconnu')) === name), [tracks, name]);
  return <TrackList tracks={list} name={name} from={name} empty={<p className="vide">{L('No songs left by this artist.', 'Plus aucun morceau de cet artiste.')}</p>} />;
}

export function NewPlaylist({ onClose }) {
  const [name, setName] = useState('');
  return (
    <Dialog title={L('New playlist', 'Nouvelle playlist')} onClose={onClose}>
      <form className="fiche" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const p = await addPlaylist(name.trim());
        onClose();
        location.hash = `#/playlist/${p.id}`;
      }}>
        <label>{L('Name', 'Nom')}<input autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button type="submit" className="plein">{L('Create', 'Créer')}</button>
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
        <div className="outils"><button type="button" className="plein" onClick={() => setOpen(true)}><Icon name="plus" />{L('New playlist', 'Nouvelle playlist')}</button></div></header>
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
    <Dialog title={L('Fill the playlist', 'Remplir la playlist')} onClose={onClose}>
      <form className="fiche" onSubmit={async (e) => { e.preventDefault(); await addToPlaylist(playlist.id, [...picked]); onClose(); }}>
        <label>{L('Search', 'Chercher')}<input type="search" value={words} onChange={(e) => setWords(e.target.value)} /></label>
        <ul className="cochables">{shown.map((t) => (
          <li key={t.id}><label><input type="checkbox" checked={picked.has(t.id)} onChange={() => { const n = new Set(picked); if (!n.delete(t.id)) n.add(t.id); setPicked(n); }} />
            <span><b>{t.title}</b><i>{t.artist}</i></span></label></li>
        ))}</ul>
        {!tracks.length && <p>{L('All your songs are already in it.', 'Tous tes morceaux y sont déjà.')}</p>}
        <button type="submit" className="plein" disabled={!picked.size}>{L('Add', 'Ajouter')} {picked.size ? songs(picked.size) : ''}</button>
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
  if (!playlist) return <p className="vide">{L('This playlist no longer exists.', 'Cette playlist n’existe plus.')}</p>;
  const move = (from, to) => { const ids = list.map((t) => t.id); const [x] = ids.splice(from, 1); ids.splice(to, 0, x); editPlaylist(id, { track_ids: ids }); };
  const more = (
    <>
      <button type="button" className="creux" onClick={() => setOpen('fill')}><Icon name="plus" />{L('Fill', 'Remplir')}</button>
      <button type="button" className="ico" aria-label={L('More actions for the playlist', 'Plus d’actions sur la playlist')} onClick={() => setOpen('menu')}><Icon name="more" /></button>
    </>
  );
  return (
    <>
      <TrackList key={id} tracks={list} name={playlist.name} from={playlist.name} ordered onMove={move} playlistId={id} extra={more}
        empty={<div className="vide"><p>{L('Empty playlist. Fill it from your library, or drop files right here.', 'Playlist vide. Remplis-la avec ta bibliothèque, ou dépose des fichiers directement ici.')}</p><div className="outils">{more}</div></div>} />
      {open === 'fill' && <Fill playlist={playlist} onClose={() => setOpen(null)} />}
      {open === 'menu' && (
        <Dialog title={playlist.name} onClose={() => setOpen(null)}>
          <ul className="actions">
            <li><button type="button" onClick={() => setOpen('name')}>{L('Rename', 'Renommer')}</button></li>
            <li><button type="button" onClick={() => { setOpen(null); editPlaylist(id, { published: !playlist.published }); }}>{playlist.published ? L('Remove from the public site', 'Retirer du site public') : L('Show on the public site (its published songs only)', 'Montrer sur le site public (ses morceaux publiés seulement)')}</button></li>
            {list.some((t) => t.audio_path) && <li><button type="button" onClick={() => { setOpen(null); keepAll(list); }}>{L('Keep it all on this device', 'Tout garder sur cet appareil')}</button></li>}
            <li><button type="button" className="danger" onClick={() => setOpen('delete')}>{L('Delete the playlist', 'Supprimer la playlist')}</button></li>
          </ul>
        </Dialog>
      )}
      {open === 'name' && (
        <Dialog title={L('Rename', 'Renommer')} onClose={() => setOpen(null)}>
          <form className="fiche" onSubmit={(e) => { e.preventDefault(); const n = new FormData(e.currentTarget).get('name').trim(); if (n) editPlaylist(id, { name: n }); setOpen(null); }}>
            <label>{L('Name', 'Nom')}<input name="name" autoFocus defaultValue={playlist.name} /></label><button type="submit" className="plein">{L('Save', 'Enregistrer')}</button>
          </form>
        </Dialog>
      )}
      {open === 'delete' && (
        <Dialog title={L(`Delete “${playlist.name}”?`, `Supprimer « ${playlist.name} » ?`)} onClose={() => setOpen(null)}>
          <div className="fiche"><p>{L('The songs stay in your library.', 'Les morceaux restent dans ta bibliothèque.')}</p>
            <button type="button" className="plein" onClick={() => { setOpen(null); location.hash = '#/'; deletePlaylist(id); }}>{L('Delete', 'Supprimer')}</button>
            <button type="button" className="creux" onClick={() => setOpen(null)}>{L('Keep', 'Garder')}</button></div>
        </Dialog>
      )}
    </>
  );
}
