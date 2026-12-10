/**
 * Lecture audio (coréen, français) via l'API Web Speech du navigateur.
 * Aucune dépendance : repose entièrement sur `speechSynthesis`.
 */

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Langue apprise → code BCP 47 et motif de voix (Android écrit « ko_KR »). */
const VOICES = {
  ko: { tag: "ko-KR", match: /^ko([-_]|$)/i },
  fr: { tag: "fr-FR", match: /^fr([-_]|$)/i },
};

function voiceFor(lang) {
  if (!canSpeak()) return undefined;
  const { match } = VOICES[lang] || VOICES.ko;
  return window.speechSynthesis.getVoices().find((v) => match.test(v.lang));
}

/** Lit un texte dans la langue donnée ("ko" par défaut). */
export function speak(text, lang = "ko", { rate = 0.9 } = {}) {
  if (!canSpeak() || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = (VOICES[lang] || VOICES.ko).tag;
  const voice = voiceFor(lang);
  if (voice) utterance.voice = voice;
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
}

export function speakKorean(text, options) {
  speak(text, "ko", options);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * Suit la présence d'une voix pour la langue. La liste des voix arrive souvent
 * après le chargement : on attend `voiceschanged` avant de conclure à son absence.
 * @param {"ko"|"fr"} lang
 * @param {(status: "ok"|"missing") => void} onStatus
 * @returns {() => void} désabonnement
 */
export function watchVoice(lang, onStatus) {
  if (!canSpeak()) {
    onStatus("missing");
    return () => {};
  }
  const synth = window.speechSynthesis;
  const update = () => {
    if (voiceFor(lang)) onStatus("ok");
    else if (synth.getVoices().length) onStatus("missing");
  };
  const timeout = setTimeout(
    () => onStatus(voiceFor(lang) ? "ok" : "missing"),
    2000,
  );
  synth.addEventListener?.("voiceschanged", update);
  update();
  return () => {
    clearTimeout(timeout);
    synth.removeEventListener?.("voiceschanged", update);
  };
}

export function watchKoreanVoice(onStatus) {
  return watchVoice("ko", onStatus);
}
