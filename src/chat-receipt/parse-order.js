// Read a pasted order chat. Pure functions, no page: text in, plain data out.
//
// Nothing with a number in it is ever dropped or guessed: it becomes an item, a
// fee, a total to compare with, or an entry in `unread` for a person to look at.
import { askPrice, readItems } from "./order-item.js";
import { cleanLine, isFiller, normalize, tokenize } from "./order-tokens.js";
import {
  ALREADY_IN, COUNT_UNITS, DEPOSIT, DISCOUNT, FREE, GREETINGS, NOT_AN_ITEM, ORDER_VERBS, PLACE_WORDS, SHIPPING, TAIL_WORDS,
  TALK_ANYWHERE, TALK_FIRST, TOTAL_WORDS,
} from "./order-words.js";
import { joinTwoLines } from "./two-lines.js";

const FEES = [["shipping", SHIPPING], ["discount", DISCOUNT], ["deposit", DEPOSIT]];
const alone = (pattern) => new RegExp(`(^|[^\\p{L}\\p{N}])(${pattern.source})(?![\\p{L}\\p{N}])`, "iu");
const FEE_WORDS = FEES.map(([kind, pattern]) => [kind, alone(pattern)]);
const FREE_WORD = alone(FREE);
const ALREADY_IN_WORD = alone(ALREADY_IN);

// "[23/12 14.05] Rina: ", "[14:05, 23/12/2026] Rina: ", "23/12/26 14.05 - Rina: "
const TIME = "\\d{1,2}[.:]\\d{2}(?:[.:]\\d{2})?(?:\\s?[ap]\\.?m\\.?)?";
const DAY = "\\d{1,4}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?";
const COPIED = new RegExp(
  `^(?:\\[(?:${DAY},?\\s+${TIME}|${TIME},?\\s+${DAY}|${TIME})\\]|${DAY},?\\s+${TIME}\\s+-)\\s*([^:\\n]{1,60}):\\s?`, "i",
);

const BULLET = /^(?:[-–—•·●▪◦‣*>]+\s*)(?=\S)/;
const LIST_NUMBER = /^(\d{1,3})\s*[.)](?:\s*(?=\p{L})|\s+(?=\d))/u;

/**
 * Read the whole chat.
 * @param {string} text what was pasted
 * @param {{sender?: string}} options only read the copied lines of this sender
 * @returns {{
 *   items: {name: string, unit: string, qty: number, price: number|null, basis: "each"|"total"|null,
 *     basisIsClear: boolean, question: {text: string, options: number[]}|null, source: string}[],
 *   shipping: object|null, discount: object|null, deposit: object|null,
 *   statedTotals: number[], unread: {text: string, reason: "number"|"no_number"}[], senders: string[]
 * }}
 */
export function parseOrder(text, { sender } = {}) {
  const order = createEmpty();
  for (const line of joinTwoLines(readLines(String(text ?? ""), order.senders), readAlone)) {
    if (sender && line.sender && line.sender !== sender) continue;
    if (line.item) order.items.push(line.item);
    else readLine(line, order);
  }
  return order;
}

const createEmpty = () => ({ items: [], shipping: null, discount: null, deposit: null, statedTotals: [], unread: [], senders: [] });

function readAlone(line) {
  const order = createEmpty();
  readLine(line, order);
  return order;
}

const findFee = (text) => FEE_WORDS.find(([, pattern]) => pattern.test(text));

// Lines without the sender and the bullet or list number in front.
function readLines(text, senders) {
  const lines = [];
  let sender = null;
  let expected = 1;
  let isAfterBlank = false;
  for (const raw of text.split(/\r\n|[\n\r\u2028\u2029]/)) {
    let line = cleanLine(raw);
    const copied = COPIED.exec(line);
    if (copied) {
      sender = copied[1].trim();
      if (!senders.includes(sender)) senders.push(sender);
      line = line.slice(copied[0].length).trim();
    }
    if (!line) {
      isAfterBlank = true;
      continue;
    }
    const numbered = LIST_NUMBER.exec(line);
    const bullet = BULLET.exec(line);
    let marker = "";
    let isUnclear = false;
    if (numbered) {
      // "2. risol" is only a list number when a 1 came before it. Alone it could be two risol.
      const number = Number(numbered[1]);
      isUnclear = number !== 1 && number !== expected;
      if (!isUnclear) [marker, expected] = [numbered[0], number + 1];
    } else if (bullet) {
      marker = bullet[0];
    }
    lines.push({ text: line.slice(marker.length), sender, isListed: marker !== "", isNumbered: Boolean(numbered), isUnclear, isAfterBlank });
    isAfterBlank = false;
  }
  return lines;
}

function readLine(line, order) {
  if (line.isUnclear) {
    order.unread.push({ text: line.text, reason: "number" });
    return;
  }
  let lastUnread = null;
  const itemsBefore = order.items.length;
  let isPlace = false; // "kirim ke Rina, Jl Mawar 5, Bandung 40100"
  for (const piece of splitLine(line.text)) {
    isPlace ||= startsWithPlace(piece.text);
    const reason = readPiece(piece.text, { isListed: line.isListed, isPlace, earlier: order.items.length - itemsBefore }, order);
    if (!reason) {
      lastUnread = null;
    } else if (lastUnread) { // "Jl. Mawar 12, RT 3, Depok" is one entry, not three
      lastUnread.entry.text = line.text.slice(lastUnread.start, piece.end);
      if (reason === "number") lastUnread.entry.reason = "number";
    } else {
      lastUnread = { entry: { text: piece.text, reason }, start: piece.start };
      order.unread.push(lastUnread.entry);
    }
  }
}

function startsWithPlace(source) {
  const [first, second] = tokenize(normalize(source));
  return PLACE_WORDS.has(first?.text.toLowerCase()) && second?.type !== "number"; // "kirim 2 risol" is an order
}

// Put one piece where it belongs. Returns why it is unread, or null when it was read or is only talk.
function readPiece(source, context, order) {
  const { isListed, isPlace } = context;
  const text = normalize(source);
  const tokens = tokenize(text);
  const hasNumber = /\d/.test(text) || tokens.some((token) => token.type === "price");
  const words = tokens.filter((token) => /\p{L}/u.test(token.text)).map((token) => token.text.toLowerCase());

  const fee = findFee(text);
  if (fee) {
    const reason = readFee(fee[0], fee[1], { source, text, hasNumber }, order);
    return reason && readBeforeTotal(source, context, order) ? null : reason;
  }
  if (readStatedTotal(tokens, order)) return null;
  if (!hasNumber) return readWithoutNumber({ source, text, tokens, words, isListed }, order);
  if (text.includes("~") || words.some((word) => NOT_AN_ITEM.has(word)) || /g(?:a|ak)\s+jadi/i.test(text)) return "number";
  if (isPlace && tokens.filter((token) => token.type === "number" || token.type === "price").length < 2) return "number";
  const items = readItems(tokens, text);
  if (!items) return readBeforeTotal(source, context, order) ? null : "number";
  order.items.push(...items.map((item) => ({ ...item, source })));
  return null;
}

// "2 risol 5rb 1 kopi 5rb = 15rb": what is in front of the sum, and the sum to compare with.
const TOTAL_AT_END = /\s*(?:=|(?:^|\s)(?:total|totalnya|jadi|jadinya|semua|semuanya))\s*((?:rp\.?\s*)?\d[\d.,]*\s*(?:rb|ribu|k|jt|juta)?)\s*$/i;

function readBeforeTotal(source, context, order) {
  const match = TOTAL_AT_END.exec(source);
  if (!match || match.index === 0) return false;
  const trial = { ...order, items: [], unread: [], statedTotals: [] };
  if (readPiece(source.slice(0, match.index), context, trial) !== null) return false;
  // "2 risol 5rb = 12rb" is one item that does not add up, not a sum of several.
  if (trial.items.length + context.earlier < (findFee(source) ? 1 : 2)) return false;
  if (!readStatedTotal(tokenize(normalize(`total ${match[1]}`)), trial)) return false;
  order.items.push(...trial.items);
  order.statedTotals.push(...trial.statedTotals);
  for (const [kind] of FEES) order[kind] = trial[kind];
  return true;
}

function readFee(kind, pattern, { source, text, hasNumber }, order) {
  const isIncluded = ALREADY_IN_WORD.test(text);
  if (!hasNumber) {
    // "2 risol 5rb + ongkir": there is a delivery fee, but nobody said how much.
    const isAsked = kind === "shipping" && !isIncluded && !FREE_WORD.test(text) && !text.includes("?");
    if (isAsked && !order.shipping) order.shipping = { value: null, percent: null, question: null, source };
    return null;
  }
  const rest = text.replace(pattern, (whole, before) => before + " ".repeat(whole.length - before.length));
  const tokens = tokenize(rest).filter((token) => !["at", "equals", "dash"].includes(token.type));
  const amounts = tokens.filter((token) => token.type !== "word");
  const names = tokens.filter((token) => token.type === "word" && !isFiller(token) && !TALK_FIRST.has(token.text.toLowerCase()));
  const isOther = kind !== "shipping" && names.length > 0; // "kopi diskon 5rb": a discount, or a coffee?
  if (isIncluded || isOther || amounts.length !== 1 || order[kind]?.value != null) return "number";
  const value = readFeeAmount(kind, amounts[0]);
  if (!value) return "number";
  order[kind] = { value: null, percent: null, question: null, ...value, source };
  return null;
}

function readFeeAmount(kind, token) {
  if (token.type === "percent") return kind === "discount" && token.value > 0 && token.value <= 100 ? { percent: token.value } : null;
  if (token.type === "number" && !token.unit) {
    if (token.value >= 1_000 || token.value === 0) return { value: token.value };
    return { question: askPrice({ ...token, checks: ["bare"] }) };
  }
  if (token.type !== "price") return null;
  // "diskon -5rb" and "ongkir 18k": the dash and the k are clear next to a fee.
  const checks = token.checks.filter((check) => check !== "unclear_k" && !(check === "dash_or_range" && kind === "discount"));
  if (checks.includes("next_to_number") || checks.includes("dash_or_range")) return null;
  return checks.length === 0 && token.value !== null ? { value: token.value } : { question: askPrice({ ...token, checks }) };
}

// "totalnya 37rb ya" is compared with our own total, never added.
function readStatedTotal(tokens, order) {
  const words = tokens.filter((token) => token.type === "word" || (token.type === "equals" && token.word));
  const amounts = tokens.filter((token) => token.type === "price" || token.type === "number");
  const isTotal = words.some((token) => TOTAL_WORDS.has(token.text.toLowerCase()))
    && words.every((token) => TOTAL_WORDS.has(token.text.toLowerCase()) || isFiller(token));
  const [amount] = amounts;
  if (!isTotal || amounts.length !== 1 || words.length + 1 < tokens.filter((token) => token.text !== "=").length) return false;
  const isClear = amount.type === "price" ? amount.checks.length === 0 : amount.value >= 1_000 && !amount.unit;
  if (!isClear || amount.value === null) return false;
  order.statedTotals.push(amount.value);
  return true;
}

function readWithoutNumber({ source, text, tokens, words, isListed }, order) {
  const names = tokens.filter((token) => token.type === "word" && !isFiller(token));
  if (names.length === 0) return null;
  const firstName = words.indexOf(names[0].text.toLowerCase());
  const isTalk = words.some((word) => TALK_ANYWHERE.has(word))
    || words.slice(0, firstName + 1).some((word) => TALK_FIRST.has(word))
    || (GREETINGS.has(words[0]) && !words.some((word) => ORDER_VERBS.has(word)));
  if (isTalk) return null;
  if (!isListed) return "no_number";
  const name = text.slice(names[0].start, names.at(-1).end);
  order.items.push({ name, unit: "", qty: 1, price: null, basis: "each", basisIsClear: true, question: null, source });
  return null;
}

// ---- One line into pieces -------------------------------------------------

const SEPARATOR = /[;|]|\s\/\s|,|\+|&|(?<w>\s(?:dan|sama|trus|terus|lalu)(?=\s))|[.!?]+(?=\s)/giu;
const ABBREVIATION = /(?:^|[\s(])(?:rp|jl|jln|no|gg|tgl|hp|telp|dr|bpk|ny|kec|kel|a\.n)$/i;
const HOW_MUCH = "(?:(?:total|totalnya|jadi|jadinya|semua|semuanya)\\s+)?(?:berapa|brp)";
const TAIL = new RegExp(`\\s(?=(?:${[...TAIL_WORDS].join("|")}|${HOW_MUCH})(?![\\p{L}\\p{N}]))`, "giu");

/** Pieces of a line that can each be read alone: { text, start, end }. */
function splitLine(line) {
  const pieces = [];
  let current = { start: 0, end: 0 };
  for (const cut of [...findCuts(line), { index: line.length, length: 0, kind: "end" }]) {
    const next = { start: current.next ?? 0, end: cut.index, next: cut.index + cut.length, kind: cut.kind };
    if (pieces.length > 0 && belongsToPrevious(line, pieces, next)) {
      pieces.at(-1).end = next.end;
      pieces.at(-1).kind = next.kind;
    } else {
      pieces.push(next);
    }
    current = next;
  }
  return pieces.flatMap((piece) => splitTail(line, piece)).map((piece) => trimPiece(line, piece)).filter((piece) => piece.text);
}

function findCuts(line) {
  const cuts = [];
  const brackets = [...line.matchAll(/\([^()]*\)/g)].map((match) => [match.index, match.index + match[0].length]);
  for (const match of line.matchAll(SEPARATOR)) {
    const [mark] = match;
    if (brackets.some(([start, end]) => match.index > start && match.index < end)) continue; // 2 (1 pedas, 1 sedang)
    const before = line[match.index - 1] ?? "";
    const after = line[match.index + mark.length] ?? "";
    if (mark === "," && (after === "-" || (/\d/.test(before) && /\d/.test(after) && !isBetweenItems(line, match.index)))) continue;
    if (/^\s\/\s$/.test(mark) && COUNT_UNITS.has(/^\p{L}+/u.exec(line.slice(match.index + 3))?.[0].toLowerCase())) continue; // 12rb / butir
    if (mark[0] === "." && ABBREVIATION.test(line.slice(0, match.index))) continue;
    const kind = /^[.!?]/.test(mark) ? "stop" : /^[,;|]|\//.test(mark) ? "comma" : "and";
    const keep = mark.includes("?") ? mark.length : 0; // the question mark stays with its sentence
    cuts.push({ index: match.index + keep, length: mark.length - keep, kind });
  }
  return cuts;
}

// 1,5jt and 5.000,- are one number. In "@15.000,1 mie goreng" the next item starts.
function isBetweenItems(line, comma) {
  return /(?:\.\d{3}|\d{4,})$/.test(line.slice(0, comma)) && /^[1-9]\d{0,2}\s*(?:x\s*)?\p{L}/iu.test(line.slice(comma + 1));
}

function belongsToPrevious(line, pieces, next) {
  const previous = pieces.at(-1);
  if (previous.kind === "stop") return false;
  const left = look(line.slice(previous.start, previous.end));
  const right = look(line.slice(next.start, next.end));
  if (left.isFee || right.isFee || (!left.hasName && !left.hasNumber)) return false;
  if (previous.kind === "comma") {
    // "2 risol, 5rb": the price of the one item in front of it.
    const isOnlyOne = pieces.filter((piece) => {
      const seen = look(line.slice(piece.start, piece.end));
      return seen.hasName && !seen.hasPrice;
    }).length === 1;
    return !right.hasName && right.hasNumber && left.hasName && !left.hasPrice && isOnlyOne;
  }
  // "+", "dan", "sama" only split when a new item clearly starts.
  if (!right.hasName) return right.hasNumber;
  if (right.startsWithNumber || left.hasPrice) return false;
  return !(left.hasNumber && right.hasNumber);
}

function look(source) {
  const tokens = tokenize(normalize(source));
  const isBigNumber = (token) => token.type === "number" && !token.unit && token.value >= 1_000;
  const first = tokens.find((token) => !isFiller(token));
  return {
    hasName: tokens.some((token) => token.type === "word" && !isFiller(token)),
    hasNumber: tokens.some((token) => token.type === "number" || token.type === "price"),
    hasPrice: tokens.some((token) => token.type === "price" || isBigNumber(token)),
    startsWithNumber: first?.type === "number",
    isFee: Boolean(findFee(source)),
  };
}

// "2 risol 5rb ongkir 10rb" and "2 risol 5rb kirim jam 10": the item ends where the new subject starts.
function splitTail(line, piece) {
  const text = line.slice(piece.start, piece.end);
  const cuts = [...text.matchAll(TAIL)].map((match) => match.index).slice(0, 1);
  for (const [, pattern] of FEE_WORDS) {
    const match = pattern.exec(text);
    if (match) cuts.push(match.index + match[1].length); // the fee starts at its name: "ongkir 10rb"
  }
  const starts = cuts.sort((a, b) => a - b).filter((index) => {
    const before = look(text.slice(0, index));
    return before.hasNumber && (before.hasName || before.isFee) && index > 0;
  });
  if (starts.length === 0) return [piece];
  const [cut] = starts;
  const rest = { ...piece, start: piece.start + cut };
  return [{ ...piece, end: piece.start + cut }, ...splitTail(line, rest)];
}

function trimPiece(line, { start, end }) {
  while (start < end && /[\s,.;:]/.test(line[start])) start++;
  while (end > start && /[\s,.;:]/.test(line[end - 1])) end--;
  return { text: line.slice(start, end), start, end };
}
