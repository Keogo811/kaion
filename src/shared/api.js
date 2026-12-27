// Dialogue avec les fonctions du dossier api/.
import { L } from './lang.js';

const MESSAGES = {
  password: ['Wrong password.', 'Mot de passe incorrect.'],
  wait: ['Too many attempts. Try again in 15 minutes.', 'Trop d’essais. Réessaie dans 15 minutes.'],
  login: ['Your session has ended. Sign in again.', 'Ta session est finie. Reconnecte-toi.'],
  setup: ['Online storage is not connected yet.', 'Le stockage en ligne n’est pas encore branché.'],
  heavy: ['This file is over 100 MB.', 'Ce fichier dépasse 100 Mo.'],
  notaudio: ['This link doesn’t lead straight to an audio file.', 'Ce lien ne mène pas directement à un fichier audio.'],
  address: ['This address can’t be used. It must be a public https link.', 'Adresse refusée : il faut un lien https public.'],
  answer: ['That site refused to answer.', 'Ce site a refusé de répondre.'],
  youtube: ['Paste YouTube links as they are: they play in the official player.', 'Colle les liens YouTube tels quels : ils passent par le lecteur officiel.'],
  quota: ['The free translator has reached its daily limit. Try again tomorrow.', 'Le traducteur gratuit a atteint sa limite du jour. Réessaie demain.'],
  translate: ['The translation didn’t go through. Try again in a moment.', 'La traduction n’a pas abouti. Réessaie dans un instant.'],
  nothing: ['There is nothing to translate here.', 'Il n’y a rien à traduire ici.'],
  missing: ['This song is no longer available.', 'Ce morceau n’est plus disponible.'],
  full: ['The free 1 GB is full. Delete some songs, or keep these on this device only.', 'Le Go gratuit est plein. Supprime des morceaux, ou garde ceux-ci sur cet appareil seulement.'],
  blocked: ['Vercel has closed access to the storage, usually because the free monthly allowance is used up. Look under Storage in Vercel.', 'Vercel a fermé l’accès au stockage, le plus souvent parce que la part gratuite du mois est dépassée. Regarde dans Storage, sur Vercel.'],
  slow: ['The storage asked for a pause. Kaion will try again shortly.', 'Le stockage demande une pause. Kaion réessaiera bientôt.'],
  busy: ['Another device was saving at the same moment. Kaion will try again shortly.', 'Un autre appareil enregistrait au même moment. Kaion réessaiera bientôt.'],
  lost: ['The file is no longer on this device. Add it again.', 'Le fichier n’est plus sur cet appareil. Ajoute-le de nouveau.'],
  cut: ['The file was cut off on its way.', 'Le fichier a été coupé en route.'],
  network: ['Kaion can’t be reached. Check your connection.', 'Kaion est injoignable. Vérifie ta connexion.'],
};
/** La phrase qui correspond à un code. */
export const explain = (code) => (MESSAGES[code] ? L(...MESSAGES[code]) : L('This song couldn’t be sent.', 'Ce morceau n’a pas pu être envoyé.'));
export class ApiError extends Error {
  constructor(code, status) {
    super(MESSAGES[code] ? L(...MESSAGES[code]) : L('Something went wrong on the server.', 'Un problème est survenu sur le serveur.'));
    this.code = code;
    this.status = status;
  }
}

async function call(path, options) {
  let res;
  try { res = await fetch(`/api/${path}`, { credentials: 'same-origin', ...options }); } catch { throw new ApiError('network', 0); }
  if (res.ok || res.status === 304) return res;
  const data = await res.json().catch(() => ({}));
  throw new ApiError(data.error || 'server', res.status);
}
const post = (path, body, method = 'POST') => call(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const session = async () => (await call('session')).json();
export const signIn = async (password) => (await post('session', { password })).json();
export const signOut = () => post('session', {}, 'DELETE');

export const publicCatalogue = async () => (await call('catalogue')).json();
let last = null; // la dernière version lue, pour ne pas la retélécharger
export async function fullCatalogue() {
  const res = await call('catalogue?all=1', last ? { headers: { 'If-None-Match': last }, cache: 'no-store' } : { cache: 'no-store' });
  if (res.status === 304) return null;
  const data = await res.json();
  return { data, seen: () => { last = res.headers.get('etag'); } };
}
export const sendRows = async (rows) => (await post('catalogue', rows)).json();

/** `stamp` fait partie de l'adresse du fichier : le même envoi, recommencé, remplace le précédent au lieu de s'ajouter. */
export async function upload(kind, id, ext, blob, stamp) {
  const { path, url } = await (await post('upload', { kind, id, ext, size: blob.size, stamp: String(stamp) })).json();
  let res;
  try { res = await fetch(url, { method: 'PUT', body: blob }); } catch { throw new ApiError(navigator.onLine ? 'cut' : 'network', 0); }
  if (res.ok) return path;
  const why = await res.text().catch(() => '');
  throw new ApiError(res.status === 413 ? 'heavy' : /suspended/.test(why) ? 'blocked' : res.status === 429 ? 'slow' : 'cut', res.status);
}
export const inventory = async () => (await post('storage', {})).json();

export const mediaUrl = (id) => `/api/media?id=${id}`;
export const coverUrlOf = (t) => `/api/media?kind=cover&id=${t.id}&v=${encodeURIComponent(t.cover_path)}`;
export const motionUrl = (t) => `/api/media?kind=motion&id=${t.id}&v=${encodeURIComponent(t.motion_path)}`;
export async function download(id, kind = 'audio') {
  if (kind === 'audio') {
    // En direct depuis le stockage ; s'il refuse, en passant par le site.
    try { const res = await fetch(mediaUrl(id)); if (res.ok) return await res.blob(); } catch { /* deuxième chemin */ }
  }
  return (await call(`media?id=${id}&kind=${kind}&through=1`)).blob();
}
export const importer = (kind, url) => post('importer', { kind, url });
export const romajiOnServer = async (body) => (await post('romaji', body)).json();
export const translateOnServer = async (id, to) => (await post('translate', { id, to })).json();
