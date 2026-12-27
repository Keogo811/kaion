// Reconnaît les liens YouTube : vidéo, court, direct, musique ou playlist.
const ID = /^[\w-]{11}$/;

export function parseYouTube(text) {
  const m = String(text).match(/https?:\/\/[^\s]+|(?:www\.|m\.|music\.)?youtu(?:be\.com|\.be)\/[^\s]+/i);
  if (!m) return null;
  let url;
  try { url = new URL(m[0].startsWith('http') ? m[0] : `https://${m[0]}`); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let video = null;
  if (host === 'youtu.be') video = url.pathname.slice(1, 12);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    video = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1] || null;
  } else return null;
  if (video && !ID.test(video)) video = null;
  const list = url.searchParams.get('list');
  const playlist = list && /^(PL|OL|UU|FL)[\w-]+$/.test(list) ? list : null;
  return video || playlist ? { video, playlist } : null;
}
