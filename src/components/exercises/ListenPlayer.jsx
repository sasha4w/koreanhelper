import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking, watchVoice } from "../../lib/speech";
import { Play, Speaker } from "../Icon";
import "./ListenPlayer.css";

const SLOW_RATE = 0.55;

/**
 * Boutons d'écoute d'un exercice. Sans voix pour la langue, le texte est affiché et
 * `onAssist` est appelé : la réponse ne comptera pas dans la progression.
 */
export default function ListenPlayer({ text, lang = "ko", submitted, onAssist }) {
  const [voice, setVoice] = useState("loading");
  const assistRef = useRef(onAssist);

  useEffect(() => {
    assistRef.current = onAssist;
  });

  useEffect(() => watchVoice(lang, setVoice), [lang]);

  useEffect(() => {
    if (voice === "ok") speak(text, lang);
    if (voice === "missing") assistRef.current?.();
    return stopSpeaking;
  }, [voice, text, lang]);

  if (voice === "missing") {
    const fr = lang === "fr";
    return (
      <div className="listen-missing" role="alert">
        <strong>
          {fr
            ? "Aucune voix française sur cet appareil. · 이 기기에 프랑스어 음성이 없습니다."
            : "Aucune voix coréenne sur cet appareil."}
        </strong>
        <p>
          Windows : Paramètres → Heure et langue → Voix → Ajouter des voix →
          {fr ? " français" : " coréen"}. Android : Paramètres → Synthèse vocale →
          installer le {fr ? "français" : "coréen"}. iPhone : Réglages →
          Accessibilité → Contenu énoncé → Voix. Puis redémarre le navigateur.
        </p>
        {!submitted && (
          <p>
            Texte à lire (non compté) :{" "}
            <span className={fr ? undefined : "ko"}>{text}</span>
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
        onClick={() => speak(text, lang)}
        disabled={voice !== "ok"}
      >
        <Speaker /> Réécouter
      </button>
      <button
        type="button"
        className="listen-btn"
        onClick={() => speak(text, lang, { rate: SLOW_RATE })}
        disabled={voice !== "ok"}
      >
        <Play /> Plus lent
      </button>
    </div>
  );
}
