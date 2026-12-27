// Dialogue avec Supabase (connexion, tables, fichiers) sans bibliothèque.
import { CLOUD_URL, CLOUD_KEY, BUCKET } from './config';

const KEY = 'kaion.session';
const listeners = new Set();
let session = read();
let refreshing = null;

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function write(next) {
  session = next;
  try { next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY); } catch { /* stockage bloqué */ }
  listeners.forEach((fn) => fn(next));
}

export class CloudError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export const getSession = () => session;
export const onSession = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

async function auth(grant, body) {
  const res = await fetch(`${CLOUD_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: CLOUD_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CloudError(data.msg || data.error_description || 'Connexion refusée', res.status);
  write({
    access: data.access_token,
    refresh: data.refresh_token,
    until: Date.now() + data.expires_in * 1000,
    user: data.user.id,
    email: data.user.email,
  });
}

export const signIn = (email, password) => auth('password', { email, password });

export async function signOut() {
  const token = session?.access;
  write(null);
  if (token) {
    await fetch(`${CLOUD_URL}/auth/v1/logout?scope=local`, {
      method: 'POST', headers: { apikey: CLOUD_KEY, Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
}

async function token() {
  // Un autre onglet a pu renouveler la connexion entre-temps.
  const saved = read();
  if (saved && saved.until > (session?.until ?? 0)) session = saved;
  if (!session) throw new CloudError('Non connecté', 401);
  if (session.until - Date.now() > 60_000) return session.access;
  refreshing ??= auth('refresh_token', { refresh_token: session.refresh })
    .catch((e) => {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) write(null);
      throw e;
    })
    .finally(() => { refreshing = null; });
  await refreshing;
  return session.access;
}

async function call(path, options = {}) {
  const res = await fetch(CLOUD_URL + path, {
    ...options,
    headers: { apikey: CLOUD_KEY, Authorization: `Bearer ${await token()}`, ...options.headers },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new CloudError(data.message || data.error || `Erreur ${res.status}`, res.status);
  }
  return res;
}

const json = (body, headers) => ({
  method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers },
});
const enc = (path) => path.split('/').map(encodeURIComponent).join('/');

/* ---------- tables ---------- */
export async function changesSince(table, since) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const q = `select=*&synced_at=gte.${encodeURIComponent(since)}&order=synced_at.asc,id.asc&limit=1000&offset=${offset}`;
    const page = await (await call(`/rest/v1/${table}?${q}`)).json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
export const upsert = (table, row) =>
  call(`/rest/v1/${table}?on_conflict=id`, json(row, { Prefer: 'resolution=merge-duplicates,return=minimal' }));

/* ---------- fichiers ---------- */
export const upload = (path, blob) =>
  call(`/storage/v1/object/${BUCKET}/${enc(path)}`, {
    method: 'POST', body: blob,
    headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' },
  });
export const download = async (path) =>
  (await call(`/storage/v1/object/authenticated/${BUCKET}/${enc(path)}`)).blob();
export async function signedUrl(path) {
  const res = await call(`/storage/v1/object/sign/${BUCKET}/${enc(path)}`, json({ expiresIn: 43200 }));
  return `${CLOUD_URL}/storage/v1${(await res.json()).signedURL}`;
}
export const removeFiles = (paths) =>
  call(`/storage/v1/object/${BUCKET}`, { ...json({ prefixes: paths }), method: 'DELETE' });

/* ---------- aide à l'import (fichiers d'autres sites) ---------- */
export const importer = (kind, url) => call('/functions/v1/importer', json({ kind, url }));
