// Une seule clé : le mot de passe rangé dans la variable KAION_PASSWORD de Vercel.
import { createHmac, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { sameSite, stop } from './http.js';

const COOKIE = 'kaion_owner';
const DAYS = 180;
export const MIN_LENGTH = 12;

export const passwordReady = () => (process.env.KAION_PASSWORD || '').length >= MIN_LENGTH;

let cached = { from: null, key: null };
function key() {
  const password = process.env.KAION_PASSWORD;
  // Changer le mot de passe change la clé : tous les appareils connectés sont déconnectés.
  if (cached.from !== password) cached = { from: password, key: scryptSync(password, 'kaion-session-v1', 32) };
  return cached.key;
}
const sign = (text) => createHmac('sha256', key()).update(text).digest('base64url');
const same = (a, b) => {
  const [x, y] = [a, b].map((s) => createHash('sha256').update(String(s)).digest());
  return timingSafeEqual(x, y);
};

export function isOwner(req) {
  if (!passwordReady()) return false;
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  const [until, mark] = (raw?.slice(COOKIE.length + 1) || '').split('.');
  return Boolean(mark) && Number(until) > Date.now() && same(mark, sign(until));
}

/** À appeler avant toute modification. */
export function onlyOwner(req) {
  if (!isOwner(req)) throw stop('login', 401);
  if (req.method !== 'GET' && !sameSite(req)) throw stop('origin', 403);
}

const cookie = (value, age) => `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
export const openSession = () => {
  const until = String(Date.now() + DAYS * 86_400_000);
  return cookie(`${until}.${sign(until)}`, DAYS * 86_400);
};
export const closeSession = () => cookie('', 0);

// Ralentit les essais au hasard : une seconde par erreur, puis pause après dix erreurs.
let wrong = [];
export async function checkPassword(given) {
  wrong = wrong.filter((t) => Date.now() - t < 15 * 60_000);
  if (wrong.length >= 10) throw stop('wait', 429);
  if (typeof given === 'string' && same(given, process.env.KAION_PASSWORD)) { wrong = []; return true; }
  wrong.push(Date.now());
  await new Promise((r) => { setTimeout(r, 1000); });
  return false;
}
