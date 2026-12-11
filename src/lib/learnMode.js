/**
 * Langue apprise : coréen (mode historique) ou français (apprenant coréanophone).
 * Module pur : aucune dépendance, utilisable dans les scripts Node.
 */

/** Types d'exercices propres au mode français (corrigés par gradeFr). */
export const FR_ONLY_KINDS = ["ko-to-fr-write", "fr-to-ko-qcm", "listen-fr"];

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
      "fr-to-ko-qcm",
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
