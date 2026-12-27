# Kaion

Mon lecteur de musique personnel, sans pub, sur PC et téléphone. Chaque morceau y a sa fleur : un lycoris dont chaque étamine est un instant de la musique.

## Ce qu'il fait

- **Ajouter** : fichiers ou dossiers (MP3, M4A, FLAC, OGG, WAV), liens audio directs, enregistrements libres d'Internet Archive, vidéos et playlists YouTube (lecteur officiel).
- **Ranger** : playlists, favoris, artistes, étiquettes, recherche, tri, sélection multiple.
- **Écouter** : file d'attente, mélange, boucle, minuterie de veille, paroles qui suivent la musique, écran verrouillé et touches multimédia.
- **Partout** : la même bibliothèque sur chaque appareil, et les morceaux gardés sur l'appareil s'écoutent sans internet.

## Lancer

```bash
npm install
npm run dev
```

`npm test` lance les tests, `npm run lint` vérifie le code, `npm run build` prépare la version en ligne.

## Comment c'est fait

React et Vite, aucune autre bibliothèque. Tout vit d'abord sur l'appareil (IndexedDB), puis se synchronise avec Supabase. En cas de désaccord entre deux appareils, la modification la plus récente gagne.

| Dossier | Rôle |
|---|---|
| `src/features/library` | bibliothèque, playlists, fiches |
| `src/features/import` | fichiers, liens, archives, YouTube, lecture des étiquettes |
| `src/features/player` | moteur de lecture, écran du lecteur, fleur |
| `src/features/sync` | connexion, synchronisation, réglages |
| `src/shared` | stockage, dialogue avec la base, petits outils |
| `supabase` | tables, règles d'accès, aide à l'import |
| `public/sw.js` | ouverture de l'application sans internet |

## Brancher la base en ligne

Sans elle, Kaion fonctionne, mais chaque appareil garde sa propre bibliothèque.

1. Créer un projet Supabase et y appliquer `supabase/migrations/20261227000000_kaion.sql`.
2. Dans Supabase, Authentication, Users : créer son compte (case « Auto Confirm User » cochée).
3. Appliquer ensuite `supabase/migrations/20261227000001_compte_unique.sql` : plus personne d'autre ne peut s'inscrire.
4. Déployer la fonction `supabase/functions/importer`.
5. Renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` dans Vercel, puis redéployer.

Ces deux valeurs sont publiques par nature : ce sont les règles d'accès qui protègent les données. Ne jamais mettre dans une variable `VITE_` une clé secrète ou l'adresse d'une base, elles finiraient dans le navigateur de n'importe qui.

## Limites connues

- Plan gratuit Supabase : 1 Go de fichiers, 50 Mo par fichier, mise en pause après une semaine sans activité (les morceaux gardés sur l'appareil restent lisibles).
- YouTube : internet obligatoire, vidéo visible pendant l'écoute, publicités possibles.

Polices IM Fell et Gelasio, sous licence OFL (`public/polices`).
