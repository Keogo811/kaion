// Pour le propriétaire : écrire les paroles, puis les caler en touchant l'écran à chaque ligne.
import { useEffect, useMemo, useRef, useState } from 'react';
import Dialog from '../../shared/Dialog';
import Icon from '../../shared/Icon';
import { L, languages, languageName } from '../../shared/lang';
import { clock } from '../../shared/format';
import { editTrack, track as find } from '../library/store';
import { playList, pause, play, seek, toggle, usePlayer, player } from '../player/engine';
import { readLyrics, writeLyrics, isTimed, guessLanguage, mark } from './text';

const REACTION = 0.18; // le doigt arrive toujours un peu après la voix

function Writing({ track, onClose, onSync }) {
  const [text, setText] = useState(track.lyrics);
  const [language, setLanguage] = useState(track.language || '');
  const [romaji, setRomaji] = useState(track.romaji?.text || '');
  const [words, setWords] = useState(() => Object.fromEntries(['en', 'fr'].map((l) => [l, track.translations?.[l]?.text || ''])));
  const save = async (then) => {
    const lines = readLyrics(text);
    const of = mark(lines);
    const same = of === mark(readLyrics(track.lyrics));
    const translations = {};
    for (const l of ['en', 'fr']) {
      const old = track.translations?.[l];
      if (!old || !words[l].trim()) continue;
      const touched = words[l] !== old.text;
      if (same || touched) translations[l] = { of, text: words[l], hand: old.hand || touched };
    }
    const rewritten = romaji !== (track.romaji?.text || '');
    const spelled = track.romaji && romaji.trim() && (same || rewritten) ? { of, text: romaji, hand: track.romaji.hand || rewritten } : null;
    await editTrack(track.id, { lyrics: text.trim(), language: language || (text.trim() ? guessLanguage(text) : null), translations, romaji: spelled });
    then();
  };
  return (
    <form className="fiche" onSubmit={(e) => { e.preventDefault(); save(onClose); }}>
      <label>{L('Lyrics', 'Paroles')}<textarea rows="12" value={text} onChange={(e) => setText(e.target.value)} placeholder={L('Paste them here, one line per sung line.', 'Colle-les ici, une ligne par ligne chantée.')} /></label>
      <label>{L('Language of the lyrics', 'Langue des paroles')}
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="">{L('Work it out from the text', 'La deviner d’après le texte')}</option>
          {languages.map((c) => <option key={c} value={c}>{languageName(c)}</option>)}
        </select></label>
      {['en', 'fr'].filter((l) => track.translations?.[l]).map((l) => (
        <label key={l}>{L(`${languageName(l)} translation, same number of lines`, `Traduction en ${languageName(l)}, même nombre de lignes`)}
          <textarea rows="6" value={words[l]} onChange={(e) => setWords({ ...words, [l]: e.target.value })} /></label>
      ))}
      {track.romaji && <label>{L('Romaji, same number of lines', 'Romaji, même nombre de lignes')}<textarea rows="6" value={romaji} onChange={(e) => setRomaji(e.target.value)} /></label>}
      <div className="outils">
        <button type="submit" className="plein">{L('Save', 'Enregistrer')}</button>
        <button type="button" className="creux" disabled={!text.trim()} onClick={() => save(onSync)}>{L('Save and sync with the voice', 'Enregistrer et caler sur la voix')}</button>
      </div>
    </form>
  );
}

function Syncing({ track, onClose }) {
  const base = useMemo(() => readLyrics(find(track.id).lyrics), [track.id]);
  const [times, setTimes] = useState(() => base.map((l) => l.at));
  // On cale seulement ce qui se chante ; les titres de partie prennent l'heure de la ligne suivante.
  const sung = useMemo(() => base.map((l, i) => (l.words && !l.section ? i : -1)).filter((i) => i >= 0), [base]);
  const [step, setStep] = useState(0);
  const playing = usePlayer((p) => p.id === track.id && p.playing);
  const time = usePlayer((p) => (p.id === track.id ? Math.floor(p.time) : 0));
  const list = useRef(null);

  const restart = () => { setStep(0); if (player().id === track.id) { seek(0); play(); } else playList([track.id], track.id); };
  useEffect(() => { pause(); return () => pause(); }, []);
  useEffect(() => { list.current?.children[sung[step] ?? 0]?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [step, sung]);

  const tap = () => {
    if (!playing) { if (step === 0) restart(); else play(); return; }
    if (step >= sung.length) return;
    const at = Math.max(0, player().time - REACTION);
    setTimes((t) => t.map((x, i) => (i === sung[step] ? at : x)));
    setStep(step + 1);
  };
  const back = (to) => {
    const n = Math.max(0, to);
    setStep(n);
    const before = n > 0 ? times[sung[n - 1]] : 0;
    seek(Math.max(0, (before ?? 0) - 0.5));
    if (!player().playing) play();
  };
  const act = useRef();
  act.current = { tap, back: () => back(step - 1) };
  useEffect(() => {
    const keys = (e) => {
      // Espace cale toujours la ligne, quel que soit le bouton touché juste avant.
      if (e.key === ' ') { e.preventDefault(); if (!e.repeat) act.current.tap(); }
      if (e.key === 'Backspace') { e.preventDefault(); act.current.back(); }
    };
    const up = (e) => { if (e.key === ' ') e.preventDefault(); }; // Firefox clique au relâchement
    addEventListener('keydown', keys);
    addEventListener('keyup', up);
    return () => { removeEventListener('keydown', keys); removeEventListener('keyup', up); };
  }, []);

  const save = async () => {
    const out = base.map((l, i) => ({ ...l, at: times[i] }));
    let next = null;
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].words && !out[i].section) next = out[i].at;
      else if (!out[i].words) out[i].at = null;
      else out[i].at = next;
    }
    // Les lignes vides ne servent plus une fois tout calé : le silence se voit au minutage.
    const kept = isTimed(out) ? out.filter((l) => l.words) : out;
    const was = find(track.id).translations || {};
    const old = mark(base);
    const translations = {};
    const follow = (v) => (v?.of === old ? { ...v, of: mark(kept), text: v.text.split('\n').filter((_, i) => !isTimed(out) || base[i]?.words).join('\n') } : null);
    for (const [l, v] of Object.entries(was)) { const n = follow(v); if (n) translations[l] = n; }
    await editTrack(track.id, { lyrics: writeLyrics(kept), translations, romaji: follow(find(track.id).romaji) });
    onClose();
  };
  const done = step >= sung.length;
  return (
    <div className="calage">
      <p className="aide">{L('Press Space, or the button, at the moment each line starts. Backspace goes back one line. Touch a line to start again from it.', 'Appuie sur Espace, ou sur le bouton, au moment où chaque ligne commence. Retour arrière revient d’une ligne. Touche une ligne pour reprendre à partir d’elle.')}</p>
      <ol ref={list}>
        {base.map((l, i) => {
          const n = sung.indexOf(i);
          return <li key={i} className={`${n === step ? 'la' : ''}${l.section ? ' titre-partie' : ''}`}>{n >= 0
            ? <button type="button" onClick={() => back(n)}><time>{times[i] === null ? '–' : clock(times[i])}</time>{l.words}</button> : <span>{l.section ? l.words.slice(1, -1) : l.words}</span>}</li>;
        })}
      </ol>
      <div className="outils">
        <button type="button" className="plein frappe" disabled={done && playing} onClick={tap}>
          {!playing ? <><Icon name="play" />{step ? L('Resume', 'Reprendre') : L('Start', 'Commencer')}</> : done ? L('All lines placed', 'Toutes les lignes sont calées') : L('This line, now', 'Cette ligne, maintenant')}</button>
        <button type="button" className="ico" aria-label={playing ? L('Pause', 'Pause') : L('Play', 'Lecture')} onClick={() => (player().id === track.id ? toggle() : restart())}><Icon name={playing ? 'pause' : 'play'} /></button>
        <span className="chrono">{clock(time)}</span>
        <button type="button" className="lien" onClick={restart}>{L('From the top', 'Depuis le début')}</button>
        <button type="button" className="creux" disabled={times.every((t) => t === null)} onClick={save}>{L('Save', 'Enregistrer')}</button>
      </div>
    </div>
  );
}

export default function LyricsEditor({ track, step: first, onClose }) {
  const [step, setStep] = useState(first);
  return (
    <Dialog wide title={step === 'sync' ? L('Sync with the voice', 'Caler sur la voix') : L('Lyrics', 'Paroles')} onClose={onClose}>
      {step === 'sync' ? <Syncing track={track} onClose={onClose} /> : <Writing track={track} onClose={onClose} onSync={() => setStep('sync')} />}
    </Dialog>
  );
}
