/**
 * Lecture audio du coréen via l'API Web Speech du navigateur.
 * Aucune dépendance : repose entièrement sur `speechSynthesis`.
 */

export function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function koreanVoice() {
  if (!canSpeak()) return undefined;
  // Android écrit « ko_KR »
  return window.speechSynthesis
    .getVoices()
    .find((v) => /^ko([-_]|$)/i.test(v.lang));
}

export function speakKorean(text, { rate = 0.9 } = {}) {
  if (!canSpeak() || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = "ko-KR";
  const voice = koreanVoice();
  if (voice) utterance.voice = voice;
  utterance.rate = rate;
  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/**
 * Suit la présence d'une voix coréenne. La liste des voix arrive souvent après
 * le chargement : on attend `voiceschanged` avant de conclure à son absence.
 * @param {(status: "ok"|"missing") => void} onStatus
 * @returns {() => void} désabonnement
 */
export function watchKoreanVoice(onStatus) {
  if (!canSpeak()) {
    onStatus("missing");
    return () => {};
  }
  const synth = window.speechSynthesis;
  const update = () => {
    if (koreanVoice()) onStatus("ok");
    else if (synth.getVoices().length) onStatus("missing");
  };
  const timeout = setTimeout(
    () => onStatus(koreanVoice() ? "ok" : "missing"),
    2000,
  );
  synth.addEventListener?.("voiceschanged", update);
  update();
  return () => {
    clearTimeout(timeout);
    synth.removeEventListener?.("voiceschanged", update);
  };
}
