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
  network: ['Kaion can’t be reached. Check your connection.', 'Kaion est injoignable. Vérifie ta connexion.'],
};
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

export async function upload(kind, id, ext, blob) {
  const { path, url } = await (await post('upload', { kind, id, ext, size: blob.size, stamp: String(Date.now()) })).json();
  let res;
  try { res = await fetch(url, { method: 'PUT', body: blob }); } catch { throw new ApiError('network', 0); }
  if (!res.ok) throw new ApiError(res.status === 413 ? 'heavy' : 'server', res.status);
  return path;
}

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
