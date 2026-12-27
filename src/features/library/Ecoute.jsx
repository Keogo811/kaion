// Une chanson YouTube n'a pas de son lisible. Deux façons de donner le vrai mouvement à sa fleur : l'écouter une fois, ou montrer le fichier.
import { useEffect, useRef, useState } from 'react';
import { L } from '../../shared/lang';
import { clock as show } from '../../shared/format';
import * as idb from '../../shared/idb';
import { analyse } from '../import/analyse';
import { canListen, listen, openEar } from '../import/ecoute';
import { loadApi } from '../import/youtube';
import { pause } from '../player/engine';
import { refresh } from '../player/vibration';
import { editTrack, toast } from './store';

export default function Ecoute({ track, onClose }) {
  const box = useRef(null);
  const video = useRef(null);
  const stop = useRef(new AbortController());
  const [state, setState] = useState('ready');
  const [done, setDone] = useState(0);
  const [length, setLength] = useState(track.duration || 0);
  const [error, setError] = useState('');

  useEffect(() => () => { stop.current.abort(); video.current?.destroy?.(); }, []);

  const keep = async ({ peaks, motion }) => {
    await idb.put('meta', `motion.${track.id}`, motion);
    // Un morceau qui a déjà son fichier garde le relief de ce fichier.
    await editTrack(track.id, { ...(track.source === 'youtube' ? { peaks } : {}), motion_local: true, motion_stamp: Date.now() });
    refresh(track.id);
    toast(L('Its flower now moves with the real sound.', 'Sa fleur bouge maintenant avec le vrai son.'));
    onClose();
  };
  const fail = (e) => { setError(e.message); setState('ready'); };

  const hear = async () => {
    setError('');
    pause();
    let stream;
    try { stream = await openEar(); } catch (e) { fail(e); return; }
    setState('listening');
    try {
      const YT = await loadApi();
      const spot = document.createElement('div');
      box.current.replaceChildren(spot);
      const yt = await new Promise((resolve, reject) => {
        const p = new YT.Player(spot, {
          width: '100%', height: '100%', videoId: track.youtube_id, playerVars: { playsinline: 1, origin: location.origin },
          events: {
            onReady: () => p.loadVideoById({ videoId: track.youtube_id }),
            onStateChange: ({ data }) => { if (data === 1) resolve(p); if (data === 0) stop.current.signal.finish?.(); },
            onError: () => reject(new Error(L('This video can’t be played outside YouTube.', 'Cette vidéo ne se lit pas hors de YouTube.'))),
          },
        });
        video.current = p;
      });
      const duration = yt.getDuration();
      setLength(duration);
      const heard = await listen(stream, { clock: () => yt.getCurrentTime(), duration, onProgress: setDone, signal: stop.current.signal });
      yt.pauseVideo?.();
      if (heard) await keep(heard); else if (!stop.current.signal.aborted) fail(new Error(L('Sharing stopped before the end.', 'Le partage s’est arrêté avant la fin.')));
    } catch (e) { stream.getTracks().forEach((t) => t.stop()); fail(e); }
  };
  const read = async (f) => {
    if (!f) return;
    setError('');
    setState('reading');
    try { await keep(await analyse(await f.arrayBuffer())); } catch { fail(new Error(L('This browser can’t read this file.', 'Ce navigateur ne sait pas lire ce fichier.'))); }
  };

  return (
    <div className="fiche ecoute-unique">
      <div className="video" ref={box} hidden={state !== 'listening'} />
      {state === 'listening' ? (
        <>
          <progress value={done} aria-label={L('Listening', 'Écoute')} />
          <p>{L(`Listening, ${show(Math.max(0, length * (1 - done)))} left. Leave this window open, at normal speed.`, `Écoute en cours, encore ${show(Math.max(0, length * (1 - done)))}. Laisse cette fenêtre ouverte, à vitesse normale.`)}</p>
          <button type="button" className="creux" onClick={onClose}>{L('Stop', 'Arrêter')}</button>
        </>
      ) : (
        <>
          <p>{track.motion_path || track.motion_local ? L('Its flower already moves with a real sound. Measure it again if it is out of step with the video.', 'Sa fleur bouge déjà avec un vrai son. Mesure-le de nouveau si elle est décalée par rapport à la vidéo.') : L('YouTube doesn’t let a site read its sound, so this flower follows an invented rhythm. Give it the real one, once and for everyone.', 'YouTube ne laisse pas un site lire son son : cette fleur suit donc un rythme inventé. Donne-lui le vrai, une fois pour toutes.')}</p>
          {canListen() && (
            <>
              <button type="button" className="plein" disabled={state !== 'ready'} onClick={hear}>{L('Listen to it once', 'L’écouter une fois')}{length ? ` (${show(length)})` : ''}</button>
              <p className="aide">{L('Your browser will ask what to share: choose this tab, with its audio. Kaion measures the levels and records no sound.', 'Ton navigateur demandera quoi partager : choisis cet onglet, avec son audio. Kaion mesure les niveaux et n’enregistre aucun son.')}</p>
            </>
          )}
          <label className="creux fichier">{state === 'reading' ? L('Reading…', 'Lecture…') : L('Or choose its audio file', 'Ou choisir son fichier audio')}
            <input type="file" className="cache" accept="audio/*" disabled={state !== 'ready'} onChange={(e) => read(e.target.files[0])} /></label>
          <p className="aide">{L('Faster. The file isn’t kept or sent. Pick the same version as the video, or the flower will be out of step.', 'Plus rapide. Le fichier n’est ni gardé ni envoyé. Prends la même version que la vidéo, sinon la fleur sera décalée.')}{!canListen() && ` ${L('On a computer, Kaion can also listen to the video.', 'Sur ordinateur, Kaion peut aussi écouter la vidéo.')}`}</p>
        </>
      )}
      {error && <p role="alert" className="erreur">{error}</p>}
    </div>
  );
}
