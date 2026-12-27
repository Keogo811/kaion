// Les paroles : la ligne chantée ressort, la traduction se glisse dessous.
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../shared/Icon';
import { L, useLang, languageName } from '../../shared/lang';
import { scroller } from '../../shared/scroller';
import { useStore, useOwner, setPref } from '../library/store';
import { usePlayer, player, seek, playList } from '../player/engine';
import { readLyrics, isTimed, lineAt } from './text';
import { sourceOf, targetOf, known, translate, knownRomaji, romanize } from './translate';
import LyricsEditor from './LyricsEditor';

export default function Lyrics({ track, queue }) {
  const lang = useLang();
  const owner = useOwner();
  const wanted = useStore((s) => s.prefs.translate);
  const latin = useStore((s) => s.prefs.romaji);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const lines = useMemo(() => readLyrics(track.lyrics), [track.lyrics]);
  const timed = useMemo(() => isTimed(lines), [lines]);
  const to = targetOf(track, lang);
  const from = sourceOf(track);
  const text = wanted ? known(track, to) : null;
  const japanese = from === 'ja';
  const roma = latin && japanese ? knownRomaji(track) : null;
  const now = usePlayer((p) => (timed && p.id === track.id ? lineAt(lines, p.time + 0.15) : -1));

  const ask = async () => {
    setError('');
    if (known(track, to)) return;
    setBusy(true);
    try { await translate(track.id, to); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  // La traduction reste allumée d'un morceau à l'autre.
  useEffect(() => { if (wanted && track.lyrics && !text) ask(); }, [wanted, track.id, to, track.lyrics]); // eslint-disable-line react-hooks/exhaustive-deps

  const spell = async () => {
    setError('');
    if (knownRomaji(track)) return;
    setReading(true);
    try { await romanize(track.id); } catch (e) { setError(e.message); }
    setReading(false);
  };
  useEffect(() => { if (latin && japanese && track.lyrics && !roma) spell(); }, [latin, japanese, track.id, track.lyrics]); // eslint-disable-line react-hooks/exhaustive-deps

  // La page suit la voix, sauf si l'on vient de la faire défiler soi-même.
  const list = useRef(null);
  const touched = useRef(0);
  useEffect(() => {
    const box = list.current && scroller(list.current);
    if (!box) return undefined;
    const hold = () => { touched.current = Date.now(); };
    const names = ['wheel', 'touchmove', 'pointerdown'];
    names.forEach((n) => box.addEventListener(n, hold, { passive: true }));
    return () => names.forEach((n) => box.removeEventListener(n, hold));
  }, [lines]);
  useEffect(() => {
    const el = list.current?.children[now];
    if (!el || Date.now() - touched.current < 4000) return;
    const box = scroller(el);
    const top = box.getBoundingClientRect().top;
    // Sur téléphone, les paroles sont sous la fleur : on n'y entraîne pas quelqu'un qui n'y est pas encore descendu.
    if (box.matches('.page') && list.current.getBoundingClientRect().top - top > box.clientHeight * 0.6) return;
    const gap = el.getBoundingClientRect().top - top;
    box.scrollTo({ top: box.scrollTop + gap - box.clientHeight * 0.38, behavior: 'smooth' });
  }, [now, text, roma]);

  const go = (at) => { if (player().id === track.id) seek(at); else { playList(queue || [track.id], track.id); seek(at); } };
  if (!lines.length) {
    return (
      <div className="sans-paroles">
        <p>{owner ? L('No lyrics yet.', 'Pas encore de paroles.') : L('This song has no lyrics.', 'Ce morceau n’a pas de paroles.')}</p>
        {owner && <button type="button" className="creux" onClick={() => setEditing('text')}>{L('Add lyrics', 'Ajouter les paroles')}</button>}
        {editing && <LyricsEditor track={track} step={editing} onClose={() => setEditing(null)} />}
      </div>
    );
  }
  return (
    <div className="bloc-paroles">
      <div className="outils-paroles">
        <button type="button" className="lien" aria-pressed={wanted} disabled={busy} onClick={() => setPref({ translate: !wanted })}>
          <Icon name="tongue" />{busy ? L('Translating…', 'Traduction…') : wanted ? L('Hide translation', 'Masquer la traduction') : L(`Translate into ${languageName(to)}`, `Traduire en ${languageName(to)}`)}</button>
        {japanese && <button type="button" className="lien" aria-pressed={latin} disabled={reading} onClick={() => setPref({ romaji: !latin })}>
          <span className="kana" aria-hidden="true">あ</span>{reading ? L('Reading…', 'Lecture…') : latin ? L('Hide romaji', 'Masquer le romaji') : L('Show romaji', 'Afficher le romaji')}</button>}
        {owner && <button type="button" className="lien" onClick={() => setEditing(timed ? 'text' : 'sync')}>{timed ? L('Edit', 'Modifier') : L('Sync with the voice', 'Caler sur la voix')}</button>}
      </div>
      {error && <p role="alert" className="erreur">{error} <button type="button" className="lien" onClick={() => { if (wanted) ask(); if (latin && japanese) spell(); }}>{L('Retry', 'Réessayer')}</button></p>}
      <ol className={`paroles${timed ? ' suivies' : ''}`} ref={list} lang={from}>
        {lines.map((l, i) => {
          const more = text?.[i];
          const sung = roma?.[i];
          const inner = <><span>{l.section ? l.words.slice(1, -1) : l.words || (timed ? '♪' : '\u00a0')}</span>{sung && <em lang="ja-Latn">{sung}</em>}{more && <small lang={to}>{more}</small>}</>;
          return (
            <li key={i} className={`${i === now ? 'la' : i < now ? 'dite' : ''}${l.section ? ' titre-partie' : ''}`} aria-current={i === now || undefined}>
              {l.at === null ? <p>{inner}</p> : <button type="button" onClick={() => go(l.at)}>{inner}</button>}
            </li>
          );
        })}
      </ol>
      {((text && !track.translations[to].hand) || (roma && !track.romaji.hand)) && <p className="aide">{text && roma ? L('Automatic translation and romaji.', 'Traduction et romaji automatiques.') : roma ? L('Automatic romaji.', 'Romaji automatique.') : L('Automatic translation.', 'Traduction automatique.')}</p>}
      {editing && <LyricsEditor track={track} step={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
