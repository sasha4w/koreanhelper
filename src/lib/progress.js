import {
  Rating,
  normalizeEntry,
  ratingFor,
  review,
  tierOf,
} from "./fsrs";
import { isVocabKey, vocabKey } from "./learnMode";

/**
 * Progression locale (localStorage) — répétition espacée FSRS (voir fsrs.js).
 * Tout est enveloppé dans des try/catch : navigation privée, quota plein
 * ou stockage désactivé ne doivent jamais casser une session de révision.
 */

/** Clé de l'invité (sans compte). Un compte a sa propre clé, voir switchStore. */
export const GUEST_KEY = "kh:progress:v1";
let KEY = GUEST_KEY;
const DAY = 24 * 60 * 60 * 1000;

/** XP brute gagnée depuis la dernière fin de session (pas stockée). */
let sessionXp = 0;
export const XP_CORRECT = 10;
export const XP_WRONG = 1; // réponse fausse ou « Je ne sais pas »

/**
 * Identifiant de cet appareil (jamais synchronisé). L'XP du jour est rangée
 * par appareil (`xpBy`) : deux appareils le même jour s'additionnent, et une
 * fusion répétée ne double rien (max par appareil, puis somme).
 */
const DEVICE_KEY = "kh:device";
let device = null;
function deviceId() {
  if (device) return device;
  try {
    device = localStorage.getItem(DEVICE_KEY);
  } catch {
    /* stockage indisponible */
  }
  if (!device) {
    device = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    try {
      localStorage.setItem(DEVICE_KEY, device);
    } catch {
      /* stockage indisponible : identifiant valable le temps de l'onglet */
    }
  }
  return device;
}

/** XP d'un jour par appareil. Une entrée sans détail compte comme un appareil « _ ». */
export function xpParts(h) {
  if (h?.xpBy && typeof h.xpBy === "object") return h.xpBy;
  return typeof h?.xp === "number" && h.xp > 0 ? { _: h.xp } : {};
}
const sumParts = (parts) => Object.values(parts).reduce((t, v) => t + (v || 0), 0);

/** Ajoute de l'XP à la part de cet appareil pour le jour `h`. */
function addDayXp(h, xp) {
  const xpBy = { ...xpParts(h) };
  const d = deviceId();
  xpBy[d] = (xpBy[d] || 0) + xp;
  return { ...h, xpBy, xp: sumParts(xpBy) };
}

/**
 * XP de l'ancienne formule (10 par bonne réponse, +25 par élément maîtrisé).
 * Sert une seule fois, pour figer `xpBase` d'un état qui n'en a pas encore :
 * personne ne perd de niveau au passage au nouveau système.
 */
export function legacyXp(items) {
  let xp = 0;
  for (const e of Object.values(items || {})) {
    xp += (e.correct || 0) * XP_CORRECT;
    if (tierOf(e) === "mastered") xp += 25;
  }
  return xp;
}

/**
 * Fige xpBase si elle manque. Seul un état d'avant le nouveau système (aucune
 * entrée d'historique avec un `xp`) reçoit l'ancienne XP : un état récent sans
 * xpBase (ex. serveur) aurait sinon une base gonflée par ses réponses déjà
 * comptées dans l'historique, et max() la rendrait permanente.
 */
function withXpBase(state) {
  if (state.xpBase != null) return state;
  const migrated = (state.history || []).some((h) => typeof h?.xp === "number");
  return { ...state, xpBase: migrated ? 0 : legacyXp(state.items) };
}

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
    memory = withXpBase(raw ? { ...EMPTY(), ...JSON.parse(raw) } : EMPTY());
  } catch {
    memory = withXpBase(EMPTY());
  }
  return memory;
}

function write(state) {
  memory = withXpBase(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // stockage plein ou refusé : on garde l'état en mémoire pour la session
  }
  listeners.forEach((fn) => fn(memory));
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
  sessionXp = 0;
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
    return withXpBase(raw ? { ...EMPTY(), ...JSON.parse(raw) } : EMPTY());
  } catch {
    return withXpBase(EMPTY());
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
 *  - history : par jour, l'entrée avec le plus d'exercices ; l'XP est
 *              fusionnée par appareil (max), puis additionnée
 *  - xpBase  : la plus grande
 */
export function mergeStates(a, b) {
  const A = withXpBase({ ...EMPTY(), ...(a || {}) });
  const B = withXpBase({ ...EMPTY(), ...(b || {}) });

  const items = { ...A.items };
  for (const [key, entry] of Object.entries(B.items || {})) {
    const mine = items[key];
    const newer = (entry?.lastSeen || 0) > (mine?.lastSeen || 0);
    // Égalité : une entrée FSRS l'emporte sur une ancienne entrée Leitner
    // (sinon la signature locale ne colle jamais au serveur et tout est renvoyé).
    const upgrade =
      (entry?.lastSeen || 0) === (mine?.lastSeen || 0) &&
      mine?.stability == null &&
      entry?.stability != null;
    if (!mine || newer || upgrade) {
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
    if (!prev) {
      byDay.set(h.day, { ...h });
      continue;
    }
    const winner = (h.count || 0) > (prev.count || 0) ? { ...h } : prev;
    if (typeof prev.xp === "number" || typeof h.xp === "number") {
      const xpBy = { ...xpParts(prev) };
      for (const [d, v] of Object.entries(xpParts(h))) {
        xpBy[d] = Math.max(xpBy[d] || 0, v || 0);
      }
      winner.xp = sumParts(xpBy);
      if (Object.keys(xpBy).length) winner.xpBy = xpBy;
      else delete winner.xpBy;
    }
    byDay.set(h.day, winner);
  }
  const history = [...byDay.values()].sort((x, y) => x.day.localeCompare(y.day));

  return { items, streak, history, xpBase: Math.max(A.xpBase, B.xpBase) };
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
 * @param {{ easy?: boolean, verdict?: string }} [opts] easy : exercice de reconnaissance (QCM…) ;
 *   verdict : verdict de gradeFr, prioritaire sur easy pour la note FSRS
 * @returns l'entrée d'avant la réponse (null si jamais vu), pour « C'était facile »
 */
export function recordAnswer(sourceKey, ok, { easy = false, verdict } = {}) {
  if (!sourceKey) return null;
  const state = read();
  const now = Date.now();
  const raw = state.items[sourceKey] || null;
  const prev = normalizeEntry(raw, now);

  const keepSchedule = ok && easy && prev && tierOf(prev) === "mastered";
  const scheduled = keepSchedule
    ? prev
    : review(prev, ratingFor(ok, easy, verdict), now);

  sessionXp += ok ? XP_CORRECT : XP_WRONG;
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

/** Série telle qu'elle sera après une session aujourd'hui. */
export function nextStreak(streak, now = Date.now()) {
  const today = dayKey(now);
  if (streak?.lastDay === today) return streak;
  const yesterday = dayKey(now - DAY);
  const current = streak?.lastDay === yesterday ? (streak.current || 0) + 1 : 1;
  return { current, best: Math.max(current, streak?.best || 0), lastDay: today };
}

/** Bonus de série : +10 % par jour d'affilée, plafonné à +50 %. */
export function streakMultiplier(days) {
  return Math.round((1 + Math.min(Math.max(days || 0, 0), 5) * 0.1) * 10) / 10;
}

/**
 * À appeler à la fin d'une session : met à jour la série, puis ajoute l'XP
 * de la session (avec le bonus de série du jour) à l'historique.
 * @returns {{ xp: number, base: number, multiplier: number }}
 */
export function recordSession({ count, score }) {
  const state = read();
  const now = Date.now();
  const today = dayKey(now);
  const streak = nextStreak(state.streak, now);
  const multiplier = streakMultiplier(streak.current);
  const base = sessionXp;
  const xp = Math.round(base * multiplier);
  sessionXp = 0;

  let found = false;
  const history = state.history.map((h) => {
    if (h.day !== today) return h;
    found = true;
    return addDayXp({ ...h, count: h.count + count, score: h.score + score }, xp);
  });
  if (!found) history.push(addDayXp({ day: today, count, score }, xp));

  write({ ...state, streak, history });
  return { xp, base, multiplier };
}

/**
 * Session abandonnée (on quitte avant la fin) : l'XP brute déjà gagnée est
 * créditée au jour, sans bonus de série ni changement de compteur/série.
 * Sans effet s'il n'y a rien à créditer (donc sûr à appeler deux fois).
 */
export function abandonSession() {
  if (!sessionXp) return;
  const state = read();
  const today = dayKey();
  const xp = sessionXp;
  sessionXp = 0;

  let found = false;
  const history = state.history.map((h) => {
    if (h.day !== today) return h;
    found = true;
    return addDayXp(h, xp);
  });
  if (!found) history.push(addDayXp({ day: today, count: 0, score: 0 }, xp));

  write({ ...state, history });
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
 * Traite les mots des deux modes (vocab: et vocab_fr:).
 */
export function withoutOrphans(items, vocab) {
  if (!vocab?.length) return items;
  const known = new Set(
    vocab.flatMap((w) => [vocabKey(w.id, "ko"), vocabKey(w.id, "fr")]),
  );
  return Object.fromEntries(
    Object.entries(items).filter(([key]) => !isVocabKey(key) || known.has(key)),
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
  sessionXp = 0;
  write(EMPTY());
}
