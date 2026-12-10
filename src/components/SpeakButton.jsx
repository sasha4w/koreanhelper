import { speak } from "../lib/speech";
import { Speaker } from "./Icon";
import "./SpeakButton.css";

/** Bouton icône qui lit un mot à voix haute au clic (coréen par défaut). */
export default function SpeakButton({ text, lang = "ko", className = "" }) {
  if (!text) return null;
  return (
    <button
      type="button"
      className={`speak-btn ${className}`}
      onClick={(e) => {
        e.stopPropagation(); // ne doit pas déclencher le clic du parent (carte, choix…)
        speak(text, lang);
      }}
      aria-label={`Écouter « ${text} »`}
    >
      <Speaker />
    </button>
  );
}
