import { useRef, useState } from 'react';
import Icon from '../../shared/Icon';
import { clock } from '../../shared/format';
import { useStore, toast } from '../library/store';
import { importFiles, importAll, importLink } from './importer';
import { parseYouTube } from './links';
import { addVideo, playlistVideos } from './youtube';
import { searchArchive, archiveFiles, archiveJob } from './archive';

/** Range chaque lien : vidéo, playlist YouTube ou fichier audio. */
export async function importLinks(text, box, playlistId) {
  const links = text.split(/\s+/).filter((l) => /^(https?:\/\/|www\.|m\.|music\.|youtu)/i.test(l));
  if (!links.length) { toast('Je ne vois pas de lien là-dedans.'); return; }
  const jobs = [];
  for (const link of links) {
    const yt = parseYouTube(link);
    if (yt?.playlist && !yt.video) {
      if (!box) { toast('Pour une playlist YouTube entière, passe par la page Ajouter.'); continue; }
      try {
        const ids = await playlistVideos(yt.playlist, box);
        jobs.push(...ids.map((id, i) => ({ name: `Vidéo ${i + 1} sur ${ids.length}`, run: () => addVideo(id) })));
      } catch (e) { toast(e.message); } finally { box.replaceChildren(); }
    } else if (yt) jobs.push({ name: 'Vidéo YouTube', run: () => addVideo(yt.video) });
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
        <label className="cache" htmlFor="archive">Chercher dans Internet Archive</label>
        <input id="archive" name="q" type="search" placeholder="military march, folk song…" />
        <button type="submit" className="plein" disabled={busy}>{busy ? 'Recherche' : 'Chercher'}</button>
      </form>
      {found?.length === 0 && <p>Rien de libre à ce nom. Essaie moins de mots, ou en anglais.</p>}
      {found?.length > 0 && (
        <ul className="trouve">{found.map((item) => (
          <li key={item.id}>
            <button type="button" aria-expanded={open?.id === item.id} onClick={() => show(item)}>
              <b>{item.title}</b><i>{[item.artist, item.year].filter(Boolean).join(', ')}</i><small>{item.license}</small></button>
            {open?.id === item.id && (open.files ? (
              <ol>
                {open.files.length > 1 && <li><button type="button" className="lien" onClick={() => importAll(open.files.map((f) => archiveJob(item, f)))}>Tout ajouter ({open.files.length})</button></li>}
                {open.files.map((f) => <li key={f.url}><span>{f.name}</span><time>{f.duration ? clock(f.duration) : ''}</time>
                  <button type="button" className="ico" aria-label={`Ajouter ${f.name}`} onClick={() => importAll([archiveJob(item, f)])}><Icon name="plus" /></button></li>)}
                {!open.files.length && <li>Aucun MP3 dans cet enregistrement.</li>}
              </ol>
            ) : <p>Ouverture…</p>)}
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
      <header className="entete"><h1>Ajouter</h1></header>
      <div className="sources trois">
        <section>
          <h2>Tes fichiers</h2>
          <p>MP3, M4A, FLAC, OGG ou WAV. Titre, artiste, pochette et paroles sont lus tout seuls. Tu peux aussi les déposer sur n’importe quelle page.</p>
          <div className="outils">
            <button type="button" className="plein" onClick={() => files.current.click()}><Icon name="plus" />Choisir des fichiers</button>
            <button type="button" className="creux dossier" onClick={() => folder.current.click()}>Un dossier entier</button>
          </div>
          <input ref={files} type="file" hidden multiple accept="audio/*,.mp3,.m4a,.flac,.ogg,.opus,.wav" onChange={take} />
          <input ref={folder} type="file" hidden multiple webkitdirectory="" onChange={take} />
        </section>
        <section>
          <h2>Un lien</h2>
          <p>Vidéo ou playlist YouTube, ou adresse directe d’un fichier audio. Un lien par ligne si tu en as plusieurs.</p>
          <form className="fiche" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await importLinks(text, box.current); setBusy(false); setText(''); }}>
            <label className="cache" htmlFor="liens">Liens</label>
            <textarea id="liens" rows="2" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://youtu.be/…" />
            <button type="submit" className="plein" disabled={busy || !text.trim()}>{busy ? 'Un instant' : 'Ajouter'}</button>
          </form>
          <div ref={box} className="boite" />
          <p className="aide">YouTube joue dans son lecteur officiel : la vidéo reste visible, il faut internet, et YouTube peut y mettre sa publicité.</p>
        </section>
        <section>
          <h2>Archives libres</h2>
          <p>Des enregistrements anciens, folk, militaires ou rares sur Internet Archive, avec la licence indiquée par la personne qui les a publiés. Eux deviennent de vrais fichiers, à garder hors ligne. Cherche plutôt en anglais.</p>
          <Archive />
        </section>
      </div>
      {imports.errors.length > 0 && <section className="echecs"><h2>Pas ajoutés</h2><ul>{imports.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></section>}
    </>
  );
}
