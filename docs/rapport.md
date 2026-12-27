# Rapport de projet — Kaion
### Un lieu pour mes chansons, et le lecteur de musique que je voulais

*Version du 27 décembre 2026, après l'arc 5.1.*

---

## 1. Contexte et intention du projet

Kaion est un projet personnel commencé en octobre 2026. Il part d'un besoin simple : **un lecteur de musique à moi, avec mon style, sans publicité, sur le PC et sur le téléphone.** En chemin, il est aussi devenu le site où je présente mes chansons.

Il a donc deux visages :
- **pour un visiteur**, un site d'affiche : mes chansons, et les chansons que j'aime qui ne sont pas de moi ;
- **pour moi**, une bibliothèque complète et privée : imports, playlists, paroles, publication.

L'idée visuelle tient en une image : **chaque chanson a sa fleur**. C'est un lycoris (*Lycoris radiata*), dessiné à partir du son du morceau, qui vibre avec lui pendant l'écoute. Pour un visiteur, elle pousse la nuit, au bord de l'eau.

**Contraintes majeures :**
- zéro budget ;
- une seule personne peut modifier le site et ses chansons ;
- retrouver ses playlists partout avec internet, et pouvoir écouter sans ;
- ne pas utiliser Supabase, réservé à d'autres projets ;
- anglais d'abord, français en second.

**Adresse :** https://kaion-mauve.vercel.app

---

## 2. Méthodologie : petits pas et arcs

- Un commit par arc terminé, nommé `Arc X.Y : description`.
- Chaque série de changements passe par une branche et une pull request avant d'arriver sur `main`.
- Les règles qui ne doivent jamais casser ont un test automatique (18 aujourd'hui).
- Les écrans sont essayés sur un banc local, avec un stockage simulé et des morceaux inventés, avant la mise en ligne.

**Les étapes :**

| Période | Arcs | Résultat |
|---|---|---|
| Octobre 2026 | Première version | Socle React, lecteur, page admin, base de données. Un prototype, mis de côté. |
| 27 décembre 2026 | 1.0 et 1.1 | Refonte complète : bibliothèque privée, écoute hors ligne, nouveau lecteur, recherche d'archives libres. |
| 27 décembre 2026 | 2.0 | Site public en anglais, un seul propriétaire, paroles suivies et traduites, stockage Vercel. |
| 27 décembre 2026 | 3.0 | Deux salles, jardin de fleurs, fleur qui vibre avec le vrai son, romaji. |
| 27 décembre 2026 | 3.1 et 3.2 | Synchronisation fiable, publication simplifiée, README et rapport. |
| 27 décembre 2026 | 4.0 | La rive la nuit : le site des visiteurs et le lecteur reprennent le décor né sur mon portfolio. |
| 27 décembre 2026 | 5.0 | Une couleur par chanson, vidéo YouTube au cœur de la fleur, vibration plus sensible. |
| 28 décembre 2026 | 5.1 | Pause en douceur, porte du jardin pour le propriétaire, note sur le rythme imaginé. |

La numérotation des arcs repart de 1.0 avec la refonte. Celle-ci a été développée avec Claude, un assistant IA d'Anthropic ; les chansons, la direction et les choix sont de Keogo.

**Leçons de méthode :**
- **Un banc d'essai trop gentil cache les pannes.** Le stockage simulé acceptait ce que le vrai refuse (voir 5.1).
- **Vérifier sur le vrai site après chaque mise en ligne.** C'est un bouton essayé en ligne qui a révélé la vraie cause de la panne de synchronisation.
- **Un problème signalé peut en cacher un autre.** Une première cause était réelle et corrigée, mais ce n'était pas la principale.

---

## 3. Stack technique et architecture

**Stack :** React 19 et Vite pour le site, fonctions Vercel pour le serveur, Vercel Blob pour les fichiers. Pas de bibliothèque d'interface, pas de routeur, pas de base de données. Environ 5 700 lignes de code et 650 de styles.

Le système repose sur **huit briques** :
1. le site des visiteurs ;
2. la bibliothèque du propriétaire ;
3. le moteur de lecture ;
4. la fleur ;
5. les paroles ;
6. les imports ;
7. la synchronisation ;
8. le serveur et ses règles d'accès.

### 3.1. Le site des visiteurs (`src/features/public`)

- **Une rive, la nuit.** L'accueil est une scène plein écran : le nom en géant, la grande fleur, la rive et son reflet dans l'eau. Le jardin des chansons est dessous.
- **Deux salles**, « My songs » et « Songs I love », rangées par genre. Une salle vide ne s'affiche pas.
- **Une page par chanson**, avec ses paroles posées sur la rive et un lien à partager.
- **Le lecteur suit le visiteur.** Dès que la scène n'est plus à l'écran, une petite rive reste en bas de page.
- **Une couleur par chanson.** Elle vient de la pochette, ou d'un choix dans la fiche. L'eau, la lumière et les boutons la suivent.
- **La nuit par défaut**, le jour en un clic pour le jardin, anglais ou français.
- **La porte du jardin** : la page « Owner » a sa propre nuit, sous la lune. Une fleur blanche fermée s'ouvre à mesure qu'on tape le mot de passe. Un visiteur qui s'y égare peut revenir aux chansons.
- **Dire ce qui est inventé.** Quand une fleur suit un rythme imaginé, une note l'explique au visiteur.
- **Rien à modifier.** Le visiteur ne reçoit que les morceaux publiés, et aucun bouton de gestion.

### 3.2. La bibliothèque du propriétaire (`src/features/library`)

- Bibliothèque, favoris, artistes, playlists, recherche, sélection multiple.
- **Un morceau est privé tant qu'il n'est pas publié.** Un œil sur chaque ligne dit s'il est visible : barré, rouge (mes chansons) ou doré (celles des autres).
- **Une seule fenêtre de publication** : à qui est la chanson, son genre, puis le lien YouTube si elle est de quelqu'un d'autre. Kaion propose une réponse d'après ce qui a déjà été décidé pour le même artiste.
- **Publication en série** : les liens manquants sont demandés l'un après l'autre.

### 3.3. Le moteur de lecture (`src/features/player/engine.js`)

Il vit hors des écrans : changer de page ne coupe jamais la musique. Il gère la file d'attente, le mélange, la boucle, la minuterie de veille, l'écran verrouillé, et reprend la dernière écoute à l'ouverture. Le morceau suivant est préparé à l'avance.

Deux sources de son : un fichier (gardé sur l'appareil ou en ligne), ou le **lecteur officiel de YouTube**.

### 3.4. La fleur et la rive (`dessin.js`, `rivage.js`, `vibration.js`, `motion.js`)

| Ce qu'on voit | Ce que c'est |
|---|---|
| La longueur de chaque étamine | Le volume du morceau à cet instant |
| Les étamines colorées | Ce qui a déjà été joué : la fleur est la barre de lecture |
| La vibration des étamines | 12 bandes de fréquences, des graves aux aigus |
| Les pétales et le cœur | Les graves et les coups de batterie |
| Une onde, un peu de pollen | Un coup marqué, des aigus qui brillent |
| La rive, sur toute la largeur | Toute la chanson : un clic mène à cet instant |
| La lueur au ras de l'eau | L'endroit où en est la chanson |
| Les cercles dans l'eau | Les coups de batterie, et les pétales qui tombent |

**Le principe :** à l'import, le navigateur découpe le son en **12 bandes, 20 fois par seconde**, et range le résultat dans un petit fichier. Pendant l'écoute, la fleur relit ce fichier à l'instant exact du son. Ces niveaux ne permettent pas de refaire la musique : les visiteurs les reçoivent aussi pour les chansons des autres, sans leur fichier.

**Pourquoi ne pas analyser le son en direct :** il faudrait faire passer la musique par le dessin. Le moindre ralentissement s'entendrait, et la lecture écran verrouillé deviendrait fragile. Avec un fichier préparé, le son reste intact et tout le monde voit le même mouvement.

**Limites :** les 15 premières minutes seulement, et YouTube ne laisse pas lire son son. Un simple lien reçoit donc une forme et un rythme inventés, toujours les mêmes pour une vidéo donnée, jusqu'à ce que je lui donne le vrai mouvement (voir 5.11).

### 3.5. Les paroles (`src/features/lyrics`)

- **D'où elles viennent :** lues dans le fichier si elles y sont, sinon collées à la main. Kaion n'écoute pas la chanson pour deviner les paroles.
- **Le suivi :** en appuyant sur Espace au début de chaque ligne, on leur donne leur instant. La ligne chantée s'éclaire ensuite toute seule.
- **La traduction :** faite une fois par un service gratuit (MyMemory), puis gardée. Elle peut être corrigée.
- **Le romaji :** un dictionnaire japonais (kuromoji) lit les kanji sur le serveur, puis Kaion les écrit en lettres latines, particules comprises. Gardé et corrigeable aussi.

Une traduction et un romaji portent l'empreinte des paroles dont ils viennent : si les paroles changent, l'ancienne version n'est plus affichée.

### 3.6. Les imports (`src/features/import`)

| Source | Ce que Kaion fait |
|---|---|
| Fichiers et dossiers | MP3, M4A, AAC, FLAC, OGG, WAV. Titre, artiste, pochette et paroles lus dans le fichier. |
| Lien audio direct | Le serveur va chercher le fichier, pour le propriétaire seulement. |
| Internet Archive | Recherche limitée aux enregistrements publiés avec une licence. |
| YouTube | Vidéo ou playlist, lue par le lecteur officiel. **Rien n'est téléchargé.** |

### 3.7. La synchronisation (`src/features/sync`)

La bibliothèque vit d'abord sur l'appareil, puis en ligne.

1. **Les fiches partent d'abord.** L'autre appareil sait tout de suite ce qui arrive.
2. **Les fichiers suivent, un morceau après l'autre.** Chaque arrivée est notée aussitôt : un envoi coupé reprend où il en était.
3. **Un échec n'arrête pas les autres.** Il est signalé sur la ligne du morceau, puis retenté de plus en plus rarement.
4. **La modification la plus récente gagne.** Un appareil qui n'a pas un fichier ne peut pas l'effacer pour les autres.

Un bandeau en haut de page dit ce qui se passe : envoi en cours, session finie, stockage plein, morceaux encore sur l'autre appareil. S'il n'y a rien à savoir, il n'apparaît pas.

### 3.8. Le serveur (`api/`, `server/`)

**Un seul fichier pour tout le catalogue**, `catalogue.json`, privé, avec une copie de secours par jour de la semaine. Pour une seule personne et quelques centaines de morceaux, une base de données n'apporterait que de la maintenance. Chaque écriture annonce la version qu'elle remplace ; si un autre appareil a écrit entre-temps, le serveur relit et recommence.

**Sécurité :**
- un seul mot de passe, rangé dans Vercel, jamais dans le code ;
- une session de 180 jours, dans un cookie signé que les scripts de la page ne peuvent pas lire ;
- changer le mot de passe déconnecte tous les appareils ;
- **chaque modification est vérifiée par le serveur** : masquer un bouton ne protège rien ;
- les essais de mot de passe sont ralentis, puis bloqués après dix erreurs ;
- l'import par lien refuse les adresses internes à un réseau.

### 3.9. La règle des droits

Présenter des chansons d'autres artistes demande une règle claire. Elle est appliquée par le serveur, pas seulement par l'affichage :

| Chanson | Ce que le visiteur reçoit |
|---|---|
| De moi | Le fichier, les paroles, la pochette |
| De quelqu'un d'autre | Le lecteur officiel de YouTube. Ni le fichier, ni les paroles. |
| Domaine public, licence libre ou autorisation | Le fichier, après avoir coché la case |

---

## 4. Fonctionnalités implémentées

- Site public à deux salles, rangées par genre, en anglais et en français.
- Fleur propre à chaque chanson, qui vibre avec le vrai son et sert de barre de lecture.
- Paroles suivies en direct, traduction et romaji par bouton.
- Bibliothèque privée, playlists, favoris, recherche, sélection multiple.
- Import de fichiers, de dossiers, de liens, d'archives libres et de YouTube.
- Publication en une fenêtre, à l'unité ou en série.
- Synchronisation entre appareils, avec reprise après coupure.
- Écoute sans internet des morceaux gardés sur l'appareil.
- Installation comme une application (Android, PC). Sur Android, Kaion est prévu pour apparaître dans le menu Partager.
- Minuterie de veille, file d'attente, raccourcis clavier, écran verrouillé.
- Jauge du stockage et ménage automatique des copies en trop.

---

## 5. Défis techniques majeurs et solutions

### 5.1. Une seule chanson en ligne

**Problème :** beaucoup de musiques ajoutées sur le PC portable, aucune sur le PC fixe. La première écriture du catalogue passait, **toutes les suivantes étaient refusées**.

**Cause :** pour écrire, il faut présenter la version du fichier que l'on remplace. Dès que le catalogue dépasse environ 1 Ko, Vercel le compresse à la lecture et marque sa version comme « faible » (`W/"…"`). À l'écriture, il n'accepte que la version forte. Le romaji et la traduction, qui écrivent dans le même fichier, échouaient aussi.

**Solution :** demander la version par la fonction prévue pour cela (`head`), et vérifier que le contenu lu est bien de cette version-là.

**Leçon :** le stockage simulé ne reproduisait pas ce détail, donc tous les essais passaient. Il est maintenant aussi strict que le vrai.

### 5.2. Un fichier refusé bloquait tous les autres

**Problème :** l'envoi s'arrêtait au premier échec et recommençait de zéro. Sur 13 morceaux dont un refusé : 0 en ligne, et des copies en double à chaque essai.

**Solution :** isoler chaque échec, noter chaque arrivée aussitôt, et donner à chaque fichier une adresse stable. Recommencer un envoi remplace la copie précédente au lieu d'en ajouter une. Même essai après correction : 12 en ligne sur 13, le fautif signalé, aucun doublon.

### 5.3. Un stockage gratuit qui se ferme

**Problème :** au-delà de l'offre gratuite (1 Go, 10 Go d'écoute et 2 000 envois par mois), Vercel ne facture pas : il ferme l'accès pendant 30 jours.

**Solution :** Kaion refuse les nouveaux sons à 950 Mo, regroupe les écritures, retrouve les fichiers déjà arrivés avant d'envoyer, et supprime les copies en trop.

### 5.4. Se passer de base de données

**Problème :** Supabase limite le nombre de projets gratuits, déjà pris par d'autres projets.

**Solution :** un fichier JSON privé, avec contrôle de version et copies de secours. Compromis : tout le catalogue est relu à chaque changement, ce qui convient à quelques centaines de morceaux, pas à des dizaines de milliers.

### 5.5. YouTube sans téléchargement

**Problème :** l'envie de départ était de récupérer des MP3 depuis YouTube. C'est contraire à ses conditions d'utilisation, et ces outils cassent sans cesse.

**Solution :** le lecteur officiel, intégré aux playlists comme n'importe quel morceau, et une recherche d'archives libres pour les vrais fichiers. Compromis : internet obligatoire, vidéo visible, publicités possibles.

### 5.6. Une fleur qui bouge pour de vrai

**Problème :** la première fleur ondulait sans suivre la musique.

**Solution :** préparer le mouvement à l'import (voir 3.4). Chaque bande est étalée sur sa propre dynamique, sinon les graves écrasent tout. Une bande presque muette ne s'agite pas.

### 5.7. Animer sans fatiguer

**Problème :** un site plus vivant, sans submerger le visiteur ni gêner la concentration.

**Solution :** le mouvement appartient à la musique. Au repos, la fleur respire lentement ; elle ne s'anime vraiment qu'à l'écoute. À la pause, elle finit de vibrer et se referme lentement. Si l'appareil demande moins d'animations, elle reste immobile, et sur un appareil lent une image sur deux est dessinée.

### 5.8. Publier trop compliqué

**Problème :** un menu, un formulaire, un genre à taper, un lien à trouver, et recommencer pour chaque morceau.

**Solution :** un œil sur la ligne, deux grands choix, des genres en boutons. Le lien YouTube se colle n'importe où dans la fenêtre.

### 5.9. Une rive fluide

**Problème :** la première version de la rive faisait tomber l'affichage de 60 à 31 images par seconde sur le banc d'essai. Refléter la scène dans l'eau recopiait tout l'écran à chaque vague.

**Solution :** la rive est dessinée sur sa propre petite feuille, seule recopiée dans l'eau, et l'eau est peinte 30 fois par seconde. Le banc est revenu à 60. Un appareil lent reçoit une eau plus simple.

### 5.10. Partir du bon instant

**Problème :** cliquer une ligne de paroles, ou un point de la rive, d'une chanson qui ne jouait pas encore la lançait depuis le début.

**Solution :** l'instant demandé pendant le chargement est retenu, puis appliqué dès que le fichier est prêt.

### 5.11. Des vidéos vivantes

**Problème :** dans « Songs I love », la vidéo était un simple rectangle, et rien ne vibrait.

**Solution :** le cœur rond de la fleur s'ouvre en écran, et les étamines, les pétales et la lumière de l'image bougent tout autour. Rien ne passe devant la vidéo, comme YouTube le demande. Pour le mouvement, trois cas :
- **j'ai le fichier de la chanson :** son vrai mouvement est envoyé aux visiteurs, pas le fichier ;
- **je n'ai que le lien :** sur ordinateur, Kaion peut écouter la vidéo une fois, pendant que l'onglet partage son audio, et n'en garder que les niveaux. Montrer un fichier marche aussi ;
- **je n'ai encore rien fait :** la fleur suit un rythme inventé.

Limite : si le fichier et la vidéo ne sont pas la même version, la fleur est décalée.

---

## 6. Ce qui est vérifié, et ce qui ne l'est pas encore

**Vérifié sur le vrai site le 27 décembre 2026 :**
- lecture d'une chanson en tant que visiteur ;
- vibration de la fleur avec le son ;
- romaji et traduction ;
- plusieurs chansons en ligne dans les deux salles, donc écriture du catalogue réparée.

**Vérifié seulement sur le banc d'essai :**
- reprise après coupure, session finie, stockage fermé ;
- cinq écritures simultanées du catalogue, sans perte ;
- refus de toute modification sans mot de passe ;
- la rive, sur six tailles d'écran, du téléphone au grand écran ;
- la vidéo dans la fleur, avec un faux lecteur YouTube ;
- l'écoute unique d'une vidéo, avec un son de synthèse.

**Pas encore vérifié :**
- l'écoute unique sur une vraie vidéo YouTube ;
- lecture YouTube des deux chansons de « Songs I love » : refusée depuis un navigateur de serveur, à essayer sur un appareil normal ;
- installation et usage quotidien sur un téléphone Android ;
- import réel depuis Internet Archive.

---

## 7. Idées originales et design

- **Une rive la nuit** pour les visiteurs, née sur mon portfolio puis branchée ici sur le vrai son. Chez moi, la bibliothèque garde son papier, et la rive est dans le lecteur.
- **Le lycoris comme lecteur** : la fleur n'est pas un décor, elle montre le morceau et permet de s'y déplacer.
- **Une couleur par chanson**, tirée de sa pochette. Une vidéo devient le cœur de sa fleur.
- **Une bibliothèque qui appartient à l'appareil** avant d'appartenir au serveur : sans internet, elle marche encore.
- **Dire les pannes en clair** : « 12 morceaux n'ont pas pu partir » plutôt qu'un voyant rouge.
- **Pas de style standard** : polices anciennes (IM Fell, Gelasio), grain de papier, aucune bibliothèque d'interface.

---

## 8. Limites connues

**Limites assumées (compromis acceptés) :**
- Un seul fichier de catalogue, relu en entier à chaque changement.
- Le téléphone et le PC envoient la musique seulement quand la page est ouverte.
- Un lien d'écoute déjà ouvert reste valable jusqu'à 6 heures après le retrait d'une chanson.

**Limites réelles, à surveiller :**
- **1 Go de stockage**, soit environ 190 morceaux de 5 Mo. Les chansons lues par YouTube ne comptent pas.
- **Les noms inventés sont mal lus en romaji.** Exemple : 威亜大神 devient « takeshi adaishin » au lieu de « Ia-Ōkami ». À corriger à la main.
- **La traduction automatique manque les nuances**, et le service gratuit a une limite par jour.
- **Certaines vidéos refusent d'être lues hors de YouTube.** Kaion passe alors à la suivante.
- **Dépendance à Vercel** pour l'hébergement et les fichiers. Les morceaux gardés sur un appareil restent lisibles sans lui.

---

## 9. Prévisions et feuille de route

### Court terme : consolider
- Confirmer que toutes les musiques du portable arrivent sur le PC fixe.
- Installer Kaion sur le téléphone Android et l'utiliser au quotidien.
- Essayer les chansons YouTube depuis un appareil normal.
- Corriger le romaji et la traduction des chansons publiées.
- Caler les paroles sur la voix.

### Moyen terme : remplir et présenter
- Publier les autres chansons, et remplir la salle « Songs I love ».
- Relier Kaion et le portfolio dans les deux sens (le lien vers le portfolio existe déjà).
- Surveiller la jauge du stockage.

### Idées, sans décision
- Sauvegarde complète de la bibliothèque dans un seul fichier.
- Présentation d'une chanson : d'où elle vient, à quel livre elle se rattache.
- Stockage plus grand si la bibliothèque dépasse 1 Go.

---

## 10. Checklist réutilisable pour un nouveau projet

**Avant de commencer :**
- Écrire qui a le droit de modifier quoi.
- Lire ce qui se passe quand l'offre gratuite est dépassée : facture, ralentissement ou fermeture.
- Ne jamais donner à un secret un nom qui commence par `VITE_` : il partirait dans le code envoyé aux visiteurs.

**Pendant le développement :**
- Rendre le simulateur aussi strict que le vrai service, erreurs comprises.
- Isoler les échecs : un élément fautif ne doit pas bloquer les autres.
- Noter chaque progrès aussitôt, pour pouvoir reprendre.
- Vérifier chaque droit sur le serveur, pas dans l'affichage.
- Montrer les pannes en clair, avec ce qu'il faut faire.

**À chaque palier :**
- Essayer chaque bouton sur le vrai site après la mise en ligne.
- Tester avec deux appareils, sur téléphone et en navigation privée.
- Vérifier qu'aucune donnée privée ne part vers un visiteur.
- Mettre à jour le README et ce rapport.

**Quand on est bloqué :**
- Chercher ce que les pannes ont en commun. Ici, le romaji, la traduction et la synchronisation écrivaient dans le même fichier.
- Reproduire la panne avant de la corriger.

---

## 11. En une phrase

**Kaion est à la fois la vitrine de mes chansons et mon lecteur de musique : un lieu personnel, sans publicité et à zéro budget, où chaque morceau fait pousser une fleur dessinée par son propre son.**
