import { memo } from 'react';
import Icon from '../../shared/Icon';
import { clock } from '../../shared/format';
import { editTrack, useStore, available } from './store';
import { useCover } from './covers';
import { usePlayer, toggle } from '../player/engine';
import { cloudReady } from '../../shared/config';

export function Vignette({ track }) {
  const cover = useCover(track);
  return (
    <span className="vignette" style={{ '--teinte': track.color || undefined }}>
      {cover ? <img src={cover} alt="" loading="lazy" /> : (track.title.match(/[\p{L}\p{N}]/u) || ['K'])[0].toUpperCase()}
    </span>
  );
}

function TrackRow({ track, number, onPlay, onMenu, selecting, selected, onSelect, handle }) {
  const current = usePlayer((p) => p.id === track.id);
  const playing = usePlayer((p) => p.id === track.id && p.playing);
  const here = useStore((s) => s.onDevice.has(track.id));
  const off = useStore((s) => !available(track, s.online));
  const missing = track.source === 'file' && !here && !track.audio_path;
  return (
    <div className={`ligne${current ? ' actuelle' : ''}${selected ? ' choisie' : ''}${off ? ' absente' : ''}`}>
      <button type="button" className="jouer" onClick={() => (selecting ? onSelect(track.id) : current ? toggle() : onPlay(track.id))}
        aria-pressed={selecting ? selected : undefined}
        aria-label={selecting ? `Choisir ${track.title}` : `${playing ? 'Mettre en pause' : 'Écouter'} ${track.title}${track.artist ? `, ${track.artist}` : ''}`}>
        <span className="num" aria-hidden="true">
          {selecting ? <span className="case">{selected && <Icon name="check" />}</span>
            : current ? <span className={`braise${playing ? ' vive' : ''}`} /> : number}
        </span>
        <Vignette track={track} />
        <span className="noms"><b>{track.title}</b><i>{track.artist || (track.source === 'youtube' ? 'YouTube' : 'Artiste inconnu')}</i></span>
      </button>
      <span className="etat">
        {track.source === 'youtube' && <span className="yt">YouTube</span>}
        {track.source === 'file' && here && cloudReady && <span title="Gardé sur cet appareil"><Icon name="kept" /></span>}
        {missing && <span title="Pas encore envoyé depuis l’autre appareil"><Icon name="cloud" /></span>}
      </span>
      <time>{track.duration ? clock(track.duration) : ''}</time>
      {!selecting && !handle && (
        <button type="button" className={`ico coeurs${track.favorite ? ' oui' : ''}`} aria-pressed={track.favorite}
          aria-label={`Favori : ${track.title}`} onClick={() => editTrack(track.id, { favorite: !track.favorite })}><Icon name="heart" fill={track.favorite} /></button>
      )}
      {handle || (!selecting && <button type="button" className="ico" aria-label={`Plus d’actions pour ${track.title}`} onClick={() => onMenu(track.id)}><Icon name="more" /></button>)}
    </div>
  );
}
export default memo(TrackRow);
