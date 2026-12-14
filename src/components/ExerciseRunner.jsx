import { useCallback, useState, useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import ExerciseCard from "./exercises/ExerciseCard";
import {
  checkAnswer,
  displayAnswer,
  emptyAnswer,
  isAnswerReady,
  otherWords,
  progressUpdates,
  synonymFeedback,
} from "../lib/exercises/check";
import {
  abandonSession,
  recordAnswer,
  recordSession,
  upgradeToEasy,
} from "../lib/progress";
import { DEFAULT_KIND_ICON, KIND_ICONS, KIND_LABELS } from "../lib/constants";
import { withArticle } from "../lib/normalize";
import { diffChars } from "../lib/exercises/diff";
import { burstConfetti, animateCounter } from "../lib/animations";
import {
  Bulb,
  CheckCircle,
  ChevronRight,
  Pin,
  BookOpen,
  Flame,
  RotateCcw,
  ThumbsUp,
  Trophy,
  X,
  Zap,
} from "./Icon";
import "./ExerciseRunner.css";
import "../styles/animations.css";

function resultTier(pct) {
  if (pct === 100) return { Icon: Trophy, tone: "gold" };
  if (pct >= 70) return { Icon: ThumbsUp, tone: "good" };
  if (pct >= 40) return { Icon: Zap, tone: "mid" };
  return { Icon: RotateCcw, tone: "low" };
}

/**
 * Moteur d'exécution commun à toutes les sessions (quiz, exercices générés,
 * exercices écrits à la main). Il ne sait rien de la provenance des exercices.
 */
export default function ExerciseRunner({ onRestart, ...props }) {
  // Une relance peut redonner la même liste (même `key` côté page) : ce
  // compteur remonte la session pour sortir de l'écran de résultat.
  const [run, setRun] = useState(0);
  const restart = (pool) => {
    setRun((r) => r + 1);
    onRestart?.(pool);
  };

  return <Session key={run} {...props} onRestart={restart} />;
}

function Session({
  exercises,
  title,
  onQuit,
  onRestart,
  trackProgress = true,
}) {
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState([]);
  const [finished, setFinished] = useState(false);
  const [combo, setCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(null);
  const scoreRef = useRef(null);
  const finishedRef = useRef(false);
  const pct = exercises.length ? Math.round((score / exercises.length) * 100) : 0;

  const current = exercises[index];
  const total = exercises.length;

  useEffect(() => {
    if (finished && pct >= 70) {
      burstConfetti();
    }
    if (finished && scoreRef.current) {
      animateCounter(scoreRef.current, score, 600);
    }
  }, [finished, pct, score]);

  const handleResult = useCallback(
    (exo, ok, given, detail, assisted = false) => {
      // Réponse juste mais aidée par l'indice : ni point, ni combo,
      // ni progression (sinon l'indice fausserait la maîtrise).
      if (ok && assisted) {
        setCombo(0);
      } else if (ok) {
        setScore((s) => s + 1);
        setCombo((c) => {
          const next = c + 1;
          // Petit bonus visuel aux paliers de combo : pas à chaque bonne
          // réponse (ça deviendrait fatigant sur 15+ exercices).
          if (next >= 3 && next % 5 === 0) burstConfetti(16);
          return next;
        });
      } else {
        setMistakes((m) => [...m, { exo, given }]);
        setCombo(0);
      }

      // Clés justes d'un exercice de saisie : candidates au bouton
      // « C'était facile » (avec l'entrée d'avant, pour refaire la révision).
      const upgradable = [];
      if (trackProgress && !assisted) {
        for (const u of progressUpdates(exo, ok, detail)) {
          const prev = recordAnswer(u.key, u.ok, { easy: u.easy, verdict: u.verdict });
          // « C'était facile » : seulement pour une réponse juste sans nuance
          // (perfect est déjà noté Easy, almost ne doit pas remonter).
          if (ok && u.ok && !u.easy && (!u.verdict || u.verdict === "ok"))
            upgradable.push({ key: u.key, prev });
        }
      }
      return upgradable;
    },
    [trackProgress],
  );

  // Fin de session : l'XP en attente (session quittée) n'est jamais perdue.
  // Sans effet si la session s'est terminée (recordSession a déjà tout pris).
  useEffect(() => abandonSession, []);

  const leavingRef = useRef(false);
  const handleQuit = useCallback(() => {
    leavingRef.current = true;
    abandonSession();
    onQuit?.();
  }, [onQuit]);

  // Changer de page démonte la session sans retour possible : on demande
  // confirmation tant qu'elle n'est pas finie. « Quitter » (leavingRef) et
  // l'écran de résultat ne sont pas bloqués.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !finishedRef.current &&
      !leavingRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  // Rechargement ou fermeture de l'onglet : avertissement natif du navigateur.
  useEffect(() => {
    if (finished) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [finished]);


  const next = useCallback(() => {
    if (finishedRef.current) return;
    if (index + 1 >= total) {
      finishedRef.current = true;
      // `score` est déjà à jour : handleResult a été appelé à la validation.
      if (trackProgress) setSessionXp(recordSession({ count: total, score }));
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, score, total, trackProgress]);

  /* ── Écran de résultat ── */
  if (finished || !current) {
    const { Icon: ResultIcon, tone } = resultTier(pct);

    return (
      <div className="stack loose">
        <div className="run-result">
          <span className={`run-result-icon tone-${tone} result-pop`}>
            <ResultIcon />
          </span>
          <h2 className="run-result-score">
            <span ref={scoreRef}>0</span> <span>/ {total}</span>
          </h2>
          <p className="subtitle">{pct}% de réussite</p>
          {sessionXp?.xp > 0 && (
            <p className="run-result-xp">
              <Zap /> +{sessionXp.xp} XP
              {sessionXp.multiplier > 1 && (
                <small>
                  (dont bonus série ×{sessionXp.multiplier.toLocaleString("fr-FR")})
                </small>
              )}
            </p>
          )}
        </div>

        {mistakes.length > 0 && (
          <div className="stack tight">
            <h3 className="run-section-title">À retravailler</h3>
            <ul className="run-mistakes">
              {mistakes.map((m, i) => (
                <li key={i} className="run-mistake">
                  <span className="run-mistake-q">
                    {m.exo.question || m.exo.prompt}
                  </span>
                  <span className="run-mistake-a">
                    <em className="wrong">{formatGiven(m.given) || "—"}</em>
                    <span aria-hidden="true">→</span>
                    <em className="right">{displayAnswer(m.exo)}</em>
                  </span>
                </li>
              ))}
            </ul>
            <button
              className="btn primary block"
              onClick={() => onRestart?.(mistakes.map((m) => m.exo))}
            >
              Réessayer les erreurs ({mistakes.length})
            </button>
          </div>
        )}

        <div className="stack tight">
          <button
            className="btn secondary block"
            onClick={() => onRestart?.(exercises)}
          >
            Refaire cette session
          </button>
          <button className="btn ghost block" onClick={onQuit}>
            Changer de session
          </button>
        </div>
      </div>
    );
  }

  /* ── Écran d'exercice ── */
  const KindIcon = KIND_ICONS[current.kind] || DEFAULT_KIND_ICON;

  return (
    <div className="stack">
      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${(index / total) * 100}%` }}
        />
      </div>

      <div className="run-meta">
        <span className="run-kind">
          <KindIcon /> {KIND_LABELS[current.kind] || title || "Exercice"}
        </span>
        <span>
          {index + 1} / {total}
        </span>
        <span className="run-score">
          <CheckCircle /> {score}
        </span>
        {combo >= 2 && (
          <span key={combo} className="run-combo">
            <Flame /> {combo}
          </span>
        )}
      </div>

      {blocker.state === "blocked" && (
        <LeaveDialog
          onStay={() => blocker.reset()}
          // abandonSession() part avec le démontage (effet plus haut).
          onLeave={() => blocker.proceed()}
        />
      )}

      {/* La `key` remonte le composant à chaque exercice : l'état de la
          réponse repart de zéro sans effet de synchronisation. */}
      <ExerciseStep
        key={current.id}
        exo={current}
        isLast={index + 1 >= total}
        onResult={handleResult}
        onNext={next}
        onQuit={handleQuit}
      />
    </div>
  );
}

/** Confirmation avant de quitter une session en cours (changement de page). */
function LeaveDialog({ onStay, onLeave }) {
  const stayRef = useRef(null);
  useEffect(() => {
    stayRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onStay();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStay]);

  return (
    <div className="run-leave-backdrop" onClick={onStay}>
      <div
        className="run-leave"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="run-leave-title"
        aria-describedby="run-leave-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="run-leave-title">Quitter la session ?</h3>
        <p id="run-leave-desc">
          Tes réponses déjà données sont enregistrées, mais la session ne
          pourra pas être reprise.
        </p>
        <div className="run-leave-actions">
          <button ref={stayRef} className="btn primary block" onClick={onStay}>
            Continuer la session
          </button>
          <button className="btn ghost block" onClick={onLeave}>
            Quitter
          </button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────── Un exercice, son état de réponse ───────────────── */

function ExerciseStep({ exo, isLast, onResult, onNext, onQuit }) {
  const [value, setValue] = useState(() => emptyAnswer(exo));
  const [submitted, setSubmitted] = useState(false);
  const [detail, setDetail] = useState({});
  const [ok, setOk] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [easyTargets, setEasyTargets] = useState([]);
  const [easyDone, setEasyDone] = useState(false);

  const submit = (forceWrong = false) => {
    if (submitted) return;
    const result = forceWrong
      ? { ok: false, detail: {} }
      : checkAnswer(exo, value);

    setSubmitted(true);
    setDetail(result.detail);
    setOk(result.ok);
    setEasyTargets(onResult(exo, result.ok, value, result.detail, hintShown) || []);
  };

  const markEasy = () => {
    if (easyDone) return;
    for (const t of easyTargets) upgradeToEasy(t.key, t.prev);
    setEasyDone(true);
  };

  const ready = isAnswerReady(exo, value);
  // Pour "grammar-qcm", la réponse est révélée juste au-dessus de la question
  // par ExerciseCard lui-même : pas de doublon en bas de carte pour ce type.
  // Les dictées affichent déjà la réponse attendue dans leur correction.
  const showBottomAnswer =
    submitted && !ok && exo.kind !== "grammar-qcm" && !exo.dictation;
  const alsoAccepted = submitted && ok ? otherWords(exo, value) : [];
  const synonym = submitted ? synonymFeedback(exo, value) : null;
  const verdict = submitted ? detail?.verdict : undefined;
  const almost = verdict === "almost";
  const tone = !submitted ? "" : almost ? "almost" : ok ? "correct" : "wrong";
  const tip =
    [...new Set([exo.grammarPoint, exo.assistHint].filter(Boolean))].join(" · ") ||
    undefined;

  return (
    <>
      <div className={`run-card ${tone}`}>
        {submitted && (
          <span className={`run-feedback-badge ${tone}`}>
            {ok ? <CheckCircle /> : <X />}
          </span>
        )}
        <p className="run-prompt">{exo.prompt}</p>
        {exo.promptSub && <p className="run-prompt-sub">{exo.promptSub}</p>}
        {/* Tout indice est masqué, point de grammaire compris (il donne souvent
            la réponse) : le consulter rend le résultat « assisté » */}
        {(tip || exo.hint) &&
          (hintShown || submitted ? (
            <>
              {tip && (
                <span className="run-grammar">
                  <Pin /> {tip}
                </span>
              )}
              {!submitted && exo.hint && (
                <p className="run-hint">
                  <Bulb /> {exo.hint}
                </p>
              )}
            </>
          ) : (
            <button
              type="button"
              className="run-grammar run-hint-btn"
              onClick={() => setHintShown(true)}
            >
              <Bulb /> Indice (ne compte pas dans la progression)
            </button>
          ))}
        {submitted && ok && hintShown && (
          <p className="run-assisted">Réussi avec aide : non compté.</p>
        )}

        <ExerciseCard
          exo={exo}
          value={value}
          onChange={setValue}
          onSubmit={() => submit()}
          submitted={submitted}
          detail={detail}
          onAssist={() => setHintShown(true)}
        />

        {showBottomAnswer && (
          <p className="run-answer">
            Réponse : <strong>{displayAnswer(exo)}</strong>
          </p>
        )}

        {almost && <AlmostNotes exo={exo} given={value} detail={detail} />}
        {verdict === "perfect" && (
          <p className="run-answer run-genre-ok">
            <CheckCircle /> Bon genre
          </p>
        )}

        {alsoAccepted.length > 0 && (
          <p className="run-answer">
            Correct. {alsoAccepted.length > 1 ? "Autres mots" : "Autre mot"} :{" "}
            <strong>{alsoAccepted.join(" · ")}</strong>
          </p>
        )}

        {synonym && <SynonymNotes {...synonym} />}

        {submitted && exo.explanation && (
          <p className="run-explanation">
            <BookOpen /> {exo.explanation}
          </p>
        )}
      </div>

      <div className="stack tight">
        {!submitted ? (
          <>
            <button
              className="btn primary block"
              onClick={() => submit()}
              disabled={!ready}
            >
              Vérifier
            </button>
            <button className="btn ghost block" onClick={() => submit(true)}>
              Je ne sais pas — voir la réponse
            </button>
          </>
        ) : (
          <>
            <button className="btn next block" onClick={onNext} autoFocus>
              {isLast ? "Résultats" : "Suivant"} <ChevronRight />
            </button>
            {easyTargets.length > 0 && (
              <button
                type="button"
                className="btn secondary block"
                onClick={markEasy}
                disabled={easyDone}
              >
                {easyDone ? "Noté : tu le reverras plus tard" : "C'était facile"}
              </button>
            )}
          </>
        )}
        <button className="btn ghost block" onClick={onQuit}>
          Quitter
        </button>
      </div>
    </>
  );
}

/** Verdict sur le mot choisi, puis la nuance de chaque synonyme. */
function SynonymNotes({ level, word, reason, better, notes }) {
  return (
    <div className="run-explanation">
      <BookOpen />
      <div>
        {level === "meh" && (
          <p>
            Correct, mais ici on dit plutôt <strong>{better.join(" ou ")}</strong>{" "}
            que {word}. {reason}
          </p>
        )}
        {level === "no" && (
          <p>
            <strong>{word}</strong> ne convient pas ici. {reason}
          </p>
        )}
        <ul className="run-nuances">
          {notes.map((n) => (
            <li key={n.word}>
              <strong>{n.word}</strong> : {n.nuance}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** « Presque » : la forme attendue, lettres et article corrigés surlignés. */
function AlmostNotes({ exo, given, detail }) {
  const target = detail.article
    ? withArticle(detail.match, detail.elision ? exo.genre || "m" : exo.genre)
    : detail.match;
  const typed = detail.article ? String(given ?? "").trim().toLowerCase().replace(/[’‘`]/g, "'") : detail.typed;
  const ops = diffChars(typed, target).filter((op) => op.type !== "extra");
  const genre = exo.genre === "f" ? "féminin (la, une)" : "masculin (le, un)";
  return (
    <div className="run-almost">
      <p>
        <strong>Presque !</strong>{" "}
        {detail.accents && "Attention aux accents. "}
        {detail.elision
          ? "Devant une voyelle ou un h muet, l'article devient l'."
          : detail.article && `Ce mot est ${genre}.`}
      </p>
      <p className="run-almost-diff">
        {ops.map((op, i) => (
          <span key={i} className={op.type === "missing" ? "fix" : undefined}>
            {op.char}
          </span>
        ))}
      </p>
    </div>
  );
}

function formatGiven(given) {
  if (given == null) return "";
  if (Array.isArray(given)) return given.join(" ");
  if (typeof given === "object") return Object.values(given).join(" · ");
  return String(given);
}
