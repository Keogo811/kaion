import { useState } from 'react';
import Dialog from '../../shared/Dialog';
import { L } from '../../shared/lang';
import { useStore, editTrack, deleteTrack, addPlaylist, addToPlaylist, editPlaylist, dropAudio, openPublish, toast } from './store';
import { enqueue, forget } from '../player/engine';
import { keepOffline } from '../sync/sync';
import { prepareCover } from '../import/analyse';
import { isWaiting } from './guess';
import { explain } from '../../shared/api';
import { genreNames, genreLabel, genreKey } from '../../shared/genres';
import LyricsEditor from '../lyrics/LyricsEditor';
import { share } from '../public/share';
import * as idb from '../../shared/idb';
import { TINTS, speciesOf } from '../player/couleurs';
import Ecoute from './Ecoute';

const NAMES = () => ({
  red: L('Red', 'Rouge'), coral: L('Coral', 'Corail'), gold: L('Gold', 'Doré'), lime: L('Lime', 'Citron vert'), jade: L('Jade', 'Jade'), teal: L('Teal', 'Turquoise'),
  azure: L('Azure', 'Azur'), indigo: L('Indigo', 'Indigo'), violet: L('Violet', 'Violet'), magenta: L('Magenta', 'Magenta'), rose: L('Rose', 'Rose'), white: L('White', 'Blanc'),
});
function Tint({ track }) {
  const names = NAMES();
  const dot = (value, label, t) => (
    <label key={value} title={label}><input type="radio" name="tint" value={value} defaultChecked={(track.tint || '') === value} /><span style={{ '--t': speciesOf(t).mid, '--p': speciesOf(t).tip }}><i className="cache">{label}</i></span></label>
  );
  return (
    <fieldset className="teintes"><legend>{L('Colour of its flower', 'Couleur de sa fleur')}</legend>
      <div>{dot('', L('Automatic', 'Automatique'), { ...track, tint: null })}{Object.keys(TINTS).map((k) => dot(k, names[k], { id: k, tint: k }))}</div>
      <p className="aide">{L('The first one is automatic: it comes from the cover.', 'La première est automatique : elle vient de la pochette.')}</p></fieldset>
  );
}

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

function Edit({ track, onClose }) {
  const [art, setArt] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const patch = {
      title: f.get('title').trim() || track.title, artist: f.get('artist').trim(), album: f.get('album').trim(), genre: genreKey(f.get('genre')), tint: f.get('tint') || null,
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
      <label>Genre<input name="genre" defaultValue={genreLabel(track.genre || '')} list="genres-fiche" /><datalist id="genres-fiche">{genreNames().map((g) => <option key={g} value={g} />)}</datalist></label>
      <label>{L('Tags, separated by commas', 'Étiquettes, séparées par des virgules')}<input name="tags" defaultValue={(track.tags || []).join(', ')} /></label>
      <label>{L('Cover', 'Pochette')}<input type="file" accept="image/*" onChange={async (e) => {
        const f = e.target.files[0];
        if (f) setArt(await prepareCover(f).catch(() => { toast(L('This image can’t be read.', 'Cette image est illisible.')); return null; }));
      }} /></label>
      <Tint track={track} />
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
  const titles = { sound: L('Its real sound', 'Son vrai son'), playlist: L('Add to a playlist', 'Ajouter à une playlist') };
  return (
    <Dialog title={titles[step] || track.title} onClose={onClose}>
      {step === 'edit' && <Edit track={track} onClose={onClose} />}
      {step === 'sound' && <Ecoute track={track} onClose={onClose} />}
      {step === 'playlist' && <PlaylistPicker ids={[id]} onDone={onClose} />}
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
            ? <>{isWaiting(track) && item(L('Add its YouTube link', 'Ajouter son lien YouTube'), then(() => openPublish([id], 'links')))}{item(L('How it appears on the site', 'Son affichage sur le site'), then(() => openPublish([id])))}{item(L('Copy its public link', 'Copier son lien public'), then(() => share(track)))}{item(L('Remove from the public site', 'Retirer du site public'), then(() => editTrack(id, { published: false })))}</>
            : item(L('Publish on the site', 'Publier sur le site'), then(() => openPublish([id])))}
          <li><a href={`#/song/${id}`} onClick={onClose}>{L('Open its page', 'Ouvrir sa page')}</a></li>
          {item(L('Edit details and cover', 'Modifier la fiche et la pochette'), () => setStep('edit'))}
          {item(L('Lyrics, translation, romaji', 'Paroles, traduction, romaji'), () => setStep('lyrics'))}
          {track.youtube_id && item(track.motion_path || track.motion_local ? L('Measure its sound again', 'Mesurer de nouveau le son') : L('Give its flower the real sound', 'Donner à sa fleur le vrai son'), () => setStep('sound'))}
          {track.artist && <li><a href={`#/artist/${encodeURIComponent(track.artist)}`} onClick={onClose}>{L(`See ${track.artist}`, `Voir ${track.artist}`)}</a></li>}
          {track.source === 'file' && !here && track.audio_path && item(L('Keep on this device', 'Garder sur cet appareil'), then(() => keepOffline(track).then(() => toast(L('Kept on this device.', 'Gardé sur cet appareil.')), () => toast(L('It can’t be downloaded right now.', 'Téléchargement impossible pour le moment.')))))}
          {track.source === 'file' && here && track.audio_path && item(L('Remove from this device', 'Retirer de cet appareil'), then(() => dropAudio(id).then(() => toast(L('Removed from this device, still online.', 'Retiré de cet appareil, toujours en ligne.')))))}
          {track.source === 'file' && here && item(L('Save the file elsewhere', 'Enregistrer le fichier ailleurs'), then(file))}
          {track.origin && <li><a href={track.origin} target="_blank" rel="noreferrer">{L('See where it came from', 'Voir la page d’origine')}</a></li>}
          {item(L('Delete', 'Supprimer'), () => setStep('delete'), 'danger')}
        </ul>
      )}
      {step === 'menu' && isWaiting(track) && <p className="aide">{L('Visitors can’t see it yet: it needs a YouTube link.', 'Les visiteurs ne le voient pas encore : il lui faut un lien YouTube.')}</p>}
      {step === 'menu' && track.problem && <p className="aide">{explain(track.problem)}</p>}
    </Dialog>
  );
}
