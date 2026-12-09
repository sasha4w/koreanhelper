# Mode « apprendre le français » — design

Date : 2026-12-09
Statut : validé en brainstorming, à planifier

## Objectif

Permettre d'utiliser KoreanHelper dans l'autre sens : un apprenant coréen
travaille le **vocabulaire français** à partir des paires `hangul` ↔ `fr`
existantes. Le mode coexiste avec le mode coréen sur le **même compte**.

## Décisions

| Sujet | Décision |
|---|---|
| Utilisateur | Même compte que le mode coréen, bascule entre les deux modes |
| Progression par mot | Séparée : clés `vocab_fr:<id>` (les clés `vocab:<id>` restent au mode coréen) |
| XP, série, historique | Partagés entre les deux modes, sans changement de schéma |
| Langue de l'interface | Indépendante du mode (FR / EN / 한국어) |
| Exercices v1 | `ko-to-fr` (QCM), nouvelle saisie `ko-to-fr-write`, `fr-to-ko`, `matching`, `odd-one-out`, nouvelle dictée `listen-fr` |
| Grammaire, verbes, particules, phrases | Masqués en mode `fr` |
| Correction du français | Hybride : parfait / juste / presque / faux (voir § Correction) |
| Genre | Nouvelle colonne `vocabulaire.genre` (`m` / `f` / `null`) |
| Architecture | Objet « profil » central (`lib/learnMode.js`) |

Hors périmètre v1 : grammaire et conjugaison françaises, cursus/niveaux propres
au français, interface coréenne pour `Cours`, `Grammaire`, `Verbes`, `Exo`, `Quiz`.

## 1. Architecture et données

### Profil — `src/lib/learnMode.js` (nouveau)

```js
export const MODES = {
  ko: {
    keyPrefix: "vocab",
    kinds: ALL_KINDS,            // comportement actuel
    tts: "ko-KR",
    nav: [/* toutes les routes actuelles */],
  },
  fr: {
    keyPrefix: "vocab_fr",
    kinds: ["ko-to-fr", "ko-to-fr-write", "fr-to-ko", "matching", "odd-one-out", "listen-fr"],
    tts: "fr-FR",
    nav: ["/", "/vocabulaire", "/entrainement", "/progres", "/compte"],
  },
};

export function vocabKey(id, mode = "ko") { /* "vocab:12" | "vocab_fr:12" */ }
```

- `LearnModeProvider` + `useLearnMode()` sur le modèle de `LangProvider`.
  Stockage `localStorage` clé `kh:learn`, défaut `ko`, valeur inconnue → `ko`.
  Réglage par appareil.
- `vocabKey` fabrique les clés vocabulaire hors générateurs (`check.js`,
  `buildSession.js`, `dashboard.js`, `mastery.js`, `progress.js`, `Home.jsx`,
  `Progres.jsx`, `Quiz.jsx`). *(Révisé au plan)* Les générateurs gardent leurs
  clés `vocab:` ; `buildSession` (et `Quiz`) réétiquettent chaque exercice en
  `vocab_fr:` via `withModeKeys(exo, mode)`, qui pose aussi `exo.mode = "fr"`.
- Les filtres `startsWith("vocab:")` (`dashboard.js`, `Progres.jsx`) passent par
  le préfixe du mode courant.
- `progress.js` (nettoyage des clés de mots disparus, ~l. 404) doit traiter
  `vocab:` **et** `vocab_fr:` : une clé `vocab_fr:` d'un mot existant est conservée,
  celle d'un mot disparu est retirée.

### Base de données

- Migration : `alter table vocabulaire add column genre text check (genre in ('m','f'))`,
  idem sur `vocabulaire_retires` (créée par `like`).
- Migration de données : remplit `genre` pour les lignes `type = '명사'` dont la
  traduction principale est un nom français. **La liste est relue par Sasha
  avant application.** Verbes, adjectifs, expressions : `null`.
- `user_progress_items` inchangée : `vocab_fr:12` respecte déjà
  `item_key ~ '^[a-z_]+:.+$'`.
- `user_stats`, `user_history` inchangées.

### Prononciation

- `speakKorean(text)` devient `speak(text, lang)` (`ko-KR` | `fr-FR`), voix
  choisie par préfixe de langue comme aujourd'hui.
- `SpeakButton` reçoit la langue **du texte lu** : le hangul reste lu en coréen
  même en mode `fr`.

## 2. Correction et exercices

### `gradeFr(given, expected, genre)` — `src/lib/normalize.js`

Retourne `{ verdict, detail }`, `verdict ∈ "perfect" | "ok" | "almost" | "wrong"`.

1. Sépare l'article tapé (`le`, `la`, `un`, `une`, `l'`, `les`) du reste.
2. Compare le reste aux variantes `acceptedVariants(expected)` **avec accents**
   (casse et ponctuation ignorées). Égalité → au moins `ok`.
3. Sinon compare sans accents. Égalité → `almost`, `detail.accents = true`.
   Sinon → `wrong`. `detail` = `{ accents, article, match, typed }` ; l'affichage
   calcule le surlignage avec `diffChars(typed, match)`.
4. Article, si le mot est correct :

| Article tapé | Genre | Verdict |
|---|---|---|
| `le`/`un` sur `m`, `la`/`une` sur `f` | connu | `perfect` |
| article de l'autre genre | connu | `almost` (`detail.article`) |
| aucun, `l'`, `les` | – | `ok` |
| quelconque | `null` / absent | `ok` |

Une faute d'accent **et** un bon article donnent `almost`.
Une faute de frappe hors accents (« ecolle ») reste `wrong`.

### Branchement

- `isCorrect` et `normalizeFr` **ne changent pas** : le mode coréen est inchangé.
- `checkAnswer` utilise `gradeFr` uniquement pour les types propres au mode `fr`
  (`ko-to-fr-write`, `listen-fr`).
- `ratingFor(ok, easy)` devient `ratingFor(ok, easy, verdict)` :
  `perfect → Easy`, `ok → Good`, `almost → Hard`, `wrong → Again`.
  Sans `verdict`, comportement actuel (non-régression).
- Série et XP : `almost` compte comme une bonne réponse.

### Exercices en mode `fr`

- `ko-to-fr` : QCM existant (correction inchangée). *(Révisé au plan : ce type
  était supposé être une saisie.)*
- `ko-to-fr-write` (nouveau) : hangul affiché, saisie du français corrigée par
  `gradeFr`. Exercice principal. Absent du mode coréen.
- `fr-to-ko`, `matching`, `odd-one-out` : compréhension, inchangés, correction
  coréenne actuelle.
- `listen-fr` (nouveau, `src/lib/exercises/listeningFr.js`) : lecture `fr-FR` de
  la traduction principale (avec article si genre connu), saisie corrigée par
  `gradeFr`. Aucune logique hangul. Réutilise `diff.js` pour l'affichage.

### Retour visuel — `ExerciseRunner`

- `almost` : « Presque ! » avec lettres accentuées / article corrigés surlignés.
- `perfect` : badge « Bon genre ✓ ».

## 3. Interface

### Traductions

Constat : 86 clés i18n ; `Compte`, `Cours`, `Entrainement`, `Exo`, `Progres`,
`Quiz` ont leur texte en dur.

- Extraction en clés i18n des écrans visibles en mode `fr` seulement : `Nav`,
  `Layout`, `Home`, `Vocabulaire`, `Entrainement`, `Progres`, `Compte`,
  `ExerciseRunner`, `ExerciseCard`, composants d'exercice.
- Nouveau `src/lib/i18n/ko.js` ; chaque nouvelle clé existe en `fr`, `en`, `ko`.
- Repli de traduction : langue choisie → `en` → `fr` (au lieu de `fr` direct).

### Réglages — page `Compte`

- « Langue apprise » : 한국어 / Français. Changer de mode renvoie à `/`.
- « Langue de l'interface » : FR / EN / 한국어 (premier sélecteur visible pour
  `LangProvider`).

### Navigation

- `Nav` affiche `MODES[mode].nav`.
- Route hors profil (ex. `/cours` en mode `fr`) → redirection `/`.

### Pages en mode `fr`

- **Vocabulaire** : français en grand avec article si genre connu (« la mère »),
  hangul en sous-titre, 🔊 lit le français, maîtrise sur `vocab_fr:`.
- **Entraînement** : seuls les types du profil ; niveaux, thèmes, chapitres
  inchangés.
- **Accueil, Progrès** : stats par mot sur `vocab_fr:` ; XP et série communes.

## 4. Cas limites, tests, livraison

### Cas limites

- Cache PWA sans `genre` : `undefined` traité comme `null` → `ok`, pas de bonus.
- Pas de voix `fr` sur l'appareil : `listen-fr` réutilise le repli de
  `ListenPlayer` (message d'installation, texte affiché, réponse non comptée).
  *(Révisé au plan : pas de retrait de la session.)*
- Mode inconnu en `localStorage` : `ko`.
- Clés `vocab:` existantes : sens inchangé, progression coréenne intacte.

### Tests

- `scripts/smoke-grade-fr.mjs` + `npm run check:grade-fr` : table complète des
  verdicts (accents, bon/mauvais article, `l'`, `les`, genre `null`, variantes
  `/`, parenthèses).
- `check:engine` étendu : en mode `ko`, sessions et clés identiques à l'existant ;
  en mode `fr`, seuls les types autorisés et des clés `vocab_fr:`.
- Vérification navigateur : bascule de mode, session `fr` (presque, bonus genre),
  retour `ko` avec progression intacte.

### Ordre de livraison

Un lot à la fois, testé avant le suivant :

1. Profil `learnMode` + `vocabKey`, réglage « Langue apprise » dans `Compte`,
   nav filtrée et redirection des routes coréennes *(avancés au lot 1 par le plan :
   sans eux le mode `fr` n'est pas testable)*. Aucun changement visible en `ko`.
2. `gradeFr` + `ratingFor` à verdict + `ko-to-fr-write` + retour « Presque ».
3. Migration `genre` (liste relue avant application) + affichage `Vocabulaire`
   en français.
4. `speak(text, lang)` + `listen-fr`.
5. Interface coréenne : extraction i18n, `ko.js` (plan séparé).

Plan des lots 1 à 4 : `docs/superpowers/plans/2026-12-09-mode-apprendre-francais.md`.
