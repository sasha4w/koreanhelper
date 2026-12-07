/** Correction des dictées : normalisation puis différence caractère par caractère. */

const PUNCTUATION = /[.,!?~…。]/g;

/** La ponctuation ne s'entend pas : seuls l'orthographe et l'espacement comptent. */
export function normalizeDictation(text) {
  return String(text ?? "")
    .replace(PUNCTUATION, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC");
}

/** `expected` peut contenir des variantes séparées par « / ». */
export function isGoodDictation(given, expected) {
  const answer = normalizeDictation(given);
  return String(expected)
    .split("/")
    .some((v) => normalizeDictation(v) === answer);
}

/**
 * Différence par plus longue sous-séquence commune.
 * @returns {{ type: "same"|"extra"|"missing", char: string }[]}
 *   extra : tapé en trop ; missing : attendu mais absent.
 */
export function diffChars(given, expected) {
  const a = [...given];
  const b = [...expected];
  // lcs[i][j] : longueur commune entre a[i..] et b[j..]
  const lcs = Array.from({ length: a.length + 1 }, () =>
    new Array(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] =
        a[i] === b[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      out.push({ type: "same", char: a[i] });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) {
      out.push({ type: "extra", char: a[i++] });
    } else {
      out.push({ type: "missing", char: b[j++] });
    }
  }
  return out;
}
