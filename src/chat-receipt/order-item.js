// Read the tokens of one piece as an item: name, quantity, price. Returns null
// whenever a second reading is possible; the caller then shows the piece as unread.
import { hasNumberWord } from "./number-words.js";
import { isFiller, readValue } from "./order-tokens.js";
import { ASKING, DAY_WORDS, DIVISIBLE, GOLD_OR_SCREEN, ORDER_VERBS, PLAIN_UNITS, SAME_UNIT, SOLD_BY_AMOUNT } from "./order-words.js";

// One letter per token (a run of words is one W), so that the shape of a piece is a string.
const LETTER = { name: "W", number: "N", price: "P", times: "X", at: "A", equals: "E", per: "S", bad: "B", percent: "B" };

// Several items without anything between them.
const REPEATED = [
  { whole: /^(?:NX?W(?:X?A?PS?)?){2,}$/, one: /NX?W(?:X?A?PS?)?/g }, // 2 risol 5rb 1 kopi goceng
  { whole: /^(?:WX?NX?(?:A?PS?)?){2,}$/, one: /WX?NX?(?:A?PS?)?/g }, // risol 2 5rb kopi 1 goceng
  { whole: /^(?:WA?PX?N){2,}$/, one: /WA?PX?N/g }, // risol 5rb 2 kopi goceng 1
  { whole: /^(?:WA?PS?){2,}$/, one: /WA?PS?/g }, // risol 5rb kopi goceng
];

/** Every item in the piece, or null when it cannot be read with certainty. */
export function readItems(tokens, text) {
  const parts = groupNames(tokens, text);
  if (parts.length === 0 || parts.some((part) => part.type === "bad" || part.type === "percent")) return null;
  const shape = parts.map((part) => LETTER[isBigNumber(part) ? "price" : part.type]).join("");
  const repeated = REPEATED.find(({ whole }) => whole.test(shape));
  const whole = readWhole(text);
  if (!repeated) {
    const item = readItem(parts, whole);
    return item && [item];
  }
  const items = [...shape.matchAll(repeated.one)]
    .map((match) => readItem(parts.slice(match.index, match.index + match[0].length), whole));
  return items.every(Boolean) ? items : null;
}

// What the whole text says about every item in it. Read once: a text can hold thousands of items.
function readWhole(text) {
  const words = text.toLowerCase().split(/[^\p{L}]+/u);
  return {
    text,
    isAboutGold: words.some((word) => GOLD_OR_SCREEN.has(word)),
    isCorrection: /(?:^|\s)kurang\s*\d/i.test(text), // "kopi kurang 1" changes an earlier order
    isAsking: text.includes("?") || words.some((word) => ASKING.has(word)), // "risol yang 5rb ada?"
  };
}

const isBigNumber = (part) => part.type === "number" && !part.unit && part.value >= 1_000;
const isMoreOrLessThanOne = ({ value, unit }) => value !== 1 && SOLD_BY_AMOUNT.has(unit); // 5 kg, 1/2 kg, 3 meter

// Neighbouring words become one name part, without "halo kak mau pesan" and "ya kak".
function groupNames(tokens, text) {
  const parts = [];
  let run = [];
  const lastName = tokens.findLastIndex((token) => token.type === "word" && !isFiller(token));
  const flush = (nameFollows) => {
    const name = trimName(run, nameFollows);
    if (name.length > 0) parts.push({ type: "name", start: name[0].start, end: name.at(-1).end });
    run = [];
  };
  for (const [index, token] of tokens.entries()) {
    if (token.type === "word") {
      run.push(token);
      continue;
    }
    flush(index < lastName);
    parts.push(token);
  }
  flush(false);
  // "jadi 2 risol 5rb ya": here "jadi" is only "so".
  if (parts[0]?.word?.startsWith("jadi") && parts[1]?.type === "number" && parts[2]?.type === "name") parts.shift();
  return parts;
}

function trimName(run, nameFollows) {
  let words = run;
  if (nameFollows) {
    const verb = words.findLastIndex((token) => ORDER_VERBS.has(token.text.toLowerCase()));
    words = words.slice(verb + 1);
    if (words.every((token) => isFiller(token) || DAY_WORDS.has(token.text.toLowerCase()))) return [];
  }
  let start = 0;
  let end = words.length;
  while (start < end && isFiller(words[start])) start++;
  while (end > start && isFiller(words[end - 1]) && !isOneName(words, end - 1)) end--;
  return words.slice(start, end);
}

// "ikan mas" is carp; "mas" alone is how you address a man.
const isOneName = (words, index) => /^(?:ikan mas|biaya admin)$/i.test(`${words[index - 1]?.text} ${words[index].text}`);

function readItem(parts, { text, isAboutGold, isCorrection, isAsking }) {
  const names = parts.filter((part) => part.type === "name");
  let numbers = parts.filter((part) => part.type === "number");
  let prices = parts.filter((part) => part.type === "price").map((price) => clearK(price, isAboutGold));
  const sizes = [];

  if (prices.length === 2) prices = withoutSize(prices, sizes);
  // "2 beras 5kg": something else is counted, so the weight is part of the name.
  // In "beras 5kg 70.000" the other number is the price, and what it is for must be asked.
  const isAsked = prices.length === 0 && numbers.some(isBigNumber) && numbers.some(isMoreOrLessThanOne);
  if (numbers.length === 2 && !isAsked && Boolean(numbers[0].isWeight) !== Boolean(numbers[1].isWeight)) {
    const size = numbers.find((part) => part.isWeight);
    if (text.slice(0, size.start).trim() !== "") {
      sizes.push(size);
      numbers = numbers.filter((part) => part !== size);
    }
  }
  if (prices.length < 2) [numbers, prices] = withBarePrice(numbers, prices, parts);
  if (numbers.length > 1 || prices.length > 2) return null;

  const count = numbers[0] ?? { value: 1, unit: "" };
  const price = prices[0] ?? null;
  const name = readName([...names, ...sizes], text, count);
  if (!name.name || /^potong$/i.test(name.name) || hasNumberWord(name.name) || !(count.value > 0)) return null;
  if (!Number.isInteger(count.value) && !DIVISIBLE.has(count.unit)) return null;
  // "risol yang 5rb ada?" asks; "bisa 2 risol 5rb?" orders.
  if (isCorrection || !timesMakesSense(parts, [...numbers, ...prices]) || (isAsking && numbers.length === 0)) return null;

  if (!perMatches(parts, count) || isSizeByNumber(parts, prices)) return null;

  const base = { ...name, qty: count.value, price: null, basis: "each", basisIsClear: count.value === 1, question: null };
  if (!price) return parts.some((part) => ["equals", "per", "at"].includes(part.type)) ? null : base;
  if (prices.length === 2) return readProof(base, prices, parts.some((part) => part.type === "per" || part.type === "at"));
  if (price.checks.includes("next_to_number")) return null; // "1 juta 500 ribu", "5rb 100"
  if (price.checks.includes("bare") && price.value >= 1_000) return null;

  const isTotal = parts.some((part, i) => part.type === "equals" && (parts[i + 1]?.start === price.start || parts[i - 1]?.start === price.start));
  if (!isTotal && parts.some((part) => part.type === "equals")) return null;
  const isEach = parts.some((part) => part.type === "at" || part.type === "per") || isMultiplied(parts, count, price);
  if (isTotal && isEach) return null;
  const basisIsClear = base.basisIsClear || isTotal || isEach;
  const basis = isTotal ? "total" : !basisIsClear && isMoreOrLessThanOne(count) ? null : "each";
  return { ...base, ...readAnswer(price), basis, basisIsClear };
}

// "banner 2x1 meter 50rb"
function isSizeByNumber(parts, prices) {
  return parts.some((part, i) => part.type === "times" && parts[i - 1]?.type === "number" && parts[i + 1]?.type === "number"
    && ![parts[i - 1], parts[i + 1]].some((number) => prices.some((price) => price.start === number.start)));
}

// "6 pcs 25rb/box" does not say how many boxes. "masing2 2" is two of each thing named.
function perMatches(parts, count) {
  const same = (unit) => (PLAIN_UNITS.has(unit) ? "" : SAME_UNIT.get(unit) ?? unit);
  return parts.every((part, i) => part.type !== "per"
    || (part.unit ? !count.unit || same(part.unit) === same(count.unit) : parts[i + 1]?.type !== "number" || isBigNumber(parts[i + 1])));
}

// "2 risol 5rb = 10rb": two prices that prove each other. The other way round only
// when it says so, "54rb (18rb/porsi)", because "2 risol 1 juta 500 ribu" also fits by chance.
function readProof(base, prices, saysEach) {
  const isClear = (price) => price.value !== null && price.checks.every((check) => check === "next_to_number");
  if (!prices.every(isClear)) return null;
  const [each, all] = prices.map((price) => price.value).sort((a, b) => (saysEach ? a - b : 0));
  return base.qty * each === all ? { ...base, price: each, basisIsClear: true } : null;
}

// "kain 5m 20rb" and "kalung emas 18k 500rb": one of the two is a size.
function withoutSize(prices, sizes) {
  const isSize = (price) => price.checks[0] === "unclear_unit" || price.checks[0] === "unclear_k";
  const unclear = prices.filter(isSize);
  if (unclear.length !== 1) return prices;
  sizes.push(unclear[0]);
  return prices.filter((price) => price !== unclear[0]);
}

// People also type prices without "rb": "risol 5000", "2 pcs risol 5.000", "risol 2x5".
function withBarePrice(numbers, prices, parts) {
  const big = numbers.filter(isBigNumber);
  if (prices.length === 1 && big.length === 0) return [numbers, prices];
  if (big.length > 0 && prices.length + big.length <= 2) {
    // "1000 risol 2rb": the first of two is the quantity when a name follows it.
    const startsWithCount = parts[0] === big[0] && parts[1]?.type === "name" && prices.length + big.length === 2 && numbers.length < 3
      && numbers.length === big.length;
    const asPrice = startsWithCount ? big.slice(1) : big;
    const both = [...prices, ...asPrice.map(barePrice)].sort((a, b) => a.start - b.start);
    return [numbers.filter((part) => !asPrice.includes(part)), both];
  }
  if (prices.length === 0 && numbers.length === 2) {
    const price = smallPrice(numbers, parts);
    if (price) return [numbers.filter((part) => part !== price), [barePrice(price)]];
  }
  return [numbers, prices];
}

// Which of two small numbers is the price, when the line says so.
function smallPrice([first, second], parts) {
  if (Boolean(first.unit) !== Boolean(second.unit)) return first.unit ? second : parts[0] === first ? null : first;
  if (first.unit) return null;
  const before = parts[parts.indexOf(second) - 1];
  return parts[0] === first || before?.type === "at" || before?.type === "times" ? second : null;
}

function barePrice(part) {
  // 12.345 is a price, 40123 looks like a postcode.
  const isWhole = part.hasThousands || (part.value >= 1_000 && part.value % 100 === 0);
  return { ...part, type: "price", isBare: true, checks: isWhole ? [] : ["bare"] };
}

// "kopi 18k" in an order is a price. "cincin emas 18k" is not.
function clearK(price, isAboutGold) {
  if (isAboutGold || !/\dk$/i.test(price.text)) return price;
  return Object.assign(price, { checks: price.checks.filter((check) => check !== "unclear_k") });
}

// What the price is, or which prices it could be.
function readAnswer(price) {
  if (price.checks.length === 0 && price.value !== null) return { price: price.value };
  return { price: null, question: askPrice(price) };
}

/** What to ask about an unclear price: the text as written and what it can mean. */
export function askPrice(price) {
  return { text: price.text, options: possiblePrices(price) };
}

function possiblePrices({ value, text, checks, options }) {
  if (options) return options;
  if (checks.includes("unclear_unit")) {
    const number = readValue(text.replace(/^(?:rp\.?|idr)\s*/i, "").replace(/\s*\p{L}+$/u, "")).value;
    return number && /m$/i.test(text) ? [number * 1_000_000, number * 1_000_000_000] : [];
  }
  if (value === null || value === 0) return [];
  if (value < 1_000) return [Math.round(value * 1_000), ...(checks.includes("bare") && value < 100 ? [] : [value])];
  return [value];
}

function readName(names, text, count) {
  const name = names.sort((a, b) => a.start - b.start).map((part) => text.slice(part.start, part.end)).join(" ")
    .replace(/(\p{L}{4,})nya(?!\p{L})/gu, "$1"); // "risolnya" is the risol from before
  if (!name && count.unit) return { name: PLAIN_UNITS.has(count.unit) ? "" : count.unit, unit: "" }; // "2 kotak 5rb"
  return { name: closeBrackets(name), unit: count.unit ?? "" };
}

// A bracket stays only when its partner is part of the name too.
function closeBrackets(name) {
  const opened = name.lastIndexOf("(") > name.lastIndexOf(")");
  if (opened) return `${name})`;
  return name.includes(")") && !name.includes("(") ? name.replaceAll(")", "") : name;
}

// "x" only between a quantity and something it counts.
function timesMakesSense(parts, amounts) {
  return parts.every((part, i) => {
    if (part.type !== "times") return true;
    const near = [parts[i - 1], parts[i + 1]];
    return near.some((other) => amounts.some((amount) => other?.start === amount.start))
      && !near.every((other) => other?.type === "name");
  });
}

function isMultiplied(parts, count, price) {
  return parts.some((part, i) => part.type === "times"
    && [parts[i - 1]?.start, parts[i + 1]?.start].sort().join() === [count.start, price.start].sort().join());
}
