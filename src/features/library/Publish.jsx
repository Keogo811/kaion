// Le choix de Keogo avant de montrer un morceau : à qui il est, son genre, et comment le visiteur l'entend.
import { useState } from 'react';
import { L } from '../../shared/lang';
import { genreNames, genreLabel, genreKey } from '../../shared/genres';
import { parseYouTube } from '../import/links';
import { editTrack, toast } from './store';

/** Publié, mais encore invisible : il manque le lien YouTube. */
export const isWaiting = (t) => t.published && t.kind === 'loved' && t.source === 'file' && !t.free && !t.youtube_id;
const FREE = /archive\.org/;

export default function PublishForm({ tracks, onDone }) {
  const one = tracks.length === 1 ? tracks[0] : null;
  const first = tracks[0];
  const [kind, setKind] = useState(first.kind || (first.source === 'youtube' || FREE.test(first.origin || '') ? 'loved' : 'mine'));
  const [genre, setGenre] = useState(one ? genreLabel(one.genre || '') : '');
  const [free, setFree] = useState(one ? one.free || FREE.test(one.origin || '') : false);
  const [link, setLink] = useState(one?.youtube_id ? `https://youtu.be/${one.youtube_id}` : '');
  const [error, setError] = useState('');
  const files = tracks.filter((t) => t.source === 'file');
  const asks = kind === 'loved' && files.length > 0;
  const send = async (e) => {
    e.preventDefault();
    const video = parseYouTube(link)?.video;
    if (asks && one && !free && !video) { setError(L('Paste a YouTube link, or tick the free licence box.', 'Colle un lien YouTube, ou coche la case de licence libre.')); return; }
    for (const t of tracks) {
      const patch = { published: true, kind, free: kind === 'loved' && free };
      if (one || genre.trim()) patch.genre = genreKey(genre);
      if (asks && one && video) patch.youtube_id = video;
      await editTrack(t.id, patch);
    }
    const hidden = asks && !one && !free ? files.filter((t) => !t.youtube_id).length : 0;
    toast(hidden ? L(`Published. ${hidden} still need a YouTube link before visitors can see them.`, `Publié. Il manque un lien YouTube à ${hidden} morceaux avant que les visiteurs les voient.`) : L('Published.', 'Publié.'));
    onDone();
  };
  return (
    <form className="fiche" onSubmit={send}>
      <div className="segments" role="radiogroup" aria-label={L('Whose song is it?', 'De qui est la chanson\u00a0?')}>
        {[['mine', L('My song', 'Ma chanson')], ['loved', L('A song I love', 'Une chanson que j’aime')]].map(([v, l]) => (
          <label key={v}><input type="radio" name="kind" checked={kind === v} onChange={() => setKind(v)} /><span>{l}</span></label>))}
      </div>
      <label>{L('Genre', 'Genre')}
        <input value={genre} onChange={(e) => setGenre(e.target.value)} list="genres" placeholder={L('Folk, Military, Anime…', 'Folk, Militaire, Anime…')} />
        <datalist id="genres">{genreNames().map((g) => <option key={g} value={g} />)}</datalist></label>
      {asks && (
        <>
          <p>{L('Visitors will hear songs by other artists in the official YouTube player. Your own file and its lyrics stay private.', 'Les visiteurs entendront les chansons des autres dans le lecteur officiel de YouTube. Ton fichier et ses paroles restent privés.')}</p>
          {one ? (
            <label>{L('YouTube link', 'Lien YouTube')}<input type="url" value={link} disabled={free} onChange={(e) => { setLink(e.target.value); setError(''); }} placeholder="https://youtu.be/…" />
              <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${one.artist} ${one.title}`)}`} target="_blank" rel="noreferrer">{L('Find it on YouTube', 'La chercher sur YouTube')}</a></label>
          ) : <p className="aide">{L('Each one will need its YouTube link: open its menu, then “How it appears on the site”.', 'Il faudra un lien YouTube pour chacune\u00a0: ouvre son menu, puis «\u00a0Son affichage sur le site\u00a0».')}</p>}
          <label className="bascule"><input type="checkbox" checked={free} onChange={(e) => { setFree(e.target.checked); setError(''); }} />
            {L('Public domain, free licence, or I have permission: visitors can hear the file itself', 'Domaine public, licence libre, ou j’ai l’autorisation\u00a0: les visiteurs peuvent entendre le fichier lui-même')}</label>
        </>
      )}
      {error && <p role="alert" className="erreur">{error}</p>}
      <p className="aide">{L('No one but you can change anything.', 'Personne d’autre que toi ne peut rien modifier.')}</p>
      <button type="submit" className="plein">{one?.published ? L('Save', 'Enregistrer') : L('Publish', 'Publier')}</button>
    </form>
  );
}
