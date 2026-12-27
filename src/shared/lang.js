// Anglais d'abord, français au choix. L('Play', 'Écouter') donne le bon texte.
import { useSyncExternalStore } from 'react';

let lang = 'en';
try { if (localStorage.getItem('kaion.lang') === 'fr') lang = 'fr'; } catch { /* anglais */ }
if (typeof document !== 'undefined') document.documentElement.lang = lang;
const listeners = new Set();

export const L = (en, fr) => (lang === 'fr' ? fr : en);
export const getLang = () => lang;
export function setLang(next) {
  lang = next;
  document.documentElement.lang = next;
  try { localStorage.setItem('kaion.lang', next); } catch { /* sans mémoire */ }
  listeners.forEach((fn) => fn());
}
export const useLang = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, getLang);
const NAMES = {
  en: ['English', 'anglais'], fr: ['French', 'français'], es: ['Spanish', 'espagnol'], de: ['German', 'allemand'], it: ['Italian', 'italien'], pt: ['Portuguese', 'portugais'],
  ja: ['Japanese', 'japonais'], ko: ['Korean', 'coréen'], zh: ['Chinese', 'chinois'], ru: ['Russian', 'russe'], uk: ['Ukrainian', 'ukrainien'], ar: ['Arabic', 'arabe'], fa: ['Persian', 'persan'], el: ['Greek', 'grec'],
};
export const languages = Object.keys(NAMES);
export const languageName = (code) => (NAMES[code] ? L(...NAMES[code]) : code);
