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
