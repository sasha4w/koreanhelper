import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTables } from "../hooks/useTable";
import { useAuth } from "../lib/auth/AuthProvider";
import { useLearnMode } from "../lib/LearnModeProvider";
import { isVocabKey, itemsForMode, vocabKey, vocabPrefix } from "../lib/learnMode";
import {
  getState,
  getStats,
  nextStreak,
  streakMultiplier,
  subscribe,
  withoutOrphans,
} from "../lib/progress";
import {
  BADGE_MAX_LEVEL,
  TIERS,
  activityGrid,
  badges,
  byTheme,
  distribution,
  forecast,
  intensity,
  lastDays,
  levelOf,
  masteryScore,
  tierOf,
  weakest,
  xpOf,
} from "../lib/dashboard";
import {
  BarChart,
  Calendar,
  Play,
  Clock,
  Cloud,
  Flame,
  Star,
  Target,
  Trophy,
  Zap,
} from "../components/Icon";
import "./Progres.css";

const TABLES = ["vocabulaire", "grammaire", "verbes"];
const DAILY_GOAL = 15;
const THEMES_VISIBLE = 8;
const TIER_PAGE_SIZE = 20;

const TIER_LABELS = {
  new: "Nouveau",
  learning: "En cours",
  almost: "Presque acquis",
  mastered: "Maîtrisé",
};

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];

const themeLabel = (t) =>
  t.replace(/_/g, " / ").replace(/^./, (c) => c.toUpperCase());

const fmtDay = (day) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

export default function Progres() {
  const { data, loading } = useTables(TABLES);
  const { user } = useAuth();
  const { mode } = useLearnMode();
  const [tick, setTick] = useState(0);
  const [allThemes, setAllThemes] = useState(false);
  // Liste dépliée dans « Maîtrise » : { row, tier } ou null (une seule à la fois).
  const [openTier, setOpenTier] = useState(null);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  // `tick` force la relecture de l'état après chaque réponse / synchro.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const state = useMemo(() => getState(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => getStats(), [tick]);
  const items = state.items;

  const vocab = data.vocabulaire;
  const lessons = useMemo(
    () =>
      mode === "fr"
        ? []
        : [
            ...(data.grammaire || []).map((l) => ({ ...l, key: `grammaire:${l.id}` })),
            ...(data.verbes || []).map((l) => ({ ...l, key: `verbes:${l.id}` })),
          ],
    [data.grammaire, data.verbes, mode],
  );

  const vocabKeys = useMemo(() => (vocab || []).map((w) => vocabKey(w.id, mode)), [vocab, mode]);
  const lessonKeys = useMemo(() => lessons.map((l) => l.key), [lessons]);
  const lookup = useMemo(() => {
    const map = new Map();
    for (const w of vocab || [])
      map.set(
        vocabKey(w.id, mode),
        mode === "fr" ? { label: w.fr, sub: w.hangul } : { label: w.hangul, sub: w.fr },
      );
    for (const l of lessons) map.set(l.key, { label: l.title, sub: l.tag || l.section });
    return map;
  }, [vocab, lessons, mode]);

  const level = levelOf(xpOf(state));
  const bonus = streakMultiplier(nextStreak(stats.streak).current);
  const vocabDist = distribution(vocabKeys, items);
  const lessonDist = distribution(lessonKeys, items);
  const vocabScore = masteryScore(vocabKeys, items);
  const lessonScore = masteryScore(lessonKeys, items);
  const grid = activityGrid(state.history);
  const days = lastDays(state.history);
  // Sans les mots retirés de la base : ni comptés, ni proposés.
  const liveItems = itemsForMode(withoutOrphans(items, vocab), mode);
  const due = forecast(liveItems);
  const themes = useMemo(() => byTheme(vocab, items, mode), [vocab, items, mode]);
  const weakWords = weakest(liveItems, vocabPrefix(mode));
  const weakLessons = [...weakest(liveItems, "grammaire:", 4), ...weakest(liveItems, "verbes:", 4)]
    .sort((a, b) => b.failRate - a.failRate)
    .slice(0, 6);
  const earned = badges(state, { vocabTotal: vocabKeys.length, mode });
  const masteryRow = (row, keys) => {
    const tier = openTier?.row === row ? openTier.tier : null;
    return {
      tier,
      onSelect: (t) => setOpenTier(t === tier ? null : { row, tier: t }),
      list: tier && (
        // `key` : changer de niveau repart de la page 1.
        <TierList key={tier} tier={tier} keys={keys.filter((k) => tierOf(items[k]) === tier)} lookup={lookup} />
      ),
    };
  };
  const todayCount = stats.today?.count || 0;

  if (loading) return <div className="loader">Chargement…</div>;

  return (
    <div className="stack loose progres">
      {/* ── En-tête : niveau et XP ── */}
      <section className="pg-hero">
        <div className="pg-hero-level">
          <Ring pct={level.pct} size={108} stroke={10} tone="light">
            <span className="pg-level-num">{level.level}</span>
            <span className="pg-level-cap">niveau</span>
          </Ring>
        </div>
        <div className="pg-hero-text">
          <h2>Ta progression</h2>
          <p className="pg-xp">
            <Zap /> <strong>{level.xp.toLocaleString("fr-FR")}</strong> XP
          </p>
          <div className="pg-xp-bar" role="img" aria-label={`${level.pct} % vers le niveau ${level.level + 1}`}>
            <span style={{ "--w": `${level.pct}%` }} />
          </div>
          <p className="pg-xp-next">
            Encore {(level.span - level.into).toLocaleString("fr-FR")} XP avant le niveau {level.level + 1}
          </p>
          <p className="pg-xp-rule">
            10 XP par bonne réponse · 1 XP par erreur · bonus de série ×
            {bonus.toLocaleString("fr-FR")} aujourd'hui
          </p>
        </div>
        {!user && (
          <Link to="/compte" className="pg-hero-sync">
            <Cloud /> Connecte-toi pour sauvegarder
          </Link>
        )}
      </section>

      {/* ── Tuiles clés ── */}
      <section className="pg-kpis">
        <Kpi Icon={Flame} tone="rose" value={stats.streak.current} label="jours d'affilée" sub={`record : ${stats.streak.best || 0}`} />
        <div className="pg-kpi">
          <Ring pct={Math.min(100, Math.round((todayCount / DAILY_GOAL) * 100))} size={56} stroke={6}>
            <Target />
          </Ring>
          <span className="pg-kpi-value">
            {todayCount}
            <small>/{DAILY_GOAL}</small>
          </span>
          <span className="pg-kpi-label">exercices aujourd'hui</span>
        </div>
        <Kpi Icon={Star} tone="amber" value={stats.seen ? `${stats.accuracy} %` : "—"} label="de réussite" />
        <Kpi Icon={Clock} tone="teal" value={due.now} label="à réviser" sub={`demain : ${due.tomorrow}`} />
      </section>

      {/* ── Maîtrise ── */}
      <section className="pg-card">
        <h3>
          <BarChart /> Maîtrise
        </h3>
        <MasteryRow title="Vocabulaire" score={vocabScore} dist={vocabDist} {...masteryRow("vocab", vocabKeys)} />
        {mode !== "fr" && (
          <MasteryRow title="Grammaire & terminaisons" score={lessonScore} dist={lessonDist} {...masteryRow("lessons", lessonKeys)} />
        )}
        <ul className="pg-legend">
          {TIERS.map((t) => (
            <li key={t}>
              <span className={`pg-dot tier-${t}`} /> {TIER_LABELS[t]}
            </li>
          ))}
        </ul>
        <details className="pg-rules">
          <summary>Comment ça marche ?</summary>
          <ul>
            <li>
              <strong>Nouveau</strong> : jamais rencontré. <strong>En cours</strong> : vient d'être appris ou
              raté, revient vite. <strong>Presque acquis</strong> : retenu quelques jours à quelques semaines.{" "}
              <strong>Maîtrisé</strong> : retenu au moins 3 semaines, seulement un rappel de temps en temps.
            </li>
            <li>
              Chaque réponse recalcule la date de la prochaine révision (algorithme FSRS) : une bonne réponse
              allonge l'intervalle, une erreur fait revenir l'élément rapidement.
            </li>
            <li>
              QCM, associations et remises en ordre comptent comme une réussite « difficile » : l'intervalle
              grandit moins vite, et ils ne font plus bouger un élément maîtrisé.
            </li>
            <li>Après une réponse écrite juste, « C'était facile » allonge encore l'intervalle.</li>
            <li>Les éléments maîtrisés font au plus 10 % d'une session.</li>
            <li>
              XP : 10 par bonne réponse, 1 par erreur, rien avec indice. Bonus de série : +10 % par jour
              d'affilée, jusqu'à +50 %. Passer au niveau suivant coûte 100 × le niveau actuel.
            </li>
          </ul>
        </details>
      </section>

      {/* ── Activité ── */}
      <section className="pg-card">
        <h3>
          <Calendar /> Activité
        </h3>
        <div className="pg-heatmap-wrap">
          <div className="pg-weekdays" aria-hidden="true">
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{i % 2 === 0 ? d : ""}</span>
            ))}
          </div>
          <div className="pg-heatmap" role="img" aria-label="Exercices par jour sur les 15 dernières semaines">
            {grid.cells.map((c, i) => (
              <span
                key={c.day}
                className={`pg-cell lv-${c.future ? "x" : intensity(c.count, grid.max)}`}
                style={{ "--i": i }}
                data-tip={c.future ? undefined : `${fmtDay(c.day)} : ${c.count ? `${c.count} exercices, ${c.score} justes` : "aucun exercice"}`}
              />
            ))}
          </div>
        </div>
        <div className="pg-scale" aria-hidden="true">
          moins
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className={`pg-cell lv-${l}`} />
          ))}
          plus
        </div>

        <h4>Exercices, 14 derniers jours</h4>
        <Bars days={days} />
        <h4>XP gagnée, 14 derniers jours</h4>
        <Bars days={days} metric="xp" />
      </section>

      {/* ── Révisions à venir ── */}
      <section className="pg-card">
        <h3>
          <Clock /> Mes révisions
        </h3>
        <p className="pg-note pg-forecast-help">
          Mots et leçons à revoir, selon le moment prévu. Touche une case pour lancer une session (longueur réglée dans « S'entraîner »).
        </p>
        <div className="pg-forecast">
          <Forecast label="À revoir maintenant" keys={due.keys.now} tone="now" bucket="now" />
          <Forecast label="Prévus d'ici demain" keys={due.keys.tomorrow} tone="soon" bucket="tomorrow" />
          <Forecast label="Prévus cette semaine" keys={due.keys.week} tone="later" bucket="week" />
        </div>
      </section>

      {/* ── Thèmes ── */}
      <section className="pg-card">
        <h3>
          <Star /> Par thème
        </h3>
        <ul className="pg-themes">
          {(allThemes ? themes : themes.slice(0, THEMES_VISIBLE)).map((t, i) => (
            <li key={t.theme}>
              <Link to={`/entrainement?theme=${encodeURIComponent(t.theme)}`} className="pg-theme">
                <span className="pg-theme-name">{themeLabel(t.theme)}</span>
                <span className="pg-theme-track">
                  <span style={{ "--w": `${t.score}%`, "--d": `${i * 40}ms` }} />
                </span>
                <span className="pg-theme-num">
                  {t.mastered}/{t.total}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {themes.length > THEMES_VISIBLE && (
          <button type="button" className="btn ghost block pg-more" onClick={() => setAllThemes((v) => !v)}>
            {allThemes ? "Réduire" : `Voir les ${themes.length} thèmes`}
          </button>
        )}
        <p className="pg-note">Barre : maîtrise moyenne du thème · chiffre : mots maîtrisés / total. Clique pour t'entraîner.</p>
      </section>

      {/* ── Points faibles ── */}
      <section className="pg-two">
        <WeakList title="Mots à retravailler" list={weakWords} lookup={lookup} ko />
        {mode !== "fr" && <WeakList title="Grammaire à retravailler" list={weakLessons} lookup={lookup} ko />}
      </section>

      {/* ── Badges ── */}
      <section className="pg-card">
        <h3>
          <Trophy /> Succès{" "}
          <small>
            {earned.reduce((n, b) => n + b.level, 0)}/{earned.length * BADGE_MAX_LEVEL} niveaux
          </small>
        </h3>
        <ul className="pg-badges">
          {earned.map((b) => (
            <li key={b.id} className={`lvl-${b.level}`}>
              <span className="pg-badge-icon">
                <Trophy filled={b.level > 0} />
              </span>
              <span className="pg-badge-label">{b.label}</span>
              <span className="pg-badge-level">
                {b.level === BADGE_MAX_LEVEL ? "Niveau max" : `Niveau ${b.level}/${BADGE_MAX_LEVEL}`}
              </span>
              <span className="pg-badge-track" aria-hidden="true">
                <span style={{ "--w": `${b.pct}%` }} />
              </span>
              <span className="pg-badge-hint">
                {b.value.toLocaleString("fr-FR")} / {b.target.toLocaleString("fr-FR")} {b.unit}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ───────────────── Composants ───────────────── */

function Ring({ pct, size = 64, stroke = 8, tone, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className={`pg-ring ${tone || ""}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="pg-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="pg-ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={c}
          style={{ "--c": c, "--off": c * (1 - pct / 100) }}
        />
      </svg>
      <span className="pg-ring-inner">{children}</span>
    </span>
  );
}

function Kpi(props) {
  const { Icon, tone, value, label, sub } = props;
  return (
    <div className="pg-kpi">
      <span className={`pg-kpi-icon tone-${tone}`}>
        <Icon />
      </span>
      <span className="pg-kpi-value">{value}</span>
      <span className="pg-kpi-label">{label}</span>
      {sub && <span className="pg-kpi-sub">{sub}</span>}
    </div>
  );
}

function MasteryRow({ title, score, dist, tier, onSelect, list }) {
  return (
    <div className="pg-mastery">
      <div className="pg-mastery-head">
        <strong>{title}</strong>
        <span className="pg-mastery-score">{score} %</span>
      </div>
      {/* Segments : raccourci souris / tactile ; au clavier, les compteurs dessous. */}
      <div className="pg-stack" aria-hidden="true">
        {TIERS.map((t) =>
          dist[t] ? (
            <button
              key={t}
              type="button"
              tabIndex={-1}
              className={`tier-${t}`}
              style={{ flexGrow: dist[t] }}
              title={TIER_LABELS[t]}
              onClick={() => onSelect(t)}
            />
          ) : null,
        )}
      </div>
      <div className="pg-mastery-counts">
        {TIERS.map((t) => (
          <button
            key={t}
            type="button"
            disabled={!dist[t]}
            aria-expanded={tier === t}
            aria-label={`${TIER_LABELS[t]} : ${dist[t]}`}
            onClick={() => onSelect(t)}
          >
            <span className={`pg-dot tier-${t}`} /> {dist[t]}
          </button>
        ))}
      </div>
      {list}
    </div>
  );
}

/** Éléments d'un niveau de maîtrise, paginés. */
function TierList({ tier, keys, lookup }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(keys.length / TIER_PAGE_SIZE));
  // La liste peut rétrécir (synchro) : on reste dans les bornes.
  const current = Math.min(page, pages - 1);
  return (
    <div className="pg-tier">
      <h4>
        <span className={`pg-dot tier-${tier}`} /> {TIER_LABELS[tier]} ({keys.length})
      </h4>
      <ul className="pg-weak">
        {keys.slice(current * TIER_PAGE_SIZE, (current + 1) * TIER_PAGE_SIZE).map((key) => {
          const info = lookup.get(key);
          return (
            <li key={key}>
              <span className="ko">{info.label}</span>
              <span className="pg-weak-sub">{info.sub}</span>
            </li>
          );
        })}
      </ul>
      {pages > 1 && (
        <div className="pg-pager">
          <button type="button" className="btn ghost" disabled={current === 0} onClick={() => setPage(current - 1)}>
            Précédent
          </button>
          <span>
            page {current + 1} / {pages}
          </span>
          <button type="button" className="btn ghost" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
            Suivant
          </button>
        </div>
      )}
    </div>
  );
}

function Bars({ days, metric = "count" }) {
  const value = (d) => (metric === "xp" ? d.xp : d.count);
  const max = Math.max(1, ...days.map(value));
  const label =
    metric === "xp" ? "XP gagnée par jour, 14 derniers jours" : "Exercices par jour, 14 derniers jours";
  const tip = (d) =>
    metric === "xp"
      ? `${fmtDay(d.day)} : ${d.xp} XP`
      : `${fmtDay(d.day)} : ${d.count} exercices${d.count ? `, ${Math.round((d.score / d.count) * 100)} % justes` : ""}`;
  return (
    <div className="pg-bars" role="img" aria-label={label}>
      {days.map((d, i) => (
        <div key={d.day} className="pg-bar" data-tip={tip(d)}>
          <span className="pg-bar-col">
            <span
              className={value(d) ? "" : "empty"}
              style={{ "--h": `${(value(d) / max) * 100}%`, "--d": `${i * 30}ms` }}
            />
          </span>
          <span className="pg-bar-day">{new Date(`${d.day}T12:00:00Z`).getUTCDate()}</span>
        </div>
      ))}
    </div>
  );
}

const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Tuile cliquable : lance une révision des éléments de la période. */
function Forecast({ label, keys, tone, bucket }) {
  const words = keys.filter(isVocabKey).length;
  const lessons = keys.length - words;
  const Tag = keys.length ? Link : "div";
  return (
    <Tag
      to={keys.length ? `/entrainement?revision=${bucket}` : undefined}
      className={`pg-fc ${tone}`}
    >
      <span className="pg-fc-label">{label}</span>
      <span className="pg-fc-value">{plural(words, "mot")}</span>
      {lessons > 0 && <span className="pg-fc-sub">+ {plural(lessons, "leçon")}</span>}
      <span className="pg-fc-action">
        {keys.length ? (
          <>
            <Play /> Réviser
          </>
        ) : (
          "Rien à revoir"
        )}
      </span>
    </Tag>
  );
}

function WeakList({ title, list, lookup, ko }) {
  return (
    <div className="pg-card">
      <h3>{title}</h3>
      {list.length === 0 ? (
        <p className="pg-note">Rien à signaler pour l'instant.</p>
      ) : (
        <ul className="pg-weak">
          {list.map(({ key, failRate }) => {
            const info = lookup.get(key);
            if (!info) return null;
            return (
              <li key={key}>
                <span className={ko ? "ko" : ""}>{info.label}</span>
                <span className="pg-weak-sub">{info.sub}</span>
                <span className="pg-weak-rate" data-tip="Part de réponses fausses">
                  {Math.round(failRate * 100)} %
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link to="/entrainement" className="btn secondary block">
        Réviser
      </Link>
    </div>
  );
}
