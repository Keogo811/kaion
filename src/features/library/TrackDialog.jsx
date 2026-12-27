import { useState } from 'react';
import Dialog from '../../shared/Dialog';
import { L } from '../../shared/lang';
import { useStore, editTrack, deleteTrack, addPlaylist, addToPlaylist, editPlaylist, dropAudio, toast } from './store';
import { enqueue, forget } from '../player/engine';
import { keepOffline } from '../sync/sync';
import { prepareCover } from '../import/analyse';
import LyricsEditor from '../lyrics/LyricsEditor';
import { share } from '../public/share';
import * as idb from '../../shared/idb';

export function PlaylistPicker({ ids, onDone }) {
  const playlists = useStore((s) => s.playlists);
  const [name, setName] = useState('');
  const add = async (p) => { await addToPlaylist(p.id, ids); toast(L(`Added to “${p.name}”.`, `Ajouté à «\u00a0${p.name}\u00a0».`)); onDone(); };
  return (
    <div className="choix">
      <ul>{playlists.filter((p) => !p.deleted).map((p) => <li key={p.id}><button type="button" onClick={() => add(p)}>{p.name}</button></li>)}</ul>
      <form className="duo" onSubmit={async (e) => { e.preventDefault(); if (name.trim()) add(await addPlaylist(name.trim())); }}>
        <label className="cache" htmlFor="nouvelle-pl">{L('Name of the new playlist', 'Nom de la nouvelle playlist')}</label>
        <input id="nouvelle-pl" value={name} onChange={(e) => setName(e.target.value)} placeholder={L('New playlist', 'Nouvelle playlist')} />
        <button type="submit" className="plein">{L('Create', 'Créer')}</button>
      </form>
    </div>
  );
}

/** Rappel affiché avant de rendre un morceau public. */
export function PublishNote({ many, onYes, onNo }) {
  return (
    <div className="fiche">
      <p>{many
        ? L('Anyone will be able to listen to these songs and read their lyrics. No one else can change anything.', 'Tout le monde pourra écouter ces morceaux et lire leurs paroles. Personne d’autre ne peut rien modifier.')
        : L('Anyone will be able to listen to it and read its lyrics. No one else can change anything.', 'Tout le monde pourra l’écouter et lire ses paroles. Personne d’autre ne peut rien modifier.')}</p>
      <p>{L('Publish only music you made or have the right to share.', 'Ne publie que de la musique que tu as faite ou que tu as le droit de partager.')}</p>
      <button type="button" className="plein" onClick={onYes}>{L('Publish', 'Publier')}</button>
      <button type="button" className="creux" onClick={onNo}>{L('Keep private', 'Garder privé')}</button>
    </div>
  );
}

function Edit({ track, onClose }) {
  const [art, setArt] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const patch = {
      title: f.get('title').trim() || track.title, artist: f.get('artist').trim(), album: f.get('album').trim(),
      tags: [...new Set(f.get('tags').split(',').map((t) => t.trim()).filter(Boolean))],
    };
    if (art) {
      await idb.put('covers', track.id, art.blob);
      Object.assign(patch, { color: art.color, cover_local: true, cover_stamp: Date.now() });
    }
    await editTrack(track.id, patch);
    onClose();
  };
  return (
    <form className="fiche" onSubmit={save}>
      <label>{L('Title', 'Titre')}<input name="title" defaultValue={track.title} required /></label>
      <label>{L('Artist', 'Artiste')}<input name="artist" defaultValue={track.artist} /></label>
      <label>Album<input name="album" defaultValue={track.album} /></label>
      <label>{L('Tags, separated by commas', 'Étiquettes, séparées par des virgules')}<input name="tags" defaultValue={(track.tags || []).join(', ')} /></label>
      <label>{L('Cover', 'Pochette')}<input type="file" accept="image/*" onChange={async (e) => {
        const f = e.target.files[0];
        if (f) setArt(await prepareCover(f).catch(() => { toast(L('This image can’t be read.', 'Cette image est illisible.')); return null; }));
      }} /></label>
      <button type="submit" className="plein">{L('Save', 'Enregistrer')}</button>
    </form>
  );
}

export default function TrackDialog({ id, playlistId, onClose }) {
  const track = useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
  const here = useStore((s) => s.onDevice.has(id));
  const playlist = useStore((s) => s.playlists.find((p) => p.id === playlistId));
  const [step, setStep] = useState('menu');
  if (!track) return null;
  if (step === 'lyrics') return <LyricsEditor track={track} step="text" onClose={onClose} />;
  const then = (fn) => async () => { onClose(); await fn(); };
  const file = async () => {
    const blob = await idb.get('audio', id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${track.artist ? `${track.artist} - ` : ''}${track.title}.${{ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' }[track.mime] || track.mime?.split('/')[1] || 'mp3'}`.replace(/[/\\:*?"<>|]/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  const item = (label, fn, className) => <li><button type="button" className={className} onClick={fn}>{label}</button></li>;
  const titles = { playlist: L('Add to a playlist', 'Ajouter à une playlist'), publish: L(`Publish ${track.title}?`, `Publier ${track.title}\u00a0?`) };
  return (
    <Dialog title={titles[step] || track.title} onClose={onClose}>
      {step === 'edit' && <Edit track={track} onClose={onClose} />}
      {step === 'playlist' && <PlaylistPicker ids={[id]} onDone={onClose} />}
      {step === 'publish' && <PublishNote onNo={onClose} onYes={then(() => editTrack(id, { published: true }).then(() => toast(L('Published.', 'Publié.'))))} />}
      {step === 'delete' && (
        <div className="fiche">
          <p>{track.source === 'youtube' ? L('The link will disappear from all your devices.', 'Le lien disparaîtra de tous tes appareils.') : L('The file will disappear from all your devices. This can’t be undone.', 'Le fichier disparaîtra de tous tes appareils. On ne peut pas revenir en arrière.')}</p>
          <button type="button" className="plein" onClick={then(() => { forget(id); return deleteTrack(id); })}>{L(`Delete “${track.title}”`, `Supprimer «\u00a0${track.title}\u00a0»`)}</button>
          <button type="button" className="creux" onClick={() => setStep('menu')}>{L('Keep', 'Garder')}</button>
        </div>
      )}
      {step === 'menu' && (
        <ul className="actions">
          {item(L('Play next', 'Écouter juste après'), then(() => enqueue([id], true)))}
          {item(L('Add to the queue', 'Ajouter à la file'), then(() => enqueue([id], false)))}
          {item(L('Add to a playlist', 'Ajouter à une playlist'), () => setStep('playlist'))}
          {playlist && item(L(`Remove from “${playlist.name}”`, `Retirer de «\u00a0${playlist.name}\u00a0»`), then(() => editPlaylist(playlistId, { track_ids: playlist.track_ids.filter((t) => t !== id) })))}
          {track.published
            ? <>{item(L('Copy its public link', 'Copier son lien public'), then(() => share(track)))}{item(L('Remove from the public site', 'Retirer du site public'), then(() => editTrack(id, { published: false })))}</>
            : item(L('Publish on the site', 'Publier sur le site'), () => setStep('publish'))}
          <li><a href={`#/song/${id}`} onClick={onClose}>{L('Open its page', 'Ouvrir sa page')}</a></li>
          {item(L('Edit details and cover', 'Modifier la fiche et la pochette'), () => setStep('edit'))}
          {item(L('Lyrics and translation', 'Paroles et traduction'), () => setStep('lyrics'))}
          {track.artist && <li><a href={`#/artist/${encodeURIComponent(track.artist)}`} onClick={onClose}>{L(`See ${track.artist}`, `Voir ${track.artist}`)}</a></li>}
          {track.source === 'file' && !here && track.audio_path && item(L('Keep on this device', 'Garder sur cet appareil'), then(() => keepOffline(track).then(() => toast(L('Kept on this device.', 'Gardé sur cet appareil.')), () => toast(L('It can’t be downloaded right now.', 'Téléchargement impossible pour le moment.')))))}
          {track.source === 'file' && here && track.audio_path && item(L('Remove from this device', 'Retirer de cet appareil'), then(() => dropAudio(id).then(() => toast(L('Removed from this device, still online.', 'Retiré de cet appareil, toujours en ligne.')))))}
          {track.source === 'file' && here && item(L('Save the file elsewhere', 'Enregistrer le fichier ailleurs'), then(file))}
          {track.origin && <li><a href={track.origin} target="_blank" rel="noreferrer">{L('See where it came from', 'Voir la page d’origine')}</a></li>}
          {item(L('Delete', 'Supprimer'), () => setStep('delete'), 'danger')}
        </ul>
      )}
      {step === 'menu' && track.problem && <p className="aide">{track.problem}</p>}
    </Dialog>
  );
}
