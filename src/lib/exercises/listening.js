/**
 * Exercices d'écoute : le texte est lu à voix haute, jamais affiché avant la
 * correction. Générateurs au même format que ceux de generators.js.
 */
import { composeSyllable, decomposeSyllable } from "../hangul";
import { primaryAnswer } from "../normalize";
import { normalizeDictation } from "./diff";

/* ───────────────── Prononciation ───────────────── */

const VOWEL_SOUND = { ㅐ: "ㅔ", ㅒ: "ㅖ", ㅙ: "ㅞ", ㅚ: "ㅞ" };
const FINAL_SOUND = {
  ㄲ: "ㄱ", ㅋ: "ㄱ", ㄳ: "ㄱ", ㄺ: "ㄱ",
  ㅅ: "ㄷ", ㅆ: "ㄷ", ㅈ: "ㄷ", ㅊ: "ㄷ", ㅌ: "ㄷ", ㅎ: "ㄷ",
  ㅍ: "ㅂ", ㅄ: "ㅂ", ㄿ: "ㅂ",
  ㄵ: "ㄴ", ㄶ: "ㄴ",
  ㄼ: "ㄹ", ㄽ: "ㄹ", ㄾ: "ㄹ", ㅀ: "ㄹ",
  ㄻ: "ㅁ",
};
// Liaison : [ce qui reste en finale, consonne qui passe à la syllabe suivante]
const LIAISON = {
  ㄳ: ["ㄱ", "ㅆ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["", "ㄴ"], ㄺ: ["ㄹ", "ㄱ"],
  ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"], ㄽ: ["ㄹ", "ㅆ"], ㄾ: ["ㄹ", "ㅌ"],
  ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["", "ㄹ"], ㅄ: ["ㅂ", "ㅆ"], ㅎ: ["", "ㅇ"],
};
const TENSE = { ㄱ: "ㄲ", ㄷ: "ㄸ", ㅂ: "ㅃ", ㅅ: "ㅆ", ㅈ: "ㅉ" };

/**
 * Prononciation approchée : deux écritures de même clé sonnent pareil
 * (개/게, 낫/낮, 같이/가치). Ne couvre pas toutes les assimilations.
 */
export function soundKey(word) {
  const syllables = [...word].map(
    (ch) => decomposeSyllable(ch) || { raw: ch },
  );
  syllables.forEach((s, k) => {
    if (s.raw) return;
    s.m = VOWEL_SOUND[s.m] || s.m;
    const next = syllables[k + 1];
    if (s.f && s.f !== "ㅇ" && next && !next.raw && next.i === "ㅇ") {
      let [stay, move] = LIAISON[s.f] || ["", s.f];
      if (next.m === "ㅣ" && move === "ㄷ") move = "ㅈ";
      if (next.m === "ㅣ" && move === "ㅌ") move = "ㅊ";
      s.f = stay;
      next.i = move;
    }
    s.f = FINAL_SOUND[s.f] || s.f;
    if (["ㄱ", "ㄷ", "ㅂ"].includes(s.f) && next && !next.raw) {
      next.i = TENSE[next.i] || next.i;
    }
  });
  return syllables.map((s) => s.raw ?? `${s.i}${s.m}${s.f}.`).join("");
}

/* ───────────────── Pièges ───────────────── */

const INITIAL_GROUPS = ["ㄱㅋㄲ", "ㄷㅌㄸ", "ㅂㅍㅃ", "ㅈㅊㅉ", "ㅅㅆ", "ㄴㄹ"];
const MEDIAL_GROUPS = ["ㅐㅔ", "ㅒㅖ", "ㅓㅗ", "ㅜㅡ", "ㅕㅛ", "ㅚㅙㅞ", "ㅏㅓ", "ㅢㅣ"];
const FINAL_GROUPS = ["ㄴㅇㅁ", "ㄱㄷㅂ", "ㅅㅆ"];

const alternatives = (groups, jamo) =>
  groups.filter((g) => g.includes(jamo)).flatMap((g) => [...g]).filter((x) => x !== jamo);

/** Écritures à une confusion d'oreille du mot donné. */
export function jamoTraps(word) {
  const chars = [...word];
  const out = new Set();
  chars.forEach((ch, k) => {
    const s = decomposeSyllable(ch);
    if (!s) return;
    const variants = [
      ...alternatives(INITIAL_GROUPS, s.i).map((i) => composeSyllable(i, s.m, s.f)),
      ...alternatives(MEDIAL_GROUPS, s.m).map((m) => composeSyllable(s.i, m, s.f)),
      ...alternatives(FINAL_GROUPS, s.f).map((f) => composeSyllable(s.i, s.m, f)),
    ];
    for (const v of variants) {
      if (!v) continue;
      out.add(chars.map((c, j) => (j === k ? v : c)).join(""));
    }
  });
  return [...out];
}

/** Même longueur et un seul jamo différent. */
function oneJamoApart(a, b) {
  const x = [...a];
  const y = [...b];
  if (x.length !== y.length) return false;
  let diffs = 0;
  for (let k = 0; k < x.length; k++) {
    if (x[k] === y[k]) continue;
    const s = decomposeSyllable(x[k]);
    const t = decomposeSyllable(y[k]);
    if (!s || !t) return false;
    diffs += (s.i !== t.i) + (s.m !== t.m) + (s.f !== t.f);
  }
  return diffs === 1;
}

/* ───────────────── Matière ───────────────── */

/**
 * Forme lue à voix haute d'un mot du vocabulaire : première variante, sans le
 * contexte entre parenthèses. null si elle contient autre chose que du hangul.
 */
export function spokenForm(hangul) {
  const raw = String(hangul || "").split("/")[0].trim();
  // « (PPT)에 사진을 넣다 » : sans la parenthèse il ne reste qu'un fragment
  if (/^\([A-Za-z]/.test(raw)) return null;
  const bare = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  return /^[가-힣]+( [가-힣]+)*$/.test(bare) ? bare : null;
}

// Chiffres et alternatives exclus : plusieurs écritures pour le même son
const DICTABLE = /^[가-힣 .,!?~…]+$/;

function dictableExamples(lesson) {
  let list = lesson?.examples;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.filter((ex) => DICTABLE.test(ex?.kor?.trim() || ""));
}

const translationOf = (fr) => String(fr || "").trim() || undefined;

/* ───────────────── Générateurs ───────────────── */

export const listenQcm = {
  kind: "listen-qcm",
  source: "vocab",
  generate(w, pool, rng, ctx) {
    const word = spokenForm(w?.hangul);
    if (!word) return null;
    const known = (ctx?.allVocab || pool || [])
      .map((x) => spokenForm(x.hangul))
      .filter(Boolean);
    const knownSet = new Set(known);
    const sound = soundKey(word);

    const near = [...new Set(known)].filter(
      (x) => x !== word && oneJamoApart(word, x) && soundKey(x) !== sound,
    );
    // Un vrai mot qui sonne pareil serait une seconde bonne réponse.
    const traps = jamoTraps(word).filter(
      (x) => !knownSet.has(x) && !near.includes(x),
    );

    // D'abord les écritures faites de syllabes réellement utilisées en coréen
    const syllables = new Set(known.join(""));
    const plausible = (x) => [...x].every((ch) => syllables.has(ch));
    const ordered = [
      ...rng.shuffle(near),
      ...rng.shuffle(traps.filter(plausible)),
      ...rng.shuffle(traps.filter((x) => !plausible(x))),
    ];

    const distractors = [];
    let homophones = 0; // un piège purement orthographique au plus
    for (const candidate of ordered) {
      if (distractors.length >= 3) break;
      if (soundKey(candidate) === sound && homophones++ > 0) continue;
      distractors.push(candidate);
    }
    if (distractors.length < 3) return null;

    return {
      id: `listen-qcm:${w.id}`,
      kind: "listen-qcm",
      level: String(w.level),
      prompt: "Écoute et choisis la bonne écriture",
      audio: word,
      translation: translationOf(primaryAnswer(w.fr)),
      expected: word,
      choices: rng.shuffle([word, ...distractors]),
      choicesLang: "ko",
      lang: "ko",
      tag: w.theme || undefined,
      sourceKey: `vocab:${w.id}`,
    };
  },
};

export const listenWord = {
  kind: "listen-word",
  source: "vocab",
  generate(w, pool, rng, ctx) {
    const word = spokenForm(w?.hangul);
    if (!word) return null;
    const sound = soundKey(word);
    // Tout mot connu qui sonne pareil est accepté
    const accepted = new Set([word]);
    for (const x of ctx?.allVocab || pool || []) {
      const other = spokenForm(x.hangul);
      if (other && soundKey(other) === sound) accepted.add(other);
    }
    return {
      id: `listen-word:${w.id}`,
      kind: "listen-word",
      level: String(w.level),
      prompt: "Écoute et écris le mot",
      audio: word,
      translation: translationOf(primaryAnswer(w.fr)),
      dictation: true,
      expected: [...accepted].join("/"),
      answerLabel: word,
      lang: "ko",
      tag: w.theme || undefined,
      sourceKey: `vocab:${w.id}`,
    };
  },
};

export const listenSentence = {
  kind: "listen-sentence",
  source: "lesson",
  generate(lesson, pool, rng) {
    const examples = dictableExamples(lesson);
    if (!examples.length) return null;
    const example = rng.pick(examples);
    const sentence = example.kor.trim();
    return {
      id: `listen-sentence:${lesson.__table}:${lesson.id}:${normalizeDictation(sentence)}`,
      kind: "listen-sentence",
      level: String(lesson.level),
      prompt: "Écoute et écris la phrase",
      audio: sentence,
      translation: translationOf(example.fr),
      dictation: true,
      expected: sentence,
      lang: "ko",
      tag: lesson.section || undefined,
      sourceKey: `${lesson.__table}:${lesson.id}`,
    };
  },
};
