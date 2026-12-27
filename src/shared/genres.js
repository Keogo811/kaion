// Les genres proposés, dans les deux langues. Un genre inventé par Keogo est gardé tel quel.
import { L } from './lang.js';

const GENRES = {
  folk: ['Folk', 'Folk'], military: ['Military', 'Militaire'], retro: ['Retro', 'Rétro'], traditional: ['Traditional', 'Traditionnel'], anime: ['Anime', 'Anime'],
  game: ['Video games', 'Jeux vidéo'], film: ['Film', 'Cinéma'], classical: ['Classical', 'Classique'], ballad: ['Ballad', 'Ballade'], pop: ['Pop', 'Pop'], citypop: ['City pop', 'City pop'],
  rock: ['Rock', 'Rock'], metal: ['Metal', 'Metal'], electronic: ['Electronic', 'Électronique'], rap: ['Rap', 'Rap'], jazz: ['Jazz', 'Jazz'], chanson: ['French chanson', 'Chanson française'],
  ambient: ['Ambient', 'Ambiance'], choir: ['Choir', 'Chœur'], world: ['Around the world', 'Musiques du monde'],
};
export const genreKeys = () => Object.keys(GENRES);
export const genreNames = () => Object.values(GENRES).map((g) => L(...g));
export const genreLabel = (g) => (GENRES[g] ? L(...GENRES[g]) : g);
/** Ce que Keogo a tapé, ramené au genre connu s'il existe. */
export function genreKey(text) {
  const x = text.trim();
  return Object.keys(GENRES).find((k) => GENRES[k].some((n) => n.toLowerCase() === x.toLowerCase())) || x;
}
