/**
 * Table des verdicts de la correction française.
 * Usage : npm run check:grade-fr
 */
import { gradeFr, withArticle } from "../src/lib/normalize.js";

let failures = 0;
function check(label, ok) {
  console.log(`${ok ? "✓" : "✗"} ${label}`);
  if (!ok) failures++;
}

const CASES = [
  // [saisie, attendu, genre, verdict]
  ["la maison", "maison", "f", "perfect"],
  ["une maison", "maison", "f", "perfect"],
  ["le livre", "livre", "m", "perfect"],
  ["un livre", "livre", "m", "perfect"],
  ["maison", "maison", "f", "ok"],
  ["Maison.", "maison", "f", "ok"],
  ["l'école", "école", "f", "ok"],
  ["l’école", "école", "f", "ok"],
  ["les maison", "maison", "f", "ok"],
  ["la maison", "maison", null, "ok"],
  ["la maison", "maison", undefined, "ok"],
  ["le maison", "maison", "f", "almost"],
  ["un maison", "maison", "f", "almost"],
  ["ecole", "école", "f", "almost"],
  ["l'ecole", "école", "f", "almost"],
  ["la ecole", "école", "f", "almost"],
  ["ecolle", "école", "f", "wrong"],
  ["maisons", "maison", "f", "wrong"],
  ["la", "maison", "f", "wrong"],
  ["", "maison", "f", "wrong"],
  ["bouffer", "manger / bouffer", null, "ok"],
  ["poser", "poser (une question)", null, "ok"],
  ["poser une question", "poser (une question)", null, "ok"],
  ["la mère", "la mère", "f", "perfect"],
  ["mère", "la mère", "f", "ok"],
  ["le mère", "la mère", "f", "almost"],
  ["de la viande", "de la viande", "f", "ok"],
];

for (const [given, expected, genre, verdict] of CASES) {
  const got = gradeFr(given, expected, genre).verdict;
  check(
    `${JSON.stringify(given)} / ${JSON.stringify(expected)} (${genre}) → ${verdict}${got === verdict ? "" : ` (obtenu ${got})`}`,
    got === verdict,
  );
}

const accent = gradeFr("ecole", "école", "f").detail;
check("détail accents", accent.accents === true && accent.article === false);
check("détail match", accent.match === "école" && accent.typed === "ecole");
const article = gradeFr("le maison", "maison", "f").detail;
check("détail article", article.article === true && article.accents === false);
check("null → wrong", gradeFr(null, "maison", "f").verdict === "wrong");

check("withArticle f", withArticle("maison", "f") === "la maison");
check("withArticle m", withArticle("livre", "m") === "le livre");
check("withArticle élision", withArticle("école", "f") === "l'école");
check("withArticle élision œ", withArticle("œuf", "m") === "l'œuf");
check("la école → presque (article)", (() => {
  const r = gradeFr("la école", "école", "f");
  return r.verdict === "almost" && r.detail.article === true && r.detail.elision === true;
})());
check("le hôpital → presque", gradeFr("le hôpital", "hôpital", "m").verdict === "almost");
check("une école → parfait", gradeFr("une école", "école", "f").verdict === "perfect");
check("le haricot reste parfait", gradeFr("le haricot", "haricot", "m").verdict === "perfect");
check("withArticle h", withArticle("homme", "m") === "l'homme");
check("withArticle genre inconnu", withArticle("manger", null) === "manger");
check("withArticle déjà là", withArticle("la mère", "f") === "la mère");
check("withArticle h aspiré", withArticle("haricot", "m") === "le haricot");
check("withArticle h aspiré f", withArticle("honte", "f") === "la honte");
check("withArticle y sans élision", withArticle("yaourt", "m") === "le yaourt");
check("withArticle des déjà là", withArticle("des ciseaux", "m") === "des ciseaux");
check("withArticle l’ courbe déjà là", withArticle("l’eau", "f") === "l’eau");

console.log(
  failures === 0
    ? "\n✅ Toutes les vérifications passent."
    : `\n❌ ${failures} vérification(s) en échec.`,
);
process.exit(failures === 0 ? 0 : 1);
