import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ExerciseRunner from "../components/ExerciseRunner";
import { useTables } from "../hooks/useTable";
import { useLang } from "../lib/i18n/LangProvider";
import { useLearnMode } from "../lib/LearnModeProvider";
import { itemsForMode, vocabKey } from "../lib/learnMode";
import {
  getDueEntries,
  getState,
  getStats,
  nextStreak,
  streakMultiplier,
  subscribe,
  withoutOrphans,
} from "../lib/progress";
import { buildSession } from "../lib/exercises/buildSession";
import {
  Book,
  Brain,
  Chevron,
  Clock,
  Flame,
  Pencil,
  Play,
  Puzzle,
  ChevronRight,
  Target,
  Trophy,
  Wave,
  X,
  Zap,
} from "../components/Icon";
import { levelOf, xpOf } from "../lib/dashboard";
import "./Home.css";

const TABLES = ["vocabulaire", "grammaire", "verbes", "exercices"];
const DAILY_COUNT = 15;
const DUE_VISIBLE = 40;

export default function Home() {
  const { data, loading } = useTables(TABLES);
  const { lang } = useLang();
  const { mode } = useLearnMode();
  const [stats, setStats] = useState(getStats);
  const [session, setSession] = useState(null);
  const [showDue, setShowDue] = useState(false);

  useEffect(() => subscribe(() => setStats(getStats())), []);

  // `stats` change à chaque réponse : relit l'état pour le niveau (XP).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const level = useMemo(() => levelOf(xpOf(getState())), [stats]);
  const todayXp = stats.today?.xp || 0;
  const multiplier = streakMultiplier(nextStreak(stats.streak).current);
  const bonus = multiplier.toLocaleString(lang === "en" ? "en-US" : "fr-FR");

  const daily = useMemo(() => {
    if (loading) return [];
    return buildSession({
      vocab: data.vocabulaire,
      grammaire: data.grammaire,
      verbes: data.verbes,
      dbExercices: data.exercices,
      count: DAILY_COUNT,
      mode,
    });
  }, [loading, data, mode]);

  // Résout un sourceKey ("vocab:12", "grammaire:3"…) vers un libellé lisible.
  const lookup = useMemo(() => {
    const map = new Map();
    for (const w of data.vocabulaire || [])
      map.set(
        vocabKey(w.id, mode),
        mode === "fr"
          ? { label: w.fr, sub: w.hangul }
          : { label: w.hangul, sub: lang === "en" && w.en ? w.en : w.fr, ko: true },
      );
    for (const l of data.grammaire || [])
      map.set(`grammaire:${l.id}`, {
        label: l.title,
        sub: l.description || l.formula,
        ko: true,
      });
    for (const l of data.verbes || [])
      map.set(`verbes:${l.id}`, {
        label: l.title,
        sub: l.description || l.formula,
        ko: true,
      });
    for (const e of data.exercices || [])
      map.set(`exercice:${e.id}`, { label: e.title, sub: e.tag });
    return map;
  }, [data, lang, mode]);

  // `stats` ne sert qu'à déclencher un recalcul : getState() relit
  // localStorage directement et ne référence pas `stats` lui-même.
  // Sans les exercices écrits à la main (`exercice:`) : pas révisables à la
  // demande, et exclus aussi du compteur de la page Progrès (forecast).
  const dueEntries = useMemo(
    () =>
      getDueEntries(
        Date.now(),
        itemsForMode(withoutOrphans(getState().items, data.vocabulaire), mode),
      ).filter(({ key }) => !key.startsWith("exercice:")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stats, data.vocabulaire, mode],
  );

  if (session) {
    return (
      <ExerciseRunner
        key={session[0]?.id + session.length}
        exercises={session}
        onQuit={() => setSession(null)}
        onRestart={(pool) => setSession([...pool])}
      />
    );
  }

  const wordCount = data.vocabulaire?.length || 0;

  return (
    <div className="stack loose">
      <header className="home-hero">
        <h2>
          {lang === "en" ? "Hello" : "Bonjour"} <Wave />
        </h2>
        <p className="subtitle">{lang === "en" ? "Ready for today's review?" : "Prêt·e pour ta révision du jour ?"}</p>
      </header>

      {/* Série : indicateur seul, volontairement sans allure de bouton */}
      <p className="home-streak">
        <Flame />
        <span>
          <strong>
            {stats.streak.current}{" "}
            {lang === "en" ? "day streak" : stats.streak.current > 1 ? "jours d'affilée" : "jour d'affilée"}
          </strong>
          <span>
            {stats.streak.current > 0
              ? lang === "en" ? "Keep it going!" : "Continue comme ça !"
              : lang === "en" ? "Start your streak today!" : "Lance ta série aujourd'hui !"}
          </span>
        </span>
      </p>

      {/* Deux boutons : le pied de carte annonce ce que fait le clic */}
      <div className="home-summary">
        <button
          type="button"
          className={`home-card ${showDue ? "active" : ""}`}
          onClick={() => setShowDue((v) => !v)}
          aria-expanded={showDue}
        >
          <span className="home-card-main">
            <Clock /> <strong>{dueEntries.length}</strong> {lang === "en" ? "to review" : "à réviser"}
          </span>
          <span className="home-card-action">
            {showDue
              ? lang === "en" ? "Hide list" : "Masquer la liste"
              : lang === "en" ? "Show list" : "Voir la liste"}{" "}
            <Chevron />
          </span>
        </button>
        <Link to="/progres" className="home-card">
          <span className="home-card-main home-level">
            <span className="home-level-line">
              <Zap /> {lang === "en" ? "Level" : "Niveau"} <strong>{level.level}</strong>
            </span>
            <span
              className="home-xp-bar"
              role="img"
              aria-label={
                lang === "en"
                  ? `${level.pct}% to level ${level.level + 1}`
                  : `${level.pct} % vers le niveau ${level.level + 1}`
              }
            >
              <span style={{ width: `${level.pct}%` }} />
            </span>
            <span className="home-xp-today">
              +{todayXp} XP {lang === "en" ? "today" : "aujourd'hui"}
              {multiplier > 1 && ` · bonus ×${bonus}`}
            </span>
          </span>
          <span className="home-card-action">
            {lang === "en" ? "My progress" : "Mes progrès"} <ChevronRight />
          </span>
        </Link>
      </div>

      {showDue && (
        <div className="home-due-panel">
          <div className="home-due-head">
            <h3>
              <Clock /> {lang === "en" ? "Words to review" : "Mots à réviser"}
            </h3>
            <button
              type="button"
              className="home-due-close"
              onClick={() => setShowDue(false)}
              aria-label={lang === "en" ? "Close" : "Fermer"}
            >
              <X />
            </button>
          </div>

          {dueEntries.length === 0 ? (
            <p className="empty-state">{lang === "en" ? "Nothing to review right now, great!" : "Rien à réviser pour l'instant, bravo !"}</p>
          ) : (
            <>
              <ul className="home-due-list">
                {dueEntries.slice(0, DUE_VISIBLE).map(({ key }) => {
                  const info = lookup.get(key);
                  if (!info) return null;
                  return (
                    <li key={key} className="home-due-row">
                      <span className={info.ko ? "home-due-label ko" : "home-due-label"}>
                        {info.label}
                      </span>
                      {info.sub && (
                        <span className="home-due-sub">{info.sub}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {dueEntries.length > DUE_VISIBLE && (
                <p className="home-due-more">
                  +{dueEntries.length - DUE_VISIBLE} {lang === "en" ? "others" : "autres"}
                </p>
              )}
              <Link to="/entrainement?revision=now" className="btn secondary block">
                {lang === "en" ? "Review now" : "Réviser maintenant"}
              </Link>
            </>
          )}
        </div>
      )}

      <button
        className="btn gradient block home-cta"
        onClick={() => setSession(daily)}
        disabled={loading || daily.length === 0}
      >
        {loading ? (
          lang === "en" ? "Loading…" : "Chargement…"
        ) : daily.length === 0 ? (
          lang === "en" ? "No exercises available" : "Aucun exercice disponible"
        ) : (
          <>
            <Play /> {lang === "en" ? "Today's session" : "Session du jour"} ({daily.length} {lang === "en" ? "exercises" : "exercices"})
          </>
        )}
      </button>

      {stats.today && (
        <p className="home-today">
          {/* Objectif = nombre d'exercices faits ; les réussites viennent en second. */}
          {lang === "en" ? "Today" : "Aujourd'hui"} :{" "}
          {stats.today.count >= DAILY_COUNT
            ? stats.today.count
            : `${stats.today.count}/${DAILY_COUNT}`}{" "}
          {lang === "en"
            ? `exercise${stats.today.count > 1 ? "s" : ""} · ${stats.today.score} correct`
            : `exercice${stats.today.count > 1 ? "s" : ""} · ${stats.today.score} réussi${stats.today.score > 1 ? "s" : ""}`}
          {stats.today.count >= DAILY_COUNT ? (
            <span className="home-today-done">
              <Trophy /> {lang === "en" ? "goal reached" : "objectif atteint"}
            </span>
          ) : (
            lang === "en" ? " — keep going!" : " — continue !"
          )}
        </p>
      )}

      <nav className="home-links">
        <HomeLink to="/entrainement" Icon={Target} title={lang === "en" ? "Train" : "S'entraîner"}>
          {lang === "en" ? "Choose a theme, level and exercise type" : "Choisir un thème, un niveau et un type d'exercice"}
        </HomeLink>
        <HomeLink to="/vocabulaire" Icon={Book} title={lang === "en" ? "Vocabulary" : "Vocabulaire"}>
          {wordCount ? `${wordCount} ${lang === "en" ? "words to learn" : "mots à parcourir"}` : lang === "en" ? "Browse words" : "Parcourir les mots"}
        </HomeLink>
        {mode !== "fr" && (
          <>
            <HomeLink to="/cours?type=grammaire" Icon={Puzzle} title={lang === "en" ? "Grammar" : "Grammaire"}>
              {lang === "en" ? "Particles, structures and rules" : "Particules, structures et règles"}
            </HomeLink>
            <HomeLink
              to="/cours?type=verbes"
              Icon={Book}
              title={lang === "en" ? "Verb endings" : "Terminaisons verbales"}
            >
              {lang === "en" ? "Conjugations, politeness and tenses" : "Conjugaisons, politesse et temps"}
            </HomeLink>
          </>
        )}
        <HomeLink to="/quiz" Icon={Brain} title={lang === "en" ? "Quiz by chapter" : "Quiz par chapitre"}>
          {lang === "en" ? "Review a specific chapter" : "Réviser un chapitre précis"}
        </HomeLink>
        {mode !== "fr" && (
          <HomeLink to="/exo" Icon={Pencil} title={lang === "en" ? "Written exercises" : "Exercices rédigés"}>
            {lang === "en" ? "Handwritten exercises" : "Les exercices écrits à la main"}
          </HomeLink>
        )}
      </nav>
    </div>
  );
}

function HomeLink(props) {
  const { to, Icon, title, children } = props;
  return (
    <Link to={to} className="home-link">
      <span className="home-link-icon">
        <Icon />
      </span>
      <span className="home-link-text">
        <strong>{title}</strong>
        <span>{children}</span>
      </span>
      <span className="home-link-arrow">
        <ChevronRight />
      </span>
    </Link>
  );
}
