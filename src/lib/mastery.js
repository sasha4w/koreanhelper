import { getState } from "./progress";
import { tierOf } from "./fsrs";

/**
 * Niveau de maîtrise d'un mot, dérivé de sa carte FSRS (voir fsrs.js) —
 * aucune donnée supplémentaire à stocker.
 */
export const MASTERY_TIERS = ["new", "learning", "almost", "mastered"];

/**
 * @param {number|string} wordId
 * @param {object} [state] - état déjà lu via getState(), pour éviter de
 *   relire localStorage à chaque mot quand on calcule une liste entière
 * @returns {"new" | "learning" | "almost" | "mastered"}
 */
export function getWordMasteryTier(wordId, state = getState()) {
  return tierOf(state.items[`vocab:${wordId}`]);
}
