import {
  Rating,
  State,
  createEmptyCard,
  fsrs,
  generatorParameters,
} from "ts-fsrs";

/**
 * Répétition espacée FSRS (librairie ts-fsrs). Seul fichier qui importe
 * ts-fsrs : le reste de l'app manipule des « entrées » simples, stockées
 * en localStorage et dans Supabase (dates en millisecondes).
 *
 * Entrée : { seen, correct, wrong, lastSeen, due, stability, difficulty,
 *            reps, lapses, state, learningSteps, lastReview }
 *
 * Les anciennes entrées Leitner ({ box, … }) sont converties à la volée
 * par normalizeEntry (progression invité, cache pas encore synchronisé).
 */

export { Rating, State };

const DAY = 24 * 60 * 60 * 1000;

/** Stabilité (jours) à partir de laquelle un élément est « maîtrisé ». */
export const MASTERED_DAYS = 21;

const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    maximum_interval: 365,
    enable_fuzz: true,
  }),
);

/** Conversion d'une boîte de Leitner (index = box - 1). Même règle en SQL. */
const LEITNER = [
  { stability: 0.5, state: State.Learning, days: 0 },
  { stability: 2, state: State.Review, days: 1 },
  { stability: 5, state: State.Review, days: 3 },
  { stability: 12, state: State.Review, days: 7 },
  { stability: 30, state: State.Review, days: 21 },
];

const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

/** Ancienne entrée { box, seen, correct, wrong, lastSeen } → entrée FSRS. */
export function fromLeitner(entry, now = Date.now()) {
  const box = clamp(Math.round(entry.box || 1), 1, LEITNER.length);
  const rule = LEITNER[box - 1];
  const seen = entry.seen || 0;
  const wrong = entry.wrong || 0;
  const lastSeen = entry.lastSeen ?? null;
  const rest = { ...entry };
  delete rest.box;
  return {
    ...rest,
    seen,
    correct: entry.correct || 0,
    wrong,
    lastSeen,
    due: lastSeen ? lastSeen + rule.days * DAY : now,
    stability: rule.stability,
    difficulty: clamp(3 + (6 * wrong) / Math.max(seen, 1), 1, 10),
    reps: seen,
    lapses: wrong,
    state: rule.state,
    learningSteps: 0,
    lastReview: lastSeen,
  };
}

/** Entrée au format FSRS (convertie si elle vient de Leitner), ou null. */
export function normalizeEntry(entry, now = Date.now()) {
  if (!entry) return null;
  return entry.stability == null ? fromLeitner(entry, now) : entry;
}

/** Entrée → carte ts-fsrs (carte vide si pas d'entrée). */
export function toCard(entry, now = Date.now()) {
  const e = normalizeEntry(entry, now);
  if (!e) return createEmptyCard(new Date(now));
  const lastReview = e.lastReview ?? null;
  // Échéance corrompue : repartir de maintenant pour rester planifiable.
  const due = Number.isFinite(e.due) ? e.due : lastReview ?? now;
  return {
    due: new Date(due),
    stability: e.stability,
    difficulty: e.difficulty,
    elapsed_days: lastReview ? Math.max(0, Math.floor((now - lastReview) / DAY)) : 0,
    scheduled_days: lastReview ? Math.max(0, Math.round((due - lastReview) / DAY)) : 0,
    learning_steps: e.learningSteps || 0,
    reps: e.reps || 0,
    lapses: e.lapses || 0,
    state: e.state,
    last_review: lastReview ? new Date(lastReview) : undefined,
  };
}

/** Carte ts-fsrs → champs FSRS d'une entrée. */
export function fromCard(card) {
  return {
    due: new Date(card.due).getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    learningSteps: card.learning_steps ?? 0,
    lastReview: card.last_review ? new Date(card.last_review).getTime() : null,
  };
}

/**
 * Applique une révision. Les compteurs (seen, correct…) de l'entrée sont
 * gardés tels quels : c'est à l'appelant de les mettre à jour.
 */
export function review(entry, rating, now = Date.now()) {
  const base = normalizeEntry(entry, now) || {};
  const { card } = scheduler.next(toCard(entry, now), new Date(now), rating);
  return { ...base, ...fromCard(card) };
}

/** Verdict de la correction française → note FSRS. */
const VERDICT_RATINGS = {
  perfect: Rating.Easy,
  ok: Rating.Good,
  almost: Rating.Hard,
  wrong: Rating.Again,
};

/**
 * Note FSRS déduite du résultat :
 *  - faux → Again
 *  - juste en reconnaissance (QCM, appariement…) → Hard
 *  - juste en saisie → Good (Easy via le bouton « C'était facile »)
 *  - verdict de la correction française (perfect/ok/almost/wrong) : prioritaire
 */
// Un verdict (correction française) prime ; sans verdict, règle historique.
export function ratingFor(ok, easy, verdict) {
  if (verdict && VERDICT_RATINGS[verdict] !== undefined) return VERDICT_RATINGS[verdict];
  if (!ok) return Rating.Again;
  return easy ? Rating.Hard : Rating.Good;
}

/** Palier de maîtrise, partagé par le tableau de bord et les listes de mots. */
export function tierOf(entry) {
  const e = normalizeEntry(entry);
  if (!e) return "new";
  if (e.state === State.Learning || e.state === State.Relearning || e.stability < 3) {
    return "learning";
  }
  if (e.stability < MASTERED_DAYS) return "almost";
  return "mastered";
}

/**
 * Boîte de Leitner équivalente (1–5), envoyée au serveur pour qu'un retour
 * à l'ancienne version reste possible.
 */
export function legacyBox(entry) {
  const e = normalizeEntry(entry);
  if (!e) return 1;
  if (e.state === State.Learning || e.state === State.Relearning || e.stability < 1) return 1;
  if (e.stability < 3) return 2;
  if (e.stability < 7) return 3;
  if (e.stability < MASTERED_DAYS) return 4;
  return 5;
}
