/**
 * Vérification hors navigateur du moteur d'exercices.
 * Usage : node scripts/smoke-engine.mjs
 */
import {
  buildSession,
  ALL_KINDS,
  kindsForMode,
} from "../src/lib/exercises/buildSession.js";
import { isCorrect } from "../src/lib/normalize.js";
import {
  checkAnswer,
  displayAnswer,
  otherWords,
  synonymFeedback,
  emptyAnswer,
  progressUpdates,
} from "../src/lib/exercises/check.js";
import {
  SYNONYM_GROUPS,
  SYNONYM_TEMPLATES,
} from "../src/lib/exercises/synonyms.js";
import {
  listenQcm,
  listenSentence,
  listenWord,
  soundKey,
} from "../src/lib/exercises/listening.js";
import { diffChars } from "../src/lib/exercises/diff.js";
import {
  FR_ONLY_KINDS,
  MODES,
  isVocabKey,
  itemsForMode,
  normalizeMode,
  toModeKey,
  vocabKey,
  vocabPrefix,
  withModeKeys,
} from "../src/lib/learnMode.js";
import { synonymExercise } from "../src/lib/exercises/sentences.js";
import {
  abandonSession,
  getDueEntries,
  getState,
  legacyXp,
  mergeStates,
  recordAnswer,
  recordSession,
  replaceState,
  reset,
  selectionWeight,
  streakMultiplier,
  upgradeToEasy,
  withoutOrphans,
} from "../src/lib/progress.js";
import {
  Rating,
  State,
  fromLeitner,
  legacyBox,
  ratingFor,
  review,
  tierOf,
  toCard,
} from "../src/lib/fsrs.js";
import {
  activityGrid,
  badges,
  byTheme,
  intensity,
  lastDays,
  levelOf,
  xpOf,
} from "../src/lib/dashboard.js";
import {
  diffForServer,
  emptySnapshot,
  rowsToState,
  snapshotOf,
} from "../src/lib/progressRows.js";
import { fromDbRows } from "../src/lib/exercises/fromDb.js";
import { makeRng } from "../src/lib/exercises/rng.js";
import { GENERATORS_BY_KIND } from "../src/lib/exercises/generators.js";
import { conjugate as conjugateRaw } from "../src/lib/conjugate.js";
const conjugateWord = (w, pos) =>
  conjugateRaw(analyzeVerb(w, pos), { base: "aeo", suffix: "요" });
import {
  buildSentence,
  sentenceBlanks,
  sentenceBuild,
} from "../src/lib/exercises/sentences.js";
import { SLOTS, TEMPLATES } from "../src/lib/exercises/templates.js";
import { VERB_ENDINGS } from "../src/lib/exercises/endings.js";
import { analyzeVerb } from "../src/lib/conjugate.js";

const themes = ["Nourriture", "Famille", "Voyage", "École"];
// Vrais mots : les générateurs de conjugaison / particules en ont besoin
const REAL = {
  명사: "학생 친구 책 물 사과 가방 집 버스 손 지하철 우유 시계 의자 커피 빵 꽃".split(" "),
  동사: "먹다 가다 보다 살다 듣다 마시다 공부하다 만들다 읽다 쓰다 오다 배우다 기다리다 놀다 앉다 웃다".split(" "),
  형용사: "춥다 바쁘다 좋다 크다 작다 덥다 많다 예쁘다 빠르다 그렇다 비싸다 싸다 길다 높다 쉽다 어렵다".split(" "),
};
const used = { 명사: 0, 동사: 0, 형용사: 0 };
const vocab = [];
let id = 1;
for (const theme of themes) {
  for (let i = 0; i < 12; i++) {
    const type = i % 3 === 0 ? "명사" : i % 3 === 1 ? "동사" : "형용사";
    vocab.push({
      id: id++,
      hangul: REAL[type][used[type]++],
      fr: `mot ${id}`,
      type: i % 3 === 0 ? "명사" : i % 3 === 1 ? "동사" : "형용사",
      theme,
      level: i % 2 === 0 ? 1 : 2,
      chapitre: Math.ceil(i / 4) + 1,
      partie: (i % 3) + 1,
    });
  }
}

const lessons = [
  {
    id: 1,
    level: 1,
    section: "Particules",
    title: "은/는",
    formula: "N + 은/는",
    description: "Marque le thème de la phrase.",
    examples: [
      { kor: "저는 학생이에요", fr: "Je suis étudiant" },
      { kor: "이것은 책이에요", fr: "Ceci est un livre" },
    ],
  },
  {
    id: 2,
    level: 1,
    section: "Particules",
    title: "이/가",
    formula: "N + 이/가",
    description: "Marque le sujet grammatical.",
    examples: [{ kor: "날씨가 좋아요", fr: "Il fait beau" }],
  },
  {
    id: 3,
    level: 1,
    section: "Particules",
    title: "을/를",
    formula: "N + 을/를",
    description: "Marque le complément d'objet direct.",
    examples: [{ kor: "밥을 먹어요", fr: "Je mange du riz" }],
  },
  {
    id: 4,
    level: 2,
    section: "Particules",
    title: "에서",
    formula: "N + 에서",
    description: "Indique le lieu de l'action.",
    examples: [{ kor: "학교에서 공부해요", fr: "J'étudie à l'école" }],
  },
];

const verbes = [
  {
    id: 10,
    level: 1,
    section: "Présent",
    title: "-아/어요",
    formula: "V + 아/어요",
    description: "Présent poli informel.",
    examples: [{ kor: "저는 매일 학교에 가요", fr: "Je vais à l'école tous les jours" }],
  },
  {
    id: 11,
    level: 1,
    section: "Présent",
    title: "-습니다",
    formula: "V + 습니다",
    description: "Présent poli formel.",
    examples: [{ kor: "감사합니다", fr: "Merci" }],
  },
  {
    id: 12,
    level: 2,
    section: "Passé",
    title: "-았/었어요",
    formula: "V + 았/었어요",
    description: "Passé poli.",
    examples: [{ kor: "어제 영화를 봤어요", fr: "J'ai vu un film hier" }],
  },
  {
    id: 13,
    level: 2,
    section: "Futur",
    title: "-을 거예요",
    formula: "V + 을 거예요",
    description: "Futur / intention.",
    examples: [{ kor: "내일 갈 거예요", fr: "J'irai demain" }],
  },
  { id: 20, level: 1, section: "Désir", title: "-고 싶어요", formula: "V + 고 싶어요", description: "Exprimer un désir.", examples: [] },
];

const dbRows = [
  {
    id: 100,
    level: 1,
    type: "trou",
    title: "Complète avec la bonne particule",
    text: "저___[는]___ 학생이에요.",
    tag: "Particules",
    hint: "Thème de la phrase",
    explanation: "은/는 marque le thème.",
  },
  {
    id: 101,
    level: 1,
    type: "qcm",
    title: "Quelle particule marque le COD ?",
    text: "밥___ 먹어요.",
    choices: JSON.stringify(["을", "이", "에서", "는"]),
    correct_answer: "을",
    tag: "Particules",
  },
];

let failures = 0;
const check = (label, ok, extra = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "OK  " : "FAIL"}  ${label}${extra ? ` — ${extra}` : ""}`);
};

/* ── 1. Adaptateur base de données ── */
const dbExos = fromDbRows(dbRows);
check("fromDbRows produit 2 exercices", dbExos.length === 2);
check(
  "trou parsé correctement",
  dbExos[0].segments.filter((s) => s.type === "blank")[0]?.answer === "는",
);
check("choices JSON string parsé", dbExos[1].choices.length === 4);

/* ── 2. Génération, tous types ── */
const session = buildSession({
  vocab,
  grammaire: lessons,
  verbes,
  dbExercices: dbRows,
  filters: { level: "all" },
  kinds: [...ALL_KINDS, "db-qcm", "db-blanks"],
  count: 40,
  useProgress: false,
  seed: 42,
});

check("session non vide", session.length > 0, `${session.length} exercices`);

const kinds = new Set(session.map((e) => e.kind));
console.log("   types produits :", [...kinds].join(", "));

for (const exo of session) {
  const label = `${exo.kind} (${exo.id})`;

  if (exo.choices) {
    check(`${label} : réponse présente dans les choix`, exo.choices.includes(exo.expected));
    check(
      `${label} : pas de doublon dans les choix`,
      new Set(exo.choices).size === exo.choices.length,
      exo.choices.join(" | "),
    );
    check(`${label} : 4 choix`, exo.choices.length >= 3);
  }
  if (exo.segments) {
    const blanks = exo.segments.filter((s) => s.type === "blank");
    check(`${label} : au moins un trou`, blanks.length > 0);
    check(
      `${label} : trous non vides`,
      blanks.every((b) => b.answer?.trim()),
    );
  }
  if (exo.pairs) {
    check(`${label} : paires >= 3`, exo.pairs.length >= 3);
    check(
      `${label} : traductions distinctes`,
      new Set(exo.pairs.map((p) => p.fr)).size === exo.pairs.length,
    );
  }
  if (exo.tokens) {
    check(
      `${label} : mélange effectif`,
      exo.tokens.join(" ") !== exo.expected,
    );
  }
  if (!exo.pairs && !exo.tokens) {
    check(`${label} : expected défini`, Boolean(exo.expected));
  }
  check(`${label} : sourceKey défini`, Boolean(exo.sourceKey));
}

/* ── 3. Correction ── */
check("FR : casse ignorée", isCorrect("Manger", "manger"));
check("FR : accents ignorés", isCorrect("etudiant", "étudiant"));
check("FR : ponctuation ignorée", isCorrect("manger.", "manger"));
check("FR : article optionnel", isCorrect("maison", "la maison"));
check("FR : alternative acceptée", isCorrect("bouffer", "manger / bouffer"));
check("FR : faux reste faux", !isCorrect("boire", "manger"));
check("KO : espaces normalisés", isCorrect("저는  학생", "저는 학생"));
check("KO : orthographe stricte", !isCorrect("저능 학생", "저는 학생"));
check("vide refusé", !isCorrect("", "manger"));

/* ── 4. Correction d'un exercice complet ── */
const qcm = session.find((e) => e.choices);
if (qcm) {
  const good = checkAnswer(qcm, qcm.expected);
  const bad = checkAnswer(qcm, qcm.choices.find((c) => c !== qcm.expected));
  check("QCM : bonne réponse validée", good.ok);
  check("QCM : mauvaise réponse rejetée", !bad.ok);
}

const order = session.find((e) => e.tokens);
if (order) {
  const good = checkAnswer(order, order.expected.split(" "));
  check("Ordre : phrase correcte validée", good.ok);
}

const match = session.find((e) => e.pairs);
if (match) {
  const answer = Object.fromEntries(match.pairs.map((p) => [p.id, p.fr]));
  check("Appariement : toutes bonnes", checkAnswer(match, answer).ok);
  check("Appariement : état initial vide", Object.keys(emptyAnswer(match)).length === 0);
}

const blanks = session.find((e) => e.segments);
if (blanks) {
  const answer = Object.fromEntries(
    blanks.segments.filter((s) => s.type === "blank").map((b) => [b.index, b.answer]),
  );
  check("Trous : réponses exactes validées", checkAnswer(blanks, answer).ok);
}

/* ── 5. Filtres ── */
const lvl1 = buildSession({
  vocab,
  grammaire: lessons,
  verbes,
  filters: { level: "1" },
  count: 30,
  useProgress: false,
  seed: 7,
});
check(
  "filtre niveau respecté",
  lvl1.every((e) => e.level === "1"),
  [...new Set(lvl1.map((e) => e.level))].join(","),
);

const themed = buildSession({
  vocab,
  filters: { level: "all", theme: "Famille" },
  kinds: ["fr-to-ko", "ko-to-fr"],
  count: 20,
  useProgress: false,
  seed: 3,
});
check("filtre thème produit des exercices", themed.length > 0, `${themed.length}`);

/* ── 6. Chaque générateur produit quelque chose quand il est seul ── */
for (const kind of ALL_KINDS) {
  const only = buildSession({
    vocab,
    grammaire: lessons,
    verbes,
    filters: { level: "all" },
    kinds: [kind],
    count: 5,
    useProgress: false,
    seed: 11,
  });
  check(
    `générateur isolé "${kind}" produit des exercices`,
    only.length > 0 && only.every((e) => e.kind === kind),
    `${only.length}`,
  );
}

/* ── 7. Déterminisme ── */
const a = buildSession({ vocab, filters: {}, count: 10, useProgress: false, seed: 99 });
const b = buildSession({ vocab, filters: {}, count: 10, useProgress: false, seed: 99 });
check(
  "même graine = même session",
  JSON.stringify(a.map((e) => e.id)) === JSON.stringify(b.map((e) => e.id)),
);

/* ── 7a. Contexte d'homonyme facultatif à la saisie ── */
{
  const ctxWord = { id: 950, hangul: "(글을) 쓰다", fr: "écrire", type: "동사", level: 1 };
  const exo = GENERATORS_BY_KIND["fr-to-ko"].generate(ctxWord);
  check("saisie : « 쓰다 » accepté pour « (글을) 쓰다 »", checkAnswer(exo, "쓰다").ok);
  check("saisie : « 글을 쓰다 » accepté", checkAnswer(exo, "글을 쓰다").ok);
  check("saisie : « 읽다 » refusé", !checkAnswer(exo, "읽다").ok);
  check("conjugaison : le contexte est ignoré", conjugateWord("(맛이) 쓰다", "adj") === "써요");
  const slash = GENERATORS_BY_KIND["fr-to-ko"].generate({ id: 951, hangul: "헨드폰/휴대전화", fr: "portable", level: 1 });
  check("saisie : variantes « / » conservées", checkAnswer(slash, "휴대전화").ok && checkAnswer(slash, "헨드폰").ok);
}

/* ── 7b. Homonymes (쓰다 « écrire » / « utiliser » / « amer ») ── */
{
  const homo = [
    { id: 901, hangul: "쓰다", fr: "écrire", type: "동사", theme: "T", level: 1 },
    { id: 902, hangul: "쓰다", fr: "utiliser", type: "동사", theme: "T", level: 1 },
    { id: 903, hangul: "쓰다", fr: "amer", type: "형용사", theme: "T", level: 1 },
    ...["읽다:lire", "보다:voir", "듣다:écouter", "가다:aller", "오다:venir", "먹다:manger"].map((s, i) => {
      const [hangul, fr] = s.split(":");
      return { id: 910 + i, hangul, fr, type: "동사", theme: "T", level: 1 };
    }),
  ];
  let clash = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const qcm = GENERATORS_BY_KIND["ko-to-fr"].generate(homo[0], homo, makeRng(seed));
    if (qcm && (qcm.choices.includes("utiliser") || qcm.choices.includes("amer"))) clash++;
    const m = GENERATORS_BY_KIND.matching.generate(homo[0], homo, makeRng(seed));
    if (m && new Set(m.pairs.map((p) => p.ko)).size !== m.pairs.length) clash++;
  }
  check("homonymes : jamais un autre sens de 쓰다 parmi les choix ni en double", clash === 0, `${clash}`);
}

/* ── 7c. Synonymes : même traduction, plusieurs mots coréens acceptés ── */
{
  const sell = { id: 960, hangul: "팔다", fr: "vendre", type: "동사", level: 1, chapitre: 15, partie: 1 };
  const market = { id: 961, hangul: "판매하다", fr: "vendre", type: "동사", level: 2, chapitre: 14, partie: 1 };
  const flower = { id: 962, hangul: "장미", fr: "rose (fleur)", type: "명사", level: 1 };
  const pink = { id: 963, hangul: "분홍색", fr: "rose (couleur)", type: "명사", level: 1 };
  const rain = { id: 964, hangul: "비가 오다", fr: "pleuvoir", type: "동사", level: 1 };
  const rainAgain = { ...rain, id: 965 };
  const words = [sell, market, flower, pink, rain, rainAgain];
  const gen = GENERATORS_BY_KIND["fr-to-ko"];
  const ask = (w) => gen.generate(w, [w], makeRng(1), { allVocab: words });

  const exo = ask(sell);
  check("synonymes : le mot demandé est accepté", checkAnswer(exo, "팔다").ok);
  check("synonymes : l'autre mot est accepté (hors chapitre)", checkAnswer(exo, "판매하다").ok);
  check("synonymes : progression sur le mot demandé", exo.sourceKey === "vocab:960");
  check("synonymes : après 팔다, on montre 판매하다", otherWords(exo, "팔다").join() === "판매하다");
  check("synonymes : après 판매하다, on montre 팔다", otherWords(exo, "판매하다").join() === "팔다");
  check("synonymes : correction lisible", displayAnswer(exo) === "팔다 / 판매하다", displayAnswer(exo));
  check("synonymes : précision différente, sens différent", !checkAnswer(ask(flower), "분홍색").ok);
  check("synonymes : doublon exact, pas d'« autre mot »", otherWords(ask(rain), "비가 오다").length === 0);
  check("synonymes : mot seul, rien de plus", otherWords(ask(flower), "장미").length === 0);
  check("synonymes : repli sur le pool sans contexte", checkAnswer(gen.generate(sell, [sell, market], makeRng(1)), "판매하다").ok);

  const session = buildSession({
    vocab: words,
    filters: { level: 1, chapitre: 15, partie: 1 },
    kinds: ["fr-to-ko"],
    count: 1,
    useProgress: false,
    seed: 1,
  });
  check("synonymes : session filtrée, mot d'un autre niveau accepté", checkAnswer(session[0], "판매하다").ok);
}

/* ── 7d. Synonymes en contexte : naturel / moins naturel / faux ici ── */
{
  const g = (title, i) => ({ id: 500 + i, level: 1, title, examples: [], __table: "grammaire" });
  const v = (title, i) => ({ id: 600 + i, level: 1, title, examples: [], __table: "verbes" });
  const allLessons = [
    ...["을/를", "이/가", "한테"].map(g),
    ...["-아요/어요", "-았어요/었어요", "-(으)ㄹ 거예요", "-(으)면", "-(으)세요", "-아/어도 되다", "-고 싶어요", "-ㅂ시다/읍시다", "-습니다/ㅂ니다"].map(v),
  ];
  const words = SYNONYM_GROUPS.flatMap((group) => group.words.map((m) => m.keys[0]));
  const dictVocab = [...new Set(words)].map((hangul, i) => ({ id: 2000 + i, hangul, fr: "x", level: 1 }));
  const ctx = { lessons: allLessons, vocab: dictVocab };
  const word = (hangul) => dictVocab.find((w) => w.hangul === hangul);
  const template = (tid) => SYNONYM_TEMPLATES.find((t) => t.id === tid);
  const exoFor = (tid, hangul) =>
    synonymExercise(template(tid), word(hangul), ctx, makeRng(1));

  check("contexte : 16 groupes", SYNONYM_GROUPS.length === 16, `${SYNONYM_GROUPS.length}`);

  const broken = [];
  for (const t of SYNONYM_TEMPLATES) {
    const group = SYNONYM_GROUPS.find((x) => x.id === t.group);
    for (const m of group.words)
      if (!t.ratings[m.word]) broken.push(`${t.id} : ${m.word} non noté`);
    for (const [w, [level, reason]] of Object.entries(t.ratings))
      if (level !== "ok" && !reason) broken.push(`${t.id} : ${w} sans explication`);
    const pivot = group.words.find((m) => t.ratings[m.word]?.[0] === "ok");
    const exo = synonymExercise(t, word(pivot.keys[0]), ctx, makeRng(1));
    if (exo?.variants.length !== group.words.length) broken.push(`${t.id} : phrase incomplète`);
  }
  check("contexte : chaque phrase note et construit chaque mot", broken.length === 0, broken.join(" | "));
  check(
    "contexte : chaque groupe a une phrase",
    SYNONYM_GROUPS.every((x) => SYNONYM_TEMPLATES.some((t) => t.group === x.id)),
  );

  const phone = exoFor("syn-utiliser-ici", "(물건을) 쓰다");
  const say = (exo, given) => ({ ok: checkAnswer(exo, given).ok, level: synonymFeedback(exo, given)?.level });
  check("contexte : naturel accepté", say(phone, "여기에서 휴대폰을 써도 돼요?").ok);
  check("contexte : autre mot naturel", say(phone, "여기에서 휴대폰을 사용해도 돼요").level === "ok");
  const meh = say(phone, "여기에서 휴대폰을 이용해도 돼요");
  check("contexte : moins naturel accepté et signalé", meh.ok && meh.level === "meh");
  check(
    "contexte : on propose les mots naturels",
    synonymFeedback(phone, "여기에서 휴대폰을 이용해도 돼요").better.join() === "쓰다,사용하다",
  );

  const subway = exoFor("syn-utiliser-metro", "이용하다");
  const wrong = say(subway, "지하철을 자주 써요");
  check("contexte : faux ici refusé et expliqué", !wrong.ok && wrong.level === "no");
  check("contexte : réponse affichée = mots naturels seulement", displayAnswer(subway) === "지하철을 자주 이용해요", displayAnswer(subway));
  check("contexte : le mot à choisir n'est pas donné en coréen", !/이용|사용|쓰/.test(subway.promptSub), subway.promptSub);
  check("contexte : faute ailleurs, aucun verdict sur le mot", synonymFeedback(subway, "버스를 타요")?.level === undefined);
  check("contexte : nuances disponibles", synonymFeedback(subway, "x").notes.length === 3);

  const upd = progressUpdates(subway, false, checkAnswer(subway, "지하철을 자주 써요").detail);
  check("contexte : mauvais mot, seul le mot demandé recule", upd.map((u) => u.key).join() === subway.sourceKey, upd.map((u) => u.key).join());

  check("contexte : « 도우세요 » refusé", !checkAnswer(exoFor("syn-aider-moi", "도와주다"), "도우세요").ok);
  check("contexte : particule suit le mot", checkAnswer(exoFor("syn-telephone", "휴대폰"), "휴대전화를 사고 싶어요").ok);
  check("contexte : verbe à sujet", checkAnswer(exoFor("syn-pleuvoir", "비가 오다"), "비가 내리면 집에서 책을 읽을 거예요").ok);
  check("contexte : « 다운로드 받았어요 » naturel", say(exoFor("syn-telecharger", "다운로드하다"), "앱을 다운로드 받았어요").level === "ok");

  const picked = sentenceBuild.generate(word("이용하다"), dictVocab, makeRng(4), ctx);
  check("contexte : « Traduis » utilise les phrases à synonymes", picked?.variants?.length === 3, picked?.id);
  let offeredWrong = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const e = sentenceBuild.generate(word("손님"), dictVocab, makeRng(seed), ctx);
    if (e?.id.includes("syn-client-societe")) offeredWrong++;
  }
  check("contexte : jamais une phrase où le mot demandé est faux", offeredWrong === 0, `${offeredWrong}`);

  const alone = GENERATORS_BY_KIND["fr-to-ko"].generate(word("이용하다"), dictVocab, makeRng(1), { allVocab: dictVocab });
  check("mot seul : nuances du groupe", synonymFeedback(alone, "이용하다")?.notes.length === 3);
}

/* ── 8a. FSRS : conversion et notation ── */
const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = Date.parse("2026-12-01T10:00:00Z");
check(
  "note : faux → Again",
  ratingFor(false, false) === Rating.Again && ratingFor(false, true) === Rating.Again,
);
check("note : reconnaissance juste → Hard", ratingFor(true, true) === Rating.Hard);
check("note : saisie juste → Good", ratingFor(true, false) === Rating.Good);

const conv = fromLeitner({ box: 3, seen: 4, correct: 3, wrong: 1, lastSeen: T0 });
check(
  "Leitner → FSRS : boîte 3 = stabilité 5, due + 3 j",
  conv.stability === 5 &&
    conv.state === State.Review &&
    conv.due === T0 + 3 * DAY_MS &&
    conv.difficulty === 4.5 &&
    conv.reps === 4 &&
    conv.lapses === 1 &&
    conv.lastReview === T0 &&
    !("box" in conv),
  JSON.stringify(conv),
);
check(
  "Leitner → FSRS : boîte 1 = en cours, boîte 5 = maîtrisé",
  tierOf({ box: 1, seen: 1, correct: 0, wrong: 1, lastSeen: T0 }) === "learning" &&
    tierOf({ box: 5, seen: 9, correct: 9, wrong: 0, lastSeen: T0 }) === "mastered",
);
check("palier : pas d'entrée = nouveau", tierOf(null) === "new");
check(
  "boîte équivalente : aller-retour",
  [1, 2, 3, 4, 5].every((box) => legacyBox(fromLeitner({ box, seen: 1, correct: 1, wrong: 0, lastSeen: T0 })) === box),
);

const reviewAt = T0 + 3 * DAY_MS;
const good = review(conv, Rating.Good, reviewAt);
check(
  "Good : due repoussée, stabilité en hausse",
  good.due > reviewAt + DAY_MS && good.stability > conv.stability && good.reps === conv.reps + 1,
  JSON.stringify(good),
);
check("Good : compteurs conservés", good.seen === 4 && good.correct === 3 && good.wrong === 1);
const again = review(conv, Rating.Again, reviewAt);
check(
  "Again sur une carte en Review : lapses + 1, réapprentissage",
  again.lapses === conv.lapses + 1 && again.state === State.Relearning && again.stability < conv.stability,
  JSON.stringify(again),
);
const easyReview = review(conv, Rating.Easy, reviewAt);
check("Easy : plus stable que Good", easyReview.stability > good.stability);
const fresh = review(null, Rating.Good, T0);
check("carte neuve : Good la fait entrer en apprentissage", fresh.reps === 1 && fresh.due > T0);

/* ── 8. Progression : réponses enregistrées avec FSRS ── */
reset();
replaceState({
  items: { "vocab:1": fromLeitner({ box: 5, seen: 9, correct: 9, wrong: 0, lastSeen: Date.now() - DAY_MS }) },
});
const beforeEasy = getState().items["vocab:1"];
const returned = recordAnswer("vocab:1", true, { easy: true });
const afterEasy = getState().items["vocab:1"];
check(
  "reconnaissance sur un élément maîtrisé : calendrier inchangé",
  afterEasy.due === beforeEasy.due &&
    afterEasy.stability === beforeEasy.stability &&
    afterEasy.seen === beforeEasy.seen + 1 &&
    afterEasy.correct === beforeEasy.correct + 1,
);
check("recordAnswer renvoie l'entrée précédente", JSON.stringify(returned) === JSON.stringify(beforeEasy));
recordAnswer("vocab:1", false);
const afterMiss = getState().items["vocab:1"];
check(
  "erreur sur un élément maîtrisé : lapses + 1, n'est plus maîtrisé",
  afterMiss.lapses === beforeEasy.lapses + 1 && tierOf(afterMiss) !== "mastered" && afterMiss.wrong === 1,
);
check("entrée enregistrée sans boîte", !("box" in afterMiss));

reset();
const prevNew = recordAnswer("vocab:2", true, { easy: false });
const afterGood = getState().items["vocab:2"];
check("premier passage : entrée précédente nulle", prevNew === null);
upgradeToEasy("vocab:2", prevNew);
const upgraded = getState().items["vocab:2"];
check(
  "« C'était facile » : plus stable, compteurs inchangés",
  upgraded.stability > afterGood.stability &&
    upgraded.seen === 1 &&
    upgraded.correct === 1 &&
    upgraded.lastSeen === afterGood.lastSeen,
  `${afterGood.stability} → ${upgraded.stability}`,
);
reset();

/* ── 8b. XP ── */
check(
  "bonus de série : +10 %/jour, plafonné à +50 %",
  streakMultiplier(0) === 1 && streakMultiplier(3) === 1.3 && streakMultiplier(9) === 1.5,
);
check("ancienne XP : 10/bonne réponse + 25/maîtrisé", legacyXp({ a: { correct: 3, box: 5 } }) === 55);
reset();
recordAnswer("vocab:3", true);
recordAnswer("vocab:4", false);
const sessXp = recordSession({ count: 2, score: 1 });
check(
  "XP de session : 10 + 1, bonus du 1er jour de série ×1,1",
  sessXp.base === 11 && sessXp.multiplier === 1.1 && sessXp.xp === 12,
  JSON.stringify(sessXp),
);
check(
  "XP rangée dans l'historique du jour",
  getState().history.at(-1).xp === 12 && xpOf(getState()) === 12,
);
check("XP de session remise à zéro", recordSession({ count: 0, score: 0 }).base === 0);
recordAnswer("vocab:5", false);
check("réponse fausse / « Je ne sais pas » : 1 XP", recordSession({ count: 1, score: 0 }).base === 1);
replaceState({ items: { a: { box: 1, seen: 2, correct: 2, wrong: 0, lastSeen: 1 } } });
check("ancien état : xpBase calculée une fois", getState().xpBase === 20);
reset();

/* ── 9. Appariement noté paire par paire ── */
const matchExo = {
  kind: "matching",
  pairs: [
    { id: 1, ko: "가", fr: "a" },
    { id: 2, ko: "나", fr: "b" },
  ],
};
const matchCheck = checkAnswer(matchExo, { 1: "a", 2: "a" });
const updates = progressUpdates(matchExo, matchCheck.ok, matchCheck.detail);
check(
  "appariement : seule la paire ratée est fausse",
  updates.length === 2 && updates[0].ok === true && updates[1].ok === false,
);
check("appariement : compté comme facile", updates.every((u) => u.easy));
check(
  "saisie : pas facile",
  progressUpdates({ kind: "fr-to-ko", sourceKey: "vocab:1" }, true)[0].easy === false,
);

/* ── 10. Tirage pondéré : les mots maîtrisés se font rares ── */
reset();
const masteredIds = vocab.slice(0, 24).map((w) => w.id);
const masteredEntry = {
  seen: 6,
  correct: 6,
  wrong: 0,
  lastSeen: Date.now(),
  due: Date.now() + 30 * DAY_MS,
  stability: 40,
  difficulty: 4,
  reps: 6,
  lapses: 0,
  state: State.Review,
  learningSteps: 0,
  lastReview: Date.now(),
};
replaceState({
  items: Object.fromEntries(masteredIds.map((id) => [`vocab:${id}`, masteredEntry])),
});
check(
  "mot maîtrisé : poids faible",
  selectionWeight(`vocab:${masteredIds[0]}`) < 0.1 &&
    selectionWeight(`vocab:${vocab[30].id}`) === 1,
);
let masteredSeen = 0;
let total = 0;
for (let s = 0; s < 30; s++) {
  const sess = buildSession({
    vocab,
    kinds: ["fr-to-ko"],
    count: 10,
    seed: 1000 + s,
  });
  total += sess.length;
  masteredSeen += sess.filter((e) =>
    masteredIds.includes(Number(e.sourceKey.split(":")[1])),
  ).length;
}
check(
  "session : ≤ 10 % de mots maîtrisés (moitié du pool)",
  masteredSeen / total <= 0.1,
  `${masteredSeen}/${total}`,
);
const onlyMastered = buildSession({
  vocab: vocab.slice(0, 24),
  kinds: ["fr-to-ko"],
  count: 10,
  seed: 5,
});
check(
  "pool 100 % maîtrisé : session quand même remplie",
  onlyMastered.length === 10,
);
reset();

/* ── 11. Phrases complètes (plusieurs points de grammaire) ── */
const tagged = [
  ...lessons.map((l) => ({ ...l, __table: "grammaire" })),
  ...verbes.map((l) => ({ ...l, __table: "verbes" })),
];
const bread = vocab.find((w) => w.hangul === "빵");
const wantEat = TEMPLATES.find((t) => t.id === "want-eat");
const built = buildSentence(wantEat, bread, { lessons: tagged, vocab }, makeRng(1));
check(
  "phrase : 집에서 빵을 먹고 싶어요",
  built?.sentence === "집에서 빵을 먹고 싶어요",
  built?.sentence,
);
check(
  "phrase : 3 points de grammaire",
  built?.labels.length === 3,
  built?.labels.join(" · "),
);
check(
  "phrase : leçon manquante → pas d'exercice",
  buildSentence(wantEat, bread, { lessons: [], vocab }, makeRng(1)) === null,
);

const blanksExo = sentenceBlanks.generate(bread, vocab, makeRng(2), {
  lessons: tagged,
  vocab,
});
check("phrase à trous : 3 trous", blanksExo?.expected.length === 3);
const partial = checkAnswer(blanksExo, { 0: "에서", 1: "를", 2: "먹고 싶어요" });
const partialUpdates = progressUpdates(blanksExo, partial.ok, partial.detail);
const upd = Object.fromEntries(partialUpdates.map((u) => [u.key, u.ok]));
check(
  "phrase à trous : seule la particule ratée recule",
  partial.ok === false &&
    upd["grammaire:4"] === true &&
    upd["grammaire:3"] === false &&
    upd["verbes:20"] === true,
  JSON.stringify(upd),
);
check(
  "phrase à construire : ponctuation finale tolérée",
  checkAnswer(
    sentenceBuild.generate(bread, vocab, makeRng(3), { lessons: tagged, vocab }),
    "집에서 빵을 먹고 싶어요.",
  ).ok,
);

/* ── 12. Modèles de phrases : références valides ── */
for (const t of TEMPLATES) {
  const problems = [];
  for (const part of t.parts) {
    if (part.slot && !SLOTS[part.slot]) problems.push(`liste ${part.slot}`);
    if (part.verbSlot && !SLOTS[part.verbSlot])
      problems.push(`liste ${part.verbSlot}`);
    if (part.slot && !part.g) problems.push(`particule manquante (${part.slot})`);
    if (
      typeof part.ending === "string" &&
      !VERB_ENDINGS.some((s) => s.id === part.ending)
    )
      problems.push(`terminaison ${part.ending}`);
    if (part.verb && !analyzeVerb(part.verb, part.pos || "verb"))
      problems.push(`verbe ${part.verb}`);
    for (const v of part.verbSlot ? SLOTS[part.verbSlot] || [] : [])
      if (!analyzeVerb(v, "verb")) problems.push(`verbe ${v}`);
    if (part.after && !t.parts.some((x) => (x.as || x.slot) === part.after))
      problems.push(`after ${part.after}`);
  }
  for (const name of t.fr.match(/\{(\w+)\}/g) || []) {
    const key = name.slice(1, -1);
    if (!t.parts.some((x) => (x.as || x.slot || x.verbSlot) === key))
      problems.push(`fr ${name}`);
  }
  check(`modèle ${t.id} : références valides`, problems.length === 0, problems.join(", "));
}
check("identifiants de modèles uniques", new Set(TEMPLATES.map((t) => t.id)).size === TEMPLATES.length);

/* ── 13. Fusion de progression (invité / appareils / serveur) ── */
const devA = {
  items: {
    "vocab:1": { seen: 3, correct: 3, wrong: 0, box: 4, lastSeen: 200 },
    "vocab:2": { seen: 1, correct: 0, wrong: 1, box: 1, lastSeen: 100 },
  },
  streak: { current: 2, best: 5, lastDay: "2026-11-20" },
  history: [{ day: "2026-11-20", count: 10, score: 8 }],
};
const devB = {
  items: {
    "vocab:1": { seen: 2, correct: 2, wrong: 0, box: 3, lastSeen: 150 },
    "vocab:2": { seen: 2, correct: 1, wrong: 1, box: 2, lastSeen: 300 },
    "vocab:3": { seen: 1, correct: 1, wrong: 0, box: 2, lastSeen: 50 },
  },
  streak: { current: 4, best: 4, lastDay: "2026-11-22" },
  history: [
    { day: "2026-11-20", count: 6, score: 6 },
    { day: "2026-11-22", count: 15, score: 12 },
  ],
};
const merged = mergeStates(devA, devB);
check("fusion : entrée la plus récente gagne", merged.items["vocab:1"].box === 4 && merged.items["vocab:2"].box === 2);
check("fusion : union des clés", Object.keys(merged.items).length === 3);
check("fusion : série la plus récente, record max", merged.streak.current === 4 && merged.streak.best === 5);
check("fusion : historique par jour sans doublon", merged.history.length === 2 && merged.history[0].count === 10);
check("fusion : idempotente", JSON.stringify(mergeStates(merged, devB)) === JSON.stringify(merged));
check("fusion : état vide accepté", Object.keys(mergeStates(null, devA).items).length === 2);
check(
  "fusion : xpBase = max",
  mergeStates({ xpBase: 30 }, { xpBase: 50 }).xpBase === 50,
);
const longHistory = Array.from({ length: 120 }, (_, i) => ({
  day: new Date(Date.UTC(2026, 0, 1) + i * DAY_MS).toISOString().slice(0, 10),
  count: 1,
  score: 1,
  xp: 10,
}));
check(
  "fusion : historique plus coupé à 90 jours",
  mergeStates({ history: longHistory }, null).history.length === 120,
);
const manyAnswers = { a: { box: 1, seen: 50, correct: 50, wrong: 0, lastSeen: 1 } };
check(
  "fusion : état serveur récent sans xpBase n'invente pas d'XP",
  mergeStates(
    { xpBase: 100, history: [{ day: "2026-12-01", count: 1, score: 1, xp: 50 }] },
    { items: manyAnswers, history: [{ day: "2026-12-01", count: 1, score: 1, xp: 50 }] },
  ).xpBase === 100,
);
const dayMerge = mergeStates(
  { history: [{ day: "2026-12-01", count: 5, score: 4 }] },
  { history: [{ day: "2026-12-01", count: 3, score: 3, xp: 40 }] },
);
check(
  "fusion : jour sans xp mais plus d'exercices garde l'XP de l'autre",
  dayMerge.history[0].count === 5 && dayMerge.history[0].xp === 40,
  JSON.stringify(dayMerge.history),
);
const twoDevices = mergeStates(
  { history: [{ day: "2026-12-01", count: 4, score: 4, xp: 30, xpBy: { a: 30 } }] },
  { history: [{ day: "2026-12-01", count: 2, score: 1, xp: 20, xpBy: { b: 20 } }] },
);
check(
  "fusion : deux appareils le même jour, XP additionnée",
  twoDevices.history[0].xp === 50 && twoDevices.history[0].count === 4,
  JSON.stringify(twoDevices.history),
);
check(
  "fusion : deux appareils, refusionner ne double rien",
  mergeStates(twoDevices, twoDevices).history[0].xp === 50 &&
    mergeStates(twoDevices, { history: [{ day: "2026-12-01", count: 2, score: 1, xp: 25, xpBy: { b: 25 } }] })
      .history[0].xp === 55,
);
check("fusion : jour sans xp, idempotente", JSON.stringify(mergeStates(dayMerge, dayMerge)) === JSON.stringify(dayMerge));
check(
  "fusion : entrées sans xp restent sans xp",
  !("xp" in mergeStates({ history: [{ day: "2026-12-01", count: 2, score: 1 }] }, null).history[0]),
);

/* ── 14. Tableau de bord ── */
check("niveau 1 à 0 XP", levelOf(0).level === 1 && levelOf(0).pct === 0);
check("niveau 2 à 100 XP", levelOf(100).level === 2);
check("XP : base figée + historique", xpOf({ xpBase: 40, history: [{ xp: 10 }, { xp: 5 }, {}] }) === 55);
check("niveau 3 à 300 XP", levelOf(300).level === 3 && levelOf(299).level === 2);
check(
  "14 derniers jours : XP du jour",
  lastDays([{ day: new Date().toISOString().slice(0, 10), count: 2, score: 1, xp: 13 }], 14).at(-1).xp === 13,
);
const grid = activityGrid([{ day: new Date().toISOString().slice(0, 10), count: 7, score: 5 }], 15);
check("activité : 15 semaines", grid.cells.length === 105 && grid.max === 7);
check("activité : aujourd'hui compté", grid.cells.some((c) => c.count === 7 && !c.future));
check("intensité 0 → 4", intensity(0, 10) === 0 && intensity(10, 10) === 4 && intensity(1, 10) === 1);
check("14 derniers jours", lastDays([], 14).length === 14);

/* ── 15. Lignes Supabase ↔ état local ── */
const rows = {
  items: [
    { item_key: "vocab:1", box: 3, seen: 4, correct: 3, wrong: 1, last_seen: "2026-11-20T10:00:00.123+00:00" },
    { item_key: "verbes:2", box: 1, seen: 1, correct: 0, wrong: 1, last_seen: null },
    {
      item_key: "vocab:5",
      box: 4,
      seen: 6,
      correct: 5,
      wrong: 1,
      last_seen: "2026-11-25T08:00:00+00:00",
      due: "2026-12-10T08:00:00+00:00",
      stability: 14.2,
      difficulty: 5.1,
      reps: 6,
      lapses: 1,
      state: 2,
      learning_steps: 0,
      last_review: "2026-11-25T08:00:00+00:00",
    },
  ],
  stats: { streak_current: 3, streak_best: 7, last_day: "2026-11-20", xp_base: 420 },
  history: [{ day: "2026-11-20", count: 12, score: 9, xp: 95 }],
};
const fromRows = rowsToState(rows);
check(
  "lignes → état : horodatage en ms exact",
  fromRows.items["vocab:1"].lastSeen === Date.parse("2026-11-20T10:00:00.123Z"),
);
check("lignes → état : série", fromRows.streak.best === 7 && fromRows.streak.lastDay === "2026-11-20");
check(
  "lignes → état : ancienne ligne convertie depuis box",
  fromRows.items["vocab:1"].stability === 5 &&
    fromRows.items["vocab:1"].due === Date.parse("2026-11-20T10:00:00.123Z") + 3 * DAY_MS,
);
check(
  "lignes → état : colonnes FSRS lues",
  fromRows.items["vocab:5"].stability === 14.2 &&
    fromRows.items["vocab:5"].due === Date.parse("2026-12-10T08:00:00Z") &&
    fromRows.items["vocab:5"].lastReview === Date.parse("2026-11-25T08:00:00Z"),
);
check("lignes → état : XP", fromRows.xpBase === 420 && fromRows.history[0].xp === 95);
const snap = snapshotOf(fromRows);
const unchanged = diffForServer(fromRows, snap);
check(
  "diff : rien à envoyer si identique",
  !unchanged.items.length && !unchanged.history.length && !unchanged.stats,
);
const changed = {
  ...fromRows,
  items: {
    ...fromRows.items,
    "vocab:1": { ...fromRows.items["vocab:1"], stability: 9 },
    "vocab:9": fromLeitner({ box: 2, seen: 1, correct: 1, wrong: 0, lastSeen: 5 }),
  },
  history: [...fromRows.history, { day: "2026-11-21", count: 3, score: 3, xp: 33 }],
};
const d = diffForServer(changed, snap);
check(
  "diff : seulement les lignes modifiées",
  d.items.map((i) => i.key).sort().join() === "vocab:1,vocab:9" &&
    d.history.length === 1 &&
    d.stats === null,
);
const sent = d.items.find((i) => i.key === "vocab:1");
check(
  "diff : champs FSRS et boîte équivalente envoyés",
  sent.stability === 9 && sent.box === 4 && typeof sent.due === "number" && sent.learningSteps === 0,
  JSON.stringify(sent),
);
check(
  "diff : xpBase modifiée = stats envoyées",
  diffForServer({ ...fromRows, xpBase: 500 }, snap).stats?.xpBase === 500,
);
{
  const byRows = rowsToState({ history: [{ day: "2026-11-22", count: 1, score: 1, xp: 30, xp_by: { b: 20, a: 10 } }] });
  check("lignes → état : XP par appareil", byRows.history[0].xpBy.a === 10);
  const byLocal = { ...byRows, history: [{ ...byRows.history[0], xpBy: { a: 10, b: 20 } }] };
  check("diff : ordre des appareils sans effet", diffForServer(byLocal, snapshotOf(byRows)).history.length === 0);
}
check("diff : XP du jour modifiée = jour renvoyé", diffForServer({ ...fromRows, history: [{ ...fromRows.history[0], xp: 99 }] }, snap).history.length === 1);
check("diff : premier envoi = tout", diffForServer(fromRows, emptySnapshot()).items.length === 3);

/* ── Fusion : ancienne entrée Leitner vs ligne serveur FSRS au même lastSeen ── */
{
  const T = Date.parse("2026-11-20T10:00:00Z");
  const legacy = { box: 3, seen: 2, correct: 1, wrong: 1, lastSeen: T };
  const remote = fromLeitner({ box: 3, seen: 2, correct: 1, wrong: 1, lastSeen: T });
  const m1 = mergeStates({ items: { "vocab:1": legacy } }, { items: { "vocab:1": remote } });
  const m2 = mergeStates({ items: { "vocab:1": remote } }, { items: { "vocab:1": legacy } });
  check(
    "fusion : lastSeen égal, l'entrée FSRS gagne sur Leitner (2 sens)",
    m1.items["vocab:1"].stability != null && m2.items["vocab:1"].stability != null,
  );
  const snapFsrs = snapshotOf({ items: { "vocab:1": remote }, history: [], streak: {}, xpBase: 0 });
  const dd = diffForServer({ ...m1, history: [], streak: {}, xpBase: 0 }, snapFsrs);
  check("fusion : plus de re-push d'un item hérité inchangé", dd.items.length === 0);
}

/* ── XP d'une session abandonnée, entrée corrompue, carte Relearning ── */
{
  reset();
  recordAnswer("vocab:3", true);
  recordAnswer("vocab:4", false);
  abandonSession();
  const today = getState().history.at(-1);
  check(
    "abandon : XP brute (11) créditée au jour, sans exercice compté",
    today.xp === 11 && today.count === 0 && getState().streak.current === 0,
    JSON.stringify(today),
  );
  abandonSession();
  check("abandon : deuxième appel sans effet", getState().history.at(-1).xp === 11);
  check("abandon : XP de session remise à zéro", recordSession({ count: 0, score: 0 }).base === 0);
  reset();

  const now = Date.now();
  const sain = fromLeitner({ box: 3, seen: 1, correct: 1, wrong: 0, lastSeen: now - DAY_MS }, now);
  const card = toCard({ ...sain, due: NaN }, now);
  check("entrée à échéance corrompue : carte planifiable", Number.isFinite(card.due.getTime()));

  const relearn = {
    ...sain,
    stability: 40,
    state: State.Relearning,
    due: now - 1000,
    lastReview: now - 2 * DAY_MS,
    seen: 5,
    correct: 4,
    wrong: 1,
  };
  replaceState({ items: { "vocab:8": relearn } });
  recordAnswer("vocab:8", true, { easy: true });
  check(
    "Relearning : reconnaissance juste replanifie la carte (pas figée)",
    getState().items["vocab:8"].due !== relearn.due,
  );
  reset();
}

/* ── Mots retirés de la base mais encore dans la progression locale ── */
const stored = {
  "vocab:1": { box: 1, seen: 1, correct: 0, wrong: 1, lastSeen: 5 },
  "vocab:999": { box: 1, seen: 1, correct: 0, wrong: 1, lastSeen: 5 },
  "grammaire:7": { box: 1, seen: 1, correct: 1, wrong: 0, lastSeen: 5 },
};
const dueKeys = (items) =>
  getDueEntries(Date.now(), items).map((d) => d.key).sort().join();
check(
  "orphelins : un mot absent de la base n'est plus à réviser",
  dueKeys(withoutOrphans(stored, [{ id: 1 }])) === "grammaire:7,vocab:1",
);
check(
  "orphelins : vocabulaire pas encore chargé = rien n'est filtré",
  [undefined, []].every(
    (v) => dueKeys(withoutOrphans(stored, v)) === "grammaire:7,vocab:1,vocab:999",
  ),
);

/* ── Écoute et dictées ── */
const heard = { id: 1, hangul: "학교", fr: "école", level: 1 };
const heardQcm = listenQcm.generate(heard, [heard], makeRng(1), {});
check(
  "écoute : QCM à 4 écritures distinctes dont la bonne",
  heardQcm && new Set(heardQcm.choices).size === 4 && heardQcm.choices.includes("학교"),
);
check(
  "écoute : homophones reconnus (개/게, 같이/가치)",
  soundKey("개") === soundKey("게") &&
    soundKey("같이") === soundKey("가치") &&
    soundKey("살") !== soundKey("쌀"),
);
const gae = { id: 2, hangul: "개", fr: "chien", level: 1 };
const ge = { id: 3, hangul: "게", fr: "crabe", level: 1 };
check(
  "écoute : un vrai homophone n'est jamais un piège",
  [1, 2, 3, 4, 5].every(
    (seed) =>
      !listenQcm
        .generate(gae, [gae, ge], makeRng(seed), {})
        ?.choices.includes("게"),
  ),
);
check(
  "écoute : dictée d'un mot accepte l'homophone connu",
  checkAnswer(listenWord.generate(gae, [gae, ge], makeRng(1), {}), "게").ok,
);
const dictee = listenSentence.generate(
  { id: 4, __table: "verbes", level: 1, examples: [{ fr: "J'y vais.", kor: "학교에 가요." }] },
  [],
  makeRng(1),
);
check(
  "dictée : espaces et ponctuation finale ignorés",
  checkAnswer(dictee, "  학교에   가요 ").ok && !checkAnswer(dictee, "학교에가요").ok,
);
check(
  "dictée : différence caractère par caractère",
  diffChars("학꾜에", "학교에")
    .map((o) => `${o.type[0]}${o.char}`)
    .join(" ") === "s학 e꾜 m교 s에",
);
check(
  "dictée : progression sur la leçon source",
  progressUpdates(dictee, true)[0].key === "verbes:4",
);

/* ───────────── Mode apprendre le français : profil ───────────── */
check("mode : valeur inconnue → ko", normalizeMode("xx") === "ko");
check("mode : null → ko", normalizeMode(null) === "ko");
check("mode : fr reconnu", normalizeMode("fr") === "fr");
check("vocabKey ko", vocabKey(12) === "vocab:12");
check("vocabKey fr", vocabKey(12, "fr") === "vocab_fr:12");
check("vocabPrefix fr", vocabPrefix("fr") === "vocab_fr:");
check("isVocabKey vocab_fr", isVocabKey("vocab_fr:3") && isVocabKey("vocab:3"));
check("isVocabKey leçon", !isVocabKey("grammaire:3"));
check("toModeKey fr", toModeKey("vocab:7", "fr") === "vocab_fr:7");
check("toModeKey leçon intacte", toModeKey("grammaire:7", "fr") === "grammaire:7");
check("toModeKey ko intact", toModeKey("vocab:7", "ko") === "vocab:7");
check(
  "withModeKeys réécrit sourceKey et sourceKeys",
  (() => {
    const exo = withModeKeys(
      { id: "x", sourceKey: "vocab:1", sourceKeys: ["vocab:1", "vocab:2"] },
      "fr",
    );
    return (
      exo.mode === "fr" &&
      exo.sourceKey === "vocab_fr:1" &&
      exo.sourceKeys.join() === "vocab_fr:1,vocab_fr:2"
    );
  })(),
);
check("withModeKeys ko : même objet", (() => {
  const exo = { sourceKey: "vocab:1" };
  return withModeKeys(exo, "ko") === exo;
})());
check("withModeKeys null", withModeKeys(null, "fr") === null);
check(
  "itemsForMode sépare les deux progressions",
  (() => {
    const items = { "vocab:1": {}, "vocab_fr:1": {}, "grammaire:2": {} };
    const fr = Object.keys(itemsForMode(items, "fr")).join();
    const ko = Object.keys(itemsForMode(items, "ko")).join();
    return fr === "vocab_fr:1" && ko === "vocab:1,grammaire:2";
  })(),
);
check(
  "profil fr : types exclusifs inclus",
  FR_ONLY_KINDS.every((k) => MODES.fr.kinds.includes(k)),
);

/* ───────────── Mode apprendre le français : moteur ───────────── */
check("ALL_KINDS sans types fr", ALL_KINDS.every((k) => !FR_ONLY_KINDS.includes(k)));
check("kindsForMode ko = ALL_KINDS", kindsForMode("ko") === ALL_KINDS);
check("kindsForMode fr", kindsForMode("fr") === MODES.fr.kinds);

const koSession = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
});
const koSessionExplicit = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
  mode: "ko",
});
check(
  "mode ko : session identique avec ou sans paramètre",
  JSON.stringify(koSession) === JSON.stringify(koSessionExplicit),
);
check(
  "mode ko : aucune clé vocab_fr",
  koSession.every((e) => !String(e.sourceKey || "").startsWith("vocab_fr:")),
);

const frSession = buildSession({
  vocab: vocab,
  count: 30,
  useProgress: false,
  seed: 7,
  mode: "fr",
  kinds: ALL_KINDS, // même si on demande tout, le mode fr filtre
});
check("mode fr : session non vide", frSession.length > 0);
check(
  "mode fr : seulement les types du profil",
  frSession.every((e) => MODES.fr.kinds.includes(e.kind)),
);
check(
  "mode fr : clés vocab_fr uniquement",
  frSession.every((e) =>
    [e.sourceKey, ...(e.sourceKeys || [])]
      .filter(Boolean)
      .every((k) => k.startsWith("vocab_fr:")),
  ),
);
check("mode fr : exos marqués", frSession.every((e) => e.mode === "fr"));
const frMatching = frSession.find((e) => e.kind === "matching");
check(
  "mode fr : appariement noté en vocab_fr",
  !frMatching ||
    progressUpdates(frMatching, true, { results: {} }).every((u) =>
      u.key.startsWith("vocab_fr:"),
    ),
);
check(
  "withoutOrphans : vocab_fr d'un mot disparu retiré, existant gardé",
  (() => {
    const kept = withoutOrphans(
      { "vocab_fr:1": {}, "vocab_fr:999999": {}, "grammaire:1": {} },
      [{ id: 1 }],
    );
    return Object.keys(kept).join() === "vocab_fr:1,grammaire:1";
  })(),
);
check(
  "byTheme mode fr compte les clés vocab_fr",
  byTheme([{ id: 1, theme: "t" }], { "vocab_fr:1": { stability: 1 } }, "fr")[0]
    .seen === 1,
);
check(
  "badges mode fr : mots explorés sur vocab_fr",
  (() => {
    const b = badges(
      { items: { "vocab_fr:1": { seen: 1 } } },
      { vocabTotal: 1, mode: "fr" },
    );
    const ko = badges(
      { items: { "vocab_fr:1": { seen: 1 } } },
      { vocabTotal: 1, mode: "ko" },
    );
    return JSON.stringify(b) !== JSON.stringify(ko);
  })(),
);

/* ───────────── Mode apprendre le français : verdicts ───────────── */
check("ratingFor perfect → Easy", ratingFor(true, false, "perfect") === Rating.Easy);
check("ratingFor ok → Good", ratingFor(true, false, "ok") === Rating.Good);
check("ratingFor almost → Hard", ratingFor(true, false, "almost") === Rating.Hard);
check("ratingFor wrong → Again", ratingFor(false, false, "wrong") === Rating.Again);
check("ratingFor sans verdict inchangé", ratingFor(true, true) === Rating.Hard);
check("ratingFor sans verdict, raté", ratingFor(false, false) === Rating.Again);

const writeExo = GENERATORS_BY_KIND["ko-to-fr-write"]?.generate(
  { id: 5, level: 1, hangul: "집", fr: "maison", genre: "f", theme: "maison" },
  [],
  null,
);
check("ko-to-fr-write : forme", writeExo?.lang === "fr" && writeExo?.question === "집");
check("ko-to-fr-write : genre transmis", writeExo?.genre === "f");
const almostRes = checkAnswer(writeExo, "le maison");
check("checkAnswer fr : almost compte juste", almostRes.ok && almostRes.detail.verdict === "almost");
const perfectRes = checkAnswer(writeExo, "la maison");
check("checkAnswer fr : perfect", perfectRes.detail.verdict === "perfect");
check("checkAnswer fr : faute → faux", !checkAnswer(writeExo, "maisom").ok);
check(
  "progressUpdates transmet le verdict",
  progressUpdates(writeExo, true, almostRes.detail)[0].verdict === "almost",
);
check(
  "progressUpdates sans verdict : forme inchangée",
  !("verdict" in progressUpdates({ sourceKey: "vocab:1", kind: "fr-to-ko" }, true, {})[0]),
);
check("displayAnswer avec article", displayAnswer(writeExo) === "la maison");
check(
  "ko-to-fr-write absent du mode ko",
  !ALL_KINDS.includes("ko-to-fr-write"),
);
{
  const frSession = buildSession({
    vocab: vocab,
    count: 60,
    useProgress: false,
    seed: 3,
    mode: "fr",
    kinds: ["ko-to-fr-write"],
  });
  check("ko-to-fr-write : session fr non vide", frSession.length > 0);
  check(
    "ko-to-fr-write présent en session fr",
    frSession.every((e) => e.kind === "ko-to-fr-write" && e.sourceKey.startsWith("vocab_fr:")),
  );
}

/* ───────────── Mode apprendre le français : dictée ───────────── */
const listenFr = GENERATORS_BY_KIND["listen-fr"]?.generate(
  { id: 8, level: 1, hangul: "학교", fr: "école / établissement", genre: "f", theme: "école" },
  [],
  null,
);
check("listen-fr : générateur présent", Boolean(listenFr));
check("listen-fr : lit le français avec article", listenFr?.audio === "l'école");
check("listen-fr : audio fr", listenFr?.audioLang === "fr" && listenFr?.lang === "fr");
check("listen-fr : traduction coréenne", listenFr?.translation === "학교");
check("listen-fr : pas de dictée hangul", !listenFr?.dictation);
check("listen-fr : sans accent → presque", checkAnswer(listenFr, "l'ecole").detail.verdict === "almost");
check("listen-fr : absent du mode ko", !ALL_KINDS.includes("listen-fr"));
// l'article élidé ne donne que « ok » (limite connue de gradeFr).
check("listen-fr : bonne réponse acceptée", ["perfect", "ok"].includes(checkAnswer(listenFr, "l'école").detail.verdict));
check("listen-fr : mauvaise réponse → faux", checkAnswer(listenFr, "la maison").ok === false);
{
  const noGenre = GENERATORS_BY_KIND["listen-fr"]?.generate(
    { id: 9, level: 1, hangul: "가다", fr: "aller", genre: null, theme: "actions" },
    [],
    null,
  );
  check("listen-fr : sans genre → mot nu", noGenre?.audio === "aller");
  const paren = GENERATORS_BY_KIND["listen-fr"]?.generate(
    { id: 10, level: 1, hangul: "카페", fr: "café (lieu)", genre: "m", theme: "lieux" },
    [],
    null,
  );
  check("listen-fr : parenthèses non lues", paren?.audio === "le café" && paren?.expected === "café (lieu)");
  const frSession = buildSession({
    vocab: vocab,
    count: 60,
    useProgress: false,
    seed: 3,
    mode: "fr",
    kinds: ["listen-fr"],
  });
  check("listen-fr : session fr non vide", frSession.length > 0);
  check(
    "listen-fr : clés vocab_fr en session fr",
    frSession.every((e) => e.kind === "listen-fr" && e.sourceKey.startsWith("vocab_fr:")),
  );
}

/* ───────────── Mode fr : QCM français → coréen ───────────── */
{
  const gen = GENERATORS_BY_KIND["fr-to-ko-qcm"];
  check("fr-to-ko-qcm : générateur présent", Boolean(gen));
  const target = { id: 1, level: 1, hangul: "신라", fr: "Silla (ancien royaume coréen)", theme: "histoire", type: "nom" };
  const syn = { id: 2, level: 1, hangul: "신라왕국", fr: "Silla (ancien royaume coréen)", theme: "histoire", type: "nom" };
  const others = ["고구려", "백제", "고려", "조선"].map((h, i) => ({ id: 10 + i, level: 1, hangul: h, fr: `royaume ${i}`, theme: "histoire", type: "nom" }));
  const exo = gen?.generate(target, [target, syn, ...others], makeRng(1));
  check("fr-to-ko-qcm : question en français", exo?.question === target.fr);
  check("fr-to-ko-qcm : 4 choix dont la cible", exo?.choices?.length === 4 && exo.choices.includes("신라"));
  check("fr-to-ko-qcm : jamais de synonyme en distracteur", exo && !exo.choices.includes("신라왕국"));
  check("fr-to-ko-qcm : choix coréens", exo?.choicesLang === "ko");
  check("fr-to-ko-qcm : bonne réponse", checkAnswer(exo, "신라").ok === true);
  check("fr-to-ko-qcm : mauvaise réponse", checkAnswer(exo, "백제").ok === false);
  check("fr-to-ko-qcm : réponse affichée", displayAnswer(exo) === "신라");
  check("fr-to-ko-qcm : exclusif au mode fr", FR_ONLY_KINDS.includes("fr-to-ko-qcm") && !ALL_KINDS.includes("fr-to-ko-qcm"));
  check("mode fr : QCM au lieu de la saisie coréenne", MODES.fr.kinds.includes("fr-to-ko-qcm") && !MODES.fr.kinds.includes("fr-to-ko"));
  check("fr-to-ko-qcm : reconnaissance (Hard)", progressUpdates({ ...exo, mode: "fr" }, true)[0]?.easy === true);
  const s = buildSession({ vocab, count: 40, useProgress: false, seed: 5, mode: "fr", kinds: ["fr-to-ko-qcm"] });
  check("fr-to-ko-qcm : session fr non vide, clés vocab_fr", s.length > 0 && s.every((e) => e.kind === "fr-to-ko-qcm" && e.sourceKey.startsWith("vocab_fr:")));
}

/* ── Exercices en base : le point de grammaire et le titre ne donnent pas la réponse ── */
{
  const [blank, qcmLeak, qcmEntre] = fromDbRows([
    { id: 164, level: 3, type: "blanks", title: "Complète avec le bon nom", grammar_point: "문화유산 : patrimoine culturel", text: "경복궁은 한국의 중요한 ___[문화유산]___이에요." },
    { id: 83, level: 3, type: "qcm", title: "Choisis la bonne forme -는데요", grammar_point: "-(ㄴ/는)데요 : attente de réaction", text: "저는 그 얘기를 처음 ___.", choices: ["듣는데요", "들어요", "들었어요만", "듣습니다만"], correct_answer: "듣는데요" },
    { id: 45, level: 1, type: "qcm", title: "Choisis entre 안 et 못", grammar_point: "안 = choix · 못 = incapacité", text: "…", choices: ["안", "못", "안 못", "잘"], correct_answer: "못" },
  ]);
  check("db : point de grammaire jamais affiché d'office", !blank.grammarPoint && blank.assistHint === "문화유산 : patrimoine culturel");
  check("db-qcm : titre qui trahit la réponse neutralisé", qcmLeak.prompt === "Choisis la bonne forme" && !qcmLeak.prompt.includes("는데요"));
  check("db-qcm : titre qui nomme plusieurs choix gardé", qcmEntre.prompt === "Choisis entre 안 et 못");

  const [hinted] = fromDbRows([
    { id: 86, level: 2, type: "blanks", title: "Complète", text: "창문 좀 ___[닫아드릴까요|fermer]___?" },
  ]);
  const blankSeg = hinted.segments.find((s) => s.type === "blank");
  check("db-blanks : mot à utiliser affiché dans le trou", blankSeg.hint === "fermer" && blankSeg.answer === "닫아드릴까요");
  check("db-blanks : réponse sans l'indice", hinted.expected[0] === "닫아드릴까요");
  check("db-blanks : espace avant l'auxiliaire tolérée", checkAnswer(hinted, ["닫아 드릴까요"]).ok);
  check("db-blanks : mauvais verbe refusé", !checkAnswer(hinted, ["열어 드릴까요"]).ok);
}

check("coréen : espaces ignorés", isCorrect("먹어봤어요", "먹어 봤어요") && isCorrect("저 는 학생", "저는 학생"));
check("coréen : orthographe toujours stricte", !isCorrect("머거 봤어요", "먹어 봤어요"));

console.log(
  failures === 0
    ? "\n✅ Toutes les vérifications passent."
    : `\n❌ ${failures} vérification(s) en échec.`,
);
process.exit(failures === 0 ? 0 : 1);
