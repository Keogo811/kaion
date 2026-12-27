import { useMemo, useState } from 'react';
import Icon from '../../shared/Icon';
import Dialog from '../../shared/Dialog';
import Sortable from '../../shared/Sortable';
import { L, useLang } from '../../shared/lang';
import { length, plain, songs } from '../../shared/format';
import { useStore, useOwner, editTrack, deleteTrack, getState, toast } from './store';
import { playList, shuffleList, enqueue, forget } from '../player/engine';
import { keepOffline } from '../sync/sync';
import TrackRow from './TrackRow';
import TrackDialog, { PlaylistPicker, PublishNote } from './TrackDialog';

const SORTS = {
  recent: [['Latest', 'Derniers ajoutés'], (a, b) => (a.created_at < b.created_at ? 1 : -1)],
  title: [['Title', 'Titre'], (a, b) => a.title.localeCompare(b.title, 'fr')],
  artist: [['Artist', 'Artiste'], (a, b) => a.artist.localeCompare(b.artist, 'fr') || a.album.localeCompare(b.album, 'fr') || a.title.localeCompare(b.title, 'fr')],
  plays: [['Most played', 'Les plus écoutés'], (a, b) => (b.plays || 0) - (a.plays || 0)],
  forgotten: [['Forgotten', 'Les plus oubliés'], (a, b) => (a.played_at || '').localeCompare(b.played_at || '')],
};
const savedSort = () => { try { return SORTS[localStorage.getItem('kaion.tri')] ? localStorage.getItem('kaion.tri') : 'recent'; } catch { return 'recent'; } };

/** Garde plusieurs morceaux sur l'appareil, l'un après l'autre. */
export async function keepAll(list) {
  const todo = list.filter((t) => t.source === 'file' && t.audio_path && !getState().onDevice.has(t.id));
  if (!todo.length) { toast(L('Everything is already on this device.', 'Tout est déjà sur cet appareil.')); return; }
  let bad = 0;
  for (const [i, t] of todo.entries()) {
    toast(L(`Downloading ${i + 1} of ${todo.length}`, `Téléchargement ${i + 1} sur ${todo.length}`));
    try { await keepOffline(t); } catch (e) { bad++; if (e?.name === 'QuotaExceededError') { toast(L('No space left on this device.', 'Plus de place sur cet appareil.')); return; } }
  }
  toast(bad ? L(`${songs(todo.length - bad)} on this device, ${bad} failed.`, `${songs(todo.length - bad)} sur cet appareil, ${bad} en échec.`) : L('Everything is on this device.', 'Tout est sur cet appareil.'));
}

export default function TrackList({ tracks, name, from, ordered, onMove, playlistId, extra, empty, note }) {
  useLang();
  const owner = useOwner();
  const [words, setWords] = useState('');
  const [sort, setSort] = useState(savedSort);
  const [tag, setTag] = useState(null);
  const [menu, setMenu] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [ask, setAsk] = useState(null);
  const [sorting, setSorting] = useState(false);
  const online = useStore((s) => s.online);

  const tags = useMemo(() => {
    const n = new Map();
    tracks.forEach((t) => t.tags?.forEach((x) => n.set(x, (n.get(x) || 0) + 1)));
    return [...n].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }, [tracks]);
  const shown = useMemo(() => {
    const parts = plain(words).split(/\s+/).filter(Boolean);
    let list = tracks.filter((t) => (!tag || t.tags?.includes(tag)) && parts.every((p) => plain(`${t.title} ${t.artist} ${t.album} ${(t.tags || []).join(' ')}`).includes(p)));
    if (!ordered) list = [...list].sort(SORTS[sort][1]);
    return list;
  }, [tracks, words, sort, tag, ordered]);
  const ids = shown.map((t) => t.id);
  const time = shown.reduce((s, t) => s + (t.duration || 0), 0);
  const pick = (id) => setChosen((c) => { const n = new Set(c); if (!n.delete(id)) n.add(id); return n; });
  const all = chosen ? shown.filter((t) => chosen.has(t.id)) : [];

  return (
    <>
      <header className="entete">
        <h1>{name}</h1>
        <p>{songs(shown.length)}{time ? `, ${length(time)}` : ''}{!online && L('. No internet: songs kept here still play.', '. Sans internet : les morceaux gardés ici restent disponibles.')}</p>
        {note}
        {tracks.length > 0 && (
          <div className="outils">
            <button type="button" className="plein" onClick={() => playList(ids, null, from)}><Icon name="play" />{L('Play', 'Écouter')}</button>
            <button type="button" className="creux" onClick={() => shuffleList(ids, from)}><Icon name="shuffle" />{L('Shuffle', 'Mélanger')}</button>
            {extra}
          </div>
        )}
      </header>
      {tracks.length === 0 ? empty : (
        <>
          <div className="filtres">
            <label className="recherche"><Icon name="search" /><span className="cache">{L('Search', 'Chercher')}</span>
              <input id="recherche" type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder={L('Title, artist, tag', 'Titre, artiste, étiquette')} /></label>
            {!ordered && (
              <label className="tri"><span className="cache">{L('Sort by', 'Trier par')}</span>
                <select value={sort} onChange={(e) => { setSort(e.target.value); try { localStorage.setItem('kaion.tri', e.target.value); } catch { /* sans mémoire */ } }}>
                  {Object.entries(SORTS).filter(([k]) => owner || !['plays', 'forgotten'].includes(k)).map(([k, [label]]) => <option key={k} value={k}>{L(...label)}</option>)}
                </select></label>
            )}
            {onMove && !words && !tag && tracks.length > 1 && <button type="button" className="lien" aria-pressed={sorting} onClick={() => { setSorting(!sorting); setChosen(null); }}>{sorting ? L('Done', 'Terminé') : L('Reorder', 'Ranger')}</button>}
            {owner && !sorting && <button type="button" className="lien" onClick={() => setChosen(chosen ? null : new Set())}>{chosen ? L('Cancel', 'Annuler') : L('Select', 'Choisir')}</button>}
          </div>
          {tags.length > 0 && (
            <div className="etiquettes">{tags.slice(0, 30).map((t) => <button type="button" key={t} aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)}>{t}</button>)}</div>
          )}
          {sorting && !words && !tag ? (
            <Sortable className="registre" items={shown} keyOf={(t) => t.id} onMove={onMove}>
              {(t, i, handle) => <TrackRow track={t} number={i + 1} handle={handle} onPlay={(id) => playList(ids, id, from)} />}
            </Sortable>
          ) : (
            <ol className="registre">
              {shown.map((t, i) => (
                <li key={t.id}><TrackRow track={t} number={i + 1} onPlay={(id) => playList(ids, id, from)} onMenu={setMenu}
                  selecting={Boolean(chosen)} selected={chosen?.has(t.id)} onSelect={pick} /></li>
              ))}
            </ol>
          )}
          {shown.length === 0 && <p className="rien">{L('Nothing matches this search.', 'Rien ne correspond à cette recherche.')}</p>}
        </>
      )}
      {chosen && (
        <div className="lot" role="group" aria-label={L('Actions on the selection', 'Actions sur la sélection')}>
          <span>{L(`${chosen.size} selected`, `${chosen.size} ${chosen.size > 1 ? 'choisis' : 'choisi'}`)}</span>
          <button type="button" className="lien" onClick={() => setChosen(chosen.size === shown.length ? new Set() : new Set(ids))}>{chosen.size === shown.length ? L('None', 'Aucun') : L('All', 'Tous')}</button>
          <button type="button" className="lien" disabled={!chosen.size} onClick={() => setAsk('playlist')}>Playlist</button>
          <button type="button" className="lien" disabled={!chosen.size} onClick={() => { enqueue(all.map((t) => t.id), false); setChosen(null); }}>{L('Queue', 'File')}</button>
          <button type="button" className="lien" disabled={!chosen.size} onClick={() => setAsk('publish')}>{L('Publish', 'Publier')}</button>
          {all.some((t) => t.audio_path) && <button type="button" className="lien" onClick={() => { keepAll(all); setChosen(null); }}>{L('Keep offline', 'Hors ligne')}</button>}
          <button type="button" className="lien danger" disabled={!chosen.size} onClick={() => setAsk('delete')}>{L('Delete', 'Supprimer')}</button>
        </div>
      )}
      {ask === 'playlist' && <Dialog title={L(`Add ${songs(chosen.size)}`, `Ajouter ${songs(chosen.size)}`)} onClose={() => setAsk(null)}><PlaylistPicker ids={all.map((t) => t.id)} onDone={() => { setAsk(null); setChosen(null); }} /></Dialog>}
      {ask === 'publish' && <Dialog title={L(`Publish ${songs(chosen.size)}?`, `Publier ${songs(chosen.size)} ?`)} onClose={() => setAsk(null)}><PublishNote many={chosen.size > 1} onNo={() => setAsk(null)} onYes={async () => { setAsk(null); setChosen(null); for (const t of all) if (!t.published) await editTrack(t.id, { published: true }); toast(L('Published.', 'Publié.')); }} /></Dialog>}
      {ask === 'delete' && (
        <Dialog title={L(`Delete ${songs(chosen.size)}?`, `Supprimer ${songs(chosen.size)} ?`)} onClose={() => setAsk(null)}>
          <div className="fiche"><p>{L('They will disappear from all your devices. This can’t be undone.', 'Ils disparaîtront de tous tes appareils. On ne peut pas revenir en arrière.')}</p>
            <button type="button" className="plein" onClick={async () => { setAsk(null); setChosen(null); for (const t of all) { forget(t.id); await deleteTrack(t.id); } }}>{L('Delete', 'Supprimer')}</button>
            <button type="button" className="creux" onClick={() => setAsk(null)}>{L('Keep', 'Garder')}</button></div>
        </Dialog>
      )}
      {menu && <TrackDialog id={menu} playlistId={playlistId} onClose={() => setMenu(null)} />}
    </>
  );
}
