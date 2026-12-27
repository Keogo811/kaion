# Kaion

https://kaion-mauve.vercel.app

Le site où je présente mes chansons, et mon lecteur de musique personnel sur PC et téléphone. Chaque morceau y a sa fleur : un lycoris dont chaque étamine est un instant de la musique.

## Deux visages

- **Visiteur** : deux salles, « My songs » (fleurs rouges) et « Songs I love » (fleurs dorées), rangées par genre. Il écoute, lit les paroles qui suivent la voix, les traduit, partage un lien. Il ne peut rien modifier.
- **Propriétaire** (lien « Owner », mot de passe) : bibliothèque complète, imports, playlists, paroles, publication. Un morceau est privé tant qu'il n'est pas publié. Les chansons d'autres artistes passent par le lecteur officiel de YouTube, sauf licence libre : leur fichier et leurs paroles ne sont jamais envoyés aux visiteurs.

Le site est en anglais, avec le français au choix.

## Ce qu'il fait

- **Ajouter** : fichiers ou dossiers (MP3, M4A, FLAC, OGG, WAV), liens audio directs, enregistrements libres d'Internet Archive, vidéos et playlists YouTube (lecteur officiel).
- **Écouter** : file d'attente, mélange, boucle, minuterie de veille, écran verrouillé, écoute sans internet des morceaux gardés sur l'appareil.
- **Paroles** : lues dans le fichier ou collées, puis calées sur la voix en appuyant sur Espace à chaque ligne. La traduction est faite une fois, gardée, et peut être corrigée. Pour le japonais, un bouton ajoute le romaji (dictionnaire kuromoji, sur le serveur).
- **La fleur** : à l'import, le son est découpé en 12 bandes, 20 fois par seconde. La fleur relit ce fichier pendant l'écoute, sans toucher au son.

## Lancer

```bash
npm install
npm run dev
```

`npm test` lance les tests, `npm run lint` vérifie le code. `npm run dev` ne lance pas les fonctions du serveur : pour les essayer en local, utiliser `vercel dev`.

## Brancher le stockage en ligne

1. Vercel, projet Kaion, **Storage** : créer un stockage **Blob** en accès **Private**, relié au projet.
2. **Settings, Environment Variables** : ajouter `KAION_PASSWORD`, 12 caractères au moins, utilisé nulle part ailleurs.
3. **Deployments** : redéployer la dernière version, puis se connecter par le lien « Owner ».

Ne jamais donner à un secret un nom qui commence par `VITE_` : Vite copie ces valeurs dans le code envoyé à tous les visiteurs.

## Comment c'est fait

React et Vite pour le site, fonctions Vercel et Vercel Blob pour le reste.

| Dossier | Rôle |
|---|---|
| `src/features/public` | accueil des visiteurs, page d'une chanson |
| `src/features/owner` | connexion, réglages |
| `src/features/library` | bibliothèque, playlists, fiches |
| `src/features/lyrics` | suivi, calage et traduction des paroles |
| `src/features/import` | fichiers, liens, archives, YouTube |
| `src/features/player` | moteur de lecture, fleur |
| `src/features/sync` | accord entre l'appareil et le catalogue en ligne : les fiches partent d'abord, puis les fichiers un par un ; un échec n'arrête pas les autres |
| `api`, `server` | accès, catalogue, fichiers, traduction |

Le serveur vérifie chaque modification : masquer un bouton ne protège rien. Le catalogue tient dans un fichier privé, `catalogue.json`, avec une copie de secours par jour de la semaine (`secours/`). Un morceau retiré du site cesse d'être servi en 20 secondes environ ; un lien d'écoute déjà ouvert peut durer jusqu'à 6 heures.

## Limites connues

- Offre gratuite de Vercel : 1 Go de fichiers et 10 Go d'écoute par mois.
- Stockage Vercel gratuit : 1 Go et 2 000 envois par mois. Au-delà, Vercel ferme l'accès 30 jours. Kaion s'arrête à 950 Mo, ne renvoie jamais deux fois le même fichier et jette les doublons.
- Une musique ajoutée part dès que l'appareil est connecté et que la page reste ouverte. Le bandeau en haut de page dit ce qui manque.
- YouTube : internet obligatoire, vidéo visible pendant l'écoute, publicités possibles.
- La traduction automatique gratuite (MyMemory) a une limite par jour. Une chanson déjà traduite n'y touche plus.

Polices IM Fell et Gelasio, sous licence OFL (`public/polices`).
