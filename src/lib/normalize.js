/**
 * Comparaison des réponses.
 * — français : tolérant (casse, accents, ponctuation, article initial, alternatives)
 * — coréen   : strict, seuls les espaces sont normalisés
 */

// Jamo (1100-11FF), jamo compat (3130-318F), syllabes (AC00-D7A3)
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/;
// Diacritiques combinants, retirés après NFD
const COMBINING = /[̀-ͯ]/g;

const LEADING_ARTICLES =
  /^(le |la |les |l'|un |une |des |du |de la |de l'|d'|a |au |aux )/;

/** Détecte la présence de hangul. */
export function isKorean(text) {
  return HANGUL.test(String(text || ""));
}

function squashSpaces(text) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalisation coréenne : espaces uniquement (l'orthographe compte). */
export function normalizeKo(text) {
  // Ponctuation finale ignorée : « 학교에 가요. » vaut « 학교에 가요 »
  return squashSpaces(text)
    .replace(/\s*[.!?。]+$/, "")
    .normalize("NFC");
}

/** Normalisation française : casse, accents, ponctuation, article initial. */
export function normalizeFr(text) {
  let out = squashSpaces(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(COMBINING, "")
    .replace(/[.,;:!?"'`‘’“”()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Article initial optionnel : "la maison" ≡ "maison"
  const stripped = out.replace(LEADING_ARTICLES, "").trim();
  if (stripped) out = stripped;

  return out;
}

/**
 * Éclate une réponse attendue en variantes acceptées.
 * "manger / bouffer", "aller, se rendre", "poser (une question)".
 */
export function acceptedVariants(expected) {
  const raw = String(expected ?? "");
  const parts = raw
    .split(/\s*[/;,]\s*|\s+ou\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const variants = new Set(parts.length ? parts : [raw.trim()]);

  for (const part of [...variants]) {
    const withoutParens = part.replace(/\([^)]*\)/g, " ").trim();
    if (withoutParens) variants.add(withoutParens);
    const flattened = part.replace(/[()]/g, " ").trim();
    if (flattened) variants.add(flattened);
  }

  return [...variants].filter(Boolean);
}

/**
 * @param {string} given réponse de l'utilisateur
 * @param {string} expected réponse attendue (peut contenir des alternatives)
 * @param {{ lang?: "ko"|"fr"|"auto" }} options
 * @returns {boolean}
 */
export function isCorrect(given, expected, { lang = "auto" } = {}) {
  if (given == null || expected == null) return false;

  const mode = lang === "auto" ? (isKorean(expected) ? "ko" : "fr") : lang;
  const normalize = mode === "ko" ? normalizeKo : normalizeFr;

  const answer = normalize(given);
  if (!answer) return false;

  // Le coréen ne se découpe pas sur la virgule : seul "/" sépare des variantes.
  const variants =
    mode === "ko"
      ? String(expected)
          .split("/")
          .map((v) => v.trim())
          .filter(Boolean)
      : acceptedVariants(expected);

  // Coréen : l'espacement ne compte pas (« 닫아 드릴까요 » = « 닫아드릴까요 » :
  // l'espace avant un auxiliaire est facultatif, et les fautes d'espacement
  // ne sont pas ce qu'on évalue).
  if (mode === "ko") {
    const squash = (t) => normalize(t).replace(/\s/g, "");
    const bare = squash(given);
    return variants.some((v) => squash(v) === bare);
  }
  return variants.some((v) => normalize(v) === answer);
}

/** Première variante lisible d'une réponse attendue (pour l'affichage). */
export function primaryAnswer(expected) {
  const variants = acceptedVariants(expected);
  return variants[0] || String(expected ?? "");
}

/* ───────────── Correction française (mode « apprendre le français ») ───────────── */

/** Article tapé → genre qu'il indique ; les autres articles ne disent rien. */
const GENDERED_ARTICLES = { le: "m", un: "m", la: "f", une: "f" };

/** Minuscules, apostrophes droites, espaces réduits ; accents conservés. */
function prepFr(text) {
  return String(text ?? "")
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .normalize("NFC");
}

/** Sépare l'article initial (« la », « l' »…) du mot. */
function splitArticle(text) {
  const spaced = text.match(/^(le|la|les|un|une|des) (.+)$/);
  if (spaced) return { article: spaced[1], rest: spaced[2] };
  const elided = text.match(/^l' ?(.+)$/);
  if (elided) return { article: "l'", rest: elided[1] };
  return { article: null, rest: text };
}

/** Ponctuation retirée ; accents retirés seulement si demandé. */
function bareFr(text, keepAccents) {
  const base = keepAccents ? text : text.normalize("NFD").replace(COMBINING, "");
  return base
    .replace(/[.,;:!?"'()[\]“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Correction d'une saisie française : douce sur l'article, exigeante sur
 * l'orthographe. Accent oublié ou article du mauvais genre → « almost ».
 *
 * @param {string} given saisie de l'apprenant
 * @param {string} expected traduction attendue (variantes "/", ",", parenthèses)
 * @param {"m"|"f"|null} [genre] genre du nom, inconnu si absent
 * @returns {{ verdict: "perfect"|"ok"|"almost"|"wrong", detail: object }}
 */
export function gradeFr(given, expected, genre = null) {
  const wrong = { verdict: "wrong", detail: {} };
  if (given == null || expected == null) return wrong;

  const typed = splitArticle(prepFr(given));
  if (!bareFr(typed.rest, true)) return wrong;

  const variants = acceptedVariants(expected)
    .map((v) => splitArticle(prepFr(v)).rest)
    .filter(Boolean);

  const same = (keepAccents) => (v) =>
    bareFr(v, keepAccents) === bareFr(typed.rest, keepAccents);
  let match = variants.find(same(true));
  const accents = !match;
  if (!match) match = variants.find(same(false));
  if (!match) return wrong;

  const known = genre === "m" || genre === "f";
  const typedGenre = GENDERED_ARTICLES[typed.article] ?? null;
  // « la école » : le/la devant un mot qui s'élide est une faute d'article.
  const elides = ELIDES.test(match) && !H_ASPIRE.test(match);
  const badElision = elides && (typed.article === "le" || typed.article === "la");
  const article =
    badElision || (known && typedGenre !== null && typedGenre !== genre);
  const detail = { accents, article, elision: badElision, match, typed: typed.rest };

  if (accents || article) return { verdict: "almost", detail };
  if (known && typedGenre === genre) return { verdict: "perfect", detail };
  return { verdict: "ok", detail };
}

/** Voyelle ou h initial : l'article s'élide (« l'école », « l'homme »). */
const ELIDES = /^[aeiouhàâäéèêëîïôöùûüœæ]/i;
/** h aspiré : pas d'élision (« le haricot », « la honte »). */
const H_ASPIRE = /^(hache|haie|haine|hall|halte|hamac|hamburger|hameau|hamster|hanche|handicap|hangar|hareng|haricot|harpe|hasard|hausse|haut|hauteur|hérisson|héros|hêtre|hibou|hockey|homard|honte|hors|hotte|houx|huit|hurler|hutte)s?\b/i;

/** Mot précédé de son article défini, si le genre est connu. */
export function withArticle(word, genre) {
  const text = String(word ?? "").trim();
  if (!text || (genre !== "m" && genre !== "f")) return text;
  if (/^(le|la|les|des|un|une) |^l['’]/i.test(text)) return text;
  if (ELIDES.test(text) && !H_ASPIRE.test(text)) return `l'${text}`;
  return `${genre === "f" ? "la" : "le"} ${text}`;
}
