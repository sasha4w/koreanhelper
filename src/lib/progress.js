import {
  MASTERED_DAYS,
  Rating,
  normalizeEntry,
  ratingFor,
  review,
  tierOf,
} from "./fsrs";

/**
 * Progression locale (localStorage) — répétition espacée FSRS (voir fsrs.js).
 * Tout est enveloppé dans des try/catch : navigation privée, quota plein
 * ou stockage désactivé ne doivent jamais casser une session de révision.
 */

/** Clé de l'invité (sans compte). Un compte a sa propre clé, voir switchStore. */
export const GUEST_KEY = "kh:progress:v1";
let KEY = GUEST_KEY;
const DAY = 24 * 60 * 60 * 1000;

const EMPTY = () => ({
  items: {},
  streak: { current: 0, best: 0, lastDay: null },
  history: [],
});

let memory = null; // repli si localStorage est indisponible
const listeners = new Set();

function read() {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    memory = raw ? { ...EMPTY(), ...JSON.parse(raw) } : EMPTY();
  } catch {
    memory = EMPTY();
  }
  return memory;
}

function write(state) {
  memory = state;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // stockage plein ou refusé : on garde l'état en mémoire pour la session
  }
  listeners.forEach((fn) => fn(state));
}

/** S'abonne aux changements (pour rafraîchir l'accueil). */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return read();
}

/**
 * Change de « tiroir » local : chaque compte a son propre cache, pour qu'un
 * autre utilisateur du même navigateur ne récupère pas la progression.
 */
export function switchStore(key = GUEST_KEY) {
  if (key === KEY) return;
  KEY = key;
  memory = null;
  listeners.forEach((fn) => fn(read()));
}

/** Remplace tout l'état (après fusion avec le serveur). */
export function replaceState(state) {
  write({ ...EMPTY(), ...(state || {}) });
}

/** Lit un tiroir sans en changer (ex. progression invité à fusionner). */
export function peekStore(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...EMPTY(), ...JSON.parse(raw) } : EMPTY();
  } catch {
    return EMPTY();
  }
}

export function clearStore(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // stockage indisponible : rien à effacer
  }
}

/**
 * Fusionne deux états de progression (deux appareils, ou invité + compte).
 * Idempotent : fusionner deux fois le même état ne double rien.
 *  - items   : pour chaque clé, l'entrée vue le plus récemment
 *  - streak  : celle dont le dernier jour est le plus récent ; best = max
 *  - history : par jour, l'entrée avec le plus d'exercices
 */
export function mergeStates(a, b) {
  const A = { ...EMPTY(), ...(a || {}) };
  const B = { ...EMPTY(), ...(b || {}) };

  const items = { ...A.items };
  for (const [key, entry] of Object.entries(B.items || {})) {
    const mine = items[key];
    if (!mine || (entry?.lastSeen || 0) > (mine.lastSeen || 0)) {
      items[key] = entry;
    }
  }

  const sa = A.streak || EMPTY().streak;
  const sb = B.streak || EMPTY().streak;
  const latest = (sb.lastDay || "") > (sa.lastDay || "") ? sb : sa;
  const streak = {
    ...latest,
    best: Math.max(sa.best || 0, sb.best || 0, latest.current || 0),
  };

  const byDay = new Map();
  for (const h of [...(A.history || []), ...(B.history || [])]) {
    const prev = byDay.get(h.day);
    if (!prev || (h.count || 0) > (prev.count || 0)) byDay.set(h.day, { ...h });
  }
  const history = [...byDay.values()]
    .sort((x, y) => x.day.localeCompare(y.day))
    .slice(-90);

  return { items, streak, history };
}

const dayKey = (ts = Date.now()) => new Date(ts).toISOString().slice(0, 10);

/* ───────────────── Enregistrement d'une réponse ───────────────── */

/**
 * Enregistre une réponse et replanifie l'élément avec FSRS.
 * Exception : une reconnaissance juste (QCM…) sur un élément déjà maîtrisé
 * ne bouge pas le calendrier — elle ne prouve pas qu'on sait le produire.
 *
 * @param {string} sourceKey ex. "vocab:123"
 * @param {boolean} ok
 * @param {{ easy?: boolean }} [opts] easy : exercice de reconnaissance (QCM…)
 * @returns l'entrée d'avant la réponse (null si jamais vu), pour « C'était facile »
 */
export function recordAnswer(sourceKey, ok, { easy = false } = {}) {
  if (!sourceKey) return null;
  const state = read();
  const now = Date.now();
  const raw = state.items[sourceKey] || null;
  const prev = normalizeEntry(raw, now);

  const keepSchedule = ok && easy && prev && prev.stability >= MASTERED_DAYS;
  const scheduled = keepSchedule ? prev : review(prev, ratingFor(ok, easy), now);

  write({
    ...state,
    items: {
      ...state.items,
      [sourceKey]: {
        ...scheduled,
        seen: (prev?.seen || 0) + 1,
        correct: (prev?.correct || 0) + (ok ? 1 : 0),
        wrong: (prev?.wrong || 0) + (ok ? 0 : 1),
        lastSeen: now,
      },
    },
  });
  return raw;
}

/**
 * « C'était facile » : refait la dernière révision avec la note Easy, à
 * partir de l'entrée d'avant la réponse. Les compteurs ne bougent pas.
 */
export function upgradeToEasy(sourceKey, previousEntry) {
  const state = read();
  const current = state.items[sourceKey];
  if (!current) return;
  const upgraded = review(previousEntry, Rating.Easy, Date.now());
  write({
    ...state,
    items: {
      ...state.items,
      [sourceKey]: {
        ...upgraded,
        seen: current.seen,
        correct: current.correct,
        wrong: current.wrong,
        lastSeen: current.lastSeen,
      },
    },
  });
}

/** À appeler à la fin d'une session : met à jour la série et l'historique. */
export function recordSession({ count, score }) {
  const state = read();
  const today = dayKey();
  const { streak } = state;

  let next = streak;
  if (streak.lastDay !== today) {
    const yesterday = dayKey(Date.now() - DAY);
    const current = streak.lastDay === yesterday ? streak.current + 1 : 1;
    next = {
      current,
      best: Math.max(current, streak.best || 0),
      lastDay: today,
    };
  }

  const history = [...state.history];
  const existing = history.find((h) => h.day === today);
  if (existing) {
    existing.count += count;
    existing.score += score;
  } else {
    history.push({ day: today, count, score });
  }

  write({ ...state, streak: next, history: history.slice(-90) });
}

/* ───────────────── Lecture ───────────────── */

/** Un item est « dû » quand sa date de révision FSRS est passée. */
export function isDue(entry, now = Date.now()) {
  if (!entry) return true;
  return normalizeEntry(entry, now).due <= now;
}

export function getEntry(sourceKey) {
  return read().items[sourceKey] || null;
}

/**
 * Poids de tirage d'un item pas encore dû, par palier de maîtrise :
 * plus un mot est acquis, plus il se fait rare dans les tirages aléatoires.
 */
export const NOT_DUE_WEIGHTS = { learning: 0.5, almost: 0.15, mastered: 0.03 };

/**
 * Poids de tirage d'un item (tirage pondéré, voir buildSession) :
 *  - jamais vu        → 1
 *  - dû               → 1.5 à ~3.5 selon le taux d'échec (révisions d'abord),
 *                       un peu moins si l'élément est stable
 *  - pas encore dû    → NOT_DUE_WEIGHTS[palier] (0.5 → 0.03)
 */
export function selectionWeight(sourceKey, now = Date.now(), state = read()) {
  const raw = state.items[sourceKey];
  if (!raw) return 1;
  const entry = normalizeEntry(raw, now);
  if (entry.due <= now) {
    const failRate = entry.seen ? entry.wrong / entry.seen : 0;
    return 1.5 + failRate * 2 - 0.1 * Math.min(entry.stability / 5, 4);
  }
  return NOT_DUE_WEIGHTS[tierOf(entry)] ?? 1;
}

/** Item maîtrisé et pas encore à revoir. */
export function isMasteredNotDue(sourceKey, now = Date.now(), state = read()) {
  const entry = state.items[sourceKey];
  return Boolean(entry && tierOf(entry) === "mastered" && !isDue(entry, now));
}

/**
 * Écarte la progression des mots qui n'existent plus dans la table
 * vocabulaire (doublons retirés), sans rien effacer du stockage.
 * Vocabulaire absent ou vide (chargement, hors ligne) : rien n'est écarté.
 */
export function withoutOrphans(items, vocab) {
  if (!vocab?.length) return items;
  const known = new Set(vocab.map((w) => `vocab:${w.id}`));
  return Object.fromEntries(
    Object.entries(items).filter(
      ([key]) => !key.startsWith("vocab:") || known.has(key),
    ),
  );
}

/** Items dus, triés du plus urgent (le plus raté) au moins urgent. */
export function getDueEntries(now = Date.now(), items = read().items) {
  return Object.entries(items)
    .filter(([, e]) => isDue(e, now))
    .map(([key, entry]) => ({ key, entry }))
    .sort((a, b) => {
      const failA = a.entry.seen ? a.entry.wrong / a.entry.seen : 0;
      const failB = b.entry.seen ? b.entry.wrong / b.entry.seen : 0;
      return (
        failB - failA ||
        normalizeEntry(a.entry, now).due - normalizeEntry(b.entry, now).due
      );
    });
}

export function getStats() {
  const state = read();
  const entries = Object.entries(state.items);
  const now = Date.now();

  const due = entries.filter(([, e]) => isDue(e, now)).length;
  const mastered = entries.filter(([, e]) => tierOf(e) === "mastered").length;
  const seen = entries.length;
  const totalAnswers = entries.reduce((n, [, e]) => n + e.seen, 0);
  const totalCorrect = entries.reduce((n, [, e]) => n + e.correct, 0);

  return {
    seen,
    due,
    mastered,
    accuracy: totalAnswers ? Math.round((totalCorrect / totalAnswers) * 100) : 0,
    streak: state.streak,
    today: state.history.find((h) => h.day === dayKey()) || null,
    history: state.history,
  };
}

/** Les n items les plus fragiles (plus d'échecs que de réussites d'abord). */
export function getWeak(n = 20) {
  return Object.entries(read().items)
    .filter(([, e]) => e.wrong > 0)
    .sort((a, b) => b[1].wrong / b[1].seen - a[1].wrong / a[1].seen)
    .slice(0, n)
    .map(([key]) => key);
}

export function reset() {
  write(EMPTY());
}
