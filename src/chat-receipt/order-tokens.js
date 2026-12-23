// Turn one piece of an order line into tokens the parser can reason about.
import { SLANG, findAmounts, parseAmount } from "./amounts.js";
import { digitsForWords } from "./number-words.js";
import {
  COUNT_UNITS, DOUBLED, FILLER, FOR_ALL, FRUIT_AFTER_BUAH, NUMBER_BELONGS_AFTER, PER_ONE, SIZE_UNITS, WEIGHTS,
} from "./order-words.js";

const LETTERS = "[\\p{L}\\p{M}]";
const WORD = new RegExp(`${LETTERS}+(?:['’.-]${LETTERS}+)*`, "uy");
const NUMBER = /\d+\/\d+(?![\d/])|\d+(?:[.,]\d+)*/uy;
const LETTERS_THEN_DIGITS = new RegExp(`${LETTERS}+\\d[\\p{L}\\p{M}\\d]*`, "uy");
const GLUED_LETTERS = new RegExp(`${LETTERS}[\\p{L}\\p{M}\\d]*`, "uy");
const SLANG_AFTER_AT = new RegExp(`@(?=(?:${[...SLANG.keys()].join("|")})(?![\\p{L}\\p{N}]))`, "giu");
const PRICE_UNIT = "(?:rb|ribu|k|jt|juta)";

/** Remove what WhatsApp and phones add: invisible marks, emoji, *bold*, no-break spaces. */
export function cleanLine(line) {
  return line
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufe0e\ufe0f\u20e3]/g, "")
    .replace(/[^\S\n]/g, " ")
    .replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]/gu, (mark) => (/[✕✖❌]/u.test(mark) ? "x" : " "))
    .replace(/×/g, "x")
    .replace(/(^|[\s(,;:])[*_]+(?=\S)/g, "$1")
    .replace(/(\S)[*_]+/g, (run, first, start, all) => (/^[\s),;:.!?]?$/.test(all[start + run.length] ?? "") ? first : run))
    .replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4")
    .replace(/ {2,}/g, " ")
    .trim();
}

/** Same meaning, one spelling: "2x5rb" becomes "2 x 5rb", "dua" becomes "2". */
export function normalize(text) {
  return digitsForWords(text)
    .replace(/(\d)\s*,-+/g, "$1") // 5.000,-
    .replace(/(\d\.\d{3}),00?(?!\d)/g, "$1") // 5.000,00
    .replace(SLANG_AFTER_AT, "@ ")
    .replace(new RegExp(`(\\d${PRICE_UNIT}?)\\s*[x*]\\s*(?=\\d|rp|@)`, "gi"), "$1 x ")
    .replace(/(^|\s)x\s*(?=\d)/gi, "$1x ")
    .replace(/(\d)x(?=\s|$)/gi, "$1 x")
    .replace(/(^|\s)(\d+)\s+1\/2(?=\s*(?:kg|kilo|liter|ltr|lusin|ons|meter)\b)/gi, "$1$2,5");
}

/**
 * Tokens of one piece: { type, text, start, end, ... }. The types:
 *   word    part of a name           number  a bare number, with value and maybe unit
 *   price   a Rupiah amount          times   x      at  @      equals  = or "total"
 *   per     "/pcs", "satuan"         percent 10%    bad  cannot be part of a clear order
 */
export function tokenize(text) {
  const amounts = findAmounts(text);
  const tokens = [];
  let index = 0;
  let next = 0; // the first amount that is still to come
  while (index < text.length) {
    if (amounts[next]?.start === index) {
      const amount = readAfterCount(amounts[next++], text);
      tokens.push({ type: "price", ...amount });
      index = amount.end;
      continue;
    }
    const token = readToken(text, index);
    if (token.type !== "skip") tokens.push(token);
    index = token.end;
    while (amounts[next]?.start < index) next++; // swallowed by a longer word
  }
  return joinTokens(tokens, text);
}

// "hampers 2 250rb": alone, "2 250rb" could be one number. In an order line the 2 is the quantity.
function readAfterCount(amount, text) {
  if (amount.value !== null || !/\d $/.test(text.slice(Math.max(0, amount.start - 2), amount.start))) return amount;
  const alone = parseAmount(amount.text);
  return alone ? { ...amount, value: alone.value, checks: alone.checks } : amount;
}

const make = (type, text, start, end, more) => ({ type, text: text.slice(start, end), start, end, ...more });

function matchAt(pattern, text, index) {
  pattern.lastIndex = index;
  return pattern.exec(text)?.[0] ?? null;
}

function readToken(text, start) {
  const mixed = matchAt(LETTERS_THEN_DIGITS, text, start);
  if (mixed) {
    const low = mixed.toLowerCase();
    const type = PER_ONE.has(low) ? "per" : isNameWithDigits(low) ? "word" : "bad";
    return make(type, text, start, start + mixed.length);
  }
  const word = matchAt(WORD, text, start);
  if (word) return readWord(text, start, word);
  const number = matchAt(NUMBER, text, start);
  if (number) return readNumber(text, start, number);
  const symbol = text[start];
  const type = { "@": "at", "=": "equals", "/": "slash", "-": "dash", "–": "dash", "—": "dash", "%": "percent" }[symbol]
    ?? (/[$€£¥~]/.test(symbol) ? "bad" : "skip");
  if (symbol === ":" && /\d/.test(text[start - 1] ?? "") && /\d/.test(text[start + 1] ?? "")) {
    return make("bad", text, start, start + 1); // 10:30
  }
  return make(type, text, start, start + 1);
}

function readWord(text, start, word) {
  const end = start + word.length;
  const low = word.toLowerCase();
  if (low === "x" || low === "kali") return make("times", text, start, end);
  if (PER_ONE.has(low)) return make("per", text, start, end);
  if (FOR_ALL.has(low)) return make("equals", text, start, end, { word: low });
  return make("word", text, start, end);
}

// v60, m150, a1, level3, masing2. But "risol2" may be two risol, so it is not a name.
function isNameWithDigits(low) {
  if (DOUBLED.has(low)) return true;
  const [, letters] = /^([^\d]+)\d+/.exec(low);
  return (letters.length <= 2 && !/^(?:x|rp)$/.test(letters)) || NUMBER_BELONGS_AFTER.has(letters);
}

function readNumber(text, start, raw) {
  const end = start + raw.length;
  const letters = matchAt(GLUED_LETTERS, text, end)?.toLowerCase();
  if (!letters && /^\d{1,3},\d{3}$/.test(raw)) { // 1,500 is 1.500 to some and one and a half to others
    return make("price", text, start, end, { value: null, checks: ["unclear_number"], options: [Number(raw.replace(",", ""))] });
  }
  const token = make("number", text, start, end, readValue(raw));
  if (!letters || COUNT_UNITS.has(letters)) return token.value === null ? { ...token, type: "bad" } : token;
  const whole = end + letters.length;
  if (SIZE_UNITS.has(letters) || /\d/.test(letters)) return make("word", text, start, whole, { isSize: true }); // 600ml, 3in1
  if (letters.length < 3 || token.value === null) return make("bad", text, start, whole);
  return token; // "2risol": the name follows as its own word
}

/** The value of a bare number, or null when it is a phone number, a date or unclear. */
export function readValue(raw) {
  const none = { value: null, hasThousands: false };
  if (/^\d+\/\d+$/.test(raw)) {
    const value = { "1/2": 0.5, "1/4": 0.25, "3/4": 0.75 }[raw];
    return value ? { value, hasThousands: false } : none;
  }
  if (/^0\d/.test(raw)) return none;
  if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) return { value: Number(raw.replaceAll(".", "")), hasThousands: true };
  if (/^\d{1,8}$/.test(raw)) return { value: Number(raw), hasThousands: false };
  if (/^\d{1,3}[.,]\d{1,2}$/.test(raw)) return { value: Number(raw.replace(",", ".")), hasThousands: false };
  return none;
}

// Tokens that only mean something together.
function joinTokens(tokens, text) {
  const joined = [];
  const firstName = tokens.findIndex((token) => token.type === "word" && !isFiller(token));
  let hasNumber = false; // in what is joined so far
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const last = joined.at(-1);
    hasNumber ||= last?.type === "number";
    const nextWord = next?.type === "word" ? next.text.toLowerCase() : null;
    const perUnit = nextWord === "m" ? "meter" : nextWord; // "60rb/m"
    if (token.type === "number" && nextWord && SIZE_UNITS.has(nextWord)) {
      joined.push(make("word", text, token.start, next.end, { isSize: true })); // 600 ml
      i++;
    } else if (token.type === "number" && next?.type === "percent") {
      joined.push(make("percent", text, token.start, next.end, { value: token.value }));
      i++;
    } else if (token.type === "number" && last?.type === "word" && NUMBER_BELONGS_AFTER.has(last.text.toLowerCase())) {
      joined[joined.length - 1] = make("word", text, last.start, token.end); // level 3
    } else if (token.type === "number" && nextWord && COUNT_UNITS.has(nextWord) && !isFruit(tokens, i) && !isNextPackage(tokens, i, firstName)) {
      joined.push({ ...token, end: next.end, text: text.slice(token.start, next.end), unit: next.text.toLowerCase(), isWeight: WEIGHTS.has(nextWord) });
      i++;
    } else if ((token.type === "slash" || /^per$/i.test(token.text)) && nextWord && COUNT_UNITS.has(perUnit)) {
      joined.push(make("per", text, token.start, next.end, { unit: perUnit }));
      i++;
    } else if (token.type === "word" && /^per./i.test(token.text) && COUNT_UNITS.has(token.text.toLowerCase().slice(3))) {
      joined.push(make("per", text, token.start, token.end, { unit: token.text.toLowerCase().slice(3) })); // "14rb perkilo"
    } else if (token.type === "slash" || token.type === "dash") {
      // Between numbers it is a range, a date or a phone number; elsewhere it is only a line.
      if (isNumeric(last) && isNumeric(next)) joined.push({ ...token, type: "bad" });
    } else if (hasNumber && token.type === "price" && next?.type === "number" && next.value === 1
      && COUNT_UNITS.has(tokens[i + 2]?.text.toLowerCase())) {
      joined.push(token, make("per", text, next.start, tokens[i + 2].end, { unit: tokens[i + 2].text.toLowerCase() })); // "3 risol 5rb sebiji"
      i += 2;
    } else {
      joined.push(token);
    }
  }
  return joined;
}

const isNumeric = (token) => token?.type === "number" || token?.type === "price";

function isFruit(tokens, index) {
  return tokens[index + 1].text.toLowerCase() === "buah" && FRUIT_AFTER_BUAH.has(tokens[index + 2]?.text.toLowerCase());
}

// "paket A 2 paket B 1": the second "paket" starts the next name.
function isNextPackage(tokens, index, firstName) {
  return tokens[index + 1].text.toLowerCase() === "paket" && tokens[index + 2]?.type === "word" && firstName < index;
}

/** True for greetings, forms of address and other words around an order. */
export function isFiller(token) {
  if (token.type !== "word") return false;
  const low = token.text.toLowerCase();
  let end = low.length; // "yaaa", "kakk"
  while (end > 1 && low[end - 1] === low[end - 2]) end--;
  return FILLER.has(low) || FILLER.has(low.slice(0, end));
}
