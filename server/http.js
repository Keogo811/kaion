// Petits outils communs aux fonctions du dossier api/.
export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', ...headers } });
export const fail = (code, status = 400) => json({ error: code }, status);

/** Une requête qui modifie quelque chose doit venir du site lui-même. */
export function sameSite(req) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try { return Boolean(origin) && new URL(origin).host === host; } catch { return false; }
}

/** Transforme toute erreur imprévue en réponse propre, sans détail interne. */
export const guard = (fn) => async (req) => {
  try { return await fn(req); } catch (e) {
    if (e?.expose) return fail(e.message, e.status);
    console.error(e);
    return fail('server', 500);
  }
};
export const stop = (code, status) => Object.assign(new Error(code), { expose: true, status });
export const query = (req) => new URL(req.url, 'http://kaion').searchParams;
