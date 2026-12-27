import { memo } from 'react';
import Icon from '../../shared/Icon';
import { L, useLang } from '../../shared/lang';
import { clock, initial } from '../../shared/format';
import { editTrack, openPublish, useStore, useOwner, available } from './store';
import { isWaiting } from './guess';
import { explain } from '../../shared/api';
import { useCover } from './covers';
import { usePlayer, toggle } from '../player/engine';

export function Vignette({ track }) {
  const cover = useCover(track);
  return (
    <span className="vignette" style={{ '--teinte': track.color || undefined }}>
      {cover ? <img src={cover} alt="" loading="lazy" /> : initial(track.title)}
    </span>
  );
}

function TrackRow({ track, number, onPlay, onMenu, selecting, selected, onSelect, handle }) {
  useLang();
  const owner = useOwner();
  const current = usePlayer((p) => p.id === track.id);
  const playing = usePlayer((p) => p.id === track.id && p.playing);
  const here = useStore((s) => s.onDevice.has(track.id));
  const online = useStore((s) => s.mode === 'online');
  const off = useStore((s) => !available(track, s.online));
  const missing = online && track.source === 'file' && !here && !track.audio_path;
  const unsent = online && track.source === 'file' && here && !track.audio_path;
  const who = track.artist || (track.source === 'youtube' ? 'YouTube' : owner ? L('Unknown artist', 'Artiste inconnu') : '');
  return (
    <div className={`ligne${current ? ' actuelle' : ''}${selected ? ' choisie' : ''}${off ? ' absente' : ''}`}>
      <button type="button" className="jouer" onClick={() => (selecting ? onSelect(track.id) : current ? toggle() : onPlay(track.id))}
        aria-pressed={selecting ? selected : undefined}
        aria-label={selecting ? L(`Select ${track.title}`, `Choisir ${track.title}`) : `${playing ? L('Pause', 'Mettre en pause') : L('Play', 'Écouter')} ${track.title}${track.artist ? `, ${track.artist}` : ''}`}>
        <span className="num" aria-hidden="true">
          {selecting ? <span className="case">{selected && <Icon name="check" />}</span>
            : current ? <span className={`braise${playing ? ' vive' : ''}`} /> : number}
        </span>
        <Vignette track={track} />
        <span className="noms"><b>{track.title}</b><i>{who}</i></span>
      </button>
      {owner && (
        <span className="etat">
          {isWaiting(track) ? <span className="attend">{L('needs a YouTube link', 'lien YouTube manquant')}</span>
            : unsent && track.problem && <span className="attend" title={explain(track.problem)}>{L('not sent', 'pas envoyé')}</span>}
          {track.source === 'youtube' && <span className="yt">YouTube</span>}
          {track.source === 'file' && here && online && !unsent && <span title={L('Kept on this device', 'Gardé sur cet appareil')}><Icon name="kept" /></span>}
          {unsent && !track.problem && <span title={L('Waiting to be sent', 'En attente d’envoi')} className="part"><Icon name="cloud" /></span>}
          {missing && <span title={L('Not sent yet by your other device', 'Pas encore envoyé par l’autre appareil')}><Icon name="cloud" /></span>}
        </span>
      )}
      <time>{track.duration ? clock(track.duration) : ''}</time>
      {!selecting && !handle && owner && (
        <button type="button" className={`ico oeil${track.published ? ` oui ${track.kind || ''}` : ''}`} title={track.published ? L('On the public site', 'Sur le site public') : L('Publish on the site', 'Publier sur le site')}
          aria-label={track.published ? L(`On the site: ${track.title}`, `Sur le site : ${track.title}`) : L(`Publish ${track.title}`, `Publier ${track.title}`)} onClick={() => openPublish([track.id])}><Icon name={track.published ? 'eye' : 'hidden'} /></button>
      )}
      {!selecting && !handle && owner && (
        <button type="button" className={`ico coeurs${track.favorite ? ' oui' : ''}`} aria-pressed={track.favorite}
          aria-label={L(`Favourite: ${track.title}`, `Favori : ${track.title}`)} onClick={() => editTrack(track.id, { favorite: !track.favorite })}><Icon name="heart" fill={track.favorite} /></button>
      )}
      {!owner && <a className="ico" href={`#/song/${track.id}`} aria-label={L(`Page of ${track.title}`, `Page de ${track.title}`)}><Icon name={track.lyrics ? 'words' : 'share'} /></a>}
      {handle || (!selecting && owner && <button type="button" className="ico" aria-label={L(`More actions for ${track.title}`, `Plus d’actions pour ${track.title}`)} onClick={() => onMenu(track.id)}><Icon name="more" /></button>)}
    </div>
  );
}
export default memo(TrackRow);
