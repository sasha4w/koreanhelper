/**
 * Adapte une ligne de la table `exercices` (écrite à la main) vers la forme
 * normalisée du moteur, pour qu'elle se mélange aux exercices générés.
 */

/**
 * Découpe un texte à trous.
 * Format en base : "Je ___[suis allé]___ au marché hier."
 * Avec un mot à utiliser, affiché dans le trou : "창문 좀 ___[닫아드릴까요|fermer]___?"
 */
export function parseSegments(text) {
  const regex = /___\[([^\]|]+)(?:\|([^\]]+))?\]___/g;
  const segments = [];
  let last = 0;
  let match;
  let blankIndex = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      segments.push({ type: "text", value: text.slice(last, match.index) });
    }
    segments.push({
      type: "blank",
      answer: match[1].trim(),
      ...(match[2] ? { hint: match[2].trim() } : {}),
      index: blankIndex++,
    });
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    segments.push({ type: "text", value: text.slice(last) });
  }
  return segments;
}

function parseChoices(choices) {
  if (!choices) return [];
  if (Array.isArray(choices)) return choices;
  try {
    const parsed = JSON.parse(choices);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Morceaux de hangul d'un texte, sans tirets ni parenthèses : « -(ㄴ/는)데요 » → « 는데요 »… */
function hangulTokens(text) {
  return (text || "").replace(/[()]/g, "").match(/[가-힣]+/g) || [];
}

/**
 * Un titre de QCM trahit la réponse quand les formes coréennes qu'il nomme
 * ne se retrouvent que dans le bon choix (« Choisis la bonne forme -는데요 »
 * avec un seul choix en -는데요). « Choisis entre 안 et 못 » nomme plusieurs
 * choix : il ne trahit rien.
 */
export function titleRevealsAnswer(title, choices, expected) {
  const tokens = hangulTokens(title);
  if (!tokens.length) return false;
  const hits = choices.filter((c) => tokens.some((t) => c.includes(t)));
  return hits.length === 1 && hits[0] === expected;
}

/** @returns {object|null} exercice normalisé, ou null si la ligne est inexploitable */
export function fromDbRow(row) {
  if (!row) return null;

  const common = {
    level: String(row.level),
    prompt: row.title || "Exercice",
    hint: row.hint || undefined,
    explanation: row.explanation || undefined,
    // Le point de grammaire (« 문화유산 : patrimoine culturel »,
    // « -(ㄴ/는)데요 : … ») donne presque toujours la réponse : jamais affiché
    // d'office, seulement via le bouton indice (résultat « assisté ») ou après coup.
    assistHint: row.grammar_point || undefined,
    tag: row.tag || undefined,
    sourceKey: `exercice:${row.id}`,
    fromDb: true,
  };

  if (row.type === "qcm") {
    const choices = parseChoices(row.choices);
    if (!choices.length || !row.correct_answer) return null;
    return {
      ...common,
      prompt: titleRevealsAnswer(row.title, choices, row.correct_answer)
        ? "Choisis la bonne forme"
        : common.prompt,
      id: `db-qcm:${row.id}`,
      kind: "db-qcm",
      question: row.text || "",
      choices,
      expected: row.correct_answer,
      lang: "fr",
    };
  }

  if (!row.text) return null;
  const segments = parseSegments(row.text);
  const blanks = segments.filter((s) => s.type === "blank");
  if (!blanks.length) return null;

  return {
    ...common,
    id: `db-blanks:${row.id}`,
    kind: "db-blanks",
    segments,
    expected: blanks.map((b) => b.answer),
    lang: "auto",
  };
}

export function fromDbRows(rows) {
  return (rows || []).map(fromDbRow).filter(Boolean);
}
