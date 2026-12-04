# 🛒 LISTO

Listes de courses intelligentes, installables sur **Android** et **iPhone**, qui marchent **sans internet**.

## Fonctions
- Plusieurs listes (couleur + icône), créer / renommer / supprimer : **glisser une liste à gauche ou à droite** sur l’accueil, bouton ⋯, ou « Options de la liste » (toujours avec « Annuler »).
- Rayons devinés automatiquement (« steak haché » → Viande et poisson), et l'appli retient tes corrections. 11 rayons, dont Animalerie.
- Saisie rapide : « 2 kg de pommes, du pain et lait » ajoute 3 articles d'un coup. Suggestions selon tes habitudes.
- **Note sur un article** : « lait (bio, demi-écrémé) » ajoute Lait avec la note « bio, demi-écrémé ». Elle se modifie dans la fenêtre de l’article (champ Note), se voit dans la liste et en mode Magasin, et suit l’article dans la sauvegarde, les favoris, les packs et la liste envoyée par message.
- Saisie à la voix (micro), boutons + / −, unités (unité, kg, g, L).
- Tri : par rayon, A → Z, ou ton ordre (glisser-déposer avec la poignée ⋮⋮).
- Envoyer la liste par SMS, WhatsApp ou e-mail (bouton ✈️ en haut de la liste) : les articles à prendre, rangés par rayon.
- Lien « Ouvrir dans LISTO » en bas du message : la personne qui le touche ajoute la liste dans son LISTO (copie, sans serveur : les articles voyagent dans le lien). Depuis l'appli installée sur iPhone : « Nouvelle liste » → « Coller une liste reçue ».
- Cartes de fidélité : entre le numéro de ta carte, LISTO dessine le code-barres (EAN-13 ou Code 128, choisi automatiquement). À la caisse, un toucher sur l’accueil l’affiche en grand sur fond blanc, écran allumé, même sans internet. Incluses dans la sauvegarde.
- Mode magasin : grosses lignes, un toucher pour cocher, articles pris grisés ou masqués, total dépensé en direct.
- **Bilan des courses** en quittant le mode Magasin (bouton 🛒 ou Retour) : articles pris, durée, panier, articles pas pris (gardés pour la prochaine fois), bouton « Retirer les articles pris ». Historique sur l'accueil (« Mes courses passées », total du mois).
- **Mémoire des prix** : un prix entré est retenu ; la fois suivante il est pré-rempli et suit la quantité. « Total prévu : environ … · N sans prix ».
- **« Déjà dans la liste »** : ajouter un article déjà présent augmente sa quantité, avec un message qui le dit.
- **Scanner un code-barres** (bouton à côté du micro) : le nom du produit vient d'Open Food Facts (seul le numéro est envoyé, internet nécessaire) ; sans réponse, on écrit le nom et LISTO le reconnaît ensuite même hors ligne. Lecteur intégré du téléphone (Android) ou ZXing (iPhone, chargé seulement au besoin).
- **Recettes et packs** (bouton « Recettes » au-dessus de la barre d'ajout) :
  - *Idées de plats* : 34 plats français intégrés (hors ligne), quantités exactes pour 1 à 12 personnes ; ingrédients des placards (sel, huile, épices) décochés d'office.
  - *En ligne* : recherche dans TheMealDB (≈ 800 recettes, en anglais ; ingrédients courants traduits, quantités converties quand c'est possible). Internet nécessaire.
  - *Mes packs* : « Nouveau pack » (un nom + les articles tapés), ou « Garder dans mes packs » depuis une recette. Un toucher verse le pack dans la liste.
- **Listes favorites** : « Enregistrer en favori » dans les options d'une liste ; sur l'accueil, un toucher sur un favori crée une liste toute prête ; « Ajouter un favori » verse ses articles dans la liste ouverte (sans doublon). Raccourci ⭐ au-dessus de la barre d'ajout quand la liste a moins de 5 articles à prendre (ex. un favori « Lasagnes » = un pack d'ingrédients).
- **Annuler** : après une suppression (article, articles pris, liste, favori), un bandeau « Annuler » reste 6 secondes.
- **Compte facultatif et sauvegarde automatique** (⚙️ Sauvegarde) : avec un compte (e-mail + mot de passe), tout est sauvegardé en ligne tout seul (Firebase, Europe) ; sur un nouveau téléphone, se connecter suffit pour tout récupérer (fusion, rien d'effacé). Mot de passe oublié, « Supprimer mon compte ».
- **Sauvegarde** (⚙️ sur l'accueil) : exporter dans un fichier (`listo-sauvegarde-AAAA-MM-JJ.json`) et importer sur un autre téléphone. L'import fusionne sans rien effacer (la version la plus récente gagne) et vérifie le fichier. Point orange sur ⚙️ après 14 jours sans sauvegarde.
- **Partage en direct** (Options de la liste → « Partager en direct avec ma famille ») : un lien d'invitation, sans compte ni e-mail ; un article ajouté ou coché apparaît chez les autres en quelques secondes ; sans réseau tout part au retour de la connexion. Pastille 👥 + nombre de personnes sur l'accueil. « Arrêter le partage sur ce téléphone » ou, pour la personne qui l'a créé, « Supprimer pour tout le monde ».
- Hors ligne complet (service worker + base IndexedDB).
- **Compteur anonyme** (projet Firebase `listo-54cd9`, allumé en v0.14.1) : une fois par semaine, la 1re fois qu'on se sert de sa liste, « +1 » sur un total de la semaine (iPhone / Android / autre, nouveau, installé). Aucun numéro, rien sur les listes. Expliqué dans « Confidentialité » en bas de l'accueil. Règles du serveur : `firestore.rules`. Écran « Compteur » réservé au créateur : 5 touchers rapides sur le numéro de version en bas de l'accueil, puis connexion.

### Spécial Android
- Vrai bouton **« Installer »** (Chrome, Samsung Internet, Edge).
- Icône « maskable » : s'adapte à la forme d'icône du téléphone (rond, carré, goutte).
- Le **bouton Retour** ferme la fenêtre ouverte puis revient aux listes, sans quitter l'appli.
- Petite **vibration** quand on coche.
- Stockage **protégé** : on demande à Chrome de ne jamais effacer les listes, même quand le téléphone manque de place.

## Commandes
```bash
npm install          # installer (une seule fois)
npm run dev          # lancer en local ; sur le téléphone : http://<ip-du-PC>:5173
npm test             # tests automatiques (Vitest, dossier tests/)
npm run e2e          # essais sur téléphones simulés : iPhone 15, iPhone SE, Pixel 7 (Playwright, dossier e2e/)
npm run test:regles  # règles de la base Firestore attaquées dans l'émulateur (Java 21 nécessaire)
npm run test:partage # partage en direct : deux téléphones (Alice et Bob) contre l'émulateur (dossier e2e-partage/)
npm run build        # version finale dans dist/
npm run securite     # contrôle de sécurité (secrets, failles des modules, endroits dangereux, CSP) après build
npm run preview      # tester la version finale
npm run icons        # refaire les icônes depuis public/icon.svg
```

## En ligne
👉 **https://ryoths.github.io/Listo/** (GitHub Pages, HTTPS)

- Chaque demande de fusion est vérifiée par `.github/workflows/verifier.yml` (tests, essais téléphones, règles, partage, build, sécurité).
- Chaque envoi sur `main` lance `.github/workflows/deploy.yml` (les mêmes vérifications, puis mise en ligne). Si une étape échoue, rien n'est publié.

> L'installation sur le téléphone et le hors ligne demandent **HTTPS**. En local via le Wi-Fi, l'appli marche mais ne s'installe pas.

## Guide du développeur : par où commencer

### Le principe en une phrase
Tout vit **dans le téléphone** (base IndexedDB via Dexie) et marche sans internet. Internet ne sert qu'à des options :
compteur anonyme, compte + sauvegarde, rapports d'erreurs, partage en direct (tous sur Firebase `listo-54cd9`, en appels
`fetch` directs, **sans** la bibliothèque Firebase), scanner (Open Food Facts) et recettes en ligne (TheMealDB).

### Où est quoi
```
src/
  main.tsx       démarrage : filet d'erreurs, écran, puis tâches de fond (chacune isolée par startSafely)
  App.tsx        accueil OU écran d'une liste, + fenêtres « liste reçue » / « invitation », messages, « Annuler »
  types.ts       la forme de toutes les données (liste, article, favori, carte…)
  db/            la base du téléphone : db.ts (tables et versions) ; un fichier par sujet (lists, items, favorites,
                 cards, backup, prices, trips, products, recipes, sharedLists, liveShare) ; queue.ts = file des
                 changements à envoyer ; actions.ts = point d'entrée unique pour les écrans
  features/      un dossier par fonction visible (lists, items, share, received, backup, cards, recipes, scan…)
  components/    ErrorBoundary (cloison anti-panne) ; ui/ = pièces communes (Button, Sheet, Field, Segmented…)
  stores/        réglages d'affichage (Zustand)
  lib/           calculs purs, testés sans écran : rayons, saisie, tri, budget, liens, voix, erreurs…
    share/       partage en direct : invite (lien), codec (article ⇄ Firestore), api (appels), engine (créer,
                 rejoindre, synchroniser), live (quand synchroniser), messages (textes)
    barcode/ scan/ recipes/   code-barres maison, scanner, recettes
tests/           tests Vitest (fausse base IndexedDB) ; tests/regles/ = attaques des règles Firestore
e2e/             essais Playwright sur 3 téléphones simulés ; e2e-partage/ = Alice et Bob contre l'émulateur
firestore.rules  règles de la base en ligne (à coller dans la console Firebase après chaque changement)
```

### Le chemin d'une action (exemple : cocher un article)
1. `features/items/ItemRow.tsx` appelle `toggleItem` (via `db/actions.ts`).
2. `db/items.ts` change l'article **et** note le changement dans la file `syncQueue` (même transaction : tout ou rien).
3. L'écran se met à jour tout seul (`useLiveQuery` de Dexie relit la base).
4. Si la liste est partagée : `lib/share/live.ts` voit le changement, `engine.ts` l'envoie, puis reçoit ceux des autres
   (`db/liveShare.ts` les applique sans les renvoyer). Sinon le changement est simplement retiré de la file.

### Vérifier l'appli
- Avant toute modification : `npm test` puis `npm run e2e` (tout doit être vert).
- Méthode : **le test d'abord** (il échoue), puis le code, puis on range. Détails et règles de construction : `CLAUDE.md`.
- Une donnée qui vient de l'extérieur (lien, fichier, internet, base en ligne) est **toujours** vérifiée par une
  fonction `clean…` / `read…` et a un test d'attaque (`tests/securite.test.ts`, `tests/shareLive.test.ts`…).

## Règles de robustesse
Voir `CLAUDE.md`. En bref : chaque zone d'écran a sa cloison (`ErrorBoundary`), une action ratée affiche un message,
une tâche de fond qui échoue n'arrête pas l'appli, et chaque sujet de données vit dans son propre fichier.
