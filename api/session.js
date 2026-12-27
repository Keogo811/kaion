import { json, fail, guard, sameSite } from '../server/http.js';
import { isOwner, passwordReady, checkPassword, openSession, closeSession } from '../server/owner.js';
import { storeReady } from '../server/catalogue.js';

const state = (owner) => ({ owner, setup: { password: passwordReady(), store: storeReady() } });

export const GET = guard(async (req) => json(state(isOwner(req))));

export const POST = guard(async (req) => {
  if (!sameSite(req)) return fail('origin', 403);
  if (!passwordReady() || !storeReady()) return fail('setup', 503);
  const { password } = await req.json().catch(() => ({}));
  if (!(await checkPassword(password))) return fail('password', 401);
  return json(state(true), 200, { 'Set-Cookie': openSession() });
});

export const DELETE = guard(async (req) => (sameSite(req) ? json(state(false), 200, { 'Set-Cookie': closeSession() }) : fail('origin', 403)));
