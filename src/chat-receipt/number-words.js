// "dua risol" becomes "2 risol", "lima ribu" becomes "Rp5000". Only a run of
// words that adds up to exactly one number is changed; anything else stays, and
// the order parser then refuses the line instead of reading half of it.

const DIGITS = new Map([
  ["satu", 1], ["dua", 2], ["tiga", 3], ["empat", 4], ["lima", 5],
  ["enam", 6], ["tujuh", 7], ["delapan", 8], ["sembilan", 9],
]);
const HUNDREDS = "(?:seratus|(?:DIGIT)\\s+ratus)";
const TENS = "(?:sepuluh|sebelas|(?:DIGIT)\\s+(?:belas|puluh(?:\\s+(?:DIGIT))?))";
const BELOW_1000 = `(?:${HUNDREDS}(?:\\s+(?:${TENS}|DIGIT))?|${TENS}|DIGIT)`;
const WHOLE_NUMBER = new RegExp(
  `^(?:(${BELOW_1000})\\s+juta|(sejuta))?\\s*(?:(${BELOW_1000})\\s+ribu|(seribu))?\\s*(${BELOW_1000})?$`
    .replaceAll("DIGIT", [...DIGITS.keys()].join("|")),
);

const NUMBER_WORDS = [...DIGITS.keys(), "belas", "puluh", "ratus", "ribu", "juta",
  "sepuluh", "sebelas", "seratus", "seribu", "sejuta"];
const RUN = wholeWords(`(?:${NUMBER_WORDS.join("|")})(?:\\s+(?:${NUMBER_WORDS.join("|")}))*`);
const FRACTION = wholeWords("(setengah|seperempat)(?=\\s+(?:kg|kilo|kilogram|liter|ltr|lusin|ons|meter|porsi|loyang)(?![\\p{L}\\p{N}]))");
const ONE_OF = wholeWords(
  "se(porsi|bungkus|kotak|box|kilo|kg|piring|gelas|botol|lusin|ekor|buah|biji|ikat|mangkok|mangkuk|cup|loyang|toples|pak|potong|lembar)",
);

const LEFTOVER = wholeWords("(?:dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|belas|puluh|ratus|ribu|juta|"
  + "sepuluh|sebelas|seratus|seribu|sejuta|setengah|seperempat)", "iu");

// The character before the word is matched too (group 1), since lookbehind is
// not available on older iPhones.
function wholeWords(source, flags = "giu") {
  return new RegExp(`(^|[^\\p{L}\\p{N}_-])(${source})(?![\\p{L}\\p{N}_-])`, flags);
}

/** The text with numbers written as words changed into digits. */
export function digitsForWords(text) {
  return text
    .replace(ONE_OF, (_, before, _word, unit) => `${before}1 ${unit}`)
    .replace(FRACTION, (_, before, _whole, word) => before + (word.toLowerCase() === "setengah" ? "0,5" : "0,25"))
    .replace(RUN, (match, before, words, offset) => {
      if (before !== "" && hasDigitBefore(text, offset + before.length)) return match; // "25 ribu"
      const value = numberFromWords(words.toLowerCase());
      if (value === null) return match;
      return before + (isPrice(words) ? `Rp${value}` : String(value));
    });
}

function hasDigitBefore(text, end) {
  let index = end - 1;
  while (/\s/.test(text[index] ?? "")) index--;
  return /[0-9]/.test(text[index] ?? "");
}

/** True when a number word is still there, so the line was not fully read. */
export function hasNumberWord(text) {
  return LEFTOVER.test(text);
}

// "lima ratus" and "lima ribu" are how prices are said; "seratus" can be a count.
function isPrice(words) {
  return /ribu|juta|\sratus/i.test(words);
}

function numberFromWords(words) {
  const match = WHOLE_NUMBER.exec(words);
  if (!match) return null;
  const [, millions, oneMillion, thousands, oneThousand, rest] = match;
  return (oneMillion ? 1 : below1000(millions)) * 1_000_000
    + (oneThousand ? 1 : below1000(thousands)) * 1_000
    + below1000(rest);
}

function below1000(words) {
  let total = 0;
  let digit = 0;
  for (const word of (words ?? "").split(/\s+/)) {
    if (DIGITS.has(word)) digit = DIGITS.get(word);
    else if (word === "ratus") [total, digit] = [total + digit * 100, 0];
    else if (word === "puluh") [total, digit] = [total + digit * 10, 0];
    else if (word === "belas") [total, digit] = [total + digit + 10, 0];
    else if (word === "seratus") total += 100;
    else if (word === "sepuluh") total += 10;
    else if (word === "sebelas") total += 11;
  }
  return total + digit;
}
