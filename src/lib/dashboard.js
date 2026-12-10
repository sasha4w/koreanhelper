import { isDue } from "./progress";
import { vocabKey, vocabPrefix } from "./learnMode";
import { MASTERED_DAYS, normalizeEntry, tierOf } from "./fsrs";

/**
 * Calculs du tableau de bord « Progrès », sans dépendance à React :
 * tout part de l'état de progression (progress.js) et des tables chargées.
 */

const DAY = 24 * 60 * 60 * 1000;
const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);

export const TIERS = ["new", "learning", "almost", "mastered"];

export { tierOf };

/* ───────────────── XP et niveau ───────────────── */

/**
 * XP totale : XP figée de l'ancien système (xpBase) + XP gagnée jour par
 * jour (history[].xp : 10 par bonne réponse, 2 par erreur, bonus de série).
 * Niveau n atteint à 50·n·(n−1) XP (paliers de plus en plus longs).
 */
export function xpOf(state) {
  let xp = state.xpBase || 0;
  for (const h of state.history || []) xp += h.xp || 0;
  return xp;
}

export function levelOf(xp) {
  const level = Math.floor((1 + Math.sqrt(1 + (4 * xp) / 50)) / 2);
  const floor = 50 * level * (level - 1);
  const next = 50 * (level + 1) * level;
  return {
    level,
    xp,
    into: xp - floor,
    span: next - floor,
    pct: Math.round(((xp - floor) / (next - floor)) * 100),
  };
}

/* ───────────────── Répartitions ───────────────── */

/** Répartition par niveau de maîtrise d'une liste de clés. */
export function distribution(keys, items) {
  const counts = { new: 0, learning: 0, almost: 0, mastered: 0 };
  for (const k of keys) counts[tierOf(items[k])]++;
  return counts;
}

/**
 * Score de maîtrise 0–100 : moyenne de min(stabilité / 21 j, 1)
 * (un mot jamais vu vaut 0).
 */
export function masteryScore(keys, items) {
  if (!keys.length) return 0;
  let sum = 0;
  for (const k of keys) {
    const e = normalizeEntry(items[k]);
    if (e) sum += Math.min(e.stability / MASTERED_DAYS, 1);
  }
  return Math.round((sum / keys.length) * 100);
}

/** Progression par thème de vocabulaire, du plus avancé au moins avancé. */
export function byTheme(vocab, items, mode = "ko") {
  const groups = new Map();
  for (const w of vocab || []) {
    const theme = w.theme || "autre";
    if (!groups.has(theme)) groups.set(theme, []);
    groups.get(theme).push(vocabKey(w.id, mode));
  }
  return [...groups]
    .map(([theme, keys]) => ({
      theme,
      total: keys.length,
      seen: keys.filter((k) => items[k]).length,
      mastered: keys.filter((k) => tierOf(items[k]) === "mastered").length,
      score: masteryScore(keys, items),
    }))
    .sort((a, b) => b.score - a.score || b.seen - a.seen);
}

/* ───────────────── Activité ───────────────── */

/**
 * Grille d'activité : `weeks` colonnes de 7 jours (lundi → dimanche),
 * la dernière colonne contenant aujourd'hui.
 */
export function activityGrid(history, weeks = 15, now = Date.now()) {
  const byDay = new Map((history || []).map((h) => [h.day, h]));
  const today = new Date(now);
  const weekday = (today.getUTCDay() + 6) % 7; // lundi = 0
  const start = now - (weeks * 7 - 1 - (6 - weekday)) * DAY;
  const cells = [];
  let max = 0;
  for (let i = 0; i < weeks * 7; i++) {
    const ts = start + i * DAY;
    const day = dayKey(ts);
    const h = byDay.get(day);
    const count = h?.count || 0;
    max = Math.max(max, count);
    cells.push({ day, count, score: h?.score || 0, future: ts > now });
  }
  return { cells, max };
}

/** Intensité 0–4 d'une case (0 = rien). */
export function intensity(count, max) {
  if (!count) return 0;
  if (max <= 1) return 4;
  return Math.min(4, 1 + Math.floor((count / max) * 3.999));
}

/** Les `n` derniers jours, du plus ancien au plus récent. */
export function lastDays(history, n = 14, now = Date.now()) {
  const byDay = new Map((history || []).map((h) => [h.day, h]));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = dayKey(now - i * DAY);
    const h = byDay.get(day);
    out.push({ day, count: h?.count || 0, score: h?.score || 0, xp: h?.xp || 0 });
  }
  return out;
}

/* ───────────────── Révisions à venir ───────────────── */

export function forecast(items, now = Date.now()) {
  const out = { now: 0, tomorrow: 0, week: 0, keys: { now: [], tomorrow: [], week: [] } };
  const add = (bucket, key) => {
    out[bucket]++;
    out.keys[bucket].push(key);
  };
  for (const [key, e] of Object.entries(items || {})) {
    // Exercices écrits à la main : pas révisables à la demande, donc pas comptés.
    if (key.startsWith("exercice:")) continue;
    if (isDue(e, now)) {
      add("now", key);
      continue;
    }
    const dueAt = normalizeEntry(e, now).due;
    if (dueAt - now <= DAY) add("tomorrow", key);
    else if (dueAt - now <= 7 * DAY) add("week", key);
  }
  return out;
}

/* ───────────────── Éléments fragiles ───────────────── */

/** Les `n` éléments les plus ratés (au moins 2 vues), du pire au moins pire. */
export function weakest(items, prefix, n = 8) {
  return Object.entries(items || {})
    .filter(([k, e]) => k.startsWith(prefix) && e.seen >= 2 && e.wrong > 0)
    .map(([key, e]) => ({ key, entry: e, failRate: e.wrong / e.seen }))
    .sort(
      (a, b) =>
        b.failRate - a.failRate ||
        normalizeEntry(a.entry).stability - normalizeEntry(b.entry).stability,
    )
    .slice(0, n);
}

/* ───────────────── Badges ───────────────── */

export const BADGE_MAX_LEVEL = 5;

/**
 * Succès à 5 niveaux. Chaque famille a ses 5 paliers ; `level` compte les
 * paliers franchis, `target` est le prochain (le dernier une fois au maximum).
 * Calculés sur les éléments et le record de série, pas sur l'historique
 * (qui ne remonte pas avant la mise en place de l'XP).
 */
export function badges(state, { vocabTotal = 0, mode = "ko" } = {}) {
  const items = Object.entries(state.items || {});
  const vocab = items.filter(([k]) => k.startsWith(vocabPrefix(mode)));
  const lessons = items.filter(([k]) => /^(grammaire|verbes):/.test(k));
  const sum = (field) => items.reduce((n, [, e]) => n + (e[field] || 0), 0);
  const mastered = (list) => list.filter(([, e]) => tierOf(e) === "mastered").length;
  const flawless = items.filter(([, e]) => e.seen >= 3 && !e.wrong).length;
  const explored = vocabTotal ? Math.floor((Math.min(vocab.length, vocabTotal) / vocabTotal) * 100) : 0;

  const family = (id, label, unit, value, tiers) => {
    const level = tiers.filter((t) => value >= t).length;
    const target = tiers[Math.min(level, tiers.length - 1)];
    return { id, label, unit, value, level, target, pct: Math.min(100, Math.floor((value / target) * 100)) };
  };

  return [
    family("answers", "Marathonien", "réponses", sum("seen"), [1, 100, 500, 1000, 5000]),
    family("correct", "Dans le mille", "bonnes réponses", sum("correct"), [10, 100, 500, 1000, 3000]),
    family("streak", "Régulier", "jours d'affilée", state.streak?.best || 0, [3, 7, 14, 30, 100]),
    family("level", "Ascension", "niveau atteint", levelOf(xpOf(state)).level, [2, 5, 10, 15, 25]),
    family("seen", "Curieux", "mots rencontrés", vocab.length, [10, 50, 200, 500, 1000]),
    family("explored", "Explorateur", "% du vocabulaire vu", explored, [10, 25, 50, 75, 100]),
    family("mastered", "Dictionnaire vivant", "mots maîtrisés", mastered(vocab), [1, 10, 50, 100, 500]),
    family("lessonsSeen", "Studieux", "leçons travaillées", lessons.length, [1, 10, 30, 60, 100]),
    family("lessons", "Grammairien", "leçons maîtrisées", mastered(lessons), [1, 5, 15, 30, 60]),
    family("flawless", "Sans faute", "éléments jamais ratés (3 essais)", flawless, [1, 10, 25, 50, 100]),
  ];
}
