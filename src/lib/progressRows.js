import { fromLeitner, legacyBox, normalizeEntry } from "./fsrs";

/**
 * Conversion entre l'état de progression local (progress.js) et les lignes
 * Supabase (user_progress_items, user_stats, user_history). Sans dépendance
 * réseau : testable hors navigateur.
 */

export function emptySnapshot() {
  return { items: new Map(), history: new Map(), stats: "" };
}

const ITEM_FIELDS = [
  "seen", "correct", "wrong", "lastSeen",
  "due", "stability", "difficulty", "reps", "lapses", "state", "learningSteps", "lastReview",
];
// Signature calculée sur l'entrée telle que stockée (une ancienne entrée
// `box` garde sa signature tant qu'elle n'est pas révisée).
const itemSig = (e) => [...ITEM_FIELDS, "box"].map((f) => e[f] ?? "").join("|");
// xpBy trié : jsonb ne garde pas l'ordre des clés.
const partsSig = (by) =>
  Object.entries(by || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, v]) => `${d}:${v}`)
    .join(",");
const histSig = (h) => `${h.count}|${h.score}|${h.xp || 0}|${partsSig(h.xpBy)}`;
const statsSig = (state) => {
  const s = state.streak;
  return `${s?.current || 0}|${s?.best || 0}|${s?.lastDay || ""}|${state.xpBase || 0}`;
};

const ms = (v) => (v ? new Date(v).getTime() : null);

/** Lignes Supabase → état au format de progress.js. */
export function rowsToState({ items = [], stats = null, history = [] }) {
  const state = { items: {}, streak: { current: 0, best: 0, lastDay: null }, history: [] };
  for (const r of items) {
    const base = { seen: r.seen, correct: r.correct, wrong: r.wrong, lastSeen: ms(r.last_seen) };
    // Ligne pas encore convertie (migration FSRS pas lancée) : règle Leitner → FSRS
    state.items[r.item_key] =
      r.stability == null
        ? fromLeitner({ ...base, box: r.box })
        : {
            ...base,
            due: ms(r.due),
            stability: r.stability,
            difficulty: r.difficulty,
            reps: r.reps,
            lapses: r.lapses,
            state: r.state,
            learningSteps: r.learning_steps ?? 0,
            lastReview: ms(r.last_review),
          };
  }
  if (stats) {
    state.streak = {
      current: stats.streak_current,
      best: stats.streak_best,
      lastDay: stats.last_day,
    };
    if (stats.xp_base != null) state.xpBase = stats.xp_base;
  }
  state.history = history
    .map((h) => {
      const row = { day: h.day, count: h.count, score: h.score, xp: h.xp || 0 };
      if (h.xp_by && Object.keys(h.xp_by).length) row.xpBy = h.xp_by;
      return row;
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  return state;
}

/** Ce qui diffère entre l'état local et ce que le serveur a déjà. */
export function diffForServer(state, snapshot) {
  const items = [];
  for (const [key, e] of Object.entries(state.items || {})) {
    if (snapshot.items.get(key) === itemSig(e)) continue;
    const n = normalizeEntry(e);
    items.push({
      key,
      box: legacyBox(n),
      seen: n.seen,
      correct: n.correct,
      wrong: n.wrong,
      lastSeen: n.lastSeen,
      due: n.due,
      stability: n.stability,
      difficulty: n.difficulty,
      reps: n.reps,
      lapses: n.lapses,
      state: n.state,
      learningSteps: n.learningSteps ?? 0,
      lastReview: n.lastReview,
    });
  }
  const history = (state.history || []).filter(
    (h) => snapshot.history.get(h.day) !== histSig(h),
  );
  const stats =
    statsSig(state) !== snapshot.stats
      ? { ...state.streak, xpBase: state.xpBase || 0 }
      : null;
  return { items, history, stats };
}

export function snapshotOf(state) {
  const snap = emptySnapshot();
  for (const [k, e] of Object.entries(state.items || {})) snap.items.set(k, itemSig(e));
  for (const h of state.history || []) snap.history.set(h.day, histSig(h));
  snap.stats = statsSig(state);
  return snap;
}
