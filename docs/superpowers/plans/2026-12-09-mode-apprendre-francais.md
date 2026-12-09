# Mode « apprendre le français » — plan d'implémentation (lots 1 à 4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** permettre à un coréanophone d'apprendre le vocabulaire français dans KoreanHelper, sur le même compte, avec une progression par mot séparée et une correction « douce mais exigeante » (accents, genre).

**Architecture:** un profil central pur `src/lib/learnMode.js` (mode `ko` | `fr`) décrit les clés de progression, les types d'exercices et la navigation de chaque mode. Les générateurs continuent de produire des clés `vocab:` ; `buildSession` les réécrit en `vocab_fr:` en mode `fr` (`withModeKeys`). Un `LearnModeProvider` React expose le mode aux pages. La correction française passe par `gradeFr` (verdict `perfect | ok | almost | wrong`), transmis jusqu'à FSRS via `ratingFor`.

**Tech Stack:** React 19, Vite, react-router-dom 7, Supabase, ts-fsrs, Web Speech API. Tests : scripts Node bundlés par esbuild (`npm run check:*`).

**Spec:** `docs/superpowers/specs/2026-12-09-mode-apprendre-francais-design.md`

## Global Constraints

- Le mode `ko` ne change pas : mêmes sessions, mêmes clés `vocab:`, mêmes notes FSRS. `npm run check:engine` doit rester vert à chaque tâche.
- Clés de progression mode `fr` : `vocab_fr:<id>`. Aucune migration de `user_progress_items` (contrainte `^[a-z_]+:.+$` déjà respectée).
- XP, série et historique sont communs aux deux modes.
- Stockage du mode : `localStorage` clé `kh:learn`, défaut `ko`, valeur inconnue → `ko`, réglage par appareil.
- Verdicts : `perfect` → `Rating.Easy`, `ok` → `Rating.Good`, `almost` → `Rating.Hard`, `wrong` → `Rating.Again`. `almost` compte comme bonne réponse (série, XP, score).
- `isCorrect` et `normalizeFr` ne changent pas.
- Types en mode `fr` : `ko-to-fr`, `ko-to-fr-write`, `fr-to-ko`, `matching`, `odd-one-out`, `listen-fr`. Les types `ko-to-fr-write` et `listen-fr` n'existent qu'en mode `fr`.
- Routes en mode `fr` : `/`, `/vocabulaire`, `/entrainement`, `/quiz`, `/progres`, `/compte`. `/cours`, `/grammaire`, `/verbes`, `/exo` redirigent vers `/`.
- Colonne `vocabulaire.genre` : `'m'`, `'f'` ou `null`. Absente (cache PWA ancien) = `null`.
- La migration de données `genre` est relue par Sasha **avant** application. Ne jamais l'appliquer sans son accord explicite.
- Textes d'interface en français pour l'instant (l'interface coréenne est le lot 5, plan séparé).
- Commits en français, style du dépôt : `feat(fr-mode): …`, `test(fr-mode): …`.
- Une tâche à la fois ; ne pas lancer de tâches en parallèle.

---

## Carte des fichiers

| Fichier | Rôle | Lot |
|---|---|---|
| `src/lib/learnMode.js` (nouveau) | Profils de mode, fabrique de clés, filtres | 1 |
| `src/lib/LearnModeProvider.jsx` (nouveau) | Contexte React `useLearnMode()` | 1 |
| `src/lib/exercises/buildSession.js` | Paramètre `mode`, `kindsForMode`, réécriture des clés | 1 |
| `src/lib/exercises/check.js` | Clés d'appariement par mode ; puis correction `gradeFr` | 1, 2 |
| `src/lib/progress.js` | `withoutOrphans` sur les deux préfixes ; `verdict` | 1, 2 |
| `src/lib/mastery.js`, `src/lib/dashboard.js` | Paramètre `mode` | 1 |
| `src/main.jsx`, `src/App.jsx`, `src/components/Nav.jsx`, `src/pages/Compte.jsx` | Provider, garde de routes, onglets, réglage | 1 |
| `src/pages/Home.jsx`, `Progres.jsx`, `Entrainement.jsx`, `Quiz.jsx`, `src/components/VocabCard.jsx` | Lecture du mode | 1, 3 |
| `src/lib/normalize.js` | `gradeFr`, `withArticle` | 2 |
| `scripts/smoke-grade-fr.mjs` (nouveau) | Table des verdicts | 2 |
| `src/lib/fsrs.js` | `ratingFor(ok, easy, verdict)` | 2 |
| `src/lib/exercises/generators.js` | Générateur `ko-to-fr-write` | 2 |
| `src/components/ExerciseRunner.jsx` + `.css` | Retour « Presque » / « Bon genre ✓ » | 2 |
| `src/lib/constants.js` | Libellés et icônes des nouveaux types | 2, 4 |
| `supabase/migrations/20261209000000_vocabulaire_genre.sql` (nouveau) | Colonne + données `genre` | 3 |
| `docs/genre-a-relire.md` (nouveau) | Liste à relire par Sasha | 3 |
| `src/lib/speech.js`, `SpeakButton.jsx`, `ListenPlayer.jsx`, `ExerciseCard.jsx` | `speak(text, lang)` | 4 |
| `src/lib/exercises/listeningFr.js` (nouveau) | Générateur `listen-fr` | 4 |

---

# Lot 1 — Profil de mode et clés séparées

### Task 1: Profil `learnMode.js`

**Files:**
- Create: `src/lib/learnMode.js`
- Test: `scripts/smoke-engine.mjs` (ajout en fin de fichier, avant le `console.log` final)

**Interfaces:**
- Consumes: rien.
- Produces:
  - `MODES: { ko: { keyPrefix: "vocab", kinds: null, tts: "ko-KR", nav: null }, fr: { keyPrefix: "vocab_fr", kinds: string[], tts: "fr-FR", nav: string[] } }` (`null` = « tout »)
  - `FR_ONLY_KINDS: string[]` = `["ko-to-fr-write", "listen-fr"]`
  - `normalizeMode(value): "ko" | "fr"`
  - `vocabKey(id, mode = "ko"): string`
  - `vocabPrefix(mode = "ko"): "vocab:" | "vocab_fr:"`
  - `isVocabKey(key): boolean` (vrai pour `vocab:` et `vocab_fr:`)
  - `toModeKey(key, mode): string` (`vocab:12` → `vocab_fr:12` en mode `fr`, sinon inchangé)
  - `withModeKeys(exo, mode): exo | null` (réécrit `sourceKey`/`sourceKeys`, ajoute `mode: "fr"`)
  - `itemsForMode(items, mode): object` (mode `fr` : seulement `vocab_fr:` ; mode `ko` : tout sauf `vocab_fr:`)

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `scripts/smoke-engine.mjs`, ajouter l'import en tête :

```js
import {
  FR_ONLY_KINDS,
  MODES,
  isVocabKey,
  itemsForMode,
  normalizeMode,
  toModeKey,
  vocabKey,
  vocabPrefix,
  withModeKeys,
} from "../src/lib/learnMode.js";
```

Puis, juste avant le bloc final `console.log(failures === 0 ? …)` :

```js
/* ───────────── Mode apprendre le français : profil ───────────── */
check("mode : valeur inconnue → ko", normalizeMode("xx") === "ko");
check("mode : null → ko", normalizeMode(null) === "ko");
check("mode : fr reconnu", normalizeMode("fr") === "fr");
check("vocabKey ko", vocabKey(12) === "vocab:12");
check("vocabKey fr", vocabKey(12, "fr") === "vocab_fr:12");
check("vocabPrefix fr", vocabPrefix("fr") === "vocab_fr:");
check("isVocabKey vocab_fr", isVocabKey("vocab_fr:3") && isVocabKey("vocab:3"));
check("isVocabKey leçon", !isVocabKey("grammaire:3"));
check("toModeKey fr", toModeKey("vocab:7", "fr") === "vocab_fr:7");
check("toModeKey leçon intacte", toModeKey("grammaire:7", "fr") === "grammaire:7");
check("toModeKey ko intact", toModeKey("vocab:7", "ko") === "vocab:7");
check(
  "withModeKeys réécrit sourceKey et sourceKeys",
  (() => {
    const exo = withModeKeys(
      { id: "x", sourceKey: "vocab:1", sourceKeys: ["vocab:1", "vocab:2"] },
      "fr",
    );
    return (
      exo.mode === "fr" &&
      exo.sourceKey === "vocab_fr:1" &&
      exo.sourceKeys.join() === "vocab_fr:1,vocab_fr:2"
    );
  })(),
);
check("withModeKeys ko : même objet", (() => {
  const exo = { sourceKey: "vocab:1" };
  return withModeKeys(exo, "ko") === exo;
})());
check("withModeKeys null", withModeKeys(null, "fr") === null);
check(
  "itemsForMode sépare les deux progressions",
  (() => {
    const items = { "vocab:1": {}, "vocab_fr:1": {}, "grammaire:2": {} };
    const fr = Object.keys(itemsForMode(items, "fr")).join();
    const ko = Object.keys(itemsForMode(items, "ko")).join();
    return fr === "vocab_fr:1" && ko === "vocab:1,grammaire:2";
  })(),
);
check(
  "profil fr : types exclusifs inclus",
  FR_ONLY_KINDS.every((k) => MODES.fr.kinds.includes(k)),
);
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm run check:engine`
Expected: échec du bundle esbuild : `Could not resolve "../src/lib/learnMode.js"`.

- [ ] **Step 3: Écrire `src/lib/learnMode.js`**

```js
/**
 * Langue apprise : coréen (mode historique) ou français (apprenant coréanophone).
 * Module pur : aucune dépendance, utilisable dans les scripts Node.
 */

/** Types d'exercices propres au mode français (corrigés par gradeFr). */
export const FR_ONLY_KINDS = ["ko-to-fr-write", "listen-fr"];

export const MODES = {
  ko: {
    keyPrefix: "vocab",
    kinds: null, // null : tous les types coréens (ALL_KINDS)
    tts: "ko-KR",
    nav: null, // null : toutes les routes
  },
  fr: {
    keyPrefix: "vocab_fr",
    kinds: [
      "ko-to-fr",
      "ko-to-fr-write",
      "fr-to-ko",
      "matching",
      "odd-one-out",
      "listen-fr",
    ],
    tts: "fr-FR",
    nav: ["/", "/vocabulaire", "/entrainement", "/quiz", "/progres", "/compte"],
  },
};

/** Valeur stockée → mode connu ; tout le reste retombe sur le coréen. */
export function normalizeMode(value) {
  return value === "fr" ? "fr" : "ko";
}

/** Préfixe des clés de progression vocabulaire du mode ("vocab:" | "vocab_fr:"). */
export function vocabPrefix(mode = "ko") {
  return `${MODES[normalizeMode(mode)].keyPrefix}:`;
}

/** Seule fabrique de clés vocabulaire : "vocab:12" ou "vocab_fr:12". */
export function vocabKey(id, mode = "ko") {
  return `${vocabPrefix(mode)}${id}`;
}

/** Clé de mot, quel que soit le mode. */
export function isVocabKey(key) {
  return /^vocab(_fr)?:/.test(String(key));
}

/** "vocab:12" → "vocab_fr:12" en mode fr ; toute autre clé est inchangée. */
export function toModeKey(key, mode) {
  if (normalizeMode(mode) !== "fr") return key;
  if (typeof key !== "string" || !key.startsWith("vocab:")) return key;
  return `vocab_fr:${key.slice("vocab:".length)}`;
}

/**
 * Les générateurs produisent des clés coréennes ; en mode fr, l'exercice
 * est réétiqueté pour que la progression aille sur les clés vocab_fr:.
 */
export function withModeKeys(exo, mode) {
  if (!exo || normalizeMode(mode) === "ko") return exo;
  return {
    ...exo,
    mode: "fr",
    sourceKey: toModeKey(exo.sourceKey, mode),
    ...(exo.sourceKeys && {
      sourceKeys: exo.sourceKeys.map((k) => toModeKey(k, mode)),
    }),
  };
}

/**
 * Éléments de progression visibles dans un mode : le français ne voit que
 * ses mots, le coréen voit tout le reste (mots coréens, grammaire, verbes…).
 */
export function itemsForMode(items, mode) {
  const fr = normalizeMode(mode) === "fr";
  return Object.fromEntries(
    Object.entries(items || {}).filter(([key]) =>
      fr ? key.startsWith("vocab_fr:") : !key.startsWith("vocab_fr:"),
    ),
  );
}
```

- [ ] **Step 4: Lancer les tests, vérifier le succès**

Run: `npm run check:engine`
Expected: `✅ Toutes les vérifications passent.`

- [ ] **Step 5: Commit**

```bash
git add src/lib/learnMode.js scripts/smoke-engine.mjs
git commit -m "feat(fr-mode): profil de mode et fabrique de clés vocab_fr"
```

---

### Task 2: Moteur d'exercices et bibliothèques par mode

**Files:**
- Modify: `src/lib/exercises/buildSession.js` (l. 1-6 imports/`ALL_KINDS`, l. 52-92 signature et `ctx`, l. 136-160 boucle, l. 177 `sourceKeyOf`)
- Modify: `src/lib/exercises/check.js:45-51` (appariement)
- Modify: `src/lib/progress.js:~402` (`withoutOrphans`)
- Modify: `src/lib/mastery.js:16-18`
- Modify: `src/lib/dashboard.js:66-71` (`byTheme`), `:174-176` (`badges`)
- Test: `scripts/smoke-engine.mjs`

**Interfaces:**
- Consumes: `FR_ONLY_KINDS`, `MODES`, `normalizeMode`, `toModeKey`, `vocabKey`, `vocabPrefix`, `isVocabKey`, `withModeKeys` (Task 1).
- Produces:
  - `ALL_KINDS` : inchangé pour le coréen (exclut `FR_ONLY_KINDS`).
  - `kindsForMode(mode): string[]` exporté par `buildSession.js`.
  - `buildSession({ mode = "ko", … })` : en mode `fr`, types limités à `MODES.fr.kinds`, aucune leçon, clés `vocab_fr:`, chaque exo porte `mode: "fr"`.
  - `progressUpdates` : clé d'appariement `vocabKey(pair.id, exo.mode)`.
  - `withoutOrphans(items, vocab)` : traite `vocab:` et `vocab_fr:`.
  - `getWordMasteryTier(wordId, state = getState(), mode = "ko")`.
  - `byTheme(vocab, items, mode = "ko")`, `badges(state, { vocabTotal = 0, mode = "ko" })`.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `scripts/smoke-engine.mjs`, ajouter `kindsForMode` à l'import existant de `buildSession.js` :

```js
import { buildSession, ALL_KINDS, kindsForMode } from "../src/lib/exercises/buildSession.js";
```

`withoutOrphans`, `progressUpdates` et `checkAnswer` sont déjà importés. Ajouter `badges` et `byTheme` à l'import existant de `../src/lib/dashboard.js` (l. 52-58) :

```js
import {
  activityGrid,
  badges,
  byTheme,
  intensity,
  lastDays,
  levelOf,
  xpOf,
} from "../src/lib/dashboard.js";
```

Le jeu de données `vocab` (l. 88, 36 mots sur 3 thèmes) sert aux sessions. Puis, après les tests de la Task 1 :

```js
/* ───────────── Mode apprendre le français : moteur ───────────── */
check("ALL_KINDS sans types fr", ALL_KINDS.every((k) => !FR_ONLY_KINDS.includes(k)));
check("kindsForMode ko = ALL_KINDS", kindsForMode("ko") === ALL_KINDS);
check("kindsForMode fr", kindsForMode("fr") === MODES.fr.kinds);

const koSession = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
});
const koSessionExplicit = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
  mode: "ko",
});
check(
  "mode ko : session identique avec ou sans paramètre",
  JSON.stringify(koSession) === JSON.stringify(koSessionExplicit),
);
check(
  "mode ko : aucune clé vocab_fr",
  koSession.every((e) => !String(e.sourceKey || "").startsWith("vocab_fr:")),
);

const frSession = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
  mode: "fr",
  kinds: ALL_KINDS, // même si on demande tout, le mode fr filtre
});
check("mode fr : session non vide", frSession.length > 0);
check(
  "mode fr : seulement les types du profil",
  frSession.every((e) => MODES.fr.kinds.includes(e.kind)),
);
check(
  "mode fr : clés vocab_fr uniquement",
  frSession.every((e) =>
    [e.sourceKey, ...(e.sourceKeys || [])]
      .filter(Boolean)
      .every((k) => k.startsWith("vocab_fr:")),
  ),
);
check("mode fr : exos marqués", frSession.every((e) => e.mode === "fr"));
const frMatching = frSession.find((e) => e.kind === "matching");
check(
  "mode fr : appariement noté en vocab_fr",
  !frMatching ||
    progressUpdates(frMatching, true, { results: {} }).every((u) =>
      u.key.startsWith("vocab_fr:"),
    ),
);
check(
  "withoutOrphans : vocab_fr d'un mot disparu retiré, existant gardé",
  (() => {
    const kept = withoutOrphans(
      { "vocab_fr:1": {}, "vocab_fr:999999": {}, "grammaire:1": {} },
      [{ id: 1 }],
    );
    return Object.keys(kept).join() === "vocab_fr:1,grammaire:1";
  })(),
);
check(
  "byTheme mode fr compte les clés vocab_fr",
  byTheme([{ id: 1, theme: "t" }], { "vocab_fr:1": { stability: 1 } }, "fr")[0]
    .seen === 1,
);
check(
  "badges mode fr : mots explorés sur vocab_fr",
  (() => {
    const b = badges(
      { items: { "vocab_fr:1": { seen: 1 } } },
      { vocabTotal: 1, mode: "fr" },
    );
    const ko = badges(
      { items: { "vocab_fr:1": { seen: 1 } } },
      { vocabTotal: 1, mode: "ko" },
    );
    return JSON.stringify(b) !== JSON.stringify(ko);
  })(),
);
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm run check:engine`
Expected: erreur esbuild `No matching export in "src/lib/exercises/buildSession.js" for import "kindsForMode"`.

- [ ] **Step 3: Modifier `buildSession.js`**

Imports et `ALL_KINDS` (l. 1-6) :

```js
import { makeRng } from "./rng";
import { GENERATORS_BY_KIND, VOCAB_KINDS, LESSON_KINDS } from "./generators";
import { fromDbRows } from "./fromDb";
import { getState, isMasteredNotDue, selectionWeight } from "../progress";
import {
  FR_ONLY_KINDS,
  MODES,
  normalizeMode,
  toModeKey,
  vocabKey,
  withModeKeys,
} from "../learnMode";

/** Types du mode coréen : tous les générateurs sauf ceux propres au français. */
export const ALL_KINDS = [...VOCAB_KINDS, ...LESSON_KINDS].filter(
  (k) => !FR_ONLY_KINDS.includes(k),
);

/** Types proposés dans un mode. */
export function kindsForMode(mode = "ko") {
  return MODES[normalizeMode(mode)].kinds ?? ALL_KINDS;
}
```

Signature (l. 52) : ajouter `mode` **en premier** (les valeurs par défaut se lisent de gauche à droite) et normaliser :

```js
export function buildSession({
  mode: rawMode = "ko",
  vocab = [],
  grammaire = [],
  verbes = [],
  dbExercices = [],
  filters = {},
  kinds,
  count = 15,
  useProgress = true,
  seed,
} = {}) {
  const mode = normalizeMode(rawMode);
  const rng = makeRng(seed ?? Math.floor(Math.random() * 2 ** 31));
  // Le mode fr ne garde que ses types, même si l'appelant en demande d'autres.
  const requested = kinds ?? kindsForMode(mode);
  const enabled = new Set(
    mode === "fr"
      ? requested.filter((k) => MODES.fr.kinds.includes(k))
      : requested,
  );
  const keyOf = (c) => sourceKeyOf(c, mode);
```

Dans le même corps : le mode `fr` n'utilise aucune leçon. Remplacer la ligne `const lessonPool = allLessons.filter((l) => matchesLesson(l, filters));` par :

```js
  const lessonPool =
    mode === "fr" ? [] : allLessons.filter((l) => matchesLesson(l, filters));
```

Dans `ctx`, la pondération lit la progression du mode :

```js
    weightOf: useProgress
      ? (key) => selectionWeight(toModeKey(key, mode), Date.now(), progressState)
      : () => 1,
```

Remplacer chaque usage de `sourceKeyOf` dans le corps de `buildSession` par `keyOf` (trois endroits : `filters.keys.has(sourceKeyOf(c))`, `orderByNeed(candidates, sourceKeyOf, rng)`, `isMasteredNotDue(sourceKeyOf(c), now, state)`).

Dans la boucle de génération, réétiqueter l'exercice :

```js
      const exo = withModeKeys(safeGenerate(generator, item, pool, rng, ctx), mode);
```

Et `sourceKeyOf` (l. ~177) :

```js
function sourceKeyOf({ item, source }, mode = "ko") {
  return source === "vocab"
    ? vocabKey(item.id, mode)
    : `${item.__table}:${item.id}`;
}
```

- [ ] **Step 4: Modifier `check.js` (appariement)**

Ajouter l'import en tête :

```js
import { vocabKey } from "../learnMode";
```

Dans `progressUpdates`, branche `matching` :

```js
    return exo.pairs.map((pair) => ({
      key: vocabKey(pair.id, exo.mode),
      ok: Boolean(results[pair.id]),
      easy,
    }));
```

- [ ] **Step 5: Modifier `progress.js` (`withoutOrphans`)**

Ajouter l'import en tête :

```js
import { isVocabKey, vocabKey } from "./learnMode";
```

Remplacer le corps de `withoutOrphans` (garder le commentaire au-dessus, et ajouter « Traite les mots des deux modes (vocab: et vocab_fr:). ») :

```js
export function withoutOrphans(items, vocab) {
  if (!vocab?.length) return items;
  const known = new Set(
    vocab.flatMap((w) => [vocabKey(w.id, "ko"), vocabKey(w.id, "fr")]),
  );
  return Object.fromEntries(
    Object.entries(items).filter(([key]) => !isVocabKey(key) || known.has(key)),
  );
}
```

- [ ] **Step 6: Modifier `mastery.js`**

```js
import { getState } from "./progress";
import { tierOf } from "./fsrs";
import { vocabKey } from "./learnMode";
```

Ajouter au JSDoc : `@param {"ko"|"fr"} [mode] - langue apprise (clé vocab: ou vocab_fr:)`, puis :

```js
export function getWordMasteryTier(wordId, state = getState(), mode = "ko") {
  return tierOf(state.items[vocabKey(wordId, mode)]);
}
```

- [ ] **Step 7: Modifier `dashboard.js`**

```js
import { vocabKey, vocabPrefix } from "./learnMode";
```

`byTheme` :

```js
export function byTheme(vocab, items, mode = "ko") {
  const groups = new Map();
  for (const w of vocab || []) {
    const theme = w.theme || "autre";
    if (!groups.has(theme)) groups.set(theme, []);
    groups.get(theme).push(vocabKey(w.id, mode));
  }
```

`badges` :

```js
export function badges(state, { vocabTotal = 0, mode = "ko" } = {}) {
  const items = Object.entries(state.items || {});
  const vocab = items.filter(([k]) => k.startsWith(vocabPrefix(mode)));
```

- [ ] **Step 8: Lancer les tests, vérifier le succès**

Run: `npm run check:engine`
Expected: `✅ Toutes les vérifications passent.` (les anciennes vérifications aussi : non-régression du mode `ko`).

Run: `npm run check:conjugate` puis `npm run check:hangul`
Expected: les deux passent.

- [ ] **Step 9: Commit**

```bash
git add src/lib/exercises/buildSession.js src/lib/exercises/check.js src/lib/progress.js src/lib/mastery.js src/lib/dashboard.js scripts/smoke-engine.mjs
git commit -m "feat(fr-mode): sessions et statistiques par langue apprise"
```

---

### Task 3: Provider, réglage « Langue apprise », navigation filtrée

**Files:**
- Create: `src/lib/LearnModeProvider.jsx`
- Modify: `src/main.jsx`
- Modify: `src/App.jsx:24-45`
- Modify: `src/components/Nav.jsx:1-45`
- Modify: `src/pages/Compte.jsx:1-36` et `Compte.css`

**Interfaces:**
- Consumes: `normalizeMode`, `MODES` (Task 1).
- Produces: `LearnModeProvider`, `useLearnMode(): { mode: "ko"|"fr", setMode(next) }`.

- [ ] **Step 1: Créer `src/lib/LearnModeProvider.jsx`**

```jsx
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { normalizeMode } from "./learnMode";

/** Langue apprise, mémorisée par appareil. */
const STORAGE_KEY = "kh:learn";

const LearnModeContext = createContext({ mode: "ko", setMode: () => {} });

function readMode() {
  try {
    return normalizeMode(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "ko";
  }
}

export function LearnModeProvider({ children }) {
  const [mode, setModeState] = useState(readMode);

  const setMode = useCallback((next) => {
    const value = normalizeMode(next);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // stockage indisponible : le choix ne survivra pas au rechargement
    }
    setModeState(value);
  }, []);

  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return (
    <LearnModeContext.Provider value={value}>{children}</LearnModeContext.Provider>
  );
}

export function useLearnMode() {
  return useContext(LearnModeContext);
}
```

- [ ] **Step 2: Monter le provider dans `src/main.jsx`**

Ajouter l'import `import { LearnModeProvider } from "./lib/LearnModeProvider";` et envelopper `<App />` :

```jsx
<React.StrictMode>
  <BrowserRouter>
    <AuthProvider>
      <LearnModeProvider>
        <App />
      </LearnModeProvider>
    </AuthProvider>
  </BrowserRouter>
</React.StrictMode>
```

(conserver tout autre élément déjà présent dans `main.jsx`, par exemple l'enregistrement PWA).

- [ ] **Step 3: Garder les routes coréennes dans `src/App.jsx`**

Ajouter l'import `import { useLearnMode } from "./lib/LearnModeProvider";` et, sous `NotFound` :

```jsx
/** Pages de cours coréens : hors du mode français, retour à l'accueil. */
function KoOnly({ children }) {
  const { mode } = useLearnMode();
  return mode === "fr" ? <Navigate to="/" replace /> : children;
}
```

Envelopper les éléments des routes `/cours`, `/grammaire`, `/verbes` et `/exo` :

```jsx
        <Route path="/cours" element={<KoOnly><Cours /></KoOnly>} />
        <Route
          path="/grammaire"
          element={<KoOnly><Navigate to="/cours?type=grammaire" replace /></KoOnly>}
        />
        <Route
          path="/verbes"
          element={<KoOnly><Navigate to="/cours?type=verbes" replace /></KoOnly>}
        />
        …
        <Route path="/exo" element={<KoOnly><Exo /></KoOnly>} />
```

- [ ] **Step 4: Filtrer les onglets dans `src/components/Nav.jsx`**

Imports :

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
import { MODES } from "../lib/learnMode";
```

Dans `Nav()` :

```jsx
export default function Nav() {
  const { pathname } = useLocation();
  const { mode } = useLearnMode();
  const allowed = MODES[mode].nav;
  const tabs = allowed ? TABS.filter((tab) => allowed.includes(tab.to)) : TABS;
```

et remplacer `TABS.map(` par `tabs.map(` dans le rendu.

- [ ] **Step 5: Réglage dans `src/pages/Compte.jsx`**

Imports :

```jsx
import { Link, useNavigate } from "react-router-dom";
import { useLearnMode } from "../lib/LearnModeProvider";
```

(fusionner avec l'import `Link` existant). Ajouter le composant, sous `PasswordInput` :

```jsx
/** Langue apprise sur cet appareil : coréen ou français. */
function LearnModeSwitch() {
  const { mode, setMode } = useLearnMode();
  const navigate = useNavigate();
  const choose = (next) => {
    if (next === mode) return;
    setMode(next);
    navigate("/");
  };
  return (
    <fieldset className="account-learn">
      <legend>Langue apprise · 배우는 언어</legend>
      <div className="account-learn-options">
        <button
          type="button"
          className={`btn ${mode === "ko" ? "primary" : "secondary"}`}
          aria-pressed={mode === "ko"}
          onClick={() => choose("ko")}
        >
          한국어 (coréen)
        </button>
        <button
          type="button"
          className={`btn ${mode === "fr" ? "primary" : "secondary"}`}
          aria-pressed={mode === "fr"}
          onClick={() => choose("fr")}
        >
          Français (프랑스어)
        </button>
      </div>
    </fieldset>
  );
}
```

Rendre le réglage connecté ou non. `Compte()` devient :

```jsx
export default function Compte() {
  const { user, loading, recovering } = useAuth();
  if (loading) return <div className="loader">Chargement…</div>;
  if (user && recovering) return <NewPasswordForm />;
  return (
    <>
      {user ? <Account user={user} /> : <AuthForm />}
      <LearnModeSwitch />
    </>
  );
}
```

Dans `Compte.css`, ajouter à la fin :

```css
.account-learn {
  margin-top: var(--sp-4);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: var(--sp-3);
}

.account-learn legend {
  padding: 0 var(--sp-1);
  font-weight: 600;
}

.account-learn-options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}
```

Si une variable (`--border`, `--radius`, `--sp-*`) n'existe pas dans `src/index.css`, reprendre celles utilisées par `.account-sync` dans `Compte.css`.

- [ ] **Step 6: Vérifier la compilation**

Run: `npm run build`
Expected: build réussi, sans erreur.

- [ ] **Step 7: Vérifier dans le navigateur**

Démarrer le serveur de dev (`preview_start`, configuration de `.claude/launch.json`). Vérifier :
1. `/compte` affiche « Langue apprise », `한국어` actif.
2. Clic sur « Français » → retour à `/`, la barre n'a plus l'onglet « Cours ».
3. Aller sur `/cours` → redirection vers `/`.
4. Recharger : le mode `fr` persiste (`localStorage["kh:learn"] === "fr"`).
5. Revenir à « 한국어 » : onglet « Cours » de retour.
6. Console sans erreur.

- [ ] **Step 8: Commit**

```bash
git add src/lib/LearnModeProvider.jsx src/main.jsx src/App.jsx src/components/Nav.jsx src/pages/Compte.jsx src/pages/Compte.css
git commit -m "feat(fr-mode): réglage langue apprise et navigation filtrée"
```

---

### Task 4: Pages branchées sur le mode

**Files:**
- Modify: `src/pages/Home.jsx:55-100`
- Modify: `src/pages/Progres.jsx:86-117`, `:489`
- Modify: `src/pages/Entrainement.jsx:24-160`, `:266`
- Modify: `src/pages/Quiz.jsx:40-60`
- Modify: `src/components/VocabCard.jsx:13-22`

**Interfaces:**
- Consumes: `useLearnMode` (Task 3) ; `vocabKey`, `vocabPrefix`, `isVocabKey`, `itemsForMode`, `withModeKeys` (Task 1) ; `kindsForMode`, `buildSession({ mode })`, `byTheme(…, mode)`, `badges(…, { mode })`, `getWordMasteryTier(…, mode)` (Task 2).
- Produces: pages cohérentes avec le mode ; aucun changement visible en mode `ko`.

- [ ] **Step 1: `Home.jsx`**

Imports :

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
import { itemsForMode, vocabKey } from "../lib/learnMode";
```

En tête du composant : `const { mode } = useLearnMode();`.

Session du jour : ajouter `mode,` dans l'objet passé à `buildSession` et `mode` dans les dépendances du `useMemo` (`[loading, data, mode]`).

`lookup` : la clé et le libellé dépendent du mode :

```jsx
    for (const w of data.vocabulaire || [])
      map.set(
        vocabKey(w.id, mode),
        mode === "fr"
          ? { label: w.fr, sub: w.hangul }
          : { label: w.hangul, sub: lang === "en" && w.en ? w.en : w.fr, ko: true },
      );
```

et ajouter `mode` à ses dépendances (`[data, lang, mode]`).

Éléments dus :

```jsx
  const dueEntries = useMemo(
    () =>
      getDueEntries(
        Date.now(),
        itemsForMode(withoutOrphans(getState().items, data.vocabulaire), mode),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stats, data.vocabulaire, mode],
  );
```

- [ ] **Step 2: `Progres.jsx`**

Imports :

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
import { isVocabKey, itemsForMode, vocabKey, vocabPrefix } from "../lib/learnMode";
```

En tête du composant principal : `const { mode } = useLearnMode();`.

- `lessons` : en mode `fr`, aucune leçon. Envelopper le tableau construit par le `useMemo` existant : `mode === "fr" ? [] : [ …contenu actuel… ]`, et ajouter `mode` aux dépendances.
- `vocabKeys` : `(vocab || []).map((w) => vocabKey(w.id, mode))`, dépendances `[vocab, mode]`.
- `lookup` : `map.set(vocabKey(w.id, mode), mode === "fr" ? { label: w.fr, sub: w.hangul } : { label: w.hangul, sub: w.fr })`, dépendances `[vocab, lessons, mode]`.
- `liveItems` : `itemsForMode(withoutOrphans(items, vocab), mode)`.
- `themes` : `useMemo(() => byTheme(vocab, items, mode), [vocab, items, mode])`.
- `weakWords` : `weakest(liveItems, vocabPrefix(mode))`.
- `weakLessons` : remplacer `items` par `liveItems` dans les deux appels `weakest(…, "grammaire:", 4)` et `weakest(…, "verbes:", 4)` (vide en mode `fr`).
- `earned` : `badges(state, { vocabTotal: vocabKeys.length, mode })`.

Dans `Forecast` (l. ~489) : `const words = keys.filter(isVocabKey).length;`.

- [ ] **Step 3: `Entrainement.jsx`**

Imports : ajouter `kindsForMode` à l'import depuis `../lib/exercises/buildSession`, vérifier que `KIND_LABELS` est importé depuis `../lib/constants` (l'ajouter sinon), et :

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
import { itemsForMode } from "../lib/learnMode";
```

Remplacer les constantes et fonctions de préférences (l. 24-59) :

```jsx
const DB_KINDS = ["db-qcm", "db-blanks"];
const KO_SELECTABLE_KINDS = [...ALL_KINDS, ...DB_KINDS];
const LENGTHS = [10, 15, 25, 40];
const REVISION_LABELS = {
  now: "Maintenant",
  tomorrow: "D'ici demain",
  week: "Cette semaine",
};

/**
 * Types cochables dans un mode (pas d'exercices de la base en français).
 * Un type sans libellé n'a pas encore de générateur : on ne l'affiche pas.
 */
function selectableKinds(mode) {
  return mode === "fr"
    ? kindsForMode("fr").filter((k) => KIND_LABELS[k])
    : KO_SELECTABLE_KINDS;
}

/** Préférences séparées par langue apprise. */
function storageKey(mode) {
  return mode === "fr" ? "kh:prefs:fr:v1" : "kh:prefs:v1";
}

function loadPrefs(mode) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(mode))) || {};
  } catch {
    return {};
  }
}

function savePrefs(mode, prefs) {
  try {
    localStorage.setItem(storageKey(mode), JSON.stringify(prefs));
  } catch {
    // stockage indisponible : les préférences ne survivront pas au rechargement
  }
}

/** Choix enregistré, plus les types apparus depuis (cochés par défaut). */
function initialKinds(prefs, selectable) {
  if (!prefs.kinds) return new Set(selectable);
  const known =
    prefs.known || selectable.filter((k) => !k.startsWith("listen-"));
  return new Set([
    ...prefs.kinds.filter((k) => selectable.includes(k)),
    ...selectable.filter((k) => !known.includes(k)),
  ]);
}
```

Dans le composant :

```jsx
  const { mode } = useLearnMode();
  const selectable = selectableKinds(mode);
  const prefs = useMemo(() => loadPrefs(mode), [mode]);
  …
  const [kinds, setKinds] = useState(() => initialKinds(prefs, selectable));
```

Remplacer chaque `loadPrefs()` par `loadPrefs(mode)`, chaque `savePrefs(x)` par `savePrefs(mode, x)`, et chaque `SELECTABLE_KINDS` restant (bascule d'un type, `start`, liste des cases l. ~266) par `selectable`.

Révision ciblée : `forecast(itemsForMode(getState().items, mode)).keys[revision]`, dépendances `[revision, mode]`.

`start` et `preview` : ajouter `mode,` dans les deux appels à `buildSession`, et `mode` aux dépendances du `useMemo` de `preview`.

- [ ] **Step 4: `Quiz.jsx`**

Imports :

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
import { vocabKey, withModeKeys } from "../lib/learnMode";
```

En tête du composant qui contient la ligne `const keyOf = …` (l. 45) : `const { mode } = useLearnMode();`. Puis :

```jsx
    const keyOf = (w) => vocabKey(w.id, mode);
    …
      .map((w) =>
        withModeKeys(generator.generate(w, pool, rng, { allVocab: words }), mode),
      )
```

Ajouter `mode` aux dépendances du `useMemo`/`useCallback` qui contient ce code.

- [ ] **Step 5: `VocabCard.jsx`**

```jsx
import { useLearnMode } from "../lib/LearnModeProvider";
…
  const { lang } = useLang();
  const { mode } = useLearnMode();
…
        const tier = getWordMasteryTier(word.id, state, mode);
```

- [ ] **Step 6: Vérifier tests et build**

Run: `npm run check:engine`
Expected: `✅ Toutes les vérifications passent.`

Run: `npm run build`
Expected: succès.

Run: `npx eslint src`
Expected: aucune nouvelle erreur par rapport à `main` (comparer avec `git stash; npx eslint src; git stash pop` si un doute).

- [ ] **Step 7: Vérifier dans le navigateur**

1. Mode `ko` : accueil, progrès, entraînement identiques à avant (mêmes chiffres, mêmes types cochables, « Cours » présent).
2. Passer en `fr` : l'entraînement ne propose que les libellés de `ko-to-fr`, `fr-to-ko`, `matching` et `odd-one-out` (les types `ko-to-fr-write` et `listen-fr` n'ont pas encore de libellé ni de générateur : ils sont masqués). Aucune case vide.
3. Faire une session de 10 en mode `fr`. Dans la console : `Object.keys(JSON.parse(localStorage["kh:progress:v1"]).items).filter(k => k.startsWith("vocab_fr:")).length > 0`. Si la clé de stockage diffère quand on est connecté, utiliser l'onglet Application des outils pour trouver la clé `kh:progress…` en cours.
4. Progrès en `fr` : compteurs de mots basés sur `vocab_fr:`, pas de section de leçons remplie.
5. Revenir en `ko` : progression coréenne intacte.

- [ ] **Step 8: Commit**

```bash
git add src/pages/Home.jsx src/pages/Progres.jsx src/pages/Entrainement.jsx src/pages/Quiz.jsx src/components/VocabCard.jsx
git commit -m "feat(fr-mode): accueil, progrès, entraînement et quiz par langue apprise"
```

---

# Lot 2 — Correction française « douce mais exigeante »

### Task 5: `gradeFr` et `withArticle`

**Files:**
- Modify: `src/lib/normalize.js` (ajout en fin de fichier)
- Create: `scripts/smoke-grade-fr.mjs`
- Modify: `package.json` (script `check:grade-fr`)

**Interfaces:**
- Consumes: `acceptedVariants`, `COMBINING` (déjà dans `normalize.js`).
- Produces:
  - `gradeFr(given, expected, genre = null): { verdict: "perfect"|"ok"|"almost"|"wrong", detail: { accents?: boolean, article?: boolean, match?: string, typed?: string } }`
    - `match` : variante attendue reconnue, sans article, en minuscules.
    - `typed` : saisie sans article, en minuscules.
  - `withArticle(word, genre): string` (« maison », `f` → « la maison » ; « école », `f` → « l'école » ; genre inconnu → mot inchangé).

- [ ] **Step 1: Ajouter le script npm**

Dans `package.json`, après `check:hangul` :

```json
    "check:grade-fr": "esbuild scripts/smoke-grade-fr.mjs --bundle --platform=node --format=esm --outfile=node_modules/.tmp-smoke-grade-fr.mjs --log-level=error && node node_modules/.tmp-smoke-grade-fr.mjs"
```

(ajouter la virgule à la fin de la ligne `check:hangul`).

- [ ] **Step 2: Écrire les tests qui échouent**

`scripts/smoke-grade-fr.mjs` :

```js
/**
 * Table des verdicts de la correction française.
 * Usage : npm run check:grade-fr
 */
import { gradeFr, withArticle } from "../src/lib/normalize.js";

let failures = 0;
function check(label, ok) {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failures++;
}

const CASES = [
  // [saisie, attendu, genre, verdict]
  ["la maison", "maison", "f", "perfect"],
  ["une maison", "maison", "f", "perfect"],
  ["le livre", "livre", "m", "perfect"],
  ["un livre", "livre", "m", "perfect"],
  ["maison", "maison", "f", "ok"],
  ["Maison.", "maison", "f", "ok"],
  ["l'école", "école", "f", "ok"],
  ["l’école", "école", "f", "ok"],
  ["les maison", "maison", "f", "ok"],
  ["la maison", "maison", null, "ok"],
  ["la maison", "maison", undefined, "ok"],
  ["le maison", "maison", "f", "almost"],
  ["un maison", "maison", "f", "almost"],
  ["ecole", "école", "f", "almost"],
  ["l'ecole", "école", "f", "almost"],
  ["la ecole", "école", "f", "almost"],
  ["ecolle", "école", "f", "wrong"],
  ["maisons", "maison", "f", "wrong"],
  ["la", "maison", "f", "wrong"],
  ["", "maison", "f", "wrong"],
  ["bouffer", "manger / bouffer", null, "ok"],
  ["poser", "poser (une question)", null, "ok"],
  ["poser une question", "poser (une question)", null, "ok"],
  ["la mère", "la mère", "f", "perfect"],
  ["mère", "la mère", "f", "ok"],
  ["le mère", "la mère", "f", "almost"],
  ["de la viande", "de la viande", "f", "ok"],
];

for (const [given, expected, genre, verdict] of CASES) {
  const got = gradeFr(given, expected, genre).verdict;
  check(
    `${JSON.stringify(given)} / ${JSON.stringify(expected)} (${genre}) → ${verdict}${got === verdict ? "" : ` (obtenu ${got})`}`,
    got === verdict,
  );
}

const accent = gradeFr("ecole", "école", "f").detail;
check("détail accents", accent.accents === true && accent.article === false);
check("détail match", accent.match === "école" && accent.typed === "ecole");
const article = gradeFr("le maison", "maison", "f").detail;
check("détail article", article.article === true && article.accents === false);
check("null → wrong", gradeFr(null, "maison", "f").verdict === "wrong");

check("withArticle f", withArticle("maison", "f") === "la maison");
check("withArticle m", withArticle("livre", "m") === "le livre");
check("withArticle élision", withArticle("école", "f") === "l'école");
check("withArticle h", withArticle("homme", "m") === "l'homme");
check("withArticle genre inconnu", withArticle("manger", null) === "manger");
check("withArticle déjà là", withArticle("la mère", "f") === "la mère");

console.log(
  failures === 0
    ? "\n✅ Toutes les vérifications passent."
    : `\n❌ ${failures} vérification(s) en échec.`,
);
process.exit(failures === 0 ? 0 : 1);
```

- [ ] **Step 3: Lancer les tests, vérifier l'échec**

Run: `npm run check:grade-fr`
Expected: erreur esbuild `No matching export in "src/lib/normalize.js" for import "gradeFr"`.

- [ ] **Step 4: Implémenter dans `src/lib/normalize.js`**

Ajouter en fin de fichier :

```js
/* ───────────── Correction française (mode « apprendre le français ») ───────────── */

/** Article tapé → genre qu'il indique ; les autres articles ne disent rien. */
const GENDERED_ARTICLES = { le: "m", un: "m", la: "f", une: "f" };

/** Minuscules, apostrophes droites, espaces réduits ; accents conservés. */
function prepFr(text) {
  return String(text ?? "")
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .normalize("NFC");
}

/** Sépare l'article initial (« la », « l' »…) du mot. */
function splitArticle(text) {
  const spaced = text.match(/^(le|la|les|un|une|des) (.+)$/);
  if (spaced) return { article: spaced[1], rest: spaced[2] };
  const elided = text.match(/^l' ?(.+)$/);
  if (elided) return { article: "l'", rest: elided[1] };
  return { article: null, rest: text };
}

/** Ponctuation retirée ; accents retirés seulement si demandé. */
function bareFr(text, keepAccents) {
  const base = keepAccents ? text : text.normalize("NFD").replace(COMBINING, "");
  return base
    .replace(/[.,;:!?"'()[\]“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Correction d'une saisie française : douce sur l'article, exigeante sur
 * l'orthographe. Accent oublié ou article du mauvais genre → « almost ».
 *
 * @param {string} given saisie de l'apprenant
 * @param {string} expected traduction attendue (variantes "/", ",", parenthèses)
 * @param {"m"|"f"|null} [genre] genre du nom, inconnu si absent
 * @returns {{ verdict: "perfect"|"ok"|"almost"|"wrong", detail: object }}
 */
export function gradeFr(given, expected, genre = null) {
  const wrong = { verdict: "wrong", detail: {} };
  if (given == null || expected == null) return wrong;

  const typed = splitArticle(prepFr(given));
  if (!bareFr(typed.rest, true)) return wrong;

  const variants = acceptedVariants(expected)
    .map((v) => splitArticle(prepFr(v)).rest)
    .filter(Boolean);

  const same = (keepAccents) => (v) =>
    bareFr(v, keepAccents) === bareFr(typed.rest, keepAccents);
  let match = variants.find(same(true));
  const accents = !match;
  if (!match) match = variants.find(same(false));
  if (!match) return wrong;

  const known = genre === "m" || genre === "f";
  const typedGenre = GENDERED_ARTICLES[typed.article] ?? null;
  const article = known && typedGenre !== null && typedGenre !== genre;
  const detail = { accents, article, match, typed: typed.rest };

  if (accents || article) return { verdict: "almost", detail };
  if (known && typedGenre === genre) return { verdict: "perfect", detail };
  return { verdict: "ok", detail };
}

/** Voyelle ou h initial : l'article s'élide (« l'école », « l'homme »). */
const ELIDES = /^[aeiouyhàâäéèêëîïôöùûü]/i;

/** Mot précédé de son article défini, si le genre est connu. */
export function withArticle(word, genre) {
  const text = String(word ?? "").trim();
  if (!text || (genre !== "m" && genre !== "f")) return text;
  if (/^(le|la|les|un|une) |^l'/i.test(text)) return text;
  if (ELIDES.test(text)) return `l'${text}`;
  return `${genre === "f" ? "la" : "le"} ${text}`;
}
```

- [ ] **Step 5: Lancer les tests, vérifier le succès**

Run: `npm run check:grade-fr`
Expected: `✅ Toutes les vérifications passent.`

Run: `npm run check:engine`
Expected: toujours vert (`isCorrect`/`normalizeFr` inchangés).

- [ ] **Step 6: Commit**

```bash
git add src/lib/normalize.js scripts/smoke-grade-fr.mjs package.json
git commit -m "feat(fr-mode): correction gradeFr (accents, genre) et withArticle"
```

---

### Task 6: Verdict jusqu'à FSRS et nouveau type `ko-to-fr-write`

**Files:**
- Modify: `src/lib/fsrs.js:130-133` (`ratingFor`)
- Modify: `src/lib/progress.js:240-250` (`recordAnswer`)
- Modify: `src/lib/exercises/check.js` (imports, `progressUpdates` fin, `checkAnswer` branche `default`, `displayAnswer`)
- Modify: `src/lib/exercises/generators.js` (générateur après `koToFr`, liste `GENERATORS`)
- Modify: `src/lib/constants.js` (`KIND_LABELS`, `KIND_ICONS`)
- Modify: `src/components/ExerciseRunner.jsx:110-114`
- Test: `scripts/smoke-engine.mjs`

**Interfaces:**
- Consumes: `gradeFr`, `withArticle` (Task 5) ; `FR_ONLY_KINDS`, `MODES` (Task 1) ; `buildSession({ mode })` (Task 2).
- Produces:
  - `ratingFor(ok, easy, verdict?)` : `verdict` prioritaire s'il est fourni.
  - `recordAnswer(sourceKey, ok, { easy = false, verdict } = {})`.
  - `checkAnswer(exo, value)` pour `FR_ONLY_KINDS` : `{ ok: verdict !== "wrong", detail: { given, verdict, accents, article, match, typed } }`.
  - `progressUpdates(exo, ok, detail)` : chaque mise à jour porte `verdict` quand `detail.verdict` existe.
  - Exercice `ko-to-fr-write` : `{ id, kind: "ko-to-fr-write", level, prompt, question: hangul, questionLang: "ko", expected: w.fr, genre, lang: "fr", tag, sourceKey: "vocab:<id>" }`.
  - `displayAnswer(exo)` : avec article si `exo.genre` est connu.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `scripts/smoke-engine.mjs`, `Rating`, `ratingFor` (l. 42-51), `GENERATORS_BY_KIND` (l. 67), `checkAnswer`, `displayAnswer` et `progressUpdates` sont déjà importés. Ajouter à la fin, avant le bilan :

```js
/* ───────────── Mode apprendre le français : verdicts ───────────── */
check("ratingFor perfect → Easy", ratingFor(true, false, "perfect") === Rating.Easy);
check("ratingFor ok → Good", ratingFor(true, false, "ok") === Rating.Good);
check("ratingFor almost → Hard", ratingFor(true, false, "almost") === Rating.Hard);
check("ratingFor wrong → Again", ratingFor(false, false, "wrong") === Rating.Again);
check("ratingFor sans verdict inchangé", ratingFor(true, true) === Rating.Hard);
check("ratingFor sans verdict, raté", ratingFor(false, false) === Rating.Again);

const writeExo = GENERATORS_BY_KIND["ko-to-fr-write"].generate(
  { id: 5, level: 1, hangul: "집", fr: "maison", genre: "f", theme: "maison" },
  [],
  null,
);
check("ko-to-fr-write : forme", writeExo.lang === "fr" && writeExo.question === "집");
check("ko-to-fr-write : genre transmis", writeExo.genre === "f");
const almostRes = checkAnswer(writeExo, "le maison");
check("checkAnswer fr : almost compte juste", almostRes.ok && almostRes.detail.verdict === "almost");
const perfectRes = checkAnswer(writeExo, "la maison");
check("checkAnswer fr : perfect", perfectRes.detail.verdict === "perfect");
check("checkAnswer fr : faute → faux", !checkAnswer(writeExo, "maisom").ok);
check(
  "progressUpdates transmet le verdict",
  progressUpdates(writeExo, true, almostRes.detail)[0].verdict === "almost",
);
check(
  "progressUpdates sans verdict : forme inchangée",
  !("verdict" in progressUpdates({ sourceKey: "vocab:1", kind: "fr-to-ko" }, true, {})[0]),
);
check("displayAnswer avec article", displayAnswer(writeExo) === "la maison");
check(
  "ko-to-fr-write absent du mode ko",
  !ALL_KINDS.includes("ko-to-fr-write"),
);
check(
  "ko-to-fr-write présent en session fr",
  buildSession({
    vocab: vocab,
    count: 60,
    useProgress: false,
    seed: 3,
    mode: "fr",
    kinds: ["ko-to-fr-write"],
  }).every((e) => e.kind === "ko-to-fr-write" && e.sourceKey.startsWith("vocab_fr:")),
);
```


- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm run check:engine`
Expected: échec, `TypeError: Cannot read properties of undefined (reading 'generate')` ou `✗ ratingFor perfect → Easy`.

- [ ] **Step 3: `ratingFor` dans `src/lib/fsrs.js`**

Remplacer la fonction (garder son commentaire existant et y ajouter la ligne sur le verdict) :

```js
/** Verdict de la correction française → note FSRS. */
const VERDICT_RATINGS = {
  perfect: Rating.Easy,
  ok: Rating.Good,
  almost: Rating.Hard,
  wrong: Rating.Again,
};

// Un verdict (correction française) prime ; sans verdict, règle historique.
export function ratingFor(ok, easy, verdict) {
  if (verdict && VERDICT_RATINGS[verdict] !== undefined) return VERDICT_RATINGS[verdict];
  if (!ok) return Rating.Again;
  return easy ? Rating.Hard : Rating.Good;
}
```

- [ ] **Step 4: `recordAnswer` dans `src/lib/progress.js`**

```js
export function recordAnswer(sourceKey, ok, { easy = false, verdict } = {}) {
```

et :

```js
  const scheduled = keepSchedule
    ? prev
    : review(prev, ratingFor(ok, easy, verdict), now);
```

Ajouter au JSDoc de la fonction (s'il existe) : `verdict` : verdict de `gradeFr`, prioritaire sur `easy` pour la note FSRS.

- [ ] **Step 5: `check.js`**

Imports :

```js
import { gradeFr, isCorrect, normalizeKo, primaryAnswer, withArticle } from "../normalize";
import { FR_ONLY_KINDS, vocabKey } from "../learnMode";
```

(remplace l'import `vocabKey` ajouté en Task 2.)

Fin de `progressUpdates` :

```js
  return keys.filter(Boolean).map((key) => ({
    key,
    ok,
    easy,
    ...(detail.verdict && { verdict: detail.verdict }),
  }));
```

Dans `checkAnswer`, branche `default`, en **première** instruction (avant `BLANK_KINDS`) :

```js
      if (FR_ONLY_KINDS.includes(exo.kind)) {
        // Saisie française : verdict nuancé (accents, genre), "almost" compte juste.
        const { verdict, detail } = gradeFr(value, exo.expected, exo.genre);
        return { ok: verdict !== "wrong", detail: { given: value, verdict, ...detail } };
      }
```

`displayAnswer` :

```js
  if (exo.lang === "fr") return withArticle(primaryAnswer(exo.expected), exo.genre);
```

- [ ] **Step 6: Générateur dans `generators.js`**

Après la définition de `koToFr` :

```js
/* ───────────────── 2 bis. 한글 → FR (saisie, mode français) ───────────────── */

const koToFrWrite = {
  kind: "ko-to-fr-write",
  source: "vocab",
  generate(w) {
    if (!hasWord(w)) return null;
    return {
      id: uid("ko-to-fr-write", w.id),
      kind: "ko-to-fr-write",
      level: String(w.level),
      prompt: "Écris ce mot en français",
      question: w.hangul,
      questionLang: "ko",
      expected: w.fr,
      genre: w.genre ?? null,
      lang: "fr",
      tag: w.theme || undefined,
      sourceKey: `vocab:${w.id}`,
    };
  },
};
```

Dans `GENERATORS`, insérer `koToFrWrite,` juste après `koToFr,`.

- [ ] **Step 7: Libellé et icône dans `src/lib/constants.js`**

Dans `KIND_LABELS`, après `"ko-to-fr"` : `"ko-to-fr-write": "Écrire en français",`.
Dans `KIND_ICONS`, après `"ko-to-fr"` : `"ko-to-fr-write": Keyboard,`.

- [ ] **Step 8: Transmettre le verdict dans `ExerciseRunner.jsx` (l. 110-114)**

```jsx
        for (const u of progressUpdates(exo, ok, detail)) {
          const prev = recordAnswer(u.key, u.ok, { easy: u.easy, verdict: u.verdict });
          // « C'était facile » : seulement pour une réponse juste sans nuance
          // (perfect est déjà noté Easy, almost ne doit pas remonter).
          if (ok && u.ok && !u.easy && (!u.verdict || u.verdict === "ok"))
            upgradable.push({ key: u.key, prev });
        }
```

- [ ] **Step 9: Lancer les tests, vérifier le succès**

Run: `npm run check:engine`
Expected: `✅ Toutes les vérifications passent.`

Run: `npm run check:grade-fr`
Expected: vert.

- [ ] **Step 10: Commit**

```bash
git add src/lib/fsrs.js src/lib/progress.js src/lib/exercises/check.js src/lib/exercises/generators.js src/lib/constants.js src/components/ExerciseRunner.jsx scripts/smoke-engine.mjs
git commit -m "feat(fr-mode): saisie du français notée par verdict FSRS"
```

---

### Task 7: Retour visuel « Presque ! » et « Bon genre ✓ »

**Files:**
- Modify: `src/components/ExerciseRunner.jsx` (`ExerciseStep`, l. 255-345)
- Modify: `src/components/ExerciseRunner.css`

**Interfaces:**
- Consumes: `checkAnswer` → `detail.verdict`, `detail.accents`, `detail.article`, `detail.match`, `detail.typed` (Task 6) ; `withArticle` (Task 5) ; `diffChars(given, expected)` de `src/lib/exercises/diff.js` (opérations `{ type: "same"|"extra"|"missing", char }`).
- Produces: carte orange « Presque ! » avec la forme attendue, lettres corrigées surlignées ; mention « Bon genre ✓ » sur `perfect`.

- [ ] **Step 1: Écrire le composant de correction**

Dans `ExerciseRunner.jsx`, ajouter aux imports :

```jsx
import { withArticle } from "../lib/normalize";
import { diffChars } from "../lib/exercises/diff";
```

Ajouter, sous `SynonymNotes` :

```jsx
/** « Presque » : la forme attendue, lettres et article corrigés surlignés. */
function AlmostNotes({ exo, given, detail }) {
  const target = detail.article ? withArticle(detail.match, exo.genre) : detail.match;
  const typed = detail.article ? String(given ?? "").trim().toLowerCase() : detail.typed;
  const ops = diffChars(typed, target).filter((op) => op.type !== "extra");
  const genre = exo.genre === "f" ? "féminin (la, une)" : "masculin (le, un)";
  return (
    <div className="run-almost">
      <p>
        <strong>Presque !</strong>{" "}
        {detail.accents && "Attention aux accents. "}
        {detail.article && `Ce mot est ${genre}.`}
      </p>
      <p className="run-almost-diff">
        {ops.map((op, i) => (
          <span key={i} className={op.type === "missing" ? "fix" : undefined}>
            {op.char}
          </span>
        ))}
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Brancher dans `ExerciseStep`**

Après `const synonym = …` :

```jsx
  const verdict = submitted ? detail?.verdict : undefined;
  const almost = verdict === "almost";
  const tone = !submitted ? "" : almost ? "almost" : ok ? "correct" : "wrong";
```

Remplacer l'ouverture de la carte et le badge :

```jsx
      <div className={`run-card ${tone}`}>
        {submitted && (
          <span className={`run-feedback-badge ${tone}`}>
            {ok ? <CheckCircle /> : <X />}
          </span>
        )}
```

Juste avant `{alsoAccepted.length > 0 && (` :

```jsx
        {almost && <AlmostNotes exo={exo} given={value} detail={detail} />}
        {verdict === "perfect" && (
          <p className="run-answer run-genre-ok">
            <CheckCircle /> Bon genre ✓
          </p>
        )}
```

- [ ] **Step 3: Styles dans `ExerciseRunner.css`**

Après `.run-card.wrong { … }` :

```css
.run-card.almost {
  border-color: var(--warning, #d98e04);
  animation: correct-pulse 0.5s ease-out;
}
```

Après `.run-feedback-badge.wrong { … }` :

```css
.run-feedback-badge.almost {
  background: var(--warning, #d98e04);
  color: #fff;
}

.run-almost {
  display: grid;
  gap: var(--sp-1);
}

.run-almost-diff {
  font-size: 1.25rem;
  letter-spacing: 0.02em;
}

.run-almost-diff .fix {
  color: var(--warning, #d98e04);
  font-weight: 700;
  text-decoration: underline;
}

.run-genre-ok {
  color: var(--success);
}
```

Dans le bloc `@media (prefers-reduced-motion: reduce)` (l. ~352), ajouter `.run-card.almost,` à la liste des sélecteurs.

- [ ] **Step 4: Vérifier build et tests**

Run: `npm run build`
Expected: succès.

Run: `npm run check:engine`
Expected: vert.

- [ ] **Step 5: Vérifier dans le navigateur**

Mode `fr`, entraînement, seulement « Écrire en français », session de 10. Pour un mot dont `genre` est vide (avant la Task 8, tous) :
1. Réponse exacte sans article → carte verte, pas de « Bon genre ».
2. Réponse sans accent (ex. « ecole ») → carte orange « Presque ! Attention aux accents. », lettre `é` soulignée ; le score augmente, la série continue.
3. Faute de frappe → carte rouge, « Réponse : … ».
4. Pour tester le genre sans la migration, dans la console : modifier un exo n'est pas possible ; ce cas est vérifié après la Task 8 (Step 7).

- [ ] **Step 6: Commit**

```bash
git add src/components/ExerciseRunner.jsx src/components/ExerciseRunner.css
git commit -m "feat(fr-mode): retour Presque et Bon genre"
```

---

# Lot 3 — Genre des noms

### Task 8: Migration `genre` (relecture obligatoire)

**Files:**
- Create: `supabase/migrations/20261209000000_vocabulaire_genre.sql`
- Create: `docs/genre-a-relire.md`

**Interfaces:**
- Consumes: table `vocabulaire` (`id`, `hangul`, `fr`, `type`), table `vocabulaire_retires` si elle existe.
- Produces: colonne `vocabulaire.genre text check (genre in ('m','f'))`, remplie pour les noms ; lue par `fetchAll` (`select("*")`) sans changement de code.

- [ ] **Step 1: Lister les noms**

Avec l'outil Supabase `execute_sql` (lecture seule) :

```sql
select id, hangul, fr
from vocabulaire
where type = '명사'
order by id;
```

et vérifier l'existence de la table des retraits :

```sql
select table_name from information_schema.tables
where table_schema = 'public' and table_name = 'vocabulaire_retires';
```

- [ ] **Step 2: Attribuer un genre à chaque nom**

Pour chaque ligne, prendre la traduction principale (première variante avant `/`, `,`, `;` ou « ou ») :
- nom français masculin → `m` ; féminin → `f` ;
- traduction qui n'est pas un nom simple (groupe verbal, expression, nom à deux genres comme « élève », « enfant », pluriel seul) → `null` (pas de ligne dans la migration).

Écrire `docs/genre-a-relire.md` :

```markdown
# Genre des noms — à relire avant application

Migration : `supabase/migrations/20261209000000_vocabulaire_genre.sql`.
Corrige directement la colonne « genre » ci-dessous (m, f ou vide), puis
dis « genre relu » pour que la migration soit régénérée et appliquée.

| id | hangul | fr | genre |
|---:|---|---|:--:|
| 12 | 집 | maison | f |
| … | … | … | … |

## Laissés sans genre (vérifier)

| id | hangul | fr | raison |
|---:|---|---|---|
| … | … | … | deux genres / expression / pluriel |
```

(une ligne par nom de la requête ; aucune ligne « … » dans le fichier final.)

- [ ] **Step 3: Écrire la migration**

`supabase/migrations/20261209000000_vocabulaire_genre.sql` :

```sql
-- Genre grammatical des noms français (mode « apprendre le français »).
-- 'm' masculin, 'f' féminin, null : inconnu, verbe, expression, deux genres.

alter table vocabulaire
  add column if not exists genre text check (genre in ('m', 'f'));

-- Ne garder ce bloc que si la table vocabulaire_retires existe (Step 1).
alter table vocabulaire_retires
  add column if not exists genre text check (genre in ('m', 'f'));

update vocabulaire set genre = 'm' where id in (
  -- ids masculins, issus de docs/genre-a-relire.md
);

update vocabulaire set genre = 'f' where id in (
  -- ids féminins, issus de docs/genre-a-relire.md
);
```

Remplir les deux listes `in (…)` avec les ids réels du tableau (séparés par des virgules, 10 par ligne). Supprimer le bloc `vocabulaire_retires` si la table n'existe pas.

- [ ] **Step 4: Commit de la proposition**

```bash
git add supabase/migrations/20261209000000_vocabulaire_genre.sql docs/genre-a-relire.md
git commit -m "feat(fr-mode): proposition de genre des noms (à relire)"
```

- [ ] **Step 5: STOP — relecture par Sasha**

Ne pas appliquer la migration. Présenter `docs/genre-a-relire.md` (nombre de `m`, de `f`, de laissés sans genre, et 10 cas douteux) et attendre « genre relu ». Si Sasha a corrigé le tableau, régénérer les deux listes d'ids de la migration depuis le tableau, puis :

```bash
git add supabase/migrations/20261209000000_vocabulaire_genre.sql docs/genre-a-relire.md
git commit -m "feat(fr-mode): genre des noms relu"
```

- [ ] **Step 6: Appliquer (après accord explicite seulement)**

Appliquer le contenu de la migration avec l'outil Supabase `apply_migration` (nom `vocabulaire_genre`). Puis vérifier :

```sql
select genre, count(*) from vocabulaire group by genre order by genre;
```

Expected: les comptes `m` et `f` égalent le nombre d'ids de chaque liste.

- [ ] **Step 7: Vérifier dans le navigateur**

Recharger l'app (vider le cache PWA si les données ne bougent pas : outils → Application → Clear storage, sans effacer `kh:progress…` ni `kh:learn` — ou plus simple, recharger après déconnexion du service worker). Mode `fr`, « Écrire en français » :
1. « la maison » (ou tout nom féminin proposé) → carte verte + « Bon genre ✓ ».
2. « le maison » → orange « Presque ! Ce mot est féminin (la, une). », article surligné.
3. Nom sans genre → aucun bonus, jamais de « Presque » sur l'article.

---

### Task 9: Vocabulaire en mode `fr` (français en vedette)

**Files:**
- Modify: `src/components/VocabCard.jsx`
- Modify: `src/components/SpeakButton.jsx` (prop `lang`, préparation du lot 4)

**Interfaces:**
- Consumes: `useLearnMode` (Task 3), `withArticle` (Task 5), `word.genre` (Task 8).
- Produces: `SpeakButton({ text, lang = "ko", className })` (en Task 9, `lang` est accepté et ignoré : `speakKorean` ; branché en Task 10).

- [ ] **Step 1: `SpeakButton` accepte `lang`**

```jsx
/** Bouton icône qui lit un mot à voix haute au clic (coréen par défaut). */
// eslint-disable-next-line no-unused-vars -- lang branché avec speak() (lot 4)
export default function SpeakButton({ text, lang = "ko", className = "" }) {
```

- [ ] **Step 2: Carte de vocabulaire en mode `fr`**

Dans `VocabCard.jsx`, importer `import { withArticle } from "../lib/normalize";`. Dans la boucle :

```jsx
        const translation = lang === "en" && word.en ? word.en : word.fr;
        const learningFr = mode === "fr";
        const headline = learningFr ? withArticle(word.fr, word.genre) : word.hangul;
        const subline = learningFr ? word.hangul : translation;
```

et le rendu :

```jsx
            <span className="vocab-hangul-row">
              <span className={learningFr ? "vocab-fr-headline" : "vocab-hangul"}>
                {headline}
              </span>
              <SpeakButton text={headline} lang={learningFr ? "fr" : "ko"} />
            </span>
            <span className={learningFr ? "vocab-hangul-sub" : `vocab-${lang}`}>
              {subline}
            </span>
```

Dans `VocabCard.css`, ajouter :

```css
.vocab-fr-headline {
  font-size: 1.15rem;
  font-weight: 700;
}

.vocab-hangul-sub {
  font-family: var(--font-ko, inherit);
  color: var(--text-muted, inherit);
}
```

(reprendre les noms de variables réellement utilisés par `.vocab-hangul` dans ce fichier.)

- [ ] **Step 3: Vérifier**

Run: `npm run build`
Expected: succès.

Navigateur : `/vocabulaire` en `fr` → « la maison » en grand, « 집 » dessous, pastille de maîtrise sur `vocab_fr:`. En `ko` → affichage inchangé.

- [ ] **Step 4: Commit**

```bash
git add src/components/VocabCard.jsx src/components/VocabCard.css src/components/SpeakButton.jsx
git commit -m "feat(fr-mode): cartes de vocabulaire en français avec article"
```

---

# Lot 4 — Prononciation française et dictée `listen-fr`

### Task 10: `speak(text, lang)`

**Files:**
- Modify: `src/lib/speech.js`
- Modify: `src/components/SpeakButton.jsx`
- Modify: `src/components/exercises/ListenPlayer.jsx` (l. 2, 15-60)
- Modify: `src/components/exercises/ExerciseCard.jsx:18-43`

**Interfaces:**
- Consumes: `exo.audioLang` (`"fr"` pour `listen-fr`, absent = coréen).
- Produces:
  - `speak(text, lang = "ko", { rate = 0.9 } = {})` (`"ko"` → `ko-KR`, `"fr"` → `fr-FR`).
  - `watchVoice(lang, onStatus)`.
  - `speakKorean(text, opts)` et `watchKoreanVoice(onStatus)` restent exportées (alias), pour ne rien casser.
  - `ListenPlayer({ text, lang = "ko", submitted, onAssist })`.

- [ ] **Step 1: `speech.js`**

Remplacer `koreanVoice`, `speakKorean` et `watchKoreanVoice` par :

```js
/** Langue apprise → code BCP 47 et motif de voix (Android écrit « ko_KR »). */
const VOICES = {
  ko: { tag: "ko-KR", match: /^ko([-_]|$)/i },
  fr: { tag: "fr-FR", match: /^fr([-_]|$)/i },
};

function voiceFor(lang) {
  if (!canSpeak()) return undefined;
  const { match } = VOICES[lang] || VOICES.ko;
  return window.speechSynthesis.getVoices().find((v) => match.test(v.lang));
}

/** Lit un texte dans la langue donnée ("ko" par défaut). */
export function speak(text, lang = "ko", { rate = 0.9 } = {}) {
  if (!canSpeak() || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = (VOICES[lang] || VOICES.ko).tag;
  const voice = voiceFor(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
}

export function speakKorean(text, options) {
  speak(text, "ko", options);
}
```

et :

```js
/**
 * Suit la présence d'une voix pour la langue. La liste des voix arrive souvent
 * après le chargement : on attend `voiceschanged` avant de conclure à son absence.
 * @param {"ko"|"fr"} lang
 * @param {(status: "ok"|"missing") => void} onStatus
 * @returns {() => void} désabonnement
 */
export function watchVoice(lang, onStatus) {
  if (!canSpeak()) {
    onStatus("missing");
    return () => {};
  }
  const synth = window.speechSynthesis;
  const update = () => {
    if (voiceFor(lang)) onStatus("ok");
    else if (synth.getVoices().length) onStatus("missing");
  };
  const timeout = setTimeout(
    () => onStatus(voiceFor(lang) ? "ok" : "missing"),
    2000,
  );
  synth.addEventListener?.("voiceschanged", update);
  update();
  return () => {
    clearTimeout(timeout);
    synth.removeEventListener?.("voiceschanged", update);
  };
}

export function watchKoreanVoice(onStatus) {
  return watchVoice("ko", onStatus);
}
```

Mettre à jour le commentaire d'en-tête du fichier : « Lecture audio (coréen, français) via l'API Web Speech du navigateur. »

- [ ] **Step 2: `SpeakButton.jsx`**

Retirer le commentaire `eslint-disable` de la Task 9 et :

```jsx
import { speak } from "../lib/speech";
…
        speak(text, lang);
```

- [ ] **Step 3: `ListenPlayer.jsx`**

Import : `import { speak, stopSpeaking, watchVoice } from "../../lib/speech";` (garder les autres imports). Signature : ajouter `lang = "ko"` aux props. Puis :

```jsx
  useEffect(() => watchVoice(lang, setVoice), [lang]);

  useEffect(() => {
    if (voice === "ok") speak(text, lang);
    if (voice === "missing") assistRef.current?.();
    return stopSpeaking;
  }, [voice, text, lang]);
```

Remplacer les deux autres appels `speakKorean(text)` et `speakKorean(text, { rate: SLOW_RATE })` par `speak(text, lang)` et `speak(text, lang, { rate: SLOW_RATE })`.

Message sans voix : selon `lang`.

```jsx
  if (voice === "missing") {
    const fr = lang === "fr";
    return (
      <div className="listen-missing" role="alert">
        <strong>
          {fr
            ? "Aucune voix française sur cet appareil. · 이 기기에 프랑스어 음성이 없습니다."
            : "Aucune voix coréenne sur cet appareil."}
        </strong>
        <p>
          Windows : Paramètres → Heure et langue → Voix → Ajouter des voix →
          {fr ? " français" : " coréen"}. Android : Paramètres → Synthèse vocale →
          installer le {fr ? "français" : "coréen"}. iPhone : Réglages →
          Accessibilité → Contenu énoncé → Voix. Puis redémarre le navigateur.
        </p>
        {!submitted && (
          <p>
            Texte à lire (non compté) :{" "}
            <span className={fr ? undefined : "ko"}>{text}</span>
          </p>
        )}
      </div>
    );
  }
```

- [ ] **Step 4: `ExerciseCard.jsx`**

Dans `ExerciseCard`, passer la langue et adapter la traduction affichée :

```jsx
      <ListenPlayer
        text={exo.audio}
        lang={exo.audioLang || "ko"}
        submitted={submitted}
        onAssist={onAssist}
      />
      …
      {submitted && (
        <p className="dictation-translation">
          <span className={exo.audioLang === "fr" ? undefined : "ko"}>{exo.audio}</span>
          {exo.translation && ` · ${exo.translation}`}
        </p>
      )}
```

- [ ] **Step 5: Vérifier**

Run: `npm run build` puis `npm run check:engine`
Expected: succès, vert.

Navigateur, mode `ko` : dictée d'un mot (« Dictée d'un mot ») lit toujours le coréen ; boutons 🔊 du vocabulaire lisent le coréen. Mode `fr` : 🔊 sur `/vocabulaire` lit le français.

- [ ] **Step 6: Commit**

```bash
git add src/lib/speech.js src/components/SpeakButton.jsx src/components/exercises/ListenPlayer.jsx src/components/exercises/ExerciseCard.jsx
git commit -m "feat(fr-mode): lecture audio en coréen ou en français"
```

---

### Task 11: Dictée française `listen-fr`

**Files:**
- Create: `src/lib/exercises/listeningFr.js`
- Modify: `src/lib/exercises/generators.js` (import, `GENERATORS`)
- Modify: `src/lib/constants.js` (`KIND_LABELS`, `KIND_ICONS`)
- Test: `scripts/smoke-engine.mjs`

**Interfaces:**
- Consumes: `primaryAnswer`, `withArticle` (normalize) ; `ListenPlayer` avec `exo.audioLang` (Task 10) ; correction `FR_ONLY_KINDS` → `gradeFr` (Task 6) ; retour « Presque » (Task 7).
- Produces: exercice `{ id: "listen-fr:<id>", kind: "listen-fr", level, prompt, audio, audioLang: "fr", translation: hangul, expected: w.fr, genre, lang: "fr", tag, sourceKey: "vocab:<id>" }`. Pas de `dictation: true` : la correction passe par `gradeFr` et la réponse s'affiche en bas de carte comme pour une saisie.

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `scripts/smoke-engine.mjs`, à la fin, avant le bilan :

```js
/* ───────────── Mode apprendre le français : dictée ───────────── */
const listenFr = GENERATORS_BY_KIND["listen-fr"]?.generate(
  { id: 8, level: 1, hangul: "학교", fr: "école / établissement", genre: "f", theme: "école" },
  [],
  null,
);
check("listen-fr : générateur présent", Boolean(listenFr));
check("listen-fr : lit le français avec article", listenFr?.audio === "l'école");
check("listen-fr : audio fr", listenFr?.audioLang === "fr" && listenFr?.lang === "fr");
check("listen-fr : traduction coréenne", listenFr?.translation === "학교");
check("listen-fr : pas de dictée hangul", !listenFr?.dictation);
check("listen-fr : sans accent → presque", checkAnswer(listenFr, "l'ecole").detail.verdict === "almost");
check("listen-fr : absent du mode ko", !ALL_KINDS.includes("listen-fr"));
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm run check:engine`
Expected: `✗ listen-fr : générateur présent` puis erreurs sur les suivants (TypeError possible : alors vérifier le message `Cannot read properties of undefined`).

- [ ] **Step 3: Créer `src/lib/exercises/listeningFr.js`**

```js
import { primaryAnswer, withArticle } from "../normalize";

/**
 * Dictée française : le mot est lu en fr-FR (avec son article si le genre
 * est connu), l'apprenant l'écrit. Corrigée par gradeFr (FR_ONLY_KINDS).
 */
export const listenFr = {
  kind: "listen-fr",
  source: "vocab",
  generate(w) {
    if (!w?.hangul?.trim() || !w?.fr?.trim()) return null;
    const genre = w.genre ?? null;
    const spoken = withArticle(primaryAnswer(w.fr), genre);
    return {
      id: `listen-fr:${w.id}`,
      kind: "listen-fr",
      level: String(w.level),
      prompt: "Écoute et écris le mot en français",
      audio: spoken,
      audioLang: "fr",
      translation: w.hangul,
      expected: w.fr,
      genre,
      lang: "fr",
      tag: w.theme || undefined,
      sourceKey: `vocab:${w.id}`,
    };
  },
};
```

- [ ] **Step 4: Enregistrer le générateur**

`generators.js` : ajouter `import { listenFr } from "./listeningFr";` sous l'import de `./listening`, et `listenFr,` à la fin de `GENERATORS` (après `listenSentence,`).

`constants.js` : `KIND_LABELS` → `"listen-fr": "Dictée en français",` ; `KIND_ICONS` → `"listen-fr": Speaker,`.

- [ ] **Step 5: Lancer les tests, vérifier le succès**

Run: `npm run check:engine`
Expected: `✅ Toutes les vérifications passent.`

Run: `npm run check:grade-fr`
Expected: vert.

- [ ] **Step 6: Vérifier dans le navigateur**

Mode `fr`, entraînement, seulement « Dictée en français » :
1. Le mot est lu en français à l'ouverture ; « Réécouter » et la lecture lente marchent.
2. Bonne réponse avec article → verte + « Bon genre ✓ » si le genre est connu.
3. Sans accent → « Presque ! ».
4. Après validation : « l'école · 학교 » affiché.
5. Sans voix française (à simuler en renommant temporairement la voix impossible : vérifier plutôt sur un appareil sans voix fr si disponible ; sinon noter « non vérifié ») → message d'installation, réponse non comptée.

- [ ] **Step 7: Commit**

```bash
git add src/lib/exercises/listeningFr.js src/lib/exercises/generators.js src/lib/constants.js scripts/smoke-engine.mjs
git commit -m "feat(fr-mode): dictée en français listen-fr"
```

---

### Task 12: Vérification finale des lots 1 à 4

**Files:** aucun (sauf correctifs).

- [ ] **Step 1: Toutes les vérifications**

Run: `npm run check:engine`, `npm run check:grade-fr`, `npm run check:conjugate`, `npm run check:hangul`, `npm run build`, `npx eslint src`
Expected: tout vert, aucune nouvelle erreur ESLint.

- [ ] **Step 2: Parcours navigateur complet**

1. Mode `ko` : accueil, session du jour, vocabulaire, cours, progrès, entraînement (tous les types) → comme avant.
2. Basculer en `fr` dans `/compte` → `/`, nav sans « Cours ».
3. Session `fr` de 15 avec tous les types `fr` : un « Presque » (accent), un « Bon genre ✓ », une erreur.
4. `/progres` en `fr` : mots vus comptés, série et XP identiques au mode `ko` (communs).
5. Retour en `ko` : progression coréenne intacte, XP incluant la session `fr`.
6. Connecté : « Synchroniser » sur `/compte` → pas d'erreur ; les clés `vocab_fr:` remontent (contrôle SQL : `select count(*) from user_progress_items where item_key like 'vocab_fr:%';` > 0).

- [ ] **Step 3: Rapport**

Lister ce qui a été vérifié, ce qui ne l'a pas été (ex. absence de voix française), et les écarts éventuels.
