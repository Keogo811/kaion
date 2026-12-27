// Publier : deux questions au plus, puis le lien YouTube pour les chansons des autres.
import { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from '../../shared/Dialog';
import Icon from '../../shared/Icon';
import { L } from '../../shared/lang';
import { songs, plain } from '../../shared/format';
import { genreKeys, genreLabel, genreKey } from '../../shared/genres';
import { parseYouTube } from '../import/links';
import { videoInfo } from '../import/youtube';
import { later } from '../sync/sync';
import { editTrack, getState, openPublish, set, toast, track as find, useStore } from './store';
import { guessKind, guessGenre, isFreeSource, isWaiting, most } from './guess';
import { Vignette } from './TrackRow';

const needsLink = (t) => t.source === 'file' && !t.free && !t.youtube_id;
const seeIt = (id) => window.open(`/?visitor#/${id ? `song/${id}` : ''}`, '_blank', 'noopener');

function finish(ids) {
  later(0);
  const list = ids.map(find).filter(Boolean);
  const blind = list.filter(isWaiting).length;
  const coming = list.filter((t) => t.source === 'file' && !t.audio_path && (t.kind === 'mine' || t.free)).length;
  const text = blind ? L(`${songs(blind)} still waiting for a YouTube link.`, `${songs(blind)} encore sans lien YouTube.`)
    : getState().mode !== 'online' ? L('Ready. It will appear on the site once you sign in.', 'C’est prêt. Tu le verras sur le site une fois connecté.')
      : coming ? L('Published. It will appear as soon as the file has been sent.', 'Publié. Visible dès que le fichier sera envoyé.')
        : L('Published.', 'Publié.');
  toast(text, blind ? { label: L('Add it', 'L’ajouter'), run: () => openPublish(list.filter(isWaiting).map((t) => t.id), 'links') }
    : !coming && getState().mode === 'online' ? { label: L('See it', 'Voir'), run: () => seeIt(list.length === 1 ? list[0].id : '') } : undefined);
}

function Genres({ value, onChange, tracks }) {
  const keys = useMemo(() => {
    const n = new Map();
    tracks.forEach((t) => { if (t.genre && !t.deleted) n.set(t.genre, (n.get(t.genre) || 0) + 1); });
    return [...new Set([...[...n].sort((a, b) => b[1] - a[1]).map(([g]) => g), ...genreKeys()])];
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [own, setOwn] = useState(false);
  const [more, setMore] = useState(false);
  const some = more ? keys : keys.slice(0, 8);
  const list = value && !some.includes(value) && !own ? [value, ...some] : some;
  return (
    <fieldset className="pastilles">
      <legend>Genre</legend>
      {list.map((g) => <button type="button" key={g} aria-pressed={value === g} onClick={() => { setOwn(false); onChange(value === g ? '' : g); }}>{genreLabel(g)}</button>)}
      {!more && <button type="button" className="autre" onClick={() => setMore(true)}>{L('More genres', 'Plus de genres')}</button>}
      {own ? <input autoFocus aria-label={L('Another genre', 'Un autre genre')} placeholder={L('Your genre', 'Ton genre')} onChange={(e) => onChange(genreKey(e.target.value))} />
        : more && <button type="button" className="autre" onClick={() => { setOwn(true); onChange(''); }}><Icon name="plus" />{L('Another', 'Un autre')}</button>}
    </fieldset>
  );
}

const Pick = ({ on, onClick, title, children }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick}><b>{title}</b><span>{children}</span></button>
);

function Choose({ list, onNext, onClose }) {
  const tracks = useStore((s) => s.tracks);
  const one = list.length === 1 ? list[0] : null;
  const [kind, setKind] = useState(() => most(list.map((t) => guessKind(t, tracks))));
  const [genre, setGenre] = useState(() => (one ? guessGenre(one, tracks) : most(list.map((t) => t.genre || ''))));
  const [touched, setTouched] = useState(false);
  const [free, setFree] = useState(() => list.every((t) => t.free || isFreeSource(t)));
  const files = list.some((t) => t.source === 'file');
  const save = async (relink) => {
    for (const t of list) {
      const patch = { published: true, kind, free: kind === 'loved' && free && t.source === 'file' };
      // Pour une série, chaque morceau garde son propre genre tant qu'aucun n'est choisi ici.
      patch.genre = one || touched ? genre : t.genre || '';
      await editTrack(t.id, patch);
    }
    const asks = kind === 'loved' && !free ? list.filter((t) => t.source === 'file' && (relink || !t.youtube_id)).map((t) => t.id) : [];
    onNext(asks);
  };
  const ask = kind === 'loved' && files && !free && list.some((t) => needsLink({ ...t, free }));
  const out = async () => { for (const t of list) await editTrack(t.id, { published: false }); later(0); toast(L('Removed from the site.', 'Retiré du site.')); onClose(); };
  return (
    <div className="publier">
      {one && <p className="objet"><Vignette track={one} /><span><b>{one.title}</b><i>{one.artist}</i></span></p>}
      <div className="cartes" role="radiogroup" aria-label={L('Whose song is it?', 'De qui est la chanson\u00a0?')}>
        <Pick on={kind === 'mine'} onClick={() => setKind('mine')} title={L('My song', 'Ma chanson')}>{L('I made it', 'Je l’ai faite')}</Pick>
        <Pick on={kind === 'loved'} onClick={() => setKind('loved')} title={L('A song I love', 'Une chanson que j’aime')}>{L('By someone else', 'De quelqu’un d’autre')}</Pick>
      </div>
      <Genres value={genre} tracks={tracks} onChange={(g) => { setGenre(g); setTouched(true); }} />
      {kind === 'loved' && files && (
        <>
          <label className="bascule"><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
            {L('It’s free to share: public domain, free licence, or I have permission', 'Libre de partage\u00a0: domaine public, licence libre, ou j’ai l’autorisation')}</label>
          <p className="aide">{free ? L('Visitors will hear your file.', 'Les visiteurs entendront ton fichier.')
            : L('Visitors will hear it through YouTube. Your file and its lyrics stay private.', 'Les visiteurs l’entendront par YouTube. Ton fichier et ses paroles restent privés.')}</p>
          {one?.youtube_id && !free && <p><button type="button" className="lien" onClick={() => save(true)}>{L('Change the YouTube video', 'Changer la vidéo YouTube')}</button></p>}
        </>
      )}
      <div className="outils">
        <button type="button" className="plein" onClick={() => save(false)}>{ask ? L('Next: the YouTube link', 'Ensuite\u00a0: le lien YouTube') : one?.published ? L('Save', 'Enregistrer') : L('Publish', 'Publier')}</button>
        {list.every((t) => t.published) && <button type="button" className="creux" onClick={out}>{L('Remove from the site', 'Retirer du site')}</button>}
      </div>
    </div>
  );
}

function Links({ ids, onDone }) {
  const [at, setAt] = useState(0);
  const [text, setText] = useState('');
  const [note, setNote] = useState(null);
  const field = useRef(null);
  const t = find(ids[at]);
  const last = at >= ids.length - 1;
  const next = () => { setText(''); if (last) onDone(); else setAt(at + 1); };
  const take = async (raw) => {
    const video = parseYouTube(raw)?.video;
    if (!video) { setText(raw); setNote(raw.trim() ? { bad: true, text: L('This isn’t a link to a YouTube video.', 'Ce n’est pas un lien vers une vidéo YouTube.') } : null); return; }
    const { title } = t;
    await editTrack(t.id, { youtube_id: video });
    setNote({ text: L(`${title}: linked.`, `${title}\u00a0: lien ajouté.`) });
    videoInfo(video).then((v) => setNote({ text: `${title} → ${v.title}` })).catch(() => {});
    next();
  };
  const taking = useRef(take);
  taking.current = take;
  useEffect(() => {
    // Ctrl + V n'importe où dans la fenêtre suffit.
    const paste = (e) => { e.preventDefault(); taking.current(e.clipboardData.getData('text')); };
    addEventListener('paste', paste);
    return () => removeEventListener('paste', paste);
  }, []);
  useEffect(() => { field.current?.focus(); }, [at]);
  if (!t) return null;
  const button = async () => { try { await take(await navigator.clipboard.readText()); } catch { field.current?.focus(); } };
  return (
    <div className="publier">
      {ids.length > 1 && <p className="aide">{L(`Song ${at + 1} of ${ids.length}`, `Morceau ${at + 1} sur ${ids.length}`)}</p>}
      <p className="objet"><Vignette track={t} /><span><b>{t.title}</b><i>{t.artist}</i></span></p>
      <ol className="branchement">
        <li><a className="creux" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.artist} ${t.title}`.trim())}`} target="_blank" rel="noreferrer">{L('Find it on YouTube', 'La trouver sur YouTube')}</a>
          <small>{L('Open the right video and copy its link.', 'Ouvre la bonne vidéo et copie son lien.')}</small></li>
        <li><span className="duo"><input ref={field} type="url" aria-label={L('YouTube link', 'Lien YouTube')} value={text} onChange={(e) => take(e.target.value)} placeholder="https://youtu.be/…" />
          <button type="button" className="plein" onClick={button}>{L('Paste', 'Coller')}</button></span></li>
      </ol>
      {note && <p role="status" className={note.bad ? 'erreur' : 'aide'}>{note.text}</p>}
      <button type="button" className="lien" onClick={next}>{last ? L('Later', 'Plus tard') : L('Skip this one', 'Passer celui-ci')}</button>
    </div>
  );
}

/** La fenêtre unique de publication ; elle s'ouvre avec `openPublish(ids)`. */
export default function PublishDialog({ ids, step }) {
  const [list] = useState(() => ids.map(find).filter(Boolean));
  const [links, setLinks] = useState(step === 'links' ? ids : null);
  const close = () => set({ publishing: null });
  const done = () => { close(); finish(ids); };
  if (!list.length) return null;
  const title = links ? L('Its YouTube link', 'Son lien YouTube') : list.length > 1 ? L(`Publish ${songs(list.length)}`, `Publier ${songs(list.length)}`)
    : list[0].published ? L('On the site', 'Sur le site') : L('Publish', 'Publier');
  return (
    <Dialog title={title} onClose={links ? done : close}>
      {links ? <Links ids={links} onDone={done} /> : <Choose list={list} onClose={close} onNext={(asks) => { if (asks.length) setLinks(asks); else done(); }} />}
    </Dialog>
  );
}

/** Choisir quoi publier, depuis la page « Sur le site ». */
export function PickToPublish({ onClose }) {
  const all = useStore((s) => s.tracks);
  const left = useMemo(() => all.filter((t) => !t.deleted && !t.published), [all]);
  const [words, setWords] = useState('');
  const [picked, setPicked] = useState(new Set());
  const shown = left.filter((t) => plain(`${t.title} ${t.artist}`).includes(plain(words)));
  const flip = (id) => { const n = new Set(picked); if (!n.delete(id)) n.add(id); setPicked(n); };
  return (
    <Dialog title={L('Which songs?', 'Quels morceaux\u00a0?')} onClose={onClose}>
      <form className="fiche" onSubmit={(e) => { e.preventDefault(); onClose(); openPublish([...picked]); }}>
        {left.length > 8 && <label>{L('Search', 'Chercher')}<input type="search" value={words} onChange={(e) => setWords(e.target.value)} /></label>}
        <ul className="cochables">{shown.map((t) => (
          <li key={t.id}><label><input type="checkbox" checked={picked.has(t.id)} onChange={() => flip(t.id)} /><Vignette track={t} /><span><b>{t.title}</b><i>{t.artist}</i></span></label></li>))}</ul>
        {!left.length && <p>{L('Every song is already on the site.', 'Tous tes morceaux sont déjà sur le site.')}</p>}
        <button type="submit" className="plein" disabled={!picked.size}>{picked.size ? L(`Next, ${songs(picked.size)}`, `Suivant, ${songs(picked.size)}`) : L('Next', 'Suivant')}</button>
      </form>
    </Dialog>
  );
}
