import { gradeFr, isCorrect, normalizeKo, primaryAnswer, withArticle } from "../normalize";
import { koreanAnswers } from "./generators";
import { isGoodDictation } from "./diff";
import { FR_ONLY_KINDS, vocabKey } from "../learnMode";

/** Types dont la réponse est un choix unique parmi des propositions. */
export const CHOICE_KINDS = new Set([
  "ko-to-fr",
  "fr-to-ko-qcm",
  "odd-one-out",
  "grammar-qcm",
  "db-qcm",
  "conjugate-qcm",
  "particle",
  "listen-qcm",
]);

/** Types dont la réponse est saisie dans des trous. */
export const BLANK_KINDS = new Set([
  "blank-from-example",
  "db-blanks",
  "sentence-blanks",
]);

/**
 * Exercices de reconnaissance : la réponse est sous les yeux. Une bonne
 * réponse compte comme « Hard » pour FSRS et ne bouge plus un élément déjà
 * maîtrisé (voir recordAnswer dans progress.js).
 */
export const EASY_KINDS = new Set([
  ...CHOICE_KINDS,
  "matching",
  "sentence-order",
]);

/**
 * Mises à jour de progression à appliquer après correction.
 * L'appariement est noté paire par paire : une seule paire ratée ne doit pas
 * faire redescendre les 4 autres mots.
 *
 * @returns {{ key: string, ok: boolean, easy: boolean }[]}
 */
export function progressUpdates(exo, ok, detail = {}) {
  if (!exo) return [];
  const easy = EASY_KINDS.has(exo.kind);

  if (exo.kind === "matching" && exo.pairs?.length) {
    const results = detail.results || {};
    return exo.pairs.map((pair) => ({
      key: vocabKey(pair.id, exo.mode),
      ok: Boolean(results[pair.id]),
      easy,
    }));
  }

  // Phrase à trous multiples : chaque trou note ses propres leçons (une
  // particule ratée ne pénalise pas la conjugaison réussie, et inversement).
  // Une clé présente dans plusieurs trous n'est juste que si tous le sont.
  if (exo.blankKeys) {
    const results = detail.results || {};
    const byKey = new Map();
    for (const [index, keys] of Object.entries(exo.blankKeys)) {
      for (const key of keys) {
        byKey.set(key, (byKey.get(key) ?? true) && Boolean(results[index]));
      }
    }
    return [...byKey].map(([key, good]) => ({ key, ok: good, easy }));
  }

  // Mauvais synonyme : la grammaire est juste, seul le mot demandé recule
  const keys =
    detail.synonymLevel === "no"
      ? [exo.sourceKey]
      : exo.sourceKeys || [exo.sourceKey];
  return keys.filter(Boolean).map((key) => ({
    key,
    ok,
    easy,
    ...(detail.verdict && { verdict: detail.verdict }),
  }));
}

/** Valeur initiale de la réponse, selon le type d'exercice. */
export function emptyAnswer(exo) {
  if (!exo) return null;
  if (exo.kind === "matching") return {};
  if (exo.kind === "sentence-order") return [];
  if (BLANK_KINDS.has(exo.kind)) return {};
  return "";
}

const blanksOf = (exo) =>
  (exo.segments || []).filter((s) => s.type === "blank");

/** L'utilisateur a-t-il fourni de quoi valider ? */
export function isAnswerReady(exo, value) {
  if (!exo) return false;

  if (exo.kind === "matching") {
    return Object.keys(value || {}).length === (exo.pairs?.length || 0);
  }
  if (exo.kind === "sentence-order") {
    return (value || []).length === (exo.tokens?.length || 0);
  }
  if (BLANK_KINDS.has(exo.kind)) {
    return blanksOf(exo).every((b) => (value?.[b.index] || "").trim());
  }
  return Boolean(String(value || "").trim());
}

/**
 * Corrige une réponse.
 * @returns {{ ok: boolean, detail: object }} detail sert à l'affichage du feedback
 */
export function checkAnswer(exo, value) {
  if (!exo) return { ok: false, detail: {} };

  switch (exo.kind) {
    case "matching": {
      const results = {};
      let ok = true;
      for (const pair of exo.pairs) {
        const given = value?.[pair.id];
        const good = given === pair.fr;
        results[pair.id] = good;
        if (!good) ok = false;
      }
      return { ok, detail: { results } };
    }

    case "sentence-order": {
      const given = (value || []).join(" ");
      const ok = normalizeKo(given) === normalizeKo(exo.expected);
      return { ok, detail: { given } };
    }

    default: {
      if (FR_ONLY_KINDS.includes(exo.kind)) {
        // Saisie française : verdict nuancé (accents, genre), "almost" compte juste.
        const { verdict, detail } = gradeFr(value, exo.expected, exo.genre);
        return { ok: verdict !== "wrong", detail: { ...detail, given: value, verdict } };
      }
      if (BLANK_KINDS.has(exo.kind)) {
        const results = {};
        let ok = true;
        for (const blank of blanksOf(exo)) {
          const given = value?.[blank.index] || "";
          const good = isCorrect(given, blank.answer, { lang: exo.lang });
          results[blank.index] = good;
          if (!good) ok = false;
        }
        return { ok, detail: { results } };
      }

      if (CHOICE_KINDS.has(exo.kind)) {
        // Un choix se compare tel quel : c'est une sélection, pas une saisie.
        const ok = String(value) === String(exo.expected);
        return { ok, detail: { given: value } };
      }

      if (exo.dictation) {
        const ok = isGoodDictation(value, exo.expected);
        return { ok, detail: { given: value } };
      }

      const ok = isCorrect(value, exo.expected, { lang: exo.lang });
      const synonymLevel = synonymFeedback(exo, value)?.level;
      return { ok, detail: { given: value, synonymLevel } };
    }
  }
}

/**
 * Ce qu'il faut expliquer après une réponse à un mot qui a des synonymes :
 * la nuance de chacun et, pour une phrase, le verdict sur le mot employé
 * (`level` absent si la phrase donnée n'est reconnue avec aucun d'eux).
 *
 * @returns {null | { notes: {word, nuance}[], level?: "ok"|"meh"|"no",
 *   word?: string, reason?: string, better?: string[] }}
 */
export function synonymFeedback(exo, given) {
  if (!exo?.nuances) return null;
  const said = (list) => isCorrect(given, list.join("/"), { lang: "ko" });
  const notes = exo.nuances;

  for (const v of exo.variants || []) {
    const natural = v.natural.length > 0 && said(v.natural);
    if (!natural && !said(v.sentences)) continue;
    const level = natural ? "ok" : v.level;
    return {
      notes,
      level,
      word: v.word,
      reason: level === "ok" ? undefined : v.reason,
      better: exo.variants.filter((x) => x.level === "ok").map((x) => x.word),
    };
  }
  return { notes };
}

/** Synonymes de la réponse donnée, à montrer après une réponse juste. */
export function otherWords(exo, given) {
  return (exo?.synonyms || []).filter(
    (word) => !isCorrect(given, koreanAnswers(word), { lang: "ko" }),
  );
}

/** Réponse à afficher après correction. */
export function displayAnswer(exo) {
  if (!exo) return "";
  if (exo.kind === "sentence-order") return exo.expected;
  if (BLANK_KINDS.has(exo.kind)) {
    return blanksOf(exo)
      .map((b) => b.answer)
      .join(" · ");
  }
  if (exo.lang === "fr") return withArticle(primaryAnswer(exo.expected), exo.genre);
  return exo.answerLabel || exo.expected;
}
