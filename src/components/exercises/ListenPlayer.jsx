import { useEffect, useRef, useState } from "react";
import { speakKorean, stopSpeaking, watchKoreanVoice } from "../../lib/speech";
import { Play, Speaker } from "../Icon";
import "./ListenPlayer.css";

const SLOW_RATE = 0.55;

/**
 * Boutons d'écoute d'un exercice. Sans voix coréenne, le texte est affiché et
 * `onAssist` est appelé : la réponse ne comptera pas dans la progression.
 */
export default function ListenPlayer({ text, submitted, onAssist }) {
  const [voice, setVoice] = useState("loading");
  const assistRef = useRef(onAssist);

  useEffect(() => {
    assistRef.current = onAssist;
  });

  useEffect(() => watchKoreanVoice(setVoice), []);

  useEffect(() => {
    if (voice === "ok") speakKorean(text);
    if (voice === "missing") assistRef.current?.();
    return stopSpeaking;
  }, [voice, text]);

  if (voice === "missing") {
    return (
      <div className="listen-missing" role="alert">
        <strong>Aucune voix coréenne sur cet appareil.</strong>
        <p>
          Windows : Paramètres → Heure et langue → Voix → Ajouter des voix →
          coréen. Android : Paramètres → Synthèse vocale → installer le coréen.
          iPhone : Réglages → Accessibilité → Contenu énoncé → Voix. Puis
          redémarre le navigateur.
        </p>
        {!submitted && (
          <p>
            Texte à lire (non compté) : <span className="ko">{text}</span>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="listen-player">
      <button
        type="button"
        className="listen-btn main"
        onClick={() => speakKorean(text)}
        disabled={voice !== "ok"}
      >
        <Speaker /> Réécouter
      </button>
      <button
        type="button"
        className="listen-btn"
        onClick={() => speakKorean(text, { rate: SLOW_RATE })}
        disabled={voice !== "ok"}
      >
        <Play /> Plus lent
      </button>
    </div>
  );
}
