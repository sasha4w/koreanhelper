# FSRS à la place de Leitner + nouveau système d'XP

Date : 2026-12-07 · Branche : `claude/fsrs-xp-409ca5`

## Objectif

1. Remplacer les 5 boîtes de Leitner (`src/lib/progress.js`) par l'algorithme
   FSRS via la librairie `ts-fsrs` (côté client, gratuite).
2. Convertir la progression existante (Supabase et localStorage) sans rien
   perdre ni déclencher une avalanche de révisions.
3. Refaire l'XP : XP par révision, bonus de série, niveaux. Lisible sur
   l'Accueil, la page Progrès et l'écran de fin de session.

Hors périmètre : optimiseur FSRS (paramètres personnalisés), oral, dictée,
PWA, textes de lecture.

## Existant

- `progress.js` : état local `{ items, streak, history }`. Chaque item :
  `{ seen, correct, wrong, box (1–5), lastSeen }`. Intervalles par boîte
  `[0, 1, 3, 7, 21]` jours. `nextBox` : +1 si juste (plafond 3 pour les
  exercices « faciles » QCM/appariement), −1 ou −2 si faux.
- `progressRows.js` / `progressSync.js` : conversion et envoi vers Supabase
  via la RPC `sync_progress(p_items, p_stats, p_history)`.
- `dashboard.js` : `tierOf`, `masteryScore`, `forecast`, `xpOf`
  (10/bonne réponse + 25/élément en boîte 5), `levelOf` (niveau n à
  50·n·(n−1) XP), `badges`.
- `mastery.js` : `getWordMasteryTier` à partir de `box`.
- `buildSession.js` / `Quiz.jsx` : `selectionWeight`, `isMasteredNotDue`.
- `ExerciseRunner.jsx` : `recordAnswer(key, ok, { easy })` après chaque
  réponse, `recordSession({ count, score })` en fin de session.
- Tables : `user_progress_items`, `user_progress_retires` (clone `like`),
  `user_stats`, `user_history`.

## 1. Modèle de données

Entrée locale d'un item (nouveau format) :

```js
{
  seen, correct, wrong,          // inchangés (badges, taux d'échec)
  lastSeen,                      // ms, inchangé (fusion, affichage)
  due,                           // ms
  stability, difficulty,         // nombres
  reps, lapses,                  // entiers
  state,                         // 0 New, 1 Learning, 2 Review, 3 Relearning
  learningSteps,                 // entier (ts-fsrs v5)
  lastReview,                    // ms ou null
}
```

`box` n'est plus écrit ni lu par l'app. La colonne SQL reste (retour
arrière possible), rendue nullable.

Colonnes ajoutées à `user_progress_items` **et** `user_progress_retires` :
`due timestamptz`, `stability double precision`, `difficulty double precision`,
`reps integer`, `lapses integer`, `state smallint`, `learning_steps smallint`,
`last_review timestamptz`.

Nouvelles colonnes XP : `user_history.xp integer not null default 0`,
`user_stats.xp_base integer not null default 0`.

## 2. Conversion Leitner → FSRS

Même règle en SQL (migration et `sync_progress` pour les anciens clients) et
en JS (`fromLeitner`, appliquée à la lecture d'un item qui a `box` mais pas
`stability` — progression invité, cache d'un compte non encore synchronisé).

| box | stability (j) | state      | intervalle due |
|-----|---------------|------------|----------------|
| 1   | 0,5           | 1 Learning | 0 j            |
| 2   | 2             | 2 Review   | 1 j            |
| 3   | 5             | 2 Review   | 3 j            |
| 4   | 12            | 2 Review   | 7 j            |
| 5   | 30            | 2 Review   | 21 j           |

- `due = last_seen + intervalle` (calendrier actuel conservé ; `now()` si
  `last_seen` est nul).
- `difficulty = clamp(3 + 6 · wrong / max(seen, 1), 1, 10)`.
- `reps = seen`, `lapses = wrong`, `learning_steps = 0`,
  `last_review = last_seen`.

## 3. Notation et planification

Module `src/lib/fsrs.js` (seul fichier qui importe `ts-fsrs`) :

- Planificateur : `request_retention 0.9`, `maximum_interval 365`,
  `enable_fuzz true`, autres paramètres par défaut.
- `toCard(entry)` / `fromCard(card)` : conversion entrée locale ↔ `Card`.
- `review(entry, rating, now)` → nouvelle entrée.
- `ratingFor(ok, easy)` : faux → `Again` ; juste + exercice de
  reconnaissance (`EASY_KINDS`) → `Hard` ; juste + saisie → `Good`.

`recordAnswer(key, ok, { easy })` :

- met à jour `seen/correct/wrong/lastSeen` ;
- applique `review` avec `ratingFor`, **sauf** si `ok && easy` et
  `stability ≥ 21` : le calendrier ne bouge pas (une reconnaissance ne
  prouve rien sur un élément maîtrisé — équivalent de l'ancien plafond) ;
- renvoie l'entrée **précédente** (pour le bouton « Facile »).

Bouton « C'était facile » (`ExerciseRunner`) : affiché après une réponse
juste, non assistée, d'un exercice de saisie (pas pour `EASY_KINDS`).
Un clic appelle `upgradeToEasy(key, previousEntry)`, qui recalcule la
révision depuis l'entrée précédente avec la note `Easy` (les compteurs ne
bougent pas). Il s'applique à toutes les clés juste de l'exercice. Un seul
clic par exercice.

Réponse avec indice : inchangé, aucune mise à jour.

Lecture :

- `isDue(entry, now)` : pas d'entrée ou `due ≤ now`.
- `selectionWeight` : jamais vu 1 ; dû 1,5 + 2·taux d'échec − 0,1·min(stability/5, 4) ;
  pas dû : poids selon le palier de maîtrise (learning 0,5 / almost 0,15 /
  mastered 0,03).
- `isMasteredNotDue` : palier `mastered` et pas dû.
- `getDueEntries` : tri par taux d'échec puis `due` croissant.
- `forecast` : utilise `due` directement.

## 4. Maîtrise

`tierOf(entry)` (unique, partagé par `dashboard.js` et `mastery.js`) :

- `new` : pas d'entrée ;
- `learning` : `state` 1 ou 3, ou `stability < 3` ;
- `almost` : `stability < 21` ;
- `mastered` : `stability ≥ 21`.

`masteryScore` : moyenne de `min(stability / 21, 1)` (jamais vu = 0), en %.
Les badges « maîtrisé » utilisent `tierOf === "mastered"`.

## 5. XP

Règle affichée telle quelle à l'utilisateur :

- **10 XP** par bonne réponse, **2 XP** par erreur (réponses avec indice :
  0) ;
- **bonus de série** : +10 % par jour de série, plafonné à +50 %
  (multiplicateur `1 + min(streak, 5) · 0,1`, série du jour comptée) ;
- **niveaux** : courbe actuelle conservée, passer du niveau n à n+1 coûte
  100·n XP (niveau 2 à 100 XP, niveau 3 à 300, niveau 4 à 600…).

Calcul :

- `recordAnswer` cumule l'XP brute de la session ; `recordSession` met à jour
  la série d'abord, puis ajoute `round(brute × multiplicateur)` à
  `history[jour].xp`. `recordSession` renvoie `{ xp, base, multiplier }`
  pour l'écran de fin.
- XP totale = `xpBase` + somme des `history[].xp`.
- `xpBase` : XP de l'ancienne formule, figée une fois (SQL dans la migration ;
  JS au premier chargement si `xpBase` est absent). Personne ne perd de
  niveau.
- L'historique local n'est plus coupé à 90 jours (1 ligne par jour, léger).

Fusion (deux appareils / invité + compte) : `history` par jour → on garde
l'entrée au plus grand `count` (règle existante, `xp` suit) ; `xpBase` → max.

## 6. Synchronisation

- `progressRows.js` : signature d'item étendue aux champs FSRS ;
  `rowsToState` lit les nouvelles colonnes (ou convertit depuis `box` si
  `stability` est nul) ; `history` porte `xp` ; `stats` porte `xpBase`.
- `sync_progress` (remplacée, mêmes paramètres) :
  - items : écrit les champs FSRS ; si l'item reçu n'a pas `stability`
    (ancien client en cache), calcule la carte depuis `box` (règle §2) ;
    conflit : remplacé seulement si `last_seen` reçu ≥ `last_seen` en base
    (règle actuelle, `last_seen` change à chaque réponse) ;
  - history : écrit `xp` avec la même règle que `count` ;
  - stats : `xp_base = greatest(t.xp_base, reçu)`.
- `mergeStates` : inchangé pour les items (le plus récent gagne).

## 7. Interface

- **Accueil** (`Home.jsx`) : niveau + barre d'XP vers le niveau suivant,
  « +N XP aujourd'hui », multiplicateur de série affiché (« bonus ×1,3 »),
  nombre de révisions dues (FSRS).
- **Progrès** (`Progres.jsx`) : carte niveau (XP totale, barre, règle d'XP
  en clair), graphique d'XP des 14 derniers jours, prévisions « maintenant /
  demain / cette semaine » à partir de `due`, répartition de maîtrise.
- **Fin de session** (`ExerciseRunner.jsx`) : « +N XP » et, si bonus,
  « dont bonus série ×1,3 ».
- Textes en français (et `en.js` si la clé existe déjà côté i18n).

## 8. Migration SQL

Fichier : `supabase/migrations/20261207000000_fsrs_xp.sql` (écrit, **non
appliqué** ; l'utilisateur la lance dans le SQL Editor). Idempotente
(`add column if not exists`, mise à jour seulement où `stability is null`).

1. Colonnes FSRS sur `user_progress_items` et `user_progress_retires` ;
   `box` rendue nullable.
2. Conversion des lignes existantes (règle §2).
3. Index `(user_id, due)`.
4. `user_history.xp`, `user_stats.xp_base` ; remplissage de `xp_base` avec
   l'ancienne formule (insertion d'une ligne `user_stats` si absente).
5. Nouvelle `sync_progress` + `grant` + `notify pgrst, 'reload schema'`.

## 9. Tests

`scripts/smoke-engine.mjs` (`npm run check:engine`) :

- remplacer les tests `nextBox` par : `ratingFor`, conversion `fromLeitner`
  (box 3 → stability 5, due = lastSeen + 3 j), une révision `Good` qui
  repousse `due`, `Again` sur une carte en Review qui augmente `lapses`, plafond « facile » sur un
  élément maîtrisé, `upgradeToEasy` ;
- XP : multiplicateur de série, `levelOf` inchangé, `xpBase` ancien calcul ;
- fusion et `progressRows` aller-retour avec les champs FSRS.

Fin : `npm run check:engine` et `npm run build` passent.

## Risques

- `npm` cassé sur la machine (`NVM4306`) : installation de `ts-fsrs` et
  build impossibles tant que Node n'est pas réparé.
- Ancienne version de l'app en cache PWA qui envoie encore `box` : gérée
  côté SQL (§6).
- Si l'app est déployée avant la migration, `sync_progress` v1 ignore les
  champs FSRS (lecture `jsonb`) : rien ne casse, mais la carte FSRS n'est
  pas sauvegardée côté serveur. Lancer la migration avant de déployer.
