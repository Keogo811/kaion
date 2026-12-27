import { useRef, useState } from 'react';
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { clock, songs } from '../../shared/format';
import { useStore, openPublish, toast } from '../library/store';
import { importFiles, importAll, importLink } from './importer';
import { parseYouTube } from './links';
import { addVideo, playlistVideos } from './youtube';
import { searchArchive, archiveFiles, archiveJob } from './archive';

/** Range chaque lien : vidéo, playlist YouTube ou fichier audio. */
export async function importLinks(text, box, playlistId) {
  const links = text.split(/\s+/).filter((l) => /^(https?:\/\/|www\.|m\.|music\.|youtu)/i.test(l));
  if (!links.length) { toast(L('I can’t see a link in there.', 'Je ne vois pas de lien là-dedans.')); return; }
  const jobs = [];
  for (const link of links) {
    const yt = parseYouTube(link);
    if (yt?.playlist && !yt.video) {
      if (!box) { toast(L('For a whole YouTube playlist, use the Add page.', 'Pour une playlist YouTube entière, passe par la page Ajouter.')); continue; }
      try {
        const ids = await playlistVideos(yt.playlist, box);
        jobs.push(...ids.map((id, i) => ({ name: L(`Video ${i + 1} of ${ids.length}`, `Vidéo ${i + 1} sur ${ids.length}`), run: () => addVideo(id) })));
      } catch (e) { toast(e.message); } finally { box.replaceChildren(); }
    } else if (yt) jobs.push({ name: L('YouTube video', 'Vidéo YouTube'), run: () => addVideo(yt.video) });
    else if (/^https?:/i.test(link)) jobs.push({ name: link.split('/').pop() || link, run: () => importLink(link) });
  }
  if (jobs.length) await importAll(jobs, playlistId);
}

function Archive() {
  const [found, setFound] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const search = async (words) => {
    setBusy(true); setOpen(null);
    try { setFound(await searchArchive(words)); } catch (e) { setFound(null); toast(e.message); }
    setBusy(false);
  };
  const show = async (item) => {
    if (open?.id === item.id) { setOpen(null); return; }
    setOpen({ id: item.id, files: null });
    try { const files = await archiveFiles(item.id); setOpen({ id: item.id, files }); } catch (e) { setOpen(null); toast(e.message); }
  };
  return (
    <>
      <form className="duo" onSubmit={(e) => { e.preventDefault(); search(new FormData(e.currentTarget).get('q')); }}>
        <label className="cache" htmlFor="archive">{L('Search Internet Archive', 'Chercher dans Internet Archive')}</label>
        <input id="archive" name="q" type="search" placeholder="military march, folk song…" />
        <button type="submit" className="plein" disabled={busy}>{busy ? L('Searching', 'Recherche') : L('Search', 'Chercher')}</button>
      </form>
      {found?.length === 0 && <p>{L('Nothing free under that name. Try fewer words.', 'Rien de libre à ce nom. Essaie moins de mots, ou en anglais.')}</p>}
      {found?.length > 0 && (
        <ul className="trouve">{found.map((item) => (
          <li key={item.id}>
            <button type="button" aria-expanded={open?.id === item.id} onClick={() => show(item)}>
              <b>{item.title}</b><i>{[item.artist, item.year].filter(Boolean).join(', ')}</i><small>{item.license}</small></button>
            {open?.id === item.id && (open.files ? (
              <ol>
                {open.files.length > 1 && <li><button type="button" className="lien" onClick={() => importAll(open.files.map((f) => archiveJob(item, f)))}>{L('Add all', 'Tout ajouter')} ({open.files.length})</button></li>}
                {open.files.map((f) => <li key={f.url}><span>{f.name}</span><time>{f.duration ? clock(f.duration) : ''}</time>
                  <button type="button" className="ico" aria-label={L(`Add ${f.name}`, `Ajouter ${f.name}`)} onClick={() => importAll([archiveJob(item, f)])}><Icon name="plus" /></button></li>)}
                {!open.files.length && <li>{L('No MP3 in this recording.', 'Aucun MP3 dans cet enregistrement.')}</li>}
              </ol>
            ) : <p>{L('Opening…', 'Ouverture…')}</p>)}
          </li>
        ))}</ul>
      )}
    </>
  );
}

export default function AddView({ shared }) {
  const files = useRef(null);
  const folder = useRef(null);
  const box = useRef(null);
  const [text, setText] = useState(shared || '');
  const [busy, setBusy] = useState(false);
  const imports = useStore((s) => s.imports);
  const take = (e) => { importFiles(e.target.files); e.target.value = ''; };
  return (
    <>
      <header className="entete"><h1>{L('Add', 'Ajouter')}</h1></header>
      {imports.done === imports.total && imports.ids?.length > 0 && (
        <div className="etat-envoi"><p><b>{L(`${songs(imports.ids.length)} in your library.`, `${songs(imports.ids.length)} dans ta bibliothèque.`)}</b></p>
          <button type="button" className="plein" onClick={() => openPublish(imports.ids)}>{L('Publish on the site', 'Publier sur le site')}</button><a className="creux" href="#/">{L('See them', 'Les voir')}</a></div>
      )}
      <div className="sources trois">
        <section>
          <h2>{L('Your files', 'Tes fichiers')}</h2>
          <p>{L('MP3, M4A, FLAC, OGG or WAV. Title, artist, cover and lyrics are read when the file contains them. You can also drop files on any page.', 'MP3, M4A, FLAC, OGG ou WAV. Titre, artiste, pochette et paroles sont lus quand le fichier les contient. Tu peux aussi déposer des fichiers sur n’importe quelle page.')}</p>
          <div className="outils">
            <button type="button" className="plein" onClick={() => files.current.click()}><Icon name="plus" />{L('Choose files', 'Choisir des fichiers')}</button>
            <button type="button" className="creux dossier" onClick={() => folder.current.click()}>{L('A whole folder', 'Un dossier entier')}</button>
          </div>
          <input ref={files} type="file" hidden multiple accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav" onChange={take} />
          <input ref={folder} type="file" hidden multiple webkitdirectory="" onChange={take} />
        </section>
        <section>
          <h2>{L('A link', 'Un lien')}</h2>
          <p>{L('A YouTube video or playlist, or the direct address of an audio file. One link per line if you have several.', 'Vidéo ou playlist YouTube, ou adresse directe d’un fichier audio. Un lien par ligne si tu en as plusieurs.')}</p>
          <form className="fiche" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await importLinks(text, box.current); setBusy(false); setText(''); }}>
            <label className="cache" htmlFor="liens">{L('Links', 'Liens')}</label>
            <textarea id="liens" rows="2" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://youtu.be/…" />
            <button type="submit" className="plein" disabled={busy || !text.trim()}>{busy ? L('One moment', 'Un instant') : L('Add', 'Ajouter')}</button>
          </form>
          <div ref={box} className="boite" />
          <p className="aide">{L('YouTube plays in its official player: the video stays visible, it needs internet, and YouTube may show ads.', 'YouTube joue dans son lecteur officiel : la vidéo reste visible, il faut internet, et YouTube peut y mettre sa publicité.')}</p>
        </section>
        <section>
          <h2>{L('Free archives', 'Archives libres')}</h2>
          <p>{L('Old, folk, military or rare recordings from Internet Archive, with the licence stated by whoever uploaded them. These become real files you can keep offline.', 'Des enregistrements anciens, folk, militaires ou rares sur Internet Archive, avec la licence indiquée par la personne qui les a publiés. Eux deviennent de vrais fichiers, à garder hors ligne. Cherche plutôt en anglais.')}</p>
          <Archive />
        </section>
      </div>
      {imports.errors.length > 0 && <section className="echecs"><h2>{L('Not added', 'Pas ajoutés')}</h2><ul>{imports.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></section>}
    </>
  );
}
