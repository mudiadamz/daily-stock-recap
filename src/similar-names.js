// Which names could be one item. It only suggests: the person decides.

/** The same for every way to write one name with capitals, spaces, dashes and brackets. */
export const nameKey = (name) => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}.,']+/gu, " ").trim() || name.trim();

const wordsOf = (name) => nameKey(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const digitsOf = (words) => words.filter((word) => /\d/.test(word)).sort().join(" ");

/** True for "risol" and "risoles", never for "surya 12" and "surya 16". */
export function isMaybeSame(a, b) {
  const [left, right] = [wordsOf(a), wordsOf(b)];
  if (left.length === 0 || right.length === 0 || digitsOf(left) !== digitsOf(right)) return false;
  if (left.join("") === right.join("") || [...left].sort().join(" ") === [...right].sort().join(" ")) return true;
  if (isShortFor(left, right) || isShortFor(right, left)) return true;
  return left.length === right.length && left.every((word, i) => isCloseWord(word, right[i]));
}

// "nasgor" is the start of "nasi" and the start of "goreng".
function isShortFor(short, long) {
  if (short.length !== 1 || long.length < 2) return false;
  const fits = (rest, words) => {
    if (words.length === 0) return rest === "";
    for (let length = 2; length <= Math.min(words[0].length, rest.length); length++) {
      if (words[0].startsWith(rest.slice(0, length)) && fits(rest.slice(length), words.slice(1))) return true;
    }
    return false;
  };
  return fits(short[0], long);
}

function isCloseWord(a, b) {
  if (a === b) return true;
  if (a[0] !== b[0] || /\d/.test(a + b)) return false;
  if (Math.min(a.length, b.length) < 3) return a.startsWith(b) || b.startsWith(a);
  return distance(a, b) <= (Math.max(a.length, b.length) >= 7 ? 2 : 1);
}

// Letters added, left out, changed, or swapped with the next one.
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  let before = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}

/** At most three names to suggest, the most likely first. */
export function findSimilar(name, names) {
  const words = wordsOf(name);
  const score = (other) => {
    if (isMaybeSame(name, other)) return 3;
    const others = wordsOf(other);
    const [few, many] = words.length < others.length ? [words, others] : [others, words];
    if (few.length > 0 && few.every((word) => many.includes(word))) return 2; // "kopi" and "kopi susu"
    return few.some((word) => word.length > 3 && many.includes(word)) ? 1 : 0;
  };
  return names.map((other) => ({ other, value: score(other) })).filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value).slice(0, 3).map(({ other }) => other);
}
