# Consignes pour Claude (dépôt LISTO)

LISTO est l'appli de listes de courses de Yoann (débutant). Fiche projet et décisions : coffre `MonCerveau`, `02 - Projets/LISTO/`.
Réponds en français simple. Code complet d'abord, puis explications sans jargon.

## Règles de construction (robustesse) — à respecter à chaque modification
1. **Une erreur ne casse jamais tout.**
   - Chaque écran est dans un `ErrorBoundary variant="screen"` (voir `src/App.tsx`).
   - Chaque zone indépendante d'un écran (cartes, favoris, budget, articles, barre d'ajout…) a son `ErrorBoundary name="…"`.
   - Toutes les fenêtres `Sheet` sont protégées automatiquement.
2. **Le contenu d'une fenêtre est un composant à part**, rendu à l'intérieur de `<Sheet>` (ex. `FavoritePickerSheet` → `FavoritePicker`).
   Sinon il est calculé même fermé, hors de la cloison, et peut faire tomber l'écran entier (bug trouvé le 2026-11-18).
   Toute fenêtre plein écran (`Sheet`, `CardViewer`) est posée sur `<body>` avec `createPortal` : placée dans un parent flouté (`backdrop-blur`) ou décalé, elle ne couvrait que ce parent et laissait toucher la liste derrière (bug Recettes trouvé le 2026-11-21, test `e2e-sheet-cover`). Barres collées en haut et en bas : **fond plein, jamais `backdrop-blur`** (le « verre dépoli » rendait le haut de l’appli flou, corrigé en v0.18.2).
3. **Aucune erreur silencieuse.** Les actions lancées avec `void …` qui échouent affichent « Oups, ça n'a pas marché » (`src/lib/errors.ts`).
   Les tâches de fond se lancent avec `startSafely(...)`.
4. **Un sujet = un fichier.** Code-barres des cartes : `src/lib/barcode/` (un fichier par format, vérifiés par la « caisse virtuelle » ZXing dans `tests/barcode.test.ts`).
   Données : `src/db/lists.ts`, `items.ts`, `suggestions.ts`, `favorites.ts`, `cards.ts`, `backup.ts`, `sharedLists.ts`, `prices.ts` (mémoire des prix), `trips.ts` (historique des courses), `products.ts` (produits scannés), outils communs `queue.ts`.
   Scanner : `src/lib/scan/` (codes produits, Open Food Facts, lecteurs) + `src/features/scan/`. ZXing est livré dans l'appli pour le scanner (iPhone), importé pièce par pièce dans `zxingDecoder.ts` pour rester léger (~15 Ko compressé).
   Bilan et historique : `src/lib/tripSummary.ts` + `src/features/store-mode/`.
   Recettes : `src/lib/recipes/` (catalog.ts, scale.ts, measure.ts, ingredientsFr.ts, mealdb.ts) + `src/db/recipes.ts` (packs, ajout tout ou rien) + `src/features/recipes/` (un onglet = une cloison).
   Lien « Ouvrir dans LISTO » : `src/lib/listLink.ts` (fabrication + vérification du lien), écrans dans `src/features/received/` ; lecture d'un lien à l'ouverture (liste reçue ET invitation) : un seul outil `useHashLink.ts` ; encadré iPhone commun `InstalledAppHint.tsx`. Icône d'une liste : toujours `isListIcon` / `getListIcon` (`Object.hasOwn`, jamais `in` : un lien piégé avec l'icône `__proto__` faisait tomber la fenêtre, corrigé en v0.16.9).
   Voix : calculs dans `src/lib/speech.ts` (messages d'erreur, lecture du résultat), branchement au navigateur dans `features/voice/useSpeech.ts`.
   Supprimer une liste : `src/features/lists/useDeleteList.ts` (suppression + « Annuler » + message si ça rate), utilisé par `DeleteListButton.tsx` (2 touchers, fenêtre ⋯ et `ListOptionsSheet`) et par `SwipeToDelete.tsx` (glisser à gauche ou à droite sur l’accueil ; logique du geste testée dans `src/lib/swipe.ts`, `touch-action: pan-y` pour laisser défiler la page). Boutons rouges : variantes `danger-ghost` / `danger-outline` de `Button` (ne pas ajouter `text-danger` par-dessus un autre style, il perd).
   Note sur un article : `src/lib/note.ts` (`cleanNote`, 80 caractères max), lue dans la saisie « lait (bio) » par `parseEntry` ; toujours passée dans les copies d’article (favoris, packs, lien, sauvegarde). Afficher une note seulement si c’est du texte (donnée abîmée = ignorée).
   Compteur anonyme (v0.14.0, comme Fluxe Suivi v3.15.0) : calculs `src/lib/counter.ts`, envoi `counterSend.ts` (Firestore en direct par `fetch`, sans la bibliothèque Firebase), démarrage `counterStart.ts`, projet `listo-54cd9` dans `counterConfig.ts` (allumé en v0.14.1 ; `null` = éteint ; jamais de comptage sur localhost), règles `firestore.rules`, texte `src/features/about/PrivacySheet.tsx`. Écran « Compteur » réservé à Yoann (v0.15.0) : logique `src/lib/counterAdmin.ts` (connexion Firebase par e-mail en appels directs, lecture des 8 semaines), écran `features/about/CounterSheet.tsx`, entrée cachée `AboutFooter.tsx` (5 touchers sur le numéro de version) ; lecture autorisée seulement si `admins/{uid}` existe. Ne JAMAIS y ajouter de numéro, de nom ni de contenu de liste ; toute nouvelle donnée envoyée = page Confidentialité + règles + décision dans le coffre.
   Compte facultatif + sauvegarde automatique (v0.16.0) : connexion commune `src/lib/auth.ts` (compte et compteur), sauvegarde en ligne `cloudBackup.ts` (une fiche `users/{uid}/sauvegarde/derniere` = le même contenu que le fichier, passé par `parseBackup`/`importBackup` à la récupération), envoi si changé `cloudSync.ts`, tâche de fond et connexion `account.ts`, écran `features/backup/AccountSection.tsx`. Toute nouvelle donnée de la sauvegarde fichier part donc aussi en ligne : penser à la page Confidentialité. « Supprimer mon compte » efface la fiche puis le compte (RGPD, Apple). E-mail « Vérifie ton adresse » (v0.16.2, comme Fluxe) : envoyé à la création, encadré « Adresse pas encore vérifiée » (Renvoyer / C'est fait) dans `AccountSection.tsx` ; la sauvegarde ne l'attend pas ; `verified` gardé dans la session (absent = on demande une fois au démarrage).
   Zoom bloqué (v0.16.1, demande de Yoann) : balise viewport (`index.html`), `touch-action: manipulation` (`index.css`) et `src/lib/noZoom.ts` (pincer annulé sur iPhone ; un doigt jamais gêné). Tout bouton doit afficher un retour visible (bug v0.16.0 : « Sauvegarder maintenant » semblait ne rien faire).
   Partage en direct (v0.18.0, lien d'invitation sans e-mail) : calculs dans `src/lib/share/` (`invite.ts` lien `#rejoindre=<id>.<code>`, `codec.ts` article ⇄ fiche Firestore vérifiée, `api.ts` appels directs, `engine.ts` créer/rejoindre/synchroniser, `live.ts` quand synchroniser + état, `messages.ts` textes) ; côté téléphone `src/db/liveShare.ts` (fusion : la version en ligne gagne sauf changement local pas encore envoyé ; ce qui arrive d'en ligne n'est jamais remis dans la file `syncQueue`) ; écrans `src/features/share/`. Identité anonyme Firebase (`signInAnonymously`, clé `listo-partage-session-v1`). Règles `partages/{pid}` + `membres` + `articles` dans `firestore.rules` (entrer = connaître le code ; date `m` du serveur ; seule la créatrice supprime). Essais : `tests/share*.test.ts`, `tests/liveShareDb.test.ts`, attaques H1-H5, et `npm run test:partage` (Alice et Bob contre l'émulateur, dossier `e2e-partage/`). Console Firebase : connexion « Anonyme » allumée + règles publiées, sinon message « pas encore ouvert ».
   `actions.ts` ne fait que tout regrouper. Écrans : un dossier par fonctionnalité dans `src/features/`.
5. **Pas de copier-coller d'interface** : réutiliser `components/ui/` (Button, Sheet, Field, Segmented, ColorPicker…).
6. **Plusieurs écritures liées = une seule transaction** (tout ou rien).
7. **Ne jamais faire confiance à un fichier importé** : tout passe par les fonctions `clean…` de `backup.ts`.
8. **Ne jamais faire confiance à ce qui vient d'internet** (Open Food Facts, TheMealDB) : nom nettoyé et raccourci, délai maximum, pas de réseau = on demande le nom.
9. **Le stockage peut refuser** (iPhone en navigation privée, mémoire pleine) : toujours `try/catch`.

## TDD : le test d'abord (demandé le 2026-11-18)
1. Écrire le test de la prochaine petite étape dans `tests/`, lancer `npx vitest run <fichier>` et le voir **échouer** (rouge).
2. Écrire le code le plus simple qui le fait passer (vert).
3. Nettoyer le code, tests toujours verts. Puis l'étape suivante.
- Un bug = d'abord un test qui le reproduit, puis la correction.
- Pour les écrans : la logique va dans `src/lib/` ou `src/db/` (testable d'abord) ; l'écran se vérifie ensuite avec Playwright.

## Avant chaque envoi
- Ajouter ou mettre à jour un paquet : `npm install <paquet> --legacy-peer-deps --save-exact` (npm 10 plante sinon avec vitest 4, erreur « edgesOut ») ; vérifier ensuite que `npm ci` marche (c'est ce que fait GitHub).
- `npm test` (Vitest), `npm run e2e` (essais Playwright sur iPhone 15, iPhone SE, Pixel 7, dossier `e2e/`), `npm run build` puis `npm run securite` doivent passer. GitHub les relance sur chaque demande de fusion (`verifier.yml`) et avant chaque mise en ligne (`deploy.yml`).
- Nouvelle fonctionnalité = un essai dans `e2e/` en plus des tests. Nouveau changement de la base (version 6…) = un cas de plus dans `tests/migration.test.ts`.
- **Règles Firestore attaquées pour de vrai** : `npm run test:regles` (+ `npm run test:partage` pour le partage en direct) (Java 21 + émulateur `cloud-firestore-emulator-v1.22.0.jar` dans `~/.cache/firebase/emulators/`, voir `tests/regles/lancer.mjs`). Toute modification de `firestore.rules` = de nouvelles attaques dans `tests/regles/attaques-regles.cjs`. GitHub les lance avant chaque publication (tâche « regles »).
- Nouvelle fonctionnalité = nouveaux tests dans `tests/`.
- ⚠️ La fausse base des tests (fake-indexeddb) n'annule PAS une transaction ratée : le « tout ou rien » se vérifie dans le vrai navigateur (Playwright).
- Vérifier sur téléphones simulés (Playwright : iPhone et Pixel), y compris en **cassant volontairement** une donnée pour voir que seule la zone concernée affiche « … n'a pas pu s'afficher ».
- Monter la version dans `package.json` (elle s'affiche en bas de l'accueil).
- Mettre à jour la fiche LISTO, le journal du jour et, pour un choix important, une note dans `04 - Décisions/` du coffre.

## Contrôle de cybersécurité avant chaque fusion (demandé par Yoann le 2026-11-29)
Aucune demande de fusion n'est envoyée ni fusionnée sans ce contrôle (skill `controle-securite` et fiches 35 à 37 du coffre MonCerveau) :
1. **Secrets** : aucun mot de passe, clé privée ou jeton dans le diff.
2. **Dépendances** : `npm audit --json` lu en entier → 0 critique, 0 importante ; nouveau paquet = origine vérifiée, version figée.
3. **Endroits dangereux** (`innerHTML`, `dangerouslySetInnerHTML`, `eval`, `new Function`, `document.write`) : rien de nouveau sans échappement.
4. **Données extérieures nouvelles** (saisie, fichier, lien, réseau, cloud) : validées, clés `__proto__` / `constructor` / `prototype` bloquées, **et un test d'attaque**.
5. **Accès** : règles de la base inchangées ou testées ; ne jamais croire un en-tête, une longueur ou une identité envoyés par le client.
6. **CSP** toujours présente et stricte ; un nouveau service internet doit y être ajouté.
7. **Tests** au vert : `npm test` (dont `tests/securite.test.ts`) + `npm run test:regles` + `npm run build`.
`npm run securite` (`scripts/controle-securite.mjs`, règles testées dans `tests/controleSecurite.test.ts`) fait les points 1, 2, 3 et 6 tout seul ; un faux secret d'essai se marque `// securite:ok …` sur sa ligne. Les points 4 et 5 restent à vérifier à la main.
Écrire le résultat en une ligne dans la demande de fusion (« Contrôle sécurité : OK … »). Problème critique ou important = pas de fusion avant correction.
