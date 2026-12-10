import { typeStyle } from "../lib/constants";
import { getWordMasteryTier } from "../lib/mastery";
import { getState } from "../lib/progress";
import { useLang } from "../lib/i18n/LangProvider";
import { useLearnMode } from "../lib/LearnModeProvider";
import { withArticle } from "../lib/normalize";
import SpeakButton from "./SpeakButton";
import "./VocabCard.css";

const MASTERY_LABELS = {
  fr: { new: "Nouveau", learning: "En cours", almost: "Presque acquis", mastered: "Maîtrisé" },
  en: { new: "New", learning: "Learning", almost: "Almost mastered", mastered: "Mastered" },
};

export default function VocabCard({ words }) {
  // Un seul getState() pour tous les mots plutôt qu'un par carte.
  const state = getState();
  const { lang } = useLang();
  const { mode } = useLearnMode();

  return (
    <div className="vocab-grid">
      {words.map((word) => {
        const style = typeStyle(word.type);
        const tier = getWordMasteryTier(word.id, state, mode);
        const translation = lang === "en" && word.en ? word.en : word.fr;
        const learningFr = mode === "fr";
        const headline = learningFr ? withArticle(word.fr, word.genre) : word.hangul;
        const subline = learningFr ? word.hangul : translation;
        return (
          <div
            key={word.id}
            className={`vocab-word-card mastery-${tier}`}
            title={MASTERY_LABELS[lang][tier]}
          >
            <span className="vocab-hangul-row">
              <span className={learningFr ? "vocab-fr-headline" : "vocab-hangul"}>
                {headline}
              </span>
              <SpeakButton text={headline} lang={learningFr ? "fr" : "ko"} />
            </span>
            <span className={learningFr ? "vocab-hangul-sub" : `vocab-${lang}`}>
              {subline}
            </span>
            {word.type && (
              <span
                className="tag"
                style={{ background: style.bg, color: style.color }}
              >
                {word.type}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
