// Va chercher pour Kaion un fichier audio ou une fiche que le navigateur
// n'a pas le droit de lire directement. Réservé à la personne connectée.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX = 50 * 1024 * 1024;
const JSON_HOSTS = ["archive.org", "www.youtube.com"];
const VIDEO = /(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|youtube-nocookie\.com)$/;

const fail = (message: string, status = 400) =>
  new Response(JSON.stringify({ message }), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

// Adresses internes : refusées, y compris après une redirection.
const forbidden = (u: URL) =>
  u.protocol !== "https:" || u.port !== "" || !u.hostname.includes(".") ||
  /^[\d.]+$/.test(u.hostname) || u.hostname.startsWith("[") ||
  /\.(local|internal|localhost)$/.test(u.hostname);

async function follow(start: URL): Promise<{ res: Response; url: URL }> {
  let url = start;
  for (let i = 0; i < 6; i++) {
    if (forbidden(url)) throw new Error("Adresse refusée : il faut un lien https public.");
    const res = await fetch(url, { redirect: "manual" });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      await res.body?.cancel();
      url = new URL(next, url);
      continue;
    }
    return { res, url };
  }
  throw new Error("Trop de redirections.");
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return fail("Méthode refusée", 405);

  const who = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
    headers: {
      Authorization: req.headers.get("Authorization") ?? "",
      apikey: req.headers.get("apikey") ?? "",
    },
  });
  await who.body?.cancel();
  if (!who.ok) return fail("Non connecté", 401);

  try {
    const { kind, url: raw } = await req.json();
    const start = new URL(raw);
    if (kind === "json") {
      const ok = JSON_HOSTS.includes(start.hostname) &&
        (start.hostname !== "www.youtube.com" || start.pathname === "/oembed");
      if (!ok) return fail("Site non pris en charge");
    } else if (VIDEO.test(start.hostname)) {
      return fail("Pour YouTube, colle le lien : Kaion utilise le lecteur officiel.");
    }

    const { res, url } = await follow(start);
    if (!res.ok || !res.body) return fail(`Le site a répondu ${res.status}`, 502);
    if (kind === "json") {
      return new Response(res.body, { headers: { ...cors, "Content-Type": "application/json" } });
    }

    const type = res.headers.get("content-type") ?? "";
    const named = /\.(mp3|m4a|aac|ogg|oga|opus|flac|wav)$/i.test(url.pathname);
    if (!type.startsWith("audio/") && !(named && /octet-stream/.test(type))) {
      await res.body.cancel();
      return fail("Ce lien ne mène pas directement à un fichier audio.");
    }
    if (Number(res.headers.get("content-length") ?? 0) > MAX) {
      await res.body.cancel();
      return fail("Fichier trop lourd (50 Mo maximum).", 413);
    }
    let seen = 0;
    const capped = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, out) {
        seen += chunk.byteLength;
        if (seen > MAX) out.error(new Error("Fichier trop lourd"));
        else out.enqueue(chunk);
      },
    }));
    return new Response(capped, { headers: { ...cors, "Content-Type": type } });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Lien illisible");
  }
}

Deno.serve(handler);
