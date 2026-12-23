// Find Rupiah amounts in chat text. Regex and tables only: same text, same answer.
// Ported from github.com/mudiadamz/goceng. The rule behind every branch: an
// amount that can be read in two ways is flagged or not returned. When there is
// no literal reading at all, the value is null.
//
// No lookbehind anywhere: Safari before 16.4 refuses to load a file that has it,
// so what stands before a match is checked in code.

// Hokkien-derived words, with the values sourced in goceng's README.
export const SLANG = new Map([
  ["gocap", 50], ["cepek", 100], ["gopek", 500], ["seceng", 1_000], ["ceceng", 1_000],
  ["noceng", 2_000], ["goceng", 5_000], ["ceban", 10_000], ["noban", 20_000], ["goban", 50_000],
  ["cepek ceng", 100_000], ["cetiao", 1_000_000], ["cetiau", 1_000_000],
  ["gotiao", 5_000_000], ["gotiau", 5_000_000],
]);

export const UNITS = new Map([
  ["k", 1_000], ["rb", 1_000], ["ribu", 1_000], ["jt", 1_000_000], ["juta", 1_000_000],
  ["miliar", 1_000_000_000], ["milyar", 1_000_000_000],
  ["triliun", 1_000_000_000_000], ["trilyun", 1_000_000_000_000],
]);

// "25 ribuan" is "about 25 thousand", or "the 25 thousand ones".
const ABOUT_UNITS = new Map([...UNITS].filter(([unit]) => unit !== "k").map(([unit, factor]) => [`${unit}an`, factor]));

// "m" is miliar, million or metre. The others are only money next to "Rp".
const UNCLEAR_UNITS = new Set(["m", "t", "b", "bn", "mn", "mio"]);

// 4k and 8k are also screens; 18k, 22k and 24k are also gold.
const UNCLEAR_K = new Set(["4", "8", "18", "22", "24"]);

// Every reason to ask a human, in the order they are reported.
export const CHECKS = [
  "unclear_unit", // 5m
  "unclear_number", // 1.500rb
  "unclear_k", // TV 4k
  "below_1000", // gocap, Rp 25: often short for thousands
  "approximate", // 25 ribuan
  "dash_or_range", // 10-20rb
  "next_to_number", // 1 juta 500 ribu
  "maybe_count", // 10 ribu orang
];

// Spaces on the same line, including the no-break space.
const GAP = "[^\\S\\r\\n]{0,3}";
const SPACE = "[^\\S\\r\\n]{1,3}";
const WORD_CHAR = "[\\p{L}\\p{N}_]";
const NO_WORD_AFTER = `(?!${WORD_CHAR})`;

const regex = (source, flags = "u") => new RegExp(source, flags);
const at = (source) => regex(source, "uy"); // sticky: matches exactly at lastIndex

// Links, e-mail addresses, @names and #tags. "@10rb" and "@Rp10.000" are prices.
// A whole run of characters is taken first, so that long texts stay linear.
const LINK_OR_NAME = regex(
  "https?://\\S+|[@#](?!rp\\.?\\s?[0-9])[a-z_][\\p{L}\\p{N}_.]*|[\\p{L}\\p{N}_.+@-]+(?:/\\S*)?", "gu",
);
const EMAIL = regex("^[\\p{L}\\p{N}_.+-]+@[\\p{L}\\p{N}_-]+\\.[a-z]");
const DOMAIN = regex(
  "^[\\p{L}\\p{N}_-]+(?:\\.[\\p{L}\\p{N}_-]+)*\\.(?:com|co|net|org|id|io|ly|shop|store|xyz)(?![\\p{L}\\p{N}_-])",
);

const SLANG_WORD = regex(
  `(?:cepek${SPACE}ceng|${[...SLANG.keys()].filter((word) => !word.includes(" ")).join("|")})${NO_WORD_AFTER}`, "gu",
);

const NUMBER = regex(
  `(?:(rp\\.?|idr)${GAP})?([0-9][0-9.,]*)(?=(?:(${GAP})([\\p{L}\\p{M}]+)(?![\\p{N}_]))?)`, "gu",
);

// With a unit: 25, 1,5 or 1.5. Three digits after the separator (1.500rb) could
// be a decimal or a thousands group, so that is not here.
const UNIT_NUMBER = /^(0|[1-9][0-9]{0,11})(?:[.,]([0-9]{1,2}))?$/;

// With Rp: 25000, 1.500.000, 1.500.000,00, and 1,500,000 because two commas
// leave only one reading.
const RUPIAH_DOTS = /^(0|[1-9][0-9]{0,14}|[1-9][0-9]{0,2}(?:\.[0-9]{3}){1,4})(?:,0{1,2})?$/;
const RUPIAH_COMMAS = /^([1-9][0-9]{0,2}(?:,[0-9]{3}){2,4})(?:\.0{1,2})?$/;

const FOREIGN_BEFORE = regex(`(?:[$€£¥]|(?:^|[^\\p{L}\\p{N}_])(?:usd|sgd|rm|myr|eur|aud|gbp|jpy|cny))${GAP}$`);
const FOREIGN_AFTER = at(
  `${GAP}(?:[$€£¥]|(?:usd|sgd|myr|eur|aud|gbp|jpy|cny|krw|dolar|dollars?|ringgit|euro|` +
  `pound|yen|yuan|won|baht|riyal)${NO_WORD_AFTER})`,
);

const TO = `${GAP}(?:[-–—~]|s/d|sd|sampai|hingga)${GAP}`;
const RANGE = regex(`^${TO}$`);
const RANGE_BEFORE = regex(`[0-9]${TO}$|[-–—]$`);
const RANGE_AFTER = at(`${TO}(?:(?:rp\\.?|idr)${GAP})?[0-9]|[-–—]${WORD_CHAR}`);

const DIGIT_BEFORE = regex(`[0-9]${SPACE}$`);
const LOOSE_SEPARATOR_BEFORE = regex("(?:^|[^\\p{L}\\p{N}_.,])[.,]$"); // ",5jt", but not "kopi,25rb"
const THREE_DIGITS_AFTER = at(`${SPACE}[0-9]{3}${NO_WORD_AFTER}`);
const BIG_WORD = "ratus|puluh|belas|rb|ribu|jt|juta|miliar|milyar|triliun|trilyun";
const FULL_WORD = "sepuluh|sebelas|seratus|seribu|sejuta|setengah|seperempat";
const NUMBER_WORD_BEFORE = regex(`(?:^|[^\\p{L}\\p{N}_])(?:${BIG_WORD}|${FULL_WORD})${SPACE}$`);
const NUMBER_WORD_AFTER = at(
  `${SPACE}(?:(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|[0-9]{1,3})${GAP}(?:${BIG_WORD})` +
  `|${BIG_WORD}|${FULL_WORD}|go)${NO_WORD_AFTER}`, // "noban go" is 25 thousand
);
const ABOUT_AFTER = at(`[ -]an${NO_WORD_AFTER}`);
const COUNT_AFTER = at(
  `${SPACE}(?:orang|pcs|pc|unit|buah|biji|lembar|butir|ekor|kali|km|meter|kg|gram|liter|ml|` +
  "followers?|subscribers?|viewers?|views?|likes?|kata|langkah|tahun|kalori|watt|mah|poin|" +
  `points?)${NO_WORD_AFTER}`,
);
const RUPIAH_AFTER = at(`${GAP}rupiah${NO_WORD_AFTER}`);
const WORD_CHAR_HERE = at(WORD_CHAR);
const IS_WORD_CHAR = regex(WORD_CHAR);

// How far the checks look back. Keeps long texts linear.
const WINDOW = 32;

/** Every amount in the text, in order: { value, text, start, end, checks }. */
export function findAmounts(text) {
  const low = hideLinksAndNames(text.replace(/[A-Z]/g, (letter) => letter.toLowerCase()));
  const drafts = [];
  for (const match of low.matchAll(SLANG_WORD)) {
    if (!isWordChar(low, match.index - 1)) drafts.push(readSlang(match));
  }
  for (const match of low.matchAll(NUMBER)) {
    if (match[1] && isWordChar(low, match.index - 1)) dropCurrency(match);
    const draft = startsNumber(low, match.index) && readNumber(match, low);
    if (draft) drafts.push(draft);
  }
  drafts.sort((a, b) => a.start - b.start);
  const amounts = drafts.filter((draft) => lookAround(draft, low));
  for (let i = 1; i < amounts.length; i++) compareNeighbours(low, amounts[i - 1], amounts[i]);
  return amounts.map(({ value, start, end, checks }) => ({
    value, text: text.slice(start, end), start, end, checks: CHECKS.filter((check) => checks.has(check)),
  }));
}

/** The amount when the whole text is exactly one amount, else null. */
export function parseAmount(text) {
  const amounts = findAmounts(text);
  if (amounts.length !== 1) return null;
  const rest = text.slice(0, amounts[0].start) + text.slice(amounts[0].end);
  return /[\p{L}\p{N}]/u.test(rest) ? null : amounts[0];
}

function hideLinksAndNames(low) {
  return low.replace(LINK_OR_NAME, (run) => {
    const isLinkOrName = /^(?:https?:|[@#](?!rp\.?(?:$|\s?[0-9]))[a-z_])/.test(run) || EMAIL.test(run) || DOMAIN.test(run);
    return isLinkOrName ? "\0".repeat(run.length) : run;
  });
}

function isWordChar(low, index) {
  return index >= 0 && IS_WORD_CHAR.test(low[index]);
}

// "TV Sharp 1,5jt": the "rp" is the end of a word, the number after it still counts.
function dropCurrency(match) {
  const skipped = match[0].length - match[2].length;
  match[0] = match[2];
  match[1] = undefined;
  match.index += skipped;
}

function startsNumber(low, index) {
  if (isWordChar(low, index - 1)) return false;
  return !(index > 1 && /[./:,]/.test(low[index - 1]) && /[0-9]/.test(low[index - 2]));
}

function matchesAt(sticky, low, index) {
  sticky.lastIndex = index;
  return sticky.exec(low);
}

function matchesBefore(pattern, low, index) {
  return pattern.test(low.slice(Math.max(0, index - WINDOW), index));
}

function readSlang(match) {
  const value = SLANG.get(match[0].split(/\s+/).join(" "));
  return { value, start: match.index, end: match.index + match[0].length, checks: new Set() };
}

function readNumber(match, low) {
  const [whole, rp, rawNumber, gap, wordAfter] = match;
  const start = match.index;
  const number = rawNumber.replace(/[.,]+$/, "");
  const numberEnd = start + whole.length - rawNumber.length + number.length;
  // "25. ribu": the full stop ended the number.
  const word = number.length < rawNumber.length ? "" : wordAfter ?? "";
  const wordEnd = word ? numberEnd + gap.length + word.length : numberEnd;
  if (!rp && /^0[0-9]/.test(number)) return null; // a phone number or a code

  const checks = new Set();
  const factor = UNITS.get(word) ?? ABOUT_UNITS.get(word);
  let value;
  let end;
  if (factor) {
    if (ABOUT_UNITS.has(word)) checks.add("approximate");
    if (word === "k" && !rp && (gap || UNCLEAR_K.has(number))) checks.add("unclear_k");
    value = unitValue(number, factor);
    end = wordEnd;
  } else if (word === "m" || (rp && UNCLEAR_UNITS.has(word))) {
    return { value: null, start, end: wordEnd, checks: new Set(["unclear_unit"]) };
  } else if (rp || word === "rupiah") {
    end = word === "rupiah" ? wordEnd : numberEnd;
    value = rupiahValue(number);
    const glued = end === numberEnd && matchesAt(WORD_CHAR_HERE, low, end);
    if (glued || matchesAt(THREE_DIGITS_AFTER, low, end)) value = null; // "Rp25x", "Rp 25 000"
  } else {
    return null; // a bare number is never a price here
  }
  if (!rp && /^[0-9]{3}$/.test(number) && matchesBefore(DIGIT_BEFORE, low, start)) value = null; // "2 500 ribu"
  if (!rp && matchesBefore(LOOSE_SEPARATOR_BEFORE, low, start)) value = null; // ",5jt" is half a million
  if (value === null) checks.add("unclear_number");
  return { value, start, end, checks };
}

function unitValue(number, factor) {
  const match = UNIT_NUMBER.exec(number);
  if (!match) return null;
  const decimals = match[2] ?? "";
  return (Number(match[1] + decimals) * factor) / 10 ** decimals.length;
}

function rupiahValue(number) {
  const match = RUPIAH_DOTS.exec(number) ?? RUPIAH_COMMAS.exec(number);
  return match ? Number(match[1].replace(/[.,]/g, "")) : null;
}

// Add the checks that depend on the words next to the amount. False: not Rupiah.
function lookAround(draft, low) {
  const { value, start, checks } = draft;
  const hasCurrency = /^(?:rp|idr)|rupiah$/.test(low.slice(start, draft.end));
  if (!hasCurrency) {
    if (matchesBefore(FOREIGN_BEFORE, low, start) || matchesAt(FOREIGN_AFTER, low, draft.end)) return false;
    if (matchesAt(COUNT_AFTER, low, draft.end)) checks.add("maybe_count");
    if (matchesAt(RUPIAH_AFTER, low, draft.end)) draft.end = RUPIAH_AFTER.lastIndex;
  }
  const { end } = draft;
  if (value !== null && value < 1_000) checks.add("below_1000");
  if (matchesAt(ABOUT_AFTER, low, end)) checks.add("approximate");
  if (matchesBefore(RANGE_BEFORE, low, start) || matchesAt(RANGE_AFTER, low, end)) checks.add("dash_or_range");
  if (matchesBefore(NUMBER_WORD_BEFORE, low, start) || matchesAt(NUMBER_WORD_AFTER, low, end)
    || matchesAt(THREE_DIGITS_AFTER, low, end)) {
    checks.add("next_to_number");
  }
  return true;
}

function compareNeighbours(low, left, right) {
  const between = low.slice(left.end, right.start);
  let check = null;
  if (/^[^\S\r\n]{1,3}$/.test(between)) check = "next_to_number"; // one total or two prices?
  else if (RANGE.test(between)) check = "dash_or_range";
  if (!check) return;
  left.checks.add(check);
  right.checks.add(check);
}
