import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ExerciseRunner from "../components/ExerciseRunner";
import ChipList from "../components/ChipList";
import { Target } from "../components/Icon";
import { useTables } from "../hooks/useTable";
import { deriveLevels } from "../lib/levels";
import {
  ALL_KINDS,
  availableThemes,
  buildSession,
  kindsForMode,
} from "../lib/exercises/buildSession";
import {
  DEFAULT_KIND_ICON,
  KIND_ICONS,
  KIND_LABELS,
  KINDS_NEEDING_IME,
} from "../lib/constants";
import { forecast } from "../lib/dashboard";
import { getState } from "../lib/progress";
import { useLearnMode } from "../lib/LearnModeProvider";
import { itemsForMode } from "../lib/learnMode";
import { themeLabel } from "../lib/themes";
import "./Entrainement.css";

const TABLES = ["vocabulaire", "grammaire", "verbes", "exercices"];
const DB_KINDS = ["db-qcm", "db-blanks"];
const KO_SELECTABLE_KINDS = [...ALL_KINDS, ...DB_KINDS];
const LENGTHS = [10, 15, 25, 40];
const REVISION_LABELS = {
  now: "Maintenant",
  tomorrow: "D'ici demain",
  week: "Cette semaine",
};

/**
 * Types cochables dans un mode (pas d'exercices de la base en français).
 * Un type sans libellé n'a pas encore de générateur : on ne l'affiche pas.
 */
function selectableKinds(mode) {
  return mode === "fr"
    ? kindsForMode("fr").filter((k) => KIND_LABELS[k])
    : KO_SELECTABLE_KINDS;
}

/** Préférences séparées par langue apprise. */
function storageKey(mode) {
  return mode === "fr" ? "kh:prefs:fr:v1" : "kh:prefs:v1";
}

function loadPrefs(mode) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(mode))) || {};
  } catch {
    return {};
  }
}

function savePrefs(mode, prefs) {
  try {
    localStorage.setItem(storageKey(mode), JSON.stringify(prefs));
  } catch {
    // stockage indisponible : les préférences ne survivront pas au rechargement
  }
}

/** Choix enregistré, plus les types apparus depuis (cochés par défaut). */
function initialKinds(prefs, selectable) {
  if (!prefs.kinds) return new Set(selectable);
  const known =
    prefs.known || selectable.filter((k) => !k.startsWith("listen-"));
  return new Set([
    ...prefs.kinds.filter((k) => selectable.includes(k)),
    ...selectable.filter((k) => !known.includes(k)),
  ]);
}

export default function Entrainement() {
  const { data, loading, error } = useTables(TABLES);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { mode } = useLearnMode();
  const selectable = selectableKinds(mode);
  const prefs = useMemo(() => loadPrefs(mode), [mode]);

  // Références stables fournies par le store : utilisables en dépendances.
  const {
    vocabulaire: vocab,
    grammaire,
    verbes,
    exercices: dbExercices,
  } = data;

  const levels = useMemo(
    () => deriveLevels(vocab, grammaire, verbes),
    [vocab, grammaire, verbes],
  );

  const [rawLevel, setLevel] = useState(params.get("level") || "all");
  const [theme, setTheme] = useState(params.get("theme") || "all");
  const [kinds, setKinds] = useState(() => initialKinds(prefs, selectable));
  const [count, setCount] = useState(prefs.count || 15);
  const [session, setSession] = useState(null);
  const [autoStarted, setAutoStarted] = useState(false);

  // Un niveau absent des données retombe sur « Tous » — pas besoin d'effet.
  const level = levels.includes(rawLevel) ? rawLevel : "all";

  const chapitre = params.get("chapitre");
  const partie = params.get("partie");

  // Révision ciblée depuis la page Progrès (?revision=now|tomorrow|week).
  const rawRevision = params.get("revision");
  const revision = Object.hasOwn(REVISION_LABELS, rawRevision) ? rawRevision : null;
  // Figé à l'arrivée : la liste ne doit pas bouger pendant la session.
  const revisionKeys = useMemo(
    () => (revision ? new Set(forecast(itemsForMode(getState().items, mode)).keys[revision]) : null),
    [revision, mode],
  );

  const themes = useMemo(() => availableThemes(vocab, level), [vocab, level]);

  const filters = useMemo(
    () => ({
      level,
      theme: revision ? "all" : theme,
      chapitre: chapitre != null ? Number(chapitre) : null,
      partie: partie != null ? Number(partie) : null,
      keys: revisionKeys,
    }),
    [level, theme, chapitre, partie, revision, revisionKeys],
  );

  const toggleKind = (kind) => {
    setKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      savePrefs(mode, { ...loadPrefs(mode), kinds: [...next], known: selectable });
      return next;
    });
  };

  /** Coche ou décoche tous les types d'un coup. */
  const setAllKinds = (on) => {
    const next = new Set(on ? selectable : []);
    savePrefs(mode, { ...loadPrefs(mode), kinds: [...next], known: selectable });
    setKinds(next);
  };

  const start = (overrides = {}) => {
    const exercises = buildSession({
      vocab,
      grammaire,
      verbes,
      dbExercices,
      filters,
      kinds: [...kinds],
      count,
      mode,
      ...overrides,
    });
    savePrefs(mode, {
      ...loadPrefs(mode),
      kinds: [...kinds],
      known: selectable,
      count,
    });
    if (exercises.length) setSession(exercises);
  };

  const preview = useMemo(() => {
    if (loading || session) return 0;
    return buildSession({
      vocab,
      grammaire,
      verbes,
      dbExercices,
      filters,
      kinds: [...kinds],
      count,
      mode,
      useProgress: false,
      seed: 1,
    }).length;
  }, [
    loading,
    session,
    vocab,
    grammaire,
    verbes,
    dbExercices,
    filters,
    kinds,
    count,
    mode,
  ]);

  // Une révision démarre dès l'arrivée, sans passer par les réglages. Si aucun
  // exercice n'est possible, la page de réglages s'affiche normalement.
  if (revision && !autoStarted && !loading && !error) {
    setAutoStarted(true);
    start();
  }

  if (loading) return <div className="loader">Chargement…</div>;
  if (error)
    return <p className="empty-state">Impossible de charger les données.</p>;

  if (session) {
    return (
      <ExerciseRunner
        key={session[0]?.id + session.length}
        exercises={session}
        onQuit={() => (revision ? navigate("/progres") : setSession(null))}
        onRestart={(pool) => setSession([...pool])}
      />
    );
  }

  const chapterLabel =
    chapitre != null ? `Chapitre ${chapitre} · Partie ${partie}` : null;
  const scopeLabel = revision
    ? `Révision : ${REVISION_LABELS[revision]}`
    : chapterLabel;

  return (
    <div className="stack loose">
      <header className="tr-hero">
        <span className="tr-hero-icon">
          <Target />
        </span>
        <h2>S'entraîner</h2>
        <p className="subtitle">
          Les exercices sont générés à partir de ton vocabulaire et de tes cours.
        </p>
      </header>

      {scopeLabel && (
        <div className="tr-scope">
          <span>Ciblé sur : {scopeLabel}</span>
          <button
            className="chip"
            onClick={() => {
              params.delete("chapitre");
              params.delete("partie");
              params.delete("revision");
              setParams(params, { replace: true });
            }}
          >
            Retirer
          </button>
        </div>
      )}

      {/* Niveau */}
      <section className="tr-block">
        <h3 className="tr-label">Niveau</h3>
        <ChipList
          options={[
            { value: "all", label: "Tous" },
            ...levels.map((l) => ({ value: l, label: `Niveau ${l}` })),
          ]}
          value={level}
          onChange={setLevel}
        />
      </section>

      {/* Thème */}
      {themes.length > 1 && !scopeLabel && (
        <section className="tr-block">
          <h3 className="tr-label">Thème</h3>
          <ChipList
            options={[
              { value: "all", label: "Tous" },
              ...themes.map((t) => ({ value: t, label: themeLabel(t) })),
            ]}
            value={theme}
            onChange={setTheme}
            variant="accent"
          />
        </section>
      )}

      {/* Types d'exercices */}
      <section className="tr-block">
        <h3 className="tr-label">
          Types d'exercices
          {mode !== "fr" && (
            <span className="tr-note">
              Décoche « Écrire en coréen » si tu n'as pas de clavier 한글.
            </span>
          )}
        </h3>
        <div className="tr-kinds-bulk">
          <button
            type="button"
            className="btn ghost"
            onClick={() => setAllKinds(true)}
            disabled={kinds.size === selectable.length}
          >
            Tout sélectionner
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => setAllKinds(false)}
            disabled={kinds.size === 0}
          >
            Tout désélectionner
          </button>
        </div>
        <div className="tr-kinds">
          {selectable.map((kind) => {
            const KindIcon = KIND_ICONS[kind] || DEFAULT_KIND_ICON;
            return (
              <button
                key={kind}
                type="button"
                className={`tr-kind ${kinds.has(kind) ? "active" : ""}`}
                onClick={() => toggleKind(kind)}
                aria-pressed={kinds.has(kind)}
              >
                <KindIcon />
                <span>{KIND_LABELS[kind]}</span>
                {KINDS_NEEDING_IME.has(kind) && (
                  <span className="tr-kind-ime" title="Clavier coréen requis">
                    한
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Longueur */}
      <section className="tr-block">
        <h3 className="tr-label">Longueur</h3>
        <div className="segmented-row">
          <div className="segmented">
            {LENGTHS.map((n) => (
              <button
                key={n}
                className={count === n ? "active" : ""}
                onClick={() => setCount(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="stack tight">
        <button
          className="btn gradient block"
          onClick={() => start()}
          disabled={preview === 0}
        >
          {kinds.size === 0
            ? "Choisis au moins un type d'exercice"
            : preview === 0
            ? "Aucun exercice possible avec ces filtres"
            : `Commencer (${Math.min(preview, count)} exercices)`}
        </button>
        <button
          className="btn secondary block"
          onClick={() => start({ useProgress: false })}
          disabled={preview === 0}
        >
          Session aléatoire (ignorer ma progression)
        </button>
      </div>
    </div>
  );
}
