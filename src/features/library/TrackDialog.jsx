import { useState } from 'react';
import Dialog from '../../shared/Dialog';
import { useStore, editTrack, deleteTrack, addPlaylist, addToPlaylist, editPlaylist, dropAudio, toast } from './store';
import { enqueue, forget } from '../player/engine';
import { keepOffline } from '../sync/sync';
import { prepareCover } from '../import/analyse';
import * as idb from '../../shared/idb';

export function PlaylistPicker({ ids, onDone }) {
  const playlists = useStore((s) => s.playlists);
  const [name, setName] = useState('');
  const add = async (p) => { await addToPlaylist(p.id, ids); toast(`Ajouté à « ${p.name} ».`); onDone(); };
  return (
    <div className="choix">
      <ul>{playlists.filter((p) => !p.deleted).map((p) => <li key={p.id}><button type="button" onClick={() => add(p)}>{p.name}</button></li>)}</ul>
      <form className="duo" onSubmit={async (e) => { e.preventDefault(); if (name.trim()) add(await addPlaylist(name.trim())); }}>
        <label className="cache" htmlFor="nouvelle-pl">Nom de la nouvelle playlist</label>
        <input id="nouvelle-pl" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle playlist" />
        <button type="submit" className="plein">Créer</button>
      </form>
    </div>
  );
}

function Edit({ track, onClose }) {
  const [art, setArt] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const patch = {
      title: f.get('title').trim() || track.title, artist: f.get('artist').trim(), album: f.get('album').trim(), lyrics: f.get('lyrics').trim(),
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
      <label>Titre<input name="title" defaultValue={track.title} required /></label>
      <label>Artiste<input name="artist" defaultValue={track.artist} list="artistes" /></label>
      <label>Album<input name="album" defaultValue={track.album} /></label>
      <label>Étiquettes, séparées par des virgules<input name="tags" defaultValue={(track.tags || []).join(', ')} /></label>
      <label>Pochette<input type="file" accept="image/*" onChange={async (e) => {
        const f = e.target.files[0];
        if (f) setArt(await prepareCover(f).catch(() => { toast('Cette image est illisible.'); return null; }));
      }} /></label>
      <label>Paroles<textarea name="lyrics" rows="7" defaultValue={track.lyrics} /></label>
      <p className="aide">Avec des repères comme [01:23.40] au début des lignes, les paroles suivent la musique.</p>
      <button type="submit" className="plein">Enregistrer</button>
    </form>
  );
}

export default function TrackDialog({ id, playlistId, onClose }) {
  const track = useStore((s) => s.tracks.find((t) => t.id === id && !t.deleted));
  const here = useStore((s) => s.onDevice.has(id));
  const playlist = useStore((s) => s.playlists.find((p) => p.id === playlistId));
  const [step, setStep] = useState('menu');
  if (!track) return null;
  const then = (fn) => async () => { onClose(); await fn(); };
  const file = async () => {
    const blob = await idb.get('audio', id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${track.artist ? `${track.artist} - ` : ''}${track.title}.${{ 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' }[track.mime] || track.mime?.split('/')[1] || 'mp3'}`.replace(/[/\\:*?"<>|]/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  return (
    <Dialog title={step === 'playlist' ? 'Ajouter à une playlist' : track.title} onClose={onClose}>
      {step === 'edit' && <Edit track={track} onClose={onClose} />}
      {step === 'playlist' && <PlaylistPicker ids={[id]} onDone={onClose} />}
      {step === 'delete' && (
        <div className="fiche">
          <p>{track.source === 'youtube' ? 'Le lien disparaîtra de tous tes appareils.' : 'Le fichier disparaîtra de tous tes appareils. On ne peut pas revenir en arrière.'}</p>
          <button type="button" className="plein" onClick={then(() => { forget(id); return deleteTrack(id); })}>Supprimer « {track.title} »</button>
          <button type="button" className="creux" onClick={() => setStep('menu')}>Garder</button>
        </div>
      )}
      {step === 'menu' && (
        <ul className="actions">
          <li><button type="button" onClick={then(() => enqueue([id], true))}>Écouter juste après</button></li>
          <li><button type="button" onClick={then(() => enqueue([id], false))}>Ajouter à la file</button></li>
          <li><button type="button" onClick={() => setStep('playlist')}>Ajouter à une playlist</button></li>
          {playlist && <li><button type="button" onClick={then(() => editPlaylist(playlistId, { track_ids: playlist.track_ids.filter((t) => t !== id) }))}>Retirer de « {playlist.name} »</button></li>}
          <li><button type="button" onClick={() => setStep('edit')}>Modifier la fiche et les paroles</button></li>
          {track.artist && <li><button type="button" onClick={then(() => { location.hash = `#/artiste/${encodeURIComponent(track.artist)}`; })}>Voir {track.artist}</button></li>}
          {track.source === 'file' && !here && track.audio_path && <li><button type="button" onClick={then(() => keepOffline(track).then(() => toast('Gardé sur cet appareil.'), () => toast('Téléchargement impossible pour le moment.')))}>Garder sur cet appareil</button></li>}
          {track.source === 'file' && here && track.audio_path && <li><button type="button" onClick={then(() => dropAudio(id).then(() => toast('Retiré de cet appareil, toujours en ligne.')))}>Retirer de cet appareil</button></li>}
          {track.source === 'file' && here && <li><button type="button" onClick={then(file)}>Enregistrer le fichier ailleurs</button></li>}
          {track.origin && <li><a href={track.origin} target="_blank" rel="noreferrer">Voir la page d’origine</a></li>}
          <li><button type="button" className="danger" onClick={() => setStep('delete')}>Supprimer</button></li>
        </ul>
      )}
      {step === 'menu' && track.problem && <p className="aide">{track.problem}</p>}
    </Dialog>
  );
}
